import 'fake-indexeddb/auto'
import { beforeEach, expect, test } from 'vitest'
import { addDays, daysBetween, endAfter, formatTimes, monthOf, readDay, weekOf } from './dates'
import { addDeadline, addGoal, addPlan, addStep, addSubject, addTask, allGoals, allSubjects, changeDeadline, changeGoal, changeTask, changeEntry, classSlots, db, deleteTask, entriesBetween, itemsByDay, newId, openDeadlines, restoreTask, saveEntry, scheduleForDay, setSkipped, tasksForToday } from './db'

const MON = '2026-12-21'
const TUE = '2026-12-22'
const WED = '2026-12-23'
const titles = async (day: string) => (await tasksForToday(day)).map((t) => t.title)

beforeEach(async () => {
  await db.tasks.clear()
  await db.plans.clear()
  await db.subjects.clear()
  await db.deadlines.clear()
  await db.entries.clear()
  await db.goals.clear()
})

test('an unfinished task carries over and keeps its first day', async () => {
  await addTask({ title: 'Groceries', day: MON })
  expect(await titles(WED)).toEqual(['Groceries'])
  expect((await tasksForToday(WED))[0].day).toBe(MON)
})

test('a finished task stays that day and is gone the next', async () => {
  const id = await addTask({ title: 'Groceries', day: MON })
  await changeTask(id, { doneOn: TUE })
  expect(await titles(TUE)).toEqual(['Groceries'])
  expect(await titles(WED)).toEqual([])
})

test('a later task waits for its day', async () => {
  await addTask({ title: 'Later', day: WED })
  expect(await titles(TUE)).toEqual([])
  expect((await itemsByDay(MON, WED, TUE))[WED].tasks).toHaveLength(1)
  expect(await titles(WED)).toEqual(['Later'])
})

test('delete hides a task but keeps it for undo and sync', async () => {
  const id = await addTask({ title: 'Call Mom', day: TUE })
  await deleteTask(id)
  expect(await titles(TUE)).toEqual([])
  expect(await db.tasks.get(id)).toBeDefined()
  await restoreTask(id)
  expect(await titles(TUE)).toEqual(['Call Mom'])
})

test('plans come back in time order for their day only', async () => {
  await addPlan({ title: 'Lunch', day: TUE, start: '12:00', end: '13:00' })
  await addPlan({ title: 'Class', day: TUE, start: '08:00', end: '11:00' })
  await addPlan({ title: 'Lab', day: WED, start: '07:00', end: '08:00' })
  expect((await scheduleForDay(TUE)).map((p) => p.title)).toEqual(['Class', 'Lunch'])
})

test('days roll over months and years, and ids are valid', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  expect(newId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
})

test('past days show finished tasks on the day they were done, not unfinished ones', async () => {
  const id = await addTask({ title: 'Finished', day: MON })
  await changeTask(id, { doneOn: TUE })
  await addTask({ title: 'Still open', day: MON })
  const days = await itemsByDay(MON, WED, WED)
  expect(Object.keys(days)).toEqual([TUE])
  expect(days[TUE].tasks.map((t) => t.title)).toEqual(['Finished'])
})

test('weeks start on Monday and months have the right length', () => {
  expect(weekOf('2026-12-27')).toEqual(weekOf(MON))
  expect(weekOf('2027-01-01')[0]).toBe('2026-12-28')
  expect(monthOf('2028-02-10')).toHaveLength(29)
  expect(readDay('2026-02-30')).toBeNull()
  expect(readDay('2026-02-28')).toBe('2026-02-28')
})

const lab = { title: 'Database lab', firstDay: TUE, lastDay: '2027-01-06', classTimes: [{ weekdays: [1, 3], start: '10:00', end: '13:00', place: 'Lab 2' }] }

test('classes repeat weekly between the first and last day, except skipped days', async () => {
  const id = await addSubject(lab)
  await setSkipped(id, '2026-12-28', true)
  const [subject] = await allSubjects()
  // Monday the 21st is before the first day, and Monday the 28th is skipped.
  expect(classSlots(subject, '2026-12-01', '2027-02-01').map((s) => s.day)).toEqual([WED, '2026-12-30', '2027-01-04', '2027-01-06'])
  await setSkipped(id, '2026-12-28', false)
  expect(classSlots((await allSubjects())[0], '2026-12-28', '2026-12-28')).toHaveLength(1)
})

test('a day mixes classes and plans in time order', async () => {
  await addSubject(lab)
  await addPlan({ title: 'Breakfast', day: WED, start: '07:00', end: '08:00' })
  await addPlan({ title: 'Lunch', day: WED, start: '13:00', end: '14:00' })
  expect((await scheduleForDay(WED)).map((s) => s.title)).toEqual(['Breakfast', 'Database lab', 'Lunch'])
})

test('the calendar can look far ahead without endless classes', async () => {
  await addSubject({ ...lab, lastDay: null })
  await addDeadline({ title: 'Project', subjectId: null, day: '2027-03-01' })
  expect(Object.keys(await itemsByDay(MON, '9999-12-31', MON, '2026-12-27'))).toEqual([WED, '2027-03-01'])
})

test('late deadlines stay open until done, and keep working without a subject', async () => {
  const late = await addDeadline({ title: 'Late', subjectId: 'gone', day: MON })
  await addDeadline({ title: 'Next', subjectId: null, day: WED })
  expect((await openDeadlines(TUE)).map((d) => [d.title, d.subject])).toEqual([['Late', ''], ['Next', '']])
  await changeDeadline(late, { doneOn: TUE })
  expect(await openDeadlines(WED)).toHaveLength(1)
})

test('day counts and suggested end times', () => {
  expect(daysBetween('2026-12-23', '2027-01-04')).toBe(12)
  expect(endAfter('14:30', '13:00')).toBe('15:30')
  expect(endAfter('23:15', '22:00')).toBe('23:59')
  expect(endAfter('09:00', '11:00')).toBe('11:00')
})

test('a day has one journal entry, and mood and words are kept together', async () => {
  await saveEntry(TUE, { mood: 4 })
  await saveEntry(TUE, { text: 'Lunch with Mom' })
  await saveEntry(MON, { mood: 2 })
  expect((await entriesBetween(MON, TUE)).map((e) => [e.day, e.mood, e.text])).toEqual([[MON, 2, ''], [TUE, 4, 'Lunch with Mom']])
})

test('two quick mood taps still make one entry', async () => {
  await Promise.all([saveEntry(TUE, { mood: 1 }), saveEntry(TUE, { mood: 5 })])
  expect((await entriesBetween(TUE, TUE)).map((e) => e.mood)).toEqual([5])
})

test('writing again after a delete starts a new entry', async () => {
  await saveEntry(TUE, { text: 'Old' })
  const [old] = await entriesBetween(TUE, TUE)
  await changeEntry(old.id, { deletedAt: 'now' })
  await saveEntry(TUE, { mood: 3 })
  expect((await entriesBetween(TUE, TUE)).map((e) => e.text)).toEqual([''])
})

test('steps keep their order and stay out of Today until sent', async () => {
  const id = await addGoal({ title: 'Chapter 2', finishBy: WED }, ['Sources', 'Outline'])
  await addStep(id, 'Draft')
  const [goal] = await allGoals()
  expect(goal.steps.map((s) => s.title)).toEqual(['Sources', 'Outline', 'Draft'])
  expect(await titles(TUE)).toEqual([])
  await changeTask(goal.steps[1].id, { day: TUE })
  expect((await tasksForToday(TUE)).map((t) => [t.title, t.goal])).toEqual([['Outline', 'Chapter 2']])
})

test('a step ticked in Today is ticked in its goal, and one never sent still shows on the day it was done', async () => {
  await addGoal({ title: 'Chapter 2', finishBy: null }, ['Sources', 'Outline'])
  const [sent, other] = (await allGoals())[0].steps
  await changeTask(sent.id, { day: MON, doneOn: TUE })
  await changeTask(other.id, { doneOn: TUE })
  expect((await allGoals())[0].steps.map((s) => s.doneOn)).toEqual([TUE, TUE])
  expect((await itemsByDay(MON, WED, WED))[TUE].tasks).toHaveLength(2)
})

test('deleting a goal keeps the steps already sent to Today', async () => {
  const id = await addGoal({ title: 'Chapter 2', finishBy: WED }, ['Sources', 'Outline'])
  await changeTask((await allGoals())[0].steps[0].id, { day: TUE })
  expect((await itemsByDay(MON, WED, TUE))[WED].goals).toHaveLength(1)
  await changeGoal(id, { deletedAt: 'now' })
  expect((await tasksForToday(TUE)).map((t) => [t.title, t.goal])).toEqual([['Sources', '']])
  expect(await itemsByDay(WED, WED, TUE)).toEqual({})
})

test('goals with the nearest finish date come first', async () => {
  await addGoal({ title: 'Someday', finishBy: null }, [])
  await addGoal({ title: 'June', finishBy: '2027-06-30' }, [])
  await addGoal({ title: 'Soon', finishBy: WED }, [])
  expect((await allGoals()).map((g) => g.title)).toEqual(['Soon', 'June', 'Someday'])
})

test('a step finished early leaves the later day it was planned for', async () => {
  await addGoal({ title: 'Chapter 2', finishBy: null }, ['Sources'])
  const [step] = (await allGoals())[0].steps
  await changeTask(step.id, { day: WED, doneOn: TUE })
  expect(await itemsByDay(WED, WED, TUE)).toEqual({})
  expect(await titles(WED)).toEqual([])
})

test('a time range says AM or PM once when both are the same', () => {
  const plain = (text: string) => text.replace(/\s/g, ' ')
  expect(plain(formatTimes('17:00', '19:00'))).toBe('5:00 to 7:00 PM')
  expect(plain(formatTimes('11:00', '13:30'))).toBe('11:00 AM to 1:30 PM')
  expect(plain(formatTimes('00:15', '09:00'))).toBe('12:15 to 9:00 AM')
})
