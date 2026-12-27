import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import { MODULES, type ModuleId } from '../lib/modules'
import { Icon, type IconName } from './Icon'

export function usePageTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} | Life companion` : 'Life companion'
  }, [title])
}

export function PageHeader({ title, back }: { title: string; back?: { to: string; label: string; from?: string } }) {
  usePageTitle(title)
  return (
    <header>
      {back && (
        <Link to={back.to} state={back.from ? { from: back.from } : undefined} className="-ml-1 mb-1 inline-flex min-h-11 items-center gap-1 rounded-control pr-3 text-row font-bold text-accent">
          <Icon name="back" className="size-5" />
          {back.label}
        </Link>
      )}
      <h1 className="text-display tracking-tight text-balance wrap-anywhere">{title}</h1>
    </header>
  )
}

/** One group on a screen. Its rows are split by lines instead of sitting in a box. */
export function Card({ children }: { children: ReactNode }) {
  return <section className="[&>ul]:divide-y [&>ul]:divide-line">{children}</section>
}

/** A small colored label that says which part of the app something comes from. */
export function Tag({ area }: { area: ModuleId }) {
  return <span data-area={area} className="ml-2 inline-block whitespace-nowrap rounded-md bg-accent px-1.5 align-[1px] text-[0.8125rem] leading-snug font-bold text-surface no-underline">{MODULES.find((m) => m.id === area)!.name}</span>
}

/** Two buttons side by side, or one above the other when the words are big. */
export function Pair({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`grid grid-cols-[repeat(auto-fit,minmax(min(9.5rem,100%),1fr))] gap-2 ${className}`}>{children}</div>
}

/** A bar that fills up. The words next to it say the same, so screen readers skip it. */
export function Meter({ part, whole }: { part: number; whole: number }) {
  return (
    <span aria-hidden="true" className="block h-2.5 overflow-hidden rounded-full bg-support-soft">
      <span className={`block h-full rounded-full ${part > whole ? 'bg-late' : 'bg-support'}`} style={{ width: `${Math.max(0, Math.min(100, (part / whole) * 100))}%` }} />
    </span>
  )
}

const BUTTON = 'flex min-h-13 w-full items-center justify-center gap-2 rounded-control px-4 py-3 text-center text-row font-bold transition-colors disabled:opacity-60'
const LOOKS = {
  primary: 'bg-accent text-surface hover:bg-accent/90',
  secondary: 'border-[1.5px] border-control bg-surface text-ink hover:border-ink',
  quiet: 'text-accent hover:underline',
}
type Look = { look?: keyof typeof LOOKS; icon?: IconName }

export function Button({ look = 'primary', icon, className = '', children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & Look) {
  return <button type="button" className={`${BUTTON} ${LOOKS[look]} ${className}`} {...props}>{icon && <Icon name={icon} className="size-5" />}{children}</button>
}

export function ButtonLink({ look = 'primary', icon, className = '', children, ...props }: LinkProps & Look) {
  return <Link className={`${BUTTON} ${LOOKS[look]} ${className}`} {...props}>{icon && <Icon name={icon} className="size-5" />}{children}</Link>
}

const SMALL = 'flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-control bg-accent-soft px-3.5 text-caption font-bold text-accent hover:underline disabled:opacity-50'

/** For next to a heading or a row. The word is short, so give it an aria-label that starts with it and says the rest. */
export function SmallButton({ icon, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { icon?: IconName }) {
  return <button type="button" className={SMALL} {...props}>{icon && <Icon name={icon} className="size-5" />}{children}</button>
}

export function SmallLink({ icon, children, ...props }: LinkProps & { icon?: IconName }) {
  return <Link className={SMALL} {...props}>{icon && <Icon name={icon} className="size-5" />}{children}</Link>
}

/** A heading with a few words about its list, and what you can do with it on the right. With very big words that moves below. */
export function SectionHead({ title, note, children }: { title: ReactNode; note?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1">
      <div className="flex min-w-0 flex-[1_1_8.5rem] flex-wrap items-baseline gap-x-2.5">
        <h2 className="text-heading wrap-anywhere">{title}</h2>
        {note && <p className="text-caption text-muted">{note}</p>}
      </div>
      {children}
    </div>
  )
}

const CONTROL = 'block min-h-13 w-full min-w-0 rounded-control border-[1.5px] border-control bg-surface px-4 py-3 text-row text-ink aria-invalid:border-late'
type Labelled = { id: string; label: string; error?: string }
const errorProps = (id: string, error?: string) => ({
  id,
  'aria-invalid': error ? true : undefined,
  'aria-describedby': error ? `${id}-error` : undefined,
})

function Labelled({ id, label, error, children }: Labelled & { children: ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-caption font-semibold">{label}</label>
      {children}
      {error && <ErrorText id={`${id}-error`}>{error}</ErrorText>}
    </div>
  )
}

export function ErrorText({ id, children }: { id?: string; children: ReactNode }) {
  return <p id={id} role="alert" className="mt-1.5 text-caption font-semibold text-late">{children}</p>
}

export function Field({ id, label, error, ...input }: InputHTMLAttributes<HTMLInputElement> & Labelled) {
  return (
    <Labelled id={id} label={label} error={error}>
      <input {...errorProps(id, error)} className={`appearance-none ${CONTROL}`} {...input} />
    </Labelled>
  )
}

export function TextArea({ id, label, error, ...input }: TextareaHTMLAttributes<HTMLTextAreaElement> & Labelled) {
  return (
    <Labelled id={id} label={label} error={error}>
      <textarea {...errorProps(id, error)} className={`resize-y ${CONTROL} text-body`} {...input} />
    </Labelled>
  )
}

export function Select({ id, label, error, ...input }: SelectHTMLAttributes<HTMLSelectElement> & Labelled) {
  return (
    <Labelled id={id} label={label} error={error}>
      <span className="relative block">
        <select {...errorProps(id, error)} className={`appearance-none pr-12 ${CONTROL}`} {...input} />
        <Icon name="up" className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 rotate-180 text-muted" />
      </span>
    </Labelled>
  )
}

export function Segmented<T extends string>({ name, legend, options, value, onChange }: {
  name: string
  legend: ReactNode
  options: { id: T; name: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <fieldset className="min-w-0">
      {legend}
      <div className="flex flex-wrap gap-1 rounded-2xl border border-line bg-surface p-1">
        {options.map((option) => (
          <label
            key={option.id}
            className="relative flex min-h-12 flex-auto items-center justify-center rounded-control px-3 text-center text-row transition-colors has-checked:bg-accent has-checked:text-surface has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
          >
            <input type="radio" name={name} className="sr-only" checked={value === option.id} onChange={() => onChange(option.id)} />
            {option.name}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Moves a week or month back or forward by changing only the address. */
export function StepLink({ to, label, back = false }: { to: string; label: string; back?: boolean }) {
  return (
    <Link to={{ search: to }} replace aria-label={label} className="grid size-[min(2.75rem,52px)] shrink-0 place-items-center rounded-control text-accent hover:bg-accent-soft">
      <Icon name={back ? 'back' : 'chevron-right'} />
    </Link>
  )
}

export function LinkRow({ to, from, icon, title, note, area, mood, oneLine = false }: { to: string; from?: string; icon: IconName; title: ReactNode; note: ReactNode; area?: ModuleId; mood?: number | null; oneLine?: boolean }) {
  return (
    <Link to={to} state={from ? { from } : undefined} className="group flex min-h-16 items-center gap-[12px] border-b border-line py-2.5">
      <span
        data-area={area}
        className={`grid size-[min(2.75rem,52px)] shrink-0 place-items-center rounded-control ${!mood ? 'bg-accent text-surface' : mood === 1 ? 'text-(--on-low)' : 'text-(--on-mood)'}`}
        style={mood ? { background: `var(--m${mood})` } : undefined}
      >
        <Icon name={icon} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-row wrap-anywhere group-hover:underline">{title}</span>
        <span className={`text-caption text-muted wrap-anywhere ${oneLine ? 'line-clamp-1' : 'block'}`}>{note}</span>
      </span>
      <Icon name="chevron-right" className="size-5 text-muted" />
    </Link>
  )
}
