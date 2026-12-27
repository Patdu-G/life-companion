import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Bills } from '../components/Bills'
import { ChoreRow } from '../components/ChoreRow'
import { ItemList } from '../components/ItemList'
import { SkyHeader } from '../components/Sky'
import { Icon } from '../components/Icon'
import { Button, Card, ErrorText, Field, LinkRow, SectionHead, SmallLink } from '../components/ui'
import { useAccount } from '../lib/account'
import { allChores } from '../lib/chores'
import { dayOf, useNow } from '../lib/dates'
import { joinFamily, startFamily, useFamily } from '../lib/family'
import { GROCERIES, namedLists, THINGS, waitingOn } from '../lib/home'
import { useName, useSync } from '../lib/SyncProvider'
import type { Family } from '../lib/sync'

export function Home() {
  const account = useAccount()
  const family = useFamily()
  const { status } = useSync()
  const today = dayOf(useNow())
  const chores = useLiveQuery(() => allChores(today), [today])
  const due = chores?.filter((c) => c.day <= today || c.doneOn)
  const left = due?.filter((c) => !c.doneOn).length
  return (
    <>
      {family && due
        ? <SkyHeader title="Home" big={left ? `${left} to do` : due.length ? 'All done' : 'All clear'} text={left ? 'around the house today' : due.length ? 'Every chore for today is finished' : 'No chores today'} />
        : <SkyHeader title="Home" />}
      {account.status !== 'signedIn' ? (
        <Card><p className="text-muted">Shared lists need an account, and this copy of the app doesn't have accounts turned on.</p></Card>
      ) : family === undefined ? (
        <p role="status" className="text-muted">{status === 'offline' ? 'Connect to the internet once to set up your shared lists.' : 'Looking for your family…'}</p>
      ) : family === null ? <NoFamily /> : (
        <>
          <Chores family={family} />
          <ItemList list={GROCERIES} family={family} heading="Groceries" />
          <Bills family={family} />
          <MoreLists />
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-[1_1_11.5rem]"><LinkRow to="/home/family" icon="people" title="Family" note={family.members.length > 1 ? `Shared by ${new Intl.ListFormat('en-US').format(family.members.map((m) => m.name))}` : 'Only you so far'} /></div>
            {family.members.length === 1 && <SmallLink to="/home/family" aria-label="Invite your family">Invite</SmallLink>}
          </div>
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
      <SectionHead title="Chores" note={now.length > 0 && (left ? `${left} to do` : 'All done')}>
        <SmallLink icon="plus" to="/home/chores/new" aria-label="Add a chore">Add</SmallLink>
      </SectionHead>
      {now.length > 0
        ? <ul className="mt-1">{now.map((c) => <ChoreRow key={c.id} chore={c} family={family} today={today} from="/home" />)}</ul>
        : <p className="mt-1 text-muted">{later.length ? 'Nothing to do today.' : 'Nothing to do yet. Add the first chore, like taking out the trash.'}</p>}
      {later.length > 0 && (
        <>
          <button type="button" aria-expanded={showLater} onClick={() => setShowLater(!showLater)} className="flex min-h-11 items-center gap-1 rounded-control text-caption font-bold text-accent hover:underline">
            {showLater ? 'Hide coming up' : `${later.length} coming up`}
            <Icon name="up" className={`size-5 ${showLater ? '' : 'rotate-180'}`} />
          </button>
          {showLater && <ul>{later.map((c) => <ChoreRow key={c.id} chore={c} family={family} today={today} from="/home" />)}</ul>}
        </>
      )}
    </Card>
  )
}

function MoreLists() {
  const lists = useLiveQuery(namedLists)
  const waiting = useLiveQuery(waitingOn)
  if (!lists || !waiting) return null
  const left = (list: string) => (waiting[list] ? `${waiting[list]} left` : 'Nothing waiting')
  return (
    <Card>
      <SectionHead title="More lists"><SmallLink icon="plus" to="/home/lists/new" aria-label="Add a list">Add</SmallLink></SectionHead>
      <LinkRow to={`/home/lists/${THINGS}`} icon="cart" title="Things to buy" note={waiting[THINGS] ? left(THINGS) : 'Bigger things for the house'} />
      {lists.map((list) => <LinkRow key={list.id} to={`/home/lists/${list.id}`} icon="list" title={list.title} note={left(list.id)} />)}
    </Card>
  )
}
