import { Link } from 'react-router-dom'
import { formatTime } from '../lib/dates'
import type { Slot } from '../lib/db'

/** A plan or class. Pass `now` for today's list to highlight what's happening. */
export function SlotRow({ slot, now, from }: { slot: Slot; now?: string; from: string }) {
  const isNow = now !== undefined && slot.start <= now && now < slot.end
  const isOver = now !== undefined && slot.end <= now
  return (
    <li>
      <Link
        to={slot.to}
        state={{ from }}
        className={`group flex min-h-14 flex-wrap items-center gap-x-3 rounded-control px-3 py-2 ${isNow ? 'bg-accent-soft' : ''}`}
      >
        <span className={`w-18 shrink-0 text-caption font-semibold ${isNow ? 'text-accent' : 'text-muted'}`}>{formatTime(slot.start)}</span>
        <span className="min-w-0 flex-[1_1_8rem]">
          <span className={`block text-row wrap-anywhere group-hover:underline ${isOver ? 'text-muted' : ''}`}>{slot.title}</span>
          <span className={`block text-caption wrap-anywhere ${isNow ? 'text-ink' : 'text-muted'}`}>
            {isNow ? 'Now, until ' : isOver ? 'Ended ' : 'Until '}
            {formatTime(slot.end)}
            {slot.place && `, ${slot.place}`}
          </span>
        </span>
      </Link>
    </li>
  )
}
