/** A setting that is on or off. The whole row can be tapped. */
export function SwitchRow({ title, note, on, onToggle }: { title: string; note: string; on: boolean; onToggle: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onToggle} className="group flex min-h-16 w-full items-center gap-3 rounded-control py-2 text-left">
      <span className="min-w-0 flex-1">
        <span className="block text-row">{title}</span>
        <span className="block text-caption text-muted">{note}</span>
      </span>
      <span aria-hidden="true" className="flex h-8 w-13 shrink-0 items-center rounded-full border-2 border-control px-1 transition-colors group-aria-checked:border-accent group-aria-checked:bg-accent">
        <span className="size-5 rounded-full bg-control transition-transform group-aria-checked:translate-x-5 group-aria-checked:bg-surface motion-reduce:transition-none" />
      </span>
    </button>
  )
}
