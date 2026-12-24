/** How full the valley is, from 0 to 1. Without a goal, eight glasses fill it. */
export const fullness = (water: number, goal: number | null) => Math.min(1, water / (goal ?? 8))

/** Water between the hills, drawn on the same 390 by 318 scene. It goes behind the front bank, and rises with every glass. */
export function Lake({ full }: { full: number }) {
  return (
    <>
      <g className="lake" style={{ transform: `translateY(${full ? 60 - full * 74 : 90}px)` }}>
        <g className="wave">
          <path d="M-10 226q40-9 80 0t80 0 80 0 80 0 80 0 80 0V420H-10Z" className="fill-(--water-top)" />
          <path d="M-40 233q40-8 80 0t80 0 80 0 80 0 80 0 80 0 80 0V420H-40Z" className="fill-(--water)" />
        </g>
      </g>
      <path d="M0 286C60 270 90 300 180 298S320 270 390 280V318H0Z" className="fill-(--h3)" />
    </>
  )
}
