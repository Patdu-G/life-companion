import { useLiveQuery } from 'dexie-react-hooks'
import { DeadlineList } from '../components/DeadlineList'
import { SkyHeader } from '../components/Sky'
import { ButtonLink, Card, LinkRow } from '../components/ui'
import { dayOf, formatTime, formatWeekdays, shortWhen, useNow } from '../lib/dates'
import { allSubjects, openDeadlines, type Subject } from '../lib/db'

const summary = (subject: Subject) =>
  subject.classTimes.map((t) => `${formatWeekdays(t.weekdays)}, ${formatTime(t.start)}`).join('; ') || 'No class times yet'

export function School() {
  const today = dayOf(useNow())
  const subjects = useLiveQuery(allSubjects)
  const deadlines = useLiveQuery(() => openDeadlines(today), [today])
  const next = deadlines?.find((d) => !d.doneOn)
  const big = !subjects || !deadlines ? ' ' : next ? shortWhen(next.day, today) : subjects.length || deadlines.length ? 'All clear' : undefined
  return (
    <>
      <SkyHeader title="School" big={big} text={next ? next.title : big?.trim() ? 'Nothing due' : undefined} />
      {subjects && deadlines && (
        <>
          <Card>
            <h2 className="text-heading">Deadlines</h2>
            {deadlines.length > 0
              ? <DeadlineList deadlines={deadlines} today={today} from="/school" showSubject />
              : <p className="mt-1 text-muted">Nothing due. Add a project, a quiz or an exam.</p>}
            <ButtonLink look={subjects.length ? 'primary' : 'secondary'} icon="plus" to="/school/deadlines/new" state={{ from: '/school' }} className="mt-3">Add a deadline</ButtonLink>
          </Card>
          <Card>
            <h2 className="text-heading">Subjects</h2>
            {subjects.length > 0
              ? subjects.map((s) => <LinkRow key={s.id} to={`/school/subjects/${s.id}`} icon="school" title={s.title} note={summary(s)} />)
              : <p className="mt-1 text-muted">Add each subject once. Its classes then repeat every week in Today and Calendar.</p>}
            <ButtonLink look={subjects.length ? 'secondary' : 'primary'} icon="plus" to="/school/subjects/new" className="mt-3">
              {subjects.length ? 'Add a subject' : 'Add your first subject'}
            </ButtonLink>
          </Card>
        </>
      )}
    </>
  )
}
