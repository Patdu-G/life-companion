import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AddButton } from '../components/AddButton'
import { BillRow } from '../components/Bills'
import { Burst, useFinished } from '../components/Burst'
import { CheckRow } from '../components/CheckRow'
import { ChoreRow } from '../components/ChoreRow'
import { GoalProgress } from '../components/GoalProgress'
import { HealthCard } from '../components/HealthCard'
import { Icon, type IconName } from '../components/Icon'
import { MoodGraph } from '../components/MoodGraph'
import { MoodPicker } from '../components/MoodPicker'
import { MoodWeek } from '../components/MoodHills'
import { ReplyRow } from '../components/ReplyRow'
import { MARK, Road, STOP } from '../components/Road'
import { Sky } from '../components/Sky'
import { ShrinkButton, SLIM_ACTION, SlimCard } from '../components/SlimCard'
import { ButtonLink, Pair, Tag, usePageTitle } from '../components/ui'
import { myChores } from '../lib/chores'
import { billsForToday, formatAmount, moneyNow } from '../lib/money'
import { MODULES, type ModuleId } from '../lib/modules'
import { useFamily, useMe } from '../lib/family'
import { useName } from '../lib/SyncProvider'
import { addDays, dayOf, formatDay, formatShortDay, formatTime, timeLeft, timeOf, useNow } from '../lib/dates'
import { allGoals, changeDeadline, entriesBetween, openDeadlines, saveEntry, scheduleForDay, tasksForToday, tickTask, type DayTask, type NamedDeadline, type Slot } from '../lib/db'
import { changeDraft, hasDraft } from '../lib/draft'
import { arrangeDay } from '../lib/road'
import { repeatText } from '../lib/repeats'
import { moodOf, type MoodId } from '../lib/moods'
import { inDays, occasionsForToday, repliesNow, type Occasion } from '../lib/people'
import { useShows } from '../lib/preferences'

function greeting(hour: number) {
  if (hour < 12) return 'Good morning'
  return hour < 18 ? 'Good afternoon' : 'Good evening'
}

export function Today() {
  const now = useNow()
  const today = dayOf(now)
  const name = useName()
  usePageTitle()
  const deadline = useLiveQuery(async () => (await openDeadlines(today)).find((d) => !d.doneOn && d.day > today), [today])
  const money = useLiveQuery(() => moneyNow(today), [today])
  const goal = useLiveQuery(async () => (await allGoals()).find((g) => !g.doneOn))
  const occasions = useLiveQuery(() => occasionsForToday(today), [today])
  const shows = useShows()
  const soon = shows('people') ? (occasions?.soon.slice(0, 3) ?? []) : []
  const glance = { deadline: shows('school') && deadline, money: shows('money') && money, goal: shows('goals') && goal }

  return (
    <>
      <Sky className="min-h-[318px] pb-[165px]">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <p className="text-row font-bold">{formatDay(today)}</p>
          <Link to="/search" state={{ from: '/' }} className="flex min-h-11 items-center gap-2 rounded-control bg-surface px-3.5 text-caption font-bold text-ink hover:underline lg:hidden">
            <Icon name="search" className="size-5" />
            Search
          </Link>
        </div>
        <h1 className="mt-1 max-w-[17rem] text-display tracking-tight wrap-anywhere">{greeting(now.getHours())}{name && `, ${name}`}</h1>
      </Sky>

      <Day key={today} today={today} now={timeOf(now)} />
      {shows('journal') && <MoodCheckIn key={`mood ${today}`} today={today} />}
      {shows('health') && <HealthCard today={today} />}

      {(soon.length > 0 || glance.deadline || glance.money || glance.goal) && (
        <section aria-labelledby="coming">
          <h2 id="coming" className="text-heading">At a glance</h2>
          {soon.map((o) => <Peek key={o.key} area="people" icon="gift" to={`/people/${o.personId}`} label={o.label === 'Birthday' ? 'Birthday' : 'Coming up'} title={o.title} aside={inDays(o.day, today)} />)}
          {glance.deadline && <Peek area="school" to="/school" label="Next deadline" title={glance.deadline.title} aside={timeLeft(glance.deadline.day, today)} />}
          {glance.money && <Peek area="money" to="/money" label="What's left" title={formatAmount(glance.money.left)} note={glance.money.spentToday ? `${formatAmount(glance.money.spentToday)} spent today` : 'Nothing spent today'} />}
          {glance.goal && <Peek area="goals" to={`/goals/${glance.goal.id}`} label="Goal" title={glance.goal.title}><GoalProgress goal={glance.goal} /></Peek>}
        </section>
      )}
      <AddButton today={today} />
    </>
  )
}

type Loose = { id: string; done: boolean; row: ReactNode }

/** Everything for today on one road: what has a time in its place, and the rest in the gaps. */
function Day({ today, now }: { today: string; now: string }) {
  const me = useMe()
  const family = useFamily()
  const shows = useShows()
  const school = shows('school')
  const schedule = useLiveQuery(() => scheduleForDay(today, school), [today, school])
  const deadlines = useLiveQuery(async () => (await openDeadlines(today)).filter((d) => d.day <= today), [today])
  const tasks = useLiveQuery(() => tasksForToday(today), [today])
  const chores = useLiveQuery(() => myChores(today, me), [today, me])
  const bills = useLiveQuery(() => billsForToday(today), [today])
  const replies = useLiveQuery(() => repliesNow(today), [today])
  const occasions = useLiveQuery(() => occasionsForToday(today), [today])
  const [behind, setBehind] = useState<ReadonlySet<string>>()
  const [unfolded, setUnfolded] = useState(false)

  // All of it loads from the device in a moment, so wait instead of flashing an empty day.
  const ready = schedule && deadlines && tasks && chores && bills && replies && occasions
  const loose: Loose[] = !ready ? [] : [
    ...(school ? deadlines : []).map((d) => ({ id: d.id, done: !!d.doneOn, row: <DeadlineRow key={d.id} deadline={d} today={today} /> })),
    ...tasks.map((t) => ({ id: t.id, done: !!t.doneOn, row: <TaskRow key={t.id} task={t} today={today} /> })),
    // Chores with this person's name sit with their own tasks.
    ...(family && shows('home') ? chores.map((c) => ({ id: c.id, done: !!c.doneOn, row: <ChoreRow key={c.id} chore={c} family={family} today={today} from="/" /> })) : []),
    ...(shows('people') ? replies : []).map((p) => ({ id: p.id, done: !!p.repliedOn, row: <ReplyRow key={p.id} person={p} today={today} from="/" /> })),
    ...(shows('money') ? bills : []).map((b) => ({ id: b.id, done: !!b.doneOn, row: <BillRow key={b.id} bill={b} today={today} from="/" /> })),
  ]
  const done = loose.filter((item) => item.done).length
  const allDone = loose.length > 0 && done === loose.length
  if (ready && !behind) setBehind(new Set(loose.filter((item) => item.done).map((item) => item.id)))
  if (!ready || !behind) return <div className="min-h-96" />

  const days = shows('people') ? occasions.today : []
  const stops = arrangeDay(schedule, loose, now, behind)
  // What is over folds into one stop. A single one isn't worth folding.
  const isOver = (stop: (typeof stops)[number]) => (stop.type === 'slot' && stop.when === 'past') || (stop.type === 'loose' && behind.has(stop.item.id))
  const over = stops.filter(isOver).length
  const folds = over > 1
  return (
    <section aria-label="Your day">
      <Road>
        {days.map((o) => <OccasionStop key={o.key} occasion={o} />)}
        {folds && <FoldStop count={over} open={unfolded} onToggle={() => setUnfolded(!unfolded)} />}
        {stops.filter((stop) => !folds || unfolded || !isOver(stop)).map((stop) =>
          stop.type === 'loose' ? stop.item.row
            : stop.type === 'slot' ? <SlotStop key={stop.slot.key} slot={stop.slot} when={stop.when} />
              : <SunStop key="sun" now={now} empty={!schedule.length && !loose.length && !days.length} />)}
        <DayEnd done={done} all={loose.length} allDone={allDone} calendar={shows('calendar')} />
      </Road>
    </section>
  )
}

/** Everything earlier today in one stop, so the road starts at now. */
function FoldStop({ count, open, onToggle }: { count: number; open: boolean; onToggle: () => void }) {
  return (
    <li className={`flex min-h-13 items-center ${STOP}`}>
      <span aria-hidden="true" className={MARK}><span className="block size-5 rounded-full border-4 border-page bg-control" /></span>
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-11 items-center gap-1 rounded-control text-caption font-bold text-accent hover:underline">
        {open ? "Hide what's behind you" : `${count} behind you`}
        <Icon name="up" className={`size-5 ${open ? '' : 'rotate-180'}`} />
      </button>
    </li>
  )
}

/** A birthday or another yearly day. It comes first on the road, because there's nothing to tick or be late for. */
function OccasionStop({ occasion }: { occasion: Occasion }) {
  return (
    <li>
      <Link to={`/people/${occasion.personId}`} state={{ from: '/' }} className={`group flex min-h-15 items-center py-1 ${STOP}`}>
        <span data-area="people" aria-hidden="true" className={`${MARK} grid size-10 place-items-center rounded-full border-3 border-page bg-accent text-surface`}><Icon name="gift" className="size-5" /></span>
        <span className="min-w-0 flex-1 py-1">
          <span className="block text-row wrap-anywhere"><span className="font-bold group-hover:underline">{occasion.title}</span><Tag area="people" /></span>
          <span className="block text-caption text-muted">Today</span>
        </span>
      </Link>
    </li>
  )
}

const areaOf = (slot: Slot) => (slot.to.startsWith('/school') ? 'school' : undefined)

/** A plan or class on the road. The one happening now has the sun on it. */
function SlotStop({ slot, when }: { slot: Slot; when: 'past' | 'now' | 'later' }) {
  const area = areaOf(slot)
  const place = slot.place && `, ${slot.place}`
  return (
    <li>
      <Link to={slot.to} state={{ from: '/' }} className={`group flex min-h-15 items-center py-1 ${STOP}`}>
        <span data-area={area} aria-hidden="true" className={MARK}>
          {when === 'now' ? <Sun /> : <span className={`block size-5 rounded-full border-4 border-page ${when === 'past' ? 'bg-control' : 'bg-accent'}`} />}
        </span>
        {when === 'now' ? (
          <span data-area={area} className="-ml-1 min-w-0 flex-1 rounded-2xl bg-accent px-4 py-2.5 text-surface">
            <span className="block text-row font-bold wrap-anywhere group-hover:underline">{slot.title}</span>
            <span className="block text-caption wrap-anywhere">Now, until {formatTime(slot.end)}{place}</span>
          </span>
        ) : (
          <span className="min-w-0 flex-1 py-1">
            <span className="block text-row wrap-anywhere">
              <span className={`group-hover:underline ${when === 'past' ? 'text-muted' : ''}`}>{slot.title}</span>
              {area && <Tag area={area} />}
            </span>
            <span className="block text-caption text-muted wrap-anywhere">
              {when === 'past' ? `Ended ${formatTime(slot.end)}` : `${formatTime(slot.start)}, until ${formatTime(slot.end)}${place}`}
            </span>
          </span>
        )}
      </Link>
    </li>
  )
}

function Sun() {
  return (
    <span className="grid size-11 place-items-center">
      <span className="sun-glow col-start-1 row-start-1 size-10 rounded-full bg-(--m5) opacity-50" />
      <span className="col-start-1 row-start-1 size-7 rounded-full border-3 border-page bg-(--m5)" />
    </span>
  )
}

function SunStop({ now, empty }: { now: string; empty: boolean }) {
  return (
    <li className={`flex min-h-14 items-center ${STOP}`}>
      <span aria-hidden="true" className={MARK}><Sun /></span>
      <span className="min-w-0 flex-1 py-2">
        <span className="block text-row">{empty ? 'Your day is open' : 'You are here'}</span>
        <span className="block text-caption text-muted">{empty ? 'What is one thing you want to finish today?' : `Now, ${formatTime(now)}`}</span>
      </span>
    </li>
  )
}

/** The end of the road, with a small celebration once everything is ticked. */
function DayEnd({ done, all, allDone, calendar }: { done: number; all: number; allDone: boolean; calendar: boolean }) {
  const finished = useFinished(allDone)
  return (
    <li className={`flex min-h-16 items-center ${STOP}`}>
      <span aria-hidden="true" className={`${MARK} grid size-10 place-items-center rounded-full border-3 border-page ${allDone ? 'bg-(--m5) text-(--on-mood)' : 'bg-support text-surface'}`}>
        <Icon key={finished} name={allDone ? 'star' : 'flag'} className={`size-5 ${finished ? 'pop' : ''}`} />
        <Burst count={finished} />
      </span>
      <span className="min-w-0 flex-1 py-2">
        {all > 0 && <span role="status" className="block text-row">{allDone ? 'All done. Enjoy the rest of your day.' : `${done} of ${all} done`}</span>}
        {calendar && <Link to="/calendar" className="inline-flex min-h-11 items-center text-caption font-bold text-accent hover:underline">See what's next</Link>}
      </span>
    </li>
  )
}

/** One line about another part of the app, in that part's color. */
function Peek({ area, icon = MODULES.find((m) => m.id === area)!.icon, to, label, title, note, aside, children }: { area: ModuleId; icon?: IconName; to: string; label: string; title: string; note?: string; aside?: string; children?: ReactNode }) {
  return (
    <Link data-area={area} to={to} state={{ from: '/' }} className="group flex items-center gap-[12px] border-b border-line py-3">
      <span className="grid size-[min(2.75rem,52px)] shrink-0 place-items-center rounded-control bg-accent text-surface"><Icon name={icon} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-caption text-muted">{label}</span>
        <span className="block text-row wrap-anywhere group-hover:underline">{title}</span>
        {aside && <span className="block text-caption font-bold text-accent">{aside}</span>}
        {note && <span className="block text-caption text-muted">{note}</span>}
        {children}
      </span>
      <Icon name="chevron-right" className="size-5 text-muted" />
    </Link>
  )
}

function DeadlineRow({ deadline, today }: { deadline: NamedDeadline; today: string }) {
  return (
    <CheckRow
      title={deadline.title}
      area="school"
      note={[deadline.doneOn ? 'Done' : timeLeft(deadline.day, today), deadline.subject].filter(Boolean).join('. ')}
      done={!!deadline.doneOn}
      onToggle={() => changeDeadline(deadline.id, { doneOn: deadline.doneOn ? null : today })}
      to={`/school/deadlines/${deadline.id}`}
      from="/"
    />
  )
}

/** One tap saves the mood as today's journal entry, and the card shrinks to a line. Open again, it shows the last two weeks. */
function MoodCheckIn({ today }: { today: string }) {
  const entries = useLiveQuery(() => entriesBetween(addDays(today, -13), today), [today])
  const [open, setOpen] = useState(false)
  const [touched, setTouched] = useState(false)
  if (!entries) return null
  const entry = entries.find((e) => e.day === today)
  const show = (next: boolean) => {
    setOpen(next)
    setTouched(true)
  }
  const choose = async (mood: MoodId | null) => {
    show(false)
    // Clearing the mood of an entry with no words leaves nothing, so the entry goes too.
    await saveEntry(today, { mood, deletedAt: mood || entry?.text ? null : new Date().toISOString() })
    changeDraft(`journal:${today}`, { mood })
  }
  const unsaved = hasDraft(`journal:${today}`)
  const mood = moodOf(entry?.mood ?? null)
  const writing = `/journal/${today}${entry?.text && !unsaved ? '' : '/edit'}`
  if (mood && !open) return (
    <SlimCard
      area="journal"
      name="Mood"
      picture={<span className={`grid size-full place-items-center ${mood.id === 1 ? 'text-(--on-low)' : 'text-(--on-mood)'}`} style={{ background: `var(--m${mood.id})` }}><Icon name={mood.icon} /></span>}
      title={mood.feeling}
      note={unsaved ? 'Words waiting to be saved' : entry?.text ? 'You wrote about today' : 'Tap to open it again'}
      onOpen={() => show(true)}
      focus={touched}
    >
      <Link to={writing} state={{ from: '/' }} className={SLIM_ACTION}>{unsaved ? 'Continue' : entry?.text ? 'Read' : 'Write'}</Link>
    </SlimCard>
  )
  return (
    <section data-area="journal" className="-mx-2 rounded-[1.625rem] bg-surface p-4 text-ink shadow-[0_0_0_1px_var(--line)]">
      {mood && <div className="float-right"><ShrinkButton onClick={() => show(false)} /></div>}
      <MoodPicker legend="How are you feeling today?" value={entry?.mood ?? null} onChange={choose} />
      {mood
        ? <div className="mt-4"><MoodGraph first={addDays(today, -13)} last={today} entries={entries} title="Your last two weeks" /></div>
        : <MoodWeek today={today} entries={entries} />}
      <Pair className="mt-4">
        <ButtonLink to={writing} state={{ from: '/' }}>
          {unsaved ? 'Continue writing' : entry?.text ? "Open today's journal" : 'Write about it'}
        </ButtonLink>
        <ButtonLink look="secondary" icon="chart" to="/journal/moods" state={{ from: '/' }}>Mood graph</ButtonLink>
      </Pair>
    </section>
  )
}

function TaskRow({ task, today }: { task: DayTask; today: string }) {
  const done = task.doneOn !== null
  const from = task.day === addDays(today, -1) ? 'yesterday' : formatShortDay(task.day)
  const notes = [!done && task.day < today && `Carried over from ${from}`, task.goal && `Goal: ${task.goal}`, task.repeat && repeatText(task.repeat)].filter(Boolean)
  return (
    <CheckRow
      title={task.title}
      note={notes.join('. ') || (done ? 'Done' : 'Any time')}
      done={done}
      onToggle={() => tickTask(task.id, done ? null : today)}
      to={`/tasks/${task.id}`}
      from="/"
    />
  )
}
