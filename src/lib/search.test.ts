import 'fake-indexeddb/auto'
import { beforeEach, expect, test } from 'vitest'
import { addChore } from './chores'
import { addDeadline, addGoal, addNote, addPlan, addSubject, addTask, changeGoal, changeSubject, db, deleteTask, saveEntry, tickTask } from './db'
import { addItem, addList, changeList, clearTicked, GROCERIES, listItems, changeItem } from './home'
import { addBill, addHouseBill, addMoney, addSavings, moveSavings, payBill } from './money'
import { around, markWords, prepare, readEverything, search, wordsOf } from './search'

const DAY = '2026-12-23'
const gone = { deletedAt: '2026-12-23T00:00:00.000Z' }
beforeEach(() => Promise.all(db.tables.map((table) => table.clear())))
const find = async (typed: string) => search(prepare(await readEverything(DAY)), wordsOf(typed)).flatMap((g) => g.found.map((f) => `${g.group}: ${f.title}`))
const only = async (typed: string) => search(prepare(await readEverything(DAY)), wordsOf(typed)).flatMap((g) => g.found)
const inFamily = () => db.state.put({ key: 'family', value: JSON.stringify({ id: 'f', members: [{ id: 'me', name: 'Alex' }] }) })
const subject = (title: string) => addSubject({ title, classTimes: [{ weekdays: [1], start: '10:00', end: '11:00', place: 'Room 204' }], firstDay: '2026-08-03', lastDay: null })

test('one word finds it in every part of the app', async () => {
  await inFamily()
  await addTask({ title: 'Mango task', day: DAY, repeat: null })
  await addPlan({ title: 'Mango plan', day: DAY, start: '09:00', end: '10:00', repeat: null })
  const id = await subject('Mango subject')
  await addDeadline({ title: 'Mango deadline', subjectId: id, day: DAY })
  await addNote({ subjectId: id, title: 'Lecture', text: 'All about the mango' })
  await saveEntry(DAY, { mood: 4, text: 'Ate a mango' })
  await addGoal({ title: 'Mango goal', finishBy: null }, ['Mango step'])
  await addMoney({ kind: 'out', amount: 5000, category: 'food', note: 'Mango shake', day: DAY })
  await addBill({ title: 'Mango bill', amount: 5000, day: DAY, repeat: null })
  await addSavings({ title: 'Mango tree', target: 5000, finishBy: null })
  await addItem(GROCERIES, 'Mango', '1 kg', 'me')
  await addList('Mango party', 'me')
  await addChore({ title: 'Peel mango', day: DAY, repeat: null, forId: null, addedBy: 'me' })
  await addHouseBill({ title: 'Mango delivery', amount: 5000, day: DAY, repeat: null }, 'me')
  expect((await find('mango')).sort()).toEqual([
    'Bills: Mango bill', 'Deadlines: Mango deadline', 'Goals: Mango goal', 'Home: Mango', 'Home: Mango delivery', 'Home: Mango party', 'Home: Peel mango',
    'Journal: Wednesday, December 23', 'Money: Mango shake', 'Notes: Lecture', 'Plans: Mango plan', 'Savings goals: Mango tree', 'Subjects: Mango subject', 'Tasks: Mango step', 'Tasks: Mango task',
  ])
  // Every result opens a screen of its own.
  const to = (await only('mango')).map((f) => f.to)
  expect(new Set(to).size).toBe(15)
})

test('capitals, accents, spaces and word order do not matter, but every word has to match', async () => {
  await addTask({ title: 'Call Tita Niña’s   clinic', day: DAY, repeat: null })
  for (const typed of ['nina', 'NIÑA', '  clinic  tita ', "nin\u0303a's", 'lini']) expect(await find(typed)).toEqual(['Tasks: Call Tita Niña’s clinic'])
  for (const typed of ['', ' ', 'c', 'clinic mango', '.*', 'cl%', '\\']) expect(await find(typed)).toEqual([])
})

test('related words narrow a search but do not find things alone', async () => {
  const id = await subject('Statistics')
  await addDeadline({ title: 'Quiz one', subjectId: id, day: DAY })
  await addNote({ subjectId: id, title: '', text: 'Bayes rule' })
  await saveEntry(DAY, { mood: 4, text: 'Mom cooked sinigang' })
  expect(await find('statistics')).toEqual(['Subjects: Statistics'])
  expect(await find('statistics quiz')).toEqual(['Deadlines: Quiz one'])
  expect(await find('bayes statistics')).toEqual(['Notes: Untitled note'])
  expect(await find('december 23')).toEqual(['Journal: Wednesday, December 23'])
  expect(await find('sinigang december')).toEqual(['Journal: Wednesday, December 23'])
  expect(await find('204')).toEqual(['Subjects: Statistics'])
})

test('what was deleted, left behind or left the list is not found', async () => {
  const id = await subject('Old subject')
  await addNote({ subjectId: id, title: 'Old note', text: '' })
  await addDeadline({ title: 'Old deadline', subjectId: id, day: DAY })
  await changeSubject(id, gone)
  await changeGoal(await addGoal({ title: 'Old goal', finishBy: null }, ['Old step']), gone)
  await deleteTask(await addTask({ title: 'Old task', day: DAY, repeat: null }))
  // Deadlines stay when their subject goes, as the app says.
  expect(await find('old')).toEqual(['Deadlines: Old deadline'])

  await addItem(GROCERIES, 'Zucchini', '', 'me')
  expect(await find('zucchini')).toEqual([])
  await inFamily()
  expect(await find('zucchini')).toEqual(['Home: Zucchini'])
  await changeItem((await listItems(GROCERIES))[0].id, { tickedBy: 'me' })
  await clearTicked(GROCERIES)
  const list = await addList('Zoo trip', 'me')
  await addItem(list, 'Zoo tickets', '', 'me')
  await changeList(list, gone)
  expect([...(await find('zucchini')), ...(await find('zoo'))]).toEqual([])
})

test('a repeating thing shows what is next and one line for all the times before', async () => {
  let id = await addTask({ title: 'Water plants', day: '2026-12-20', repeat: { every: 'day', until: null } })
  for (const day of ['2026-12-20', '2026-12-21', '2026-12-22']) {
    await tickTask(id, day)
    id = (await db.tasks.filter((t) => !t.doneOn).first())!.id
  }
  expect((await only('water')).map((f) => f.note)).toEqual(['For Wednesday, December 23', 'Done 3 times, last on Tuesday, December 22'])
})

test('money is found by its category, and payments and savings are not listed twice', async () => {
  await addMoney({ kind: 'out', amount: 124050, category: 'food', note: 'Lunch', day: DAY })
  await addMoney({ kind: 'in', amount: 50000, category: 'gift', note: '', day: '2025-12-23' })
  await db.bills.clear()
  await payBill((await db.bills.get(await addBill({ title: 'Internet', amount: 149900, day: DAY, repeat: null })))!, 'me', DAY)
  await moveSavings(await addSavings({ title: 'Phone', target: 100, finishBy: null }), 'put', 50, DAY)
  expect((await only('food')).map((f) => [f.title, f.note])).toEqual([['Lunch', '−₱1,240.50, Food, Wed, Dec 23']])
  expect((await only('gift')).map((f) => f.note)).toEqual(['+₱500, Tue, Dec 23, 2025'])
  expect(await find('internet')).toEqual(['Bills: Internet'])
  expect((await only('internet'))[0].note).toBe('₱1,499, paid on Wednesday, December 23')
  expect(await find('savings')).toEqual([])
})

test('titles come before writing, and unfinished before done', async () => {
  const id = await subject('Art')
  await addNote({ subjectId: id, title: 'Colors', text: 'Red paint' })
  await addNote({ subjectId: id, title: 'Repainting', text: '' })
  await addNote({ subjectId: id, title: 'Paint types', text: '' })
  expect(await find('paint')).toEqual(['Notes: Paint types', 'Notes: Repainting', 'Notes: Colors'])
  await tickTask(await addTask({ title: 'Paint door', day: DAY, repeat: null }), DAY)
  await addTask({ title: 'Paint wall', day: '2026-12-01', repeat: null })
  expect((await find('paint')).slice(0, 2)).toEqual(['Tasks: Paint wall', 'Tasks: Paint door'])
})

test('long writing is cut around the match without changing a letter of it', () => {
  const text = `${'word '.repeat(60)}then Niño slept ${'more '.repeat(60)}`.trim()
  const cut = around(text, ['nino'])
  expect(cut).toMatch(/^….*then Niño slept.*…$/)
  expect(cut.length).toBeLessThan(140)
  expect(text).toContain(cut.slice(1, -1))
  expect(around('Short niño', ['nino'])).toBe('Short niño')
  expect(around('Nothing', ['nino'])).toBe('')
  // One long word, such as a link, has nowhere to cut.
  expect(around(`${'x'.repeat(100)}nino${'y'.repeat(300)}`, ['nino'])).toContain('nino')
  const parts = markWords('Niño and niño 👋 İstanbul', ['nino', 'ist'])
  expect(parts.map((p) => p.text).join('')).toBe('Niño and niño 👋 İstanbul')
  expect(parts.filter((p) => p.hit).map((p) => p.text)).toEqual(['Niño', 'niño', 'İst'])
})
