import 'fake-indexeddb/auto'
import { beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { GAB, MOM, startAccount } from '../../supabase/testAccount'
import type { Server, TableName } from './sync'

// Two devices share one account: a real local Postgres that ran supabase/setup.sql.
const saved = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) })
let account: Awaited<ReturnType<typeof startAccount>>
let online = true

function serverFor(user: string): Server {
  const reach = () => { if (!online) throw new Error('offline') }
  return {
    async pull(table, { at, id }, limit) {
      reach()
      const { rows } = await account.as(user, `select to_jsonb(t) as row from ${table} t where (synced_at, id) > ($1::timestamptz, $2::uuid) order by synced_at, id limit ${limit}`, [at, id])
      return rows.map((r) => r.row) as never
    },
    async push(table, rows) {
      reach()
      const columns = [...Object.keys(rows[0]), 'user_id'].join()
      const set = columns.split(',').filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join()
      const { rows: out } = await account.as(user, `insert into ${table} as t (${columns}) select ${columns} from jsonb_populate_recordset(null::${table}, $1::jsonb) on conflict (id) do update set ${set} returning to_jsonb(t) as row`,
        [JSON.stringify(rows.map((r) => ({ ...r, user_id: user })))])
      return out.map((r) => r.row) as never
    },
  }
}

async function device(name: string, user = GAB) {
  saved.set('life-companion:database', name)
  vi.resetModules()
  const data = await import('./db')
  const { syncEntries, hasUnsent } = await import('./sync')
  const backup = await import('./backup')
  const server = serverFor(user)
  return { ...data, backup, server, hasUnsent, sync: (use = server) => syncEntries(use) }
}

const DAY = '2026-12-23'
let run = 0
let phone: Awaited<ReturnType<typeof device>>
let laptop: typeof phone
beforeAll(async () => { account = await startAccount() }, 60_000)
beforeEach(async () => {
  online = true
  await account.pg.exec('truncate tasks, plans, subjects, deadlines, notes, entries, goals')
  phone = await device(`phone-${++run}`)
  laptop = await device(`laptop-${run}`)
})
const both = async () => { await phone.sync(); await laptop.sync(); await phone.sync() }
const text = async (on: typeof phone) => (await on.entriesBetween(DAY, DAY)).map((e) => e.text)
const later = () => new Promise((r) => setTimeout(r, 5))

test('everything on one device reaches the other unchanged', async () => {
  const subject = (await phone.addSubject({ title: 'Databases', classTimes: [{ weekdays: [1, 3], start: '08:00', end: '09:30', place: 'Room 2' }], firstDay: DAY, lastDay: null }))!
  await phone.setSkipped(subject, DAY, true)
  await phone.addDeadline({ title: 'Project', subjectId: subject, day: DAY })
  await phone.addNote({ subjectId: subject, title: 'Keys', text: 'Primary' })
  await phone.addPlan({ title: 'Lunch', day: DAY, start: '12:00', end: '13:00' })
  await phone.addTask({ title: 'Groceries', day: DAY })
  await phone.addGoal({ title: 'Read', finishBy: null }, ['Pick a book', 'Start'])
  await phone.saveEntry(DAY, { mood: 4, text: 'Good day' })
  await both()
  for (const table of ['subjects', 'deadlines', 'notes', 'plans', 'tasks', 'goals', 'entries'] as TableName[]) {
    const [a, b] = [await phone.db[table].toArray(), await laptop.db[table].toArray()]
    expect(b.length).toBeGreaterThan(0)
    expect(b.map((r) => ({ ...r }))).toEqual(a.map((r) => ({ ...r })))
  }
  expect((await laptop.allGoals())[0].steps.map((s) => s.title)).toEqual(['Pick a book', 'Start'])
  expect(await phone.hasUnsent()).toBe(false)
})

test('edits, ticks, deletes and undo travel both ways', async () => {
  const id = (await phone.addTask({ title: 'Groceries', day: DAY }))!
  await both()
  await laptop.changeTask(id, { doneOn: DAY })
  await laptop.sync(); await phone.sync()
  expect((await phone.db.tasks.get(id))!.doneOn).toBe(DAY)
  await phone.deleteTask(id)
  await both()
  expect(await laptop.tasksForToday(DAY)).toEqual([])
  await laptop.restoreTask(id)
  await laptop.sync(); await phone.sync()
  expect(await phone.tasksForToday(DAY)).toHaveLength(1)
})

test('repeating tasks and plans reach the other device, and one ticked on both makes one next task', async () => {
  const id = (await phone.addTask({ title: 'Vitamins', day: DAY, repeat: { every: 'day', until: null } }))!
  const plan = (await phone.addPlan({ title: 'Gym', day: DAY, start: '07:00', end: '08:00', repeat: { every: 'week', weekdays: [3, 5], until: null } }))!
  await phone.skipPlan(plan, '2026-12-25', true)
  await both()
  expect(await laptop.scheduleForDay('2026-12-25')).toEqual([])
  expect((await laptop.scheduleForDay('2026-12-30')).map((s) => s.title)).toEqual(['Gym'])
  online = false
  await phone.tickTask(id, DAY)
  await laptop.tickTask(id, DAY)
  online = true
  await both()
  for (const on of [phone, laptop]) expect((await on.tasksForToday('2026-12-24')).map((t) => [t.title, t.day])).toEqual([['Vitamins', '2026-12-24']])
  await laptop.tickTask(id, null)
  await both()
  for (const on of [phone, laptop]) expect((await on.tasksForToday('2026-12-24')).map((t) => t.day)).toEqual([DAY])
})

test('a repeating task ticked by an older version of the app still gets its next one', async () => {
  const id = (await phone.addTask({ title: 'Vitamins', day: DAY, repeat: { every: 'day', until: null } }))!
  await both()
  await laptop.changeTask(id, { doneOn: DAY })
  await laptop.sync((({ push, pull }) => ({ push, pull }))(laptop.server))
  await both()
  for (const on of [phone, laptop]) expect((await on.tasksForToday('2026-12-24')).map((t) => t.day)).toEqual(['2026-12-24'])
})

test("entries restored into another person's account sync without touching the first one", async () => {
  const goal = (await phone.addGoal({ title: 'Read', finishBy: null }, ['Pick a book']))!
  await phone.addTask({ title: 'Vitamins', day: DAY, repeat: { every: 'day', until: null } })
  await phone.saveEntry(DAY, { mood: 4, text: 'Mine' })
  await phone.sync()
  const page = await phone.backup.makeBackup(GAB)
  const other = await device(`mom-${run}`, MOM)
  expect(await other.backup.restoreBackup(page, MOM)).toBe(4)
  await other.sync()
  expect(await other.hasUnsent()).toBe(false)
  expect(await other.backup.restoreBackup(page, MOM)).toBe(0)
  const [restored] = await other.allGoals()
  expect(restored.id).not.toBe(goal)
  expect(restored.steps.map((s) => s.title)).toEqual(['Pick a book'])
  const { rows } = await account.pg.query('select user_id, count(*)::int as n from tasks group by 1 order by 1')
  expect(rows).toEqual([{ user_id: GAB, n: 2 }, { user_id: MOM, n: 2 }])
})

test('restoring a deleted entry reaches the other device', async () => {
  const id = (await phone.addTask({ title: 'Groceries', day: DAY }))!
  const copy = await phone.backup.makeBackup(GAB)
  await both()
  await laptop.deleteTask(id)
  await both()
  expect(await phone.tasksForToday(DAY)).toEqual([])
  expect(await phone.backup.restoreBackup(copy, GAB)).toBe(1)
  await both()
  expect((await laptop.tasksForToday(DAY)).map((t) => t.title)).toEqual(['Groceries'])
})

test('the newest change wins, whichever device syncs first', async () => {
  const id = (await phone.addTask({ title: 'First', day: DAY }))!
  await both()
  await phone.changeTask(id, { title: 'Older' })
  await later()
  await laptop.changeTask(id, { title: 'Newer' })
  await laptop.sync(); await phone.sync(); await laptop.sync()
  expect((await phone.db.tasks.get(id))!.title).toBe('Newer')
  expect((await laptop.db.tasks.get(id))!.title).toBe('Newer')
  expect(await phone.hasUnsent()).toBe(false)
})

test('changes made offline wait, then go up', async () => {
  online = false
  await phone.addTask({ title: 'On the bus', day: DAY })
  await expect(phone.sync()).rejects.toThrow('offline')
  expect(await phone.hasUnsent()).toBe(true)
  online = true
  await both()
  expect((await laptop.tasksForToday(DAY)).map((t) => t.title)).toEqual(['On the bus'])
})

test('the same journal day started on both devices becomes one entry with both texts', async () => {
  await phone.saveEntry(DAY, { mood: 2, text: 'Morning' })
  await later()
  await laptop.saveEntry(DAY, { mood: 5, text: 'Evening' })
  await both(); await both()
  expect(await text(phone)).toEqual(['Morning\n\nEvening'])
  expect(await text(laptop)).toEqual(['Morning\n\nEvening'])
  expect((await phone.entriesBetween(DAY, DAY))[0].mood).toBe(5)
  expect(await phone.hasUnsent() || await laptop.hasUnsent()).toBe(false)
})

test('one entry changed on both devices keeps both texts', async () => {
  await phone.saveEntry(DAY, { text: 'Start' })
  await both()
  await phone.saveEntry(DAY, { text: 'Start, phone' })
  await later()
  await laptop.saveEntry(DAY, { text: 'Start, laptop' })
  await both(); await both()
  const [joined] = await text(phone)
  expect(joined).toContain('Start, phone')
  expect(joined).toContain('Start, laptop')
  expect(await text(laptop)).toEqual([joined])
})

test('words that sync in while the form is open are not overwritten', async () => {
  await laptop.saveEntry(DAY, { text: 'From the laptop' })
  await laptop.sync(); await phone.sync()
  await phone.saveEntry(DAY, { text: 'Typed on the phone' }, '')
  expect(await text(phone)).toEqual(['From the laptop\n\nTyped on the phone'])
  // Nothing new came in, so an edit replaces the text as usual.
  await phone.saveEntry(DAY, { text: 'Short' }, 'From the laptop\n\nTyped on the phone')
  expect(await text(phone)).toEqual(['Short'])
})

test('an edit made while a sync is running is kept and sent next', async () => {
  await phone.saveEntry(DAY, { text: 'One' })
  await phone.sync({ ...phone.server, push: async (table, rows) => {
    const out = await phone.server.push(table, rows)
    if (table === 'entries') await phone.saveEntry(DAY, { text: 'Two' })
    return out
  } })
  expect(await text(phone)).toEqual(['Two'])
  expect(await phone.hasUnsent()).toBe(true)
  await both()
  expect(await text(phone)).toEqual(['Two'])
  expect(await text(laptop)).toEqual(['Two'])
})

test('a lost reply does not duplicate or lose anything', async () => {
  await phone.saveEntry(DAY, { text: 'One' })
  const lost: Server = { ...phone.server, push: async (table, rows) => { await phone.server.push(table, rows); throw new Error('lost') } }
  await expect(phone.sync(lost)).rejects.toThrow('lost')
  await both()
  expect(await text(phone)).toEqual(['One'])
  expect(await text(laptop)).toEqual(['One'])
})

test('a device with a slow or fast clock still gets its changes through', async () => {
  const id = (await laptop.addTask({ title: 'First', day: DAY }))!
  await both()
  for (const shift of [-3_600_000, 3_600_000]) {
    vi.useFakeTimers({ now: Date.now() + shift, toFake: ['Date'] })
    await phone.changeTask(id, { title: `Clock ${shift}` })
    vi.useRealTimers()
    await phone.sync(); await laptop.sync()
    expect((await laptop.db.tasks.get(id))!.title).toBe(`Clock ${shift}`)
  }
  await laptop.changeTask(id, { title: 'Back to normal' })
  await laptop.sync(); await phone.sync()
  expect((await phone.db.tasks.get(id))!.title).toBe('Back to normal')
})

test('one row the database refuses does not hold back the rest', async () => {
  const { SyncError } = await import('./sync')
  await laptop.addTask({ title: 'Bad', day: DAY })
  await laptop.addTask({ title: 'Good', day: DAY })
  const picky: Server = { ...laptop.server, push: async (table, rows) => {
    if (rows.some((r) => r.title === 'Bad')) throw new SyncError('refused', false, '22P05')
    return laptop.server.push(table, rows)
  } }
  await expect(laptop.sync(picky)).rejects.toThrow('refused')
  await phone.sync()
  expect((await phone.tasksForToday(DAY)).map((t) => t.title)).toEqual(['Good'])
})

test('more rows than fit in one page all arrive', async () => {
  await phone.db.tasks.bulkAdd(Array.from({ length: 1200 }, (_, i) => ({
    id: phone.newId(), createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', deletedAt: null, title: `${i}`, day: DAY, doneOn: null,
  })))
  await both()
  expect(await laptop.db.tasks.count()).toBe(1200)
}, 20_000)

test("another person's account gets none of it", async () => {
  const mom = await device(`mom-${run}`, MOM)
  await phone.saveEntry(DAY, { text: 'Private' })
  await phone.sync(); await mom.sync()
  expect(await mom.db.entries.count()).toBe(0)
})
