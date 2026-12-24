import { useState } from 'react'
import { weekdayOf } from '../lib/dates'
import { firstOn, sameRepeat, type Repeat } from '../lib/repeats'
import { Field, Select } from './ui'
import { WeekdayPicker } from './WeekdayPicker'

type Every = 'never' | Repeat['every']
export type RepeatErrors = { weekdays?: string; until?: string }

/** The "Repeats" part of a form. `day` is the day chosen in the same form. */
export function useRepeat(saved: Repeat | null | undefined, savedDay: string | null | undefined, day: string) {
  const [every, setEvery] = useState<Every>(saved?.every ?? 'never')
  // Until someone picks weekdays, a weekly one follows the chosen day.
  const [picked, setPicked] = useState(saved?.every === 'week' ? saved.weekdays : null)
  const [until, setUntil] = useState(saved?.until ?? '')
  const weekdays = picked ?? (day ? [weekdayOf(day)] : [])

  const build = (): Repeat | null => {
    const end = { until: until || null }
    if (every === 'never') return null
    if (every === 'day') return { every, ...end }
    if (every === 'week') return { every, weekdays, ...end }
    if (every === 'year') return saved?.every === 'year' && day === savedDay ? { ...saved, ...end } : { every, month: Number(day.slice(5, 7)), monthDay: Number(day.slice(8)), ...end }
    // One set for the 31st keeps the 31st, even while it sits on the last day of a shorter month.
    return { every, monthDay: saved?.every === 'month' && day === savedDay ? saved.monthDay : Number(day.slice(8)), ...end }
  }
  const repeat = build()
  const changed = !sameRepeat(repeat, saved)
  const check = (): RepeatErrors => ({
    weekdays: every === 'week' && weekdays.length === 0 ? 'Pick at least one day.' : undefined,
    until: repeat && until && day && (changed || day !== savedDay) && !(every === 'week' && !weekdays.length) && !firstOn(repeat, day) ? 'Pick a later last day, so it happens at least once.' : undefined,
  })
  return { every, setEvery, weekdays, setPicked, until, setUntil, repeat, changed, check }
}

/** `shared` leaves out yearly, because a family member's phone may still have a version of the app that can't show it. */
export function RepeatField({ form, errors, min, shared = false }: { form: ReturnType<typeof useRepeat>; errors: RepeatErrors; min: string; shared?: boolean }) {
  return (
    <>
      <Select id="repeats" label="Repeats" value={form.every} onChange={(e) => form.setEvery(e.target.value as Every)}>
        <option value="never">Doesn't repeat</option>
        <option value="day">Every day</option>
        <option value="week">Every week</option>
        <option value="month">Every month</option>
        {!shared && <option value="year">Every year</option>}
      </Select>
      {form.every === 'week' && <WeekdayPicker id="weekdays" label="On these days" value={form.weekdays} onChange={form.setPicked} error={errors.weekdays} />}
      {form.every !== 'never' && <Field id="until" type="date" label="Last day (optional)" min={min} value={form.until} onChange={(e) => form.setUntil(e.target.value)} error={errors.until} />}
    </>
  )
}
