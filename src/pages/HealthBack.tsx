import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ButtonLink, Card, PageHeader, Segmented, StepLink } from '../components/ui'
import { addDays, dayOf, formatDay, formatFullDay, formatMonth, formatWeekday, monthOf, readDay, useNow, weekOf } from '../lib/dates'
import { entriesBetween, type Entry } from '../lib/db'
import { averages, formatLength, glasses, healthBetween, type Average, type HealthDay } from '../lib/health'
import { moodHill } from '../lib/hills'
import { moodOf } from '../lib/moods'
import { usePreferences, useShows } from '../lib/preferences'
import { healthAt } from './Health'

type View = 'week' | 'month'
const VIEWS: { id: View; name: string }[] = [{ id: 'week', name: 'Week' }, { id: 'month', name: 'Month' }]
const SHOWN = 14
/** This much sleep reaches the top of the chart. Longer nights stop there, and the words give the real number. */
const TALLEST = 10 * 60

export function HealthBack() {
  const today = dayOf(useNow())
  const [params, setParams] = useSearchParams()
  const view: View = params.has('month') ? 'month' : 'week'
  return (
    <>
      <PageHeader title="Look back" back={{ to: '/health', label: 'Health' }} />
      <Segmented name="view" legend={<legend className="sr-only">View</legend>} options={VIEWS} value={view} onChange={(next) => setParams(next === 'month' ? { month: today.slice(0, 7) } : {}, { replace: true })} />
      {view === 'week' ? <Week today={today} /> : <Month today={today} month={readDay(`${params.get('month')}-01`) ?? `${today.slice(0, 7)}-01`} />}
    </>
  )
}

/** Compares two numbers in words, such as "12 min more than the week before". */
function compare(now: number | null, before: number | null, say: (by: number) => string) {
  if (now === null) return 'Nothing added these days'
  if (before === null) return 'Nothing to compare with yet'
  const by = Math.abs(now - before)
  return say(by) === say(0) ? 'Same as the week before' : `${say(by)} ${now > before ? 'more' : 'less'} than the week before`
}
const one = (n: number) => String(Math.round(n * 10) / 10)

function Week({ today }: { today: string }) {
  const journal = useShows()('journal')
  const yesterday = addDays(today, -1)
  const data = useLiveQuery(async () => ({
    now: await averages(yesterday),
    before: await averages(addDays(yesterday, -7)),
    days: await healthBetween(addDays(today, 1 - SHOWN), today),
    entries: journal ? await entriesBetween(addDays(today, 1 - SHOWN), today) : [],
  }), [today, journal])
  if (!data) return null
  const { now, before, days, entries } = data
  const length = (n: number) => formatLength(Math.round(n))
  const rows: { title: string; value: string; note: string }[] = [
    { title: 'Sleep a night', value: now.sleep === null ? 'None' : length(now.sleep), note: compare(now.sleep, before.sleep, length) },
    { title: 'Glasses a day', value: now.water === null ? 'None' : one(now.water), note: compare(now.water, before.water, one) },
    { title: 'Workouts', value: String(now.workouts), note: compare(now.workouts, hasAny(before) ? before.workouts : null, String) },
  ]
  return (
    <>
      <Card>
        <h2 className="text-heading">The last 7 full days</h2>
        <ul>
          {rows.map((row) => (
            <li key={row.title} className="flex flex-wrap items-baseline justify-between gap-x-4 py-3">
              <span className="min-w-0 flex-[1_1_9rem]">
                <span className="block text-row">{row.title}</span>
                <span className="block text-caption text-muted">{row.note}</span>
              </span>
              <span className="text-[1.5rem] leading-tight font-extrabold tracking-tight">{row.value}</span>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-caption text-muted">Days you didn't add anything aren't counted as zero.</p>
      </Card>
      <SleepAndMood today={today} days={days} entries={entries} journal={journal} />
    </>
  )
}
const hasAny = (average: Average) => average.sleep !== null || average.water !== null || average.workouts > 0

/** Two weeks of sleep with the moods under it, on the same days. */
function SleepAndMood({ today, days, entries, journal }: { today: string; days: Record<string, HealthDay>; entries: Entry[]; journal: boolean }) {
  const shown = Array.from({ length: SHOWN }, (_, i) => addDays(today, i + 1 - SHOWN))
  const nights = shown.filter((day) => days[day]?.sleep)
  const [picked, setPicked] = useState<string>()
  const day = picked && shown.includes(picked) ? picked : nights.at(-1)
  const moodOn = (which: string) => moodOf(entries.find((e) => e.day === which)?.mood ?? null)
  const say = (which: string) => {
    const sleep = days[which]?.sleep
    const mood = moodOn(which)
    return [sleep ? `${formatLength(sleep.amount ?? 0)} of sleep` : 'sleep not added', journal && (mood ? `mood ${mood.name.toLowerCase()}` : 'mood not added')].filter(Boolean).join(', ')
  }
  return (
    <Card>
      <h2 className="text-heading">{journal ? 'Sleep next to mood' : 'Your sleep'}</h2>
      {!day ? <p className="mt-1 text-muted">Add your sleep for a few days, and it shows here.</p> : (
        <>
          <p className="text-caption text-muted">The last two weeks. Taller means more sleep{journal && ', and a better mood'}. Tap a day to read it.</p>
          <div className="mt-3 grid grid-cols-14">
            {shown.map((which) => {
              const mood = journal ? moodOn(which) : undefined
              return (
                <button key={which} type="button" onClick={() => setPicked(which)} aria-pressed={which === day} aria-label={`${formatDay(which)}: ${say(which)}`} className="flex min-w-0 flex-col items-center rounded-lg aria-pressed:bg-accent-soft">
                  <span className="flex h-28 w-[62%] items-end"><span className="block w-full rounded-t-[4px] bg-accent" style={{ height: `${Math.min(100, ((days[which]?.sleep?.amount ?? 0) / TALLEST) * 100)}%` }} /></span>
                  {journal && <span className="mt-1.5 flex h-13 w-[150%] items-end">{mood && <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full" style={{ height: `${mood.id * 19}%`, fill: `var(--m${mood.id})` }}><path d={moodHill} /></svg>}</span>}
                  <span aria-hidden="true" className="text-tab text-muted">{Number(which.slice(8))}</span>
                </button>
              )
            })}
          </div>
          {journal && (
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted">
              <span className="flex items-center gap-2"><span aria-hidden="true" className="h-3.5 w-2.5 rounded-t-[3px] bg-accent" />Hours slept</span>
              <span className="flex items-center gap-2"><svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="h-3.5 w-4.5 fill-(--m4)"><path d={moodHill} /></svg>Mood, from your Journal</span>
            </p>
          )}
          <p role="status" className="mt-3 text-row">{formatDay(day)}: {say(day)}</p>
          {journal && <p className="mt-1 text-caption text-muted">They're only shown together. One doesn't have to cause the other.</p>}
        </>
      )}
    </Card>
  )
}

function Month({ today, month }: { today: string; month: string }) {
  const goals = usePreferences().preferences.healthGoals
  const all = monthOf(month)
  const last = all[all.length - 1]
  const days = useLiveQuery(() => healthBetween(month, last), [month, last])
  if (!days) return null
  const reached = (day: string) => ({
    sleep: goals.sleep !== null && (days[day]?.sleep?.amount ?? 0) >= goals.sleep,
    water: goals.water !== null && (days[day]?.water ?? 0) >= goals.water,
  })
  const isWhole = (day: string) => { const r = reached(day); return (r.sleep || goals.sleep === null) && (r.water || goals.water === null) }
  const hasGoal = goals.sleep !== null || goals.water !== null
  const count = hasGoal ? all.filter(isWhole).length : 0
  const step = (day: string) => `?month=${day.slice(0, 7)}`
  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <StepLink to={step(addDays(month, -1))} label="Month before" back />
        <h2 className="text-center text-heading" aria-live="polite">{formatMonth(month)}</h2>
        {last < today ? <StepLink to={step(addDays(last, 1))} label="Next month" /> : <span className="size-[min(2.75rem,52px)] shrink-0" />}
      </div>
      {!hasGoal ? (
        <>
          <p className="mt-2 text-muted">Set a goal for sleep or water, and this month shows the days you reached it.</p>
          <ButtonLink to="/health/goals" look="secondary" icon="flag" className="mt-3">Goals</ButtonLink>
        </>
      ) : (
        <>
          <p className="mt-1 text-center text-caption text-muted">You reached {goals.sleep !== null && goals.water !== null ? 'both goals' : 'your goal'} on {count === 1 ? '1 day' : `${count} days`}.</p>
          <div aria-hidden="true" className="mt-2 grid grid-cols-7 text-center text-tab text-muted">{weekOf(today).map((day) => <span key={day}>{formatWeekday(day, 'short')}</span>)}</div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {all.map((day, i) => {
              const r = reached(day)
              const label = [r.sleep && 'sleep goal reached', r.water && 'water goal reached'].filter(Boolean).join(', ')
              const inside = (
                <>
                  <span className="text-date">{Number(day.slice(8))}</span>
                  <span className="flex h-2 items-center gap-1">
                    {r.sleep && <span className="size-1.5 rounded-full bg-accent" />}
                    {r.water && <span className="size-1.5 rotate-45 bg-(--water)" />}
                  </span>
                </>
              )
              const look = `flex min-h-12 min-w-0 flex-col items-center justify-center rounded-control ${day <= today && isWhole(day) ? 'bg-accent-soft' : ''}`
              const place = i === 0 ? { gridColumnStart: weekOf(day).indexOf(day) + 1 } : undefined
              return day > today
                ? <span key={day} style={place} className={`${look} text-muted`}>{inside}</span>
                : <Link key={day} to={healthAt(day, today)} style={place} aria-label={`${day === today ? 'Today, ' : ''}${formatFullDay(day, today)}${label && `, ${label}`}`} className={`${look} hover:bg-accent-soft`}><span aria-hidden="true" className="contents">{inside}</span></Link>
            })}
          </div>
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted">
            {goals.sleep !== null && <span className="flex items-center gap-2"><span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />Slept {formatLength(goals.sleep)} or more</span>}
            {goals.water !== null && <span className="flex items-center gap-2"><span aria-hidden="true" className="size-1.5 rotate-45 bg-(--water)" />{glasses(goals.water)} or more</span>}
          </p>
        </>
      )}
    </Card>
  )
}
