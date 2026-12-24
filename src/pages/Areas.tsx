import { Card, PageHeader } from '../components/ui'
import { SwitchRow } from '../components/SwitchRow'
import { MODULES, type ModuleId } from '../lib/modules'
import { usePreferences } from '../lib/preferences'

/** What else changes when an area is off. */
const WHEN_OFF: Record<ModuleId, string> = {
  calendar: 'your plans still show on Today.',
  school: 'classes and deadlines leave Today and Calendar too.',
  journal: 'the mood question leaves Today too.',
  goals: 'steps you sent to Today stay there as tasks.',
  health: 'its card leaves Today too.',
  people: 'birthdays and replies leave Today and Calendar too.',
  home: 'chores leave your Today too. Your family still sees everything.',
  money: 'bills leave Today too.',
}

export function Areas() {
  const { preferences, update } = usePreferences()
  const { hidden, tabs } = preferences
  const toggle = (id: ModuleId) =>
    update(hidden.includes(id) ? { hidden: hidden.filter((h) => h !== id) } : { hidden: [...hidden, id], tabs: tabs.filter((tab) => tab !== id) })
  return (
    <>
      <PageHeader title="Areas you use" back={{ to: '/settings', label: 'Settings' }} />
      <p className="text-muted">Turn off what you don't need, and the app gets simpler. Nothing is deleted, and turning it on again brings everything back.</p>
      <Card>
        {MODULES.map((m) => (
          <SwitchRow key={m.id} title={m.name} note={`${m.note}. When off, ${WHEN_OFF[m.id]}`} on={!hidden.includes(m.id)} onToggle={() => toggle(m.id)} />
        ))}
      </Card>
      <p className="text-caption text-muted">A hidden area sends no reminders either. This counts for all your devices.</p>
    </>
  )
}
