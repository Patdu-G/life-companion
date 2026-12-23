import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { MoodGraph } from '../components/MoodGraph'
import { Card, Meter, PageHeader, Segmented } from '../components/ui'
import { backTo } from '../lib/back'
import { addDays, dayOf, useNow } from '../lib/dates'
import { entriesBetween } from '../lib/db'
import { MOODS } from '../lib/moods'

const RANGES = [
  { id: '14', name: '2 weeks', title: 'Your last two weeks' },
  { id: '30', name: 'Month', title: 'Your last 30 days' },
  { id: '90', name: '3 months', title: 'Your last three months' },
] as const
type Range = (typeof RANGES)[number]['id']

export function Moods() {
  const today = dayOf(useNow())
  const { from = '/journal' }: { from?: string } = useLocation().state ?? {}
  const [range, setRange] = useState<Range>('30')
  const first = addDays(today, 1 - Number(range))
  const entries = useLiveQuery(() => entriesBetween(first, today), [first, today])
  const moods = entries?.filter((e) => e.mood) ?? []
  return (
    <>
      <PageHeader title="Your moods" back={backTo(from)} />
      <Segmented name="range" legend={<legend className="sr-only">How far back</legend>} options={[...RANGES]} value={range} onChange={setRange} />
      {entries && <MoodGraph first={first} last={today} entries={entries} title={RANGES.find((r) => r.id === range)!.title} />}
      {moods.length > 0 && (
        <Card>
          <h2 className="text-heading">How many days</h2>
          <ul className="mt-1">
            {[...MOODS].reverse().map((mood) => {
              const days = moods.filter((e) => e.mood === mood.id).length
              return (
                <li key={mood.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-row">
                  <Icon name={mood.icon} className="size-6 text-accent" />
                  <span className="min-w-16">{mood.name}</span>
                  <span className="flex-[1_1_5rem]"><Meter part={days} whole={moods.length} /></span>
                  <span className="min-w-16 text-right whitespace-nowrap">{days} {days === 1 ? 'day' : 'days'}</span>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
    </>
  )
}
