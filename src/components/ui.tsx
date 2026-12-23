import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import { Icon, type IconName } from './Icon'

export function usePageTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} | Life companion` : 'Life companion'
  }, [title])
}

export function PageHeader({ title, back }: { title: string; back?: { to: string; label: string } }) {
  usePageTitle(title)
  return (
    <header>
      {back && (
        <Link to={back.to} className="-ml-1 mb-1 inline-flex min-h-11 items-center gap-1 rounded-control pr-3 text-row font-bold text-accent">
          <Icon name="back" className="size-5" />
          {back.label}
        </Link>
      )}
      <h1 className="text-display tracking-tight text-balance wrap-anywhere">{title}</h1>
    </header>
  )
}

export function Card({ children }: { children: ReactNode }) {
  return <section className="rounded-card bg-surface p-4">{children}</section>
}

/** A bar that fills up. The words next to it say the same, so screen readers skip it. */
export function Meter({ part, whole }: { part: number; whole: number }) {
  return (
    <span aria-hidden="true" className="block h-2 overflow-hidden rounded-full bg-support-soft">
      <span className={`block h-full rounded-full ${part > whole ? 'bg-accent' : 'bg-support'}`} style={{ width: `${Math.max(0, Math.min(100, (part / whole) * 100))}%` }} />
    </span>
  )
}

const BUTTON = 'flex min-h-13 w-full items-center justify-center rounded-control px-4 py-3 text-center text-row font-bold transition-colors disabled:opacity-60'
const LOOKS = {
  primary: 'bg-accent text-surface hover:bg-accent/90',
  secondary: 'border-[1.5px] border-control bg-surface text-ink hover:border-ink',
  quiet: 'text-accent hover:underline',
}
type Look = { look?: keyof typeof LOOKS }

export function Button({ look = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & Look) {
  return <button type="button" className={`${BUTTON} ${LOOKS[look]} ${className}`} {...props} />
}

export function ButtonLink({ look = 'primary', className = '', ...props }: LinkProps & Look) {
  return <Link className={`${BUTTON} ${LOOKS[look]} ${className}`} {...props} />
}

const CONTROL = 'block min-h-13 w-full min-w-0 rounded-control border-[1.5px] border-control bg-surface px-4 py-3 text-row text-ink aria-invalid:border-accent'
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
  return <p id={id} role="alert" className="mt-1.5 text-caption font-semibold text-accent">{children}</p>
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
      <select {...errorProps(id, error)} className={CONTROL} {...input} />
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
    <Link to={{ search: to }} replace aria-label={label} className="grid size-11 place-items-center rounded-control text-accent hover:bg-accent-soft">
      <Icon name={back ? 'back' : 'chevron-right'} />
    </Link>
  )
}

export function LinkRow({ to, from, icon, title, note, oneLine = false }: { to: string; from?: string; icon: IconName; title: string; note: string; oneLine?: boolean }) {
  return (
    <Link to={to} state={from ? { from } : undefined} className="group flex min-h-16 items-center gap-3 rounded-control py-2">
      <span className="grid size-11 shrink-0 place-items-center rounded-control bg-accent-soft text-accent">
        <Icon name={icon} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-row group-hover:underline">{title}</span>
        <span className={`text-caption text-muted wrap-anywhere ${oneLine ? 'line-clamp-1' : 'block'}`}>{note}</span>
      </span>
      <Icon name="chevron-right" className="size-5 text-muted" />
    </Link>
  )
}
