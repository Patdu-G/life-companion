import Dexie, { type EntityTable, type Table, type Transaction } from 'dexie'
import { addDays, weekdayOf } from './dates'
import { databaseName } from './device'
import type { ModuleId } from './modules'
import type { MoodId } from './moods'
import { occasionsBetween, type Occasion } from './people'
import { daysOn, firstOn, nextId, type Repeat } from './repeats'

// Everything is saved on the device first, so the app works without internet.
// Sync (sync.ts) relies on three things here: ids are unique across devices,
// updatedAt moves forward on every edit, and deleting only sets deletedAt.
export type Saved = {
  id: string
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  /** The updatedAt of the version the account has. Missing until the first sync. */
  sent?: string
}

export type Task = Saved & {
  title: string
  /** The day it was planned for. Carrying over never changes this. Null for a goal step not planned yet. */
  day: string | null
  doneOn: string | null
  /** A goal's steps are tasks too, so ticking one in Today or in Goals is the same tick. */
  goalId?: string | null
  order?: number
  /** Only the one waiting to be done has this. Ticking it hands the repeat to the next one. */
  repeat?: Repeat | null
}

export type Goal = Saved & { title: string; finishBy: string | null; doneOn: string | null }

export type Plan = Saved & {
  title: string
  /** The first day, when it repeats. */
  day: string
  start: string
  end: string
  repeat?: Repeat | null
  /** Days a repeating plan is left out. */
  skipped?: string[] | null
}

/** One weekly meeting time, which can fall on several weekdays. Monday is 1. */
export type ClassTime = { weekdays: number[]; start: string; end: string; place: string }

export type Subject = Saved & {
  title: string
  classTimes: ClassTime[]
  firstDay: string
  lastDay: string | null
  /** Days with no class, such as holidays. */
  skipped: string[]
}

export type Deadline = Saved & { title: string; subjectId: string | null; day: string; doneOn: string | null }

export type Note = Saved & { subjectId: string; title: string; text: string }

/** A journal entry. Each day has one, with a mood, some words, or both. */
export type Entry = Saved & { day: string; mood: MoodId | null; text: string }

/** Someone to remember. Yearly days are 'MM-DD', without a year. */
export type Person = Saved & {
  title: string
  birthday: string | null
  dates: { title: string; day: string }[]
  /** Since when they've been waiting for an answer, or null when they aren't. */
  replySince: string | null
  replyNote: string
  repliedOn: string | null
}

/** One thing logged in Health. What the fields mean depends on the kind (see health.ts). */
export type Health = Saved & {
  kind: 'water' | 'sleep' | 'meal' | 'workout'
  day: string
  /** What was eaten, or what kind of workout. */
  title: string
  /** Which meal, or how the sleep felt. */
  part: string
  /** Glasses, or minutes of sleep or of a workout. */
  amount: number | null
  /** When someone fell asleep and woke up, if they know. */
  start: string | null
  end: string | null
  /** A note, or for water the device that counted it. */
  note: string
}

/** Money that came in or was spent, in whole centavos. */
export type Money = Saved & { kind: 'in' | 'out'; amount: number; category: string; note: string; day: string; forId?: string | null }

/** A bill to pay. It repeats like a task, but a late one never makes the next one skip a turn. */
export type Bill = Saved & { title: string; amount: number; day: string; repeat: Repeat | null; doneOn: string | null }
/** A bill the family shares in Home. doneBy is who paid it. */
export type HouseBill = Bill & { doneBy: string | null; addedBy: string | null }
/** Something to save up for. The money itself is in the ledger. */
export type Savings = Saved & { title: string; target: number; finishBy: string | null; doneOn: string | null }
/** The most to spend on a category each month. */
export type Limit = Saved & { category: string; amount: number }

/** Something on a list the family shares. Off the list, it's remembered for adding again. */
export type Item = Saved & {
  /** 'groceries', 'things', or the id of a list the family named. */
  list: string
  title: string
  amount: string
  price?: string | null
  link?: string | null
  onList: boolean
  addedBy: string | null
  /** Who ticked it, or null while it still needs doing. */
  tickedBy: string | null
}

/** A shared list the family named itself. */
export type NamedList = Saved & { title: string; addedBy: string | null }

/** Something to do at home that the family shares. It repeats the same way a task does. */
export type Chore = Saved & {
  title: string
  day: string
  repeat: Repeat | null
  /** Whose chore it is, or null when anyone can do it. */
  forId: string | null
  addedBy: string | null
  doneOn: string | null
  doneBy: string | null
}

export const db = new Dexie(databaseName) as Dexie & {
  tasks: EntityTable<Task, 'id'>
  plans: EntityTable<Plan, 'id'>
  subjects: EntityTable<Subject, 'id'>
  deadlines: EntityTable<Deadline, 'id'>
  notes: EntityTable<Note, 'id'>
  entries: EntityTable<Entry, 'id'>
  goals: EntityTable<Goal, 'id'>
  people: EntityTable<Person, 'id'>
  health: EntityTable<Health, 'id'>
  ledger: EntityTable<Money, 'id'>
  bills: EntityTable<Bill, 'id'>
  housebills: EntityTable<HouseBill, 'id'>
  savings: EntityTable<Savings, 'id'>
  limits: EntityTable<Limit, 'id'>
  items: EntityTable<Item, 'id'>
  chores: EntityTable<Chore, 'id'>
  lists: EntityTable<NamedList, 'id'>
  /** How far sync has read each table. */
  state: EntityTable<{ key: string; value: string }, 'key'>
}
db.version(1).stores({ tasks: 'id, day', plans: 'id, day' })
db.version(2).stores({ tasks: 'id, day, doneOn' })
db.version(3).stores({ subjects: 'id', deadlines: 'id, day', notes: 'id, subjectId' })
db.version(4).stores({ entries: 'id, day' })
db.version(5).stores({ tasks: 'id, day, doneOn, goalId', goals: 'id, finishBy' })
db.version(6).stores({ state: 'key' })
db.version(7).stores({ items: 'id, list' })
db.version(8).stores({ chores: 'id' })
// When a table gets new fields, the version before could have fetched rows without them, so read them all again.
const readAgain = (name: string) => async (tx: Transaction) => {
  await tx.table(name).toCollection().modify((row) => { delete row.sent })
  await tx.table('state').delete(`pulled:${name}`)
}
db.version(9).stores({ lists: 'id' }).upgrade(readAgain('items'))

db.version(10).stores({ ledger: 'id, day' })
db.version(11).stores({ bills: 'id', housebills: 'id', savings: 'id', limits: 'id' }).upgrade(readAgain('ledger'))
db.version(12).stores({ people: 'id' })
db.version(13).stores({ health: 'id, day' })

/** crypto.randomUUID is missing on plain http pages, such as when testing over Wi-Fi. */
export function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

/** One id made from several, always the same for the same ones. The last part stays, because repeats count it up (see nextId). */
export function mixIds(id: string, ...others: string[]) {
  const rest = others.map((other) => other.replaceAll('-', ''))
  const mixed = Array.from(id.replaceAll('-', '').slice(0, 20), (digit, i) => rest.reduce((sum, other) => sum ^ parseInt(other[i], 16), parseInt(digit, 16)).toString(16)).join('')
  return `${mixed.slice(0, 8)}-${mixed.slice(8, 12)}-${mixed.slice(12, 16)}-${mixed.slice(16, 20)}${id.slice(23)}`
}

const stamp = () => new Date().toISOString()
/** The time now, or just past an earlier edit when this device's clock is behind the one that made it. */
export const after = (previous: string) => {
  const now = stamp()
  return now > previous ? now : new Date(Date.parse(previous) + 1).toISOString()
}

/** Keeps two versions of someone's writing, without repeating what one already has. */
export const joinTexts = (a: string, b: string) => (a.includes(b) ? a : b.includes(a) ? b : `${a}\n\n${b}`)
export const fresh = (): Saved => {
  const now = stamp()
  return { id: newId(), createdAt: now, updatedAt: now, deletedAt: null }
}

type Editable<T extends Saved> = Partial<Omit<T, 'id' | 'createdAt' | 'updatedAt' | 'sent'>>
export const change = <T extends Saved>(table: EntityTable<T, 'id'>, id: string, part: Editable<T>) =>
  (table as unknown as Table<Saved, string>).update(id, (row) => {
    Object.assign(row, part, { updatedAt: after(row.updatedAt) })
  })

export const addTask = (task: Pick<Task, 'title' | 'day' | 'repeat'>) => db.tasks.add({ ...fresh(), doneOn: null, goalId: null, ...task })
export const changeTask = (id: string, part: Partial<Pick<Task, 'title' | 'day' | 'doneOn' | 'deletedAt' | 'repeat'>>) => change(db.tasks, id, part)
export const deleteTask = (id: string) => changeTask(id, { deletedAt: stamp() })
export const restoreTask = (id: string) => changeTask(id, { deletedAt: null })

// Tasks and chores repeat the same way.
type Repeating = Saved & { day: string | null; doneOn: string | null; repeat?: Repeat | null }
type Series = Table<Repeating, string>

/** Makes the next one of a repeating task or chore that was just finished. Runs inside a transaction. */
async function passOn(table: Series, task: Repeating, doneOn: string, everyTurn = false) {
  const { repeat } = task
  if (!repeat) return
  const id = nextId(task.id)
  const day = firstOn(repeat, addDays(task.day && (everyTurn || task.day > doneOn) ? task.day : doneOn, 1))
  const there = await table.get(id)
  if (day && (!there || there.deletedAt)) {
    const now = fresh()
    await table.put({ ...task, ...now, id, day, doneOn: null, sent: there?.sent, ...(there && { createdAt: there.createdAt, updatedAt: after(there.updatedAt) }) })
  }
}

/**
 * Ticks or unticks a task or chore. A repeating one makes its next one when ticked, and takes it back when unticked.
 * With everyTurn, as for bills, the next one follows the day it was for, even when that has passed too.
 */
export function tickSeries<T extends Repeating>(of: EntityTable<T, 'id'>, id: string, doneOn: string | null, part: Partial<T> = {}, everyTurn = false) {
  const table = of as unknown as Series
  const edit = (which: string, now: Partial<Repeating>) => change(table as unknown as EntityTable<Repeating, 'id'>, which, now)
  return db.transaction('rw', table, async () => {
    const task = await table.get(id)
    if (!task) return
    if (doneOn) {
      await passOn(table, task, doneOn, everyTurn)
      await edit(id, { ...part, doneOn, repeat: null })
      return
    }
    const next = await table.get(nextId(id))
    const takeBack = next?.repeat && !next.doneOn && !next.deletedAt
    if (takeBack) await edit(next.id, { deletedAt: stamp() })
    await edit(id, { ...part, doneOn: null, ...(takeBack && { repeat: next.repeat }) })
  })
}
export const tickTask = (id: string, doneOn: string | null) => tickSeries(db.tasks, id, doneOn)

/** A device that hasn't updated yet ticks a repeating task without making the next one, so make it here. */
export const fillRepeats = () =>
  db.transaction('rw', db.tasks, async () => {
    for (const task of await db.tasks.filter((t) => !!t.repeat && !!t.doneOn && !t.deletedAt).toArray()) {
      await passOn(db.tasks as unknown as Series, task, task.doneOn!)
      await changeTask(task.id, { repeat: null })
    }
  })

export const addPlan = (plan: Pick<Plan, 'title' | 'day' | 'start' | 'end' | 'repeat'>) => db.plans.add({ ...fresh(), ...plan })
export const changePlan = (id: string, part: Partial<Pick<Plan, 'title' | 'day' | 'start' | 'end' | 'deletedAt' | 'repeat' | 'skipped'>>) => change(db.plans, id, part)
export const deletePlan = (id: string) => changePlan(id, { deletedAt: stamp() })
export const restorePlan = (id: string) => changePlan(id, { deletedAt: null })
/** Leaves a repeating plan out of one day, or puts it back. */
export const skipPlan = (id: string, day: string, skip: boolean) =>
  db.transaction('rw', db.plans, async () => {
    const plan = await db.plans.get(id)
    if (!plan) return
    const others = (plan.skipped ?? []).filter((d) => d !== day)
    await changePlan(id, { skipped: skip ? [...others, day].sort() : others })
  })

export const addSubject = (subject: Omit<Subject, keyof Saved | 'skipped'>) => db.subjects.add({ ...fresh(), skipped: [], ...subject })
export const changeSubject = (id: string, part: Editable<Subject>) => change(db.subjects, id, part)
export async function setSkipped(id: string, day: string, skip: boolean) {
  const subject = await db.subjects.get(id)
  if (!subject) return
  const others = subject.skipped.filter((d) => d !== day)
  await changeSubject(id, { skipped: skip ? [...others, day].sort() : others })
}

export const addDeadline = (deadline: Pick<Deadline, 'title' | 'subjectId' | 'day'>) => db.deadlines.add({ ...fresh(), doneOn: null, ...deadline })
export const changeDeadline = (id: string, part: Editable<Deadline>) => change(db.deadlines, id, part)

export const addNote = (note: Pick<Note, 'subjectId' | 'title' | 'text'>) => db.notes.add({ ...fresh(), ...note })
export const changeNote = (id: string, part: Editable<Note>, startedFrom?: string) =>
  db.transaction('rw', db.notes, async () => {
    const note = await db.notes.get(id)
    if (note) await change(db.notes, id, { ...part, ...keepBoth(note.text, part.text, startedFrom) })
  })

export const changeEntry = (id: string, part: Editable<Entry>) => change(db.entries, id, part)
export async function entriesBetween(first: string, last: string) {
  const entries = await db.entries.where('day').between(first, last, true, true).toArray()
  return entries.filter((e) => !e.deletedAt).sort(byDay)
}
/**
 * Adds the day's entry or changes the one already there, so a day never gets two.
 * startedFrom is the text the form opened with. If other words synced in since then, both are kept.
 */
export const saveEntry = (day: string, part: Partial<Pick<Entry, 'mood' | 'text' | 'deletedAt'>>, startedFrom?: string) =>
  db.transaction('rw', db.entries, async () => {
    const [entry] = await entriesBetween(day, day)
    if (!entry) await db.entries.add({ ...fresh(), day, mood: null, text: '', ...part })
    else await changeEntry(entry.id, { ...part, ...keepBoth(entry.text, part.text, startedFrom) })
  })
const keepBoth = (now: string, mine?: string, startedFrom?: string) =>
  mine !== undefined && startedFrom !== undefined && now !== startedFrom ? { text: joinTexts(now, mine) } : {}

export type GoalWithSteps = Goal & { steps: Task[] }
/** Goals with the nearest finish date first, and ones without a date last. */
export async function allGoals(): Promise<GoalWithSteps[]> {
  const [goals, steps] = await Promise.all([db.goals.toArray(), db.tasks.where('goalId').above('').toArray()])
  return goals
    .filter((g) => !g.deletedAt)
    .sort((a, b) => (a.finishBy ?? '9999').localeCompare(b.finishBy ?? '9999') || a.createdAt.localeCompare(b.createdAt))
    .map((g) => ({
      ...g,
      steps: steps
        .filter((s) => s.goalId === g.id && !s.deletedAt)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt.localeCompare(b.createdAt)),
    }))
}
const newStep = (goalId: string, title: string, order: number): Task => ({ ...fresh(), title, day: null, doneOn: null, goalId, order })
export const addGoal = (goal: Pick<Goal, 'title' | 'finishBy'>, steps: string[]) =>
  db.transaction('rw', db.goals, db.tasks, async () => {
    const id = await db.goals.add({ ...fresh(), doneOn: null, ...goal })
    await db.tasks.bulkAdd(steps.map((title, i) => newStep(id, title, i)))
    return id
  })
export const addStep = (goalId: string, title: string) =>
  db.transaction('rw', db.tasks, async () => {
    const steps = await db.tasks.where('goalId').equals(goalId).toArray()
    await db.tasks.add(newStep(goalId, title, Math.max(-1, ...steps.map((s) => s.order ?? 0)) + 1))
  })
export const changeGoal = (id: string, part: Editable<Goal>) => change(db.goals, id, part)

/** A task with a day, and the name of its goal when it's a step. */
export type DayTask = Task & { day: string; goal: string }
const withGoal = (tasks: Task[], goals: Goal[]) =>
  tasks.map((t) => ({ ...t, goal: goals.find((g) => g.id === t.goalId && !g.deletedAt)?.title ?? '' }))

const byDay = <T extends { day: string; createdAt: string }>(a: T, b: T) =>
  a.day.localeCompare(b.day) || a.createdAt.localeCompare(b.createdAt)

/** Today's tasks, plus any earlier ones still unfinished. Finished ones stay until the day ends. */
export async function tasksForToday(today: string) {
  // Steps without a day aren't in this index, so they stay out of Today until they're sent.
  const [tasks, goals] = await Promise.all([db.tasks.where('day').belowOrEqual(today).toArray(), db.goals.toArray()])
  return (withGoal(tasks, goals) as DayTask[]).filter((t) => !t.deletedAt && (!t.doneOn || t.doneOn === today)).sort(byDay)
}

/** Something with a time on one day: a plan, or one meeting of a weekly class. */
export type Slot = { key: string; day: string; title: string; start: string; end: string; place: string; to: string }

const planSlot = (p: Plan, day = p.day): Slot => ({
  key: `${p.id}-${day}`, day, title: p.title, start: p.start, end: p.end, place: '', to: `/plans/${p.id}${p.repeat ? `?day=${day}` : ''}`,
})

/** Days from first to last, plus the next one after them, so a monthly one is never out of sight. */
function comingDays(repeat: Repeat, start: string, first: string, last: string, today: string, lookAhead: boolean, skipped?: string[] | null) {
  const days = daysOn(repeat, start > first ? start : first, last, skipped ?? [])
  const next = lookAhead && !days.some((day) => day > today) && firstOn(repeat, start > last ? start : addDays(last, 1), skipped ?? [])
  return next ? [...days, next] : days
}

/** Repeating plans are worked out from their rule, like classes. */
async function planSlots(first: string, last: string, today: string, repeatsUntil = last) {
  const plans = await db.plans.where('day').belowOrEqual(last).toArray()
  return plans.filter((p) => !p.deletedAt).flatMap((p) =>
    p.repeat
      ? comingDays(p.repeat, p.day, first, repeatsUntil, today, last > repeatsUntil, p.skipped).map((day) => planSlot(p, day))
      : p.day >= first ? [planSlot(p)] : [])
}

/** Works out class days from the weekly times instead of saving every meeting. */
export function classSlots(subject: Subject, first: string, last: string): Slot[] {
  const from = first > subject.firstDay ? first : subject.firstDay
  const until = subject.lastDay && subject.lastDay < last ? subject.lastDay : last
  const slots: Slot[] = []
  for (let day = from; day <= until; day = addDays(day, 1)) {
    if (subject.skipped.includes(day)) continue
    subject.classTimes.forEach((time, i) => {
      if (!time.weekdays.includes(weekdayOf(day))) return
      slots.push({ key: `${subject.id}-${day}-${i}`, day, title: subject.title, start: time.start, end: time.end, place: time.place, to: `/school/subjects/${subject.id}?day=${day}` })
    })
  }
  return slots.sort(byStart)
}

const byStart = (a: Slot, b: Slot) => (a.day + a.start).localeCompare(b.day + b.start)

export async function allSubjects() {
  const subjects = await db.subjects.toArray()
  return subjects.filter((s) => !s.deletedAt).sort((a, b) => a.title.localeCompare(b.title))
}

export async function scheduleForDay(day: string, withClasses = true) {
  const [plans, subjects] = await Promise.all([planSlots(day, day, day), withClasses ? allSubjects() : []])
  return [...plans, ...subjects.flatMap((s) => classSlots(s, day, day))].sort(byStart)
}

export type NamedDeadline = Deadline & { subject: string }
const named = (deadlines: Deadline[], subjects: Subject[]): NamedDeadline[] =>
  deadlines
    .filter((d) => !d.deletedAt)
    .sort(byDay)
    .map((d) => ({ ...d, subject: subjects.find((s) => s.id === d.subjectId)?.title ?? '' }))

/** Unfinished deadlines, late ones first. Ones finished today stay until the day ends. */
export async function openDeadlines(today: string) {
  const [deadlines, subjects] = await Promise.all([db.deadlines.toArray(), allSubjects()])
  return named(deadlines, subjects).filter((d) => !d.doneOn || d.doneOn === today)
}

export type DayItems = { schedule: Slot[]; tasks: (Task & { goal: string })[]; deadlines: NamedDeadline[]; goals: Goal[]; occasions: Occasion[] }

/**
 * Everything the calendar shows between two days, grouped by day.
 * Past days list the tasks finished on them, because unfinished ones have moved to today.
 * Classes and repeats can go on without end, so they stop at repeatsUntil.
 * Areas the person hid are left out.
 */
export async function itemsByDay(first: string, last: string, today: string, repeatsUntil = last, hidden: readonly ModuleId[] = []) {
  const shows = (area: ModuleId) => !hidden.includes(area)
  // A yearly day further off than this would fill the list after this week. People has them all.
  const near = last > repeatsUntil ? addDays(repeatsUntil, 31) : last
  const [plans, planned, repeating, finished, deadlines, subjects, goals, occasions] = await Promise.all([
    planSlots(first, last, today, repeatsUntil),
    db.tasks.where('day').between(first > today ? first : today, last, true, true).toArray(),
    db.tasks.filter((t) => !!t.repeat && !!t.day && !t.doneOn && !t.deletedAt).toArray(),
    db.tasks.where('doneOn').between(first, last, true, true).toArray(),
    shows('school') ? db.deadlines.where('day').between(first, last, true, true).toArray() : [],
    shows('school') ? allSubjects() : [],
    db.goals.toArray(),
    shows('people') ? occasionsBetween(first, near) : [],
  ])
  const days: Record<string, DayItems> = {}
  const on = (day: string) => (days[day] ??= { schedule: [], tasks: [], deadlines: [], goals: [], occasions: [] })
  const slots = [...plans, ...subjects.flatMap((s) => classSlots(s, first, repeatsUntil))]
  for (const slot of slots.sort(byStart)) on(slot.day).schedule.push(slot)
  // Later days of a repeating task. A daily one shows only its next day, or it would fill the whole calendar.
  const later = repeating.flatMap((t) => {
    const start = addDays(t.day! > today ? t.day! : today, 1)
    const next = firstOn(t.repeat!, start)
    const days = t.repeat!.every !== 'day'
      ? comingDays(t.repeat!, start, first, repeatsUntil, today, last > repeatsUntil && t.day! <= today)
      : t.day! <= today && next && first <= next && next <= last ? [next] : []
    return days.map((day) => ({ ...t, day }))
  })
  for (const t of (withGoal([...planned, ...later], goals) as DayTask[]).sort(byDay)) if (!t.deletedAt && !(t.doneOn && t.day > today)) on(t.day).tasks.push(t)
  for (const t of withGoal(finished, goals).sort((a, b) => a.createdAt.localeCompare(b.createdAt))) if (!t.deletedAt && t.doneOn! < today) on(t.doneOn!).tasks.push(t)
  for (const d of named(deadlines, subjects)) on(d.day).deadlines.push(d)
  for (const o of occasions) on(o.day).occasions.push(o)
  if (shows('goals')) for (const g of goals) if (!g.deletedAt && g.finishBy && first <= g.finishBy && g.finishBy <= last) on(g.finishBy).goals.push(g)
  return days
}
