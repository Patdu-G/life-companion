import { useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { changeWater, glasses, healthOn } from '../lib/health'
import type { ModuleId } from '../lib/modules'
import { usePreferences } from '../lib/preferences'
import { Icon, type IconName } from './Icon'
import { useToast } from './Toast'

const LOOK = 'group flex min-h-16 w-full items-center gap-3 rounded-[1.125rem] bg-surface p-3 text-left text-row font-bold text-ink shadow-[0_0_0_1px_var(--line)] wrap-anywhere'

function Choice({ icon, area, name }: { icon: IconName; area?: ModuleId; name: string }) {
  return (
    <>
      <span data-area={area} className="grid size-[min(2.75rem,44px)] shrink-0 place-items-center rounded-control bg-accent text-surface"><Icon name={icon} /></span>
      <span className="min-w-0 group-hover:underline">{name}</span>
    </>
  )
}

/**
 * Stays above the tab bar while the screen scrolls, so adding something never takes a trip down the page.
 * It sits in the middle, because the edges have tick boxes and menus it would cover.
 */
export function AddMenu({ title = 'What do you want to add?', children }: { title?: string; children: (close: () => void) => ReactNode }) {
  const sheet = useRef<HTMLDialogElement>(null)
  const close = () => sheet.current?.close()

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => sheet.current?.showModal()}
        className="add-button sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-5 flex min-h-14 items-center gap-1.5 self-center rounded-full bg-accent pr-6 pl-5 text-[1.0625rem] font-extrabold text-surface shadow-[0_0_0_4px_var(--bg),0_8px_22px_#0005] lg:bottom-6"
      >
        <Icon name="plus" />
        Add
      </button>
      {/* The space around the sheet belongs to it, so a tap there lands on the dialog itself. */}
      <dialog ref={sheet} aria-labelledby="add" onClick={(event) => event.target === sheet.current && close()} className="sheet mx-auto mt-auto mb-0 max-h-[90dvh] w-full max-w-xl overflow-auto rounded-t-[1.75rem] bg-page p-0 text-ink backdrop:bg-black/50 lg:mb-auto lg:rounded-[1.75rem]">
        <div className="px-[min(1.25rem,20px)] pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between gap-3">
            <h2 id="add" className="text-heading">{title}</h2>
            <button type="button" onClick={close} className="min-h-11 shrink-0 rounded-control px-1 text-row font-bold text-accent hover:underline">Close</button>
          </div>
          <ul className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(9.5rem,100%),1fr))] gap-2">
            {children(close)}
          </ul>
        </div>
      </dialog>
    </>
  )
}

export function AddLink({ to, from, ...choice }: { to: string; from: string; icon: IconName; area?: ModuleId; name: string }) {
  return <li><Link to={to} state={{ from }} className={LOOK}><Choice {...choice} /></Link></li>
}

/** What Today can add, without the areas someone hid. */
export function AddButton({ today }: { today: string }) {
  const toast = useToast()
  const { hidden, healthGoals } = usePreferences().preferences

  const places: { to: string; icon: IconName; area?: ModuleId; name: string }[] = [
    { to: '/tasks/new', icon: 'check', name: 'Task' },
    { to: '/plans/new', icon: 'calendar', name: 'Plan' },
    { to: '/money/new', icon: 'money', area: 'money', name: 'Spending' },
    { to: '/people/reply', icon: 'people', area: 'people', name: 'Reply you owe' },
    { to: `/journal/${today}/edit`, icon: 'journal', area: 'journal', name: 'Journal entry' },
  ]
  const addGlass = async (close: () => void) => {
    close()
    await changeWater(today, 1)
    const { water } = await healthOn(today)
    toast({ text: healthGoals.water ? `${water} of ${glasses(healthGoals.water)}` : `${glasses(water)} today`, undo: () => changeWater(today, -1) })
  }

  return (
    <AddMenu>
      {(close) => (
        <>
          {places.filter((place) => !place.area || !hidden.includes(place.area)).map((place) => <AddLink key={place.to} from="/" {...place} />)}
          {!hidden.includes('health') && <li><button type="button" onClick={() => addGlass(close)} className={LOOK}><Choice icon="water" area="health" name="Glass of water" /></button></li>}
        </>
      )}
    </AddMenu>
  )
}
