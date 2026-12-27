/** The three hills, back to front, on a scene 390 wide and 318 tall. They stretch sideways to fit, and stop just short of the foot so no thin line shows there. */
export const HILLS = [
  'M0 218C70 160 120 176 190 208S320 150 390 190V315H0Z',
  'M0 252C60 214 130 200 210 236S340 214 390 226V315H0Z',
  'M0 268C90 226 170 268 250 262S350 246 390 256V315H0Z',
]
export const SCENE = { width: 390, height: 318 }
/** How tall the scene is drawn on every screen. */
export const HILLS_HEIGHT = 160

type Point = [number, number]
const bend = ([a, b, c, d]: Point[], t: number): Point => {
  const at = (i: 0 | 1) => (1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t * t * c[i] + t ** 3 * d[i]
  return [at(0), at(1)]
}
/** The top edge of the back hill, where the road comes over the horizon. */
export const RIDGE: Point[] = [
  [[0, 218], [70, 160], [120, 176], [190, 208]] as Point[],
  [[190, 208], [260, 240], [320, 150], [390, 190]] as Point[],
].flatMap((curve, part) => Array.from({ length: 25 }, (_, i) => bend(curve, i / 24)).slice(part))

/** How far down the back hill starts at a point across, from 0 to 390. */
export function ridgeAt(x: number) {
  const i = Math.max(1, RIDGE.findIndex(([px]) => px >= x))
  const [[x0, y0], [x1, y1]] = [RIDGE[i - 1], RIDGE[i]]
  return y0 + ((y1 - y0) * (Math.min(390, Math.max(0, x)) - x0)) / (x1 - x0)
}

/** One mood as a hill, on a box 100 wide with its foot at 100. */
export const moodHill = 'M0 100C27 100 29 0 50 0S73 100 100 100Z'
