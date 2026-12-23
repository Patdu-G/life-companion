import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { CheckRow } from '../components/CheckRow'
import { ChoreRow } from '../components/ChoreRow'
import { useToast } from '../components/Toast'
import { Button, ButtonLink, Card, ErrorText, Field, LinkRow, PageHeader } from '../components/ui'
import { useAccount } from '../lib/account'
import { allChores } from '../lib/chores'
import { dayOf, useNow } from '../lib/dates'
import { joinFamily, nameOf, startFamily, useFamily, useMe } from '../lib/family'
import { addItem, boughtBefore, changeItem, clearTicked, GROCERIES, listItems, putBack } from '../lib/home'
import { useName, useSync } from '../lib/SyncProvider'
import type { Family } from '../lib/sync'

export function Home() {
  const account = useAccount()
  const family = useFamily()
  const { status } = useSync()
  return (
    <>
      <PageHeader title="Home" />
      {account.status !== 'signedIn' ? (
        <Card><p className="text-muted">Shared lists need an account, and this copy of the app doesn't have accounts turned on.</p></Card>
      ) : family === undefined ? (
        <p role="status" className="text-muted">{status === 'offline' ? 'Connect to the internet once to set up your shared lists.' : 'Looking for your family…'}</p>
      ) : family === null ? <NoFamily /> : (
        <>
          <Chores family={family} />
          <Groceries family={family} />
          <Card>
            <LinkRow to="/home/family" icon="people" title="Family" note={family.members.length > 1 ? `Shared by ${new Intl.ListFormat('en-US').format(family.members.map((m) => m.name))}` : 'Only you so far'} />
            {family.members.length === 1 && <ButtonLink to="/home/family" look="secondary" className="mt-2">Invite your family</ButtonLink>}
          </Card>
        </>
      )}
    </>
  )
}

function NoFamily() {
  const name = useName()
  const { syncNow } = useSync()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<'start' | 'join' | null>(null)
  const [errors, setErrors] = useState<{ start?: string; code?: string }>({})

  // Once it works, sync brings the family in and this screen gives way to the list.
  const start = async () => {
    setBusy('start')
    setErrors({})
    try {
      await startFamily(name)
      syncNow()
    } catch (error) {
      setErrors({ start: (error as Error).message })
      setBusy(null)
    }
  }
  const join = async (event: FormEvent) => {
    event.preventDefault()
    if (!code.trim()) {
      setErrors({ code: 'Type the code first.' })
      document.getElementById('code')?.focus()
      return
    }
    setBusy('join')
    setErrors({})
    try {
      const answer = await joinFamily(code, name)
      if (answer === 'joined' || answer === 'already') return syncNow()
      setErrors({ code: answer === 'wait' ? 'Too many wrong codes. Try again in an hour.' : "That code doesn't work. Check it, or ask for a new one." })
      document.getElementById('code')?.focus()
    } catch (error) {
      setErrors({ code: (error as Error).message })
    }
    setBusy(null)
  }

  return (
    <>
      <p className="text-muted">Share lists with the people you live with. Only what's in Home is shared. Your journal and everything else stay private.</p>
      <Card>
        <h2 className="text-heading">Have a code?</h2>
        <form onSubmit={join} noValidate className="mt-2 grid gap-3">
          <Field id="code" label="Family code" value={code} onChange={(e) => setCode(e.target.value)} error={errors.code} maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="go" />
          <Button type="submit" disabled={busy !== null}>{busy === 'join' ? 'Joining…' : 'Join family'}</Button>
        </form>
      </Card>
      <Card>
        <h2 className="text-heading">First one here?</h2>
        <p className="mt-1 text-muted">Start your family, then send the others a code.</p>
        <Button look="secondary" className="mt-3" onClick={start} disabled={busy !== null}>{busy === 'start' ? 'Starting…' : 'Start a family'}</Button>
        {errors.start && <ErrorText>{errors.start}</ErrorText>}
      </Card>
    </>
  )
}

function Chores({ family }: { family: Family }) {
  const today = dayOf(useNow())
  const chores = useLiveQuery(() => allChores(today), [today])
  const [showLater, setShowLater] = useState(false)
  if (!chores) return null
  const now = chores.filter((c) => c.day <= today || c.doneOn)
  const later = chores.filter((c) => !now.includes(c))
  const left = now.filter((c) => !c.doneOn).length

  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-heading">Chores</h2>
        {now.length > 0 && <p className="text-caption text-muted">{left ? `${left} to do` : 'All done'}</p>}
      </div>
      {now.length > 0
        ? <ul className="mt-1">{now.map((c) => <ChoreRow key={c.id} chore={c} family={family} today={today} from="/home" />)}</ul>
        : <p className="mt-1 text-muted">{later.length ? 'Nothing to do today.' : 'Nothing to do yet. Add the first chore, like taking out the trash.'}</p>}
      {later.length > 0 && (
        <>
          <Button look="quiet" aria-expanded={showLater} onClick={() => setShowLater(!showLater)}>{showLater ? 'Hide coming up' : `Show ${later.length} coming up`}</Button>
          {showLater && <ul>{later.map((c) => <ChoreRow key={c.id} chore={c} family={family} today={today} from="/home" />)}</ul>}
        </>
      )}
      <ButtonLink to="/home/chores/new" look="secondary" className="mt-3">Add a chore</ButtonLink>
    </Card>
  )
}

const FEW = 8

function Groceries({ family }: { family: Family }) {
  const me = useMe()
  const toast = useToast()
  const items = useLiveQuery(() => listItems(GROCERIES))
  const before = useLiveQuery(() => boughtBefore(GROCERIES))
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState<string>()
  const [all, setAll] = useState(false)
  if (!items || !before) return null
  const left = items.filter((item) => !item.tickedBy).length

  const add = async (what: string, howMuch: string) => {
    try {
      if (!(await addItem(GROCERIES, what, howMuch, me))) toast({ text: `${what.trim()} is already on the list` })
      return true
    } catch {
      setError("That didn't save. Please try again.")
      return false
    }
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    document.getElementById('item')?.focus()
    if (!title.trim()) return setError('Write what to buy first.')
    if (!(await add(title, amount.trim()))) return
    setTitle('')
    setAmount('')
    setError(undefined)
  }
  const clear = async () => {
    const ids = await clearTicked(GROCERIES)
    toast({ text: ids.length === 1 ? '1 item cleared' : `${ids.length} items cleared`, undo: () => putBack(ids) })
  }

  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-heading">Groceries</h2>
        {items.length > 0 && <p className="text-caption text-muted">{left ? `${left} left to buy` : 'All done'}</p>}
      </div>
      {items.length > 0 ? (
        <ul className="mt-1">
          {items.map((item) => {
            const who = item.tickedBy
              ? `Ticked by ${nameOf(family, item.tickedBy, me)}`
              : item.addedBy !== me && `Added by ${nameOf(family, item.addedBy, me)}`
            return (
              <CheckRow
                key={item.id}
                title={item.title}
                note={[item.amount, who].filter(Boolean).join('. ') || undefined}
                done={!!item.tickedBy}
                onToggle={() => changeItem(item.id, { tickedBy: item.tickedBy ? null : me })}
                to={`/home/items/${item.id}`}
                from="/home"
              />
            )
          })}
        </ul>
      ) : <p className="mt-1 text-muted">Nothing to buy. Add something when you run out.</p>}
      {left < items.length && <Button look="quiet" onClick={clear}>Clear ticked</Button>}

      <form onSubmit={submit} noValidate className="mt-3 grid gap-3 border-t border-line pt-4">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-3">
          <Field id="item" label="What to buy" value={title} onChange={(e) => setTitle(e.target.value)} error={error} maxLength={200} autoComplete="off" enterKeyHint="done" />
          <Field id="amount" label="How much (optional)" value={amount} onChange={(e) => setAmount(e.target.value)} maxLength={100} autoComplete="off" enterKeyHint="done" />
        </div>
        <Button type="submit" look={items.length ? 'secondary' : 'primary'}>Add to the list</Button>
      </form>

      {before.length > 0 && (
        <div className="mt-4">
          <h3 className="text-caption font-semibold">Buy again</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {before.slice(0, all ? undefined : FEW).map((item) => (
              <button key={item.id} type="button" onClick={() => add(item.title, item.amount)} aria-label={`Add ${item.title} again`} className="min-h-11 max-w-full rounded-control bg-accent-soft px-4 py-2 text-caption font-bold text-accent wrap-anywhere hover:underline">
                {item.title}
              </button>
            ))}
          </div>
          {before.length > FEW && !all && <Button look="quiet" onClick={() => setAll(true)}>Show all {before.length}</Button>}
        </div>
      )}
    </Card>
  )
}
