import type { Table } from 'dexie'
import { formatDay, formatMonthName, formatTime, readDay, WEEKDAYS } from './dates'
import { after, db, mixIds, type Bill, type Entry, type Goal, type Health, type Limit, type Chore, type HouseBill, type Item, type Money, type NamedList, type Note, type Deadline, type Person, type Plan, type Saved, type Savings, type Subject, type Task } from './db'
import { formatLength, glasses, mealName, MEALS } from './health'
import { GROCERIES, THINGS } from './home'
import { categoryName, formatAmount, isSavings } from './money'
import { MOODS } from './moods'
import { repeatText } from './repeats'
import { joinSameDays, readFamily, TABLES, type TableName } from './sync'

// A backup is one web page. A person can open it and read it, and the app can restore from
// the copy of the entries tucked inside it. Phones can share a web page, but not a data file.
const APP = 'life-companion'
const VERSION = 1

type Rows = {
  tasks: Task[]; plans: Plan[]; subjects: Subject[]; deadlines: Deadline[]; notes: Note[]; entries: Entry[]; goals: Goal[]; people: Person[]; health: Health[]; ledger: Money[]
  bills: Bill[]; savings: Savings[]; limits: Limit[]
}
/** owner is the account it came from, or null when nobody was signed in. */
export type Backup = { app: typeof APP; version: number; savedAt: string; owner: string | null; rows: Rows }

const tableOf = (name: TableName) => db[name] as unknown as Table<Saved, string>
const countOf = (rows: Rows) => TABLES.reduce((sum, name) => sum + rows[name].length, 0)

export async function makeBackup(owner: string | null): Promise<Backup> {
  const rows = {} as Record<TableName, unknown[]>
  await db.transaction('r', TABLES.map(tableOf), async () => {
    for (const name of TABLES) {
      const all = await tableOf(name).toArray()
      // `sent` is about this device and its account, so it has no meaning in a file.
      rows[name] = all.filter((row) => !row.deletedAt).map(({ sent: _, ...row }) => row)
    }
  })
  return { app: APP, version: VERSION, savedAt: new Date().toISOString(), owner, rows: rows as Rows }
}

/** What the family shares, only for reading. It belongs to everyone, so one person's file never puts it back. */
export type SharedHome = { names: Record<string, string>; items: Item[]; lists: NamedList[]; chores: Chore[]; bills: HouseBill[] }

/** Null when they aren't in a family. */
export async function readHome(): Promise<SharedHome | null> {
  const family = await readFamily()
  if (!family) return null
  const kept = <T extends Saved>(rows: T[]) => rows.filter((row) => !row.deletedAt).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const [items, lists, chores, bills] = await db.transaction('r', [db.items, db.lists, db.chores, db.housebills], () =>
    Promise.all([db.items.toArray(), db.lists.toArray(), db.chores.toArray(), db.housebills.toArray()]))
  return {
    names: Object.fromEntries(family.members.map((m) => [m.id, m.name])),
    items: kept(items).filter((item) => item.onList), lists: kept(lists), chores: kept(chores), bills: kept(bills),
  }
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }
const safe = (text: string) => text.replace(/[&<>"]/g, (c) => ESCAPES[c])
const fullDay = (day: string) => `${formatDay(day)}, ${day.slice(0, 4)}`
const section = (title: string, body: string) => (body ? `<h2>${title}</h2>\n${body}\n` : '')
const yearlyDay = (monthDay: string) => `${formatMonthName(Number(monthDay.slice(0, 2)))} ${Number(monthDay.slice(3))}`
const list = (items: string[]) => (items.length ? `<ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul>` : '')
const words = (text: string) => (text ? `<p class="words">${safe(text)}</p>` : '')
const byDay = (a: { day: string | null }, b: { day: string | null }) => (b.day ?? '').localeCompare(a.day ?? '')

function homeText({ names, items, lists, chores, bills }: SharedHome) {
  const by = (id: string | null) => (id && names[id] ? ` by ${safe(names[id])}` : '')
  const part = (title: string, rows: string[]) => (rows.length ? `<h3>${title}</h3>${list(rows)}` : '')
  const on = (id: string) => items.filter((i) => i.list === id).map((i) =>
    [i.title, i.amount, i.price, i.link, i.tickedBy && 'ticked'].filter((x) => !!x).map((x) => safe(x!)).join(', '))
  const parts = [
    part('Groceries', on(GROCERIES)),
    part('Things to buy', on(THINGS)),
    ...lists.map((l) => `<h3>${safe(l.title)}</h3>${list(on(l.id)) || '<p>Nothing on this list.</p>'}`),
    part('Chores', [...chores].sort(byDay).map((c) =>
      [safe(c.title), c.doneOn ? `done ${fullDay(c.doneOn)}${by(c.doneBy)}` : `for ${fullDay(c.day)}`, c.forId && names[c.forId] && `${safe(names[c.forId])}'s chore`, c.repeat && repeatText(c.repeat).toLowerCase()].filter(Boolean).join(', '))),
    part('Household bills', [...bills].sort(byDay).map((b) =>
      `${safe(b.title)}, ${formatAmount(b.amount)}, due ${fullDay(b.day)}${b.doneOn ? `, paid ${fullDay(b.doneOn)}${by(b.doneBy)}` : ''}${b.repeat ? `, ${repeatText(b.repeat).toLowerCase()}` : ''}`)),
  ].join('')
  return parts && `<p>Your family shares these. They're here to read, and the app can't bring them back from this file.</p>${parts}`
}

/** One line for each day. Every device counts its own water, so it's added up here. */
function healthText(rows: Health[]) {
  // Within a day: the night, meals from breakfast on, then workouts. The rows themselves come in no order.
  const kinds = ['sleep', 'meal', 'workout', 'water']
  const place = (row: Health) => kinds.indexOf(row.kind) * 10 + MEALS.findIndex((meal) => meal.id === row.part)
  const sorted = [...rows].sort((a, b) => byDay(a, b) || place(a) - place(b) || a.createdAt.localeCompare(b.createdAt))
  return [...new Set(sorted.map((row) => row.day))].map((day) => {
    const all = sorted.filter((row) => row.day === day)
    const water = all.reduce((sum, row) => (row.kind === 'water' ? sum + (row.amount ?? 0) : sum), 0)
    return `${fullDay(day)}: ` + [water && glasses(water), ...all.map((row) =>
      row.kind === 'sleep' ? `slept ${formatLength(row.amount ?? 0)}${row.start && row.end ? ` (${formatTime(row.start)} to ${formatTime(row.end)})` : ''}${row.part ? `, felt ${safe(row.part)}` : ''}`
        : row.kind === 'meal' ? `${mealName(row.part).toLowerCase()}: ${safe(row.title)}`
          : row.kind === 'workout' ? `${safe(row.title)} for ${formatLength(row.amount ?? 0)}${row.note ? `, ${safe(row.note)}` : ''}` : '')].filter(Boolean).join('. ')
  })
}

/** The backup as a page to read, newest first, with the entries themselves at the end for restoring. */
export function toPage(backup: Backup, name: string, home: SharedHome | null = null) {
  const { tasks, plans, subjects, deadlines, notes, entries, goals, people, health, ledger, bills, savings, limits } = backup.rows
  const taskText = (t: Task) =>
    [safe(t.title), t.doneOn ? `done ${fullDay(t.doneOn)}` : t.day && `for ${fullDay(t.day)}`, t.repeat && repeatText(t.repeat).toLowerCase()].filter(Boolean).join(', ')
  const deadlineText = (d: Deadline) => `${safe(d.title)}, due ${fullDay(d.day)}${d.doneOn ? ', done' : ''}`
  const goalIds = new Set(goals.map((g) => g.id))
  const subjectIds = new Set(subjects.map((s) => s.id))
  const saved = new Date(backup.savedAt)
  const body = [
    section('Journal', [...entries].sort(byDay).map((e) => {
      const mood = MOODS.find((m) => m.id === e.mood)?.name
      return `<h3>${fullDay(e.day)}</h3>${mood ? `<p>Mood: ${mood}</p>` : ''}${words(e.text)}`
    }).join('\n')),
    section('Goals', goals.map((g) =>
      `<h3>${safe(g.title)}</h3>${g.doneOn ? `<p>Finished ${fullDay(g.doneOn)}</p>` : g.finishBy ? `<p>Finish by ${fullDay(g.finishBy)}</p>` : ''}${list(tasks.filter((t) => t.goalId === g.id).map(taskText))}`).join('\n')),
    section('Tasks', list(tasks.filter((t) => !t.goalId || !goalIds.has(t.goalId)).sort(byDay).map(taskText))),
    section('Plans', list([...plans].sort(byDay).map((p) =>
      `${safe(p.title)}, ${p.repeat ? `${repeatText(p.repeat).toLowerCase()} from ` : ''}${fullDay(p.day)}, ${formatTime(p.start)} to ${formatTime(p.end)}`))),
    section('People', list([...people].sort((a, b) => a.title.localeCompare(b.title)).map((p) =>
      [safe(p.title), p.birthday && `birthday ${yearlyDay(p.birthday)}`, ...p.dates.map((d) => `${safe(d.title)} ${yearlyDay(d.day)}`), p.replySince && !p.repliedOn && `waiting for a reply${p.replyNote ? ` about ${safe(p.replyNote)}` : ''}`].filter(Boolean).join(', ')))),
    section('Health', list(healthText(health))),
    section('Money', list([...ledger].sort(byDay).map((m) =>
      `${fullDay(m.day)}: ${isSavings(m) ? (m.kind === 'in' ? 'took out' : 'saved') : m.kind === 'in' ? 'received' : 'spent'} ${formatAmount(m.amount)}, ${categoryName(m.kind, m.category)}${m.note ? `, ${safe(m.note)}` : ''}`))),
    section('Bills', list([...bills].sort(byDay).map((b) =>
      `${safe(b.title)}, ${formatAmount(b.amount)}, due ${fullDay(b.day)}${b.doneOn ? `, paid ${fullDay(b.doneOn)}` : ''}${b.repeat ? `, ${repeatText(b.repeat).toLowerCase()}` : ''}`))),
    section('Savings goals', list(savings.map((g) => `${safe(g.title)}, ${formatAmount(g.target)}${g.doneOn ? `, bought ${fullDay(g.doneOn)}` : g.finishBy ? `, by ${fullDay(g.finishBy)}` : ''}`))),
    section('Monthly limits', list(limits.map((l) => `${categoryName('out', l.category)}, ${formatAmount(l.amount)}`))),
    section('School', subjects.map((s) => {
      const times = s.classTimes.map((t) => `${WEEKDAYS.filter((d) => t.weekdays.includes(d.id)).map((d) => d.long).join(', ')}, ${formatTime(t.start)} to ${formatTime(t.end)}${t.place ? `, ${safe(t.place)}` : ''}`)
      const due = deadlines.filter((d) => d.subjectId === s.id).map(deadlineText)
      return `<h3>${safe(s.title)}</h3>${list(times)}${list(due)}${notes.filter((n) => n.subjectId === s.id).map((n) => `<h4>${safe(n.title || 'Untitled note')}</h4>${words(n.text)}`).join('')}`
    }).join('\n')),
    section('Home', home ? homeText(home) : ''),
    section('Other deadlines', list(deadlines.filter((d) => !d.subjectId || !subjectIds.has(d.subjectId)).map(deadlineText))),
    section('Other notes', notes.filter((n) => !subjectIds.has(n.subjectId)).map((n) => `<h3>${safe(n.title || 'Untitled note')}</h3>${words(n.text)}`).join('')),
  ].join('')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Life companion backup</title>
<style>
body { max-width: 42rem; margin: 0 auto; padding: 1.5rem; font: 1.0625rem/1.6 system-ui, sans-serif; color: #2b2118; background: #fff; overflow-wrap: anywhere; }
h2 { margin: 2.5rem 0 0.5rem; padding-top: 1rem; border-top: 2px solid #2b2118; }
h3 { margin: 1.5rem 0 0.25rem; } h4 { margin: 1rem 0 0.25rem; } p { margin: 0.25rem 0; }
.words { white-space: pre-wrap; }
</style>
</head>
<body>
<h1>${name ? `${safe(name)}'s life companion` : 'Life companion'}</h1>
<p>Saved on ${saved.toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short' })}. Keep this file somewhere private.</p>
<p>To bring these entries back, open the app and go to Settings, then Backup.</p>
${body || '<p>There were no entries yet.</p>\n'}<script type="application/json" id="${APP}">${JSON.stringify(backup).replace(/</g, '\\u003c')}</script>
</body>
</html>
`
}

export class BackupError extends Error {}

// A file can be cut short or changed by hand, and one odd value could stop a screen from opening.
type Check = (value: unknown) => boolean
const text: Check = (v) => typeof v === 'string'
const day: Check = (v) => typeof v === 'string' && readDay(v) !== null
const clock: Check = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
const id: Check = (v) => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v)
const moment: Check = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v) && !Number.isNaN(Date.parse(v))
const weekday: Check = (v) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 7
const money: Check = (v) => Number.isSafeInteger(v) && (v as number) > 0
const monthDay: Check = (v) => typeof v === 'string' && readDay(`2024-${v}`) !== null
const listOf = (check: Check): Check => (v) => Array.isArray(v) && v.every(check)
const maybe = (check: Check): Check => (v) => v === null || v === undefined || check(v)
const shaped = (shape: Record<string, Check>): Check => (v) =>
  typeof v === 'object' && v !== null && Object.entries(shape).every(([key, check]) => check((v as Record<string, unknown>)[key]))
const repeat: Check = (v) => shaped({ until: maybe(day) })(v) && (
  shaped({ every: (e) => e === 'day' })(v) ||
  shaped({ every: (e) => e === 'week', weekdays: (w) => listOf(weekday)(w) && (w as unknown[]).length > 0 })(v) ||
  shaped({ every: (e) => e === 'month', monthDay: (m) => Number.isInteger(m) && (m as number) >= 1 && (m as number) <= 31 })(v) ||
  shaped({ every: (e) => e === 'year', month: (m) => Number.isInteger(m) && (m as number) >= 1 && (m as number) <= 12, monthDay: (m) => Number.isInteger(m) && (m as number) >= 1 && (m as number) <= 31 })(v))
const SHAPES: Record<TableName, Record<string, Check>> = {
  tasks: { title: text, day: maybe(day), doneOn: maybe(day), goalId: maybe(id), order: maybe(Number.isInteger), repeat: maybe(repeat) },
  plans: { title: text, day, start: clock, end: clock, repeat: maybe(repeat), skipped: maybe(listOf(day)) },
  subjects: { title: text, classTimes: listOf(shaped({ weekdays: listOf(weekday), start: clock, end: clock, place: text })), firstDay: day, lastDay: maybe(day), skipped: listOf(day) },
  deadlines: { title: text, subjectId: maybe(id), day, doneOn: maybe(day) },
  notes: { subjectId: id, title: text, text },
  entries: { day, mood: (v) => v === null || MOODS.some((m) => m.id === v), text },
  goals: { title: text, finishBy: maybe(day), doneOn: maybe(day) },
  people: { title: text, birthday: maybe(monthDay), dates: listOf(shaped({ title: text, day: monthDay })), replySince: maybe(day), replyNote: text, repliedOn: maybe(day) },
  health: { kind: (v) => v === 'water' || v === 'sleep' || v === 'meal' || v === 'workout', day, title: text, part: text, amount: maybe((v) => Number.isInteger(v) && (v as number) >= 0), start: maybe(clock), end: maybe(clock), note: text },
  ledger: { kind: (v) => v === 'in' || v === 'out', amount: money, category: text, note: text, day, forId: maybe(id) },
  bills: { title: text, amount: money, day, repeat: maybe(repeat), doneOn: maybe(day) },
  savings: { title: text, target: money, finishBy: maybe(day), doneOn: maybe(day) },
  limits: { category: text, amount: money },
}

/** Keeps only the fields the app knows, or nothing when the row can't be used. */
function cleanRow(name: TableName, row: unknown): Saved | null {
  const shape = { id, createdAt: moment, updatedAt: moment, ...SHAPES[name] }
  if (!shaped(shape)(row)) return null
  const from = row as Record<string, unknown>
  return { ...Object.fromEntries(Object.keys(shape).map((key) => [key, from[key] ?? null])), deletedAt: null } as unknown as Saved
}

/** Reads a backup file. `damaged` counts entries that couldn't be read and are left out. */
export function readBackup(page: string): { backup: Backup; count: number; damaged: number } {
  const inside = page.match(/<script type="application\/json" id="life-companion">(.*?)<\/script>/s)?.[1]
  let found: Partial<Backup> | null = null
  try {
    found = inside ? JSON.parse(inside) : null
  } catch {
    throw new BackupError('This backup file is damaged, so it can\'t be read. Nothing was changed.')
  }
  if (found?.app !== APP || typeof found.version !== 'number') throw new BackupError("This isn't a Life companion backup. Pick the file you saved from this app.")
  if (found.version > VERSION) throw new BackupError('This backup is from a newer version of the app. Close the app, open it again, then retry.')
  if (!moment(found.savedAt) || typeof found.rows !== 'object' || !found.rows) throw new BackupError('This backup file is damaged, so it can\'t be read. Nothing was changed.')
  let damaged = 0
  const rows = {} as Record<TableName, Saved[]>
  for (const name of TABLES) {
    const all: unknown[] = Array.isArray(found.rows[name]) ? found.rows[name] : []
    rows[name] = all.map((row) => cleanRow(name, row)).filter((row) => row !== null)
    damaged += all.length - rows[name].length
  }
  const backup = { app: APP, version: found.version, savedAt: found.savedAt!, owner: id(found.owner) ? found.owner! : null, rows: rows as unknown as Rows } as Backup
  return { backup, count: countOf(backup.rows), damaged }
}

/**
 * Entry ids belong to one account online. For another account, each id is mixed with both
 * account ids, so restoring the same file twice still finds the entries it made the first time.
 */
function forAccount(rows: Rows, from: string | null, to: string | null): Rows {
  if (!from || !to || from === to) return rows
  const move = (value: string | null | undefined) => (value ? mixIds(value, from, to) : value)
  return Object.fromEntries(TABLES.map((name) => [name, (rows[name] as Saved[]).map((row) => {
    const { goalId, subjectId, forId } = row as Saved & { goalId?: string | null; subjectId?: string | null; forId?: string | null }
    return { ...row, id: move(row.id), ...(goalId && { goalId: move(goalId) }), ...(subjectId && { subjectId: move(subjectId) }), ...(forId && { forId: move(forId) }) }
  })])) as Rows
}

/** What restoring would bring back: entries this device doesn't have, or has as deleted. */
async function missing(name: TableName, rows: Saved[]) {
  const here = await tableOf(name).bulkGet(rows.map((row) => row.id))
  return rows.flatMap((row, i) => {
    const local = here[i]
    if (local && !local.deletedAt) return []
    // A deleted entry is still on the device and may be newer than the file, so it comes back as it was.
    return [local ? { ...local, deletedAt: null, updatedAt: after(local.updatedAt) } : row]
  })
}

export async function countMissing(backup: Backup, owner: string | null) {
  const rows = forAccount(backup.rows, backup.owner, owner)
  let count = 0
  for (const name of TABLES) count += (await missing(name, rows[name])).length
  return count
}

/** Brings back what's missing. Entries still in the app are never changed. */
export async function restoreBackup(backup: Backup, owner: string | null) {
  const rows = forAccount(backup.rows, backup.owner, owner)
  const count = await db.transaction('rw', TABLES.map(tableOf), async () => {
    let count = 0
    for (const name of TABLES) {
      const back = await missing(name, rows[name])
      if (back.length) await tableOf(name).bulkPut(back)
      count += back.length
    }
    return count
  })
  // A day can have a new entry by now. The two become one, with both texts.
  await joinSameDays()
  return count
}
