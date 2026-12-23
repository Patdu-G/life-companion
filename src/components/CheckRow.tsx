import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from './Icon'

/** A row that can be ticked off, with a separate button that opens its details. */
export function CheckRow({ title, note, aside, extra, done, onToggle, to, from }: {
  title: string
  note?: string
  aside?: string
  /** Something to tap that doesn't tick the row, such as a web link. */
  extra?: ReactNode
  done: boolean
  onToggle: () => unknown
  to: string
  from: string
}) {
  return (
    <li className="flex items-center">
      <label className="relative flex min-h-13 min-w-0 flex-1 items-center gap-3 py-2">
        <input type="checkbox" checked={done} onChange={onToggle} className="peer sr-only" />
        <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-lg border-2 border-control text-transparent transition-colors peer-checked:border-support peer-checked:bg-support peer-checked:text-surface peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent">
          <Icon name="check" className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block text-row wrap-anywhere ${done ? 'text-muted line-through' : ''}`}>{title}</span>
          {note && <span className="block text-caption text-muted wrap-anywhere">{note}</span>}
        </span>
        {aside && <span className="shrink-0 text-caption font-bold text-accent">{aside}</span>}
      </label>
      {extra}
      <Link to={to} state={{ from }} aria-label={`Change ${title}`} className="grid size-11 shrink-0 place-items-center rounded-control text-muted hover:text-ink">
        <Icon name="menu" />
      </Link>
    </li>
  )
}
