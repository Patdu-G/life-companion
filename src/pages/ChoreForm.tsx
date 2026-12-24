import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { RepeatField, useRepeat, type RepeatErrors } from '../components/RepeatField'
import { useToast } from '../components/Toast'
import { Button, ButtonLink, ErrorText, Field, PageHeader, Segmented, Select } from '../components/ui'
import { backTo } from '../lib/back'
import { addChore, changeChore } from '../lib/chores'
import { addDays, dayOf, formatShortDay, useNow } from '../lib/dates'
import { db, type Chore } from '../lib/db'
import { nameOf, useFamily, useMe } from '../lib/family'
import { firstOn } from '../lib/repeats'
import type { Family } from '../lib/sync'

type When = 'today' | 'tomorrow' | 'pick'
const WHEN: { id: When; name: string }[] = [
  { id: 'today', name: 'Today' },
  { id: 'tomorrow', name: 'Tomorrow' },
  { id: 'pick', name: 'Pick a day' },
]

export function ChoreForm() {
  const { id } = useParams()
  const family = useFamily()
  const chore = useLiveQuery(async () => (id ? (await db.chores.get(id)) ?? null : null), [id])
  const from: string = useLocation().state?.from ?? '/home'
  if (family === null || (id && chore === null)) return <Navigate to="/home" replace />
  return (
    <>
      <PageHeader title={id ? 'Chore details' : 'Add a chore'} back={backTo(from)} />
      {family && chore !== undefined && <Form key={id} chore={chore ?? undefined} family={family} from={from} />}
    </>
  )
}

function Form({ chore, family, from }: { chore?: Chore; family: Family; from: string }) {
  const today = dayOf(useNow())
  const navigate = useNavigate()
  const toast = useToast()
  const me = useMe()
  // One that's still waiting belongs to today now, whatever day it was for.
  const firstDay = chore && chore.day > today ? chore.day : today
  const [title, setTitle] = useState(chore?.title ?? '')
  const [forId, setForId] = useState(family.members.some((m) => m.id === chore?.forId) ? chore!.forId! : '')
  const [when, setWhen] = useState<When>(chore ? 'pick' : 'today')
  const [picked, setPicked] = useState(firstDay)
  const [errors, setErrors] = useState<{ title?: string; day?: string; save?: string } & RepeatErrors>({})
  const chosen = when === 'today' ? today : when === 'tomorrow' ? addDays(today, 1) : picked
  const repeats = useRepeat(chore?.repeat, firstDay, chosen)
  // A finished chore has already handed its repeat and day on to the next one.
  const open = !chore?.doneOn
  const afterThis = chore?.repeat && firstOn(chore.repeat, addDays(firstDay, 1))

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const found = {
      title: title.trim() ? undefined : 'Write what needs doing first.',
      day: !open || (chosen && chosen >= today) ? undefined : 'Pick today or a later day.',
      ...(open && chosen && repeats.check()),
    }
    setErrors(found)
    const firstError = (['title', 'day', 'weekdays', 'until'] as const).find((key) => found[key])
    if (firstError) {
      document.getElementById(firstError)?.focus()
      return
    }
    const { repeat } = repeats
    // It starts on the first day that fits, so a Monday chore made on a Wednesday waits for Monday.
    const day = (repeat && (!chore || chosen !== firstDay || repeats.changed) && firstOn(repeat, chosen)) || chosen
    const what = { title: title.trim(), forId: forId || null }
    try {
      if (!chore) await addChore({ ...what, day, repeat, addedBy: me })
      else await changeChore(chore.id, { ...what, ...(open && day !== firstDay && { day }), ...(open && repeats.changed && { repeat }) })
    } catch {
      setErrors({ save: "That didn't save. Please try again." })
      return
    }
    if (open && day > today && day !== chore?.day) toast({ text: `Saved for ${formatShortDay(day)}. It's under coming up in Home.` })
    navigate(from, { replace: true })
  }

  const remove = async () => {
    if (!chore) return
    await changeChore(chore.id, { deletedAt: new Date().toISOString() })
    toast({ text: 'Chore deleted', undo: () => changeChore(chore.id, { deletedAt: null }) })
    navigate(from, { replace: true })
  }

  const skip = async () => {
    if (!chore || !afterThis) return
    const { day } = chore
    await changeChore(chore.id, { day: afterThis })
    toast({ text: `Skipped. It's back on ${formatShortDay(afterThis)}.`, undo: () => changeChore(chore.id, { day }) })
    navigate(from, { replace: true })
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <Field id="title" label="What needs doing?" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} maxLength={200} autoComplete="off" autoFocus={!chore} enterKeyHint="done" />
      <div>
        <Select id="for" label="Whose chore is it?" value={forId} onChange={(e) => setForId(e.target.value)}>
          <option value="">Anyone</option>
          {family.members.map((m) => <option key={m.id} value={m.id}>{m.name}{m.id === me && ' (you)'}</option>)}
        </Select>
        <p className="mt-1.5 text-caption text-muted">With a name, it also shows in that person's Today.</p>
      </div>
      {open && (
        <>
          {!chore && <Segmented name="when" legend={<legend className="mb-1.5 text-caption font-semibold">When?</legend>} options={WHEN} value={when} onChange={setWhen} />}
          {when === 'pick' && <Field id="day" type="date" label="Day" min={today} value={picked} onChange={(e) => setPicked(e.target.value)} error={errors.day} />}
          <RepeatField form={repeats} errors={errors} min={chosen || today} shared />
          {repeats.repeat && <p className="text-caption text-muted">If it's missed, it waits. The next one comes after someone ticks it.</p>}
        </>
      )}
      {chore && (
        <p className="text-caption text-muted">
          Added by {nameOf(family, chore.addedBy, me)}{chore.doneOn && `. Done by ${nameOf(family, chore.doneBy, me)}`}.
        </p>
      )}
      {errors.save && <ErrorText>{errors.save}</ErrorText>}
      <div className="mt-2 grid gap-2">
        <Button type="submit">{chore ? 'Save changes' : 'Save chore'}</Button>
        {afterThis && open && <Button look="secondary" onClick={skip}>Skip this time</Button>}
        {chore ? <Button look={chore.repeat ? 'quiet' : 'secondary'} onClick={remove}>Delete for everyone</Button> : <ButtonLink look="quiet" to={from} replace>Cancel</ButtonLink>}
        {chore?.repeat && <p className="text-center text-caption text-muted">Deleting also stops the repeats.</p>}
      </div>
    </form>
  )
}
