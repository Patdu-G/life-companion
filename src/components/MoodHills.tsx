import { Link } from 'react-router-dom'
import { addDays, formatDay, formatWeekday } from '../lib/dates'
import type { Entry } from '../lib/db'
import { moodHill } from '../lib/hills'
import { moodOf } from '../lib/moods'
import { Icon } from './Icon'

/** Heights go with the moods, so the hills can be read without telling the colors apart. */
const HEIGHT = [0, 45, 59, 73, 86, 100]
const MIST = 36

/**
 * One day as a hill. A better mood is taller and sunnier, and a day without one is low mist, never a gap or a failure.
 * It's wider than its day, so neighbours overlap into one range.
 */
export function MoodHill({ mood, order }: { mood: Entry['mood']; order: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute bottom-0 -left-1/3 w-[166.6%]" style={{ height: `${mood ? HEIGHT[mood] : MIST}%` }}>
      <path d={moodHill} vectorEffect="non-scaling-stroke" className="mood-hill stroke-page stroke-2" style={{ fill: mood ? `var(--m${mood})` : 'var(--mist)', animationDelay: `${order * 18}ms` }} />
    </svg>
  )
}

const inkOn = (mood: Entry['mood']) => (!mood ? 'text-ink' : mood === 1 ? 'text-(--on-low)' : 'text-(--on-mood)')
const says = (entry?: Entry) => (entry ? (moodOf(entry.mood)?.feeling ?? 'written') : 'nothing written')

/** A day in the month at the top of Journal. */
export function HillDay({ day, today, entry, from, column, order }: { day: string; today: string; entry?: Entry; from: string; column?: number; order: number }) {
  return (
    <Link
      to={`/journal/${day}`}
      state={{ from }}
      style={column ? { gridColumnStart: column } : undefined}
      aria-label={`${day === today ? 'Today, ' : ''}${formatDay(day)}, ${says(entry)}`}
      className="group relative flex h-[4.5rem] items-end justify-center"
    >
      <MoodHill mood={entry?.mood ?? null} order={order} />
      <span className={`relative z-10 mb-0.5 flex min-w-6 flex-col items-center rounded-md px-1 text-date font-extrabold group-hover:underline ${day === today ? 'bg-ink text-page' : inkOn(entry?.mood ?? null)}`}>
        {entry && !entry.mood && <Icon name="journal" className="size-4" />}
        {Number(day.slice(8))}
      </span>
    </Link>
  )
}

/** The last seven days, small, under the mood question in Today. */
export function MoodWeek({ today, entries }: { today: string; entries: Entry[] }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
  const found = days.map((day) => entries.find((e) => e.day === day))
  return (
    <Link to="/journal" aria-label={`Your last seven days. ${days.map((day, i) => `${formatWeekday(day)}, ${says(found[i])}`).join('. ')}`} className="group mt-4 block overflow-hidden rounded-control">
      <span aria-hidden="true" className="grid grid-cols-7 bg-linear-to-b from-(--sky1) to-(--sky2) px-2 pt-2.5">
        {days.map((day, i) => <span key={day} className="relative h-11"><MoodHill mood={found[i]?.mood ?? null} order={i} /></span>)}
      </span>
      <span aria-hidden="true" className="grid grid-cols-7 px-2 pt-1 text-center text-tab text-muted">
        {days.map((day) => <span key={day} className={day === today ? 'text-ink' : ''}>{day === today ? 'Today' : formatWeekday(day, 'short')}</span>)}
      </span>
    </Link>
  )
}
