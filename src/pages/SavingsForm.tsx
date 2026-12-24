import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useToast } from '../components/Toast'
import { Button, ButtonLink, ErrorText, Field, PageHeader } from '../components/ui'
import { dayOf, readDay, useNow } from '../lib/dates'
import { addSavings, amountError, changeSavings, deleteSavings, formatAmount, readAmount, savingsGoals, typedAmount, type SavingsWithMoney } from '../lib/money'

export function SavingsForm() {
  const { id } = useParams()
  const from: string | undefined = useLocation().state?.from
  const goal = useLiveQuery(async () => (id ? (await savingsGoals()).find((g) => g.id === id) ?? null : null), [id])
  if (id && goal === null) return <Navigate to="/money" replace />
  return (
    <>
      <PageHeader title={id ? 'Change this goal' : 'Add a savings goal'} back={id ? { to: `/money/savings/${id}`, label: 'Savings goal', from } : { to: '/money', label: 'Money' }} />
      {goal !== undefined && <Form key={id} goal={goal ?? undefined} />}
    </>
  )
}

function Form({ goal }: { goal?: SavingsWithMoney }) {
  const today = dayOf(useNow())
  const navigate = useNavigate()
  const from: string = useLocation().state?.from ?? '/money'
  const toast = useToast()
  const [title, setTitle] = useState(goal?.title ?? '')
  const [target, setTarget] = useState(goal ? typedAmount(goal.target) : '')
  const [finishBy, setFinishBy] = useState(goal?.finishBy ?? '')
  const [errors, setErrors] = useState<{ title?: string; target?: string; finishBy?: string; save?: string }>({})
  const back = goal ? `/money/savings/${goal.id}` : '/money'

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const found = {
      title: title.trim() ? undefined : 'Write what you are saving for first.',
      target: amountError(target),
      finishBy: !finishBy || finishBy === goal?.finishBy || (readDay(finishBy) && finishBy >= today) ? undefined : 'Pick today or a later day.',
    }
    setErrors(found)
    const firstError = (['title', 'target', 'finishBy'] as const).find((key) => found[key])
    if (firstError) {
      document.getElementById(firstError)?.focus()
      return
    }
    const parts = { title: title.trim(), target: readAmount(target)!, finishBy: finishBy || null }
    try {
      if (goal) await changeSavings(goal.id, parts)
      navigate(goal ? back : `/money/savings/${await addSavings(parts)}`, { replace: true, state: { from } })
    } catch {
      setErrors({ save: "That didn't save. Please try again." })
    }
  }
  const remove = async () => {
    if (!goal) return
    const undo = await deleteSavings(goal)
    toast({ text: goal.saved > 0 ? `Deleted. ${formatAmount(goal.saved)} is back in What's left.` : 'Goal deleted', undo })
    navigate('/money', { replace: true })
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <Field id="title" label="What are you saving for?" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} maxLength={200} autoComplete="off" autoFocus={!goal} enterKeyHint="done" />
      <Field id="target" label="How much you need, in pesos" value={target} onChange={(e) => setTarget(e.target.value)} error={errors.target} maxLength={20} inputMode="decimal" autoComplete="off" enterKeyHint="done" />
      <Field id="finishBy" type="date" label="By when (optional)" min={today} value={finishBy} onChange={(e) => setFinishBy(e.target.value)} error={errors.finishBy} />
      {errors.save && <ErrorText>{errors.save}</ErrorText>}
      <div className="mt-2 grid gap-2">
        <Button type="submit">{goal ? 'Save changes' : 'Save goal'}</Button>
        {goal ? <Button look="secondary" onClick={remove}>Delete goal</Button> : <ButtonLink look="quiet" to="/money" replace>Cancel</ButtonLink>}
        {goal && goal.saved > 0 && <p className="text-center text-caption text-muted">If you delete it, the {formatAmount(goal.saved)} you saved goes back to What's left.</p>}
      </div>
    </form>
  )
}
