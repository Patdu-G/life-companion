import { useState } from 'react'

const RAYS = [0, 45, 90, 135, 180, 225, 270, 315]
const COLORS = ['var(--m5)', 'var(--accent)', 'var(--m4)']

/** Little rays that fly out once. `count` goes up each time there's something to celebrate. */
export function Burst({ count }: { count: number }) {
  if (!count) return null
  return (
    <span key={count} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 z-10">
      {RAYS.map((turn, i) => (
        <span key={turn} className="burst absolute -mt-1 -ml-1 h-3 w-2 rounded-full opacity-0" style={{ '--turn': `${turn}deg`, background: COLORS[i % 3] } as React.CSSProperties} />
      ))}
    </span>
  )
}

/** Counts how often something went from not done to done while on screen. */
export function useFinished(done: boolean) {
  const [state, setState] = useState({ done, count: 0 })
  if (state.done !== done) setState({ done, count: state.count + (done ? 1 : 0) })
  return state.count
}
