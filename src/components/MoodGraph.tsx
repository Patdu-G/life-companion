import { useState, type PointerEvent } from 'react'
import { addDays, daysBetween, formatDay, formatMonthDay } from '../lib/dates'
import type { Entry } from '../lib/db'
import { MOODS, moodOf } from '../lib/moods'
import { Icon } from './Icon'

/** Dots on every day get crowded after this many. */
const DOTS = 31

/** Moods as a line, low to great. Days without a mood leave a dotted bridge, because nobody knows how they were. */
export function MoodGraph({ first, last, entries, title }: { first: string; last: string; entries: Entry[]; title: string }) {
  const count = daysBetween(first, last)
  const [picked, setPicked] = useState<string>()
  const points = entries
    .filter((e) => e.mood && e.day >= first && e.day <= last)
    .map((e) => ({ day: e.day, mood: e.mood!, x: (daysBetween(first, e.day) / count) * 100, y: ((5 - e.mood!) / 4) * 100 }))
  const shown = points.find((p) => p.day === picked) ?? points.at(-1)

  const pick = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - box.left) / box.width) * 100
    setPicked(points.reduce<(typeof points)[number] | undefined>((near, p) => (!near || Math.abs(p.x - x) < Math.abs(near.x - x) ? p : near), undefined)?.day)
  }

  if (!shown) return <p className="text-muted">No moods in these days yet. Tap one in Today and your line starts here.</p>
  const mood = moodOf(shown.mood)!
  return (
    <figure>
      <figcaption>
        <span className="block text-row font-bold">{title}</span>
        <span className="mt-0.5 flex items-center gap-1.5 text-caption text-muted"><Icon name={mood.icon} className="size-5 text-accent" />{formatDay(shown.day)}: {mood.name}</span>
      </figcaption>
      <ul className="sr-only">{points.map((p) => <li key={p.day}>{formatDay(p.day)}: {moodOf(p.mood)!.name}</li>)}</ul>
      <div aria-hidden="true" className="mt-5 grid grid-cols-[auto_1fr] gap-x-3">
        <div className="flex h-40 flex-col justify-between text-caption leading-none text-muted">
          {[...MOODS].reverse().map((m) => <span key={m.id} className="-my-[0.5em]">{m.name}</span>)}
        </div>
        <div onPointerDown={pick} onPointerMove={(e) => e.pointerType === 'mouse' && pick(e)} className="relative mr-2 h-40 cursor-crosshair touch-pan-y">
          {MOODS.map((m) => <span key={m.id} className="absolute inset-x-0 h-px bg-line" style={{ top: `${((5 - m.id) / 4) * 100}%` }} />)}
          <span className="absolute inset-y-0 w-px bg-control" style={{ left: `${shown.x}%` }} />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            {points.slice(1).map((p, i) => {
              const from = points[i]
              const next = addDays(from.day, 1) === p.day
              return <path key={p.day} d={`M${from.x} ${from.y}L${p.x} ${p.y}`} vectorEffect="non-scaling-stroke" fill="none" strokeLinecap="round" className="stroke-accent" strokeWidth={next ? 3 : 2} strokeDasharray={next ? undefined : '1 6'} />
            })}
          </svg>
          {points.map((p) => {
            const on = p.day === shown.day
            if (!on && count > DOTS) return null
            return <span key={p.day} className={`absolute -translate-1/2 rounded-full border-2 border-surface bg-accent ${on ? 'size-5' : 'size-3'}`} style={{ left: `${p.x}%`, top: `${p.y}%` }} />
          })}
        </div>
        <span />
        <div className="mt-3 mr-2 flex justify-between text-caption text-muted"><span>{formatMonthDay(first)}</span><span>{formatMonthDay(last)}</span></div>
      </div>
    </figure>
  )
}
