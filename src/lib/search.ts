import type { EntityTable } from 'dexie'
import type { IconName } from '../components/Icon'
import { dayOf, formatFullDay, formatShortDay, formatTime, formatWeekdays } from './dates'
import { db, type Saved } from './db'
import { formatLength, mealName } from './health'
import { GROCERIES, THINGS } from './home'
import type { ModuleId } from './modules'
import { categoryIcon, categoryName, formatAmount, isSavings } from './money'
import { moodOf } from './moods'
import { peopleByNext } from './people'
import { repeatText } from './repeats'
import { readFamily } from './sync'

// Search reads what's on this device, so it works without internet and the words typed never leave it.

const GROUPS = ['Tasks', 'Plans', 'Deadlines', 'Subjects', 'Notes', 'Journal', 'Goals', 'People', 'Health', 'Money', 'Bills', 'Savings goals', 'Home'] as const
export type Group = (typeof GROUPS)[number]

/** One thing that can be found, and where it opens. */
export type Found = {
  id: string
  group: Group
  to: string
  icon: IconName
  area?: ModuleId
  mood?: number | null
  title: string
  /** The line under the title. */
  note: string
  /** Longer writing. Results show only the part around the word. */
  text?: string
  /** Other words that find it, such as the category of some spending. */
  tags?: string
  /** Words that narrow a search down but don't find it alone, such as the subject of a note. */
  about?: string
  day: string
  done?: boolean
}

const tidy = (text: string) => text.normalize('NFC').replace(/\s+/g, ' ').trim()
/** Small letters without accents, so "nino" finds "Niño". Every letter keeps its place, so results can mark the match. */
const fold = (text: string) => Array.from({ length: text.length }, (_, i) => {
  const letter = text[i] === '’' ? "'" : text[i].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  return letter.length === 1 ? letter : text[i]
}).join('')

/** The words to look for. Empty until there are two letters, because one letter finds nearly everything. */
export function wordsOf(typed: string) {
  const words = [...new Set(fold(tidy(typed)).split(' ').filter(Boolean))]
  return words.join('').length < 2 ? [] : words
}

/** Repeating things leave a finished copy each time. Those show as one, with how often it was done. */
function joinDone<T extends { title: string; doneOn: string | null }>(rows: T[], word: string) {
  const finished = new Map<string, T[]>()
  for (const row of rows) if (row.doneOn) finished.set(fold(tidy(row.title)), [...(finished.get(fold(tidy(row.title))) ?? []), row])
  return [
    ...rows.filter((row) => !row.doneOn).map((row) => ({ row, ended: null })),
    ...[...finished.values()].map((same) => {
      const row = same.reduce((a, b) => (b.doneOn! > a.doneOn! ? b : a))
      return { row, ended: (when: string) => (same.length > 1 ? `${word} ${same.length} times, last on ${when}` : `${word} on ${when}`) }
    }),
  ]
}

/** Everything on this device that can be found. */
export async function readEverything(today: string, hidden: readonly ModuleId[] = []): Promise<Found[]> {
  const kept = async <T extends Saved>(table: EntityTable<T, 'id'>) => ((await table.toArray()) as T[]).filter((row) => !row.deletedAt)
  const [family, people, health, tasks, plans, subjects, deadlines, notes, entries, goals, ledger, bills, savings, housebills, chores, items, lists] = await Promise.all([
    readFamily(), peopleByNext(today), kept(db.health), kept(db.tasks), kept(db.plans), kept(db.subjects), kept(db.deadlines), kept(db.notes), kept(db.entries), kept(db.goals),
    kept(db.ledger), kept(db.bills), kept(db.savings), kept(db.housebills), kept(db.chores), kept(db.items), kept(db.lists),
  ])
  const date = (day: string) => formatFullDay(day, today)
  const shortDate = (day: string) => `${formatShortDay(day)}${day.slice(0, 4) === today.slice(0, 4) ? '' : `, ${day.slice(0, 4)}`}`
  const join = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(', ')
  const names = (rows: (Saved & { title: string })[]) => new Map<string | null | undefined, string>(rows.map((row) => [row.id, row.title]))
  const subjectOf = names(subjects), goalOf = names(goals)
  const listOf = names(lists).set(GROCERIES, 'Groceries').set(THINGS, 'Things to buy')
  const billIds = new Set([...bills, ...housebills].map((bill) => bill.id))
  const billFound = (group: Group, rows: typeof bills, path: string, area: ModuleId, start = ''): Found[] =>
    joinDone(rows, 'paid').map(({ row, ended }) => {
      const when = ended ? ended(date(row.doneOn!)) : `due ${date(row.day)}`
      return { id: row.id, group, to: `${path}/${row.id}`, icon: 'bill', area, title: row.title, note: join(start, formatAmount(row.amount), when), tags: start, about: date(row.day), day: row.doneOn ?? row.day, done: !!row.doneOn }
    })

  const all: Found[] = [
    // Deleting a goal leaves the steps that were never planned, and nobody can see those any more.
    ...joinDone(tasks.filter((task) => task.day || goalOf.has(task.goalId)), 'Done').map(({ row, ended }): Found => {
      const goal = goalOf.get(row.goalId)
      const when = ended ? ended(date(row.doneOn!)) : row.day ? `For ${date(row.day)}` : 'Not planned yet'
      return { id: row.id, group: 'Tasks', to: `/tasks/${row.id}`, icon: ended ? 'check' : 'today', title: row.title, note: goal ? `${when}. A step of ${goal}` : when, about: `${goal ?? ''} ${row.day ? date(row.day) : ''}`, day: row.doneOn ?? row.day ?? '', done: !!row.doneOn }
    }),
    ...plans.map((plan): Found => ({
      id: plan.id, group: 'Plans', to: `/plans/${plan.id}`, icon: 'calendar', area: 'calendar', title: plan.title, note: join(plan.repeat ? repeatText(plan.repeat) : date(plan.day), formatTime(plan.start)), about: date(plan.day), day: plan.day,
    })),
    ...deadlines.map((deadline): Found => ({
      id: deadline.id, group: 'Deadlines', to: `/school/deadlines/${deadline.id}`, icon: 'flag', area: 'school', title: deadline.title,
      note: join(subjectOf.get(deadline.subjectId), deadline.doneOn ? `done on ${date(deadline.doneOn)}` : `due ${date(deadline.day)}`).replace(/^./, (first) => first.toUpperCase()),
      about: `${subjectOf.get(deadline.subjectId) ?? ''} ${date(deadline.day)}`, day: deadline.day, done: !!deadline.doneOn,
    })),
    ...subjects.map((subject): Found => ({
      id: subject.id, group: 'Subjects', to: `/school/subjects/${subject.id}`, icon: 'school', area: 'school', title: subject.title,
      note: subject.classTimes.map((time) => join(formatWeekdays(time.weekdays), formatTime(time.start), time.place)).join('. ') || 'No class times', tags: subject.classTimes.map((time) => time.place).join(' '), day: subject.firstDay,
    })),
    // Deleting a subject takes its notes away too.
    ...notes.filter((note) => subjectOf.has(note.subjectId)).map((note): Found => ({
      id: note.id, group: 'Notes', to: `/school/notes/${note.id}`, icon: 'note', area: 'school', title: note.title || 'Untitled note', note: subjectOf.get(note.subjectId)!, text: note.text, about: subjectOf.get(note.subjectId), day: dayOf(new Date(note.updatedAt)),
    })),
    ...entries.map((entry): Found => {
      const mood = moodOf(entry.mood)
      return { id: entry.id, group: 'Journal', to: `/journal/${entry.day}`, icon: mood?.icon ?? 'journal', area: 'journal', mood: entry.mood, title: date(entry.day), note: mood?.feeling ?? '', text: entry.text, about: mood?.feeling, day: entry.day }
    }),
    ...goals.map((goal): Found => ({
      id: goal.id, group: 'Goals', to: `/goals/${goal.id}`, icon: 'goals', area: 'goals', title: goal.title, note: goal.doneOn ? `Finished on ${date(goal.doneOn)}` : goal.finishBy ? `Finish by ${date(goal.finishBy)}` : 'No end date', day: goal.doneOn ?? goal.finishBy ?? '', done: !!goal.doneOn,
    })),
    ...people.map((person): Found => {
      const waits = person.replySince && !person.repliedOn
      return {
        id: person.id, group: 'People', to: `/people/${person.id}`, icon: person.next ? 'gift' : 'person', area: 'people', title: person.title,
        note: join(person.next && `${person.next.label} on ${date(person.next.day)}`, waits && 'waiting for a reply') || 'No dates yet',
        tags: [person.birthday && 'birthday', ...person.dates.map((d) => d.title), waits && `reply ${person.replyNote}`].filter(Boolean).join(' '), about: person.next ? date(person.next.day) : '', day: person.next?.day ?? '',
      }
    }),
    // Water and sleep have no words to find.
    ...health.filter((row) => row.kind === 'meal' || row.kind === 'workout').map((row): Found => {
      const isMeal = row.kind === 'meal'
      const what = isMeal ? mealName(row.part) : formatLength(row.amount ?? 0)
      return { id: row.id, group: 'Health', to: `/health/${isMeal ? 'meals' : 'workouts'}/${row.id}?day=${row.day}`, icon: isMeal ? 'food' : 'workout', area: 'health', title: row.title, note: join(what, shortDate(row.day)), text: isMeal ? '' : row.note, tags: isMeal ? what : 'workout', about: date(row.day), day: row.day }
    }),
    // Payments show under their bill, and money moved into savings under its goal.
    ...ledger.filter((row) => !isSavings(row) && !(row.forId && billIds.has(row.forId))).map((row): Found => {
      const category = categoryName(row.kind, row.category)
      return { id: row.id, group: 'Money', to: `/money/${row.id}`, icon: categoryIcon(row.category), area: 'money', title: row.note || category, note: join(`${row.kind === 'in' ? '+' : '−'}${formatAmount(row.amount)}`, row.note && category, shortDate(row.day)), tags: category, about: date(row.day), day: row.day }
    }),
    ...billFound('Bills', bills, '/money/bills', 'money'),
    ...savings.map((goal): Found => ({
      id: goal.id, group: 'Savings goals', to: `/money/savings/${goal.id}`, icon: 'flag', area: 'money', title: goal.title, note: goal.doneOn ? `Bought on ${date(goal.doneOn)}` : `Saving for ${formatAmount(goal.target)}`, day: goal.doneOn ?? goal.finishBy ?? '', done: !!goal.doneOn,
    })),
    ...(family ? [
      ...items.filter((item) => item.onList && listOf.has(item.list)).map((item): Found => ({
        id: item.id, group: 'Home', to: `/home/items/${item.id}`, icon: item.list === GROCERIES ? 'food' : 'cart', area: 'home', title: item.title, note: join(listOf.get(item.list), item.amount, item.price, item.tickedBy && 'ticked'), tags: item.amount, about: listOf.get(item.list), day: dayOf(new Date(item.createdAt)), done: !!item.tickedBy,
      })),
      ...lists.map((list): Found => ({ id: list.id, group: 'Home', to: `/home/lists/${list.id}`, icon: 'list', area: 'home', title: list.title, note: 'A list you share', day: '' })),
      ...joinDone(chores, 'done').map(({ row, ended }): Found => ({
        id: row.id, group: 'Home', to: `/home/chores/${row.id}`, icon: 'home', area: 'home', title: row.title, note: `Chore, ${ended ? ended(date(row.doneOn!)) : `for ${date(row.day)}`}`, tags: 'chore', about: date(row.day), day: row.doneOn ?? row.day, done: !!row.doneOn,
      })),
      ...billFound('Home', housebills, '/home/bills', 'home', 'Household bill'),
    ] : []),
  ]
  // Tasks and plans have no area of their own to hide.
  return all.filter((found) => found.group === 'Plans' || !found.area || !hidden.includes(found.area)).map((found) => ({ ...found, title: tidy(found.title), text: tidy(found.text ?? '') }))
}

/** Folds everything once, so each letter typed only has to compare. */
export const prepare = (all: Found[]) => all.map((found) => {
  const title = fold(found.title)
  const own = `${title}\n${fold(found.text ?? '')}\n${fold(tidy(found.tags ?? ''))}`
  return { found, title, own, all: `${own}\n${fold(tidy(found.about ?? ''))}` }
})

/** Every word has to be somewhere in it, and at least one in what the person wrote. The best matches come first in each group. */
export function search(ready: ReturnType<typeof prepare>, words: string[]) {
  if (!words.length) return []
  const matches = ready
    .filter((row) => words.every((word) => row.all.includes(word)) && words.some((word) => row.own.includes(word)))
    .map((row) => ({ found: row.found, rank: words.every((word) => ` ${row.title}`.includes(` ${word}`)) ? 0 : words.some((word) => row.title.includes(word)) ? 1 : 2 }))
    .sort((a, b) => a.rank - b.rank || Number(!!a.found.done) - Number(!!b.found.done) || b.found.day.localeCompare(a.found.day))
  return GROUPS.map((group) => ({ group, found: matches.filter((m) => m.found.group === group).map((m) => m.found) })).filter((g) => g.found.length)
}

/** Splits text into the parts that match and the parts that don't. */
export function markWords(text: string, words: string[]) {
  const folded = fold(text)
  const hit = new Array<boolean>(text.length).fill(false)
  for (const word of words) for (let at = folded.indexOf(word); at >= 0; at = folded.indexOf(word, at + word.length)) hit.fill(true, at, at + word.length)
  const parts: { text: string; hit: boolean }[] = []
  for (let i = 0; i < text.length; i++) {
    if (parts.at(-1)?.hit === hit[i]) parts.at(-1)!.text += text[i]
    else parts.push({ text: text[i], hit: hit[i] })
  }
  return parts
}

/** The part of some writing around the first match, cut between words. Empty when the match is somewhere else. */
export function around(text: string, words: string[]) {
  const folded = fold(text)
  const places = words.map((word) => folded.indexOf(word)).filter((at) => at >= 0)
  if (!places.length) return ''
  const first = Math.min(...places)
  const from = first <= 40 ? 0 : text.indexOf(' ', first - 40) + 1
  const start = from > first || (first > 40 && from === 0) ? first : from
  let end = Math.min(text.length, start + 130)
  if (end < text.length && text.lastIndexOf(' ', end) > first + 20) end = text.lastIndexOf(' ', end)
  return `${start ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`
}
