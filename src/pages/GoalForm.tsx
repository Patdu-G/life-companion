import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useToast } from '../components/Toast'
import { Button, ButtonLink, ErrorText, Field, PageHeader } from '../components/ui'
import { dayOf } from '../lib/dates'
import { addGoal, changeGoal, db, type Goal } from '../lib/db'

export function GoalForm() {
  const { id } = useParams()
  const from: string = useLocation().state?.from ?? '/goals'
  const goal = useLiveQuery(async () => (id ? ((await db.goals.get(id)) ?? null) : undefined), [id])
  if (id && goal === null) return <Navigate to="/goals" replace />
  return (
    <>
      <PageHeader title={id ? 'Change goal' : 'New goal'} back={id ? { to: `/goals/${id}`, label: 'Goal' } : { to: '/goals', label: 'Goals' }} />
      {(!id || goal) && <Form key={id} goal={goal ?? undefined} from={from} />}
    </>
  )
}

function Form({ goal, from }: { goal?: Goal; from: string }) {
  const navigate = useNavigate()
  const toast = useToast()
  const today = dayOf(new Date())
  const [title, setTitle] = useState(goal?.title ?? '')
  const [finishBy, setFinishBy] = useState(goal?.finishBy ?? '')
  const [steps, setSteps] = useState(['', ''])
  const [added, setAdded] = useState(false)
  const [errors, setErrors] = useState<{ title?: string; day?: string; save?: string }>({})
  const back = goal ? `/goals/${goal.id}` : '/goals'

  const addField = () => {
    setSteps((old) => [...old, ''])
    setAdded(true)
  }
  // Enter goes to the next step instead of saving a half-written goal.
  const nextField = (event: KeyboardEvent, index: number) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    if (index === steps.length - 1) addField()
    else document.getElementById(`step-${index + 1}`)?.focus()
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const found = {
      title: title.trim() ? undefined : 'Write your goal first.',
      day: !finishBy || finishBy >= today || finishBy === goal?.finishBy ? undefined : 'Pick today or a later day.',
    }
    setErrors(found)
    if (found.title || found.day) {
      document.getElementById(found.title ? 'title' : 'day')?.focus()
      return
    }
    const values = { title: title.trim(), finishBy: finishBy || null }
    let id = goal?.id
    try {
      if (goal) await changeGoal(goal.id, values)
      else id = await addGoal(values, steps.map((s) => s.trim()).filter(Boolean))
    } catch {
      setErrors({ save: "That didn't save. Please try again." })
      return
    }
    navigate(`/goals/${id}`, { replace: true, state: { from } })
  }

  const remove = async () => {
    if (!goal) return
    await changeGoal(goal.id, { deletedAt: new Date().toISOString() })
    toast({ text: 'Goal deleted', undo: () => changeGoal(goal.id, { deletedAt: null }) })
    navigate('/goals', { replace: true })
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <Field id="title" label="What do you want to do?" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} maxLength={200} autoComplete="off" autoFocus={!goal} />
      <Field id="day" type="date" label="Finish by (optional)" min={today} value={finishBy} onChange={(e) => setFinishBy(e.target.value)} error={errors.day} />
      {!goal && (
        <fieldset className="flex min-w-0 flex-col gap-3 rounded-card bg-surface p-4">
          <legend className="float-left w-full text-heading">Small steps</legend>
          <p className="text-caption text-muted">Leave them empty if you don't know yet. You can add steps any time.</p>
          {steps.map((step, i) => (
            <Field
              key={i}
              id={`step-${i}`}
              label={`Step ${i + 1}`}
              value={step}
              onChange={(e) => setSteps((old) => old.map((s, n) => (n === i ? e.target.value : s)))}
              onKeyDown={(e) => nextField(e, i)}
              maxLength={200}
              autoComplete="off"
              autoFocus={added && i === steps.length - 1}
              enterKeyHint="next"
            />
          ))}
          <Button look="quiet" onClick={addField}>Add another step</Button>
        </fieldset>
      )}
      {errors.save && <ErrorText>{errors.save}</ErrorText>}
      <div className="mt-2 grid gap-2">
        <Button type="submit">{goal ? 'Save changes' : 'Save goal'}</Button>
        {goal ? (
          <>
            <Button look="secondary" onClick={remove}>Delete goal</Button>
            <p className="text-center text-caption text-muted">This also removes its steps. Ones you already sent to Today stay as tasks.</p>
          </>
        ) : <ButtonLink look="quiet" to={back} replace>Cancel</ButtonLink>}
      </div>
    </form>
  )
}
