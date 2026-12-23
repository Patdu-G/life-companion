import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useToast } from '../components/Toast'
import { Button, ErrorText, Field, PageHeader } from '../components/ui'
import { db, type Item } from '../lib/db'
import { nameOf, useFamily, useMe } from '../lib/family'
import { changeItem } from '../lib/home'

export function HomeItem() {
  const { id = '' } = useParams()
  const item = useLiveQuery(async () => (await db.items.get(id)) ?? null, [id])
  if (item === null) return <Navigate to="/home" replace />
  return (
    <>
      <PageHeader title="Item details" back={{ to: '/home', label: 'Home' }} />
      {item && <Form key={id} item={item} />}
    </>
  )
}

function Form({ item }: { item: Item }) {
  const navigate = useNavigate()
  const toast = useToast()
  const family = useFamily()
  const me = useMe()
  const [title, setTitle] = useState(item.title)
  const [amount, setAmount] = useState(item.amount)
  const [errors, setErrors] = useState<{ title?: string; save?: string }>({})

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim()) {
      setErrors({ title: 'Write what to buy first.' })
      document.getElementById('title')?.focus()
      return
    }
    try {
      await changeItem(item.id, { title: title.trim(), amount: amount.trim() })
    } catch {
      setErrors({ save: "That didn't save. Please try again." })
      return
    }
    navigate('/home', { replace: true })
  }
  const remove = async () => {
    await changeItem(item.id, { deletedAt: new Date().toISOString() })
    toast({ text: 'Item deleted', undo: () => changeItem(item.id, { deletedAt: null }) })
    navigate('/home', { replace: true })
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <Field id="title" label="What to buy" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} maxLength={200} autoComplete="off" enterKeyHint="done" />
      <Field id="amount" label="How much (optional)" value={amount} onChange={(e) => setAmount(e.target.value)} maxLength={100} autoComplete="off" enterKeyHint="done" />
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
