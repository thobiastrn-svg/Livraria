// reading-reminder: sends the daily reading reminder to each reader's phone.
// Called every 5 minutes by the database (pg_cron, header x-cron-secret), it finds who is due now in their own
// time zone and sends one Web Push to each of their devices. A signed-in reader can also call it with
// { "test": true } to get a test reminder on their own devices (Ajustes → Lembrete → Enviar um aviso de teste).
// Secrets (Supabase → Edge Functions → Secrets): CRON_SECRET, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY.

import webpush from 'npm:web-push@3.6.7'
import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } })

const APP = 'https://thobiastrn-svg.github.io/Livraria/'
const WINDOW_MIN = 30 // a reminder still goes out if the scheduler was a little late

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
let vapidReady = false
const setupVapid = () => {
  if (vapidReady) return true
  const pub = Deno.env.get('VAPID_PUBLIC_KEY'), priv = Deno.env.get('VAPID_PRIVATE_KEY')
  if (!pub || !priv) return false
  webpush.setVapidDetails(APP, pub, priv)
  return (vapidReady = true)
}

interface Profile {
  id: string
  reminder_time: string
  reminder_days: number[]
  reminder_skip_read: boolean
  reminder_tz: string
  reminder_last: string | null
}

/** Date, weekday and minutes of the day where the reader lives. */
function localNow(tz: string) {
  let parts: Intl.DateTimeFormatPart[]
  try {
    parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(new Date())
  } catch {
    return localNow('America/Sao_Paulo')
  }
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const date = `${get('year')}-${get('month')}-${get('day')}`
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'))
  return { date, weekday, minutes: Number(get('hour')) * 60 + Number(get('minute')) }
}

const dayBefore = (d: string, n: number) => {
  const x = new Date(d + 'T12:00:00Z')
  x.setUTCDate(x.getUTCDate() - n)
  return x.toISOString().slice(0, 10)
}

/** The words of the reminder: the book being read, the streak of days, or the queue. */
async function message(userId: string, today: string): Promise<{ body: string; url: string }> {
  const { data: reading } = await db.from('books').select('id, title, current_page, pages').eq('user_id', userId).eq('status', 'lendo').order('updated_at', { ascending: false }).limit(1)
  const { data: days } = await db.from('reading_days').select('day').eq('user_id', userId).gte('day', dayBefore(today, 120)).lte('day', today)
  const set = new Set((days ?? []).map((d) => d.day as string))
  let streak = 0
  for (let i = set.has(today) ? 0 : 1; set.has(dayBefore(today, i)); i++) streak++
  const b = reading?.[0]
  // with a long streak, every other day the streak speaks instead of the book
  if (streak >= 3 && (!b || Number(today.slice(-2)) % 2 === 0)) {
    return { body: `Sua sequência está em ${streak} dias. Não deixe a vela apagar.`, url: b ? `#/livro/${b.id}` : '#/' }
  }
  if (b) {
    return {
      body: b.current_page > 0 ? `${b.title} está esperando na página ${b.current_page}. Mais um capítulo hoje?` : `${b.title} está esperando na primeira página. Que tal começar hoje?`,
      url: `#/livro/${b.id}`,
    }
  }
  const { count } = await db.from('books').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('status', 'quero_ler')
  if (count) return { body: 'Nenhum livro aberto agora. Que tal escolher o próximo da fila?', url: '#/estante?status=quero_ler' }
  return { body: 'Que tal ler um pouco hoje?', url: '#/' }
}

/** Sends to every device of the reader; forgets the ones the browser says are gone. Returns how many got it. */
async function send(userId: string, payload: { title: string; body: string; url: string }) {
  const { data: subs } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', userId)
  let ok = 0
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 60 * 60 * 4, urgency: 'normal' })
      ok++
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode
      if (code === 404 || code === 410) await db.from('push_subscriptions').delete().eq('id', s.id)
      else console.error('push failed', code, (e as Error).message)
    }
  }
  return { ok, devices: subs?.length ?? 0 }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json(405, { error: 'Use POST' })
  if (!setupVapid()) return json(503, { error: 'Avisos ainda não configurados' })

  // a reader asking for a test reminder on their own devices
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  const cron = Deno.env.get('CRON_SECRET')
  if (!cron || req.headers.get('x-cron-secret') !== cron) {
    if (!token) return json(401, { error: 'Não autorizado' })
    const { data: who } = await db.auth.getUser(token)
    if (!who?.user) return json(401, { error: 'Não autorizado' })
    const { data: p } = await db.from('profiles').select('reminder_tz').eq('id', who.user.id).maybeSingle()
    const m = await message(who.user.id, localNow(p?.reminder_tz ?? 'America/Sao_Paulo').date)
    const r = await send(who.user.id, { title: 'Minha Livraria', ...m })
    return json(200, r)
  }

  // the scheduler: everyone whose time has come today
  const { data: profiles, error } = await db.from('profiles').select('id, reminder_time, reminder_days, reminder_skip_read, reminder_tz, reminder_last').eq('reminder_on', true)
  if (error) return json(500, { error: error.message })
  let sent = 0
  for (const p of (profiles ?? []) as Profile[]) {
    const now = localNow(p.reminder_tz)
    if (p.reminder_last === now.date || !p.reminder_days.includes(now.weekday)) continue
    const [h, m] = p.reminder_time.split(':').map(Number)
    const at = h * 60 + m
    if (now.minutes < at || now.minutes >= at + WINDOW_MIN) continue
    await db.from('profiles').update({ reminder_last: now.date }).eq('id', p.id)
    if (p.reminder_skip_read) {
      const { count } = await db.from('reading_days').select('day', { count: 'exact', head: true }).eq('user_id', p.id).eq('day', now.date)
      if (count) continue
    }
    const r = await send(p.id, { title: 'Minha Livraria', ...(await message(p.id, now.date)) })
    sent += r.ok
  }
  return json(200, { due: sent })
})
