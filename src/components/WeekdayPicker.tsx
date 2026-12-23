import { WEEKDAYS } from '../lib/dates'
import { ErrorText } from './ui'

export function WeekdayPicker({ id, label, value, onChange, error }: {
  id: string
  label: string
  value: number[]
  onChange: (weekdays: number[]) => void
  error?: string
}) {
  return (
    <div role="group" aria-labelledby={`${id}-label`} id={id} tabIndex={-1} className="outline-none">
      <p id={`${id}-label`} className="mb-1.5 text-caption font-semibold">{label}</p>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(4rem,1fr))] gap-1.5">
        {WEEKDAYS.map((day) => (
          <label key={day.id} className="relative flex min-h-11 items-center justify-center rounded-control border-[1.5px] border-control px-1.5 text-caption font-bold transition-colors has-checked:border-accent has-checked:bg-accent has-checked:text-surface has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
            <input
              type="checkbox"
              className="sr-only"
              aria-label={day.long}
              checked={value.includes(day.id)}
              onChange={(e) => onChange(e.target.checked ? [...value, day.id].sort((a, b) => a - b) : value.filter((d) => d !== day.id))}
            />
            <span aria-hidden="true">{day.short}</span>
          </label>
        ))}
      </div>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  )
}
