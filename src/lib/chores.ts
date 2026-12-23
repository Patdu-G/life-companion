import { change, db, fresh, tickSeries, type Chore } from './db'

// Chores the whole family shares. Sync sends them to everyone in the family (see syncFamily).

const byDay = (a: Chore, b: Chore) => a.day.localeCompare(b.day) || a.createdAt.localeCompare(b.createdAt)

/** Everything still to do, soonest first, then what was done today. Finished ones stay until the day ends. */
export async function allChores(today: string) {
  const chores = await db.chores.filter((c) => !c.deletedAt && (!c.doneOn || c.doneOn === today)).toArray()
  return chores.sort((a, b) => Number(!!a.doneOn) - Number(!!b.doneOn) || byDay(a, b))
}

/** The ones with this person's name that are due by today. */
export async function myChores(today: string, me: string) {
  return (await allChores(today)).filter((c) => c.forId === me && (c.day <= today || c.doneOn))
}

export const addChore = (chore: Pick<Chore, 'title' | 'day' | 'repeat' | 'forId' | 'addedBy'>) =>
  db.chores.add({ ...fresh(), doneOn: null, doneBy: null, ...chore })
export const changeChore = (id: string, part: Partial<Pick<Chore, 'title' | 'day' | 'repeat' | 'forId' | 'deletedAt'>>) => change(db.chores, id, part)

/** Ticks a chore as done by someone, or unticks it. A repeating one makes its next one. */
export const tickChore = (id: string, doneOn: string | null, me: string) => tickSeries(db.chores, id, doneOn, { doneBy: doneOn && me })
