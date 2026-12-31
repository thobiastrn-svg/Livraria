import { db } from './supabase'

/** Public half of the app's push key (the private half lives only in Supabase's secrets). */
const VAPID_PUBLIC = 'BJVacZgrYHppFLdk9-Zsja9NxYtbMERZ2iKrHsV5SmD6yFbSdWA7gadTJCDM2kAIbOeGh7zq1S14A6QN_oCbCL4'

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true
/** On iPhone, reminders only work once the app is on the home screen. */
export const needsInstall = () => isIOS() && !isInstalled()

const keyBytes = (b64: string) => {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(s, (c) => c.charCodeAt(0))
}

export type PushResult = 'ok' | 'unsupported' | 'install' | 'denied' | 'error'

/** Asks the phone for permission and registers this device for the reading reminder. */
export async function enablePush(): Promise<PushResult> {
  if (needsInstall()) return 'install'
  if (!pushSupported()) return 'unsupported'
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
  if (perm !== 'granted') return 'denied'
  return register()
}

/**
 * Registers this device, replacing a registration the server no longer has: the push service can drop a
 * device (cleared browser data, a cleaner app, a reinstall), the reminder then forgets it, and the
 * browser may still hold the dead one.
 */
async function register(): Promise<PushResult> {
  try {
    const reg = await navigator.serviceWorker.ready
    let sub = await reg.pushManager.getSubscription()
    if (sub) {
      const { data, error } = await db().from('push_subscriptions').select('id').eq('endpoint', sub.endpoint).maybeSingle()
      if (error) return 'error'
      if (data) return 'ok'
      await sub.unsubscribe()
    }
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC) })
    const j = sub.toJSON()
    const { error } = await db().rpc('save_push_subscription', { p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth })
    return error ? 'error' : 'ok'
  } catch (e) {
    console.error(e)
    return 'error'
  }
}

/** On opening the app with the reminder on: quietly registers this device again if it was dropped. */
export async function healPush() {
  if (needsInstall() || !pushSupported() || Notification.permission !== 'granted') return
  await register()
}

/** Whether this device is already registered. */
export async function hasPush(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== 'granted') return false
  const reg = await navigator.serviceWorker.getRegistration()
  return !!(await reg?.pushManager.getSubscription())
}

/** Sends a test reminder to the reader's own devices. */
export async function testPush(): Promise<number | null> {
  const { data } = await db().auth.getSession()
  const token = data.session?.access_token
  if (!token) return null
  const base = (import.meta.env.VITE_SUPABASE_URL as string).replace(/\/$/, '')
  try {
    const res = await fetch(`${base}/functions/v1/reading-reminder`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string, 'content-type': 'application/json' },
      body: '{"test":true}',
    })
    if (!res.ok) return null
    return ((await res.json()) as { ok: number }).ok
  } catch {
    return null
  }
}
