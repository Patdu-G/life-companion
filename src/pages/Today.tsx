import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { BillRow } from '../components/Bills'
import { CheckRow } from '../components/CheckRow'
import { ChoreRow } from '../components/ChoreRow'
import { GoalProgress } from '../components/GoalProgress'
import { MoodPicker } from '../components/MoodPicker'
import { SlotRow } from '../components/SlotRow'
import { ButtonLink, Card, usePageTitle } from '../components/ui'
import { myChores } from '../lib/chores'
import { billsForToday, formatAmount, moneyNow } from '../lib/money'
import { useFamily, useMe } from '../lib/family'
import { useName } from '../lib/SyncProvider'
import { addDays, dayOf, formatDay, formatShortDay, timeLeft, timeOf, useNow } from '../lib/dates'
import { allGoals, entriesBetween, openDeadlines, saveEntry, scheduleForDay, tasksForToday, tickTask, type DayTask, type GoalWithSteps, type NamedDeadline } from '../lib/db'
import { changeDraft, hasDraft } from '../lib/draft'
import { repeatText } from '../lib/repeats'
import type { MoodId } from '../lib/moods'

function greeting(hour: number) {
  if (hour < 12) return 'Good morning'
  return hour < 18 ? 'Good afternoon' : 'Good evening'
}

export function Today() {
  const now = useNow()
  const today = dayOf(now)
  const name = useName()
  usePageTitle()
  const schedule = useLiveQuery(() => scheduleForDay(today), [today])
  const deadline = useLiveQuery(async () => (await openDeadlines(today)).find((d) => !d.doneOn), [today])
  const tasks = useLiveQuery(() => tasksForToday(today), [today])
  const me = useMe()
  const family = useFamily()
  const chores = useLiveQuery(() => myChores(today, me), [today, me])
  const money = useLiveQuery(() => moneyNow(today), [today])
  const bills = useLiveQuery(() => billsForToday(today), [today])
  const goal = useLiveQuery(async () => (await allGoals()).find((g) => !g.doneOn))
  // Chores with this person's name sit with their own tasks.
  const all = [...(tasks ?? []), ...(chores ?? [])]
  const done = all.filter((t) => t.doneOn).length

  return (
    <>
      <header>
        <p className="text-caption text-muted">{formatDay(today)}</p>
        <h1 className="text-display tracking-tight wrap-anywhere">{greeting(now.getHours())}{name && `, ${name}`}</h1>
      </header>

      {/* Both lists load from the device in a moment, so wait instead of flashing the empty text. */}
      {schedule && (
        <Card>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-heading">Today's schedule</h2>
            <Link to="/calendar" className="flex min-h-11 items-center rounded-control px-1 text-caption font-bold text-accent hover:underline">See what's next</Link>
          </div>
          {schedule.length > 0 ? (
            <ul className="mt-1 grid gap-1">
              {schedule.map((slot) => <SlotRow key={slot.key} slot={slot} now={timeOf(now)} from="/" />)}
            </ul>
          ) : (
            <p className="text-muted">Nothing planned yet. Add a class, a meeting or some rest.</p>
          )}
          <ButtonLink look="secondary" to="/plans/new" state={{ from: '/' }} className="mt-3">Add a plan</ButtonLink>
        </Card>
      )}

      {deadline && <NextDeadline deadline={deadline} today={today} />}

      {tasks && chores && (
        <Card>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-heading">Tasks</h2>
            {all.length > 0 && <p className="text-caption text-muted">{done} of {all.length} done</p>}
          </div>
          {all.length > 0 ? (
            <ul className="mt-1">
              {tasks.map((task) => <TaskRow key={task.id} task={task} today={today} />)}
              {family && chores.map((chore) => <ChoreRow key={chore.id} chore={chore} family={family} today={today} from="/" />)}
            </ul>
          ) : (
            <p className="mt-1 text-muted">What is one thing you want to finish today?</p>
          )}
          <ButtonLink look={all.length ? 'secondary' : 'primary'} to="/tasks/new" className="mt-3">
            {all.length ? 'Add a task' : 'Add your first task'}
          </ButtonLink>
        </Card>
      )}

      <MoodCheckIn key={today} today={today} />

      {(money || !!bills?.length) && (
        <Card>
          {money && (
            <Link to="/money" className="group flex items-center gap-3 rounded-control">
              <span className="min-w-0 flex-1">
                <span className="block text-caption text-muted">What's left</span>
                <span className="block text-heading wrap-anywhere group-hover:underline">{formatAmount(money.left)}</span>
                <span className="block text-caption text-muted">{money.spentToday ? `${formatAmount(money.spentToday)} spent today` : 'Nothing spent today'}</span>
              </span>
              <Icon name="chevron-right" className="size-5 text-muted" />
            </Link>
          )}
          {!!bills?.length && (
            <div className={money ? 'mt-3 border-t border-line pt-3' : ''}>
              <h2 className="text-row font-bold">Bills to pay</h2>
              <ul>{bills.map((bill) => <BillRow key={bill.id} bill={bill} today={today} from="/" />)}</ul>
            </div>
          )}
          <ButtonLink look="secondary" to="/money/new" state={{ from: '/' }} className="mt-3">Add spending</ButtonLink>
        </Card>
      )}

      {goal && <NextGoal goal={goal} />}
    </>
  )
}

/** One tap saves the mood as today's journal entry. Words can be added after. */
function MoodCheckIn({ today }: { today: string }) {
  const entry = useLiveQuery(async () => (await entriesBetween(today, today)).at(0) ?? null, [today])
  if (entry === undefined) return null
  const choose = async (mood: MoodId | null) => {
    // Clearing the mood of an entry with no words leaves nothing, so the entry goes too.
    await saveEntry(today, { mood, deletedAt: mood || entry?.text ? null : new Date().toISOString() })
    changeDraft(`journal:${today}`, { mood })
  }
  const unsaved = hasDraft(`journal:${today}`)
  return (
    <Card>
      <MoodPicker legend="How are you feeling today?" value={entry?.mood ?? null} onChange={choose} />
      <ButtonLink look="secondary" to={`/journal/${today}${entry?.text && !unsaved ? '' : '/edit'}`} state={{ from: '/' }} className="mt-3">
        {unsaved ? 'Continue writing' : entry?.text ? "Open today's journal" : "Write today's journal"}
      </ButtonLink>
    </Card>
  )
}

function NextGoal({ goal }: { goal: GoalWithSteps }) {
  return (
    <Link to={`/goals/${goal.id}`} state={{ from: '/' }} className="group flex items-center gap-3 rounded-card bg-surface p-4">
      <span className="min-w-0 flex-1">
        <span className="block text-caption text-muted">Goal</span>
        <span className="block text-row wrap-anywhere group-hover:underline">{goal.title}</span>
        <GoalProgress goal={goal} />
      </span>
      <Icon name="chevron-right" className="size-5 text-muted" />
    </Link>
  )
}

function TaskRow({ task, today }: { task: DayTask; today: string }) {
  const done = task.doneOn !== null
  const from = task.day === addDays(today, -1) ? 'yesterday' : formatShortDay(task.day)
  const notes = [!done && task.day < today && `Carried over from ${from}`, task.goal && `Goal: ${task.goal}`, task.repeat && repeatText(task.repeat)].filter(Boolean)
  return (
    <CheckRow
      title={task.title}
      note={notes.join('. ') || undefined}
      done={done}
      onToggle={() => tickTask(task.id, done ? null : today)}
      to={`/tasks/${task.id}`}
      from="/"
    />
  )
}

function NextDeadline({ deadline, today }: { deadline: NamedDeadline; today: string }) {
  return (
    <Card>
      <Link to="/school" className="group flex items-center gap-3 rounded-control">
        <span className="grid size-11 shrink-0 place-items-center rounded-control bg-accent-soft text-accent"><Icon name="school" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-caption text-muted">{deadline.day < today ? 'Late deadline' : 'Next deadline'}</span>
          <span className="block text-row wrap-anywhere group-hover:underline">{deadline.title}</span>
        </span>
        <span className="text-caption font-bold text-accent">{timeLeft(deadline.day, today)}</span>
        <Icon name="chevron-right" className="size-5 text-muted" />
      </Link>
    </Card>
  )
}
