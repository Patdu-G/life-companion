import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { RepeatField, useRepeat, type RepeatErrors } from '../components/RepeatField'
import { useToast } from '../components/Toast'
import { Button, ButtonLink, ErrorText, Field, PageHeader, Select } from '../components/ui'
import { backTo } from '../lib/back'
import { dayOf, formatDay, readDay, useNow } from '../lib/dates'
import { db, type Bill, type HouseBill } from '../lib/db'
import { nameOf, useFamily, useMe } from '../lib/family'
import { addBill, addHouseBill, amountError, changeBill, markBillDeleted, readAmount, typedAmount } from '../lib/money'
import { firstOn } from '../lib/repeats'
import type { Family } from '../lib/sync'

/** One of your own bills, or a household one that the family shares. */
export function BillForm({ home = false }: { home?: boolean }) {
  const { id } = useParams()
  const family = useFamily()
  const place = home ? '/home' : '/money'
  const bill = useLiveQuery(async (): Promise<Bill | HouseBill | null> => (id ? (await (home ? db.housebills : db.bills).get(id)) ?? null : null), [id, home])
  const from: string = useLocation().state?.from ?? place
  if ((home && family === null) || (id && bill === null)) return <Navigate to={place} replace />
  return (
    <>
      <PageHeader title={id ? 'Bill details' : home ? 'Add a household bill' : 'Add a bill'} back={backTo(from)} />
      {bill !== undefined && (!home || family) && <Form key={id} bill={bill ?? undefined} family={home ? family! : undefined} from={from} />}
    </>
  )
}

function Form({ bill, family, from }: { bill?: Bill | HouseBill; family?: Family; from: string }) {
  const today = dayOf(useNow())
  const navigate = useNavigate()
  const toast = useToast()
  const me = useMe()
  const paid = !!bill?.doneOn
  const shared = bill && 'doneBy' in bill ? bill : undefined
  const [title, setTitle] = useState(bill?.title ?? '')
  const [amount, setAmount] = useState(bill ? typedAmount(bill.amount) : '')
  const [due, setDue] = useState(bill?.day ?? today)
  const [paidBy, setPaidBy] = useState(shared?.doneBy ?? '')
  const [errors, setErrors] = useState<{ title?: string; amount?: string; day?: string; save?: string } & RepeatErrors>({})
  const repeats = useRepeat(bill?.repeat, bill?.day, due)

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const found = {
      title: title.trim() ? undefined : 'Write what the bill is for first.',
      amount: amountError(amount),
      day: readDay(due) ? undefined : 'Pick the day it has to be paid.',
      ...(!paid && due && repeats.check()),
    }
    setErrors(found)
    const firstError = (['title', 'amount', 'day', 'weekdays', 'until'] as const).find((key) => found[key])
    if (firstError) {
      document.getElementById(firstError)?.focus()
      return
    }
    const { repeat } = repeats
    // It starts on the first day that fits, like any other repeat.
    const day = (repeat && (!bill || due !== bill.day || repeats.changed) && firstOn(repeat, due)) || due
    const what = { title: title.trim(), amount: readAmount(amount)! }
    try {
      if (bill) await changeBill(bill, me, { ...what, ...(!paid && { day, ...(repeats.changed && { repeat }) }), ...(paid && shared && paidBy !== shared.doneBy && { doneBy: paidBy }) })
      else if (family) await addHouseBill({ ...what, day, repeat }, me)
      else await addBill({ ...what, day, repeat })
    } catch {
      setErrors({ save: "That didn't save. Please try again." })
      return
    }
    navigate(from, { replace: true })
  }

  const remove = async () => {
    if (!bill) return
    await markBillDeleted(bill, me, true)
    toast({ text: 'Bill deleted', undo: () => markBillDeleted(bill, me, false) })
    navigate(from, { replace: true })
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <Field id="title" label="What is the bill for?" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} maxLength={200} autoComplete="off" autoFocus={!bill} enterKeyHint="done" />
      <div>
        <Field id="amount" label="How much, in pesos" value={amount} onChange={(e) => setAmount(e.target.value)} error={errors.amount} maxLength={20} inputMode="decimal" autoComplete="off" enterKeyHint="done" />
        {!paid && <p className="mt-1.5 text-caption text-muted">If it changes every month, type about how much. You can correct it before or after paying.</p>}
      </div>
      {!paid ? (
        <>
          <Field id="day" type="date" label="Pay by" value={due} onChange={(e) => setDue(e.target.value)} error={errors.day} />
          <RepeatField form={repeats} errors={errors} min={due || today} shared={!!family} />
          {repeats.repeat && <p className="text-caption text-muted">The next one comes after you mark this one as paid.</p>}
        </>
      ) : (
        <>
          {family && shared && (
            <Select id="paidBy" label="Who paid?" value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
              {!family.members.some((m) => m.id === shared.doneBy) && <option value={shared.doneBy ?? ''}>Someone who left</option>}
              {family.members.map((m) => <option key={m.id} value={m.id}>{m.name}{m.id === me && ' (you)'}</option>)}
            </Select>
          )}
          {paidBy !== (shared?.doneBy ?? '') && paidBy !== me && <p className="text-caption text-muted">This doesn't add it to their Money. They can add it there themselves.</p>}
          <p className="text-caption text-muted">Paid on {formatDay(bill!.doneOn!)}. It was due on {formatDay(bill!.day)}.</p>
        </>
      )}
      {family && (
        <p className="text-caption text-muted">
          {shared ? `Added by ${nameOf(family, shared.addedBy, me)}. ` : ''}Your family sees this bill and who paid it. They never see the rest of your money.
        </p>
      )}
      {errors.save && <ErrorText>{errors.save}</ErrorText>}
      <div className="mt-2 grid gap-2">
        <Button type="submit">{bill ? 'Save changes' : 'Save bill'}</Button>
        {bill ? <Button look="secondary" onClick={remove}>{family ? 'Delete for everyone' : 'Delete bill'}</Button> : <ButtonLink look="quiet" to={from} replace>Cancel</ButtonLink>}
        {bill?.repeat && <p className="text-center text-caption text-muted">Deleting also stops the repeats. What you already paid stays in Money.</p>}
      </div>
    </form>
  )
}
