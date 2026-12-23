import 'fake-indexeddb/auto'
import { beforeEach, expect, test } from 'vitest'
import { makeBackup, readBackup, restoreBackup, toPage } from './backup'
import { db } from './db'
import { addBill, addMoney, addSavings, billsForToday, buyWithSavings, changeBill, changeMoney, deleteSavings, formatAmount, limitsNow, markBillDeleted, moneyBetween, moneyNow, moveSavings, myBills, overLimit, payBill, readAmount, savingsGoals, setLimits, typedAmount } from './money'

const DAY = '2026-12-23'
const spend = (amount: number, category = 'food', day = DAY) => addMoney({ kind: 'out', amount, category, note: '', day })
beforeEach(() => Promise.all([db.ledger, db.bills, db.savings, db.limits].map((table) => table.clear())))
const left = async () => (await moneyNow(DAY))?.left
const start = (amount: number) => addMoney({ kind: 'in', amount, category: 'start', note: '', day: DAY })

test('amounts are read the way people type them', () => {
  const good = { '150': 15000, '45.5': 4550, '45.50': 4550, '1,500': 150000, '₱ 1,234,567.89': 123456789, '.75': 75, '0.01': 1, '20.': 2000, '1.15': 115 }
  for (const [typed, amount] of Object.entries(good)) expect(readAmount(typed)).toBe(amount)
  for (const bad of ['', '.', '0', '-5', '12,50', '1.234', '1e5', 'abc', '5 pesos', '1000000000']) expect(readAmount(bad)).toBeNull()
})

test('amounts show centavos only when there are some', () => {
  expect([150000, 4550, 5, 0, -20050].map(formatAmount)).toEqual(['₱1,500', '₱45.50', '₱0.05', '₱0', '−₱200.50'])
  for (const amount of [150000, 4550, 5]) expect(readAmount(typedAmount(amount))).toBe(amount)
})

test("what's left counts everything ever added, and deleting something puts it back", async () => {
  expect(await moneyNow(DAY)).toBeNull()
  await addMoney({ kind: 'in', amount: 100000, category: 'start', note: '', day: '2026-11-02' })
  // Ten of these would drift if they were added as decimals.
  for (let i = 0; i < 10; i++) await spend(10)
  const id = await spend(25050, 'fun', '2026-12-22')
  expect(await moneyNow(DAY)).toEqual({ left: 100000 - 100 - 25050, spentToday: 100, saved: 0 })
  await changeMoney(id, { deletedAt: new Date().toISOString() })
  expect(await moneyNow(DAY)).toEqual({ left: 99900, spentToday: 100, saved: 0 })
})

test('a month has its own totals, biggest spending first, and days newest first', async () => {
  await addMoney({ kind: 'in', amount: 50000, category: 'allowance', note: 'From Mom', day: '2026-12-01' })
  await spend(5000, 'transport', '2026-12-01')
  await spend(9000)
  await spend(1000, 'something a newer version added')
  await spend(700, 'other')
  await spend(99999, 'food', '2026-11-30')
  const month = await moneyBetween('2026-12-01', '2026-12-31')
  expect([month.in, month.out]).toEqual([50000, 15700])
  expect(month.spent).toEqual({ food: 9000, transport: 5000, other: 1700 })
  expect(month.days.map((d) => [d.day, d.rows.length])).toEqual([[DAY, 3], ['2026-12-01', 2]])
})

test('a backup holds money too, and older backups without it still open', async () => {
  await addMoney({ kind: 'in', amount: 50000, category: 'gift', note: '<b>Lola</b>', day: DAY })
  await spend(4550)
  const page = toPage(await makeBackup(null), '')
  expect(page).toContain('₱45.50')
  expect(page).not.toContain('<b>')
  const before = await db.ledger.orderBy('id').toArray()
  await db.ledger.clear()
  const { backup, count, damaged } = readBackup(page)
  expect([count, damaged]).toEqual([2, 0])
  await restoreBackup(backup, null)
  expect(await db.ledger.orderBy('id').toArray()).toEqual(before)
  expect(readBackup(page.replace(/"ledger":\[.*?\](?=[,}])/s, '"x":1')).count).toBe(0)
  expect(readBackup(page.replace('"amount":4550', '"amount":"lots"')).damaged).toBe(1)
})

test('savings come off what\'s left without counting as spending, and buying it changes nothing twice', async () => {
  await start(100000)
  const id = (await addSavings({ title: 'Shoes', target: 30000, finishBy: null }))!
  await moveSavings(id, 'put', 35000, DAY)
  await moveSavings(id, 'take', 5000, DAY)
  expect(await moneyNow(DAY)).toEqual({ left: 70000, spentToday: 0, saved: 30000 })
  const month = await moneyBetween('2026-12-01', '2026-12-31')
  expect([month.in, month.out, month.saved]).toEqual([100000, 0, 30000])
  const undo = await buyWithSavings((await savingsGoals())[0], DAY)
  expect(await moneyNow(DAY)).toEqual({ left: 70000, spentToday: 30000, saved: 0 })
  expect((await savingsGoals())[0].doneOn).toBe(DAY)
  await undo()
  expect(await moneyNow(DAY)).toEqual({ left: 70000, spentToday: 0, saved: 30000 })
  const back = await deleteSavings((await savingsGoals())[0])
  expect([await left(), (await savingsGoals()).length]).toEqual([100000, 0])
  await back()
  expect([await left(), (await savingsGoals())[0].saved]).toEqual([70000, 30000])
})

test('a limit counts one month and one category, and can be changed or taken away', async () => {
  await setLimits({ food: 10000, fun: 5000 })
  await spend(9000)
  await spend(9000, 'food', '2026-11-30')
  expect(await overLimit('food', DAY)).toBe(0)
  await spend(3000)
  expect([await overLimit('food', DAY), await overLimit('transport', DAY)]).toEqual([2000, 0])
  await setLimits({ food: 12000, fun: null })
  expect(await limitsNow()).toEqual({ food: 12000 })
  expect(await overLimit('food', DAY)).toBe(0)
  // Two devices each added one without internet.
  await db.limits.add({ ...(await db.limits.toArray())[0], id: 'second', category: 'food', amount: 500, deletedAt: null, updatedAt: '2099-01-01T00:00:00.000Z' })
  expect(await limitsNow()).toEqual({ food: 500 })
  await setLimits({ food: null })
  expect(await limitsNow()).toEqual({})
})

test('paying a bill comes off once, and taking it back restores everything', async () => {
  await start(100000)
  const id = (await addBill({ title: 'Phone plan', amount: 29900, day: '2026-10-31', repeat: { every: 'month', monthDay: 31, until: null } }))!
  await payBill((await db.bills.get(id))!, 'me', DAY)
  expect(await moneyNow(DAY)).toEqual({ left: 70100, spentToday: 29900, saved: 0 })
  // October was late, but November still has to be paid too.
  expect((await myBills(DAY)).map((b) => [b.day, b.doneOn])).toEqual([['2026-11-30', null], ['2026-10-31', DAY]])
  await payBill((await myBills(DAY))[0], 'me', DAY)
  expect((await myBills(DAY))[0].day).toBe('2026-12-31')
  expect(await left()).toBe(40200)
  const november = (await myBills(DAY)).find((b) => b.day === '2026-11-30')!
  await payBill(november, 'me', null)
  expect([await left(), (await myBills(DAY)).map((b) => b.day)]).toEqual([70100, ['2026-11-30', '2026-10-31']])
  await payBill((await db.bills.get(november.id))!, 'me', DAY)
  expect(await left()).toBe(40200)
})

test('correcting a paid bill corrects the payment, and deleting it keeps what was paid', async () => {
  await start(100000)
  const id = (await addBill({ title: 'Water', amount: 20000, day: DAY, repeat: null }))!
  const bill = async () => (await db.bills.get(id))!
  await changeBill(await bill(), 'me', { amount: 25000 })
  expect(await left()).toBe(100000)
  await payBill(await bill(), 'me', DAY)
  await changeBill(await bill(), 'me', { amount: 22050, title: 'Water, December' })
  expect(await left()).toBe(77950)
  expect((await db.ledger.get(id))?.note).toBe('Water, December')
  await markBillDeleted(await bill(), 'me', true)
  expect([await left(), (await myBills(DAY)).length, (await db.ledger.get(id))?.forId]).toEqual([77950, 0, null])
  await markBillDeleted(await bill(), 'me', false)
  expect((await db.ledger.get(id))?.forId).toBe(id)
})

test('Today shows bills that are late, near, or paid today', async () => {
  for (const day of ['2026-12-20', '2026-12-25', '2026-12-26']) await addBill({ title: day, amount: 100, day, repeat: null })
  expect((await billsForToday(DAY)).map((b) => b.title)).toEqual(['2026-12-20', '2026-12-25'])
  await payBill((await billsForToday(DAY))[0], 'me', '2026-12-22')
  expect((await billsForToday(DAY)).map((b) => b.title)).toEqual(['2026-12-25'])
})

test('a backup brings bills, savings and limits back, still connected in another account', async () => {
  await start(100000)
  const id = (await addSavings({ title: 'Shoes', target: 30000, finishBy: DAY }))!
  await moveSavings(id, 'put', 5000, DAY)
  await setLimits({ food: 10000 })
  await addBill({ title: '<i>Net</i>', amount: 150000, day: DAY, repeat: { every: 'month', monthDay: 23, until: null } })
  await payBill((await myBills(DAY))[0], 'me', DAY)
  const [gab, mom] = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222']
  const page = toPage(await makeBackup(gab), '')
  expect(page).not.toContain('<i>')
  const before = await left()
  const { backup, damaged } = readBackup(page)
  expect(damaged).toBe(0)
  await Promise.all([db.ledger, db.bills, db.savings, db.limits].map((table) => table.clear()))
  await restoreBackup(backup, mom)
  expect(await left()).toBe(before)
  expect((await savingsGoals())[0].saved).toBe(5000)
  expect(await limitsNow()).toEqual({ food: 10000 })
  const paid = (await myBills(DAY)).find((b) => b.doneOn)!
  await payBill(paid, 'me', null)
  expect(await left()).toBe(before! + 150000)
  expect(await restoreBackup(backup, mom)).toBeGreaterThanOrEqual(0)
})
