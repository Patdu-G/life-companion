import { Icon } from '../components/Icon'
import { Card, LinkRow, PageHeader } from '../components/ui'
import { useAccount } from '../lib/account'
import { formatLength, glasses, GOALS, type HealthGoals as Goals } from '../lib/health'
import { usePreferences } from '../lib/preferences'

const SHOWN: { id: keyof Goals; title: string; note: string; format: (value: number) => string }[] = [
  { id: 'water', title: 'Water', note: 'Each day', format: glasses },
  { id: 'sleep', title: 'Sleep', note: 'Each night', format: formatLength },
  { id: 'workouts', title: 'Workouts', note: 'Each week', format: String },
]
const STEP = 'grid size-11 shrink-0 place-items-center rounded-control border-[1.5px] border-control bg-surface hover:border-ink disabled:opacity-60'

export function HealthGoals() {
  const { preferences, update } = usePreferences()
  const goals = preferences.healthGoals
  const signedIn = useAccount().status === 'signedIn'
  const set = (id: keyof Goals, value: number | null) => update({ healthGoals: { ...goals, [id]: value } })
  return (
    <>
      <PageHeader title="Goals" back={{ to: '/health', label: 'Health' }} />
      <p className="-mt-4 text-muted">All of them are optional, and only you can see them.</p>
      <Card>
        <ul>
          {SHOWN.map(({ id, title, note, format }) => {
            const { first, step, least, most } = GOALS[id]
            const value = goals[id]
            return (
              <li key={id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-4">
                <span className="min-w-0 flex-[1_1_6rem]">
                  <span className="block text-row">{title}</span>
                  <span className="block text-caption text-muted">{note}</span>
                </span>
                {value === null
                  ? <button type="button" onClick={() => set(id, first)} aria-label={`Set a goal for ${title}`} className="min-h-11 rounded-control px-1 text-row font-bold text-accent hover:underline">Set a goal</button>
                  : (
                    <span className="flex flex-wrap items-center justify-end gap-1">
                      <button type="button" className={STEP} disabled={value <= least} onClick={() => set(id, value - step)} aria-label={`Less ${title}`}><Icon name="minus" className="size-5" /></button>
                      <span role="status" className="min-w-20 text-center text-row font-bold">{format(value)}</span>
                      <button type="button" className={STEP} disabled={value >= most} onClick={() => set(id, value + step)} aria-label={`More ${title}`}><Icon name="plus" className="size-5" /></button>
                      <button type="button" onClick={() => set(id, null)} aria-label={`Remove the goal for ${title}`} className="min-h-11 rounded-control px-2 text-caption font-bold text-accent hover:underline">Remove</button>
                    </span>
                  )}
              </li>
            )
          })}
        </ul>
      </Card>
      {signedIn && <Card><LinkRow to="/settings/reminders" icon="bell" title="Evening reminder" note="Can mention a water or sleep goal you haven't reached" /></Card>}
    </>
  )
}
