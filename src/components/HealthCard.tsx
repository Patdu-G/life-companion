import { useLiveQuery } from 'dexie-react-hooks'
import { changeWater, formatLength, glasses, healthOn, usesHealth } from '../lib/health'
import { HILLS } from '../lib/hills'
import { usePreferences } from '../lib/preferences'
import { fullness, Lake } from './Lake'
import { Button, ButtonLink, Pair } from './ui'

/** Water and sleep on Today. It shows once something was added in Health, so nobody gets it without asking. */
export function HealthCard({ today }: { today: string }) {
  const goal = usePreferences().preferences.healthGoals.water
  const uses = useLiveQuery(usesHealth)
  const day = useLiveQuery(() => healthOn(today), [today])
  if (!uses || !day) return null
  const { water, sleep } = day
  return (
    <section data-area="health" aria-labelledby="health" className="-mx-2 rounded-[1.625rem] bg-surface p-4 text-ink shadow-[0_0_0_1px_var(--line)]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id="health" className="text-heading">Health</h2>
        <p role="status" className="text-row font-bold">{goal ? `${water} of ${glasses(goal)}` : glasses(water)}</p>
      </div>
      <svg aria-hidden="true" viewBox="0 180 390 125" preserveAspectRatio="none" className="mt-3 h-23 w-full rounded-control bg-linear-to-b from-(--sky1) to-(--sky2)">
        <path d={HILLS[0]} className="fill-(--h1)" />
        <path d={HILLS[1]} className="fill-(--h2)" />
        <Lake full={fullness(water, goal)} />
      </svg>
      <Pair className="mt-3">
        <Button icon="plus" onClick={() => changeWater(today, 1)}>Add a glass</Button>
        {sleep
          ? <ButtonLink look="secondary" to="/health">Open Health</ButtonLink>
          : <ButtonLink look="secondary" icon="moon" to="/health/sleep" state={{ from: '/' }}>Add sleep</ButtonLink>}
      </Pair>
      <p className="mt-3 text-caption text-muted">{[sleep ? `Slept ${formatLength(sleep.amount ?? 0)}` : 'Sleep not added yet', goal && water >= goal && 'water goal reached'].filter(Boolean).join(', ')}.</p>
    </section>
  )
}
