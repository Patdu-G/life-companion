import { useRef, useState, type ChangeEvent } from 'react'
import { useToast } from '../components/Toast'
import { Button, Card, ErrorText, PageHeader } from '../components/ui'
import { useAccount } from '../lib/account'
import { BackupError, countMissing, makeBackup, readBackup, readHome, restoreBackup, toPage, type Backup } from '../lib/backup'
import { dayOf, formatFullDay } from '../lib/dates'
import { lastBackup, markBackup } from '../lib/lastBackup'
import { useName } from '../lib/SyncProvider'

const entries = (count: number) => (count === 1 ? '1 entry' : `${count} entries`)
type Picked = { backup: Backup; count: number; damaged: number; missing: number }

/** iPhones save a file through the share screen. Everything else downloads it. */
async function handOver(file: File, again: boolean) {
  const iPhone = /iPhone|iPad/.test(navigator.userAgent)
  if (iPhone && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      // The phone may refuse when making the file took too long after the tap. A second tap has it ready.
      if (!again) return 'blocked'
    }
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
  // An iPhone doesn't always keep a download, and the app can't tell.
  return iPhone ? 'unsure' : 'downloaded'
}

export function BackupPage() {
  const account = useAccount()
  const owner = account.status === 'signedIn' ? account.account.id : null
  const name = useName()
  const toast = useToast()
  const today = dayOf(new Date())
  const [last, setLast] = useState(lastBackup)
  const [saveError, setSaveError] = useState('')
  const [picked, setPicked] = useState<Picked | null>(null)
  const [error, setError] = useState('')
  /** A file the share screen refused, kept for the next tap. */
  const waiting = useRef<File | null>(null)

  const save = async () => {
    setSaveError('')
    try {
      const again = waiting.current
      waiting.current = null
      const file = again ?? new File([toPage(await makeBackup(owner), name, await readHome())], `life-companion-${today}.html`, { type: 'text/html' })
      const result = await handOver(file, !!again)
      if (result === 'cancelled') return
      if (result === 'blocked') {
        waiting.current = file
        setSaveError("The share screen didn't open, so nothing is saved yet. Please tap Save a backup again.")
        return
      }
      if (result === 'unsure') {
        setSaveError("We can't tell if the backup was saved. Look for it in the Files app, under Downloads.")
        return
      }
      markBackup(today)
      setLast(today)
      toast({ text: result === 'shared' ? 'Backup saved' : 'Backup saved. Look in your downloads.' })
    } catch {
      setSaveError("The backup didn't save. Please try again.")
    }
  }

  const pick = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return
    setPicked(null)
    setError('')
    try {
      const found = readBackup(await file.text())
      setPicked({ ...found, missing: await countMissing(found.backup, owner) })
    } catch (problem) {
      setError(problem instanceof BackupError ? problem.message : "That file couldn't be opened. Please try again.")
    }
    // Lets the same file be picked again.
    input.value = ''
  }

  const restore = async () => {
    if (!picked) return
    try {
      const count = await restoreBackup(picked.backup, owner)
      setPicked(null)
      toast({ text: count === 1 ? '1 entry is back' : `${count} entries are back` })
    } catch {
      setError("Your entries didn't come back, and nothing was changed. Please try again.")
    }
  }

  const otherAccount = picked && owner && picked.backup.owner && picked.backup.owner !== owner
  return (
    <>
      <PageHeader title="Backup" back={{ to: '/settings', label: 'Settings' }} />
      <Card>
        <h2 className="text-heading">Save a copy</h2>
        <p className="mt-1 text-muted">You get one file with everything you've written. Open it any time to read it, even without the app.</p>
        <p className="mt-2 text-muted">Anyone who has the file can read it, so keep it somewhere private. What your family shares in Home is in it to read, but can't be brought back from it.</p>
        <Button className="mt-3" onClick={save}>Save a backup</Button>
        <p className="mt-2 text-center text-caption text-muted">{last ? `Last saved on this device: ${formatFullDay(last, today)}` : 'Not saved on this device yet'}</p>
        {saveError && <ErrorText>{saveError}</ErrorText>}
      </Card>
      <Card>
        <h2 className="text-heading">Bring entries back</h2>
        <p className="mt-1 text-muted">Pick a backup file to bring back anything that's missing. What's in the app now stays as it is.</p>
        <label className="relative mt-3 flex min-h-13 w-full cursor-pointer items-center justify-center rounded-control border-[1.5px] border-control bg-surface px-4 py-3 text-center text-row font-bold transition-colors hover:border-ink has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
          <input type="file" accept=".html,text/html" className="sr-only" onChange={pick} />
          {picked ? 'Pick another file' : 'Pick a backup file'}
        </label>
        {error && <ErrorText>{error}</ErrorText>}
        <div role="status">
          {picked && (
            <div className="mt-4 border-t border-line pt-4">
              <p className="text-row">Backup from {formatFullDay(dayOf(new Date(picked.backup.savedAt)), today)}</p>
              <p className="text-muted">
                {picked.missing > 0
                  ? `It has ${entries(picked.count)}, and ${picked.missing} of them ${picked.missing === 1 ? "isn't" : "aren't"} in the app now. That includes any you deleted after saving it.`
                  : picked.count > 0 ? `It has ${entries(picked.count)}, and they're all in the app already.` : 'It has no entries to bring back.'}
              </p>
              {otherAccount && picked.missing > 0 && <p className="mt-2 font-bold">This file came from a different account. Its entries will be added to yours.</p>}
              {picked.damaged > 0 && <p className="mt-2 text-muted">{entries(picked.damaged)} in the file couldn't be read and will be left out.</p>}
            </div>
          )}
        </div>
        {picked && picked.missing > 0 && <Button className="mt-3" onClick={restore}>Bring back {entries(picked.missing)}</Button>}
      </Card>
    </>
  )
}
