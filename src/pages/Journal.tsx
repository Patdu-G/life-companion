import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { HillDay } from '../components/MoodHills'
import { SkyHeader } from '../components/Sky'
import { ButtonLink, Card, LinkRow, Pair, StepLink } from '../components/ui'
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
  // The hills already show every mood, so the list is for days with words.
  const past = entries?.filter((e) => e.day !== today && e.text.trim()).reverse()

  // It only ever counts the good days.
  const good = entries?.filter((e) => e.mood && e.mood >= 4).length

  // Weeks that haven't started yet stay out of the landscape.
  const lastShown = weekOf(isCurrent ? today : last)[6]
  const shown = days.filter((day) => day <= lastShown)

  return (
    <>
      <SkyHeader title="Journal" big={!entries ? ' ' : good ? String(good) : undefined} text={entries && (good ? `good or great ${good === 1 ? 'day' : 'days'} ${isCurrent ? 'this month' : `in ${formatMonth(first)}`}` : 'A few words are enough')} />
      {todays !== undefined && <TodaysEntry entry={todays} today={today} />}
      <section aria-label="Your month" className="-mx-1 overflow-hidden rounded-card bg-linear-to-b from-(--sky1) to-(--sky2) p-3 pt-2.5">
        <div className="flex min-w-0 items-center">
          <StepLink to={`?month=${addDays(first, -1)}`} label="Previous month" back />
          <h2 className="text-center text-[1.0625rem] leading-snug font-extrabold" aria-live="polite">{formatMonth(first)}</h2>
          {!isCurrent && <StepLink to={`?month=${addDays(last, 1)}`} label="Next month" />}
        </div>
        <div className="mt-2 min-h-80">
          <div aria-hidden="true" className="grid grid-cols-7 text-center text-tab">
            {weekOf(today).map((day) => <span key={day}>{formatWeekday(day, 'short')}</span>)}
          </div>
          {entries && (
            <div key={first} className="grid grid-cols-7 gap-y-1">
              {shown.map((day, i) => {
                const column = i === 0 ? weekdayOf(day) : undefined
                return day > today
                  ? <span key={day} style={column ? { gridColumnStart: column } : undefined} className="flex h-[4.5rem] items-end justify-center pb-0.5 text-date">{Number(day.slice(8))}</span>
                  : <HillDay key={day} day={day} today={today} entry={entries.find((e) => e.day === day)} from={from} column={column} order={i} />
              })}
            </div>
          )}
        </div>
      </section>
      <p className="-mt-3 text-caption text-muted">Taller and sunnier hills are better days. Mist is a day without a mood. Tap a day to read it or write about it.</p>
      {past && (
        <>
          <Card>
            <h2 className="text-heading">What you wrote</h2>
            {past.length > 0 ? past.map((entry) => {
              const mood = moodOf(entry.mood)
              return (
                <LinkRow
                  key={entry.id}
                  to={`/journal/${entry.day}`}
                  from={from}
                  icon={mood?.icon ?? 'journal'}
                  mood={entry.mood}
                  title={formatDay(entry.day)}
                  note={firstLine(entry.text)}
                  oneLine
                />
              )
            }) : <p className="mt-1 text-muted">{isCurrent ? 'Nothing written before today this month.' : `Nothing written in ${formatMonth(first)}.`}</p>}
          </Card>
        </>
      )}
    </>
  )
}

function TodaysEntry({ entry, today }: { entry: Entry | null; today: string }) {
  const mood = entry && moodOf(entry.mood)
  const unsaved = hasDraft(`journal:${today}`)
  const words = entry?.text ? firstLine(entry.text) : unsaved ? 'You have words waiting to be saved.' : ''
  return (
    <section aria-label="Today's entry" className="grid gap-4">
      {(mood || words) && (
        <p className="flex items-center gap-3">
          {mood && <Icon name={mood.icon} className="size-7 text-accent" />}
          <span className="min-w-0"><span className="block text-row">Today{mood && `, ${mood.feeling.toLowerCase()}`}</span>{words && <span className="line-clamp-2 text-caption text-muted wrap-anywhere">{words}</span>}</span>
        </p>
      )}
      <Pair>
        {entry?.text && !unsaved
          ? <ButtonLink to={`/journal/${today}`}>Open today's entry</ButtonLink>
          : <ButtonLink to={`/journal/${today}/edit`}>{unsaved ? 'Continue writing' : 'Write today'}</ButtonLink>}
        <ButtonLink look="secondary" icon="chart" to="/journal/moods" state={{ from: '/journal' }}>Mood graph</ButtonLink>
      </Pair>
    </section>
  )
}
