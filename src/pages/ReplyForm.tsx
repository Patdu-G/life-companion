import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button, ButtonLink, ErrorText, Field, PageHeader } from '../components/ui'
import { backTo } from '../lib/back'
import { dayOf } from '../lib/dates'
import { allPeople, oweReply } from '../lib/people'

/** A quick note that someone is waiting for an answer, for someone in People or a new name. */
export function ReplyForm() {
  const from: string = useLocation().state?.from ?? '/people'
  const navigate = useNavigate()
  const people = useLiveQuery(allPeople)
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<{ name?: string; save?: string }>({})

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) {
      setErrors({ name: 'Write who is waiting first.' })
      document.getElementById('name')?.focus()
      return
    }
    try {
      await oweReply(name, note, dayOf(new Date()))
    } catch {
      setErrors({ save: "That didn't save. Please try again." })
      return
    }
    navigate(from, { replace: true })
  }

  return (
    <>
      <PageHeader title="I owe a reply" back={backTo(from)} />
      <form onSubmit={save} noValidate className="flex flex-col gap-4">
        <Field id="name" label="Who is waiting?" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} maxLength={100} autoComplete="off" autoFocus enterKeyHint="done" list="people" />
        <datalist id="people">{people?.map((person) => <option key={person.id} value={person.title} />)}</datalist>
        <Field id="note" label="What about? (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} autoComplete="off" enterKeyHint="done" />
        <p className="text-caption text-muted">It stays on Today until you tick it. Someone new is added to People too.</p>
        {errors.save && <ErrorText>{errors.save}</ErrorText>}
        <div className="mt-2 grid gap-2">
          <Button type="submit">Save</Button>
          <ButtonLink look="quiet" to={from} replace>Cancel</ButtonLink>
        </div>
      </form>
    </>
  )
}
