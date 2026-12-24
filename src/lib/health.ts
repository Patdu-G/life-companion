import { addDays, weekOf } from './dates'
import { change, db, fresh, newId, type Health } from './db'

// Health is private to each person. Each thing logged is its own row, so two devices can add to the same day without internet.

export const FELT = [
  { id: 'bad', name: 'Bad', icon: 'mood-low' },
  { id: 'okay', name: 'Okay', icon: 'mood-okay' },
  { id: 'good', name: 'Good', icon: 'mood-good' },
] as const
export type Felt = (typeof FELT)[number]['id']
export const MEALS = [
  { id: 'breakfast', name: 'Breakfast' },
  { id: 'lunch', name: 'Lunch' },
  { id: 'dinner', name: 'Dinner' },
  { id: 'snack', name: 'Snack' },
] as const
export type Meal = (typeof MEALS)[number]['id']
export const mealName = (id: string) => MEALS.find((meal) => meal.id === id)?.name ?? 'Meal'
/** Offered as buttons. Anything else is typed. */
export const WORKOUTS = ['Walk', 'Run', 'Gym', 'Bike', 'Sports']

/** Each one is optional. Sleep is in minutes a night, water in glasses a day, and workouts count for a week. */
export type HealthGoals = { water: number | null; sleep: number | null; workouts: number | null }
export const GOALS = {
  water: { first: 8, step: 1, least: 1, most: 20 },
  sleep: { first: 480, step: 30, least: 240, most: 720 },
  workouts: { first: 3, step: 1, least: 1, most: 14 },
} satisfies Record<keyof HealthGoals, { first: number; step: number; least: number; most: number }>
export const NO_GOALS: HealthGoals = { water: null, sleep: null, workouts: null }
/** Goals saved by this app, or none for anything that doesn't make sense. */
export function readGoals(saved: unknown): HealthGoals {
  const from = typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {}
  const read = (key: keyof HealthGoals) => {
    const value = from[key]
    return typeof value === 'number' && value >= GOALS[key].least && value <= GOALS[key].most ? Math.round(value) : null
  }
  return { water: read('water'), sleep: read('sleep'), workouts: read('workouts') }
}

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
/** From falling asleep to waking up, which is usually past midnight. */
export const sleepLength = (start: string, end: string) => (minutes(end) - minutes(start) + 24 * 60) % (24 * 60)
export function formatLength(length: number) {
  const [hours, rest] = [Math.floor(length / 60), Math.round(length % 60)]
  return [hours > 0 && `${hours} h`, (rest > 0 || !hours) && `${rest} min`].filter(Boolean).join(' ')
}
/** The same for the big number at the top. */
export const shortLength = (length: number) => formatLength(length).replace(' h', 'h').replace(' min', 'm')
export const glasses = (count: number) => (count === 1 ? '1 glass' : `${count} glasses`)

export type HealthDay = { water: number; sleep: Health | null; meals: Health[]; workouts: Health[] }
const EMPTY: HealthDay = { water: 0, sleep: null, meals: [], workouts: [] }

/** Everything between two days, by day. Days with nothing are left out. */
export async function healthBetween(first: string, last: string) {
  const rows = (await db.health.where('day').between(first, last, true, true).toArray()).filter((row) => !row.deletedAt).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const days: Record<string, HealthDay> = {}
  for (const row of rows) {
    const day = (days[row.day] ??= { ...EMPTY, meals: [], workouts: [] })
    // Each device counts its own glasses, so together they're the whole day.
    if (row.kind === 'water') day.water += row.amount ?? 0
    // Two devices may both have added the same night. The newest one counts.
    else if (row.kind === 'sleep') day.sleep = !day.sleep || row.updatedAt > day.sleep.updatedAt ? row : day.sleep
    else if (row.kind === 'meal') day.meals.push(row)
    else if (row.kind === 'workout') day.workouts.push(row)
  }
  const order = MEALS.map((meal) => meal.id) as string[]
  for (const day of Object.values(days)) day.meals.sort((a, b) => order.indexOf(a.part) - order.indexOf(b.part))
  return days
}
export const healthOn = async (day: string): Promise<HealthDay> => (await healthBetween(day, day))[day] ?? EMPTY
/** Today only shows Health to people who use it. */
export const usesHealth = async () => (await db.health.filter((row) => !row.deletedAt).first()) !== undefined
export const workoutsInWeek = async (day: string) => {
  const week = weekOf(day)
  return Object.values(await healthBetween(week[0], week[6])).reduce((sum, d) => sum + d.workouts.length, 0)
}

const DEVICE = 'device'
/** Adds a glass, or takes one back. */
export const changeWater = (day: string, by: 1 | -1) =>
  db.transaction('rw', db.health, db.state, async () => {
    let device = (await db.state.get(DEVICE))?.value
    if (!device) await db.state.put({ key: DEVICE, value: (device = newId()) })
    const rows = await db.health.where('day').equals(day).filter((row) => row.kind === 'water' && !row.deletedAt).toArray()
    const mine = rows.find((row) => row.note === device)
    if (by === 1) {
      if (mine) await changeHealth(mine.id, { amount: (mine.amount ?? 0) + 1 })
      else await addHealth({ kind: 'water', day, amount: 1, note: device })
      return
    }
    const from = [mine, ...rows].find((row) => (row?.amount ?? 0) > 0)
    if (from) await changeHealth(from.id, { amount: from.amount! - 1 })
  })

type Parts = Pick<Health, 'kind' | 'day'> & Partial<Pick<Health, 'title' | 'part' | 'amount' | 'start' | 'end' | 'note'>>
export const addHealth = (parts: Parts) => db.health.add({ ...fresh(), title: '', part: '', amount: null, start: null, end: null, note: '', ...parts })
export const changeHealth = (id: string, parts: Partial<Omit<Parts, 'kind'> & Pick<Health, 'deletedAt'>>) => change(db.health, id, parts)

/** One night for each day. The hours are kept too, for when the times aren't known. */
export const saveSleep = (day: string, sleep: { start: string | null; end: string | null; amount: number; part: Felt | '' }) =>
  db.transaction('rw', db.health, async () => {
    const { sleep: saved } = await healthOn(day)
    if (saved) await changeHealth(saved.id, sleep)
    else await addHealth({ kind: 'sleep', day, ...sleep })
  })
/** Takes away the night, and any second copy of it from another device. Returns a way to undo it. */
export const deleteSleep = (day: string) =>
  db.transaction('rw', db.health, async () => {
    const rows = await db.health.where('day').equals(day).filter((row) => row.kind === 'sleep' && !row.deletedAt).toArray()
    for (const row of rows) await changeHealth(row.id, { deletedAt: new Date().toISOString() })
    return async () => { for (const row of rows) await changeHealth(row.id, { deletedAt: null }) }
  })

export type Average = { sleep: number | null; water: number | null; workouts: number }
/** The seven days that end on a day. Nights and water that weren't added don't count as zero. */
export async function averages(last: string): Promise<Average> {
  const days = Object.values(await healthBetween(addDays(last, -6), last))
  const mean = (all: number[]) => (all.length ? all.reduce((a, b) => a + b, 0) / all.length : null)
  return {
    sleep: mean(days.flatMap((d) => (d.sleep?.amount ? [d.sleep.amount] : []))),
    water: mean(days.flatMap((d) => (d.water ? [d.water] : []))),
    workouts: days.reduce((sum, d) => sum + d.workouts.length, 0),
  }
}
