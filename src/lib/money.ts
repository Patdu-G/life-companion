import { change, db, fresh, mixIds, tickSeries, type Bill, type HouseBill, type Money, type Savings } from './db'
import { addDays, monthOf } from './dates'
import type { IconName } from '../components/Icon'

// Money is private to each person, except household bills. Amounts are whole centavos, so adding many never drifts by a cent.

export type Kind = Money['kind']
const CATEGORIES = {
  out: [
    { id: 'food', name: 'Food' },
    { id: 'transport', name: 'Transport' },
    { id: 'school', name: 'School' },
    { id: 'load', name: 'Load and internet' },
    { id: 'shopping', name: 'Shopping' },
    { id: 'bills', name: 'Bills' },
    { id: 'health', name: 'Health' },
    { id: 'fun', name: 'Fun' },
    { id: 'other', name: 'Other' },
  ],
  in: [
    { id: 'allowance', name: 'Allowance' },
    { id: 'pay', name: 'Pay' },
    { id: 'gift', name: 'Gift' },
    { id: 'start', name: 'What I had already' },
    { id: 'other', name: 'Other' },
  ],
} satisfies Record<Kind, { id: string; name: string }[]>

/**
 * Marks money moved into a savings goal (out) or back from it (in). forId says which goal.
 * It changes what's left, but it isn't spending or income.
 */
const SAVINGS = 'savings'
export const isSavings = (row: Pick<Money, 'category'>) => row.category === SAVINGS

export const categoriesOf = (kind: Kind): { id: string; name: string }[] => CATEGORIES[kind]
const categoryOf = (kind: Kind, id: string) => categoriesOf(kind).find((c) => c.id === id) ?? { id: 'other', name: 'Other' }
export const categoryName = (kind: Kind, id: string) => (id === SAVINGS ? 'Savings' : categoryOf(kind, id).name)

const ICONS: Record<string, IconName> = {
  food: 'food', transport: 'bus', school: 'school', load: 'phone', shopping: 'cart', bills: 'bill', health: 'heart', fun: 'star',
  allowance: 'money', pay: 'money', gift: 'gift', start: 'money', [SAVINGS]: 'flag',
}
export const categoryIcon = (id: string): IconName => ICONS[id] ?? 'more'

const MOST = 999_999_999_99

/** Centavos from what someone typed, such as 1,500 or 45.50. Null when it isn't an amount above zero. */
export function readAmount(text: string) {
  const typed = text.replace(/[₱\s]/g, '')
  if (!/^(\d+|\d{1,3}(,\d{3})+)?(\.\d{0,2})?$/.test(typed)) return null
  const amount = Math.round(Number(typed.replaceAll(',', '')) * 100)
  return amount > 0 && amount <= MOST ? amount : null
}
export const amountError = (text: string) =>
  readAmount(text) ? undefined : text.trim() ? 'Type an amount like 150 or 45.50.' : 'Type how much first.'

export const formatAmount = (amount: number) =>
  `${amount < 0 ? '−' : ''}₱${(Math.abs(amount) / 100).toLocaleString('en-US', { minimumFractionDigits: amount % 100 ? 2 : 0, maximumFractionDigits: 2 })}`

/** The amount the way a form shows it for editing. */
export const typedAmount = (amount: number) => (amount / 100).toFixed(amount % 100 ? 2 : 0)

const now = () => new Date().toISOString()
const sumOf = (rows: Money[], kind: Kind) => rows.reduce((sum, row) => (row.kind === kind ? sum + row.amount : sum), 0)
const savedIn = (rows: Money[]) => sumOf(rows, 'out') - sumOf(rows, 'in')
const notSavings = (rows: Money[]) => rows.filter((row) => !isSavings(row))

/** What's left is everything that came in minus everything spent or set aside. Null before the first entry. */
export async function moneyNow(today: string) {
  const rows = await db.ledger.filter((row) => !row.deletedAt).toArray()
  if (!rows.length) return null
  return {
    left: sumOf(rows, 'in') - sumOf(rows, 'out'),
    spentToday: sumOf(notSavings(rows).filter((row) => row.day === today), 'out'),
    saved: savedIn(rows.filter(isSavings)),
  }
}

/** Everything between two days, newest first, with totals and where the money went. */
export async function moneyBetween(first: string, last: string) {
  const rows = (await db.ledger.where('day').between(first, last, true, true).toArray())
    .filter((row) => !row.deletedAt)
    .sort((a, b) => b.day.localeCompare(a.day) || b.createdAt.localeCompare(a.createdAt))
  const real = notSavings(rows)
  const spent: Record<string, number> = {}
  for (const row of real) {
    const { id } = categoryOf('out', row.category)
    if (row.kind === 'out') spent[id] = (spent[id] ?? 0) + row.amount
  }
  const days: { day: string; rows: Money[] }[] = []
  for (const row of rows) {
    if (days.at(-1)?.day !== row.day) days.push({ day: row.day, rows: [] })
    days.at(-1)!.rows.push(row)
  }
  return { in: sumOf(real, 'in'), out: sumOf(real, 'out'), saved: savedIn(rows.filter(isSavings)), days, spent }
}

type Parts = Pick<Money, 'kind' | 'amount' | 'category' | 'note' | 'day'>
export const addMoney = (parts: Parts & { forId?: string }) => db.ledger.add({ ...fresh(), forId: null, ...parts })
export const changeMoney = (id: string, parts: Partial<Parts & Pick<Money, 'deletedAt'>>) => change(db.ledger, id, parts)

// Monthly limits. Each category has one at most.

/** The limit of each category that has one. If two devices each added one, the newest counts. */
export async function limitsNow() {
  const rows = await db.limits.filter((row) => !row.deletedAt).toArray()
  return Object.fromEntries(rows.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt)).map((row) => [row.category, row.amount])) as Record<string, number>
}

/** Sets a limit for each category given, or takes it away when it's null. */
export const setLimits = (limits: Record<string, number | null>) =>
  db.transaction('rw', db.limits, async () => {
    const before = await limitsNow()
    for (const [category, amount] of Object.entries(limits)) {
      if ((before[category] ?? null) === amount) continue
      const [keep, ...rest] = await db.limits.filter((row) => row.category === category && !row.deletedAt).toArray()
      for (const row of rest) await change(db.limits, row.id, { deletedAt: now() })
      if (keep) await change(db.limits, keep.id, amount ? { amount } : { deletedAt: now() })
      else if (amount) await db.limits.add({ ...fresh(), category, amount })
    }
  })

/** How far a category is over its limit in the month of a day. Zero when it isn't, or has no limit. */
export async function overLimit(category: string, day: string) {
  const limit = (await limitsNow())[category]
  if (!limit) return 0
  const month = monthOf(day)
  return Math.max(0, ((await moneyBetween(month[0], month[month.length - 1])).spent[category] ?? 0) - limit)
}

// Savings goals. The money moved in and out is in the ledger, so what's left always adds up.

export type SavingsWithMoney = Savings & { saved: number; moves: Money[] }
export async function savingsGoals(): Promise<SavingsWithMoney[]> {
  const [goals, moves] = await Promise.all([db.savings.toArray(), db.ledger.filter((row) => isSavings(row) && !row.deletedAt).toArray()])
  return goals
    .filter((goal) => !goal.deletedAt)
    .sort((a, b) => Number(!!a.doneOn) - Number(!!b.doneOn) || a.createdAt.localeCompare(b.createdAt))
    .map((goal) => {
      const mine = moves.filter((row) => row.forId === goal.id).sort((a, b) => b.day.localeCompare(a.day) || b.createdAt.localeCompare(a.createdAt))
      return { ...goal, moves: mine, saved: savedIn(mine) }
    })
}
export const addSavings = (goal: Pick<Savings, 'title' | 'target' | 'finishBy'>) => db.savings.add({ ...fresh(), doneOn: null, ...goal })
export const changeSavings = (id: string, part: Partial<Pick<Savings, 'title' | 'target' | 'finishBy'>>) => change(db.savings, id, part)

export const moveSavings = (goalId: string, way: 'put' | 'take', amount: number, day: string) =>
  addMoney({ kind: way === 'put' ? 'out' : 'in', amount, category: SAVINGS, note: '', day, forId: goalId })

/** The saved money becomes ordinary spending, so what's left stays the same. Returns a way to undo it. */
export const buyWithSavings = (goal: SavingsWithMoney, day: string) =>
  db.transaction('rw', db.savings, db.ledger, async () => {
    const ids = [
      await moveSavings(goal.id, 'take', goal.saved, day),
      await addMoney({ kind: 'out', amount: goal.saved, category: 'shopping', note: goal.title, day }),
    ]
    await change(db.savings, goal.id, { doneOn: day })
    return () => db.transaction('rw', db.savings, db.ledger, async () => {
      for (const id of ids) await changeMoney(id, { deletedAt: now() })
      await change(db.savings, goal.id, { doneOn: null })
    })
  })

/** Deletes a goal and its moves, which puts the money back in what's left. Returns a way to undo it. */
export const deleteSavings = (goal: SavingsWithMoney) =>
  db.transaction('rw', db.savings, db.ledger, async () => {
    const mark = async (deletedAt: string | null) => {
      await change(db.savings, goal.id, { deletedAt })
      for (const row of goal.moves) await changeMoney(row.id, { deletedAt })
    }
    await mark(now())
    return () => db.transaction('rw', db.savings, db.ledger, () => mark(null))
  })

// Bills. Paying one adds it to the ledger. Household bills are shared through Home, and only the
// person who paid has it in their own money.

const isShown = (bill: Bill, today: string) => !bill.deletedAt && (!bill.doneOn || bill.doneOn.slice(0, 7) === today.slice(0, 7))
/** Unpaid bills with the soonest first, then the ones paid this month. */
const inOrder = <T extends Bill>(bills: T[]) =>
  bills.sort((a, b) => Number(!!a.doneOn) - Number(!!b.doneOn) || (a.doneOn ? b.doneOn!.localeCompare(a.doneOn) : a.day.localeCompare(b.day)) || a.createdAt.localeCompare(b.createdAt))
export const myBills = async (today: string) => inOrder(await db.bills.filter((bill) => isShown(bill, today)).toArray())
export const houseBills = async (today: string) => inOrder(await db.housebills.filter((bill) => isShown(bill, today)).toArray())
/** For Today: late, due within two days, or paid today. */
export const billsForToday = async (today: string) =>
  (await myBills(today)).filter((bill) => (bill.doneOn ? bill.doneOn === today : bill.day <= addDays(today, 2)))

type BillParts = Pick<Bill, 'title' | 'amount' | 'day' | 'repeat'>
export const addBill = (bill: BillParts) => db.bills.add({ ...fresh(), doneOn: null, ...bill })
export const addHouseBill = (bill: BillParts, me: string) => db.housebills.add({ ...fresh(), doneOn: null, doneBy: null, addedBy: me, ...bill })

/** The same bill always gives the same payment, so paying it on two devices offline counts once. */
const paymentId = (bill: Bill | HouseBill, me: string) => ('doneBy' in bill ? mixIds(bill.id, me) : bill.id)
const paymentOf = async (bill: Bill | HouseBill, me: string) => {
  const row = await db.ledger.get(paymentId(bill, me))
  return row && !row.deletedAt ? row : undefined
}

/** Puts a payment in this person's money, or takes it out when day is null. Says whether it's there now. */
async function setPayment(bill: Bill | HouseBill, me: string, day: string | null) {
  const id = paymentId(bill, me)
  if (!day) {
    if (await paymentOf(bill, me)) await changeMoney(id, { deletedAt: now() })
    return false
  }
  // Someone who doesn't use Money shouldn't start with a minus because they ticked a household bill.
  if ('doneBy' in bill && !(await db.ledger.filter((row) => !row.deletedAt).first())) return false
  const parts = { kind: 'out' as const, amount: bill.amount, category: 'bills', note: bill.title, day, forId: bill.id }
  if (await db.ledger.get(id)) await change(db.ledger, id, { ...parts, deletedAt: null })
  else await db.ledger.add({ ...fresh(), ...parts, id })
  return true
}

/** Where the bill of a payment is, if it's still there. */
export async function billOf({ forId }: Money) {
  if (!forId) return null
  const [mine, house] = await Promise.all([db.bills.get(forId), db.housebills.get(forId)])
  return mine && !mine.deletedAt ? `/money/bills/${forId}` : house && !house.deletedAt ? `/home/bills/${forId}` : null
}

/**
 * Someone else can correct who paid a household bill, or tick it offline too. Then it's no longer this
 * person's payment. One made after the bill last changed stays, because the bill may still be on its way here.
 */
export const dropOldPayments = (me: string) =>
  db.transaction('rw', db.housebills, db.ledger, async () => {
    for (const bill of await db.housebills.filter((b) => !b.deletedAt && b.doneBy !== me).toArray()) {
      const row = await paymentOf(bill, me)
      if (row?.forId === bill.id && bill.updatedAt > row.updatedAt) await changeMoney(row.id, { deletedAt: now() })
    }
  })

const tables = () => [db.bills, db.housebills, db.ledger]

/** Marks a bill as paid by this person, or as not paid when day is null. Says whether it came off their money. */
export const payBill = (bill: Bill | HouseBill, me: string, day: string | null) =>
  db.transaction('rw', tables(), async () => {
    if ('doneBy' in bill) await tickSeries(db.housebills, bill.id, day, { doneBy: day && me }, true)
    else await tickSeries(db.bills, bill.id, day, {}, true)
    return setPayment(bill, me, day)
  })

/** Saves changes to a bill. A paid one also changes the payment, and household ones can be paid by someone else. */
export const changeBill = (bill: Bill | HouseBill, me: string, part: Partial<BillParts & Pick<HouseBill, 'doneBy'>>) =>
  db.transaction('rw', tables(), async () => {
    const { doneBy, ...rest } = part
    if ('doneBy' in bill) await change(db.housebills, bill.id, part)
    else await change(db.bills, bill.id, rest)
    if (!bill.doneOn) return
    const changed = { ...bill, ...part }
    const minePaid = !('doneBy' in bill) || (doneBy === undefined ? bill.doneBy : doneBy) === me
    const newlyMine = 'doneBy' in bill && minePaid && bill.doneBy !== me
    if (!minePaid) await setPayment(changed, me, null)
    else if (newlyMine || (await paymentOf(bill, me))) await setPayment(changed, me, bill.doneOn)
  })

/** Deletes a bill or brings it back. Money already paid stays spent, as an ordinary entry. */
export const markBillDeleted = (bill: Bill | HouseBill, me: string, gone: boolean) =>
  db.transaction('rw', tables(), async () => {
    const deletedAt = gone ? now() : null
    if ('doneBy' in bill) await change(db.housebills, bill.id, { deletedAt })
    else await change(db.bills, bill.id, { deletedAt })
    if (await paymentOf(bill, me)) await change(db.ledger, paymentId(bill, me), { forId: gone ? null : bill.id })
  })
