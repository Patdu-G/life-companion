import { useLiveQuery } from 'dexie-react-hooks'
import { dayOf, formatShortDay, timeLeft, useNow } from '../lib/dates'
import type { Bill, HouseBill } from '../lib/db'
import { nameOf, useMe } from '../lib/family'
import { formatAmount, houseBills, myBills, payBill } from '../lib/money'
import { repeatText } from '../lib/repeats'
import type { Family } from '../lib/sync'
import { CheckRow } from './CheckRow'
import { useToast } from './Toast'
import { ButtonLink, Card } from './ui'

/** A person's own bills, or the household ones when there's a family. */
export function Bills({ family }: { family?: Family }) {
  const today = dayOf(useNow())
  const bills = useLiveQuery((): Promise<(Bill | HouseBill)[]> => (family ? houseBills(today) : myBills(today)), [today, !family])
  if (!bills) return null
  // The next one of a paid monthly bill is listed too, but it isn't due yet.
  const toPay = bills.filter((bill) => !bill.doneOn && bill.day.slice(0, 7) <= today.slice(0, 7)).reduce((sum, bill) => sum + bill.amount, 0)
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 className="text-heading">{family ? 'Household bills' : 'Bills'}</h2>
        {bills.length > 0 && <p className="text-right text-caption text-muted">{toPay ? `${formatAmount(toPay)} to pay this month` : 'All paid this month'}</p>}
      </div>
      {bills.length > 0
        ? <ul className="mt-1">{bills.map((bill) => <BillRow key={bill.id} bill={bill} family={family} today={today} from={family ? '/home' : '/money'} />)}</ul>
        : <p className="mt-1 text-muted">{family ? 'Add the bills your family pays, like water and electricity. Everyone sees who paid.' : 'Add what you pay for yourself, like your phone plan. Only you can see these.'}</p>}
      <ButtonLink to={family ? '/home/bills/new' : '/money/bills/new'} look="secondary" icon="plus" className="mt-3">Add a bill</ButtonLink>
    </Card>
  )
}

export function BillRow({ bill, family, today, from }: { bill: Bill | HouseBill; family?: Family; today: string; from: string }) {
  const me = useMe()
  const toast = useToast()
  const { day, doneOn } = bill
  const paidBy = family && 'doneBy' in bill ? ` by ${nameOf(family, bill.doneBy, me)}` : ''
  const when = doneOn ? `Paid${paidBy} on ${formatShortDay(doneOn)}` : day <= today ? timeLeft(day, today) : `Due ${formatShortDay(day)}`

  const toggle = async () => {
    const off = await payBill(bill, me, doneOn ? null : today)
    if (doneOn) return
    toast({ text: off ? `Paid. ${formatAmount(bill.amount)} came off your What's left.` : 'Marked as paid by you.', undo: () => payBill(bill, me, null) })
  }
  return (
    <CheckRow
      title={bill.title}
      area={family ? 'home' : 'money'}
      note={[when, bill.repeat && repeatText(bill.repeat)].filter(Boolean).join('. ')}
      aside={formatAmount(bill.amount)}
      done={!!doneOn}
      onToggle={toggle}
      to={`${family ? '/home' : '/money'}/bills/${bill.id}`}
      from={from}
    />
  )
}
