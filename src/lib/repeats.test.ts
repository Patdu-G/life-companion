import 'fake-indexeddb/auto'
import { beforeEach, expect, test } from 'vitest'
import { addPlan, addTask, changePlan, changeTask, db, deleteTask, itemsByDay, scheduleForDay, skipPlan, tasksForToday, tickTask } from './db'
import { daysOn, firstOn, nextId, repeatText, sameRepeat, type Repeat } from './repeats'

const MON = '2026-12-21'
const TUE = '2026-12-22'
const WED = '2026-12-23'
const SUN = '2026-12-27'
const daily: Repeat = { every: 'day', until: null }
const mondays: Repeat = { every: 'week', weekdays: [1], until: null }
const on31st: Repeat = { every: 'month', monthDay: 31, until: null }
const waiting = async (today: string) => (await tasksForToday(today)).filter((t) => !t.doneOn).map((t) => t.day)

beforeEach(async () => {
  await db.tasks.clear()
  await db.plans.clear()
})

test('days follow the rule, and the 31st falls on the last day of short months', () => {
  expect(daysOn(mondays, MON, '2027-01-05')).toEqual([MON, '2026-12-28', '2027-01-04'])
  expect(daysOn(on31st, '2027-01-01', '2027-04-30')).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30'])
  expect(firstOn({ ...on31st, monthDay: 29 }, '2028-02-01')).toBe('2028-02-29')
  expect(firstOn({ ...mondays, until: '2026-12-27' }, TUE)).toBeNull()
  expect(firstOn({ ...daily, until: TUE }, TUE)).toBe(TUE)
  expect(repeatText({ ...mondays, weekdays: [1, 2, 3, 4, 5, 6, 7] })).toBe('Every day')
  expect(sameRepeat({ until: null, weekdays: [1], every: 'week' }, mondays)).toBe(true)
  expect(sameRepeat(null, undefined)).toBe(true)
  expect(sameRepeat(daily, null)).toBe(false)
})

test('the next id counts up and stays a valid id', () => {
  expect(nextId('00000000-0000-4000-8000-0000000000ff')).toBe('00000000-0000-4000-8000-000000000100')
  expect(nextId('00000000-0000-4000-8000-ffffffffffff')).toBe('00000000-0000-4000-8000-000000000000')
})

test('ticking makes the next one, and unticking takes it back', async () => {
  const id = await addTask({ title: 'Vitamins', day: MON, repeat: daily })
  await tickTask(id, MON)
  expect(await waiting(MON)).toEqual([])
  expect(await waiting(TUE)).toEqual([TUE])
  await tickTask(id, null)
  expect(await waiting(TUE)).toEqual([MON])
  await tickTask(id, MON)
  expect(await waiting(TUE)).toEqual([TUE])
  expect((await db.tasks.toArray()).filter((t) => t.repeat && !t.deletedAt)).toHaveLength(1)
})

test('missed days do not pile up', async () => {
  const id = await addTask({ title: 'Vitamins', day: MON, repeat: daily })
  expect(await waiting(WED)).toEqual([MON])
  await tickTask(id, WED)
  expect(await waiting(WED)).toEqual([])
  expect(await waiting('2026-12-24')).toEqual(['2026-12-24'])
  const weekly = await addTask({ title: 'Trash', day: MON, repeat: mondays })
  await tickTask(weekly, WED)
  expect(await db.tasks.get(nextId(weekly))).toMatchObject({ day: '2026-12-28', repeat: mondays })
})

test('it ends after its last day, or when deleted, and finished ones stay', async () => {
  const id = await addTask({ title: 'Medicine', day: MON, repeat: { ...daily, until: TUE } })
  await tickTask(id, MON)
  await tickTask(nextId(id), TUE)
  expect(await waiting(SUN)).toEqual([])
  const other = await addTask({ title: 'Walk', day: MON, repeat: daily })
  await tickTask(other, MON)
  await deleteTask(nextId(other))
  expect(await waiting(SUN)).toEqual([])
  expect((await itemsByDay(MON, MON, WED))[MON].tasks.map((t) => t.title).sort()).toEqual(['Medicine', 'Walk'])
})

test('a 31st keeps its day after a short month', async () => {
  const id = await addTask({ title: 'Rent', day: '2027-01-31', repeat: on31st })
  await tickTask(id, '2027-01-31')
  await tickTask(nextId(id), '2027-02-28')
  expect((await db.tasks.get(nextId(nextId(id))))?.day).toBe('2027-03-31')
})

test('the calendar shows later days of a weekly task, only the next of a daily one, and no doubles', async () => {
  await addTask({ title: 'Vitamins', day: MON, repeat: daily })
  await addTask({ title: 'Trash', day: MON, repeat: { ...mondays, weekdays: [1, 5] } })
  const days = await itemsByDay(MON, SUN, TUE)
  const shown = Object.entries(days).map(([day, items]) => [day, items.tasks.map((t) => t.title)])
  expect(shown).toEqual([[WED, ['Vitamins']], ['2026-12-25', ['Trash']]])
  await changeTask((await db.tasks.toArray())[0].id, { day: MON })
  const later = await addTask({ title: 'Later', day: '2026-12-25', repeat: { ...mondays, weekdays: [5] } })
  const month = await itemsByDay('2026-12-01', '2026-12-31', TUE)
  expect(month['2026-12-25'].tasks.filter((t) => t.id === later)).toHaveLength(1)
})

test('this week still shows the next of something monthly, once', async () => {
  await addPlan({ title: 'Pay rent', day: '2026-11-10', start: '09:00', end: '09:30', repeat: { ...on31st, monthDay: 10 } })
  await addTask({ title: 'Water bill', day: TUE, repeat: { ...on31st, monthDay: 22 } })
  const days = await itemsByDay(MON, '9999-12-31', TUE, SUN)
  expect(Object.keys(days).sort()).toEqual([TUE, '2027-01-10', '2027-01-22'])
  expect(days['2027-01-10'].schedule).toHaveLength(1)
})

test('a repeating plan shows on its days except skipped ones, and can stop', async () => {
  const id = await addPlan({ title: 'Gym', day: MON, start: '07:00', end: '08:00', repeat: { ...mondays, weekdays: [1, 3] } })
  const on = async (day: string) => (await scheduleForDay(day)).length
  expect([await on(MON), await on(TUE), await on(WED), await on('2026-12-14')]).toEqual([1, 0, 1, 0])
  await skipPlan(id, WED, true)
  expect([await on(WED), await on('2026-12-28')]).toEqual([0, 1])
  await skipPlan(id, WED, false)
  await changePlan(id, { repeat: { ...mondays, until: TUE } })
  expect([await on(MON), await on('2026-12-28')]).toEqual([1, 0])
  expect((await scheduleForDay(MON))[0].to).toBe(`/plans/${id}?day=${MON}`)
})

test('yearly ones come once a year, even when a year is skipped, and tick on to the next', async () => {
  const leap: Repeat = { every: 'year', month: 2, monthDay: 29, until: null }
  expect(daysOn(leap, '2026-01-01', '2028-12-31')).toEqual(['2026-02-28', '2027-02-28', '2028-02-29'])
  expect(firstOn(leap, '2026-01-01', ['2026-02-28'])).toBe('2027-02-28')
  expect(firstOn({ ...leap, until: '2026-02-01' }, '2026-01-01')).toBeNull()
  expect([repeatText(leap), sameRepeat(leap, { ...leap }), sameRepeat(leap, { ...leap, month: 3 })]).toEqual(['Every February 29', true, false])
  const id = await addTask({ title: 'Renew license', day: '2026-02-28', repeat: leap })
  await tickTask(id, '2026-02-28')
  expect(await waiting('2027-12-31')).toEqual(['2027-02-28'])
})
