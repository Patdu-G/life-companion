import Dexie from 'dexie'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { supabase, useAccount } from './account'
import { databaseName } from './device'
import { keepReminders } from './notifications'
import { readChoices, usePreferences, type Preferences } from './preferences'
import { check, hasUnsent, supabaseFamily, supabaseServer, syncEntries, syncFamily, SyncError } from './sync'

export type SyncStatus = 'syncing' | 'synced' | 'offline' | 'problem'

const STARTED = `${databaseName}:started`
/** How often to look for changes from other devices while the app is on screen. */
const EVERY = 30_000
const AFTER_AN_EDIT = 1_000
/** How long a new device waits to hear whether this account has already answered the first questions. */
const PATIENCE = 8_000

const SyncContext = createContext<{
  status: SyncStatus
  /** The first questions have been answered, here or on another device. */
  started: boolean
  checking: boolean
  start: () => void
  syncNow: () => void
} | null>(null)

export function SyncProvider({ children }: { children: ReactNode }) {
  const account = useAccount()
  const googleName = account.status === 'signedIn' ? firstName(account.account.name) : ''
  const userId = account.status === 'signedIn' ? account.account.id : null
  const { preferences, setPreferences } = usePreferences()
  const [status, setStatus] = useState<SyncStatus>('syncing')
  const [checking, setChecking] = useState(true)
  const [started, setStarted] = useState(() => localStorage.getItem(STARTED) !== null)
  const latest = useRef({ preferences, started })
  latest.current = { preferences, started }

  const start = useCallback(() => {
    localStorage.setItem(STARTED, 'yes')
    setStarted(true)
  }, [])

  /** Returns the name the account has now, which a new device doesn't know until this finishes. */
  const syncPreferences = useCallback(async (user: string): Promise<string> => {
    const client = supabase!.from('preferences')
    const row = check(await client.select('*').eq('user_id', user).limit(1)).at(0)
    const mine = latest.current.preferences
    if (row) {
      const theirs = fromRow(row)
      if (theirs.updatedAt !== mine.sent && theirs.updatedAt >= mine.updatedAt) setPreferences((now) => (now.updatedAt === mine.updatedAt ? theirs : now))
      if (!latest.current.started) start()
      if (theirs.updatedAt >= mine.updatedAt || mine.updatedAt === mine.sent) return theirs.name
    }
    // Before the first questions are answered there is nothing worth saving.
    if (!row && !latest.current.started) return mine.name
    const { theme, mode, tabs, hidden, healthGoals, studying, name, updatedAt } = mine
    const saved = check(await client.upsert({ user_id: user, theme, mode, tabs, hidden, health_goals: healthGoals, studying, name, updated_at: updatedAt }).select())
    // Changed again while this was going up: keep the change, and the next sync sends it.
    if (saved[0]) setPreferences((now) => (now.updatedAt === updatedAt ? fromRow(saved[0]) : now))
    return name
  }, [setPreferences, start])

  const running = useRef<string | null>(null)
  const again = useRef(false)
  const sync = useCallback(async (user: string) => {
    if (!navigator.onLine) {
      setStatus('offline')
      setChecking(false)
      return
    }
    if (running.current) {
      again.current = true
      return
    }
    running.current = user
    try {
      // Entries still sync when only the preferences fail.
      const preferences = syncPreferences(user).finally(() => setChecking(false))
      const [look, entries, family] = await Promise.allSettled([
        preferences,
        syncEntries(supabaseServer(supabase!, user)),
        preferences.then((name) => syncFamily(supabaseFamily(supabase!, user), { id: user, name: name || googleName })),
      ])
      if (entries.status === 'rejected') throw entries.reason
      if (look.status === 'rejected') throw look.reason
      if (family.status === 'rejected') throw family.reason
      setStatus('synced')
    } catch (error) {
      const offline = error instanceof SyncError && error.offline
      if (!offline) console.error('Sync failed', error)
      setStatus(offline ? 'offline' : 'problem')
      again.current = false
    } finally {
      running.current = null
    }
    if (again.current) {
      again.current = false
      void sync(user)
    }
  }, [syncPreferences, googleName])

  useEffect(() => {
    if (!userId) return
    const look = () => { if (document.visibilityState === 'visible') void sync(userId) }
    let waiting = 0
    // Fires for every save, including the ones sync makes, so check that something needs sending.
    const onSave = () => {
      clearTimeout(waiting)
      waiting = window.setTimeout(async () => { if (await hasUnsent()) void sync(userId) }, AFTER_AN_EDIT)
    }
    void sync(userId)
    void keepReminders(userId).catch(() => {})
    const timer = setInterval(look, EVERY)
    const patience = setTimeout(() => setChecking(false), PATIENCE)
    document.addEventListener('visibilitychange', look)
    window.addEventListener('online', look)
    Dexie.on('storagemutated', onSave)
    return () => {
      clearInterval(timer)
      clearTimeout(patience)
      clearTimeout(waiting)
      document.removeEventListener('visibilitychange', look)
      window.removeEventListener('online', look)
      Dexie.on('storagemutated').unsubscribe(onSave)
    }
  }, [userId, sync])

  const lookUnsent = started && preferences.updatedAt !== preferences.sent
  useEffect(() => {
    if (!userId || !lookUnsent) return
    const timer = setTimeout(() => void sync(userId), AFTER_AN_EDIT)
    return () => clearTimeout(timer)
  }, [userId, lookUnsent, preferences.updatedAt, sync])

  const syncNow = useCallback(() => {
    if (!userId) return
    setStatus('syncing')
    void sync(userId)
  }, [userId, sync])
  return <SyncContext.Provider value={{ status, started, checking, start, syncNow }}>{children}</SyncContext.Provider>
}

const firstName = (name: string) => name.split(/[\s@]/)[0] || 'Someone'

function fromRow(row: Record<string, unknown>): Preferences {
  const updatedAt = new Date(row.updated_at as string).toISOString()
  return { ...readChoices(row), updatedAt, sent: updatedAt }
}

export function useSync() {
  const value = useContext(SyncContext)
  if (!value) throw new Error('useSync needs SyncProvider above it')
  return value
}

/** What to call the person, or nothing when nobody is signed in. */
export function useName() {
  const account = useAccount()
  const { name } = usePreferences().preferences
  return account.status === 'signedIn' ? name || firstName(account.account.name) : ''
}
