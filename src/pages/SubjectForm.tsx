import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useToast } from '../components/Toast'
import { Button, ErrorText, Field, PageHeader } from '../components/ui'
import { dayOf, endAfter, WEEKDAYS } from '../lib/dates'
import { addSubject, changeSubject, db, type ClassTime, type Subject } from '../lib/db'

export function SubjectForm() {
  const { id } = useParams()
  const subject = useLiveQuery(async () => (id ? ((await db.subjects.get(id)) ?? null) : undefined), [id])
  if (id && subject === null) return <Navigate to="/school" replace />
  return (
    <>
      <PageHeader title={id ? 'Change subject' : 'Add a subject'} back={id ? { to: `/school/subjects/${id}`, label: 'Subject' } : { to: '/school', label: 'School' }} />
      {(!id || subject) && <Form key={id} subject={subject ?? undefined} />}
    </>
  )
}

const newTime = (): ClassTime => ({ weekdays: [], start: '08:00', end: '09:00', place: '' })

function Form({ subject }: { subject?: Subject }) {
  const navigate = useNavigate()
  const toast = useToast()
  const [title, setTitle] = useState(subject?.title ?? '')
  const [times, setTimes] = useState<ClassTime[]>(subject?.classTimes ?? [newTime()])
  const [firstDay, setFirstDay] = useState(subject?.firstDay ?? dayOf(new Date()))
  const [lastDay, setLastDay] = useState(subject?.lastDay ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})

  const changeTime = (index: number, change: Partial<ClassTime>) =>
    setTimes((old) => old.map((time, i) => (i === index ? { ...time, ...change } : time)))

  const save = async (event: FormEvent) => {
    event.preventDefault()
    // Listed in the order they appear, so focus goes to the first problem on the page.
    const found: Record<string, string> = {}
    if (!title.trim()) found.title = 'Write the subject name first.'
    times.forEach((time, i) => {
      if (time.weekdays.length === 0) found[`days-${i}`] = 'Pick at least one day, or remove this class time.'
      if (!time.start) found[`start-${i}`] = 'Add a start time.'
      if (!time.end) found[`end-${i}`] = 'Add an end time.'
      else if (time.start && time.end <= time.start) found[`end-${i}`] = 'The end needs to be after the start.'
    })
    if (!firstDay) found.first = 'Add the first day.'
    if (lastDay && lastDay < firstDay) found.last = 'The last day needs to be after the first day.'
    setErrors(found)
    const [first] = Object.keys(found)
    if (first) {
      document.getElementById(first)?.focus()
      return
    }
    const values = {
      title: title.trim(),
      classTimes: times.map((time) => ({ ...time, place: time.place.trim() })),
      firstDay,
      lastDay: lastDay || null,
    }
    try {
      if (subject) await changeSubject(subject.id, values)
      else await addSubject(values)
    } catch {
      setErrors({ save: "That didn't save. Please try again." })
      return
    }
    navigate(subject ? `/school/subjects/${subject.id}` : '/school', { replace: true })
  }

  const remove = async () => {
    if (!subject) return
    await changeSubject(subject.id, { deletedAt: new Date().toISOString() })
    toast({ text: 'Subject deleted', undo: () => changeSubject(subject.id, { deletedAt: null }) })
    navigate('/school', { replace: true })
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <Field id="title" label="Subject name" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} maxLength={200} autoComplete="off" autoFocus={!subject} />

      {times.map((time, i) => (
        <fieldset key={i} className="flex min-w-0 flex-col gap-4 rounded-card bg-surface p-4">
          <legend className="sr-only">Class time {i + 1}</legend>
          <div role="group" aria-labelledby={`days-label-${i}`} id={`days-${i}`} tabIndex={-1} className="outline-none">
            <p id={`days-label-${i}`} className="mb-1.5 text-caption font-semibold">Class days</p>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(4rem,1fr))] gap-1.5">
              {WEEKDAYS.map((day) => (
                <label key={day.id} className="relative flex min-h-11 items-center justify-center rounded-control border-[1.5px] border-control px-1.5 text-caption font-bold transition-colors has-checked:border-accent has-checked:bg-accent has-checked:text-surface has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
                  <input
                    type="checkbox"
                    className="sr-only"
                    aria-label={day.long}
                    checked={time.weekdays.includes(day.id)}
                    onChange={(e) => changeTime(i, {
                      weekdays: e.target.checked ? [...time.weekdays, day.id].sort((a, b) => a - b) : time.weekdays.filter((d) => d !== day.id),
                    })}
                  />
                  <span aria-hidden="true">{day.short}</span>
                </label>
              ))}
            </div>
            {errors[`days-${i}`] && <ErrorText>{errors[`days-${i}`]}</ErrorText>}
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(8.5rem,100%),1fr))] gap-3">
            <Field id={`start-${i}`} type="time" label="Starts" value={time.start} error={errors[`start-${i}`]} onChange={(e) => changeTime(i, { start: e.target.value, end: endAfter(e.target.value, time.end) })} />
            <Field id={`end-${i}`} type="time" label="Ends" value={time.end} error={errors[`end-${i}`]} onChange={(e) => changeTime(i, { end: e.target.value })} />
          </div>
          <Field id={`place-${i}`} label="Room (optional)" value={time.place} maxLength={100} autoComplete="off" onChange={(e) => changeTime(i, { place: e.target.value })} />
          <button type="button" onClick={() => setTimes((old) => old.filter((_, n) => n !== i))} className="min-h-11 self-start rounded-control text-caption font-bold text-accent hover:underline">Remove this class time</button>
        </fieldset>
      ))}
      <Button look="secondary" onClick={() => setTimes((old) => [...old, newTime()])}>{times.length ? 'Add another class time' : 'Add a class time'}</Button>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-3">
        <Field id="first" type="date" label="First day" value={firstDay} onChange={(e) => setFirstDay(e.target.value)} error={errors.first} />
        <Field id="last" type="date" label="Last day (optional)" min={firstDay} value={lastDay} onChange={(e) => setLastDay(e.target.value)} error={errors.last} />
      </div>
      <p className="text-caption text-muted">Classes repeat every week between these days.</p>

      {errors.save && <ErrorText>{errors.save}</ErrorText>}
      <div className="mt-2 grid gap-2">
        <Button type="submit">{subject ? 'Save changes' : 'Save subject'}</Button>
        {subject && (
          <>
            <Button look="secondary" onClick={remove}>Delete subject</Button>
            <p className="text-center text-caption text-muted">This also removes its class times and notes. Deadlines stay.</p>
          </>
        )}
      </div>
    </form>
  )
}
