import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useToast } from '../components/Toast'
import { Button, ButtonLink, ErrorText, Field, PageHeader } from '../components/ui'
import { isWhole, YearlyDay } from '../components/YearlyDay'
import { backTo } from '../lib/back'
import { dayOf } from '../lib/dates'
import { db, type Person } from '../lib/db'
import { addPerson, changePerson } from '../lib/people'

export function PersonForm() {
  const { id } = useParams()
  const from: string = useLocation().state?.from ?? '/people'
  const person = useLiveQuery(async () => (id ? ((await db.people.get(id)) ?? null) : undefined), [id])
  if (id && (person === null || person?.deletedAt)) return <Navigate to="/people" replace />
  return (
    <>
      <PageHeader title={id ? (person?.title ?? 'Person') : 'Add someone'} back={backTo(from)} />
      {(!id || person) && <Form key={id} person={person ?? undefined} from={from} />}
    </>
  )
}

type Errors = { title?: string; birthday?: string; dates?: Record<number, { title?: string; day?: string }>; save?: string }

function Form({ person, from }: { person?: Person; from: string }) {
  const navigate = useNavigate()
  const toast = useToast()
  const [title, setTitle] = useState(person?.title ?? '')
  const [birthday, setBirthday] = useState(person?.birthday ?? '')
  const [dates, setDates] = useState(person?.dates ?? [])
  const waiting = !!person?.replySince && !person.repliedOn
  const [owes, setOwes] = useState(waiting)
  const [note, setNote] = useState(waiting ? person.replyNote : '')
  const [errors, setErrors] = useState<Errors>({})
  const changeDate = (index: number, part: Partial<Person['dates'][number]>) => setDates((old) => old.map((date, i) => (i === index ? { ...date, ...part } : date)))

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const wrong: Record<number, { title?: string; day?: string }> = {}
    dates.forEach((date, i) => {
      const empty = !date.title.trim() && !date.day
      const found = empty ? {} : { title: date.title.trim() ? undefined : 'Say what this day is.', day: isWhole(date.day) ? undefined : 'Pick the month and the day.' }
      if (found.title || found.day) wrong[i] = found
    })
    const found: Errors = {
      title: title.trim() ? undefined : 'Write a name first.',
      birthday: !birthday || isWhole(birthday) ? undefined : 'Pick the month and the day.',
      dates: wrong,
    }
    setErrors(found)
    const [first] = Object.keys(wrong)
    const problem = found.title ? 'title' : found.birthday ? 'birthday-month' : first && (wrong[Number(first)].title ? `date-${first}` : `date-${first}-day-month`)
    if (problem) {
      document.getElementById(problem)?.focus()
      return
    }
    const today = dayOf(new Date())
    // Turning this off means they were answered some other way, so nothing is left to tick.
    const reply = owes ? { replySince: waiting ? person.replySince : today, replyNote: note.trim(), repliedOn: null } : waiting ? { replySince: null, replyNote: '' } : {}
    const parts = { title: title.trim(), birthday: birthday || null, dates: dates.filter((date) => date.day).map((date) => ({ title: date.title.trim(), day: date.day })), ...reply }
    try {
      if (person) await changePerson(person.id, parts)
      else await addPerson(parts)
    } catch {
      setErrors({ save: "That didn't save. Please try again." })
      return
    }
    navigate(from, { replace: true })
  }

  const remove = async () => {
    if (!person) return
    await changePerson(person.id, { deletedAt: new Date().toISOString() })
    toast({ text: `${person.title} was removed`, undo: () => changePerson(person.id, { deletedAt: null }) })
    navigate(from, { replace: true })
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-5">
      <Field id="title" label="Name" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} maxLength={100} autoComplete="off" autoFocus={!person} enterKeyHint="done" />
      <YearlyDay id="birthday" label="Birthday (optional)" value={birthday} onChange={setBirthday} error={errors.birthday} />
      {dates.map((date, i) => (
        <div key={i} className="grid gap-3 border-t border-line pt-4">
          <Field id={`date-${i}`} label="What day is it?" placeholder="Anniversary" value={date.title} onChange={(e) => changeDate(i, { title: e.target.value })} error={errors.dates?.[i]?.title} maxLength={100} autoComplete="off" enterKeyHint="done" />
          <YearlyDay id={`date-${i}-day`} label="When" value={date.day} onChange={(day) => changeDate(i, { day })} error={errors.dates?.[i]?.day} />
          <Button look="quiet" onClick={() => { setDates((old) => old.filter((_, n) => n !== i)); setErrors({}) }}>Remove this day</Button>
        </div>
      ))}
      <Button look="secondary" icon="plus" onClick={() => setDates((old) => [...old, { title: '', day: '' }])}>Add another yearly day</Button>
      <div className="grid gap-3 border-t border-line pt-4">
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" checked={owes} onChange={(e) => setOwes(e.target.checked)} className="peer sr-only" />
          <span aria-hidden="true" className="flex h-7 w-12 shrink-0 items-center rounded-full border-2 border-control px-0.5 transition-colors peer-checked:justify-end peer-checked:border-support peer-checked:bg-support peer-checked:*:bg-surface peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent">
            <span className="size-5 rounded-full bg-control" />
          </span>
          <span className="min-w-0">
            <span className="block text-row font-bold">I owe them a reply</span>
            <span className="block text-caption text-muted">It stays on Today until you tick it.</span>
          </span>
        </label>
        {owes && <Field id="note" label="What about? (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} autoComplete="off" enterKeyHint="done" />}
      </div>
      {errors.save && <ErrorText>{errors.save}</ErrorText>}
      <div className="mt-2 grid gap-2">
        <Button type="submit">{person ? 'Save changes' : 'Save'}</Button>
        {person ? <Button look="secondary" onClick={remove}>Remove from People</Button> : <ButtonLink look="quiet" to={from} replace>Cancel</ButtonLink>}
      </div>
    </form>
  )
}
