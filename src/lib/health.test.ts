import 'fake-indexeddb/auto'
import { beforeEach, expect, test } from 'vitest'
import { makeBackup, readBackup, restoreBackup, toPage } from './backup'
import { db } from './db'
import { addHealth, averages, changeHealth, changeWater, deleteSleep, formatLength, healthBetween, healthOn, readGoals, saveSleep, shortLength, sleepLength, usesHealth, workoutsInWeek } from './health'
import { prepare, readEverything, search, wordsOf } from './search'

const DAY = '2026-12-23'
const night = (day: string, amount: number) => saveSleep(day, { start: null, end: null, amount, part: '' })
beforeEach(() => Promise.all(db.tables.map((table) => table.clear())))

test('sleep is counted past midnight, and said in words', () => {
  expect([sleepLength('22:40', '06:50'), sleepLength('01:15', '06:15'), sleepLength('13:00', '14:30'), sleepLength('00:00', '00:00')]).toEqual([490, 300, 90, 0])
  expect([490, 480, 45, 0, 60].map(formatLength)).toEqual(['8 h 10 min', '8 h', '45 min', '0 min', '1 h'])
  expect(shortLength(450)).toBe('7h 30m')
})

test('glasses add up, quick taps all count, and it never goes below none', async () => {
  await Promise.all([1, 2, 3].map(() => changeWater(DAY, 1)))
  expect([(await healthOn(DAY)).water, await db.health.count()]).toEqual([3, 1])
  for (let i = 0; i < 5; i++) await changeWater(DAY, -1)
  expect((await healthOn(DAY)).water).toBe(0)
  // A glass another device counted can be taken back here too.
  await addHealth({ kind: 'water', day: DAY, amount: 2, note: 'the laptop' })
  await changeWater(DAY, 1)
  expect((await healthOn(DAY)).water).toBe(3)
  for (let i = 0; i < 2; i++) await changeWater(DAY, -1)
  expect((await healthOn(DAY)).water).toBe(1)
})

test('a day has one night, which can be changed, deleted and brought back', async () => {
  await saveSleep(DAY, { start: '23:00', end: '06:00', amount: 420, part: 'okay' })
  await saveSleep(DAY, { start: null, end: null, amount: 450, part: 'good' })
  expect(await db.health.count()).toBe(1)
  expect((await healthOn(DAY)).sleep).toMatchObject({ start: null, amount: 450, part: 'good' })
  const undo = await deleteSleep(DAY)
  expect((await healthOn(DAY)).sleep).toBeNull()
  await undo()
  expect((await healthOn(DAY)).sleep?.amount).toBe(450)
})

test('meals come in the order of the day, and days with nothing are left out', async () => {
  for (const [part, title] of [['snack', 'Banana'], ['dinner', 'Sinigang'], ['breakfast', 'Eggs'], ['snack', 'Nuts']]) await addHealth({ kind: 'meal', day: DAY, part, title })
  expect((await healthOn(DAY)).meals.map((m) => m.title)).toEqual(['Eggs', 'Sinigang', 'Banana', 'Nuts'])
  expect(Object.keys(await healthBetween('2026-12-01', '2026-12-31'))).toEqual([DAY])
})

test('averages skip days without anything, and workouts count from Monday to Sunday', async () => {
  await night('2026-12-22', 400); await night(DAY, 500); await night('2026-12-10', 60)
  for (const [day, times] of [[DAY, 6], ['2026-12-21', 3]] as const) for (let i = 0; i < times; i++) await changeWater(day, 1)
  for (const day of ['2026-12-20', '2026-12-21', '2026-12-27']) await addHealth({ kind: 'workout', day, title: 'Walk', amount: 30 })
  expect(await averages(DAY)).toEqual({ sleep: 450, water: 4.5, workouts: 2 })
  expect(await averages('2026-11-01')).toEqual({ sleep: null, water: null, workouts: 0 })
  expect([await workoutsInWeek(DAY), await workoutsInWeek('2026-12-20')]).toEqual([2, 1])
})

test('Today shows Health only to people who use it', async () => {
  expect(await usesHealth()).toBe(false)
  const id = await addHealth({ kind: 'meal', day: DAY, title: 'Eggs' })
  expect(await usesHealth()).toBe(true)
  await changeHealth(id, { deletedAt: new Date().toISOString() })
  expect(await usesHealth()).toBe(false)
})

test('goals that make no sense are left out', () => {
  expect(readGoals({ water: 8, sleep: 450, workouts: 3 })).toEqual({ water: 8, sleep: 450, workouts: 3 })
  for (const odd of [null, undefined, 'x', [], {}, { water: 0, sleep: '480', workouts: 99 }]) expect(readGoals(odd)).toEqual({ water: null, sleep: null, workouts: null })
})

test('meals and workouts can be found, and hidden with the area', async () => {
  await addHealth({ kind: 'meal', day: DAY, part: 'lunch', title: 'Rice and adobo' })
  await addHealth({ kind: 'workout', day: DAY, title: 'Badminton', amount: 90, note: 'with Ben' })
  await changeWater(DAY, 1)
  const find = async (typed: string, hidden: 'health'[] = []) => search(prepare(await readEverything(DAY, hidden)), wordsOf(typed)).flatMap((g) => g.found.map((f) => `${g.group}: ${f.title}, ${f.note}`))
  expect(await find('adobo')).toEqual(['Health: Rice and adobo, Lunch, Wed, Dec 23'])
  expect(await find('ben')).toEqual(['Health: Badminton, 1 h 30 min, Wed, Dec 23'])
  expect(await find('workout')).toHaveLength(1)
  expect(await find('adobo', ['health'])).toEqual([])
})

test('a backup holds Health, one line for each day', async () => {
  await changeWater(DAY, 1); await changeWater(DAY, 1)
  await addHealth({ kind: 'water', day: DAY, amount: 3, note: 'the laptop' })
  // Added out of order on purpose. The file still reads like the day went.
  await addHealth({ kind: 'workout', day: DAY, title: 'Walk', amount: 30 })
  await addHealth({ kind: 'meal', day: DAY, part: 'lunch', title: '<b>Adobo</b>' })
  await addHealth({ kind: 'meal', day: DAY, part: 'breakfast', title: 'Eggs' })
  await saveSleep(DAY, { start: '23:00', end: '06:30', amount: 450, part: 'good' })
  await night('2026-12-22', 420)
  const page = toPage(await makeBackup(null), '')
  expect(page).toContain('<li>Wednesday, December 23, 2026: 5 glasses. slept 7 h 30 min (11:00 PM to 6:30 AM), felt good. breakfast: Eggs. lunch: &lt;b&gt;Adobo&lt;/b&gt;. Walk for 30 min</li>')
  expect(page).toContain('<li>Tuesday, December 22, 2026: slept 7 h</li>')
  const before = await db.health.orderBy('id').toArray()
  await db.health.clear()
  const { backup, damaged } = readBackup(page)
  await restoreBackup(backup, null)
  expect([damaged, await db.health.orderBy('id').toArray()]).toEqual([0, before])
  expect(readBackup(page.replace('"kind":"sleep"', '"kind":"nap"')).damaged).toBe(1)
})
