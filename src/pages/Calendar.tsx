import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useSearchParams } from 'react-router-dom'
import { AddLink, AddMenu } from '../components/AddButton'
import { Icon } from '../components/Icon'
import { SkyHeader } from '../components/Sky'
import { Card, LinkRow, SectionHead, SmallButton, SmallLink, StepLink } from '../components/ui'
import { addDays, dayOf, formatDay, formatMonth, formatMonthDay, formatShortDay, formatTime, formatTimes, formatWeekday, monthOf, readDay, shortWhen, useNow, weekOf } from '../lib/dates'
import { usePreferences } from '../lib/preferences'
import { repeatText } from '../lib/repeats'
import { allSubjects, itemsByDay, type DayItems } from '../lib/db'

type View = 'week' | 'month'
const LOOK_AHEAD = 14
const FAR_AHEAD = '9999-12-31'

/**
 * Calendar is for planning ahead, so today is only a link to the Today screen.
 * What's on screen lives in the address (view, at, day, later), so coming back from a form lands in the same place.
 */
export function Calendar() {
  const today = dayOf(useNow())
  const [params, setParams] = useSearchParams()
  const view: View = params.get('view') === 'month' ? 'month' : 'week'
  const selected = readDay(params.get('day'))
  const anchor = selected ?? readDay(params.get('at')) ?? today

  const shown = view === 'week' ? weekOf(anchor) : monthOf(anchor)
  const first = shown[0]
  const last = shown[shown.length - 1]
  const isCurrent = first <= today && today <= last
  // This week also lists everything after it, so nothing planned stays out of sight.
  const until = view === 'week' && isCurrent ? FAR_AHEAD : last
  const { hidden } = usePreferences().preferences
  const items = useLiveQuery(() => itemsByDay(first, until, today, last, hidden), [first, last, until, today, hidden])

  const address = (change: { view?: View; at?: string; day?: string }) => {
    const next = new URLSearchParams()
    if ((change.view ?? view) === 'month') next.set('view', 'month')
    if (change.at) next.set('at', change.at)
    if (change.day) next.set('day', change.day)
    return next.size ? `?${next}` : ''
  }
  const from = `/calendar${params.size ? `?${params}` : ''}`

  const other = view === 'week' ? 'month' : 'week'
  const showLater = params.has('later')
  const toggleLater = () => {
    const next = new URLSearchParams(params)
    if (showLater) next.delete('later')
    else next.set('later', '1')
    setParams(next, { replace: true })
  }

  return (
    <>
      <NextUp today={today} />
      <section aria-label={view === 'week' ? 'Week' : 'Month'} className="-mx-1 rounded-card bg-surface p-3 pt-2.5 shadow-[0_0_0_1px_var(--line)]">
        <div className="mb-1 flex flex-wrap items-center">
          <div className="flex min-w-0 items-center">
            <StepLink to={address({ at: addDays(first, -1) })} label={`Previous ${view}`} back />
            <h2 className="text-center text-[1.0625rem] leading-snug font-extrabold" aria-live="polite">
              {view === 'week' ? `${formatMonthDay(first)} to ${first.slice(0, 7) === last.slice(0, 7) ? Number(last.slice(8)) : formatMonthDay(last)}` : formatMonth(first)}
            </h2>
            <StepLink to={address({ at: addDays(last, 1) })} label={`Next ${view}`} />
          </div>
          <span className="ml-auto">
            <SmallButton aria-label={`${other === 'month' ? 'Month' : 'Week'} view`} onClick={() => setParams(address({ view: other, day: selected ?? undefined, at: isCurrent ? undefined : anchor }), { replace: true })}>
              {other === 'month' ? 'Month' : 'Week'}
            </SmallButton>
          </span>
        </div>
        {view === 'month' && (
          <div aria-hidden="true" className="grid grid-cols-7 py-1 text-center text-tab text-muted">
            {weekOf(today).map((day) => <span key={day}>{formatWeekday(day, 'short')}</span>)}
          </div>
        )}
        <div className="grid grid-cols-7 gap-y-0.5">
          {shown.map((day, i) => (
            <DayLink
              key={day}
              day={day}
              to={address({ day })}
              today={today}
              selected={day === selected}
              items={items?.[day]}
              showWeekday={view === 'week'}
              column={i === 0 ? weekOf(day).indexOf(day) + 1 : undefined}
            />
          ))}
        </div>
        {/* In a week the list below says it all. */}
        {view === 'month' && (
          <p className="mt-2 flex flex-wrap items-center gap-2 px-1 text-caption text-muted">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-support" />
            Planned
            <span aria-hidden="true" className="ml-2 size-1.5 rotate-45 bg-accent" />
            Due
          </p>
        )}
        {!isCurrent && (
          <button type="button" className="min-h-11 rounded-control px-1 text-caption font-bold text-accent hover:underline" onClick={() => setParams(address({}), { replace: true })}>
            Back to this {view}
          </button>
        )}
      </section>

      {items && (selected
        ? <SelectedDay day={selected} today={today} items={items[selected]} from={from} all={address({ at: isCurrent ? undefined : selected })} />
        : <DayList days={shown} items={items} today={today} isCurrent={isCurrent} view={view} from={from} showLater={showLater} onLater={toggleLater} />)}
      <Add day={selected && selected > today ? selected : undefined} from={from} />
    </>
  )
}

/** The next thing after today, because Today already answers what's on now. */
function NextUp({ today }: { today: string }) {
  const tomorrow = addDays(today, 1)
  const { hidden } = usePreferences().preferences
  const next = useLiveQuery(async () => {
    const items = await itemsByDay(tomorrow, addDays(today, LOOK_AHEAD), today, undefined, hidden)
    const day = Object.keys(items).sort()[0]
    return day ? { day, ...items[day] } : null
  }, [today, hidden])
  if (!next) return <SkyHeader title="Calendar" big={next === null ? 'All clear' : ' '} text={next === null ? 'Nothing planned in the next two weeks' : undefined} />
  const [slot] = next.schedule
  const due = next.deadlines[0] ?? next.goals[0]
  const text = slot ? `${slot.title}, ${formatTime(slot.start)}` : due ? `${due.title} is due` : next.occasions[0]?.title ?? next.tasks[0]?.title
  return <SkyHeader title="Calendar" big={shortWhen(next.day, today)} text={text} />
}

function DayLink({ day, to, today, selected, items, showWeekday, column }: {
  day: string
  to: string
  today: string
  selected: boolean
  items?: DayItems
  showWeekday: boolean
  column?: number
}) {
  const count = items ? items.schedule.length + items.tasks.length + items.occasions.length : 0
  const due = items ? [...items.deadlines, ...items.goals].filter((d) => !d.doneOn).length : 0
  const look = selected
    ? 'bg-accent text-surface'
    : day === today
      ? 'bg-accent-soft text-accent'
      : `hover:bg-accent-soft ${day < today ? 'text-muted' : 'text-ink'}`
  return (
    <Link
      to={{ search: to }}
      replace
      aria-label={`${day === today ? 'Today, ' : ''}${formatDay(day)}${count ? `, ${count} planned` : ''}${due ? `, ${due} due` : ''}`}
      aria-current={selected ? 'true' : undefined}
      style={column ? { gridColumnStart: column } : undefined}
      className={`flex min-w-0 flex-col items-center justify-center rounded-control transition-colors ${showWeekday ? 'min-h-17' : 'min-h-12'} ${look}`}
    >
      {/* The label says the same in full. */}
      {showWeekday && <span aria-hidden="true" className="text-tab">{formatWeekday(day, 'short')}</span>}
      <span aria-hidden="true" className={showWeekday ? 'text-[length:min(1.0625rem,6.5vw)] leading-normal font-bold' : 'text-date'}>{Number(day.slice(8))}</span>
      <span aria-hidden="true" className="flex h-2 items-center gap-1">
        {count > 0 && <span className={`size-1.5 rounded-full ${selected ? 'bg-surface' : 'bg-support'}`} />}
        {due > 0 && <span className={`size-1.5 rotate-45 ${selected ? 'bg-surface' : 'bg-accent'}`} />}
      </span>
    </Link>
  )
}

function dayTitle(day: string, today: string) {
  if (day === today) return `Today, ${formatDay(day)}`
  if (day === addDays(today, 1)) return `Tomorrow, ${formatDay(day)}`
  if (day === addDays(today, -1)) return `Yesterday, ${formatDay(day)}`
  return formatDay(day)
}

/** Adds to the day that's open, or lets the form ask for the day. */
function Add({ day, from }: { day?: string; from: string }) {
  const on = day ? `?day=${day}` : ''
  return (
    <AddMenu title={day && `Add to ${formatShortDay(day)}`}>
      {() => (
        <>
          <AddLink to={`/plans/new${on}`} from={from} icon="calendar" name="Plan" />
          <AddLink to={`/tasks/new${on}`} from={from} icon="check" name="Task" />
        </>
      )}
    </AddMenu>
  )
}

type Row = { key: string; to?: string; title: string; note?: string; mark?: 'Due' | 'Goal' | 'Done' | 'gift' }

/** One day as rows in the order that matters: what's due, then who to greet, then the day itself. */
function rowsOf(items: DayItems, day: string, today: string): Row[] {
  const notes = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join('. ') || undefined
  return [
    ...items.deadlines.map((d): Row => ({ key: d.id, to: `/school/deadlines/${d.id}`, title: d.title, note: d.subject || undefined, mark: d.doneOn ? 'Done' : 'Due' })),
    ...items.goals.map((g): Row => ({ key: g.id, to: `/goals/${g.id}`, title: g.title, note: g.doneOn ? undefined : 'Finish by this day', mark: g.doneOn ? 'Done' : 'Goal' })),
    ...items.occasions.map((o): Row => ({ key: o.key, to: `/people/${o.personId}`, title: o.title, mark: 'gift' })),
    ...items.schedule.map((slot): Row => ({ key: slot.key, to: slot.to, title: slot.title, note: [formatTimes(slot.start, slot.end), slot.place].filter(Boolean).join(', ') })),
    // Past days only have tasks that were finished, and those can't be changed from here.
    ...items.tasks.map((task): Row => day < today
      ? { key: task.id, title: task.title, note: notes(task.goal && `Goal: ${task.goal}`), mark: 'Done' }
      : { key: task.id, to: `/tasks/${task.id}`, title: task.title, note: notes('Any time', task.goal && `Goal: ${task.goal}`, task.repeat && repeatText(task.repeat)) }),
  ]
}

function Rows({ rows, from }: { rows: Row[]; from: string }) {
  return (
    <ul>
      {rows.map(({ key, to, title, note, mark }) => {
        const look = 'flex min-h-13 flex-wrap items-center gap-x-3 rounded-control py-1.5'
        const words = (
          <>
            <span className="min-w-0 flex-[1_1_8rem]">
              <span className="block text-row wrap-anywhere group-hover:underline">{title}</span>
              {note && <span className="block text-caption text-muted wrap-anywhere">{note}</span>}
            </span>
            {mark === 'gift' ? <Icon name="gift" className="size-5 text-accent" />
              : mark && <span className={`rounded-md px-2 text-[0.8125rem] leading-snug font-bold ${mark === 'Done' ? 'bg-support-soft text-ink' : 'bg-accent text-surface'}`}>{mark}</span>}
          </>
        )
        return <li key={key}>{to ? <Link to={to} state={{ from }} className={`group ${look}`}>{words}</Link> : <div className={look}>{words}</div>}</li>
      })}
    </ul>
  )
}

/** Days one under the other, with the date on the left like a paper planner. */
function Agenda({ days, items, today, from }: { days: string[]; items: Record<string, DayItems>; today: string; from: string }) {
  return (
    <ul className="divide-y divide-line">
      {days.map((day) => (
        <li key={day} className="grid grid-cols-[minmax(3.25rem,auto)_1fr] gap-x-2 py-1.5">
          <h2 className={`pt-2 ${day === addDays(today, 1) ? 'text-accent' : ''}`}>
            <span className="sr-only">{dayTitle(day, today)}</span>
            <span aria-hidden="true" className="block text-tab opacity-90">{formatWeekday(day, 'short')}</span>
            <span aria-hidden="true" className="block text-2xl leading-tight font-extrabold tracking-tight">{Number(day.slice(8))}</span>
            {day.slice(0, 7) !== today.slice(0, 7) && <span aria-hidden="true" className="block text-tab opacity-90">{formatMonthDay(day).split(' ')[0]}</span>}
          </h2>
          <Rows rows={rowsOf(items[day], day, today)} from={from} />
        </li>
      ))}
    </ul>
  )
}

function SelectedDay({ day, today, items, from, all }: { day: string; today: string; items?: DayItems; from: string; all: string }) {
  return (
    <Card>
      <SectionHead title={dayTitle(day, today)}>
        <SmallLink to={{ search: all }} replace aria-label="Show all days">Show all</SmallLink>
      </SectionHead>
      {day === today ? <LinkRow to="/" icon="today" title="Open Today" note="Your plans and tasks are there" />
        : items ? <Rows rows={rowsOf(items, day, today)} from={from} />
          : <p className="mt-1 text-muted">{day < today ? 'Nothing was saved for this day.' : 'Nothing planned. This day is free.'}</p>}
    </Card>
  )
}

function DayList({ days, items, today, isCurrent, view, from, showLater, onLater }: {
  days: string[]
  items: Record<string, DayItems>
  today: string
  isCurrent: boolean
  view: View
  from: string
  showLater: boolean
  onLater: () => void
}) {
  const listed = Object.keys(items).filter((day) => !isCurrent || day > today).sort()
  const last = days[days.length - 1]
  const shown = listed.filter((day) => day <= last)
  const later = listed.filter((day) => day > last)
  const { hidden } = usePreferences().preferences
  const hasClasses = useLiveQuery(async () => !hidden.includes('school') && (await allSubjects()).some((s) => s.classTimes.length > 0), [hidden])
  const free = view === 'week' ? days.filter((day) => day > today && !items[day]) : []
  const laterRows = later.flatMap((day) => rowsOf(items[day], day, today))
  return (
    <div className="grid gap-3">
      {shown.length > 0 && <Agenda days={shown} items={items} today={today} from={from} />}
      {free.length > 0
        ? <p className="text-caption text-muted">Free {isCurrent ? 'this' : 'that'} week: {new Intl.ListFormat('en-US').format(free.map((day) => formatWeekday(day)))}</p>
        : listed.length === 0 && <p className="text-muted">{last < today ? 'Nothing was saved here.' : 'Nothing else planned yet.'}</p>}
      {later.length > 0 && (
        <>
          {/* The next one stays in words, so folding never hides that something is coming. */}
          <button type="button" aria-expanded={showLater} onClick={onLater} className="group flex min-h-15 w-full items-center gap-3 rounded-card bg-accent-soft px-4 py-2.5 text-left">
            <span className="min-w-0 flex-1">
              <span className="block text-row group-hover:underline">{laterRows.length} more after this week</span>
              {(!showLater || hasClasses) && <span className="block text-caption wrap-anywhere">{showLater ? 'Weekly classes are not listed here' : `Next: ${laterRows[0].title}, ${formatShortDay(later[0])}`}</span>}
            </span>
            <Icon name="up" className={`size-6 text-accent ${showLater ? '' : 'rotate-180'}`} />
          </button>
          {showLater && <Agenda days={later} items={items} today={today} from={from} />}
        </>
      )}
    </div>
  )
}
