import { useState } from 'react'
import { SwitchRow } from '../components/SwitchRow'
import { Card, PageHeader } from '../components/ui'
import { MAX_TABS, MODULES, type ModuleId } from '../lib/modules'
import { usePreferences } from '../lib/preferences'

export function YourTabs() {
  const { preferences, update } = usePreferences()
  const { tabs, hidden } = preferences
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
        {MODULES.filter((m) => !hidden.includes(m.id)).map((m) => (
          <SwitchRow key={m.id} title={m.name} note={m.note} on={tabs.includes(m.id)} onToggle={() => toggle(m.id)} />
        ))}
      </Card>
      <div role="status">
        {full && <p className="rounded-control bg-accent-soft p-4 text-row">You already have three. Turn one off first.</p>}
      </div>
      <p className="text-caption text-muted">Anything you turn off stays in More. To hide something completely, use Areas you use in Settings.</p>
    </>
  )
}
