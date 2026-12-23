import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import { CheckRow } from '../components/CheckRow'
import { GoalProgress } from '../components/GoalProgress'
import { useToast } from '../components/Toast'
import { Button, ButtonLink, Card, Field, PageHeader } from '../components/ui'
import { backTo } from '../lib/back'
import { dayOf, finishText, formatFullDay, formatShortDay, useNow } from '../lib/dates'
import { addStep, allGoals, changeGoal, changeTask, type Task } from '../lib/db'

export function GoalPage() {
  const { id = '' } = useParams()
  const today = dayOf(useNow())
  const from: string = useLocation().state?.from ?? '/goals'
  const toast = useToast()
  const goal = useLiveQuery(async () => (await allGoals()).find((g) => g.id === id) ?? null, [id])
  if (goal === null) return <Navigate to="/goals" replace />
  if (!goal) return <PageHeader title="Goal" back={backTo(from)} />

  const here = `/goals/${id}`
  const left = goal.steps.filter((s) => !s.doneOn)
  const onToday = left.some((s) => s.day && s.day <= today)
  const next = left.find((s) => !s.day)

  const send = async (step: Task) => {
    await changeTask(step.id, { day: today })
    toast({ text: `"${step.title}" is on Today`, undo: () => changeTask(step.id, { day: null }) })
  }
  const finish = async () => {
    await changeGoal(id, { doneOn: today })
    toast({ text: 'Goal finished. Well done!', undo: () => changeGoal(id, { doneOn: null }) })
  }
  const whereIs = (step: Task) => {
    if (step.doneOn || !step.day) return undefined
    return step.day <= today ? 'On Today' : `Planned for ${formatShortDay(step.day)}`
  }

  return (
    <>
      <PageHeader title={goal.title} back={backTo(from)} />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <p className="min-w-0 flex-1 basis-40 text-caption text-muted">{goal.doneOn ? `Finished on ${formatFullDay(goal.doneOn, today)}` : finishText(goal.finishBy, today)}</p>
          <Link to={`${here}/edit`} state={{ from }} className="flex min-h-11 shrink-0 items-center rounded-control px-1 text-caption font-bold text-accent hover:underline">Change goal</Link>
        </div>
        <GoalProgress goal={goal} />
      </Card>

      <Card>
        <h2 className="text-heading">Steps</h2>
        {goal.steps.length > 0 ? (
          <ul className="mt-1">
            {goal.steps.map((step) => (
              <CheckRow
                key={step.id}
                title={step.title}
                note={whereIs(step)}
                done={step.doneOn !== null}
                onToggle={() => changeTask(step.id, { doneOn: step.doneOn ? null : today })}
                to={`/tasks/${step.id}`}
                from={here}
              />
            ))}
          </ul>
        ) : <p className="mt-1 text-muted">What is one small thing you can do first?</p>}
        <AddStep goalId={id} />
      </Card>

      <div className="grid gap-2">
        {goal.doneOn ? (
          <Button look="secondary" onClick={() => changeGoal(id, { doneOn: null })}>Open this goal again</Button>
        ) : (
          <>
            {onToday
              ? <ButtonLink to="/">See it on Today</ButtonLink>
              : next && <Button onClick={() => send(next)}>Send next step to Today</Button>}
            <Button look={left.length || !goal.steps.length ? 'quiet' : 'primary'} onClick={finish}>Mark goal as finished</Button>
          </>
        )}
      </div>
    </>
  )
}

/** Stays open after each step, so several can be typed in a row. */
function AddStep({ goalId }: { goalId: string }) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [error, setError] = useState<string>()

  if (!open) return <Button look="secondary" className="mt-3" onClick={() => setOpen(true)}>Add a step</Button>

  const save = async (event: FormEvent) => {
    event.preventDefault()
    document.getElementById('step')?.focus()
    if (!title.trim()) return setError('Write the step first.')
    try {
      await addStep(goalId, title.trim())
    } catch {
      return setError("That didn't save. Please try again.")
    }
    setTitle('')
    setError(undefined)
  }
  return (
    <form onSubmit={save} noValidate className="mt-3 grid gap-2">
      <Field id="step" label="New step" value={title} onChange={(e) => setTitle(e.target.value)} error={error} maxLength={200} autoComplete="off" autoFocus enterKeyHint="done" />
      <Button type="submit" look="secondary">Save step</Button>
      <Button look="quiet" onClick={() => { setOpen(false); setTitle(''); setError(undefined) }}>Close</Button>
    </form>
  )
}
