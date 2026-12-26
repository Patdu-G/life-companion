import type { ReactNode } from 'react'
import type { ModuleId } from '../lib/modules'
import { Icon } from './Icon'

/** A card on Today that has done its job for the day, as one line. Tapping the words opens it again. */
export function SlimCard({ area, name, picture, title, note, onOpen, focus, children }: {
  area: ModuleId
  /** Says which card this is, because the line itself doesn't have its heading. */
  name: string
  picture: ReactNode
  title: string
  note: string
  onOpen: () => void
  /** The card just shrank under someone's finger or keyboard, so the focus stays with it. */
  focus: boolean
  children: ReactNode
}) {
  return (
    <section data-area={area} aria-label={name} className="-mx-2 flex flex-wrap items-center gap-3 rounded-card bg-surface p-3 text-ink shadow-[0_0_0_1px_var(--line)]">
      <span className="flex min-w-0 flex-[1_1_9rem] items-center gap-3">
        <span aria-hidden="true" className="size-11 shrink-0 overflow-hidden rounded-control">{picture}</span>
        <button type="button" aria-expanded="false" autoFocus={focus} onClick={onOpen} className="group min-h-11 min-w-0 flex-1 rounded-control text-left">
          <span className="block text-row wrap-anywhere group-hover:underline">{title}</span>
          <span className="block text-caption text-muted wrap-anywhere">{note}</span>
        </button>
      </span>
      {children}
    </section>
  )
}

/** Makes an opened card small again. */
export function ShrinkButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" aria-expanded="true" aria-label="Make this small again" onClick={onClick} className="-my-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-control text-muted hover:text-ink">
      <Icon name="up" />
    </button>
  )
}

export const SLIM_ACTION = 'flex min-h-11 items-center gap-1.5 rounded-control border-[1.5px] border-control px-3 text-caption font-bold hover:border-ink'
