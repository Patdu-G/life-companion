import 'fake-indexeddb/auto'
import { beforeEach, expect, test } from 'vitest'
import { BackupError, countMissing, makeBackup, readBackup, restoreBackup, toPage } from './backup'
import { addDeadline, addGoal, addNote, addPlan, addSubject, addTask, changeTask, db, deleteTask, entriesBetween, saveEntry } from './db'
import { TABLES } from './sync'

const DAY = '2026-12-23'
const clear = () => Promise.all(TABLES.map((name) => db[name].clear()))
const NASTY = '</script><img src=x onerror=alert(1)> & "quotes" <!-- $& \u2028 é 🎉\nsecond line'

async function fill() {
  const subject = await addSubject({ title: 'Databases', classTimes: [{ weekdays: [1, 3], start: '08:00', end: '09:30', place: 'Room 2' }], firstDay: DAY, lastDay: null })
  await addDeadline({ title: 'Project', subjectId: subject, day: DAY })
  await addNote({ subjectId: subject, title: 'Keys', text: NASTY })
  await addPlan({ title: 'Gym', day: DAY, start: '12:00', end: '13:00', repeat: { every: 'week', weekdays: [3], until: null } })
  await addGoal({ title: 'Read', finishBy: '2027-02-01' }, ['Pick a book'])
  await saveEntry(DAY, { mood: 4, text: NASTY })
  return addTask({ title: 'Vitamins', day: DAY, repeat: { every: 'day', until: null } })
}
const everything = async () => {
  const all = await Promise.all(TABLES.map((name) => db[name].orderBy('id').toArray()))
  // Missing and empty mean the same to the app.
  return all.map((rows) => rows.map((row) => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null).sort())))
}
beforeEach(clear)

test('a backup brings everything back exactly, and only once', async () => {
  await fill()
  const before = await everything()
  const page = toPage(await makeBackup(null), 'Alex')
  await clear()
  const { backup, count, damaged } = readBackup(page)
  expect([count, damaged, await countMissing(backup, null)]).toEqual([8, 0, 8])
  expect(await restoreBackup(backup, null)).toBe(8)
  expect(await everything()).toEqual(before)
  expect(await restoreBackup(backup, null)).toBe(0)
  expect(await everything()).toEqual(before)
})

test('restoring never changes what is still in the app', async () => {
  const id = await fill()
  const { backup } = readBackup(toPage(await makeBackup(null), ''))
  await changeTask(id, { title: 'Vitamins and water' })
  await restoreBackup(backup, null)
  expect((await db.tasks.get(id))?.title).toBe('Vitamins and water')
  await deleteTask(id)
  expect(await countMissing(backup, null)).toBe(1)
  await restoreBackup(backup, null)
  expect(await db.tasks.get(id)).toMatchObject({ title: 'Vitamins and water', deletedAt: null })
})

test('a journal day written again since the backup keeps both texts in one entry', async () => {
  await saveEntry(DAY, { mood: 4, text: 'Old words' })
  const { backup } = readBackup(toPage(await makeBackup(null), ''))
  await clear()
  await saveEntry(DAY, { mood: 2, text: 'New words' })
  await restoreBackup(backup, null)
  const entries = await entriesBetween(DAY, DAY)
  expect(entries).toHaveLength(1)
  expect(entries[0].text).toContain('Old words')
  expect(entries[0].text).toContain('New words')
})

test('the page is safe to open and leaves out deleted entries', async () => {
  const id = await fill()
  await deleteTask(id)
  const page = toPage(await makeBackup(null), '<b>Alex</b>')
  expect(page).not.toContain('<img')
  expect(page).not.toContain('<b>')
  expect(page.match(/<\/script>/g)).toHaveLength(1)
  expect(page).not.toContain('Vitamins')
  expect(page).toContain('Mood: Good')
  expect(page).toContain('Wednesday, December 23, 2026')
})

test('wrong, cut and newer files are refused, and damaged entries are left out', async () => {
  await fill()
  const page = toPage(await makeBackup(null), '')
  for (const bad of ['', '<p>Hello</p>', page.slice(0, -400), page.replace('"version":1', '"version":2'), page.replace('"rows":', '"rows":5,"x":')]) {
    expect(() => readBackup(bad)).toThrow(BackupError)
  }
  const result = readBackup(page.replace('"weekdays":[1,3]', '"weekdays":[1,9]').replace('"start":"12:00"', '"start":"soon"'))
  expect([result.count, result.damaged]).toEqual([6, 2])
})
