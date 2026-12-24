import { addDays, daysBetween } from './dates'
import { change, db, fresh, type Person } from './db'
import { daysOn, firstOn, yearly } from './repeats'

// People are private to each person, even from family, so what's planned for someone stays a surprise.

/** A birthday or another day that comes back every year, on one day it falls on. */
export type Occasion = { key: string; personId: string; title: string; label: string; day: string }
type Yearly = { title: string; label: string; day: string }

/** How long before an occasion Today starts to mention it. */
const NOTICE = 7

const daysOf = (person: Pick<Person, 'title' | 'birthday' | 'dates'>): Yearly[] => [
  ...(person.birthday ? [{ title: `${person.title}'s birthday`, label: 'Birthday', day: person.birthday }] : []),
  ...person.dates.map((date) => ({ title: `${date.title}, ${person.title}`, label: date.title, day: date.day })),
]
const occasion = (person: Person, date: Yearly, i: number, day: string): Occasion => ({ key: `${person.id} ${i} ${day}`, personId: person.id, title: date.title, label: date.label, day })
const byDay = (a: Occasion, b: Occasion) => a.day.localeCompare(b.day) || a.title.localeCompare(b.title)

export async function allPeople() {
  return (await db.people.filter((person) => !person.deletedAt).toArray()).sort((a, b) => a.title.localeCompare(b.title))
}

export async function occasionsBetween(first: string, last: string): Promise<Occasion[]> {
  return (await allPeople()).flatMap((person) =>
    daysOf(person).flatMap((date, i) => daysOn(yearly(date.day), first, last).map((day) => occasion(person, date, i, day)))).sort(byDay)
}

/** Everyone with the next day to remember for each, the nearest first. People without one come last. */
export async function peopleByNext(today: string): Promise<(Person & { next: Occasion | null })[]> {
  return (await allPeople())
    .map((person) => ({ ...person, next: daysOf(person).map((date, i) => occasion(person, date, i, firstOn(yearly(date.day), today)!)).sort(byDay)[0] ?? null }))
    .sort((a, b) => (a.next?.day ?? '9999').localeCompare(b.next?.day ?? '9999') || a.title.localeCompare(b.title))
}

/** What Today says: the ones today, and the ones close enough to get ready for. */
export async function occasionsForToday(today: string) {
  const all = await occasionsBetween(today, addDays(today, NOTICE))
  return { today: all.filter((o) => o.day === today), soon: all.filter((o) => o.day > today) }
}
export function inDays(day: string, today: string) {
  const days = daysBetween(today, day)
  return days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`
}

type Parts = Pick<Person, 'title' | 'birthday' | 'dates'>
type Reply = Pick<Person, 'replySince' | 'replyNote' | 'repliedOn'>
const NO_REPLY: Reply = { replySince: null, replyNote: '', repliedOn: null }
export const addPerson = (parts: Parts & Partial<Reply>) => db.people.add({ ...fresh(), ...NO_REPLY, ...parts })
export const changePerson = (id: string, parts: Partial<Parts & Reply & Pick<Person, 'deletedAt'>>) => change(db.people, id, parts)

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
/** Notes that someone is waiting for an answer. A new name is added to People. */
export const oweReply = (name: string, note: string, today: string) =>
  db.transaction('rw', db.people, async () => {
    const reply: Reply = { replySince: today, replyNote: note.trim(), repliedOn: null }
    const known = (await allPeople()).find((person) => same(person.title, name))
    if (known) await changePerson(known.id, reply)
    else await addPerson({ title: name.trim(), birthday: null, dates: [], ...reply })
  })

/** Everyone still waiting, the longest first. One answered today stays until the day ends. */
export async function repliesNow(today: string) {
  return (await allPeople())
    .filter((person) => person.replySince && (!person.repliedOn || person.repliedOn === today))
    .sort((a, b) => a.replySince!.localeCompare(b.replySince!))
}
export const tickReply = (id: string, repliedOn: string | null) => changePerson(id, { repliedOn })
