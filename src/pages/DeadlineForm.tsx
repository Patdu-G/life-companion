import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useToast } from '../components/Toast'
import { Button, ButtonLink, ErrorText, Field, PageHeader, Select } from '../components/ui'
import { backTo } from '../lib/back'
import { addDays, dayOf } from '../lib/dates'
import { addDeadline, allSubjects, changeDeadline, db, type Deadline, type Subject } from '../lib/db'

export function DeadlineForm() {
  const { id } = useParams()
  const from: string = useLocation().state?.from ?? '/school'
  const data = useLiveQuery(async () => ({
    subjects: await allSubjects(),
    deadline: id ? ((await db.deadlines.get(id)) ?? null) : undefined,
  }), [id])
  if (data?.deadline === null) return <Navigate to="/school" replace />
  return (
    <>
      <PageHeader title={id ? 'Deadline details' : 'Add a deadline'} back={backTo(from)} />
      {data && <Form key={id} deadline={data.deadline} subjects={data.subjects} from={from} />}
    </>
  )
}

function Form({ deadline, subjects, from }: { deadline?: Deadline; subjects: Subject[]; from: string }) {
  const navigate = useNavigate()
  const toast = useToast()
  const today = dayOf(new Date())
  const asked = useSearchParams()[0].get('subject')
  const [title, setTitle] = useState(deadline?.title ?? '')
  const [subjectId, setSubjectId] = useState(deadline?.subjectId ?? asked ?? '')
  const [day, setDay] = useState(deadline?.day ?? addDays(today, 7))
  const [errors, setErrors] = useState<{ title?: string; day?: string; save?: string }>({})

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const found = {
      title: title.trim() ? undefined : 'Write what is due first.',
      day: day && (day >= today || day === deadline?.day) ? undefined : 'Pick today or a later day.',
    }
    setErrors(found)
    if (found.title || found.day) {
      document.getElementById(found.title ? 'title' : 'day')?.focus()
      return
    }
    const values = { title: title.trim(), subjectId: subjectId || null, day }
    try {
      if (deadline) await changeDeadline(deadline.id, values)
      else await addDeadline(values)
    } catch {
      setErrors({ save: "That didn't save. Please try again." })
      return
    }
    navigate(from, { replace: true })
  }

  const remove = async () => {
    if (!deadline) return
    await changeDeadline(deadline.id, { deletedAt: new Date().toISOString() })
    toast({ text: 'Deadline deleted', undo: () => changeDeadline(deadline.id, { deletedAt: null }) })
    navigate(from, { replace: true })
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <Field id="title" label="What is due?" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} maxLength={200} autoComplete="off" autoFocus={!deadline} enterKeyHint="done" />
      {subjects.length > 0 && (
        <Select id="subject" label="Subject" value={subjects.some((s) => s.id === subjectId) ? subjectId : ''} onChange={(e) => setSubjectId(e.target.value)}>
          <option value="">No subject</option>
          {subjects.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
        </Select>
      )}
      <Field id="day" type="date" label="Due date" min={today} value={day} onChange={(e) => setDay(e.target.value)} error={errors.day} />
      <p className="text-caption text-muted">It shows in Calendar, and on Today when it's the next one due.</p>
      {errors.save && <ErrorText>{errors.save}</ErrorText>}
      <div className="mt-2 grid gap-2">
        <Button type="submit">{deadline ? 'Save changes' : 'Save deadline'}</Button>
        {deadline ? <Button look="secondary" onClick={remove}>Delete deadline</Button> : <ButtonLink look="quiet" to={from} replace>Cancel</ButtonLink>}
      </div>
    </form>
  )
}
