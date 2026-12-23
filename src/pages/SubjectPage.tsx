import { useLiveQuery } from 'dexie-react-hooks'
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { DeadlineList } from '../components/DeadlineList'
import { useToast } from '../components/Toast'
import { Button, ButtonLink, Card, LinkRow, PageHeader } from '../components/ui'
import { backTo } from '../lib/back'
import { addDays, dayOf, formatDay, formatTime, formatWeekdays, readDay, timeOf, useNow } from '../lib/dates'
import { classSlots, db, openDeadlines, setSkipped } from '../lib/db'

export function SubjectPage() {
  const { id = '' } = useParams()
  const now = useNow()
  const today = dayOf(now)
  const asked = readDay(useSearchParams()[0].get('day'))
  const from: string = useLocation().state?.from ?? '/school'
  const toast = useToast()
  const here = `/school/subjects/${id}`

  const data = useLiveQuery(async () => {
    const subject = await db.subjects.get(id)
    if (!subject || subject.deletedAt) return null
    const notes = await db.notes.where('subjectId').equals(id).toArray()
    return {
      subject,
      deadlines: (await openDeadlines(today)).filter((d) => d.subjectId === id),
      notes: notes.filter((n) => !n.deletedAt).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    }
  }, [id, today])

  if (data === null) return <Navigate to="/school" replace />
  if (!data) return <PageHeader title="Subject" back={backTo(from)} />
  const { subject, deadlines, notes } = data

  // The day tapped in Today or Calendar, otherwise the next class in the coming two months.
  const upcoming = classSlots(subject, asked ?? today, asked ?? addDays(today, 60))
    .find((slot) => slot.day > today || slot.end > timeOf(now) || slot.day === asked)
  const skippedAhead = subject.skipped.filter((day) => day >= today)

  const skip = async (day: string) => {
    await setSkipped(id, day, true)
    toast({ text: `No class on ${formatDay(day)}`, undo: () => setSkipped(id, day, false) })
  }
  const putBack = async (day: string) => {
    await setSkipped(id, day, false)
    toast({ text: `Class is back on ${formatDay(day)}` })
  }

  return (
    <>
      <PageHeader title={subject.title} back={backTo(from)} />

      {upcoming && (
        <Card>
          <h2 className="text-caption text-muted">{asked ? 'This class' : 'Next class'}</h2>
          <p className="text-heading">{upcoming.day === today ? 'Today' : formatDay(upcoming.day)}</p>
          <p className="text-muted">{formatTime(upcoming.start)} to {formatTime(upcoming.end)}{upcoming.place && `, ${upcoming.place}`}</p>
          {upcoming.day >= today && (
            <Button look="secondary" className="mt-3" onClick={() => skip(upcoming.day)}>No class this day</Button>
          )}
        </Card>
      )}

      <Card>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-heading">Class times</h2>
          <Link to={`${here}/edit`} className="flex min-h-11 items-center rounded-control px-1 text-caption font-bold text-accent hover:underline">Change subject</Link>
        </div>
        {subject.classTimes.length > 0 ? (
          <ul className="grid gap-2">
            {subject.classTimes.map((time, i) => (
              <li key={i}>
                <p className="text-row">{formatWeekdays(time.weekdays)}</p>
                <p className="text-caption text-muted">{formatTime(time.start)} to {formatTime(time.end)}{time.place && `, ${time.place}`}</p>
              </li>
            ))}
          </ul>
        ) : <p className="text-muted">No class times yet.</p>}
        {subject.lastDay && <p className="mt-2 text-caption text-muted">Until {formatDay(subject.lastDay)}</p>}
        {skippedAhead.map((day) => (
          <div key={day} className="mt-2 flex items-center justify-between gap-3 border-t border-line pt-2">
            <p className="text-caption">No class on {formatDay(day)}</p>
            <button type="button" onClick={() => putBack(day)} className="min-h-11 shrink-0 rounded-control px-1 text-caption font-bold text-accent hover:underline" aria-label={`Put back class on ${formatDay(day)}`}>Put back</button>
          </div>
        ))}
      </Card>

      <Card>
        <h2 className="text-heading">Notes</h2>
        {notes.length > 0
          ? notes.map((n) => <LinkRow key={n.id} to={`/school/notes/${n.id}`} icon="note" title={n.title || 'Untitled note'} note={formatDay(dayOf(new Date(n.updatedAt)))} />)
          : <p className="mt-1 text-muted">Write down what you want to remember from class.</p>}
        <ButtonLink look="secondary" to={`${here}/notes/new`} className="mt-3">Write a note</ButtonLink>
      </Card>

      <Card>
        <h2 className="text-heading">Deadlines</h2>
        {deadlines.length > 0
          ? <DeadlineList deadlines={deadlines} today={today} from={here} />
          : <p className="mt-1 text-muted">Nothing due for this subject.</p>}
        <ButtonLink look="secondary" to={`/school/deadlines/new?subject=${id}`} state={{ from: here }} className="mt-3">Add a deadline</ButtonLink>
      </Card>
    </>
  )
}
