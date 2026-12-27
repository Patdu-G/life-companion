import { useLiveQuery } from 'dexie-react-hooks'
import { DeadlineList } from '../components/DeadlineList'
import { SkyHeader } from '../components/Sky'
import { ButtonLink, Card, LinkRow, SectionHead, SmallLink } from '../components/ui'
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
            <SectionHead title="Deadlines"><SmallLink icon="plus" to="/school/deadlines/new" state={{ from: '/school' }} aria-label="Add a deadline">Add</SmallLink></SectionHead>
            {deadlines.length > 0
              ? <DeadlineList deadlines={deadlines} today={today} from="/school" showSubject />
              : <p className="mt-1 text-muted">Nothing due. Add a project, a quiz or an exam.</p>}
          </Card>
          <Card>
            <SectionHead title="Subjects">{subjects.length > 0 && <SmallLink icon="plus" to="/school/subjects/new" aria-label="Add a subject">Add</SmallLink>}</SectionHead>
            {subjects.length > 0
              ? subjects.map((s) => <LinkRow key={s.id} to={`/school/subjects/${s.id}`} icon="school" title={s.title} note={summary(s)} />)
              : <p className="mt-1 text-muted">Add each subject once. Its classes then repeat every week in Today and Calendar.</p>}
            {subjects.length === 0 && <ButtonLink icon="plus" to="/school/subjects/new" className="mt-3">Add your first subject</ButtonLink>}
          </Card>
        </>
      )}
    </>
  )
}
