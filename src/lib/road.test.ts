import { describe, expect, it } from 'vitest'
import { arrangeDay, drawRoad } from './road'

const slot = (title: string, start: string, end: string) => ({ title, start, end })
const item = (id: string) => ({ id })
const names = (stops: ReturnType<typeof arrangeDay<ReturnType<typeof slot>, { id: string }>>) =>
  stops.map((s) => (s.type === 'slot' ? `${s.slot.title} ${s.when}` : s.type === 'sun' ? 'sun' : s.item.id))
const none = new Set<string>()

describe('arrangeDay', () => {
  const day = [slot('Gym', '07:00', '08:00'), slot('Class', '10:00', '11:30'), slot('Dentist', '14:00', '15:00'), slot('Movie', '19:30', '21:30')]

  it('puts done things behind now and spreads the rest over the free gaps', () => {
    expect(names(arrangeDay(day, ['bank', 'paper', 'trash', 'phone'].map(item), '10:40', new Set(['bank'])))).toEqual([
      'Gym past', 'bank', 'Class now', 'paper', 'Dentist later', 'trash', 'Movie later', 'phone',
    ])
  })
  it('shows the sun when nothing is on now', () => {
    expect(names(arrangeDay(day, [], '09:00', none))).toEqual(['Gym past', 'sun', 'Class later', 'Dentist later', 'Movie later'])
  })
  it('leaves short breaks alone', () => {
    const busy = [slot('A', '09:00', '10:00'), slot('B', '10:15', '11:00')]
    expect(names(arrangeDay(busy, ['x', 'y'].map(item), '09:30', none))).toEqual(['A now', 'B later', 'x', 'y'])
  })
  it('keeps everything exactly once, in every order of day', () => {
    for (const now of ['00:00', '07:30', '12:00', '23:59']) {
      const found = names(arrangeDay(day, ['a', 'b', 'c', 'd', 'e'].map(item), now, new Set(['c'])))
      expect(found.filter((n) => n.length === 1).sort()).toEqual(['a', 'b', 'c', 'd', 'e'])
      expect(found.filter((n) => / (past|now|later)$/.test(n))).toHaveLength(4)
    }
  })
  it('works on an empty day', () => {
    expect(names(arrangeDay([], [], '09:00', none))).toEqual(['sun'])
  })
})

describe('drawRoad', () => {
  it('draws clean shapes on small phones and wide screens', () => {
    for (const [across, left] of [[320, 20], [390, 20], [1040, 204], [2200, 784]]) {
      const { road, dashes, ground, center } = drawRoad({ height: 500, left, across })
      for (const path of [road, dashes, ground]) expect(path).not.toMatch(/NaN|Infinity/)
      // Stops stay left of the words, which start 84px in.
      for (let y = 29; y < 500; y += 7) expect(center(y)).toBeGreaterThan(18), expect(center(y)).toBeLessThan(62)
    }
  })
})
