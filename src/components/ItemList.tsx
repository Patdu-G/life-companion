import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import type { Item } from '../lib/db'
import { nameOf, useMe } from '../lib/family'
import { addItem, boughtBefore, changeItem, clearTicked, GROCERIES, kindOf, listItems, putBack, THINGS, webLink } from '../lib/home'
import type { Family } from '../lib/sync'
import { CheckRow } from './CheckRow'
import { useToast } from './Toast'
import { Button, Card, Field, SectionHead, SmallButton } from './ui'

/** What each kind of list asks for and says. */
export const WORDS = {
  groceries: { what: 'What to buy', extra: 'How much (optional)', missing: 'Write what to buy first.', left: 'left to buy', empty: 'Nothing to buy. Add something when you run out.', again: 'Buy again' },
  things: { what: 'What to buy', extra: 'Price (optional)', missing: 'Write what to buy first.', left: 'left to buy', empty: 'Nothing here yet. Add something the house needs, like a new fan.', again: '' },
  own: { what: 'What to add', extra: 'Note (optional)', missing: 'Write what to add first.', left: 'left', empty: 'Nothing here yet. Add the first thing.', again: 'Add again' },
}
export const BAD_LINK = "That doesn't look like a web link. Copy it from the shop's page."

const FEW = 8

/** A shared list with its add form. Groceries, things to buy and the family's own lists all use it. */
export function ItemList({ list, family, heading }: { list: string; family: Family; heading?: string }) {
  const me = useMe()
  const toast = useToast()
  const kind = kindOf(list)
  const words = WORDS[kind]
  const items = useLiveQuery(() => listItems(list), [list])
  const before = useLiveQuery(() => boughtBefore(list), [list])
  const [title, setTitle] = useState('')
  const [extra, setExtra] = useState('')
  const [link, setLink] = useState('')
  const [errors, setErrors] = useState<{ title?: string; link?: string }>({})
  const [all, setAll] = useState(false)
  // On Home the form stays out of the way until someone wants it, and then open so they can add a few things in a row.
  const [open, setOpen] = useState(false)
  const Again = heading ? 'h3' : 'h2'
  if (!items || !before) return null
  const left = items.filter((item) => !item.tickedBy).length
  const count = items.length > 0 && (left ? `${left} ${words.left}` : 'All done')

  const add = async (what: string, amount: string, more?: Pick<Item, 'price' | 'link'>) => {
    try {
      if (!(await addItem(list, what, amount, me, more))) toast({ text: `${what.trim()} is already on the list` })
      return true
    } catch {
      setErrors({ title: "That didn't save. Please try again." })
      return false
    }
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const web = link.trim() ? webLink(link) : null
    const found = { title: title.trim() ? undefined : words.missing, link: link.trim() && !web ? BAD_LINK : undefined }
    setErrors(found)
    document.getElementById(found.link && !found.title ? 'link' : 'item')?.focus()
    if (found.title || found.link) return
    const more = extra.trim()
    if (!(await (kind === THINGS ? add(title, '', { price: more || null, link: web }) : add(title, more)))) return
    setTitle('')
    setExtra('')
    setLink('')
  }
  const clear = async () => {
    const ids = await clearTicked(list)
    toast({ text: ids.length === 1 ? '1 item cleared' : `${ids.length} items cleared`, undo: () => putBack(ids) })
  }

  const adding = (
    <>
      <form onSubmit={submit} noValidate className="grid gap-3">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-3">
          <Field id="item" label={words.what} autoFocus={!!heading} value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} maxLength={200} autoComplete="off" enterKeyHint="done" />
          <Field id="extra" label={words.extra} value={extra} onChange={(e) => setExtra(e.target.value)} maxLength={100} autoComplete="off" enterKeyHint="done" />
        </div>
        {kind === THINGS && <LinkField value={link} onChange={setLink} error={errors.link} />}
        <Button type="submit" look={heading || !items.length ? 'primary' : 'secondary'}>Add to the list</Button>
      </form>
      {words.again && before.length > 0 && (
        <div className="mt-4">
          <Again className="text-caption font-semibold">{words.again}</Again>
          <div className="mt-2 flex flex-wrap gap-2">
            {before.slice(0, all ? undefined : FEW).map((item) => (
              <button key={item.id} type="button" onClick={() => add(item.title, item.amount)} aria-label={`Add ${item.title} again`} className="min-h-11 max-w-full rounded-control bg-accent-soft px-4 py-2 text-caption font-bold text-accent wrap-anywhere hover:underline">
                {item.title}
              </button>
            ))}
          </div>
          {before.length > FEW && !all && <Button look="quiet" onClick={() => setAll(true)}>Show all {before.length}</Button>}
        </div>
      )}
    </>
  )

  return (
    <Card>
      {heading ? (
        <SectionHead title={heading} note={count}>
          {open
            ? <SmallButton aria-expanded="true" aria-label="Done adding" onClick={() => { setOpen(false); setErrors({}) }}>Done</SmallButton>
            : <SmallButton icon="plus" aria-expanded="false" aria-label={`Add ${heading.toLowerCase()}`} onClick={() => setOpen(true)}>Add</SmallButton>}
        </SectionHead>
      ) : count && <p className="text-caption text-muted">{count}</p>}
      {heading && open && <div className="mt-1 mb-2 rounded-card bg-surface p-3.5 shadow-[0_0_0_1px_var(--line)]">{adding}</div>}
      {items.length > 0 ? (
        <ul className="mt-1">
          {items.map((item) => {
            const who = item.tickedBy
              ? `Ticked by ${nameOf(family, item.tickedBy, me)}`
              : item.addedBy !== me && `Added by ${nameOf(family, item.addedBy, me)}`
            return (
              <CheckRow
                key={item.id}
                title={item.title}
                note={[item.amount, item.price, who].filter(Boolean).join('. ') || undefined}
                extra={item.link && <ShopLink link={item.link} title={item.title} />}
                done={!!item.tickedBy}
                onToggle={() => changeItem(item.id, { tickedBy: item.tickedBy ? null : me })}
                to={`/home/items/${item.id}`}
                from={list === GROCERIES ? '/home' : `/home/lists/${list}`}
              />
            )
          })}
        </ul>
      ) : <p className={`text-muted ${heading ? 'mt-1' : ''}`}>{words.empty}</p>}
      {left < items.length && <Button look="quiet" onClick={clear}>Clear ticked</Button>}
      {!heading && <div className="mt-3 border-t border-line pt-4">{adding}</div>}
    </Card>
  )
}

export function LinkField({ value, onChange, error }: { value: string; onChange: (value: string) => void; error?: string }) {
  return <Field id="link" label="Link to the shop (optional)" value={value} onChange={(e) => onChange(e.target.value)} error={error} maxLength={2000} inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="done" />
}

function ShopLink({ link, title }: { link: string; title: string }) {
  // Someone else may have saved this, so it's checked again and only ever opens a web page.
  const safe = webLink(link)
  if (!safe) return null
  return (
    <a href={safe} target="_blank" rel="noopener noreferrer" aria-label={`Open link for ${title}`} className="flex min-h-11 shrink-0 items-center rounded-control px-2 text-caption font-bold text-accent hover:underline">
      Open link
    </a>
  )
}
