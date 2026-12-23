import { formatDay, timeLeft } from '../lib/dates'
import { changeDeadline, type NamedDeadline } from '../lib/db'
import { CheckRow } from './CheckRow'

export function DeadlineList({ deadlines, today, from, showSubject = false }: {
  deadlines: NamedDeadline[]
  today: string
  from: string
  showSubject?: boolean
}) {
  return (
    <ul className="mt-1">
      {deadlines.map((d) => (
        <CheckRow
          key={d.id}
          title={d.title}
          note={`${formatDay(d.day)}${showSubject && d.subject ? `, ${d.subject}` : ''}`}
          aside={d.doneOn ? undefined : timeLeft(d.day, today)}
          done={d.doneOn !== null}
          onToggle={() => changeDeadline(d.id, { doneOn: d.doneOn ? null : today })}
          to={`/school/deadlines/${d.id}`}
          from={from}
        />
      ))}
    </ul>
  )
}
