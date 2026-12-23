import type { ReactNode } from 'react'
import { MOODS, type MoodId } from '../lib/moods'
import { Icon } from './Icon'

/** Tapping the chosen mood again clears it, because a mood is optional. */
export function MoodPicker({ legend, value, onChange }: { legend: ReactNode; value: MoodId | null; onChange: (mood: MoodId | null) => void }) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-heading">{legend}</legend>
      <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(2.75rem,1fr))] gap-1.5">
        {MOODS.map((mood) => (
          <label key={mood.id} className="relative flex min-h-17 flex-col items-center justify-center gap-1 rounded-control border-[1.5px] border-control text-caption font-bold transition-colors has-checked:border-accent has-checked:bg-accent has-checked:text-surface has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
            <input
              type="radio"
              name="mood"
              className="sr-only"
              checked={value === mood.id}
              onChange={() => onChange(mood.id)}
              onClick={() => value === mood.id && onChange(null)}
            />
            <Icon name={mood.icon} />
            {mood.name}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
