import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { ModuleId } from '../lib/modules'
import { Burst, useFinished } from './Burst'
import { Icon } from './Icon'
import { MARK, STOP, useOnRoad } from './Road'
import { Tag } from './ui'

/** A row that can be ticked off, with a separate button that opens its details. */
export function CheckRow({ title, note, aside, extra, area, done, onToggle, to, from }: {
  title: string
  note?: string
  aside?: string
  /** Something to tap that doesn't tick the row, such as a web link. */
  extra?: ReactNode
  /** Which part of the app it comes from. Shown on Today's road, where everything is mixed. */
  area?: ModuleId
  done: boolean
  onToggle: () => unknown
  to: string
  from: string
}) {
  const onRoad = useOnRoad()
  const finished = useFinished(done)
  return (
    <li className="flex items-center">
      <label className={`flex min-h-14 min-w-0 flex-1 items-center gap-[12px] py-2 ${onRoad ? STOP : 'relative'}`}>
        <input type="checkbox" checked={done} onChange={onToggle} className="peer sr-only" />
        <span aria-hidden="true" className={`${onRoad ? `${MARK} bg-page` : 'relative'} grid size-[min(1.75rem,36px)] shrink-0 place-items-center rounded-[8px] border-2 border-control text-transparent transition-colors peer-checked:border-support peer-checked:bg-support peer-checked:text-surface peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent`}>
          <Icon key={finished} name="check" className={`size-[72%] ${finished ? 'pop' : ''}`} />
          <Burst count={finished} />
        </span>
        {/* With very big words the amount or date moves under the title. */}
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
          <span className="min-w-0 flex-[1_1_7.5rem]">
          <span className="block text-row wrap-anywhere">
            <span className={done ? 'text-muted line-through' : ''}>{title}</span>
            {onRoad && area && <Tag area={area} />}
          </span>
          {note && <span className="block text-caption text-muted wrap-anywhere">{note}</span>}
        </span>
        {aside && <span className="shrink-0 text-caption font-bold text-accent">{aside}</span>}
        </span>
      </label>
      {extra}
      <Link to={to} state={{ from }} aria-label={`Change ${title}`} className="grid size-11 max-w-11 shrink-0 place-items-center rounded-control text-muted hover:text-ink">
        <Icon name="menu" />
      </Link>
    </li>
  )
}
