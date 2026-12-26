import { useLayoutEffect, type ReactNode } from 'react'
import { useNow } from '../lib/dates'
import { HILLS } from '../lib/hills'
import { paintTopBar, usePreferences } from '../lib/preferences'
import { Lake } from './Lake'
import { usePageTitle } from './ui'

const CLOUD = 'M8 40q4-16 20-13 8-15 24-7 18-3 18 12 13 0 12 12H4q-8 0 4-4z'
const STARS = [[10, 47], [31, 10], [54, 38], [64, 8], [85, 47], [95, 19], [44, 50]]

/** The sun is low in the morning and evening and highest at noon. At night the moon stays up. */
function sunPlace(now: Date, night: boolean) {
  const part = Math.min(1, Math.max(0, (now.getHours() + now.getMinutes() / 60 - 5) / 14))
  return { left: `${76 + part * 10}%`, top: night ? 88 : 184 - 100 * Math.sin(part * Math.PI) }
}

/** The painting itself. It sits at the bottom of whatever holds it, so longer words get more sky. */
export function Hills({ sun = true, lake, low = false }: { sun?: boolean; lake?: number; low?: boolean }) {
  const night = usePreferences().shownMode === 'dark'
  const place = sunPlace(useNow(), night)
  return (
    <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-x-0 top-0 bottom-3 bg-linear-to-b from-(--sky1) to-(--sky2)" />
      <div className={`absolute inset-x-0 bottom-0 ${low ? 'h-[180px]' : 'h-[318px]'}`}>
        {STARS.map(([x, y], i) => (
          <span key={x} className="absolute opacity-(--star)" style={{ left: `${x}%`, top: `${y}%` }}>
            <span className="star block size-1 rounded-full bg-(--sun)" style={{ animationDelay: `${i * 300}ms` }} />
          </span>
        ))}
        {sun && (
          <span className={`absolute -ml-12 transition-[top,left] duration-1000 motion-reduce:transition-none ${low ? 'scale-75' : ''}`} style={low ? { ...place, top: place.top / 2 - 34 } : place}>
            <span className="sunrise grid size-24 place-items-center">
              <span className="sun-glow col-start-1 row-start-1 size-24 rounded-full bg-(--sun) opacity-35" />
              <span className="col-start-1 row-start-1 size-16 rounded-full bg-(--sun)" />
            </span>
          </span>
        )}
        {!low && <>
          <svg viewBox="0 0 88 42" className="cloud absolute top-[128px] left-[50%] w-[88px] fill-(--sun) opacity-(--cloud)"><path d={CLOUD} /></svg>
          <svg viewBox="0 0 88 42" className="cloud cloud-slow absolute top-[140px] left-[5%] w-[62px] fill-(--sun) opacity-(--cloud)"><path d={CLOUD} /></svg>
        </>}
        <svg viewBox="0 0 390 318" preserveAspectRatio="none" className="absolute inset-0 size-full">
          {HILLS.slice(0, lake === undefined ? 3 : 2).map((d, i) => <path key={d} d={d} className="hill" style={{ fill: `var(--h${i + 1})`, animationDelay: `${i * 90}ms` }} />)}
          {lake !== undefined && <Lake full={lake} />}
          <path d="M0 306C80 288 150 312 230 306S340 290 390 300V320H0Z" className="fill-page" />
        </svg>
      </div>
    </div>
  )
}

/** Fits a short answer on one line, however long the amount or the word is. */
export function Big({ children }: { children: string }) {
  return (
    <p className="mt-1 leading-none font-extrabold tracking-[-0.04em] whitespace-nowrap" style={{ fontSize: `min(${/^\D+$/.test(children) ? 3.125 : 3.625}rem, ${Math.round(125 / Math.max(children.length, 1))}cqw)` }}>
      {children}
    </p>
  )
}

const BLEED = 'relative isolate -mt-(--top) mx-[calc(50%-50cqw)] px-[calc(50cqw-50%)] pt-(--top)'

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
 * `lake` fills the valley with water, from 0 to 1. `low` is for screens with nothing to say up there, so their list starts sooner.
 */
export function SkyHeader({ title, big, text, lake, low = false }: { title: string; big?: string; text?: ReactNode; lake?: number; low?: boolean }) {
  usePageTitle(title)
  useSkyBar()
  return (
    <header className={`${BLEED} ${low ? 'min-h-[180px] pb-[100px]' : 'min-h-[318px] pb-[180px]'}`}>
      <Hills lake={lake} low={low} />
      <h1 className={big ? 'text-row font-bold' : 'text-display tracking-tight'}>{title}</h1>
      {big && <Big>{big}</Big>}
      {text && <p className={`max-w-[15rem] text-[1.1875rem] leading-snug font-bold wrap-anywhere text-balance ${big ? 'mt-2' : 'mt-1'}`}>{text}</p>}
    </header>
  )
}

/** The same sky for screens that draw their own scene, such as Today and Journal. */
export function Sky({ hills = true, className = '', children }: { hills?: boolean; className?: string; children: ReactNode }) {
  useSkyBar()
  return (
    <header className={`${BLEED} ${className}`}>
      {hills ? <Hills /> : <SkyOnly />}
      {children}
    </header>
  )
}

function SkyOnly() {
  return (
    <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden bg-linear-to-b from-(--sky1) to-(--sky2)">
      {STARS.map(([x, y], i) => (
        <span key={x} className="absolute opacity-(--star)" style={{ left: `${x}%`, top: y * 3 }}>
          <span className="star block size-1 rounded-full bg-(--sun)" style={{ animationDelay: `${i * 300}ms` }} />
        </span>
      ))}
      <span className="absolute top-[18px] left-[76%] size-14 rounded-full bg-(--sun)" />
      <svg viewBox="0 0 88 42" className="cloud absolute top-[84px] left-[74%] w-[70px] fill-(--sun) opacity-(--cloud)"><path d={CLOUD} /></svg>
    </div>
  )
}
