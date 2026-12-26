import { useLiveQuery } from 'dexie-react-hooks'
import type { ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { HillDay } from '../components/MoodHills'
import { Sky } from '../components/Sky'
import { ButtonLink, Card, LinkRow, Pair, StepLink, usePageTitle } from '../components/ui'
import { addDays, dayOf, formatDay, formatMonth, formatWeekday, monthOf, readDay, useNow, weekdayOf, weekOf } from '../lib/dates'
import { entriesBetween, type Entry } from '../lib/db'
import { hasDraft } from '../lib/draft'
import { moodOf } from '../lib/moods'

const firstLine = (text: string) => text.trim().split('\n')[0]

export function Journal() {
  usePageTitle('Journal')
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

  // Weeks that haven't started yet stay out of the landscape.
  const lastShown = weekOf(isCurrent ? today : last)[6]
  const shown = days.filter((day) => day <= lastShown)

  return (
    <>
      <Sky hills={false} className="pb-1">
        <h1 className="text-row font-bold">Journal</h1>
        <div className="flex flex-wrap items-center gap-1 pr-[72px]">
          <h2 className="mr-1 text-display tracking-tight" aria-live="polite">{first.slice(0, 4) === today.slice(0, 4) ? formatMonth(first).split(' ')[0] : formatMonth(first)}</h2>
          <StepLink to={`?month=${addDays(first, -1)}`} label="Previous month" back />
          {!isCurrent && <StepLink to={`?month=${addDays(last, 1)}`} label="Next month" />}
        </div>
        <div className="mt-8 min-h-80">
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
      </Sky>
      {todays !== undefined && <TodaysEntry entry={todays} today={today}>{entries && <Summary entries={entries} isCurrent={isCurrent} />}</TodaysEntry>}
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

/** Says what the hills show. It never counts bad days. */
function Summary({ entries, isCurrent }: { entries: Entry[]; isCurrent: boolean }) {
  const moods = entries.filter((e) => e.mood)
  const good = moods.filter((e) => e.mood! >= 4).length
  return (
    <div>
      {good > 0 && <p className="text-row font-bold">{good * 2 >= moods.length && `A bright month${isCurrent ? ' so far' : ''}. `}{good} good or great {good === 1 ? 'day' : 'days'}.</p>}
      <p className="text-caption text-muted">Taller and sunnier hills are better days. Mist is a day without a mood. Tap a day to read it or write about it.</p>
    </div>
  )
}

function TodaysEntry({ entry, today, children }: { entry: Entry | null; today: string; children: ReactNode }) {
  const mood = entry && moodOf(entry.mood)
  const unsaved = hasDraft(`journal:${today}`)
  const words = entry?.text ? firstLine(entry.text) : unsaved ? 'You have words waiting to be saved.' : ''
  return (
    <section aria-label="Today's entry" className="grid gap-4">
      {children}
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
