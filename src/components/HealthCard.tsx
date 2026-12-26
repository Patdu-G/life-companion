import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { changeWater, formatLength, glasses, healthOn, usesHealth } from '../lib/health'
import { HILLS } from '../lib/hills'
import { usePreferences } from '../lib/preferences'
import { Icon } from './Icon'
import { fullness, Lake } from './Lake'
import { ShrinkButton, SLIM_ACTION, SlimCard } from './SlimCard'
import { Button, ButtonLink, Pair } from './ui'

function Picture({ full, className }: { full: number; className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 180 390 125" preserveAspectRatio="none" className={`w-full bg-linear-to-b from-(--sky1) to-(--sky2) ${className}`}>
      <path d={HILLS[0]} className="fill-(--h1)" />
      <path d={HILLS[1]} className="fill-(--h2)" />
      <Lake full={full} />
    </svg>
  )
}

/**
 * Water and sleep on Today. It shows once something was added in Health, so nobody gets it without asking,
 * and shrinks to a line when the night is in. Water goes on all day, so the line can still add a glass.
 */
export function HealthCard({ today }: { today: string }) {
  const goal = usePreferences().preferences.healthGoals.water
  const uses = useLiveQuery(usesHealth)
  const day = useLiveQuery(() => healthOn(today), [today])
  const [open, setOpen] = useState(false)
  const [touched, setTouched] = useState(false)
  if (!uses || !day) return null
  const { water, sleep } = day
  const count = goal ? `${water} of ${glasses(goal)}` : glasses(water)
  const full = fullness(water, goal)
  const show = (next: boolean) => {
    setOpen(next)
    setTouched(true)
  }

  if (sleep && !open) return (
    <SlimCard area="health" name="Health" picture={<Picture full={full} className="h-full" />} title={count} note={`Slept ${formatLength(sleep.amount ?? 0)}`} onOpen={() => show(true)} focus={touched}>
      <button type="button" onClick={() => changeWater(today, 1)} className={SLIM_ACTION} aria-label="Add a glass"><Icon name="plus" className="size-5" />Glass</button>
    </SlimCard>
  )
  return (
    <section data-area="health" aria-labelledby="health" className="-mx-2 rounded-[1.625rem] bg-surface p-4 text-ink shadow-[0_0_0_1px_var(--line)]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4">
          <h2 id="health" className="text-heading">Health</h2>
          <p role="status" className="text-row font-bold">{count}</p>
        </div>
        {sleep && <ShrinkButton onClick={() => show(false)} />}
      </div>
      <Picture full={full} className="mt-3 h-23 rounded-control" />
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
