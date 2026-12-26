import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Bills } from '../components/Bills'
import { Icon } from '../components/Icon'
import { MoneyRow } from '../components/MoneyRow'
import { SkyHeader } from '../components/Sky'
import { Button, ButtonLink, Card, Meter, Pair, StepLink } from '../components/ui'
import { addDays, dayOf, finishText, formatFullDay, formatMonth, monthOf, readDay, useNow } from '../lib/dates'
import type { Money as Entry } from '../lib/db'
import { categoryIcon, categoryName, formatAmount, isSavings, limitsNow, moneyBetween, moneyNow, savingsGoals, type SavingsWithMoney } from '../lib/money'

export function Money() {
  const today = dayOf(useNow())
  const now = useLiveQuery(() => moneyNow(today), [today])
  const goals = useLiveQuery(savingsGoals)
  return (
    <>
      <SkyHeader title="Money" big={now === undefined ? ' ' : now ? formatAmount(now.left) : undefined} text={now && <>What's left{now.saved > 0 && <span className="mt-0.5 block text-caption font-semibold">Plus {formatAmount(now.saved)} in savings</span>}</>} />
      {now === null && (
        <Card>
          <h2 className="text-heading">How much do you have now?</h2>
          <p className="mt-1 text-muted">Start with that. Then add what you spend and what comes in, and you'll always see what's left. Only you can see this.</p>
          <ButtonLink to="/money/new?kind=in&category=start" className="mt-3">Add what I have now</ButtonLink>
          <ButtonLink to="/money/new" look="quiet">Start with something I bought</ButtonLink>
        </Card>
      )}
      {now && (
        <Card>
          {now.left < 0 && <p className="mb-3 text-muted">You've spent more than you added. If some money is missing here, add it as money in.</p>}
          <Pair>
            <ButtonLink to="/money/new">Add spending</ButtonLink>
            <ButtonLink to="/money/new?kind=in" look="secondary">Add money in</ButtonLink>
          </Pair>
        </Card>
      )}
      {now !== undefined && goals && (
        <>
          <Bills />
          {now && <Month today={today} goals={goals} />}
          <SavingsList goals={goals} today={today} />
        </>
      )}
    </>
  )
}

function SavingsList({ goals, today }: { goals: SavingsWithMoney[]; today: string }) {
  return (
    <Card>
      <h2 className="text-heading">Savings goals</h2>
      {goals.length === 0 && <p className="mt-1 text-muted">Saving up for something? Set money aside here, so it isn't counted in what's left.</p>}
      <ul>
        {goals.map((goal) => (
          <li key={goal.id}>
            <Link to={`/money/savings/${goal.id}`} className="group flex min-h-13 items-center gap-3 rounded-control py-2">
              <span className="min-w-0 flex-1">
                <span className="block text-row wrap-anywhere group-hover:underline">{goal.title}</span>
                <span className="mb-1.5 block text-caption text-muted">
                  {goal.doneOn ? `Bought ${formatFullDay(goal.doneOn, today)}` : `${formatAmount(goal.saved)} of ${formatAmount(goal.target)}${goal.finishBy ? `. ${finishText(goal.finishBy, today)}` : ''}`}
                </span>
                {!goal.doneOn && <Meter part={Math.min(goal.saved, goal.target)} whole={goal.target} />}
              </span>
              <Icon name="chevron-right" className="size-5 shrink-0 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
      <ButtonLink icon="plus" to="/money/savings/new" look="secondary" className="mt-3">Add a savings goal</ButtonLink>
    </Card>
  )
}

/** How many entries a month shows at first. */
const FEW = 5

function Month({ today, goals }: { today: string; goals: SavingsWithMoney[] }) {
  const asked = readDay(`${useSearchParams()[0].get('month')}-01`)
  const days = monthOf(asked && asked <= today ? asked : today)
  const first = days[0]
  const last = days[days.length - 1]
  const month = useLiveQuery(() => moneyBetween(first, last), [first, last])
  const saved = useLiveQuery(limitsNow)
  const [all, setAll] = useState('')
  if (!month || !saved) return null
  // The newest few are enough most of the time. Choosing to see all counts for that month only.
  const count = month.days.reduce((sum, { rows }) => sum + rows.length, 0)
  let room = all === first ? count : FEW
  const listed = month.days.flatMap(({ day, rows }) => {
    const some = rows.slice(0, room)
    room -= some.length
    return some.length ? [{ day, rows: some }] : []
  })
  // Limits are for the month going on now, so earlier months only show what was spent.
  const isNow = last >= today
  const limits = isNow ? saved : {}
  const where = [...new Set([...Object.keys(month.spent), ...Object.keys(limits)])]
    .map((id) => ({ id, spent: month.spent[id] ?? 0, limit: limits[id] }))
    .sort((a, b) => b.spent - a.spent)
  return (
    <>
      <div className="mt-2 flex items-center justify-between gap-2">
        <h2 className="text-heading">{formatMonth(first)}</h2>
        <div className="flex">
          <StepLink back to={`?month=${addDays(first, -1).slice(0, 7)}`} label="Month before" />
          {last < today && <StepLink to={`?month=${addDays(last, 1).slice(0, 7)}`} label="Month after" />}
        </div>
      </div>
      {month.days.length > 0 && (
        <Card>
          <div className="grid gap-4">
            {listed.map(({ day, rows }) => (
              <div key={day}>
                <h3 className="text-caption font-semibold text-muted">{day === today ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : formatFullDay(day, today)}</h3>
                <ul>{rows.map((row) => <MoneyRow key={row.id} row={row} from={`/money?month=${first.slice(0, 7)}`} title={savingsTitle(row, goals)} />)}</ul>
              </div>
            ))}
          </div>
          {count > FEW && all !== first && <Button look="quiet" onClick={() => setAll(first)}>Show all {count}</Button>}
        </Card>
      )}
      <Card>
        {month.days.length === 0 ? <p className="text-muted">Nothing added for this month.</p> : (
          <dl className="grid gap-2">
            <Total name="Money in" amount={month.in} />
            <Total name="Spent" amount={month.out} />
            {month.saved !== 0 && <Total name={month.saved > 0 ? 'Put into savings' : 'Taken from savings'} amount={Math.abs(month.saved)} />}
          </dl>
        )}
        {where.length > 0 && (
          <>
            <h3 className="mt-4 border-t border-line pt-4 text-row font-bold">Where it went</h3>
            <ul className="mt-1 *:py-3">{where.map((row) => <Spent key={row.id} {...row} />)}</ul>
          </>
        )}
        {isNow && <ButtonLink to="/money/limits" look="quiet" className="mt-2 -mb-2">{Object.keys(limits).length ? 'Change monthly limits' : 'Set monthly limits'}</ButtonLink>}
      </Card>
    </>
  )
}

function savingsTitle(row: Entry, goals: SavingsWithMoney[]) {
  if (!isSavings(row)) return undefined
  const goal = goals.find((g) => g.id === row.forId)?.title ?? 'a savings goal'
  return row.kind === 'out' ? `Saved for ${goal}` : `Taken from ${goal}`
}

function Total({ name, amount }: { name: string; amount: number }) {
  return (
    <div className="flex justify-between gap-4 text-row">
      <dt className="text-muted">{name}</dt>
      <dd className="text-right wrap-anywhere">{formatAmount(amount)}</dd>
    </div>
  )
}

function Spent({ id, spent, limit }: { id: string; spent: number; limit?: number }) {
  return (
    <li>
      <p className="flex flex-wrap justify-between gap-x-4 text-row">
        <span className="flex min-w-0 items-center gap-2.5"><Icon name={categoryIcon(id)} className="size-5 text-accent" />{categoryName('out', id)}</span>
        <span className="text-right wrap-anywhere">{formatAmount(spent)}{limit ? ` of ${formatAmount(limit)}` : ''}</span>
      </p>
      {limit !== undefined && (
        <>
          <span className="mt-1.5 block"><Meter part={spent} whole={limit} /></span>
          <p className={`mt-1 text-caption ${spent > limit ? 'font-semibold text-late' : 'text-muted'}`}>
            {spent > limit ? `${formatAmount(spent - limit)} over the limit` : `${formatAmount(limit - spent)} left`}
          </p>
        </>
      )}
    </li>
  )
}
