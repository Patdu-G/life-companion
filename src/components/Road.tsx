import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { drawRoad } from '../lib/road'
import { HILLS_HEIGHT } from '../lib/hills'

const OnRoad = createContext(false)
/** True for rows that stand on Today's road, where the tick box sits on the road itself. */
export const useOnRoad = () => useContext(OnRoad)

/** What every stop shares: words that start past the road, and a mark on it. The road sets --x. */
export const STOP = 'relative pl-[84px]'
export const MARK = 'absolute top-1/2 left-(--x,40px) -translate-x-1/2 -translate-y-1/2'

/** A list drawn as a road that comes down from the hills right above it. */
export function Road({ children }: { children: ReactNode }) {
  const list = useRef<HTMLUListElement>(null)
  const [size, setSize] = useState<{ height: number; left: number; across: number }>()

  useLayoutEffect(() => {
    const ul = list.current!
    const measure = () => {
      const sky = ul.closest('main')!.parentElement!.getBoundingClientRect()
      const box = ul.getBoundingClientRect()
      // The road ends under the last stop's mark.
      const end = ul.lastElementChild as HTMLElement
      const next = { height: Math.round(end.offsetTop + end.offsetHeight / 2), left: Math.round(box.left - sky.left), across: Math.round(sky.width) }
      setSize((old) => (old && old.height === next.height && old.left === next.left && old.across === next.across ? old : next))
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(ul)
    return () => watch.disconnect()
  }, [])

  const drawn = size && drawRoad(size)
  // Runs after every render, because rows can come, go or grow.
  useLayoutEffect(() => {
    if (!drawn) return
    for (const row of list.current!.children as HTMLCollectionOf<HTMLElement>) row.style.setProperty('--x', `${drawn.center(row.offsetTop + row.offsetHeight / 2).toFixed(1)}px`)
  })

  return (
    <div className="relative -mt-6">
      {drawn && (
        <svg aria-hidden="true" width={size.across} height={size.height + HILLS_HEIGHT} viewBox={`${-size.left} ${-HILLS_HEIGHT} ${size.across} ${size.height + HILLS_HEIGHT}`} className="pointer-events-none absolute max-w-none" style={{ left: -size.left, top: -HILLS_HEIGHT }}>
          <clipPath id="ground"><path d={drawn.ground} /></clipPath>
          <g clipPath="url(#ground)">
            <path d={drawn.road} className="fill-(--trail)" />
            <path d={drawn.dashes} className="fill-page" />
          </g>
        </svg>
      )}
      <OnRoad value={true}>
        <ul ref={list} className="relative">{children}</ul>
      </OnRoad>
    </div>
  )
}
