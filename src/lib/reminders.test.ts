import { expect, test } from 'vitest'
import { localNow, remindersFor, type Person } from './reminders'

const NOBODY: Person = { id: 'p', timezone: 'Asia/Manila', morning: '07:00', evening: '20:00', journal: null, before: 30, todo: [], due: [], plans: [], subjects: [], written: [] }
// 2026-12-23 is a Wednesday. Manila is 8 hours ahead.
const at = (time: string, day = '2026-12-23') => new Date(`${day}T${time}:00+08:00`)
const say = (person: Partial<Person>, now: Date) => remindersFor({ ...NOBODY, ...person }, now).map(({ title, body }) => [title, body])
const on = (day: string, title = day) => ({ title, day: `2026-12-${day}` })

test('knows the day and time where someone is', () => {
  expect(localNow(new Date('2026-12-22T23:05:00Z'), 'Asia/Manila')).toEqual({ day: '2026-12-23', time: '07:05' })
  expect(localNow(new Date('2026-12-23T16:00:00Z'), 'Asia/Manila')).toEqual({ day: '2026-12-24', time: '00:00' })
  expect(localNow(new Date('2026-12-23T01:00:00Z'), 'Nowhere/At_all')).toEqual({ day: '2026-12-23', time: '01:00' })
})

test('the morning summary lists today, late things, and deadlines and bills 1 and 3 days ahead', () => {
  const person = { todo: [on('23', 'Call Mom'), on('24', 'Not yet')], due: [on('20', 'Essay'), on('24', 'Water'), on('25', 'Two days'), on('26', 'Project')] }
  expect(say(person, at('07:00'))).toEqual([['2 things for today', 'Today: Call Mom\nLate: Essay\nTomorrow: Water\nIn 3 days: Project']])
  expect(say({ due: [on('24', 'Water')] }, at('07:00'))).toEqual([['Coming up', 'Tomorrow: Water']])
})

test('nothing arrives when there is nothing to say, at another time, or when it is off', () => {
  const todo = [on('23')]
  expect(say({}, at('07:00'))).toEqual([])
  expect(say({ due: [on('25')] }, at('07:00'))).toEqual([])
  for (const time of ['06:59', '07:30', '12:00']) expect(say({ todo }, at(time))).toEqual([])
  expect(say({ todo }, at('07:29'))).toHaveLength(1)
  expect(say({ todo, morning: null, evening: null }, at('07:00'))).toEqual([])
})

test('late things are mentioned for a week', () => {
  expect(say({ due: [on('16', 'A week')] }, at('07:00'))).toEqual([['1 thing for today', 'Late: A week']])
  expect(say({ due: [on('15')], todo: [on('01')] }, at('07:00'))).toEqual([])
})

test('the evening one only comes when something is still open, and leaves out what is ahead', () => {
  expect(say({ due: [on('24')] }, at('20:00'))).toEqual([])
  expect(say({ due: [on('24')], todo: [on('23', 'Dishes')] }, at('20:04'))).toEqual([['1 thing still open', 'Today: Dishes']])
})

test('long lists and long names are shortened', () => {
  const todo = ['One', 'Two', 'Three', 'x'.repeat(200), 'Five', 'Six'].map((title) => on('23', title))
  expect(say({ todo }, at('07:00'))).toEqual([['6 things for today', `Today: One, Two, Three, ${'x'.repeat(39)}… and 2 more`]])
})

test('the journal nudge is skipped after writing', () => {
  const journal = '21:00'
  expect(say({ journal }, at('21:00'))[0][0]).toBe('How was your day?')
  expect(say({ journal, written: ['2026-12-22'] }, at('21:00'))).toHaveLength(1)
  expect(say({ journal, written: ['2026-12-23'] }, at('21:00'))).toEqual([])
})

const plan = { id: 'a', title: 'Gym', day: '2026-12-23', start: '09:00', repeat: null, skipped: null }
test('plans get a reminder before they start, once', () => {
  expect(say({ plans: [plan] }, at('08:29'))).toEqual([])
  expect(say({ plans: [plan] }, at('08:30'))).toEqual([['Gym at 9:00 AM', 'Coming up soon.']])
  const keys = ['08:30', '08:35', '08:59'].map((time) => remindersFor({ ...NOBODY, plans: [plan] }, at(time))[0].key)
  expect(new Set(keys).size).toBe(1)
  expect(say({ plans: [plan] }, at('09:00'))).toEqual([])
  expect(say({ plans: [plan], before: null }, at('08:30'))).toEqual([])
  expect(say({ plans: [plan] }, at('08:30', '2026-12-24'))).toEqual([])
})

test('repeating plans and classes follow their days, and skipped ones stay quiet', () => {
  const weekly = { ...plan, day: '2026-12-02', repeat: { every: 'week' as const, weekdays: [3], until: null } }
  expect(say({ plans: [weekly] }, at('08:30'))).toHaveLength(1)
  expect(say({ plans: [weekly] }, at('08:30', '2026-12-24'))).toEqual([])
  expect(say({ plans: [{ ...weekly, skipped: ['2026-12-23'] }] }, at('08:30'))).toEqual([])
  const subject = { id: 's', title: 'Databases', firstDay: '2026-08-01', lastDay: null, skipped: [], classTimes: [{ weekdays: [1, 3], start: '10:00', place: 'Room 2' }] }
  expect(say({ subjects: [subject] }, at('09:40'))).toEqual([['Databases at 10:00 AM', 'Room 2']])
  expect(say({ subjects: [{ ...subject, skipped: ['2026-12-23'] }] }, at('09:40'))).toEqual([])
  expect(say({ subjects: [{ ...subject, lastDay: '2026-12-22' }] }, at('09:40'))).toEqual([])
})

test('something just after midnight gets its reminder the evening before', () => {
  expect(say({ plans: [{ ...plan, day: '2026-12-24', start: '00:10' }], evening: null }, at('23:45'))).toEqual([['Gym at 12:10 AM', 'Coming up soon.']])
})

test('birthdays come in the morning a week before, the day before and on the day', () => {
  const yearly = [{ title: "Ana's birthday", day: '12-23' }, { title: "Ben's birthday", day: '12-24' }, { title: "Cat's birthday", day: '12-30' }, { title: 'Too far', day: '12-31' }, { title: 'Two days', day: '12-25' }]
  expect(say({ yearly }, at('07:00'))).toEqual([['A day to remember', "Today: Ana's birthday\nTomorrow: Ben's birthday\nIn a week: Cat's birthday"]])
  expect(say({ yearly: [yearly[2]] }, at('07:00'))).toEqual([['Coming up', "In a week: Cat's birthday"]])
  expect(say({ yearly, todo: [on('23', 'Dishes')], due: [on('24', 'Water'), on('26', 'Essay')] }, at('07:00'))).toEqual([['1 thing for today', "Today: Ana's birthday, Dishes\nTomorrow: Ben's birthday, Water\nIn 3 days: Essay\nIn a week: Cat's birthday"]])
  // Nothing to tick, so the evening one stays quiet.
  expect(say({ yearly }, at('20:00'))).toEqual([])
  expect(say({ yearly: [{ title: "New year's", day: '01-01' }] }, at('07:00', '2026-12-31'))).toEqual([['Coming up', "Tomorrow: New year's"]])
})

test('the evening one can mention health goals, without numbers', () => {
  const evening = at('20:00')
  expect(say({ health: { water: [], sleep: ['2026-12-22'] } }, evening)).toEqual([['Before the day ends', 'Health goals not reached yet: water and sleep']])
  expect(say({ health: { water: ['2026-12-23'], sleep: null }, todo: [on('23', 'Dishes')] }, evening)).toEqual([['1 thing still open', 'Today: Dishes']])
  expect(say({ health: { water: [], sleep: null }, todo: [on('23', 'Dishes')] }, evening)).toEqual([['1 thing still open', 'Today: Dishes\nHealth goals not reached yet: water']])
  for (const health of [null, undefined, { water: null, sleep: null }, { water: ['2026-12-23'], sleep: ['2026-12-23'] }]) expect(say({ health }, evening)).toEqual([])
  expect(say({ health: { water: [], sleep: [] } }, at('07:00'))).toEqual([])
})
