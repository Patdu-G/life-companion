import { tickChore } from '../lib/chores'
import { addDays, formatShortDay } from '../lib/dates'
import type { Chore } from '../lib/db'
import { nameOf, useMe } from '../lib/family'
import { repeatText } from '../lib/repeats'
import type { Family } from '../lib/sync'
import { CheckRow } from './CheckRow'

/** A family chore, in Home or in the Today of the person it's for. */
export function ChoreRow({ chore, family, today, from }: { chore: Chore; family: Family; today: string; from: '/' | '/home' }) {
  const me = useMe()
  const { day, doneOn } = chore
  const notes = [
    from === '/' ? 'Your chore' : !doneOn && (chore.forId ? `For ${nameOf(family, chore.forId, me)}` : 'For anyone'),
    doneOn && `Done by ${nameOf(family, chore.doneBy, me)}`,
    !doneOn && day < today && `Waiting since ${day === addDays(today, -1) ? 'yesterday' : formatShortDay(day)}`,
    !doneOn && day > today && (day === addDays(today, 1) ? 'Tomorrow' : formatShortDay(day)),
    chore.repeat && repeatText(chore.repeat),
  ].filter(Boolean)
  return (
    <CheckRow
      title={chore.title}
      area="home"
      note={notes.join('. ')}
      done={!!doneOn}
      onToggle={() => tickChore(chore.id, doneOn ? null : today, me)}
      to={`/home/chores/${chore.id}`}
      from={from}
    />
  )
}
