import { addDays, formatShortDay } from '../lib/dates'
import type { Person } from '../lib/db'
import { tickReply } from '../lib/people'
import { CheckRow } from './CheckRow'

/** Someone waiting for an answer. It stays until ticked, on Today and in People. */
export function ReplyRow({ person, today, from }: { person: Person; today: string; from: string }) {
  const since = person.replySince!
  const waiting = since < today && `Since ${since === addDays(today, -1) ? 'yesterday' : formatShortDay(since)}`
  return (
    <CheckRow
      title={`Reply to ${person.title}`}
      area="people"
      note={[person.replyNote, person.repliedOn ? 'Done' : waiting].filter(Boolean).join('. ') || undefined}
      done={!!person.repliedOn}
      onToggle={() => tickReply(person.id, person.repliedOn ? null : today)}
      to={`/people/${person.id}`}
      from={from}
    />
  )
}
