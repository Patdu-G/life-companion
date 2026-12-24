import { formatMonthName, monthOf } from '../lib/dates'
import { ErrorText, Pair, Select } from './ui'

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1)
const two = (n: number) => String(n).padStart(2, '0')

/** A month and a day without a year, kept as 'MM-DD'. Half of one, such as '05-', is still being chosen. */
export const isWhole = (monthDay: string) => /^\d\d-\d\d$/.test(monthDay)

export function YearlyDay({ id, label, value, onChange, error }: { id: string; label: string; value: string; onChange: (value: string) => void; error?: string }) {
  const [month = '', day = ''] = value.split('-')
  // A leap year, so February 29 can be picked.
  const days = month ? monthOf(`2024-${month}-01`).length : 31
  const change = (nextMonth: string, nextDay: string) => {
    if (!nextMonth && !nextDay) return onChange('')
    const last = nextMonth ? monthOf(`2024-${nextMonth}-01`).length : 31
    onChange(`${nextMonth}-${Number(nextDay) > last ? two(last) : nextDay}`)
  }
  return (
    <fieldset className="min-w-0" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="mb-1.5 text-caption font-semibold">{label}</legend>
      <Pair>
        <Select id={`${id}-month`} label="Month" value={month} onChange={(e) => change(e.target.value, day)}>
          <option value="">Not set</option>
          {MONTHS.map((m) => <option key={m} value={two(m)}>{formatMonthName(m)}</option>)}
        </Select>
        <Select id={`${id}-day`} label="Day" value={day} onChange={(e) => change(month, e.target.value)}>
          <option value="">Not set</option>
          {Array.from({ length: days }, (_, i) => <option key={i} value={two(i + 1)}>{i + 1}</option>)}
        </Select>
      </Pair>
      {error && <ErrorText id={`${id}-error`}>{error}</ErrorText>}
    </fieldset>
  )
}
