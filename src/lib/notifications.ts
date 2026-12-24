import { supabase } from './account'
import { isInstalled } from './install'
import { check } from './sync'

// Turns reminders on and off for this device. The choices belong to the person, so all their devices share them.
// What the reminders say is in reminders.ts, and supabase/functions/remind sends them.

/** Times are 'HH:MM', and null means off. */
export type Choices = { morning: string | null; evening: string | null; before_start: number | null; journal: string | null; health: boolean }
export const FIRST_CHOICES: Choices = { morning: '07:00', evening: '20:00', before_start: 30, journal: null, health: false }

/** Who gets the reminders on this device, because family members may share one. */
const OWNER = 'life-companion:reminders'
const remember = (user: string | null) => (user ? localStorage.setItem(OWNER, user) : localStorage.removeItem(OWNER))

export type Support = 'yes' | 'install' | 'blocked' | 'no'
export function support(): Support {
  // iPhones only offer notifications to apps on the home screen.
  if (/iPhone|iPad/.test(navigator.userAgent) && !isInstalled()) return 'install'
  if (!('Notification' in window) || !('PushManager' in window) || !navigator.serviceWorker) return 'no'
  return Notification.permission === 'denied' ? 'blocked' : 'yes'
}

const registration = async () => (await navigator.serviceWorker?.getRegistration()) ?? null
const subscription = async () => (await registration())?.pushManager?.getSubscription() ?? null
const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

export async function isOnHere(user: string) {
  return localStorage.getItem(OWNER) === user && support() === 'yes' && Notification.permission === 'granted' && (await subscription()) !== null
}

export async function readReminders(user: string): Promise<Choices | null> {
  return check(await supabase!.from('reminders').select('*').eq('user_id', user).limit(1)).at(0) ?? null
}
export async function saveReminders(user: string, { morning, evening, before_start, journal, health }: Choices) {
  check(await supabase!.from('reminders').upsert({ user_id: user, morning, evening, before_start, journal, health, timezone: timezone() }).select())
}

async function saveDevice(user: string, device: PushSubscription, test = false) {
  const { endpoint, keys } = device.toJSON()
  check(await supabase!.from('pushes').upsert({ endpoint, user_id: user, p256dh: keys!.p256dh, auth: keys!.auth, test }, { onConflict: 'endpoint' }).select('endpoint'))
}

/** Has to start from a tap, or the browser won't ask. */
export async function turnOnHere(user: string): Promise<'on' | 'refused' | 'notReady'> {
  if ((await Notification.requestPermission()) !== 'granted') return 'refused'
  const key = check(await supabase!.rpc('reminder_key')) as string | null
  const worker = await registration()
  if (!key || !worker) return 'notReady'
  // One left over from someone else, or from an older key, can't be used again.
  await (await subscription())?.unsubscribe()
  const device = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  try {
    await saveDevice(user, device)
    await saveReminders(user, (await readReminders(user)) ?? FIRST_CHOICES)
  } catch (error) {
    await device.unsubscribe()
    throw error
  }
  remember(user)
  return 'on'
}

export async function turnOffHere() {
  const device = await subscription()
  const mine = localStorage.getItem(OWNER)
  remember(null)
  if (!device) return
  // Works without internet too: the address stops working, and the server drops it the next time it tries.
  await device.unsubscribe()
  if (mine && supabase && navigator.onLine) await supabase.from('pushes').delete().eq('endpoint', device.endpoint).abortSignal(AbortSignal.timeout(4_000))
}

/** Run when the app opens: browsers sometimes change a device's address, and people travel. */
export async function keepReminders(user: string) {
  const owner = localStorage.getItem(OWNER)
  if (!owner) return
  if (owner !== user) return turnOffHere()
  const device = await subscription()
  if (!device || !navigator.onLine) return
  await saveDevice(user, device)
  const choices = await readReminders(user)
  if (choices) await saveReminders(user, choices)
}

/** Sends a real notification through the server, so it proves the whole way works. */
export async function sendTest(user: string) {
  const device = await subscription()
  if (!device) throw new Error('Reminders are off on this device')
  await saveDevice(user, device, true)
  // With only the app's public key, the same way the timer calls it.
  const answer = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/remind`, { method: 'POST', headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY } })
  if (!answer.ok) throw new Error(`The reminder function answered ${answer.status}`)
}
