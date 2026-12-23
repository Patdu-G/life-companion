import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { backTo } from '../lib/back'
import { useToast } from '../components/Toast'
import { Button, ButtonLink, Field, PageHeader } from '../components/ui'
import { dayOf, endAfter, formatShortDay, readDay } from '../lib/dates'
import { addPlan, changePlan, db, deletePlan, restorePlan, type Plan } from '../lib/db'

export function PlanForm() {
  const { id } = useParams()
  const plan = useLiveQuery(async () => (id ? ((await db.plans.get(id)) ?? null) : undefined), [id])
  const from: string = useLocation().state?.from ?? '/'
  if (id && plan === null) return <Navigate to="/" replace />
  return (
    <>
      <PageHeader title={id ? 'Plan details' : 'Add a plan'} back={backTo(from)} />
      {(!id || plan) && <Form key={id} plan={plan ?? undefined} from={from} />}
    </>
  )
}

/** Plans stay within one day, so the latest suggested start is 11 PM. */
const nextHour = () => `${String(Math.min(new Date().getHours() + 1, 23)).padStart(2, '0')}:00`

function Form({ plan, from }: { plan?: Plan; from: string }) {
  const navigate = useNavigate()
  const toast = useToast()
  const today = dayOf(new Date())
  const asked = readDay(useSearchParams()[0].get('day'))
  const [title, setTitle] = useState(plan?.title ?? '')
  const [day, setDay] = useState(plan?.day ?? (asked && asked > today ? asked : today))
  const [start, setStart] = useState(plan?.start ?? nextHour())
  const [end, setEnd] = useState(plan?.end ?? endAfter(nextHour(), '00:00'))
  const [errors, setErrors] = useState<{ title?: string; day?: string; start?: string; end?: string; save?: string }>({})

  const changeStart = (next: string) => {
    setStart(next)
    // Keep the end after the start so moving a plan later takes one change, not two.
    setEnd(endAfter(next, end))
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const found = {
      title: title.trim() ? undefined : 'Write what it is first.',
      day: day && (day >= today || day === plan?.day) ? undefined : 'Pick today or a later day.',
      start: start ? undefined : 'Add a start time.',
      end: !end ? 'Add an end time.' : start && end <= start ? 'The end needs to be after the start.' : undefined,
    }
    setErrors(found)
    const firstError = (['title', 'day', 'start', 'end'] as const).find((key) => found[key])
    if (firstError) {
      document.getElementById(firstError)?.focus()
      return
    }
    const values = { title: title.trim(), day, start, end }
    try {
      if (plan) await changePlan(plan.id, values)
      else await addPlan(values)
    } catch {
      setErrors({ save: "That didn't save. Please try again." })
      return
    }
    if (day > today && !from.startsWith('/calendar')) toast({ text: `Saved for ${formatShortDay(day)}. You'll find it in Calendar.` })
    navigate(from, { replace: true })
  }

  const remove = async () => {
    if (!plan) return
    await deletePlan(plan.id)
    toast({ text: 'Plan deleted', undo: () => restorePlan(plan.id) })
    navigate(from, { replace: true })
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <Field id="title" label="What is it?" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} maxLength={200} autoComplete="off" autoFocus={!plan} enterKeyHint="done" />
      <Field id="day" type="date" label="Day" min={today} value={day} onChange={(e) => setDay(e.target.value)} error={errors.day} />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-3">
        <Field id="start" type="time" label="Starts" value={start} onChange={(e) => changeStart(e.target.value)} error={errors.start} />
        <Field id="end" type="time" label="Ends" value={end} onChange={(e) => setEnd(e.target.value)} error={errors.end} />
      </div>
      {errors.save && <p role="alert" className="text-row text-accent">{errors.save}</p>}
      <div className="mt-2 grid gap-2">
        <Button type="submit">{plan ? 'Save changes' : 'Save plan'}</Button>
        {plan ? <Button look="secondary" onClick={remove}>Delete plan</Button> : <ButtonLink look="quiet" to={from} replace>Cancel</ButtonLink>}
      </div>
    </form>
  )
}
