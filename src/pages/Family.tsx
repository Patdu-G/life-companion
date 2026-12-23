import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useToast } from '../components/Toast'
import { Button, Card, ErrorText, PageHeader } from '../components/ui'
import { dayOf, formatDay } from '../lib/dates'
import { familyCode, leaveFamily, useFamily, useMe } from '../lib/family'
import { useSync } from '../lib/SyncProvider'

export function FamilyPage() {
  const family = useFamily()
  const me = useMe()
  const { syncNow } = useSync()
  const toast = useToast()
  // Who is about to be removed. Their own id means leaving.
  const [asking, setAsking] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (family === null) return <Navigate to="/home" replace />
  if (!family) return <PageHeader title="Family" back={{ to: '/home', label: 'Home' }} />
  const [first] = family.members
  const inCharge = first.id === me
  const alone = family.members.length === 1

  const remove = async (id: string, name: string) => {
    setBusy(true)
    setError('')
    try {
      await leaveFamily(id === me ? undefined : id)
      toast({ text: id === me ? "You've left the family" : `${name} was removed` })
      setAsking(null)
      syncNow()
    } catch (problem) {
      setError((problem as Error).message)
    }
    setBusy(false)
  }
  const confirm = (id: string, name: string, question: string, yes: string) => (
    <div role="group" aria-label={question} className="mt-2 grid gap-2 rounded-control bg-accent-soft p-4">
      <p className="text-row">{question}</p>
      <Button onClick={() => remove(id, name)} disabled={busy}>{yes}</Button>
      <Button look="quiet" onClick={() => setAsking(null)} disabled={busy}>Cancel</Button>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  )

  return (
    <>
      <PageHeader title="Family" back={{ to: '/home', label: 'Home' }} />
      <Card>
        <h2 className="text-heading">Who shares your lists</h2>
        <ul className="mt-1">
          {family.members.map((m) => (
            <li key={m.id} className="py-1">
              <div className="flex min-h-11 items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block text-row wrap-anywhere">{m.name}{m.id === me && ' (you)'}</span>
                  {m.id === first.id && !alone && <span className="block text-caption text-muted">Looks after the family code</span>}
                </span>
                {inCharge && m.id !== me && asking !== m.id && (
                  <button type="button" onClick={() => { setAsking(m.id); setError('') }} aria-label={`Remove ${m.name}`} className="min-h-11 shrink-0 rounded-control px-1 text-caption font-bold text-accent hover:underline">Remove</button>
                )}
              </div>
              {asking === m.id && m.id !== me && confirm(m.id, m.name, `Remove ${m.name}? They won't see the shared lists anymore. What they added stays.`, `Remove ${m.name}`)}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-caption text-muted">They can see and change everything in Home, and nothing else in your app.</p>
      </Card>

      {/* Removing someone stops the code, so ask for it again when the family changes. */}
      {inCharge ? <Invite key={family.members.length} /> : <Card><p className="text-muted">To add someone, ask {first.name} for the family code.</p></Card>}

      {asking === me
        ? confirm(me, '', alone ? "Leave the family? You're the only one here, so the shared lists will be deleted for good." : "Leave the family? You won't see the shared lists anymore. The others keep them.", alone ? 'Leave and delete the lists' : 'Leave family')
        : <Button look="quiet" onClick={() => { setAsking(me); setError('') }}>Leave this family</Button>}
    </>
  )
}

function Invite() {
  const toast = useToast()
  const [found, setFound] = useState<{ code: string; until: string } | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(async (makeNew: boolean) => {
    setError('')
    try {
      const { code, code_until } = await familyCode(makeNew)
      setFound({ code: `${code.slice(0, 4)}-${code.slice(4)}`, until: dayOf(new Date(code_until)) })
      return true
    } catch (problem) {
      setError((problem as Error).message)
      return false
    }
  }, [])
  useEffect(() => { void load(false) }, [load])

  const send = async () => {
    const text = `Join our family in Life companion. Open the app, go to More, then Home, and type this code: ${found!.code}`
    try {
      if (navigator.share) await navigator.share({ text })
      else {
        await navigator.clipboard.writeText(text)
        toast({ text: 'Copied. Paste it in a message to them.' })
      }
    } catch (problem) {
      if (!(problem instanceof DOMException && problem.name === 'AbortError')) toast({ text: `Type this code for them: ${found!.code}` })
    }
  }

  return (
    <Card>
      <h2 className="text-heading">Invite someone</h2>
      {found ? (
        <>
          <p className="mt-1 text-muted">They open the app, go to More, then Home, and type this code:</p>
          <p className="my-4 text-center text-display tracking-widest">{found.code}</p>
          <Button onClick={send}>Send the code</Button>
          <p className="mt-2 text-center text-caption text-muted">Works until {formatDay(found.until)}. Send it only to family.</p>
          <Button look="quiet" onClick={async () => { if (await load(true)) toast({ text: 'New code made. The old one stopped working.' }) }}>Make a new code</Button>
        </>
      ) : !error && <p role="status" className="mt-1 text-muted">Getting your code…</p>}
      {error && <><ErrorText>{error}</ErrorText>{!found && <Button look="secondary" className="mt-3" onClick={() => load(false)}>Try again</Button>}</>}
    </Card>
  )
}
