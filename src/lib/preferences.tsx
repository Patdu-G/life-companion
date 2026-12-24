import { createContext, useContext, useEffect, useLayoutEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { after } from './db'
import { databaseName } from './device'
import { NO_GOALS, readGoals, type HealthGoals } from './health'
import { MAX_TABS, MODULES, type ModuleId } from './modules'

export type Theme = 'earthy' | 'wood'
export type Mode = 'light' | 'dark' | 'match'
export type Preferences = {
  theme: Theme
  mode: Mode
  tabs: ModuleId[]
  /** Areas this person doesn't use. They're left out everywhere, but nothing in them is deleted. */
  hidden: ModuleId[]
  healthGoals: HealthGoals
  /** The answer to "Are you studying?", or null before it's asked. */
  studying: boolean | null
  /** What to call them. Empty means the first name on their Google account. */
  name: string
  updatedAt: string
  /** The updatedAt of the version the account has. */
  sent?: string
}
export type Choices = Omit<Preferences, 'updatedAt' | 'sent'>

// Each account on a shared device has its own look and tabs.
// index.html reads this key too, before React starts.
const KEY = `${databaseName}:preferences`
// Choices never changed here lose to any the account already has.
const NEVER = new Date(0).toISOString()
const DEFAULTS: Preferences = { theme: 'earthy', mode: 'match', tabs: ['calendar', 'school', 'journal'], hidden: [], healthGoals: NO_GOALS, studying: null, name: '', updatedAt: NEVER }

/** Fills in anything missing or unknown, from this device or from an account a newer version wrote to. */
export function readChoices(saved: Record<string, unknown>): Choices {
  const { tabs } = saved
  const hidden = MODULES.map((m) => m.id).filter((id) => Array.isArray(saved.hidden) && saved.hidden.includes(id))
  return {
    theme: saved.theme === 'wood' ? 'wood' : 'earthy',
    mode: saved.mode === 'light' || saved.mode === 'dark' ? saved.mode : 'match',
    tabs: Array.isArray(tabs) ? MODULES.map((m) => m.id).filter((id) => tabs.includes(id) && !hidden.includes(id)).slice(0, MAX_TABS) : DEFAULTS.tabs,
    hidden,
    // The account calls it health_goals, and this device healthGoals.
    healthGoals: readGoals(saved.healthGoals ?? saved.health_goals),
    studying: typeof saved.studying === 'boolean' ? saved.studying : null,
    name: typeof saved.name === 'string' ? saved.name : '',
  }
}

function load(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return { ...readChoices(saved), updatedAt: saved.updatedAt ?? NEVER, sent: saved.sent }
  } catch {
    return DEFAULTS
  }
}

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')

const PreferencesContext = createContext<{
  preferences: Preferences
  shownMode: 'light' | 'dark'
  update: (change: Partial<Choices>) => void
  /** Used by sync, which must not count as a change made here. */
  setPreferences: Dispatch<SetStateAction<Preferences>>
} | null>(null)

/** The bar at the top of the phone matches whatever is right under it. */
export function paintTopBar() {
  const root = document.documentElement
  const color = getComputedStyle(root).getPropertyValue('sky' in root.dataset ? '--sky1' : '--bg')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color.trim())
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState(load)
  const [phoneIsDark, setPhoneIsDark] = useState(darkQuery.matches)

  useEffect(() => {
    const onChange = () => setPhoneIsDark(darkQuery.matches)
    darkQuery.addEventListener('change', onChange)
    return () => darkQuery.removeEventListener('change', onChange)
  }, [])

  const { theme, mode } = preferences
  const shownMode = mode === 'match' ? (phoneIsDark ? 'dark' : 'light') : mode

  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.theme = theme
    root.dataset.mode = shownMode
    paintTopBar()
  }, [theme, shownMode])

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(preferences))
    } catch {
      // Private browsing can block storage. The choice still works until the app closes.
    }
  }, [preferences])

  const update = (change: Partial<Choices>) => setPreferences((old) => ({ ...old, ...change, updatedAt: after(old.updatedAt) }))

  return (
    <PreferencesContext.Provider value={{ preferences, shownMode, update, setPreferences }}>{children}</PreferencesContext.Provider>
  )
}

export function usePreferences() {
  const value = useContext(PreferencesContext)
  if (!value) throw new Error('usePreferences needs PreferencesProvider above it')
  return value
}

/** Says whether an area is on for this person. */
export function useShows() {
  const { hidden } = usePreferences().preferences
  return (area: ModuleId) => !hidden.includes(area)
}
