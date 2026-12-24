import type { IconName } from '../components/Icon'

export const MODULES = [
  { id: 'calendar', path: '/calendar', name: 'Calendar', note: 'Your week and month', icon: 'calendar' },
  { id: 'school', path: '/school', name: 'School', note: 'Classes, deadlines and notes', icon: 'school' },
  { id: 'journal', path: '/journal', name: 'Journal', note: 'Entries and mood', icon: 'journal' },
  { id: 'goals', path: '/goals', name: 'Goals', note: 'Goals and small steps', icon: 'goals' },
  { id: 'health', path: '/health', name: 'Health', note: 'Sleep, water, meals and workouts', icon: 'heart' },
  { id: 'people', path: '/people', name: 'People', note: 'Birthdays, and replies you owe', icon: 'people' },
  { id: 'home', path: '/home', name: 'Home', note: 'Chores, lists and bills for your family', icon: 'home' },
  { id: 'money', path: '/money', name: 'Money', note: "Spending, bills, savings and what's left", icon: 'money' },
] as const satisfies readonly { id: string; path: string; name: string; note: string; icon: IconName }[]

export type ModuleId = (typeof MODULES)[number]['id']

/** Today and More are always in the bar, so three places are left. */
export const MAX_TABS = 3
