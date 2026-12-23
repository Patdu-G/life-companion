import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useToast } from '../components/Toast'
import { Button, ButtonLink, ErrorText, Field, PageHeader, Segmented } from '../components/ui'
import { backTo } from '../lib/back'
import { dayOf, useNow } from '../lib/dates'
import { db, type Money } from '../lib/db'
import { addMoney, amountError, billOf, categoriesOf, categoryName, changeMoney, formatAmount, isSavings, overLimit, readAmount, savingsGoals, typedAmount, type Kind } from '../lib/money'

const KINDS: { id: Kind; name: string }[] = [
  { id: 'out', name: 'Spent' },
  { id: 'in', name: 'Money in' },
]

export function MoneyForm() {
  const { id } = useParams()
  const found = useLiveQuery(async () => {
    const entry = (id && (await db.ledger.get(id))) || null
    return { entry, bill: entry && (await billOf(entry)) }
  }, [id])
  const from: string = useLocation().state?.from ?? '/money'
  if (id && found?.entry === null) return <Navigate to="/money" replace />
  // A payment is changed on its bill, so the two always agree.
  if (found?.bill) return <Navigate to={found.bill} replace state={{ from }} />
  return (
    <>
      <PageHeader title={id ? 'Change this' : 'Add to Money'} back={backTo(from)} />
      {found && <Form key={id} entry={found.entry ?? undefined} from={from} />}
    </>
  )
}

function Form({ entry, from }: { entry?: Money; from: string }) {
  const today = dayOf(useNow())
  const navigate = useNavigate()
  const toast = useToast()
  const [asked] = useSearchParams()
  const forSavings = !!entry && isSavings(entry)
  const [kind, setKind] = useState<Kind>(entry?.kind ?? (asked.get('kind') === 'in' ? 'in' : 'out'))
  const [category, setCategory] = useState(entry?.category ?? asked.get('category') ?? '')
  const [amount, setAmount] = useState(entry ? typedAmount(entry.amount) : '')
  const [note, setNote] = useState(entry?.note ?? '')
  const [day, setDay] = useState(entry?.day ?? today)
  const [errors, setErrors] = useState<{ amount?: string; day?: string; save?: string }>({})

  /** A savings goal can't hold less than nothing. */
  const goalProblem = async (next: number) => {
    if (!entry || !forSavings) return undefined
    const goal = (await savingsGoals()).find((g) => g.id === entry.forId)
    const change = (next - entry.amount) * (entry.kind === 'out' ? 1 : -1)
    return goal && change < 0 && goal.saved + change < 0 ? `${goal.title} only has ${formatAmount(goal.saved)} in it now. Change what you took out first.` : undefined
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const read = readAmount(amount)
    const found = {
      amount: amountError(amount) ?? (await goalProblem(read!)),
      day: day && (day <= today || day === entry?.day) ? undefined : 'Pick today or an earlier day.',
    }
    setErrors(found)
    if (!read || found.amount || found.day) {
      document.getElementById(found.amount ? 'amount' : 'day')?.focus()
      return
    }
    const parts = { kind, amount: read, category: category || 'other', note: note.trim(), day }
    try {
      if (entry) await changeMoney(entry.id, parts)
      else await addMoney(parts)
    } catch {
      setErrors({ save: "That didn't save. Please try again." })
      return
    }
    const over = kind === 'out' && !forSavings && day.slice(0, 7) === today.slice(0, 7) ? await overLimit(parts.category, day) : 0
    if (over) toast({ text: `Saved. ${categoryName('out', parts.category)} is ${formatAmount(over)} over its limit this month.` })
    navigate(from, { replace: true })
  }

  const remove = async () => {
    if (!entry) return
    const problem = await goalProblem(0)
    if (problem) {
      setErrors({ save: problem })
      return
    }
    await changeMoney(entry.id, { deletedAt: new Date().toISOString() })
    toast({ text: 'Deleted', undo: () => changeMoney(entry.id, { deletedAt: null }) })
    navigate(from, { replace: true })
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      {forSavings
        ? <p className="text-muted">{kind === 'out' ? 'Money you put into savings.' : 'Money you took out of savings.'}</p>
        : <Segmented name="kind" legend={<legend className="mb-1.5 text-caption font-semibold">What is it?</legend>} options={KINDS} value={kind} onChange={(next) => { setKind(next); setCategory('') }} />}
      <Field id="amount" label="How much, in pesos" value={amount} onChange={(e) => setAmount(e.target.value)} error={errors.amount} maxLength={20} inputMode="decimal" autoComplete="off" autoFocus={!entry} enterKeyHint="done" />
      {!forSavings && (
        <>
          <Segmented name="category" legend={<legend className="mb-1.5 text-caption font-semibold">{kind === 'out' ? 'What was it for? (optional)' : 'Where is it from? (optional)'}</legend>} options={categoriesOf(kind)} value={category} onChange={setCategory} />
          <Field id="note" label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} autoComplete="off" enterKeyHint="done" />
        </>
      )}
      <Field id="day" type="date" label="Day" max={today} value={day} onChange={(e) => setDay(e.target.value)} error={errors.day} />
      {errors.save && <ErrorText>{errors.save}</ErrorText>}
      <div className="mt-2 grid gap-2">
        <Button type="submit">{entry ? 'Save changes' : 'Save'}</Button>
        {entry ? <Button look="secondary" onClick={remove}>Delete</Button> : <ButtonLink look="quiet" to={from} replace>Cancel</ButtonLink>}
      </div>
    </form>
  )
}
