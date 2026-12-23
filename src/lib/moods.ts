import type { IconName } from '../components/Icon'

/** Saved as numbers, low to high, so the words can change later. */
export const MOODS = [
  { id: 1, name: 'Low', feeling: 'Feeling low', icon: 'mood-low' },
  { id: 2, name: 'Meh', feeling: 'Feeling meh', icon: 'mood-meh' },
  { id: 3, name: 'Okay', feeling: 'Feeling okay', icon: 'mood-okay' },
  { id: 4, name: 'Good', feeling: 'Feeling good', icon: 'mood-good' },
  { id: 5, name: 'Great', feeling: 'Feeling great', icon: 'mood-great' },
] as const satisfies readonly { id: number; name: string; feeling: string; icon: IconName }[]

export type MoodId = (typeof MOODS)[number]['id']
export const moodOf = (id: MoodId | null) => MOODS.find((m) => m.id === id)
