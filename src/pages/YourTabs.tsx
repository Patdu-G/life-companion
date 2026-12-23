import { useState } from 'react'
import { Card, PageHeader } from '../components/ui'
import { MAX_TABS, MODULES, type ModuleId } from '../lib/modules'
import { usePreferences } from '../lib/preferences'

export function YourTabs() {
  const { preferences, update } = usePreferences()
  const { tabs } = preferences
  const [full, setFull] = useState(false)

  const toggle = (id: ModuleId) => {
    const isOn = tabs.includes(id)
    const noRoom = !isOn && tabs.length >= MAX_TABS
    setFull(noRoom)
    if (!noRoom) update({ tabs: isOn ? tabs.filter((t) => t !== id) : [...tabs, id] })
  }

  return (
    <>
      <PageHeader title="Your tabs" back={{ to: '/settings', label: 'Settings' }} />
      <p className="text-muted">Today and More are always there. Pick up to three others for the bottom of your phone screen.</p>
      <Card>
        {MODULES.map((m) => (
          <button key={m.id} type="button" role="switch" aria-checked={tabs.includes(m.id)} onClick={() => toggle(m.id)} className="group flex min-h-16 w-full items-center gap-3 rounded-control py-2 text-left">
            <span className="flex-1">
              <span className="block text-row">{m.name}</span>
              <span className="block text-caption text-muted">{m.note}</span>
            </span>
            <span aria-hidden="true" className="flex h-8 w-13 shrink-0 items-center rounded-full border-2 border-control px-1 transition-colors group-aria-checked:border-accent group-aria-checked:bg-accent">
              <span className="size-5 rounded-full bg-control transition-transform group-aria-checked:translate-x-5 group-aria-checked:bg-surface motion-reduce:transition-none" />
            </span>
          </button>
        ))}
      </Card>
      <div role="status">
        {full && <p className="rounded-control bg-accent-soft p-4 text-row">You already have three. Turn one off first.</p>}
      </div>
      <p className="text-caption text-muted">Anything you turn off stays in More. Nothing is deleted.</p>
    </>
  )
}
