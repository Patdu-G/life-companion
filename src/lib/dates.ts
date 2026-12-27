import { useEffect, useState } from 'react'

// Days are plain 'YYYY-MM-DD' text and times 'HH:MM' in the person's own time zone.
// Both sort correctly as text and never shift a day the way UTC dates can.
const two = (n: number) => String(n).padStart(2, '0')

export const dayOf = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
export const timeOf = (date: Date) => `${two(date.getHours())}:${two(date.getMinutes())}`

function toDate(day: string, time = '00:00') {
  const [y, m, d] = day.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  return new Date(y, m - 1, d, h, min)
}

export function addDays(day: string, count: number) {
  const date = toDate(day)
  date.setDate(date.getDate() + count)
  return dayOf(date)
}

/** Weeks run Monday to Sunday. */
export function weekOf(day: string) {
  const monday = addDays(day, -((toDate(day).getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

export function monthOf(day: string) {
  const [y, m] = day.split('-').map(Number)
  return Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => `${day.slice(0, 8)}${two(i + 1)}`)
}

/** Day from a web address, or null when it's missing or not a real date. */
export const readDay = (text: string | null) =>
  text && /^\d{4}-\d\d-\d\d$/.test(text) && dayOf(toDate(text)) === text ? text : null

export const formatMonth = (day: string) => toDate(day).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
export const formatMonthName = (month: number) => toDate(`2024-${two(month)}-01`).toLocaleDateString('en-US', { month: 'long' })
export const formatMonthDay = (day: string) => toDate(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
export const formatWeekday = (day: string, length: 'long' | 'short' = 'long') =>
  toDate(day).toLocaleDateString('en-US', { weekday: length })

/** Monday is 1 and Sunday is 7. */
export const weekdayOf = (day: string) => toDate(day).getDay() || 7
export const WEEKDAYS = weekOf('2024-01-01').map((day, i) => ({ id: i + 1, short: formatWeekday(day, 'short'), long: formatWeekday(day) }))

export const daysBetween = (from: string, to: string) => Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000)

export function timeLeft(day: string, today: string) {
  const days = daysBetween(today, day)
  if (days < 0) return days === -1 ? '1 day late' : `${-days} days late`
  return days === 0 ? 'Due today' : days === 1 ? 'Tomorrow' : `${days} days`
}

/** The same as a headline: Today, Tomorrow, Friday or Dec 28. */
export function shortWhen(day: string, today: string) {
  const days = daysBetween(today, day)
  return days < 0 ? timeLeft(day, today) : days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : days < 7 ? formatWeekday(day) : formatMonthDay(day)
}

/** The end time to suggest after a new start: unchanged if it still fits, otherwise an hour later the same day. */
export function endAfter(start: string, end: string) {
  if (!start || !end || end > start) return end
  return start >= '23:00' ? '23:59' : `${two(Number(start.slice(0, 2)) + 1)}${start.slice(2)}`
}

export const formatDay = (day: string) =>
  toDate(day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

/** Adds the year when it isn't this one. */
export const formatFullDay = (day: string, today: string) =>
  day.slice(0, 4) === today.slice(0, 4) ? formatDay(day) : `${formatDay(day)}, ${day.slice(0, 4)}`

export const finishText = (day: string | null, today: string) =>
  !day ? 'No end date' : `${day < today ? 'Finish date was' : 'Finish by'} ${formatFullDay(day, today)}`

export const formatShortDay = (day: string) =>
  toDate(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

export const formatTime = (time: string) =>
  toDate('2000-01-01', time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

/** From one time to another, saying AM or PM once when it's the same: "5:00 to 7:00 PM". */
export function formatTimes(start: string, end: string) {
  const [from, to] = [formatTime(start), formatTime(end)]
  return `${from.slice(-2) === to.slice(-2) ? from.replace(/\s\w+$/, '') : from} to ${to}`
}

/** The current time, kept fresh so the day changes at midnight and after the phone wakes up. */
export function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const refresh = () => setNow(new Date())
    const timer = setInterval(refresh, 30_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return now
}

export const formatWeekdays = (ids: number[]) =>
  new Intl.ListFormat('en-US').format(WEEKDAYS.filter((d) => ids.includes(d.id)).map((d) => (ids.length > 2 ? d.short : d.long)))
