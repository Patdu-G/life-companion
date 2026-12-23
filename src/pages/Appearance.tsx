import { Icon } from '../components/Icon'
import { PageHeader, Segmented } from '../components/ui'
import { usePreferences, type Mode, type Theme } from '../lib/preferences'

const THEMES: { id: Theme; name: string; note: string }[] = [
  { id: 'earthy', name: 'Sun and hills', note: 'A color for each part of the app' },
  { id: 'wood', name: 'Neutral wood', note: 'Quiet beige and walnut everywhere' },
]
const MODES: { id: Mode; name: string }[] = [
  { id: 'light', name: 'Light' },
  { id: 'dark', name: 'Dark' },
  { id: 'match', name: 'Match phone' },
]
// One color from each part of the app. In Neutral wood they're all the same one.
const SWATCHES = [undefined, 'journal', 'calendar', 'school', 'goals', 'home', 'money']

export function Appearance() {
  const { preferences, shownMode, update } = usePreferences()
  return (
    <>
      <PageHeader title="Appearance" back={{ to: '/settings', label: 'Settings' }} />

      <fieldset>
        <legend className="mb-2 text-heading">Theme</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {THEMES.map((theme) => (
            <label
              key={theme.id}
              className="group relative rounded-card border-2 border-line bg-surface p-4 transition-colors has-checked:border-accent has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
            >
              <input type="radio" name="theme" className="sr-only" checked={preferences.theme === theme.id} onChange={() => update({ theme: theme.id })} />
              {/* These attributes make the swatches use this card's own theme colors. */}
              <span data-theme={theme.id} data-mode={shownMode} className="mb-3 flex h-14 overflow-hidden rounded-control border border-line" aria-hidden="true">
                {theme.id === 'wood'
                  ? ['bg-page', 'bg-accent-soft', 'bg-support', 'bg-accent'].map((color) => <span key={color} className={`flex-1 ${color}`} />)
                  : SWATCHES.map((area) => <span key={area ?? 'today'} data-area={area} className="flex-1 bg-accent" />)}
              </span>
              <span className="flex items-center gap-2">
                <span className="flex-1">
                  <span className="block text-row">{theme.name}</span>
                  <span className="block text-caption text-muted">{theme.note}</span>
                </span>
                <Icon name="check" className="size-6 text-accent opacity-0 group-has-checked:opacity-100" />
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <Segmented
        name="mode"
        legend={<legend className="mb-2 text-heading">Light or dark</legend>}
        options={MODES}
        value={preferences.mode}
        onChange={(mode) => update({ mode })}
      />

      <p className="text-caption text-muted">Changes save right away on this device.</p>
    </>
  )
}
