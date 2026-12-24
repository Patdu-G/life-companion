import { useEffect, useState } from 'react'
import { SwitchRow } from '../components/SwitchRow'
import { useToast } from '../components/Toast'
import { Button, ButtonLink, Card, ErrorText, Field, PageHeader, Select } from '../components/ui'
import { useAccount } from '../lib/account'
import { usePreferences } from '../lib/preferences'
import { FIRST_CHOICES, isOnHere, readReminders, saveReminders, sendTest, support, turnOffHere, turnOnHere, type Choices } from '../lib/notifications'

const OFFLINE = "Can't reach your account right now. Check your internet and try again."

export function Reminders() {
  const account = useAccount()
  return (
    <>
      <PageHeader title="Reminders" back={{ to: '/settings', label: 'Settings' }} />
      {account.status === 'signedIn'
        ? <ThisDevice user={account.account.id} />
        : <Card><p className="text-muted">Reminders need an account, and this copy of the app doesn't have accounts turned on.</p></Card>}
    </>
  )
}

function ThisDevice({ user }: { user: string }) {
  const can = support()
  const [on, setOn] = useState<boolean>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  useEffect(() => { isOnHere(user).then(setOn, () => setOn(false)) }, [user])

  const turnOn = async () => {
    setBusy(true)
    setError(undefined)
    try {
      const answer = await turnOnHere(user)
      if (answer === 'on') setOn(true)
      else setError(answer === 'refused' ? 'Notifications were not allowed, so reminders are still off.' : "Reminders aren't ready yet. Try again in a few minutes.")
    } catch (problem) {
      console.warn('Reminders did not turn on', problem)
      setError(navigator.onLine ? "Reminders didn't turn on. Please try again." : OFFLINE)
    }
    setBusy(false)
  }

  if (can === 'install') return (
    <Card>
      <h2 className="text-heading">Add the app to your home screen first</h2>
      <p className="mt-1 text-muted">iPhones only allow reminders from apps on the home screen. Add it, open it from its icon, then come back here.</p>
      <ButtonLink to="/settings/install" className="mt-3">Show me how</ButtonLink>
    </Card>
  )
  if (can === 'no') return <Card><p className="text-muted">This browser can't show reminders. Try Chrome or Edge, or the app on your phone.</p></Card>
  if (can === 'blocked') return (
    <Card>
      <h2 className="text-heading">Notifications are blocked</h2>
      <p className="mt-1 text-muted">Open this device's settings, find this app or your browser under notifications, and allow them. Then come back here.</p>
    </Card>
  )
  if (on === undefined) return null
  if (on) return <Chosen user={user} onOff={() => setOn(false)} />
  return (
    <Card>
      <h2 className="text-heading">Get reminders on this device</h2>
      <p className="mt-1 text-muted">A short summary in the morning, one in the evening if something is still open, and a notice before classes and plans. They show names, never money amounts or what's in your journal.</p>
      <Button className="mt-3" onClick={turnOn} disabled={busy}>{busy ? 'Turning on…' : 'Turn on reminders'}</Button>
      {error && <ErrorText>{error}</ErrorText>}
    </Card>
  )
}

function Chosen({ user, onOff }: { user: string; onOff: () => void }) {
  const toast = useToast()
  const { hidden, healthGoals } = usePreferences().preferences
  // Workouts count for a week, so the evening has nothing to say about them.
  const health = !hidden.includes('health') && (healthGoals.water !== null || healthGoals.sleep !== null)
  const [choices, setChoices] = useState<Choices>()
  const [error, setError] = useState<string>()
  const [testing, setTesting] = useState(false)
  useEffect(() => { readReminders(user).then((saved) => setChoices(saved ?? FIRST_CHOICES), () => setError(OFFLINE)) }, [user])

  const update = async (part: Partial<Choices>) => {
    if (!choices) return
    const next = { ...choices, ...part }
    setChoices(next)
    setError(undefined)
    try {
      await saveReminders(user, next)
    } catch {
      setChoices(choices)
      setError(`That didn't save. ${OFFLINE}`)
    }
  }
  const test = async () => {
    setTesting(true)
    setError(undefined)
    try {
      await sendTest(user)
      toast({ text: 'Sent. It should arrive in a few seconds.' })
    } catch (problem) {
      console.warn('The test was not sent', problem)
      setError(navigator.onLine ? "The test didn't send. Please try again in a few minutes." : OFFLINE)
    }
    setTesting(false)
  }

  return (
    <>
      {choices && (
        <>
          <Card>
            <div className="grid gap-5">
              <Daily id="morning" title="Morning summary" note="What's due today, what's late, and deadlines and bills 3 days and 1 day ahead. Nothing arrives when there's nothing to say." value={choices.morning} first="07:00" onChange={(morning) => update({ morning })} />
              <Daily id="evening" title="Evening check" note="Only when something is still open." value={choices.evening} first="20:00" onChange={(evening) => update({ evening })} />
              <Daily id="journal" title="Journal" note="A nudge to write, skipped if you already did that day." value={choices.journal} first="21:00" onChange={(journal) => update({ journal })} />
              {health && (
                <div className="border-b border-line pb-4">
                  <SwitchRow title="Health goals" note={choices.evening ? "A line in the evening check when a water or sleep goal isn't reached. It never shows the numbers." : 'Turn on the evening check first. This adds a line to it.'} on={choices.health} onToggle={() => update({ health: !choices.health })} />
                </div>
              )}
              <Select id="before" label="Before classes and plans" value={choices.before_start ?? ''} onChange={(e) => update({ before_start: Number(e.target.value) || null })}>
                <option value="">Off</option>
                <option value="10">10 minutes before</option>
                <option value="15">15 minutes before</option>
                <option value="30">30 minutes before</option>
                <option value="60">1 hour before</option>
              </Select>
            </div>
          </Card>
          <p className="text-caption text-muted">Changes save right away, for all your devices. Reminders can arrive up to 5 minutes late.</p>
        </>
      )}
      {error && <ErrorText>{error}</ErrorText>}
      <div className="grid gap-2">
        <Button look="secondary" onClick={test} disabled={testing}>{testing ? 'Sending…' : 'Send me a test'}</Button>
        <Button look="quiet" onClick={async () => { await turnOffHere().catch(() => {}); onOff() }}>Turn off on this device</Button>
      </div>
    </>
  )
}

function Daily({ id, title, note, value, first, onChange }: { id: string; title: string; note: string; value: string | null; first: string; onChange: (value: string | null) => void }) {
  return (
    <div className="grid gap-3 border-b border-line pb-5">
      <label className="flex min-h-11 items-start gap-3">
        <input type="checkbox" checked={value !== null} onChange={(e) => onChange(e.target.checked ? first : null)} className="peer sr-only" />
        <span aria-hidden="true" className="mt-0.5 flex h-7 w-12 shrink-0 items-center rounded-full border-2 border-control px-0.5 transition-colors peer-checked:justify-end peer-checked:border-support peer-checked:bg-support peer-checked:*:bg-surface peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent">
          <span className="size-5 rounded-full bg-control" />
        </span>
        <span className="min-w-0">
          <span className="block text-row font-bold">{title}</span>
          <span className="block text-caption text-muted">{note}</span>
        </span>
      </label>
      {value !== null && <Field id={id} type="time" label={`${title} time`} value={value} onChange={(e) => e.target.value && onChange(e.target.value)} />}
    </div>
  )
}
