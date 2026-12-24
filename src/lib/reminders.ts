import { addDays, daysBetween, formatTime, weekdayOf } from './dates'
import { daysOn, yearly, type Repeat } from './repeats'

// Works out which reminders a person should get right now, and what they say. It runs on the server
// (see supabase/functions/remind), because a closed app can't look at the clock.
// Reminders show on locked phones, so they never include money amounts or anything from the journal.

type Dated = { title: string; day: string }
type Timed = { id: string; title: string; day: string; start: string; repeat: Repeat | null; skipped: string[] | null }
type Subject = {
  id: string; title: string; firstDay: string; lastDay: string | null; skipped: string[]
  classTimes: { weekdays: number[]; start: string; place: string }[]
}
/** One person, as reminder_work() in setup.sql returns them. Only what isn't done yet is in here. */
export type Person = {
  id: string
  timezone: string
  /** Times are 'HH:MM', and null means off. */
  morning: string | null
  evening: string | null
  journal: string | null
  /** Minutes before a class or plan starts. */
  before: number | null
  /** Tasks, and chores with this person's name on them. */
  todo: Dated[]
  /** School deadlines and bills, which also get a warning ahead. */
  due: Dated[]
  /** Birthdays and other yearly days, as 'MM-DD'. Missing until the database has them. */
  yearly?: Dated[]
  /** The days that reached each health goal. A goal that isn't set is null, and all of it is when they didn't ask for this. */
  health?: { water: string[] | null; sleep: string[] | null } | null
  plans: Timed[]
  subjects: Subject[]
  /** Recent days with something written in the journal. The words themselves never leave the database. */
  written: string[]
}
/** The key stays the same for the same reminder, so it's only sent once. */
export type Reminder = { key: string; title: string; body: string; url: string }

const WARN_DAYS = [3, 1]
/** Birthdays get a week, so there's time to find a gift. */
const BIRTHDAY_DAYS = [7, 1]
const LATE_DAYS = 7
/** A summary that couldn't go out on time can still go out this many minutes later. */
const GRACE = 30
const NAMES = 4

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/** The day and time where the person is. A time zone nobody knows counts as UTC. */
export function localNow(now: Date, timezone: string) {
  const options = { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const
  let format: Intl.DateTimeFormat
  try {
    format = new Intl.DateTimeFormat('en-US', { ...options, timeZone: timezone })
  } catch {
    format = new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' })
  }
  const part = Object.fromEntries(format.formatToParts(now).map((p) => [p.type, p.value]))
  return { day: `${part.year}-${part.month}-${part.day}`, time: `${part.hour}:${part.minute}` }
}

function names(things: Dated[]) {
  const shown = things.slice(0, NAMES).map(({ title }) => (title.length > 40 ? `${title.slice(0, 39).trimEnd()}…` : title))
  const more = things.length - shown.length
  return shown.join(', ') + (more > 0 ? ` and ${more} more` : '')
}
const lines = (parts: [string, Dated[]][]) => parts.filter(([, things]) => things.length).map(([label, things]) => `${label}: ${names(things)}`).join('\n')
const count = (n: number) => (n === 1 ? '1 thing' : `${n} things`)

export function remindersFor(person: Person, now: Date): Reminder[] {
  const { day: today, time } = localNow(now, person.timezone)
  const clock = minutes(time)
  const isTime = (at: string | null): at is string => !!at && clock >= minutes(at) && clock < minutes(at) + GRACE
  const found: Reminder[] = []

  const all = [...person.todo, ...person.due].sort((a, b) => a.day.localeCompare(b.day))
  const dueToday = all.filter((thing) => thing.day === today)
  const late = all.filter((thing) => thing.day < today && daysBetween(thing.day, today) <= LATE_DAYS)
  const open = dueToday.length + late.length

  if (isTime(person.morning)) {
    const yearlyOn = (day: string) => (person.yearly ?? []).filter((date) => daysOn(yearly(date.day), day, day).length > 0)
    const birthdays = yearlyOn(today)
    const ahead = [1, 3, 7].map((days): [string, Dated[]] => {
      const day = addDays(today, days)
      return [days === 1 ? 'Tomorrow' : days === 7 ? 'In a week' : `In ${days} days`, [
        ...(BIRTHDAY_DAYS.includes(days) ? yearlyOn(day) : []), ...(WARN_DAYS.includes(days) ? person.due.filter((thing) => thing.day === day) : []),
      ]]
    })
    const body = lines([['Today', [...birthdays, ...dueToday]], ['Late', late], ...ahead])
    if (body) found.push({ key: `morning ${today} ${person.morning}`, title: open ? `${count(open)} for today` : birthdays.length ? 'A day to remember' : 'Coming up', body, url: '/' })
  }
  if (isTime(person.evening)) {
    const { water, sleep } = person.health ?? {}
    const goals = [water && !water.includes(today) && 'water', sleep && !sleep.includes(today) && 'sleep'].filter((goal) => !!goal).join(' and ')
    const body = [lines([['Today', dueToday], ['Late', late]]), goals && `Health goals not reached yet: ${goals}`].filter(Boolean).join('\n')
    if (body) found.push({ key: `evening ${today} ${person.evening}`, title: open ? `${count(open)} still open` : 'Before the day ends', body, url: open ? '/' : '/health' })
  }
  if (isTime(person.journal) && !person.written.includes(today)) {
    found.push({ key: `journal ${today} ${person.journal}`, title: 'How was your day?', body: 'Write a line or two in your journal.', url: `/journal/${today}/edit` })
  }
  if (person.before) {
    // Something just after midnight gets its reminder the evening before.
    for (const [day, start] of [[today, 0], [addDays(today, 1), 24 * 60]] as const) {
      for (const slot of startsOn(person, day)) {
        const wait = start + minutes(slot.start) - clock
        if (wait > 0 && wait <= person.before) found.push({ key: `start ${slot.id} ${day} ${slot.start}`, title: `${slot.title} at ${formatTime(slot.start)}`, body: slot.place || 'Coming up soon.', url: '/' })
      }
    }
  }
  return found
}

function startsOn({ plans, subjects }: Person, day: string) {
  return [
    ...plans
      .filter((plan) => (plan.repeat ? plan.day <= day && daysOn(plan.repeat, day, day, plan.skipped ?? []).length > 0 : plan.day === day))
      .map(({ id, title, start }) => ({ id, title, start, place: '' })),
    ...subjects
      .filter((subject) => subject.firstDay <= day && !(subject.lastDay && subject.lastDay < day) && !subject.skipped.includes(day))
      .flatMap(({ id, title, classTimes }) => classTimes.filter((time) => time.weekdays.includes(weekdayOf(day))).map(({ start, place }) => ({ id, title, start, place }))),
  ]
}
