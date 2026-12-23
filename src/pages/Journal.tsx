import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { ButtonLink, Card, LinkRow, PageHeader, StepLink } from '../components/ui'
import { addDays, dayOf, formatDay, formatMonth, formatWeekday, monthOf, readDay, useNow, weekdayOf, weekOf } from '../lib/dates'
import { entriesBetween, type Entry } from '../lib/db'
import { hasDraft } from '../lib/draft'
import { moodOf } from '../lib/moods'

const firstLine = (text: string) => text.trim().split('\n')[0]

export function Journal() {
  const today = dayOf(useNow())
  const [params] = useSearchParams()
  const asked = readDay(params.get('month'))
  const days = monthOf(asked && asked < today ? asked : today)
  const first = days[0]
  const last = days[days.length - 1]
  const isCurrent = today <= last
  const from = `/journal${isCurrent ? '' : `?month=${first}`}`

  const entries = useLiveQuery(() => entriesBetween(first, last), [first, last])
  const todays = useLiveQuery(async () => (await entriesBetween(today, today)).at(0) ?? null, [today])
  const past = entries?.filter((e) => e.day !== today).reverse()

  return (
    <>
      <PageHeader title="Journal" />
      {todays !== undefined && <TodaysEntry entry={todays} today={today} />}
      {entries && past && (
        <>
          <section aria-label="Month" className="rounded-card bg-surface p-3">
            <div className="mb-1 flex items-center justify-between">
              <StepLink to={`?month=${addDays(first, -1)}`} label="Previous month" back />
              <h2 className="text-center text-heading" aria-live="polite">{formatMonth(first)}</h2>
              {isCurrent ? <span className="size-11" /> : <StepLink to={`?month=${addDays(last, 1)}`} label="Next month" />}
            </div>
            <div aria-hidden="true" className="grid grid-cols-7 py-1 text-center text-tab text-muted">
              {weekOf(today).map((day) => <span key={day}>{formatWeekday(day, 'short')}</span>)}
            </div>
            <div className="grid grid-cols-7 gap-y-0.5">
              {days.map((day, i) => (
                <DayCell key={day} day={day} today={today} entry={entries.find((e) => e.day === day)} from={from} column={i === 0 ? weekdayOf(day) : undefined} />
              ))}
            </div>
            <p className="mt-2 px-1 text-caption text-muted">Tap a day to read it, or to write about a day you missed.</p>
          </section>

          <Card>
            <h2 className="text-heading">Past days</h2>
            {past.length > 0 ? past.map((entry) => {
              const mood = moodOf(entry.mood)
              return (
                <LinkRow
                  key={entry.id}
                  to={`/journal/${entry.day}`}
                  from={from}
                  icon={mood?.icon ?? 'journal'}
                  title={formatDay(entry.day)}
                  note={firstLine(entry.text) || mood?.feeling || ''}
                  oneLine
                />
              )
            }) : <p className="mt-1 text-muted">No past entries in {formatMonth(first)}.</p>}
          </Card>
        </>
      )}
    </>
  )
}

function TodaysEntry({ entry, today }: { entry: Entry | null; today: string }) {
  const mood = entry && moodOf(entry.mood)
  const unsaved = hasDraft(`journal:${today}`)
  return (
    <Card>
      <h2 className="text-heading">Today's entry</h2>
      {mood && <p className="mt-1 flex items-center gap-2 text-row"><Icon name={mood.icon} className="size-6 text-support" />{mood.feeling}</p>}
      <p className="mt-1 line-clamp-3 text-muted wrap-anywhere">
        {entry?.text ? firstLine(entry.text) : unsaved ? 'You have words waiting to be saved.' : 'A few words are enough.'}
      </p>
      {entry?.text && !unsaved
        ? <ButtonLink look="secondary" to={`/journal/${today}`} className="mt-3">Open today's entry</ButtonLink>
        : <ButtonLink to={`/journal/${today}/edit`} className="mt-3">{unsaved ? 'Continue writing' : "Write today's journal"}</ButtonLink>}
    </Card>
  )
}

function DayCell({ day, today, entry, from, column }: { day: string; today: string; entry?: Entry; from: string; column?: number }) {
  const mood = entry && moodOf(entry.mood)
  const style = column ? { gridColumnStart: column } : undefined
  const box = 'flex min-h-13 min-w-0 flex-col items-center justify-center gap-0.5 rounded-control text-date'
  const number = <span>{Number(day.slice(8))}</span>
  if (day > today) return <span style={style} className={`${box} text-muted`}>{number}<span className="size-5" /></span>
  return (
    <Link
      to={`/journal/${day}`}
      state={{ from }}
      style={style}
      aria-label={`${day === today ? 'Today, ' : ''}${formatDay(day)}, ${entry ? (mood?.feeling ?? 'written') : 'nothing written'}`}
      className={`${box} transition-colors ${day === today ? 'bg-accent-soft text-accent' : 'hover:bg-accent-soft'}`}
    >
      {number}
      {entry
        ? <Icon name={mood?.icon ?? 'journal'} className={`size-5 max-w-full ${day === today ? '' : 'text-support'}`} />
        : <span className="size-5" />}
    </Link>
  )
}
