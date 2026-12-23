import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { backTo } from '../lib/back'
import { RepeatField, useRepeat, type RepeatErrors } from '../components/RepeatField'
import { useToast } from '../components/Toast'
import { Button, ButtonLink, Card, Field, PageHeader } from '../components/ui'
import { addDays, dayOf, endAfter, formatDay, formatShortDay, readDay } from '../lib/dates'
import { addPlan, changePlan, db, deletePlan, restorePlan, skipPlan, type Plan } from '../lib/db'
import { firstOn } from '../lib/repeats'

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
  const [errors, setErrors] = useState<{ title?: string; day?: string; start?: string; end?: string; save?: string } & RepeatErrors>({})
  const repeats = useRepeat(plan?.repeat, plan?.day, day)
  // Which one of a repeating plan was tapped, in Today or Calendar.
  const tapped = plan?.repeat ? asked : null
  const skippedAhead = plan?.repeat ? (plan.skipped ?? []).filter((d) => d >= today) : []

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
      ...(day && repeats.check()),
    }
    setErrors(found)
    const firstError = (['title', 'day', 'start', 'end', 'weekdays', 'until'] as const).find((key) => found[key])
    if (firstError) {
      document.getElementById(firstError)?.focus()
      return
    }
    const { repeat } = repeats
    // It starts on the first day that fits, so a Monday plan made on a Wednesday waits for Monday.
    const first = repeat && (!plan || day !== plan.day || repeats.changed) ? firstOn(repeat, day) ?? day : day
    const values = { title: title.trim(), day: first, start, end, ...((!plan || repeats.changed) && { repeat }) }
    try {
      if (plan) await changePlan(plan.id, values)
      else await addPlan(values)
    } catch {
      setErrors({ save: "That didn't save. Please try again." })
      return
    }
    if (first > today && !from.startsWith('/calendar')) toast({ text: `Saved for ${formatShortDay(first)}. You'll find it in Calendar.` })
    navigate(from, { replace: true })
  }

  const skip = async () => {
    if (!plan || !tapped) return
    await skipPlan(plan.id, tapped, true)
    toast({ text: `Skipped on ${formatShortDay(tapped)}`, undo: () => skipPlan(plan.id, tapped, false) })
    navigate(from, { replace: true })
  }

  const stop = async () => {
    if (!plan?.repeat || !tapped) return
    const { repeat } = plan
    await changePlan(plan.id, { repeat: { ...repeat, until: addDays(tapped, -1) } })
    toast({ text: `Stopped from ${formatShortDay(tapped)}`, undo: () => changePlan(plan.id, { repeat }) })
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
      <Field id="day" type="date" label={repeats.repeat ? 'First day' : 'Day'} min={today} value={day} onChange={(e) => setDay(e.target.value)} error={errors.day} />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-3">
        <Field id="start" type="time" label="Starts" value={start} onChange={(e) => changeStart(e.target.value)} error={errors.start} />
        <Field id="end" type="time" label="Ends" value={end} onChange={(e) => setEnd(e.target.value)} error={errors.end} />
      </div>
      <RepeatField form={repeats} errors={errors} min={day || today} />
      {plan?.repeat && <p className="text-caption text-muted">Changes here apply to every one of these plans.</p>}
      {skippedAhead.length > 0 && (
        <Card>
          <h2 className="text-row">Skipped</h2>
          {skippedAhead.map((d) => (
            <div key={d} className="flex items-center justify-between gap-3">
              <p className="text-caption">{formatDay(d)}</p>
              <button type="button" onClick={() => skipPlan(plan!.id, d, false)} aria-label={`Put back ${formatDay(d)}`} className="min-h-11 shrink-0 rounded-control px-1 text-caption font-bold text-accent hover:underline">Put back</button>
            </div>
          ))}
        </Card>
      )}
      {errors.save && <p role="alert" className="text-row text-accent">{errors.save}</p>}
      <div className="mt-2 grid gap-2">
        <Button type="submit">{plan ? 'Save changes' : 'Save plan'}</Button>
        {tapped && <Button look="secondary" onClick={skip}>Skip {formatShortDay(tapped)}</Button>}
        {tapped && tapped > plan!.day && <Button look="secondary" onClick={stop}>Stop from this day on</Button>}
        {plan ? <Button look={plan.repeat ? 'quiet' : 'secondary'} onClick={remove}>{plan.repeat ? 'Delete all of them' : 'Delete plan'}</Button> : <ButtonLink look="quiet" to={from} replace>Cancel</ButtonLink>}
      </div>
    </form>
  )
}
