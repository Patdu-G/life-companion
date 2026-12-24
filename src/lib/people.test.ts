import 'fake-indexeddb/auto'
import { beforeEach, expect, test } from 'vitest'
import { makeBackup, readBackup, restoreBackup, toPage } from './backup'
import { addDeadline, addGoal, addSubject, db, itemsByDay, scheduleForDay } from './db'
import { addPerson, allPeople, changePerson, inDays, occasionsBetween, occasionsForToday, oweReply, peopleByNext, repliesNow, tickReply } from './people'
import { prepare, readEverything, search, wordsOf } from './search'

const DAY = '2026-12-23'
const person = (title: string, birthday: string | null = null, dates: { title: string; day: string }[] = []) => addPerson({ title, birthday, dates })
const titles = (found: { title: string }[]) => found.map((o) => o.title)
beforeEach(() => Promise.all(db.tables.map((table) => table.clear())))

test('birthdays come back every year, and February 29 is not lost in other years', async () => {
  await person('Ana', '02-29')
  await person('Mom and Dad', null, [{ title: 'Anniversary', day: '12-31' }])
  expect((await occasionsBetween('2026-12-01', '2028-12-31')).map((o) => `${o.day} ${o.title}`)).toEqual([
    '2026-12-31 Anniversary, Mom and Dad', "2027-02-28 Ana's birthday", '2027-12-31 Anniversary, Mom and Dad', "2028-02-29 Ana's birthday", '2028-12-31 Anniversary, Mom and Dad',
  ])
})

test('Today mentions someone from a week before, and across the new year', async () => {
  await person('Today', '12-23'); await person('Week', '12-30'); await person('Later', '12-31'); await person('Past', '12-22')
  const now = await occasionsForToday(DAY)
  expect([titles(now.today), titles(now.soon)]).toEqual([["Today's birthday"], ["Week's birthday"]])
  expect(titles((await occasionsForToday('2026-12-28')).soon)).toEqual(["Week's birthday", "Later's birthday"])
  await person('New year', '01-02')
  expect(titles((await occasionsForToday('2026-12-30')).soon)).toEqual(["Later's birthday", "New year's birthday"])
  expect(['2026-12-23', '2026-12-24', '2026-12-30'].map((day) => inDays(day, DAY))).toEqual(['Today', 'Tomorrow', 'In 7 days'])
})

test('people are listed by the next day to remember, and one without dates still shows', async () => {
  await person('No date'); await person('Past', '12-22'); await person('Soon', '12-25', [{ title: 'Name day', day: '12-24' }])
  await changePerson(await person('Gone', '12-23') as string, { deletedAt: new Date().toISOString() })
  expect((await peopleByNext(DAY)).map((p) => [p.title, p.next?.label, p.next?.day])).toEqual([
    ['Soon', 'Name day', '2026-12-24'], ['Past', 'Birthday', '2027-12-22'], ['No date', undefined, undefined],
  ])
})

test('a reply waits until ticked, stays ticked for the day, and never makes someone twice', async () => {
  await person('Ana', '05-01')
  await oweReply(' ana ', 'the trip', DAY)
  await oweReply('Ben', '', '2026-12-24')
  expect(titles(await allPeople())).toEqual(['Ana', 'Ben'])
  const [ana] = await repliesNow('2026-12-26')
  expect([ana.title, ana.birthday, ana.replyNote, ana.replySince]).toEqual(['Ana', '05-01', 'the trip', DAY])
  await tickReply(ana.id, '2026-12-26')
  expect(titles(await repliesNow('2026-12-26'))).toEqual(['Ana', 'Ben'])
  expect(titles(await repliesNow('2026-12-27'))).toEqual(['Ben'])
  await tickReply(ana.id, null)
  expect(titles(await repliesNow('2026-12-27'))).toEqual(['Ana', 'Ben'])
  // Owing the same person again after answering starts a new wait.
  await tickReply(ana.id, '2026-12-27')
  await oweReply('Ana', '', '2027-01-05')
  expect((await repliesNow('2027-01-05')).map((p) => [p.title, p.replySince, p.replyNote])).toEqual([['Ben', '2026-12-24', ''], ['Ana', '2027-01-05', '']])
})

test('the calendar shows yearly days, and hidden areas leave it', async () => {
  await person('Ana', '12-26'); await person('Far', '11-02')
  const subject = await addSubject({ title: 'Art', classTimes: [{ weekdays: [1, 2, 3, 4, 5, 6, 7], start: '08:00', end: '09:00', place: '' }], firstDay: DAY, lastDay: null })
  await addDeadline({ title: 'Essay', subjectId: subject, day: '2026-12-26' })
  await addGoal({ title: 'Read', finishBy: '2026-12-26' }, [])
  const on = async (hidden: Parameters<typeof itemsByDay>[4]) => {
    const items = await itemsByDay('2026-12-21', '9999-12-31', DAY, '2026-12-27', hidden)
    const { occasions = [], deadlines = [], goals = [], schedule = [] } = items['2026-12-26'] ?? {}
    return { days: Object.keys(items).length, found: titles([...occasions, ...deadlines, ...goals, ...schedule]) }
  }
  expect(await on([])).toEqual({ days: 5, found: ["Ana's birthday", 'Essay', 'Read', 'Art'] })
  expect(await on(['people', 'goals'])).toEqual({ days: 5, found: ['Essay', 'Art'] })
  expect(await on(['people', 'goals', 'school'])).toEqual({ days: 0, found: [] })
  expect([(await scheduleForDay(DAY)).length, (await scheduleForDay(DAY, false)).length]).toEqual([1, 0])
})

test('people can be searched, and hidden areas cannot', async () => {
  await person('Tita Niña', '12-26', [{ title: 'Anniversary', day: '03-04' }])
  await oweReply('Tita Niña', 'reunion venue', DAY)
  const find = async (typed: string, hidden: Parameters<typeof readEverything>[1] = []) => search(prepare(await readEverything(DAY, hidden)), wordsOf(typed)).flatMap((g) => g.found.map((f) => `${g.group}: ${f.title}, ${f.note}`))
  for (const typed of ['nina', 'anniversary', 'birthday', 'venue']) expect(await find(typed)).toEqual(['People: Tita Niña, Birthday on Saturday, December 26, waiting for a reply'])
  expect(await find('nina', ['people'])).toEqual([])
})

test('a backup holds people, and a broken date is left out', async () => {
  await person('<b>Ana</b>', '02-29', [{ title: 'Name day', day: '07-26' }])
  await oweReply('Ben', 'the trip', DAY)
  const page = toPage(await makeBackup(null), '')
  expect(page).toContain('&lt;b&gt;Ana&lt;/b&gt;, birthday February 29, Name day July 26')
  expect(page).toContain('Ben, waiting for a reply about the trip')
  const before = await db.people.orderBy('id').toArray()
  await db.people.clear()
  const { backup, damaged } = readBackup(page)
  await restoreBackup(backup, null)
  expect([damaged, await db.people.orderBy('id').toArray()]).toEqual([0, before])
  expect(readBackup(page.replace('"birthday":"02-29"', '"birthday":"02-31"')).damaged).toBe(1)
})
