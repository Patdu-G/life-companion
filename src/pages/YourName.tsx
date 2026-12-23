import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useToast } from '../components/Toast'
import { Button, Field, PageHeader } from '../components/ui'
import { usePreferences } from '../lib/preferences'
import { useName } from '../lib/SyncProvider'

export function YourName() {
  const navigate = useNavigate()
  const toast = useToast()
  const { update } = usePreferences()
  const shown = useName()
  const [name, setName] = useState(shown)
  const save = (event: FormEvent) => {
    event.preventDefault()
    update({ name: name.trim() })
    toast({ text: 'Name saved' })
    navigate('/settings', { replace: true })
  }
  return (
    <>
      <PageHeader title="Your name" back={{ to: '/settings', label: 'Settings' }} />
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field id="name" label="What should we call you?" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="given-name" />
        <p className="text-caption text-muted">Leave it empty to use the name on your Google account.</p>
        <Button type="submit">Save name</Button>
      </form>
    </>
  )
}
