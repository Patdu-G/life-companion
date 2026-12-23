import { addDays, formatWeekdays, monthOf, weekdayOf } from './dates'

/** How often something comes back. Monday is 1. A monthly one on the 31st falls on the last day of shorter months. */
export type Repeat = { until: string | null } & (
  | { every: 'day' }
  | { every: 'week'; weekdays: number[] }
  | { every: 'month'; monthDay: number }
)

function fallsOn(repeat: Repeat, day: string) {
  if (repeat.every === 'day') return true
  if (repeat.every === 'week') return repeat.weekdays.includes(weekdayOf(day))
  const last = monthOf(day).length
  return Number(day.slice(8)) === Math.min(repeat.monthDay, last)
}

/** The first day it falls on, from a day onward. Null when it has ended. */
export function firstOn(repeat: Repeat, from: string, skipped: string[] = []) {
  // A month is the longest gap, so a year of steps is plenty even with a run of skipped days.
  for (let day = from, i = 0; i < 400 && !(repeat.until && day > repeat.until); day = addDays(day, 1), i++) {
    if (fallsOn(repeat, day) && !skipped.includes(day)) return day
  }
  return null
}

export function daysOn(repeat: Repeat, first: string, last: string, skipped: string[] = []) {
  const days: string[] = []
  for (let day = firstOn(repeat, first, skipped); day && day <= last; day = firstOn(repeat, addDays(day, 1), skipped)) days.push(day)
  return days
}

/** Compares the rules themselves, because the account can send the same rule back with its parts in another order. */
export function sameRepeat(a: Repeat | null | undefined, b: Repeat | null | undefined) {
  const parts = (r: Repeat | null | undefined) =>
    r ? [r.every, r.until, r.every === 'week' ? r.weekdays.join() : r.every === 'month' ? r.monthDay : ''].join('|') : ''
  return parts(a) === parts(b)
}

export function repeatText(repeat: Repeat) {
  if (repeat.every === 'day') return 'Every day'
  if (repeat.every === 'month') return 'Every month'
  return repeat.weekdays.length === 7 ? 'Every day' : `Every ${formatWeekdays(repeat.weekdays)}`
}

/**
 * The id of the next one in a series: the same id with its last part counted up by one.
 * Two devices that tick the same task without internet make the same next one, not two.
 */
export const nextId = (id: string) =>
  id.slice(0, 24) + ((BigInt(`0x${id.slice(24)}`) + 1n) % (1n << 48n)).toString(16).padStart(12, '0')

