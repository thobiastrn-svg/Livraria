// cover-fetch: downloads a cover image for the app, so the browser can trim and store a copy of it.
// Shops and image hosts don't let a web page read their images (no CORS); this function does it for a signed-in reader.
// GET /functions/v1/cover-fetch?url=<https image address>   (Authorization: Bearer <user token>)

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
}
const MAX_BYTES = 10 * 1024 * 1024

const fail = (status: number, message: string) =>
  new Response(JSON.stringify({ error: message }), { status, headers: { ...CORS, 'content-type': 'application/json' } })

// Only public web addresses: no local or private networks.
function allowed(u: URL) {
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return false
  const h = u.hostname.toLowerCase()
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.localhost')) return false
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) {
    const [a, b] = h.split('.').map(Number)
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224) return false
  }
  if (h.includes(':') || h.startsWith('[')) return false // no raw IPv6
  return true
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'GET') return fail(405, 'Use GET')
  const target = new URL(req.url).searchParams.get('url')
  let u: URL
  try { u = new URL(target ?? '') } catch { return fail(400, 'Endereço inválido') }
  if (!allowed(u)) return fail(400, 'Endereço não permitido')

  let res: Response
  try {
    res = await fetch(u, {
      redirect: 'follow',
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; MinhaLivraria/1.0; cover copy)', accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8' },
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    return fail(502, 'Não foi possível baixar a imagem')
  }
  if (!res.ok) return fail(502, `A imagem respondeu ${res.status}`)
  if (!allowed(new URL(res.url))) return fail(400, 'Endereço não permitido')
  const type = res.headers.get('content-type') ?? ''
  if (!type.startsWith('image/')) return fail(415, 'O endereço não é de uma imagem')
  const len = Number(res.headers.get('content-length') ?? 0)
  if (len > MAX_BYTES) return fail(413, 'Imagem grande demais')
  const body = new Uint8Array(await res.arrayBuffer())
  if (body.byteLength > MAX_BYTES) return fail(413, 'Imagem grande demais')
  return new Response(body, { headers: { ...CORS, 'content-type': type, 'cache-control': 'private, max-age=3600' } })
})
