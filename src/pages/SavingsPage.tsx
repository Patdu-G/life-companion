import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useParams } from 'react-router-dom'
import { MoneyRow } from '../components/MoneyRow'
import { useToast } from '../components/Toast'
import { Button, ButtonLink, Card, Field, Meter, PageHeader } from '../components/ui'
import { backTo } from '../lib/back'
import { dayOf, finishText, formatFullDay, useNow } from '../lib/dates'
import { amountError, buyWithSavings, formatAmount, moneyNow, moveSavings, readAmount, savingsGoals, type SavingsWithMoney } from '../lib/money'

export function SavingsPage() {
  const { id } = useParams()
  const today = dayOf(useNow())
  const from: string = useLocation().state?.from ?? '/money'
  const goal = useLiveQuery(async () => (await savingsGoals()).find((g) => g.id === id) ?? null, [id])
  const now = useLiveQuery(() => moneyNow(today), [today])
  if (goal === null) return <Navigate to="/money" replace />
  if (!goal || now === undefined) return null
  const { saved, target, doneOn, moves } = goal
  return (
    <>
      <PageHeader title={goal.title} back={backTo(from)} />
      <Card>
        {doneOn ? (
          <p className="text-row">Bought on {formatFullDay(doneOn, today)}. Well done.</p>
        ) : (
          <>
            <p className="text-display tracking-tight wrap-anywhere">{formatAmount(saved)}</p>
            <p className="mb-3 text-muted">saved of {formatAmount(target)}</p>
            <Meter part={Math.min(saved, target)} whole={target} />
            <p className="mt-3 text-caption text-muted">
              {saved >= target ? 'You have enough.' : `${formatAmount(target - saved)} to go.`} {goal.finishBy && `${finishText(goal.finishBy, today)}.`}
            </p>
          </>
        )}
      </Card>
      {!doneOn && <Move goal={goal} left={now?.left ?? 0} today={today} />}
      {moves.length > 0 && (
        <Card>
          <h2 className="text-heading">In and out</h2>
          <ul>{moves.map((row) => <MoneyRow key={row.id} row={row} inGoal from={`/money/savings/${goal.id}`} title={`${row.kind === 'out' ? 'Put in' : 'Taken out'}, ${formatFullDay(row.day, today)}`} />)}</ul>
        </Card>
      )}
      <ButtonLink to={`/money/savings/${goal.id}/edit`} state={{ from }} look="quiet">Change or delete this goal</ButtonLink>
    </>
  )
}

function Move({ goal, left, today }: { goal: SavingsWithMoney; left: number; today: string }) {
  const toast = useToast()
  const [amount, setAmount] = useState('')
  const [error, setError] = useState<string>()

  const move = async (way: 'put' | 'take') => {
    const read = readAmount(amount)
    const most = way === 'put' ? left : goal.saved
    const wrong = amountError(amount)
      ?? (read! > most ? (way === 'put' ? `You have ${formatAmount(Math.max(0, left))} left to put in.` : `There's ${formatAmount(goal.saved)} in here to take out.`) : undefined)
    setError(wrong)
    if (wrong) {
      document.getElementById('move')?.focus()
      return
    }
    try {
      await moveSavings(goal.id, way, read!, today)
      setAmount('')
    } catch {
      setError("That didn't save. Please try again.")
    }
  }
  const buy = async () => {
    const undo = await buyWithSavings(goal, today)
    toast({ text: `${formatAmount(goal.saved)} is now under Shopping in Money.`, undo })
  }

  return (
    <Card>
      <form onSubmit={(event: FormEvent) => { event.preventDefault(); void move('put') }} noValidate className="grid gap-3">
        <Field id="move" label="How much, in pesos" value={amount} onChange={(e) => setAmount(e.target.value)} error={error} maxLength={20} inputMode="decimal" autoComplete="off" enterKeyHint="done" />
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] gap-2">
          <Button type="submit">Put in</Button>
          {goal.saved > 0 && <Button look="secondary" onClick={() => move('take')}>Take out</Button>}
        </div>
        <p className="text-caption text-muted">What you put in comes off What's left, so you don't spend it by accident. You have {formatAmount(left)} left.</p>
      </form>
      {goal.saved > 0 && <Button look={goal.saved >= goal.target ? 'primary' : 'quiet'} className="mt-2" onClick={buy}>I bought it</Button>}
    </Card>
  )
}
