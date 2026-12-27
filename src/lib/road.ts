import { HILLS_HEIGHT, RIDGE, ridgeAt, SCENE } from './hills'

// Today is drawn as a road. This file decides what stands where on it, and draws it.

export type Stop<S, L> = { type: 'slot'; slot: S; when: 'past' | 'now' | 'later' } | { type: 'loose'; item: L } | { type: 'sun' }

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
/** Shorter breaks than this are for getting from one thing to the next. */
const GAP = 30

/**
 * Puts plans and classes in order of time, and spreads things without a time over the free gaps after now.
 * `behind` holds what was already done when the screen opened. Something ticked just now stays where it is,
 * so nothing jumps away under a finger.
 */
export function arrangeDay<S extends { start: string; end: string }, L extends { id: string }>(slots: S[], loose: L[], now: string, behind: ReadonlySet<string>): Stop<S, L>[] {
  const past = slots.filter((s) => s.end <= now)
  const current = slots.filter((s) => s.start <= now && now < s.end)
  const later = slots.filter((s) => s.start > now)
  const ahead = loose.filter((item) => !behind.has(item.id))

  let free = current.reduce((end, s) => (s.end > end ? s.end : end), now)
  const gaps: number[] = []
  later.forEach((slot, i) => {
    if (minutes(slot.start) - minutes(free) >= GAP) gaps.push(i)
    if (slot.end > free) free = slot.end
  })
  gaps.push(later.length)
  const inGap = (gap: number): Stop<S, L>[] =>
    ahead.filter((_, i) => gaps[Math.floor((i * gaps.length) / ahead.length)] === gap).map((item) => ({ type: 'loose', item }))

  return [
    ...past.map((slot) => ({ type: 'slot' as const, slot, when: 'past' as const })),
    ...loose.filter((item) => behind.has(item.id)).map((item) => ({ type: 'loose' as const, item })),
    ...(current.length ? current.map((slot) => ({ type: 'slot' as const, slot, when: 'now' as const })) : [{ type: 'sun' as const }]),
    ...later.flatMap((slot, i) => [...inGap(i), { type: 'slot' as const, slot, when: 'later' as const }]),
    ...inGap(later.length),
  ]
}

/** Where the road crosses the horizon, measured from the left edge of the list. */
const START = 205
const FULL = 29
const STEP = 3

/**
 * The road, from the horizon down past every stop. Zero is the top of the list, which is also the foot of the hills.
 * `left` and `across` say where the list sits in the sky, because the hills stretch over the whole width.
 */
export function drawRoad({ height, left, across }: { height: number; left: number; across: number }) {
  const toScene = (x: number) => ((left + x) / across) * SCENE.width
  const fromFoot = (y: number) => (y / SCENE.height - 1) * HILLS_HEIGHT
  const top = Math.min(fromFoot(ridgeAt(toScene(START))) - 6, -50)
  const near = (y: number) => Math.min(1, Math.max(0, (y - top) / (FULL - top)))
  const center = (y: number) => {
    const u = near(y)
    return 40 + Math.sin(((y - FULL) / 57) * 1.05 + 0.4) * 18 * u + (1 - u) ** 2.2 * (START - 40) + Math.sin(u * Math.PI * 2) * 16 * (1 - u)
  }
  const width = (y: number) => 1.6 + 12 * near(y) ** 1.25

  const line: [number, number][] = []
  for (let y = top; y <= height; y += STEP) line.push([center(y), y])
  const side = (from: number, to: number, share: number) =>
    line.slice(from, to).map(([x, y], i) => {
      const [ax, ay] = line[Math.max(0, from + i - 1)]
      const [bx, by] = line[Math.min(line.length - 1, from + i + 1)]
      const length = Math.hypot(bx - ax, by - ay) || 1
      const half = (width(y) * share) / 2
      return `${(x - ((by - ay) / length) * half).toFixed(1)} ${(y + ((bx - ax) / length) * half).toFixed(1)}`
    })
  const shape = (from: number, to: number, share: number) => `M${[...side(from, to, share), ...side(from, to, -share).reverse()].join('L')}Z`

  // Dashes get longer as the road comes closer.
  let dashes = ''
  let run = 0
  let on = false
  let start = 0
  for (let i = 1; i < line.length; i++) {
    run += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])
    if (run < width(line[i][1]) * (on ? 0.62 : 0.75)) continue
    if (on && width(line[i][1]) > 4) dashes += shape(start, i + 1, 0.15)
    on = !on
    start = i
    run = 0
  }
  const horizon = RIDGE.map(([x, y]) => `${((x / SCENE.width) * across - left).toFixed(1)} ${fromFoot(y).toFixed(1)}`)
  return { road: shape(0, line.length, 1), dashes, ground: `M${horizon.join('L')}V${height}H${-left}Z`, center }
}
