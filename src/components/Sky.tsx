import { useLayoutEffect, type ReactNode } from 'react'
import { useNow } from '../lib/dates'
import { HILLS, HILLS_HEIGHT } from '../lib/hills'
import { paintTopBar, usePreferences } from '../lib/preferences'
import { Lake } from './Lake'
import { usePageTitle } from './ui'

const CLOUD = 'M8 40q4-16 20-13 8-15 24-7 18-3 18 12 13 0 12 12H4q-8 0 4-4z'
const STARS = [[74, 46], [86, 40], [95, 19]]

/** The sun is low in the morning and evening and highest at noon. At night the moon stays up. */
function sunPlace(now: Date, night: boolean) {
  const part = Math.min(1, Math.max(0, (now.getHours() + now.getMinutes() / 60 - 5) / 14))
  return { left: `${84 + part * 4}%`, top: night ? 14 : 38 - 28 * Math.sin(part * Math.PI) }
}

/** The painting itself. It sits at the bottom of whatever holds it, so longer words get more sky. `sunLower` leaves the top corner free. */
function Hills({ lake, sunLower }: { lake?: number; sunLower?: boolean }) {
  const night = usePreferences().shownMode === 'dark'
  const place = sunPlace(useNow(), night)
  return (
    <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-x-0 top-0 bottom-3 bg-linear-to-b from-(--sky1) to-(--sky2)" />
      {/* It stays in the corner, so the words never reach it. */}
      <span className="absolute -ml-12 scale-75 transition-[top,left] duration-1000 motion-reduce:transition-none" style={{ left: place.left, top: place.top + (sunLower ? 52 : 0) }}>
        <span className="sunrise grid size-24 place-items-center">
          <span className="sun-glow col-start-1 row-start-1 size-24 rounded-full bg-(--sun) opacity-35" />
          <span className="col-start-1 row-start-1 size-16 rounded-full bg-(--sun)" />
        </span>
        <svg viewBox="0 0 88 42" className="cloud absolute -bottom-1 -left-3 w-[70px] fill-(--sun) opacity-(--cloud)"><path d={CLOUD} /></svg>
      </span>
      <div className="absolute inset-x-0 bottom-0" style={{ height: HILLS_HEIGHT }}>
        {/* Next to words a star looks like a period, so they stay on the right, where no words are. */}
        {STARS.map(([x, y], i) => (
          <span key={x} className="absolute opacity-(--star)" style={{ left: `${x}%`, top: `${y}%` }}>
            <span className="star block size-1 rounded-full bg-(--sun)" style={{ animationDelay: `${i * 300}ms` }} />
          </span>
        ))}
        <svg viewBox="0 0 390 318" preserveAspectRatio="none" className="absolute inset-0 size-full">
          {HILLS.slice(0, lake === undefined ? 3 : 2).map((d, i) => <path key={d} d={d} className="hill" style={{ fill: `var(--h${i + 1})`, animationDelay: `${i * 90}ms` }} />)}
          {lake !== undefined && <Lake full={lake} />}
          <path d="M0 306C80 288 150 312 230 306S340 290 390 300V320H0Z" className="fill-page" />
        </svg>
      </div>
    </div>
  )
}

/** The big words at the top, the same size on every screen. They only shrink when a long amount wouldn't fit on one line. */
const bigSize = (words: string) => ({ fontSize: `min(3.125rem, ${Math.round(105 / Math.max(words.length, 1))}cqw)` })
const BIG = 'leading-none font-extrabold tracking-[-0.04em] whitespace-nowrap'

/** Two lines of words fit in the sky. A longer title is in the list below anyway. */
const twoLines = (text: string) => (text.length > 48 ? `${text.slice(0, 46).trimEnd()}…` : text)

const BLEED = 'relative isolate -mt-(--top) mx-[calc(50%-50cqw)] px-[calc(50cqw-50%)] pt-(--top)'

/** Every main screen starts its list at the same place. */
const HEADER = 'min-h-[240px] pb-[78px]'

/** Paints the bar at the top of the phone in the color of the sky while a sky is on screen. */
function useSkyBar() {
  useLayoutEffect(() => {
    document.documentElement.dataset.sky = ''
    paintTopBar()
    return () => {
      delete document.documentElement.dataset.sky
      paintTopBar()
    }
  }, [])
}

/**
 * The top of a main screen: hills in the color of that part of the app.
 * `big` is the one answer people open the screen for. Without it the title is the big thing.
 * `lake` fills the valley with water, from 0 to 1.
 */
export function SkyHeader({ title, big, text, lake }: { title: string; big?: string; text?: ReactNode; lake?: number }) {
  usePageTitle(title)
  useSkyBar()
  return (
    <header className={`${BLEED} ${HEADER}`}>
      <Hills lake={lake} />
      <h1 className={big ? 'text-row font-bold' : BIG} style={big ? undefined : bigSize(title)}>{title}</h1>
      {big && <p className={`mt-1 ${BIG}`} style={bigSize(big)}>{big}</p>}
      {text && <p className="mt-2 max-w-[max(66cqw,11rem)] text-[1.1875rem] leading-snug font-bold wrap-anywhere text-balance">{typeof text === 'string' ? twoLines(text) : text}</p>}
    </header>
  )
}

/** The same sky for Today, which has its own words and a button in the corner. */
export function Sky({ children }: { children: ReactNode }) {
  useSkyBar()
  return (
    <header className={`${BLEED} ${HEADER}`}>
      <Hills sunLower />
      {children}
    </header>
  )
}
