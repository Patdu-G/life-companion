import { Card, LinkRow, PageHeader } from '../components/ui'
import { MODULES } from '../lib/modules'
import { usePreferences } from '../lib/preferences'

export function More() {
  const { tabs } = usePreferences().preferences
  const hidden = MODULES.filter((m) => !tabs.includes(m.id))
  return (
    <>
      <PageHeader title="More" />
      {hidden.length > 0 && (
        <Card>
          {hidden.map((m) => (
            <LinkRow key={m.id} to={m.path} icon={m.icon} title={m.name} note={m.note} />
          ))}
        </Card>
      )}
      <Card>
        <LinkRow to="/settings" icon="settings" title="Settings" note="Look and tabs" />
      </Card>
    </>
  )
}
