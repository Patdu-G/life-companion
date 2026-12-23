import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { backTo } from '../lib/back'
import { RepeatField, useRepeat, type RepeatErrors } from '../components/RepeatField'
import { useToast } from '../components/Toast'
import { Button, ButtonLink, Card, Field, LinkRow, PageHeader, Segmented } from '../components/ui'
import { addDays, dayOf, formatDay, formatShortDay, readDay, useNow } from '../lib/dates'
import { addTask, changeTask, db, deleteTask, restoreTask, type Goal, type Task } from '../lib/db'
import { firstOn } from '../lib/repeats'

type When = 'none' | 'today' | 'tomorrow' | 'pick'
const WHEN: { id: When; name: string }[] = [
  { id: 'today', name: 'Today' },
  { id: 'tomorrow', name: 'Tomorrow' },
  { id: 'pick', name: 'Pick a day' },
]

const NOT_YET = { id: 'none' as const, name: 'Not yet' }

export function TaskForm() {
  const { id } = useParams()
  const data = useLiveQuery(async () => {
    const task = id ? await db.tasks.get(id) : undefined
    const goal = task?.goalId ? await db.goals.get(task.goalId) : undefined
    return { task, goal: goal?.deletedAt ? undefined : goal }
  }, [id])
  const from: string = useLocation().state?.from ?? '/'
  if (id && data && !data.task) return <Navigate to="/" replace />
  return (
    <>
      <PageHeader title={!id ? 'Add a task' : data?.goal ? 'Step details' : 'Task details'} back={backTo(from)} />
      {(!id || data) && <Form key={id} task={data?.task} goal={data?.goal} from={from} />}
    </>
  )
}

function Form({ task, goal, from }: { task?: Task; goal?: Goal; from: string }) {
  const today = dayOf(useNow())
  const navigate = useNavigate()
  const toast = useToast()
  // A carried-over task belongs to today now, whatever day it started on.
  const firstDay = task?.day && task.day > today ? task.day : today
  const unplanned = task?.day === null
  const asked = readDay(useSearchParams()[0].get('day'))
  const later = !task && asked && asked > today ? asked : null
  const [title, setTitle] = useState(task?.title ?? '')
  const [when, setWhen] = useState<When>(unplanned ? 'none' : task || later ? 'pick' : 'today')
  const [picked, setPicked] = useState(later ?? firstDay)
  const [errors, setErrors] = useState<{ title?: string; day?: string; save?: string } & RepeatErrors>({})
  const chosen = when === 'none' ? null : when === 'today' ? today : when === 'tomorrow' ? addDays(today, 1) : picked
  const repeats = useRepeat(task?.repeat, firstDay, chosen ?? '')
  // A goal's steps are done once, and a finished task has already handed its repeat on.
  const canRepeat = !goal && !unplanned && !task?.doneOn
  const afterThis = task?.repeat && firstOn(task.repeat, addDays(firstDay, 1))

  const save = async (event: FormEvent) => {
    event.preventDefault()
    let day = chosen
    const found = {
      title: title.trim() ? undefined : 'Write what you need to do first.',
      day: day === null || (day && (day >= today || day === task?.day)) ? undefined : 'Pick today or a later day.',
      ...(canRepeat && day && repeats.check()),
    }
    setErrors(found)
    const firstError = (['title', 'day', 'weekdays', 'until'] as const).find((key) => found[key])
    if (firstError) {
      document.getElementById(firstError)?.focus()
      return
    }
    const repeat = canRepeat ? repeats.repeat : null
    // It starts on the first day that fits, so a Monday task made on a Wednesday waits for Monday.
    if (repeat && day && (!task || day !== firstDay || repeats.changed)) day = firstOn(repeat, day)
    try {
      if (task) await changeTask(task.id, { title: title.trim(), ...(day !== (unplanned ? null : firstDay) && { day, doneOn: null }), ...(canRepeat && repeats.changed && { repeat }) })
      else if (day) await addTask({ title: title.trim(), day, repeat })
    } catch {
      setErrors({ save: "That didn't save. Please try again." })
      return
    }
    if (day && day > today && day !== task?.day && !from.startsWith('/calendar')) toast({ text: `Saved for ${formatShortDay(day)}. You'll find it in Calendar.` })
    navigate(from, { replace: true })
  }

  const remove = async () => {
    if (!task) return
    await deleteTask(task.id)
    toast({ text: goal ? 'Step deleted' : 'Task deleted', undo: () => restoreTask(task.id) })
    navigate(from, { replace: true })
  }

  const skip = async () => {
    if (!task || !afterThis) return
    const { day } = task
    await changeTask(task.id, { day: afterThis })
    toast({ text: `Skipped. It's back on ${formatShortDay(afterThis)}.`, undo: () => changeTask(task.id, { day }) })
    navigate(from, { replace: true })
  }

  const unplan = async () => {
    if (!task) return
    const { day } = task
    await changeTask(task.id, { day: null })
    toast({ text: 'Taken off your days. The step is still in your goal.', undo: () => changeTask(task.id, { day }) })
    navigate(from, { replace: true })
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <Field id="title" label={goal ? 'Step' : task ? 'Task' : 'What do you need to do?'} value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} maxLength={200} autoComplete="off" autoFocus={!task} enterKeyHint="done" />
      {(!task || unplanned) && (
        <Segmented name="when" legend={<legend className="mb-1.5 text-caption font-semibold">When?</legend>} options={unplanned ? [NOT_YET, ...WHEN] : WHEN} value={when} onChange={setWhen} />
      )}
      {when === 'pick' && (
        <Field id="day" type="date" label="Day" min={today} value={picked} onChange={(e) => setPicked(e.target.value)} error={errors.day} />
      )}
      {canRepeat && <RepeatField form={repeats} errors={errors} min={chosen || today} />}
      {task?.day && !task.doneOn && task.day < today ? (
        <Card>
          <p className="text-row">Carried over</p>
          <p className="text-caption text-muted">First added for {formatDay(task.day)}</p>
        </Card>
      ) : when !== 'none' && (
        <p className="text-caption text-muted">{canRepeat && repeats.repeat
            ? 'If you miss one, it waits in Today. The next one comes after you tick it.'
            : "If you don't finish it, it moves to the next day by itself."}</p>
      )}
      {goal && (
        <Card>
          <LinkRow to={`/goals/${goal.id}`} icon="goals" title={goal.title} note="This step is part of this goal" />
        </Card>
      )}
      {errors.save && <p role="alert" className="text-row text-accent">{errors.save}</p>}
      <div className="mt-2 grid gap-2">
        <Button type="submit">{task ? 'Save changes' : 'Save task'}</Button>
        {goal && !unplanned && !task?.doneOn && <Button look="secondary" onClick={unplan}>Do it another time</Button>}
        {afterThis && canRepeat && <Button look="secondary" onClick={skip}>Skip this time</Button>}
        {task ? <Button look={goal || task.repeat ? 'quiet' : 'secondary'} onClick={remove}>{goal ? 'Delete step' : 'Delete task'}</Button> : <ButtonLink look="quiet" to={from} replace>Cancel</ButtonLink>}
        {task?.repeat && <p className="text-center text-caption text-muted">Deleting also stops the repeats. Ones you finished stay in Calendar.</p>}
      </div>
    </form>
  )
}
