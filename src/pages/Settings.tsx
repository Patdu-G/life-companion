import { SkyHeader } from '../components/Sky'
import { Button, Card, LinkRow } from '../components/ui'
import { signOut, useAccount, type Account } from '../lib/account'
import { dayOf, formatFullDay } from '../lib/dates'
import { isInstalled } from '../lib/install'
import { lastBackup } from '../lib/lastBackup'
import { turnOffHere } from '../lib/notifications'
import { useName, useSync, type SyncStatus } from '../lib/SyncProvider'

const STATUS: Record<SyncStatus, string> = {
  syncing: 'Checking for changes…',
  synced: 'Your devices are up to date.',
  offline: "Can't reach your account right now. Your changes are safe here and will be sent later.",
  problem: "Some changes haven't been sent yet. They're safe here, and we'll keep trying.",
}

export function Settings() {
  const account = useAccount()
  const name = useName()
  const saved = lastBackup()
  return (
    <>
      <SkyHeader title="Settings" low />
      {account.status === 'signedIn' && <AccountCard account={account.account} />}
      <Card>
        {account.status === 'signedIn' && <LinkRow to="/settings/name" icon="person" title="Your name" note={name} />}
        {account.status === 'signedIn' && <LinkRow to="/settings/reminders" icon="bell" title="Reminders" note="What's due, and before classes and plans" />}
        <LinkRow to="/settings/appearance" icon="theme" title="Appearance" note="Theme, light or dark" />
        <LinkRow to="/settings/areas" icon="areas" title="Areas you use" note="Hide what you don't need" />
        <LinkRow to="/settings/tabs" icon="tabs" title="Your tabs" note="Choose what sits at the bottom on a phone" />
        <LinkRow to="/settings/backup" icon="backup" title="Backup" note={saved ? `Last saved ${formatFullDay(saved, dayOf(new Date()))}` : 'Save a copy of everything you wrote'} />
        {!isInstalled() && <LinkRow to="/settings/install" icon="phone" title="Add to home screen" note="Steps for iPhone and Android" />}
      </Card>
      {account.status === 'signedIn' && <SignOut />}
      <p className="text-center text-caption text-muted">Version {__VERSION__}</p>
    </>
  )
}

function AccountCard({ account }: { account: Account }) {
  const name = useName()
  const { status, syncNow } = useSync()
  return (
    <section aria-label="Your account" className="rounded-card bg-surface p-4">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-support text-heading text-surface">{name.slice(0, 1).toUpperCase()}</span>
        <span className="min-w-0">
          <span className="block text-row wrap-anywhere">{account.name}</span>
          <span className="block text-caption text-muted wrap-anywhere">{account.email}</span>
        </span>
      </div>
      <p role="status" className="mt-3 text-caption text-muted">{STATUS[status]}</p>
      <Button look="quiet" onClick={syncNow} className="mt-1 w-full">Sync now</Button>
    </section>
  )
}

/** Reminders stop first, so the next person on this device doesn't get them. */
async function leave() {
  await turnOffHere().catch(() => {})
  await signOut()
}

function SignOut() {
  return (
    <div className="grid gap-2">
      <Button look="secondary" onClick={leave}>Sign out</Button>
      <p className="text-center text-caption text-muted">What you wrote stays on this device for when you sign in again.</p>
    </div>
  )
}
