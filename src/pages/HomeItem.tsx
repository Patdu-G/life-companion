import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { BAD_LINK, LinkField, WORDS } from '../components/ItemList'
import { useToast } from '../components/Toast'
import { Button, ErrorText, Field, PageHeader } from '../components/ui'
import { backTo } from '../lib/back'
import { db, type Item } from '../lib/db'
import { nameOf, useFamily, useMe } from '../lib/family'
import { changeItem, kindOf, THINGS, webLink } from '../lib/home'

export function HomeItem() {
  const { id = '' } = useParams()
  const item = useLiveQuery(async () => (await db.items.get(id)) ?? null, [id])
  const from: string = useLocation().state?.from ?? '/home'
  if (item === null) return <Navigate to="/home" replace />
  return (
    <>
      <PageHeader title="Item details" back={backTo(from)} />
      {item && <Form key={id} item={item} from={from} />}
    </>
  )
}

function Form({ item, from }: { item: Item; from: string }) {
  const kind = kindOf(item.list)
  const words = WORDS[kind]
  const navigate = useNavigate()
  const toast = useToast()
  const family = useFamily()
  const me = useMe()
  const [title, setTitle] = useState(item.title)
  const [extra, setExtra] = useState((kind === THINGS ? item.price : item.amount) ?? '')
  const [link, setLink] = useState(item.link ?? '')
  const [errors, setErrors] = useState<{ title?: string; link?: string; save?: string }>({})

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const web = link.trim() ? webLink(link) : null
    const found = { title: title.trim() ? undefined : words.missing, link: link.trim() && !web ? BAD_LINK : undefined }
    setErrors(found)
    if (found.title || found.link) {
      document.getElementById(found.title ? 'title' : 'link')?.focus()
      return
    }
    try {
      await changeItem(item.id, { title: title.trim(), ...(kind === THINGS ? { price: extra.trim() || null, link: web } : { amount: extra.trim() }) })
    } catch {
      setErrors({ save: "That didn't save. Please try again." })
      return
    }
    navigate(from, { replace: true })
  }
  const remove = async () => {
    await changeItem(item.id, { deletedAt: new Date().toISOString() })
    toast({ text: 'Item deleted', undo: () => changeItem(item.id, { deletedAt: null }) })
    navigate(from, { replace: true })
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <Field id="title" label={words.what} value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} maxLength={200} autoComplete="off" enterKeyHint="done" />
      <Field id="extra" label={words.extra} value={extra} onChange={(e) => setExtra(e.target.value)} maxLength={100} autoComplete="off" enterKeyHint="done" />
      {kind === THINGS && <LinkField value={link} onChange={setLink} error={errors.link} />}
      {family && (
        <p className="text-caption text-muted">
          Added by {nameOf(family, item.addedBy, me)}{item.tickedBy && `. Ticked by ${nameOf(family, item.tickedBy, me)}`}.
        </p>
      )}
      {errors.save && <ErrorText>{errors.save}</ErrorText>}
      <div className="mt-2 grid gap-2">
        <Button type="submit">Save changes</Button>
        <Button look="secondary" onClick={remove}>Delete for everyone</Button>
      </div>
    </form>
  )
}
