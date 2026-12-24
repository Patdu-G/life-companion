import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useToast } from '../components/Toast'
import { Button, ErrorText, Field, PageHeader, TextArea } from '../components/ui'
import { backTo } from '../lib/back'
import { addNote, changeNote, db, type Note } from '../lib/db'
import { useDraft } from '../lib/draft'

export function NoteForm() {
  const { id, subjectId } = useParams()
  const note = useLiveQuery(async () => (id ? ((await db.notes.get(id)) ?? null) : undefined), [id])
  const asked: string | undefined = useLocation().state?.from
  if (id && note === null) return <Navigate to="/school" replace />
  const subject = subjectId ?? note?.subjectId
  const from = asked ?? (subject ? `/school/subjects/${subject}` : '/school')
  return (
    <>
      <PageHeader title={id ? 'Note' : 'Write a note'} back={backTo(from)} />
      {subject && <Form key={id} note={note ?? undefined} subjectId={subject} from={from} />}
    </>
  )
}

function Form({ note, subjectId, from }: { note?: Note; subjectId: string; from: string }) {
  const navigate = useNavigate()
  const toast = useToast()
  const draft = useDraft(`note:${note?.id ?? `new-${subjectId}`}`, { title: note?.title ?? '', text: note?.text ?? '', startedFrom: note?.text ?? '' })
  const { title, text } = draft.value
  const [errors, setErrors] = useState<{ text?: string; save?: string }>({})
  const leave = () => {
    draft.clear()
    navigate(from, { replace: true })
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim() && !text.trim()) {
      setErrors({ text: 'Write something first.' })
      document.getElementById('text')?.focus()
      return
    }
    const values = { title: title.trim(), text: text.trimEnd() }
    try {
      if (note) await changeNote(note.id, values, draft.value.startedFrom)
      else await addNote({ subjectId, ...values })
    } catch {
      setErrors({ save: "That didn't save. Your text is still here, so please try again." })
      return
    }
    leave()
  }

  const remove = async () => {
    if (!note) return
    await changeNote(note.id, { deletedAt: new Date().toISOString() })
    toast({ text: 'Note deleted', undo: () => changeNote(note.id, { deletedAt: null }) })
    leave()
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      {draft.restored && <p className="rounded-control bg-accent-soft p-4 text-row">You didn't save this last time, so we kept it.</p>}
      <Field id="title" label="Title" value={title} onChange={(e) => draft.change({ title: e.target.value })} maxLength={200} autoComplete="off" autoFocus={!note} />
      <TextArea id="text" label="Note" rows={10} value={text} onChange={(e) => draft.change({ text: e.target.value })} error={errors.text} />
      {errors.save && <ErrorText>{errors.save}</ErrorText>}
      <div className="mt-2 grid gap-2">
        <Button type="submit">{note ? 'Save changes' : 'Save note'}</Button>
        {note && <Button look="secondary" onClick={remove}>Delete note</Button>}
        <Button look="quiet" onClick={leave}>{note ? 'Leave without saving' : 'Cancel'}</Button>
      </div>
    </form>
  )
}
