import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { SkyHeader } from '../components/Sky'
import { SlotRow } from '../components/SlotRow'
import { Button, ButtonLink, Card, LinkRow, Pair, Segmented, StepLink } from '../components/ui'
import { addDays, dayOf, formatDay, formatMonth, formatMonthDay, formatWeekday, formatTime, monthOf, readDay, shortWhen, useNow, weekOf } from '../lib/dates'
import { usePreferences } from '../lib/preferences'
import { repeatText } from '../lib/repeats'
import { allSubjects, itemsByDay, type DayItems } from '../lib/db'

type View = 'week' | 'month'
const VIEWS: { id: View; name: string }[] = [
  { id: 'week', name: 'Week' },
  { id: 'month', name: 'Month' },
]
const LOOK_AHEAD = 14
const FAR_AHEAD = '9999-12-31'

/**
 * Calendar is for planning ahead, so today is only a link to the Today screen.
 * What's on screen lives in the address (view, at, day), so coming back from a form lands in the same place.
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

  return (
    <>
      <NextUp today={today} />
      <Segmented
        name="view"
        legend={<legend className="sr-only">View</legend>}
        options={VIEWS}
        value={view}
        onChange={(next) => setParams(address({ view: next, day: selected ?? undefined, at: isCurrent ? undefined : anchor }), { replace: true })}
      />

      <section aria-label={view === 'week' ? 'Week' : 'Month'} className="rounded-card bg-surface p-3 shadow-[0_0_0_1px_var(--line)]">
        <div className="mb-1 flex items-center justify-between">
          <StepLink to={address({ at: addDays(first, -1) })} label={`Previous ${view}`} back />
          <h2 className="text-center text-heading" aria-live="polite">
            {view === 'week' ? `${formatMonthDay(first)} to ${formatMonthDay(last)}` : formatMonth(first)}
          </h2>
          <StepLink to={address({ at: addDays(last, 1) })} label={`Next ${view}`} />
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
        <p className="mt-2 flex flex-wrap items-center gap-2 px-1 text-caption text-muted">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-support" />
          Something planned
          <span aria-hidden="true" className="ml-2 size-1.5 rotate-45 bg-accent" />
          Something due
        </p>
        {!isCurrent && (
          <Button look="quiet" className="mt-1" onClick={() => setParams(address({}), { replace: true })}>
            Back to this {view}
          </Button>
        )}
      </section>

      {items && (selected
        ? <SelectedDay day={selected} today={today} items={items[selected]} from={from} all={address({ at: isCurrent ? undefined : selected })} />
        : <DayList days={shown} items={items} today={today} isCurrent={isCurrent} view={view} from={from} />)}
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
      className={`flex min-w-0 flex-col items-center justify-center rounded-control transition-colors ${showWeekday ? 'min-h-19' : 'min-h-12'} ${look}`}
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
  if (day === addDays(today, 1)) return `Tomorrow, ${formatDay(day)}`
  if (day === addDays(today, -1)) return `Yesterday, ${formatDay(day)}`
  return formatDay(day)
}

function Items({ items, day, today, from }: { items: DayItems; day: string; today: string; from: string }) {
  return (
    <ul className="mt-1 grid gap-1">
      {items.deadlines.map((d) => (
        <li key={d.id}>
          <Link to={`/school/deadlines/${d.id}`} state={{ from }} className="group flex min-h-14 flex-wrap items-center gap-x-3 rounded-control px-3 py-2">
            <span className={`w-18 shrink-0 text-caption font-bold ${d.doneOn ? 'text-muted' : 'text-accent'}`}>{d.doneOn ? 'Done' : 'Due'}</span>
            <span className="min-w-0 flex-[1_1_8rem]">
              <span className="block text-row wrap-anywhere group-hover:underline">{d.title}</span>
              {d.subject && <span className="block text-caption text-muted wrap-anywhere">{d.subject}</span>}
            </span>
          </Link>
        </li>
      ))}
      {items.goals.map((g) => (
        <li key={g.id}>
          <Link to={`/goals/${g.id}`} state={{ from }} className="group flex min-h-14 flex-wrap items-center gap-x-3 rounded-control px-3 py-2">
            <span className={`w-18 shrink-0 text-caption font-bold ${g.doneOn ? 'text-muted' : 'text-accent'}`}>{g.doneOn ? 'Done' : 'Goal'}</span>
            <span className="min-w-0 flex-[1_1_8rem]">
              <span className="block text-row wrap-anywhere group-hover:underline">{g.title}</span>
              {!g.doneOn && <span className="block text-caption text-muted">Finish by this day</span>}
            </span>
          </Link>
        </li>
      ))}
      {items.occasions.map((o) => (
        <li key={o.key}>
          <Link to={`/people/${o.personId}`} state={{ from }} className="group flex min-h-14 flex-wrap items-center gap-x-3 rounded-control px-3 py-2">
            <span className="w-18 shrink-0 text-caption font-bold text-accent"><Icon name="gift" className="size-5" /></span>
            <span className="min-w-0 flex-[1_1_8rem] text-row wrap-anywhere group-hover:underline">{o.title}</span>
          </Link>
        </li>
      ))}
      {items.schedule.map((slot) => <SlotRow key={slot.key} slot={slot} from={from} />)}
      {items.tasks.map((task) => {
        const row = (
          <>
            <span className="w-18 shrink-0 text-caption font-semibold text-muted">{day < today ? 'Done' : 'Any time'}</span>
            <span className="min-w-0 flex-[1_1_8rem]">
              <span className="block text-row wrap-anywhere group-hover:underline">{task.title}</span>
              {task.goal && <span className="block text-caption text-muted wrap-anywhere">Goal: {task.goal}</span>}
              {task.repeat && <span className="block text-caption text-muted wrap-anywhere">{repeatText(task.repeat)}</span>}
            </span>
          </>
        )
        const look = 'flex min-h-13 flex-wrap items-center gap-x-3 rounded-control px-3 py-2'
        return (
          <li key={task.id}>
            {day < today
              ? <div className={look}>{row}</div>
              : <Link to={`/tasks/${task.id}`} state={{ from }} className={`group ${look}`}>{row}</Link>}
          </li>
        )
      })}
    </ul>
  )
}

function TodayRow() {
  return (
    <Card>
      <LinkRow to="/" icon="today" title="Today" note="Open your plans and tasks" />
    </Card>
  )
}

function SelectedDay({ day, today, items, from, all }: { day: string; today: string; items?: DayItems; from: string; all: string }) {
  return (
    <>
      {day === today ? (
        <TodayRow />
      ) : (
        <Card>
          <h2 className="text-heading">{dayTitle(day, today)}</h2>
          {items
            ? <Items items={items} day={day} today={today} from={from} />
            : <p className="mt-1 text-muted">{day < today ? 'Nothing was saved for this day.' : 'Nothing planned. This day is free.'}</p>}
        </Card>
      )}
      <div className="grid gap-2">
        {day > today && (
          <Pair>
            <ButtonLink icon="plus" to={`/plans/new?day=${day}`} state={{ from }}>Add a plan</ButtonLink>
            <ButtonLink icon="plus" look="secondary" to={`/tasks/new?day=${day}`} state={{ from }}>Add a task</ButtonLink>
          </Pair>
        )}
        <ButtonLink look="quiet" to={{ search: all }} replace>Show all days</ButtonLink>
      </div>
    </>
  )
}

function DayList({ days, items, today, isCurrent, view, from }: {
  days: string[]
  items: Record<string, DayItems>
  today: string
  isCurrent: boolean
  view: View
  from: string
}) {
  const listed = Object.keys(items).filter((day) => !isCurrent || day > today).sort()
  const last = days[days.length - 1]
  const card = (day: string) => (
    <Card key={day}>
      <h2 className="text-heading">{dayTitle(day, today)}</h2>
      <Items items={items[day]} day={day} today={today} from={from} />
    </Card>
  )
  const later = listed.filter((day) => day > last)
  const { hidden } = usePreferences().preferences
  const hasClasses = useLiveQuery(async () => !hidden.includes('school') && (await allSubjects()).some((s) => s.classTimes.length > 0), [hidden])
  const free = view === 'week' ? days.filter((day) => day > today && !items[day]) : []
  return (
    <>
      {isCurrent && <TodayRow />}
      {listed.filter((day) => day <= last).map(card)}
      {free.length > 0 ? (
        <Card>
          <h2 className="text-heading">Free days {isCurrent ? 'this' : 'that'} week</h2>
          <p className="mt-1 text-muted">{new Intl.ListFormat('en-US').format(free.map((day) => formatWeekday(day)))}</p>
        </Card>
      ) : listed.length === 0 && (
        <Card>
          <p className="text-muted">{last < today ? 'Nothing was saved here.' : 'Nothing else planned yet.'}</p>
        </Card>
      )}
      {later.length > 0 && (
        <>
          <p className="mt-2 text-caption font-semibold text-muted">After this week{hasClasses && '. Weekly classes are not listed here.'}</p>
          {later.map(card)}
        </>
      )}
      {/* Pinned just above the tab bar so it's reachable however long the list gets. */}
      <div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] -mx-[min(1.25rem,20px)] bg-page px-[min(1.25rem,20px)] py-3 lg:bottom-0">
        <ButtonLink icon="plus" to="/plans/new" state={{ from }}>Add a plan</ButtonLink>
      </div>
    </>
  )
}
