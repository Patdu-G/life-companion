import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useToast } from '../components/Toast'
import { Button, ButtonLink, Field, PageHeader } from '../components/ui'
import { db, type NamedList } from '../lib/db'
import { useFamily, useMe } from '../lib/family'
import { addList, changeList, namedLists } from '../lib/home'

export function HomeListForm() {
  const { id } = useParams()
  const from: string | undefined = useLocation().state?.from
  const family = useFamily()
  const list = useLiveQuery(async () => (id ? (await db.lists.get(id)) ?? null : null), [id])
  if (family === null || (id && list === null)) return <Navigate to="/home" replace />
  return (
    <>
      <PageHeader title={id ? 'List details' : 'Make a list'} back={id ? { to: `/home/lists/${id}`, label: 'List', from } : { to: '/home', label: 'Home' }} />
      {family && list !== undefined && <Form key={id} list={list ?? undefined} />}
    </>
  )
}

function Form({ list }: { list?: NamedList }) {
  const navigate = useNavigate()
  const from: string = useLocation().state?.from ?? '/home'
  const toast = useToast()
  const me = useMe()
  const [title, setTitle] = useState(list?.title ?? '')
  const [error, setError] = useState<string>()

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const name = title.trim()
    const others = (await namedLists()).filter((l) => l.id !== list?.id).map((l) => l.title)
    const taken = ['Groceries', 'Things to buy', ...others].some((other) => other.toLowerCase() === name.toLowerCase())
    if (!name || taken) {
      setError(name ? 'You already have a list with that name.' : 'Give the list a name first.')
      document.getElementById('title')?.focus()
      return
    }
    try {
      if (list) await changeList(list.id, { title: name })
      navigate(`/home/lists/${list?.id ?? (await addList(name, me))}`, { replace: true, state: { from } })
    } catch {
      setError("That didn't save. Please try again.")
    }
  }
  const remove = async () => {
    if (!list) return
    await changeList(list.id, { deletedAt: new Date().toISOString() })
    toast({ text: 'List deleted', undo: () => changeList(list.id, { deletedAt: null }) })
    navigate('/home', { replace: true })
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <Field id="title" label="Name of the list" value={title} onChange={(e) => setTitle(e.target.value)} error={error} maxLength={60} autoComplete="off" autoFocus={!list} enterKeyHint="done" />
      <p className="text-caption text-muted">{list ? 'Deleting it also takes away everything on it, for everyone.' : 'Like "Packing for the trip" or "Birthday party". Your family can see and change it too.'}</p>
      <div className="mt-2 grid gap-2">
        <Button type="submit">{list ? 'Save changes' : 'Save list'}</Button>
        {list ? <Button look="secondary" onClick={remove}>Delete for everyone</Button> : <ButtonLink look="quiet" to="/home" replace>Cancel</ButtonLink>}
      </div>
    </form>
  )
}
