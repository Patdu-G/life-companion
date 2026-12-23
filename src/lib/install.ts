import { useSyncExternalStore } from 'react'
import { registerSW } from 'virtual:pwa-register'
import { isForm } from './paths'

/** Keeps the app on the device, and swaps in a new version when nobody is looking. */
export function keepOnDevice() {
  let ready = false
  let registration: ServiceWorkerRegistration | undefined
  const update = registerSW({
    onNeedRefresh: () => { ready = true },
    onRegisteredSW: (_url, r) => { registration = r },
  })
  document.addEventListener('visibilitychange', () => {
    // Updating reloads the app, so it waits until the app is in the background and no form is open.
    if (document.visibilityState === 'hidden') {
      if (ready && !isForm(window.location.pathname)) void update(true)
    } else if (navigator.onLine) registration?.update().catch(() => {})
  })
  // Asks the browser not to clear this app's entries when space runs low.
  void navigator.storage?.persist?.().catch(() => {})
}

type InstallEvent = Event & { prompt: () => Promise<void> }
let offer: InstallEvent | null = null
const listeners = new Set<() => void>()
const setOffer = (next: InstallEvent | null) => {
  offer = next
  listeners.forEach((tell) => tell())
}
// Android and laptop browsers say when they can install the app with one tap. iPhones never do.
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  setOffer(event as InstallEvent)
})
window.addEventListener('appinstalled', () => setOffer(null))

/** Opens the browser's own install question, or null when the browser can't do that. */
export function useInstall() {
  const event = useSyncExternalStore((tell) => {
    listeners.add(tell)
    return () => listeners.delete(tell)
  }, () => offer)
  return event && (() => {
    // Each offer works only once.
    setOffer(null)
    void event.prompt()
  })
}

/** True when the app was opened from its own icon. */
export const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
