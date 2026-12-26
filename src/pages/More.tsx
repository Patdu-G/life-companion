import { SkyHeader } from '../components/Sky'
import { Card, LinkRow } from '../components/ui'
import { MODULES } from '../lib/modules'
import { usePreferences } from '../lib/preferences'

export function More() {
  const { tabs, hidden } = usePreferences().preferences
  // Home comes first because the whole family uses it.
  const others = MODULES.filter((m) => !tabs.includes(m.id) && !hidden.includes(m.id)).sort((a, b) => Number(b.id === 'home') - Number(a.id === 'home'))
  return (
    <>
      <SkyHeader title="More" low />
      {others.length > 0 && (
        <Card>
          {others.map((m) => (
            <LinkRow key={m.id} to={m.path} area={m.id} icon={m.icon} title={m.name} note={m.note} />
          ))}
        </Card>
      )}
      <Card>
        <LinkRow to="/search" from="/more" icon="search" title="Search" note="Find anything you've written" />
        <LinkRow to="/settings" icon="settings" title="Settings" note="Look, tabs and areas" />
      </Card>
    </>
  )
}
