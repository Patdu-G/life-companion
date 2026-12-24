import { formatTime } from '../lib/dates'
import { Icon } from './Icon'

/** The strip goes from 8 in the evening to noon. */
const FROM = 20 * 60
const LONG = 16 * 60
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
const between = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value))

/** One night, from dusk to morning, with the sleep on it. The words beside it say the same. */
export function NightStrip({ start, end }: { start: string; end: string }) {
  const at = (time: string) => between((((minutes(time) - FROM + 24 * 60) % (24 * 60)) / LONG) * 100, 3, 97)
  // Sleep that goes on past noon, or starts in the afternoon, stops at the edge. The times are written below it.
  const left = Math.min(at(start), 89)
  const width = Math.max(8, (at(end) > left ? at(end) : 97) - left)
  return (
    <span aria-hidden="true" className="night relative block h-21 overflow-hidden rounded-card">
      <span className="absolute top-4 grid h-7 min-w-7 place-items-center rounded-full bg-(--moon) text-(--night) transition-[left,width] duration-300 motion-reduce:transition-none" style={{ left: `${left}%`, width: `${width}%` }}>
        <Icon name="moon" className="size-5" />
      </span>
      <span className="absolute inset-x-3 bottom-2 flex justify-between gap-2 text-[min(0.75rem,4.5vw)] leading-snug font-bold text-white">
        <span className="rounded-full bg-(--night) px-2 py-0.5">{formatTime(start)}</span>
        <span className="rounded-full bg-(--night) px-2 py-0.5">{formatTime(end)}</span>
      </span>
    </span>
  )
}
