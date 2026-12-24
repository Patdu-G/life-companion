import 'fake-indexeddb/auto'
import { beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { GAB, MOM, SAM, startAccount } from '../../supabase/testAccount'
import type { FamilyServer, Server, TableName } from './sync'

// Two devices share one account: a real local Postgres that ran supabase/setup.sql.
const saved = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) })
let account: Awaited<ReturnType<typeof startAccount>>
let online = true

const familyFor = (user: string): FamilyServer => ({
  members: async () => {
    if (!online) throw new Error('offline')
    return (await account.as(user, 'select user_id, family_id, name from members order by joined_at')).rows as never
  },
  rename: (name) => account.as(user, 'update members set name = $1 where user_id = $2', [name, user]),
  shared: (familyId) => serverFor(user, 'family_id', familyId),
})

function serverFor(user: string, column = 'user_id', owner = user): Server {
  const reach = () => { if (!online) throw new Error('offline') }
  return {
    async pull(table, { at, id }, limit) {
      reach()
      const { rows } = await account.as(user, `select to_jsonb(t) as row from ${table} t where (synced_at, id) > ($1::timestamptz, $2::uuid) and ${column} = '${owner}' order by synced_at, id limit ${limit}`, [at, id])
      return rows.map((r) => r.row) as never
    },
    async push(table, rows) {
      reach()
      const columns = [...Object.keys(rows[0]), column].join()
      const set = columns.split(',').filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join()
      const { rows: out } = await account.as(user, `insert into ${table} as t (${columns}) select ${columns} from jsonb_populate_recordset(null::${table}, $1::jsonb) on conflict (id) do update set ${set} returning to_jsonb(t) as row`,
        [JSON.stringify(rows.map((r) => ({ ...r, [column]: owner })))])
      return out.map((r) => r.row) as never
    },
  }
}

async function device(name: string, user = GAB) {
  saved.set('life-companion:database', name)
  vi.resetModules()
  const data = await import('./db')
  const { syncEntries, syncFamily, readFamily, hasUnsent } = await import('./sync')
  const home = await import('./home')
  const chores = await import('./chores')
  const money = await import('./money')
  const people = await import('./people')
  const health = await import('./health')
  const backup = await import('./backup')
  const server = serverFor(user)
  return { ...data, backup, home, chores, money, people, health, readFamily, syncHome: (name: string) => syncFamily(familyFor(user), { id: user, name }), server, hasUnsent, sync: (use = server) => syncEntries(use) }
}

const DAY = '2026-12-23'
let run = 0
let phone: Awaited<ReturnType<typeof device>>
let laptop: typeof phone
beforeAll(async () => { account = await startAccount() }, 60_000)
beforeEach(async () => {
  online = true
  await account.pg.exec('truncate tasks, plans, subjects, deadlines, notes, entries, goals, people, health, ledger, bills, savings, limits, families, members, items, chores, lists, housebills, join_tries cascade')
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

const LIST = 'groceries'
/** Gab and Mom in one family, each on their own phone. */
async function household() {
  const mom = await device(`mom-${run}`, MOM)
  await account.as(GAB, `select start_family('Gab')`)
  const code = (await account.as(GAB, 'select code from family_code()')).rows[0].code
  await account.as(MOM, `select join_family('${code}', 'Mom')`)
  await phone.syncHome('Gab')
  await mom.syncHome('Mom')
  return mom
}
const shown = async (on: typeof phone) => (await on.home.listItems(LIST)).map((i) => [i.title, i.amount, i.addedBy, i.tickedBy])

test('the family shares one grocery list, and nothing else', async () => {
  const mom = await household()
  expect((await mom.readFamily())?.members.map((m) => m.name)).toEqual(['Gab', 'Mom'])
  await phone.saveEntry(DAY, { mood: 2, text: 'Private' })
  await phone.home.addItem(LIST, 'Rice', '5 kg', GAB)
  await phone.sync(); await phone.syncHome('Gab'); await mom.sync(); await mom.syncHome('Mom')
  expect(await shown(mom)).toEqual([['Rice', '5 kg', GAB, null]])
  expect(await text(mom)).toEqual([])
  const [rice] = await mom.home.listItems(LIST)
  await mom.home.changeItem(rice.id, { tickedBy: MOM })
  await mom.syncHome('Mom'); await phone.syncHome('Gab')
  expect(await shown(phone)).toEqual([['Rice', '5 kg', GAB, MOM]])
  expect(await phone.hasUnsent()).toBe(false)
  const { rows } = await account.pg.query('select count(*)::int as n from entries')
  expect(rows).toEqual([{ n: 1 }])
})

test('cleared groceries are remembered for everyone, and adding one again makes no copy', async () => {
  const mom = await household()
  await phone.home.addItem(LIST, 'Rice', '', GAB)
  await later()
  await phone.home.addItem(LIST, 'Eggs', '', GAB)
  const [rice] = await phone.home.listItems(LIST)
  await phone.home.changeItem(rice.id, { tickedBy: GAB })
  const ids = await phone.home.clearTicked(LIST)
  expect(ids).toEqual([rice.id])
  await phone.syncHome('Gab'); await mom.syncHome('Mom')
  expect(await shown(mom)).toEqual([['Eggs', '', GAB, null]])
  expect((await mom.home.boughtBefore(LIST)).map((i) => i.title)).toEqual(['Rice'])
  expect(await mom.home.addItem(LIST, ' rice ', '2 kg', MOM)).toBe(true)
  expect(await mom.home.addItem(LIST, 'Rice', '', MOM)).toBe(false)
  await mom.syncHome('Mom'); await phone.syncHome('Gab')
  expect(await shown(phone)).toEqual([['Eggs', '', GAB, null], ['rice', '2 kg', MOM, null]])
  expect(await phone.db.items.count()).toBe(2)
  expect(await phone.home.boughtBefore(LIST)).toEqual([])
})

test('the list works offline in the shop and catches up later', async () => {
  const mom = await household()
  await phone.home.addItem(LIST, 'Rice', '', GAB)
  await phone.syncHome('Gab'); await mom.syncHome('Mom')
  online = false
  const [rice] = await mom.home.listItems(LIST)
  await mom.home.changeItem(rice.id, { tickedBy: MOM })
  await phone.home.addItem(LIST, 'Soap', '', GAB)
  await expect(mom.syncHome('Mom')).rejects.toThrow()
  expect(await mom.hasUnsent()).toBe(true)
  online = true
  await mom.syncHome('Mom'); await phone.syncHome('Gab'); await mom.syncHome('Mom')
  for (const on of [phone, mom]) expect(await shown(on)).toEqual([['Soap', '', GAB, null], ['Rice', '', GAB, MOM]])
})

test('someone removed loses the list on their phone but keeps their own entries', async () => {
  const mom = await household()
  await mom.saveEntry(DAY, { mood: 4, text: 'Mine' })
  await phone.home.addItem(LIST, 'Rice', '', GAB)
  await phone.syncHome('Gab'); await mom.syncHome('Mom')
  await account.as(GAB, `select leave_family('${MOM}')`)
  await mom.home.addItem(LIST, 'Not sent', '', MOM)
  await mom.syncHome('Mom')
  expect(await mom.readFamily()).toBeNull()
  expect(await mom.db.items.count()).toBe(0)
  expect(await text(mom)).toEqual(['Mine'])
  expect(await shown(phone)).toHaveLength(1)
  // Joining a different family starts with that family's list only.
  await account.as(SAM, `select start_family('Sam')`)
  const code = (await account.as(SAM, 'select code from family_code()')).rows[0].code
  await account.as(MOM, `select join_family('${code}', 'Mom')`)
  await mom.syncHome('Mama')
  expect((await mom.readFamily())?.members.map((m) => m.name)).toEqual(['Sam', 'Mama'])
  expect(await shown(mom)).toEqual([])
})

const daily = { every: 'day' as const, until: null }
const todo = async (on: typeof phone, day = DAY) => (await on.chores.allChores(day)).map((c) => [c.title, c.day, c.forId, c.doneBy])

test('a chore is shared, and shows in Today only for the person it is for', async () => {
  const mom = await household()
  await phone.chores.addChore({ title: 'Trash', day: DAY, repeat: null, forId: MOM, addedBy: GAB })
  await later()
  await phone.chores.addChore({ title: 'Dishes', day: DAY, repeat: null, forId: null, addedBy: GAB })
  await phone.chores.addChore({ title: 'Laundry', day: '2026-12-24', repeat: null, forId: MOM, addedBy: GAB })
  await phone.syncHome('Gab'); await mom.syncHome('Mom')
  expect((await todo(mom)).map(([title]) => title)).toEqual(['Trash', 'Dishes', 'Laundry'])
  expect((await mom.chores.myChores(DAY, MOM)).map((c) => c.title)).toEqual(['Trash'])
  expect(await phone.chores.myChores(DAY, GAB)).toEqual([])
  const [trash] = await mom.chores.allChores(DAY)
  await mom.chores.tickChore(trash.id, DAY, MOM)
  await mom.syncHome('Mom'); await phone.syncHome('Gab')
  expect((await todo(phone)).at(-1)).toEqual(['Trash', DAY, MOM, MOM])
  expect((await phone.chores.allChores('2026-12-24')).map((c) => c.title)).toEqual(['Dishes', 'Laundry'])
  expect(await phone.hasUnsent()).toBe(false)
})

test('two people ticking the same repeating chore offline get one next chore, still for the same person', async () => {
  const mom = await household()
  await phone.chores.addChore({ title: 'Trash', day: '2026-12-21', repeat: daily, forId: MOM, addedBy: GAB })
  await phone.syncHome('Gab'); await mom.syncHome('Mom')
  const [trash] = await phone.chores.allChores(DAY)
  await phone.chores.tickChore(trash.id, DAY, GAB)
  await later()
  await mom.chores.tickChore(trash.id, DAY, MOM)
  await phone.syncHome('Gab'); await mom.syncHome('Mom'); await phone.syncHome('Gab')
  for (const on of [phone, mom]) expect(await todo(on)).toEqual([['Trash', '2026-12-24', MOM, null], ['Trash', '2026-12-21', MOM, MOM]])
  // Unticking takes the next one back.
  await mom.chores.tickChore(trash.id, null, MOM)
  await mom.syncHome('Mom'); await phone.syncHome('Gab')
  for (const on of [phone, mom]) expect(await todo(on)).toEqual([['Trash', '2026-12-21', MOM, null]])
  expect((await phone.db.chores.get(trash.id))?.repeat).toEqual(daily)
})

test('leaving the family clears chores, and groceries still sync before the chores table exists', async () => {
  const mom = await household()
  await phone.chores.addChore({ title: 'Trash', day: DAY, repeat: null, forId: null, addedBy: GAB })
  await phone.syncHome('Gab'); await mom.syncHome('Mom')
  await account.as(MOM, 'select leave_family()')
  await mom.syncHome('Mom')
  expect(await mom.db.chores.count()).toBe(0)
  const { SyncError, syncFamily } = await import('./sync')
  const real = familyFor(GAB)
  const missing = () => Promise.reject(new SyncError('no table', false, 'PGRST205'))
  await syncFamily({ ...real, shared: (id) => {
    const server = real.shared(id)
    return { pull: (table, ...rest) => (table === 'chores' ? missing() : server.pull(table, ...rest)), push: (table, rows) => (table === 'chores' ? missing() : server.push(table, rows)) }
  } }, { id: GAB, name: 'Gab' })
})

test('things to buy keep their price and link, and a named list is shared, renamed and deleted for everyone', async () => {
  const mom = await household()
  await phone.home.addItem('things', 'Fan', '', GAB, { price: '1,500', link: 'https://shop.example/fan' })
  const trip = await phone.home.addList(' Packing ', GAB)
  await phone.home.addItem(trip, 'Towels', '2', GAB)
  await phone.syncHome('Gab'); await mom.syncHome('Mom')
  const [fan] = await mom.home.listItems('things')
  expect([fan.title, fan.price, fan.link]).toEqual(['Fan', '1,500', 'https://shop.example/fan'])
  expect((await mom.home.namedLists()).map((l) => [l.title, l.addedBy])).toEqual([['Packing', GAB]])
  expect(await mom.home.waitingOn()).toEqual({ things: 1, [trip]: 1 })
  expect(await shown(mom)).toEqual([])
  // Ticking on another phone keeps the price.
  await mom.home.changeItem(fan.id, { tickedBy: MOM })
  await mom.home.changeList(trip, { title: 'Beach' })
  await mom.syncHome('Mom'); await phone.syncHome('Gab')
  expect((await phone.home.listItems('things'))[0]).toMatchObject({ price: '1,500', tickedBy: MOM })
  expect((await phone.home.namedLists()).map((l) => l.title)).toEqual(['Beach'])
  await phone.home.changeList(trip, { deletedAt: new Date().toISOString() })
  await phone.syncHome('Gab'); await mom.syncHome('Mom')
  expect(await mom.home.namedLists()).toEqual([])
  await account.as(MOM, 'select leave_family()')
  await mom.syncHome('Mom')
  expect(await mom.db.lists.count()).toBe(0)
})

test('a phone that fetched items before prices existed gets them after it updates', async () => {
  await household()
  await phone.home.addItem('things', 'Fan', '', GAB, { price: '1,500' })
  await phone.syncHome('Gab')
  const [fan] = await phone.db.items.toArray()
  const { default: Dexie } = await import('dexie')
  const { price: _price, link: _link, ...old } = fan
  // The database as the version before this one left it.
  const name = `old-${run}`
  const before = new Dexie(name)
  before.version(1).stores({ tasks: 'id, day', plans: 'id, day' })
  before.version(8).stores({ tasks: 'id, day, doneOn, goalId', plans: 'id, day', subjects: 'id', deadlines: 'id, day', notes: 'id, subjectId', entries: 'id, day', goals: 'id, finishBy', state: 'key', items: 'id, list', chores: 'id' })
  await before.table('items').add(old)
  await before.table('state').bulkAdd([...await phone.db.state.toArray(), { key: 'pulled:items', value: new Date(Date.now() + 3_600_000).toISOString() }].filter((s, i, all) => all.findLastIndex((o) => o.key === s.key) === i))
  before.close()
  const updated = await device(name)
  expect((await updated.home.listItems('things')).map((i) => i.title)).toEqual(['Fan'])
  await updated.syncHome('Gab')
  expect((await updated.home.listItems('things'))[0].price).toBe('1,500')
  expect(await updated.hasUnsent()).toBe(false)
})

test('only web links are kept, even inside a sentence', async () => {
  const { webLink } = phone.home
  expect(webLink('Look at this! https://shop.example/a?b=1 so cheap')).toBe('https://shop.example/a?b=1')
  expect(webLink(' www.shop.example/fan ')).toBe('https://www.shop.example/fan')
  for (const bad of ['javascript:alert(1)', 'data:text/html,hi', 'fan', 'blue fan at the mall', 'file:///c:/x']) expect(webLink(bad)).toBeNull()
})

test('money reaches your other devices and nobody else, even family', async () => {
  const mom = await household()
  await phone.money.addMoney({ kind: 'in', amount: 500_000_00, category: 'start', note: '', day: DAY })
  await phone.money.addMoney({ kind: 'out', amount: 4550, category: 'food', note: 'Lunch', day: DAY })
  await both(); await mom.sync(); await mom.syncHome('Mom')
  expect(await laptop.money.moneyNow(DAY)).toEqual({ left: 49995450, spentToday: 4550, saved: 0 })
  expect(await mom.money.moneyNow(DAY)).toBeNull()
  expect((await account.as(MOM, 'select * from ledger')).rows).toEqual([])
})

test('everything else still syncs when the money table is not there yet', async () => {
  // This is the laptop's copy, because it was loaded last.
  const { SyncError } = await import('./sync')
  const missing = () => Promise.reject(new SyncError('no table', false, 'PGRST205'))
  const early: Server = {
    pull: (table, ...rest) => (table === 'ledger' ? missing() : laptop.server.pull(table, ...rest)),
    push: (table, rows) => (table === 'ledger' ? missing() : laptop.server.push(table, rows)),
  }
  await laptop.money.addMoney({ kind: 'out', amount: 100, category: 'food', note: '', day: DAY })
  await laptop.saveEntry(DAY, { mood: 3, text: 'Still here' })
  await laptop.sync(early); await phone.sync()
  expect(await text(phone)).toEqual(['Still here'])
  // It goes up once the table is there.
  await both()
  expect((await phone.money.moneyNow(DAY))?.left).toBe(-100)
})

test('limits, savings and your own bills reach your other devices and stay private', async () => {
  const mom = await household()
  await phone.money.setLimits({ food: 5000 })
  const goal = (await phone.money.addSavings({ title: 'Shoes', target: 9000, finishBy: null }))!
  await phone.money.moveSavings(goal, 'put', 4000, DAY)
  const bill = (await phone.money.addBill({ title: 'Phone plan', amount: 29900, day: DAY, repeat: { every: 'month', monthDay: 23, until: null } }))!
  await both()
  expect(await laptop.money.limitsNow()).toEqual({ food: 5000 })
  expect((await laptop.money.savingsGoals())[0].saved).toBe(4000)
  // Paid on both without internet, it still counts once and makes one next bill.
  for (const on of [phone, laptop]) await on.money.payBill((await on.db.bills.get(bill))!, GAB, DAY)
  await both()
  for (const on of [phone, laptop]) {
    expect((await on.money.moneyNow(DAY))?.left).toBe(-33900)
    expect((await on.money.myBills(DAY)).map((b) => b.day)).toEqual(['2027-01-23', DAY])
  }
  for (const table of ['bills', 'savings', 'limits', 'ledger']) expect((await account.as(MOM, `select * from ${table}`)).rows).toEqual([])
  await mom.sync()
  expect(await mom.money.myBills(DAY)).toEqual([])
})

const houseBill = async (mom: typeof phone) => {
  await phone.money.addMoney({ kind: 'in', amount: 100000, category: 'start', note: '', day: DAY })
  await mom.money.addMoney({ kind: 'in', amount: 100000, category: 'start', note: '', day: DAY })
  await phone.money.addHouseBill({ title: 'Electricity', amount: 30000, day: DAY, repeat: null }, GAB)
  await phone.syncHome('Gab'); await mom.syncHome('Mom')
  return (on: typeof phone) => on.money.houseBills(DAY).then(([bill]) => bill)
}
const leftOn = async (on: typeof phone) => (await on.money.moneyNow(DAY))?.left

test('a household bill shows who paid, and only comes off that person', async () => {
  const mom = await household()
  const bill = await houseBill(mom)
  expect(await mom.money.payBill(await bill(mom), MOM, DAY)).toBe(true)
  await mom.syncHome('Mom'); await phone.syncHome('Gab')
  expect([(await bill(phone)).doneBy, await leftOn(phone), await leftOn(mom)]).toEqual([MOM, 100000, 70000])
  // It was really Gab who paid. Mom gets hers back once that reaches her.
  await later()
  await phone.money.changeBill(await bill(phone), GAB, { doneBy: GAB })
  await phone.syncHome('Gab'); await mom.syncHome('Mom')
  expect([(await bill(mom)).doneBy, await leftOn(phone), await leftOn(mom)]).toEqual([GAB, 70000, 100000])
})

test('two people ticking the same household bill offline leaves one payment', async () => {
  const mom = await household()
  const bill = await houseBill(mom)
  await phone.money.payBill(await bill(phone), GAB, DAY)
  await later()
  await mom.money.payBill(await bill(mom), MOM, DAY)
  for (const _ of [1, 2]) { await phone.syncHome('Gab'); await mom.syncHome('Mom') }
  expect([(await bill(phone)).doneBy, await leftOn(phone), await leftOn(mom)]).toEqual([MOM, 100000, 70000])
})

test('a payment that arrives before its bill is kept', async () => {
  const mom = await household()
  const bill = await houseBill(mom)
  await laptop.syncHome('Gab')
  await phone.money.payBill(await bill(phone), GAB, DAY)
  await phone.sync(); await laptop.sync(); await laptop.syncHome('Gab')
  expect(await leftOn(laptop)).toBe(70000)
  await phone.syncHome('Gab'); await laptop.syncHome('Gab')
  expect([await leftOn(laptop), (await bill(laptop)).doneBy]).toEqual([70000, GAB])
})

test('someone who does not use Money can still tick a household bill', async () => {
  const mom = await household()
  await phone.money.addHouseBill({ title: 'Water', amount: 30000, day: DAY, repeat: null }, GAB)
  await phone.syncHome('Gab'); await mom.syncHome('Mom')
  const [bill] = await mom.money.houseBills(DAY)
  expect(await mom.money.payBill(bill, MOM, DAY)).toBe(false)
  expect(await mom.money.moneyNow(DAY)).toBeNull()
  await mom.syncHome('Mom'); await phone.syncHome('Gab')
  expect((await phone.money.houseBills(DAY))[0].doneBy).toBe(MOM)
})

test('updating from the first Money version keeps every entry', async () => {
  const { Dexie } = await import('dexie')
  const name = `first-money-${run}`
  const before = new Dexie(name)
  before.version(10).stores({ tasks: 'id, day, doneOn, goalId', plans: 'id, day', subjects: 'id', deadlines: 'id, day', notes: 'id, subjectId', entries: 'id, day', goals: 'id, finishBy', state: 'key', items: 'id, list', chores: 'id', lists: 'id', ledger: 'id, day' })
  const at = '2026-12-23T08:00:00.000Z'
  const row = { kind: 'in', amount: 50000, category: 'start', note: '', day: DAY, createdAt: at, updatedAt: at, deletedAt: null, sent: at }
  await before.table('ledger').bulkAdd([
    { ...row, id: '00000000-0000-4000-8000-0000000000a1' },
    { ...row, id: '00000000-0000-4000-8000-0000000000a2', kind: 'out', amount: 4550, category: 'food' },
  ])
  await before.table('state').put({ key: 'pulled:ledger', value: at })
  before.close()
  const updated = await device(name)
  expect((await updated.money.moneyNow(DAY))?.left).toBe(45450)
  await updated.sync(); await phone.sync()
  expect((await updated.money.moneyNow(DAY))?.left).toBe(45450)
  expect((await phone.money.moneyNow(DAY))?.left).toBe(45450)
  expect(await updated.hasUnsent()).toBe(false)
})

test('people reach your other devices, and nobody else, even family', async () => {
  const id = await phone.people.addPerson({ title: 'Ana', birthday: '02-29', dates: [{ title: 'Name day', day: '07-26' }] })
  await phone.people.oweReply('Ana', 'the trip', DAY)
  await phone.addTask({ title: 'Renew license', day: DAY, repeat: { every: 'year', month: 12, monthDay: 23, until: null } })
  await both()
  expect(await laptop.db.people.get(id)).toEqual(await phone.db.people.get(id))
  expect((await laptop.db.tasks.toArray())[0].repeat).toEqual({ every: 'year', month: 12, monthDay: 23, until: null })
  await laptop.people.tickReply(id, DAY)
  await laptop.sync(); await phone.sync()
  expect((await phone.people.repliesNow('2026-12-24'))).toEqual([])
  const moms = await device(`moms-people-${run}`, MOM)
  await moms.sync()
  expect(await moms.db.people.count()).toBe(0)
})

test('water added on two devices without internet is all counted, and one night is kept', async () => {
  await phone.health.changeWater(DAY, 1)
  await both()
  online = false
  for (let i = 0; i < 2; i++) await phone.health.changeWater(DAY, 1)
  for (let i = 0; i < 3; i++) await laptop.health.changeWater(DAY, 1)
  await phone.health.saveSleep(DAY, { start: '23:00', end: '06:00', amount: 420, part: '' })
  await later()
  await laptop.health.saveSleep(DAY, { start: '22:30', end: '06:00', amount: 450, part: 'good' })
  await phone.health.addHealth({ kind: 'meal', day: DAY, part: 'lunch', title: 'Adobo' })
  await laptop.health.addHealth({ kind: 'workout', day: DAY, title: 'Walk', amount: 30 })
  online = true
  await both()
  for (const device of [phone, laptop]) {
    const day = await device.health.healthOn(DAY)
    expect([day.water, day.sleep?.amount, day.meals.length, day.workouts.length]).toEqual([6, 450, 1, 1])
  }
  // Deleting the night takes both copies away, so the older one doesn't come back.
  await phone.health.deleteSleep(DAY)
  await both()
  expect((await laptop.health.healthOn(DAY)).sleep).toBeNull()
  const moms = await device(`moms-health-${run}`, MOM)
  await moms.sync()
  expect(await moms.db.health.count()).toBe(0)
})
