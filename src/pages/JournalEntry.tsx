import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { MoodPicker } from '../components/MoodPicker'
import { useToast } from '../components/Toast'
import { Button, ButtonLink, Card, ErrorText, PageHeader, TextArea } from '../components/ui'
import { backTo } from '../lib/back'
import { dayOf, formatFullDay, readDay, useNow } from '../lib/dates'
import { changeEntry, entriesBetween, saveEntry, type Entry } from '../lib/db'
import { useDraft, writeDraft } from '../lib/draft'
import { moodOf, type MoodId } from '../lib/moods'

/** The day in the address, or null when it isn't a real day or hasn't come yet. */
function useEntry() {
  const today = dayOf(useNow())
  const asked = readDay(useParams().day ?? null)
  const day = asked && asked <= today ? asked : null
  const entry = useLiveQuery(async () => (day ? ((await entriesBetween(day, day)).at(0) ?? null) : null), [day])
  return { day, today, entry }
}

export function JournalEntry() {
  const { day, today, entry } = useEntry()
  const { from = '/journal', saved = false }: { from?: string; saved?: boolean } = useLocation().state ?? {}
  if (!day) return <Navigate to="/journal" replace />
  const mood = entry && moodOf(entry.mood)
  return (
    <>
      <PageHeader title={formatFullDay(day, today)} back={backTo(from)} />
      {saved && entry && (
        <p role="status" className="flex items-center gap-3 rounded-control bg-support-soft p-4 text-row">
          <Icon name="check" className="size-5 text-support" />
          Entry saved
        </p>
      )}
      {entry && (
        <Card>
          {mood && <p className="flex items-center gap-2 text-row"><Icon name={mood.icon} className="size-6 text-support" />{mood.feeling}</p>}
          {entry.text && <p className={`whitespace-pre-wrap wrap-anywhere ${mood ? 'mt-3' : ''}`}>{entry.text}</p>}
        </Card>
      )}
      {entry === null && <Card><p className="text-muted">Nothing written for this day.</p></Card>}
      {entry !== undefined && (
        <div className="grid gap-2">
          {saved && entry && <ButtonLink to="/">Back to Today</ButtonLink>}
          <ButtonLink look={entry ? 'secondary' : 'primary'} to={`/journal/${day}/edit`} state={{ from }}>{entry ? 'Edit entry' : 'Write about this day'}</ButtonLink>
        </div>
      )}
    </>
  )
}

export function JournalForm() {
  const { day, today, entry } = useEntry()
  const from: string = useLocation().state?.from ?? '/journal'
  if (!day) return <Navigate to="/journal" replace />
  return (
    <>
      <PageHeader title={formatFullDay(day, today)} back={backTo(from)} />
      {entry !== undefined && <Form key={day} day={day} isToday={day === today} entry={entry} from={from} />}
    </>
  )
}

function Form({ day, isToday, entry, from }: { day: string; isToday: boolean; entry: Entry | null; from: string }) {
  const navigate = useNavigate()
  const toast = useToast()
  const name = `journal:${day}`
  const draft = useDraft<{ mood: MoodId | null; text: string; startedFrom: string }>(name, { mood: entry?.mood ?? null, text: entry?.text ?? '', startedFrom: entry?.text ?? '' })
  const { mood, text } = draft.value
  const [errors, setErrors] = useState<{ text?: string; save?: string }>({})
  const changed = mood !== (entry?.mood ?? null) || text !== (entry?.text ?? '')

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!mood && !text.trim()) {
      setErrors({ text: 'Pick a mood or write a few words first.' })
      document.getElementById('text')?.focus()
      return
    }
    try {
      await saveEntry(day, { mood, text: text.trim() }, draft.value.startedFrom)
    } catch {
      setErrors({ save: "That didn't save. Your words are still here, so please try again." })
      return
    }
    draft.clear()
    navigate(`/journal/${day}`, { replace: true, state: { from, saved: true } })
  }

  const leave = () => {
    const unsaved = draft.value
    draft.clear()
    if (changed) {
      toast({
        text: "Your changes weren't saved",
        undo: () => {
          writeDraft(name, unsaved)
          navigate(`/journal/${day}/edit`, { state: { from } })
        },
      })
    }
    navigate(from, { replace: true })
  }

  const remove = async () => {
    if (!entry) return
    await changeEntry(entry.id, { deletedAt: new Date().toISOString() })
    draft.clear()
    toast({ text: 'Entry deleted', undo: () => changeEntry(entry.id, { deletedAt: null }) })
    navigate(from, { replace: true })
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      {draft.restored && <p className="rounded-control bg-accent-soft p-4 text-row">You didn't save this last time, so we kept it.</p>}
      <Card>
        <MoodPicker legend={isToday ? 'How are you feeling?' : 'How did you feel?'} value={mood} onChange={(next) => draft.change({ mood: next })} />
      </Card>
      <TextArea id="text" label={isToday ? 'What happened today?' : 'What happened that day?'} rows={9} value={text} onChange={(e) => draft.change({ text: e.target.value })} error={errors.text} />
      <p className="text-caption text-muted">Your words are kept on this device as you type.</p>
      {errors.save && <ErrorText>{errors.save}</ErrorText>}
      <div className="mt-2 grid gap-2">
        <Button type="submit">Save entry</Button>
        {entry && <Button look="secondary" onClick={remove}>Delete entry</Button>}
        <Button look="quiet" onClick={leave}>Leave without saving</Button>
      </div>
    </form>
  )
}
