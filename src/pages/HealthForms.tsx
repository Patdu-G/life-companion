import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { NightStrip } from '../components/NightStrip'
import { useToast } from '../components/Toast'
import { Button, ButtonLink, ErrorText, Field, PageHeader, Pair } from '../components/ui'
import { backTo } from '../lib/back'
import { db, type Health } from '../lib/db'
import { addHealth, changeHealth, deleteSleep, FELT, formatLength, healthOn, MEALS, saveSleep, sleepLength, WORKOUTS, type Felt, type Meal } from '../lib/health'
import { dayName, healthAt, useHealthDay } from './Health'

const DID_NOT_SAVE = "That didn't save. Please try again."

/** Where to go back to, which is the day being filled in unless it was opened from somewhere else. */
function useBack() {
  const { today, day } = useHealthDay()
  const from: string = useLocation().state?.from ?? healthAt(day, today)
  const navigate = useNavigate()
  return { today, day, from, leave: () => navigate(from, { replace: true }) }
}

/** A row of choices where one is picked. */
function Choices<T extends string>({ name, legend, options, value, onChange }: { name: string; legend: string; options: { id: T; label: ReactNode }[]; value: T | ''; onChange: (value: T) => void }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-caption font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label key={option.id} className="relative flex min-h-12 flex-auto flex-col items-center justify-center gap-1 rounded-control border-[1.5px] border-control bg-surface px-4 py-2 text-center text-row transition-colors has-checked:border-accent has-checked:bg-accent has-checked:text-surface has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
            <input type="radio" name={name} className="sr-only" checked={value === option.id} onChange={() => onChange(option.id)} />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function SleepForm() {
  const { today, day, from } = useBack()
  const saved = useLiveQuery(async () => (await healthOn(day)).sleep, [day])
  return (
    <>
      <PageHeader title="Sleep" back={backTo(from)} />
      <p className="-mt-4 text-muted">{day === today ? 'Last night' : `The night before ${dayName(day, today)}`}. It counts for the day you woke up.</p>
      {saved !== undefined && <Sleep key={day} saved={saved} />}
    </>
  )
}

function Sleep({ saved }: { saved: Health | null }) {
  const { day, leave } = useBack()
  const toast = useToast()
  const [start, setStart] = useState(saved?.start ?? '')
  const [end, setEnd] = useState(saved?.end ?? '')
  const [onlyHours, setOnlyHours] = useState(!!saved && !saved.start)
  const [hours, setHours] = useState(saved && !saved.start ? String(Math.round((saved.amount ?? 0) / 6) / 10) : '')
  const [felt, setFelt] = useState<Felt | ''>((saved?.part as Felt | '') ?? '')
  const [errors, setErrors] = useState<{ start?: string; end?: string; hours?: string; save?: string }>({})
  const length = onlyHours ? Math.round(Number(hours) * 60) : start && end ? sleepLength(start, end) : 0
  const fits = length > 0 && length <= 24 * 60

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const found = onlyHours
      ? { hours: fits ? undefined : 'Type the hours, like 7 or 7.5.' }
      : { start: start ? undefined : 'Pick when you fell asleep.', end: !end ? 'Pick when you woke up.' : start === end ? 'This is the same time you fell asleep.' : undefined }
    setErrors(found)
    const first = (['hours', 'start', 'end'] as const).find((key) => (found as Record<string, string | undefined>)[key])
    if (first) {
      document.getElementById(first)?.focus()
      return
    }
    try {
      await saveSleep(day, { start: onlyHours ? null : start, end: onlyHours ? null : end, amount: length, part: felt })
    } catch {
      setErrors({ save: DID_NOT_SAVE })
      return
    }
    leave()
  }
  const remove = async () => {
    toast({ text: 'Sleep deleted', undo: await deleteSleep(day) })
    leave()
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      {onlyHours
        ? <Field id="hours" label="How many hours?" value={hours} onChange={(e) => setHours(e.target.value)} error={errors.hours} inputMode="decimal" maxLength={5} autoComplete="off" enterKeyHint="done" />
        : (
          <Pair>
            <Field id="start" type="time" label="Fell asleep" value={start} onChange={(e) => setStart(e.target.value)} error={errors.start} />
            <Field id="end" type="time" label="Woke up" value={end} onChange={(e) => setEnd(e.target.value)} error={errors.end} />
          </Pair>
        )}
      <div>
        <p role="status" className={fits ? 'text-display tracking-tight' : 'text-caption text-muted'}>{fits ? formatLength(length) : 'The hours show here.'}</p>
        {fits && !onlyHours && <div className="mt-3"><NightStrip start={start} end={end} /></div>}
      </div>
      <Button look="quiet" onClick={() => { setOnlyHours(!onlyHours); setErrors({}) }}>{onlyHours ? 'I know the times' : 'I only know the hours'}</Button>
      <Choices name="felt" legend="How did it feel? (optional)" value={felt} onChange={setFelt} options={FELT.map((f) => ({ id: f.id, label: <><Icon name={f.icon} />{f.name}</> }))} />
      {errors.save && <ErrorText>{errors.save}</ErrorText>}
      <Buttons save="Save sleep" onDelete={saved ? remove : undefined} />
    </form>
  )
}

function Buttons({ save, onDelete }: { save: string; onDelete?: () => void }) {
  const { from } = useBack()
  return (
    <div className="mt-2 grid gap-2">
      <Button type="submit">{save}</Button>
      {onDelete ? <Button look="secondary" onClick={onDelete}>Delete</Button> : <ButtonLink look="quiet" to={from} replace>Cancel</ButtonLink>}
    </div>
  )
}

/** Loads the row in the address. Undefined while loading, and null when it's gone. */
function useRow(kind: Health['kind']) {
  const { id } = useParams()
  return { id, row: useLiveQuery(async () => {
    const row = id ? await db.health.get(id) : undefined
    return row && row.kind === kind && !row.deletedAt ? row : null
  }, [id, kind]) }
}

export function MealForm() {
  const { day, from } = useBack()
  const { id, row } = useRow('meal')
  const meals = useLiveQuery(async () => (await healthOn(day)).meals, [day])
  if (id && row === null) return <Navigate to={from} replace />
  return (
    <>
      <PageHeader title={id ? 'Meal' : 'Add a meal'} back={backTo(from)} />
      {row !== undefined && meals && <MealFields key={id} row={row} added={meals.map((meal) => meal.part)} />}
    </>
  )
}

function MealFields({ row, added }: { row: Health | null; added: string[] }) {
  const { day, leave } = useBack()
  const toast = useToast()
  // Which meals were there when the form opened, so saving doesn't change the choices for a moment.
  const [options] = useState(() => MEALS.filter((meal) => meal.id === 'snack' || meal.id === row?.part || !added.includes(meal.id)))
  const [part, setPart] = useState<Meal>((row?.part as Meal) ?? options[0].id)
  const [title, setTitle] = useState(row?.title ?? '')
  const [errors, setErrors] = useState<{ title?: string; save?: string }>({})
  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim()) {
      setErrors({ title: 'Write a few words first.' })
      document.getElementById('title')?.focus()
      return
    }
    try {
      if (row) await changeHealth(row.id, { title: title.trim(), part })
      else await addHealth({ kind: 'meal', day, title: title.trim(), part })
    } catch {
      setErrors({ save: DID_NOT_SAVE })
      return
    }
    leave()
  }
  const remove = async () => {
    await changeHealth(row!.id, { deletedAt: new Date().toISOString() })
    toast({ text: 'Meal deleted', undo: () => changeHealth(row!.id, { deletedAt: null }) })
    leave()
  }
  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <Choices name="part" legend="Which one?" value={part} onChange={setPart} options={options.map((meal) => ({ id: meal.id, label: meal.name }))} />
      <Field id="title" label="What did you have?" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} maxLength={200} autoComplete="off" autoFocus={!row} enterKeyHint="done" />
      <p className="text-caption text-muted">A few words are enough. There are no calories to count.</p>
      {errors.save && <ErrorText>{errors.save}</ErrorText>}
      <Buttons save={row ? 'Save changes' : 'Save meal'} onDelete={row ? remove : undefined} />
    </form>
  )
}

export function WorkoutForm() {
  const { from } = useBack()
  const { id, row } = useRow('workout')
  if (id && row === null) return <Navigate to={from} replace />
  return (
    <>
      <PageHeader title={id ? 'Workout' : 'Add a workout'} back={backTo(from)} />
      {row !== undefined && <WorkoutFields key={id} row={row} />}
    </>
  )
}

const OWN = 'Something else'
const LENGTHS = [15, 30, 45, 60]

function WorkoutFields({ row }: { row: Health | null }) {
  const { day, leave } = useBack()
  const toast = useToast()
  const isOwn = !!row && !WORKOUTS.includes(row.title)
  const [type, setType] = useState(row ? (isOwn ? OWN : row.title) : '')
  const [own, setOwn] = useState(isOwn ? row.title : '')
  const [minutes, setMinutes] = useState(row?.amount ? String(row.amount) : '')
  const [note, setNote] = useState(row?.note ?? '')
  const [errors, setErrors] = useState<{ type?: string; own?: string; minutes?: string; save?: string }>({})
  const save = async (event: FormEvent) => {
    event.preventDefault()
    const length = Number(minutes)
    const found = {
      type: type ? undefined : 'Pick what you did first.',
      own: type === OWN && !own.trim() ? 'Write what you did.' : undefined,
      minutes: Number.isInteger(length) && length >= 1 && length <= 24 * 60 ? undefined : 'Type the minutes, like 30.',
    }
    setErrors(found)
    if (found.type || found.own || found.minutes) {
      if (!found.type) document.getElementById(found.own ? 'own' : 'minutes')?.focus()
      return
    }
    const parts = { title: type === OWN ? own.trim() : type, amount: length, note: note.trim() }
    try {
      if (row) await changeHealth(row.id, parts)
      else await addHealth({ kind: 'workout', day, ...parts })
    } catch {
      setErrors({ save: DID_NOT_SAVE })
      return
    }
    leave()
  }
  const remove = async () => {
    await changeHealth(row!.id, { deletedAt: new Date().toISOString() })
    toast({ text: 'Workout deleted', undo: () => changeHealth(row!.id, { deletedAt: null }) })
    leave()
  }
  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <div>
        <Choices name="type" legend="What did you do?" value={type} onChange={setType} options={[...WORKOUTS, OWN].map((name) => ({ id: name, label: name }))} />
        {errors.type && <ErrorText>{errors.type}</ErrorText>}
      </div>
      {type === OWN && <Field id="own" label="Your own word" value={own} onChange={(e) => setOwn(e.target.value)} error={errors.own} maxLength={60} autoComplete="off" enterKeyHint="done" />}
      <Choices name="length" legend="How long?" value={LENGTHS.includes(Number(minutes)) ? minutes : ''} onChange={setMinutes} options={LENGTHS.map((n) => ({ id: String(n), label: `${n} min` }))} />
      <Field id="minutes" label="Or type the minutes" value={minutes} onChange={(e) => setMinutes(e.target.value)} error={errors.minutes} inputMode="numeric" maxLength={4} autoComplete="off" enterKeyHint="done" />
      <Field id="note" label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} autoComplete="off" enterKeyHint="done" />
      {errors.save && <ErrorText>{errors.save}</ErrorText>}
      <Buttons save={row ? 'Save changes' : 'Save workout'} onDelete={row ? remove : undefined} />
    </form>
  )
}
