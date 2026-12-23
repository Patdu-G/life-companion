import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, ButtonLink, Card, ErrorText, Field, PageHeader } from '../components/ui'
import { amountError, categoriesOf, limitsNow, readAmount, setLimits, typedAmount } from '../lib/money'

export function MoneyLimits() {
  const limits = useLiveQuery(limitsNow)
  return (
    <>
      <PageHeader title="Monthly limits" back={{ to: '/money', label: 'Money' }} />
      <p className="text-muted">The most you want to spend on something each month. Leave the others empty. You can still go over, the app just tells you.</p>
      {limits && <Form limits={limits} />}
    </>
  )
}

function Form({ limits }: { limits: Record<string, number> }) {
  const navigate = useNavigate()
  const categories = categoriesOf('out')
  const [typed, setTyped] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(limits).map(([id, amount]) => [id, typedAmount(amount)])))
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const found = Object.fromEntries(categories.map(({ id }) => [id, typed[id]?.trim() ? amountError(typed[id]) : undefined]))
    setErrors(found)
    const firstError = categories.find(({ id }) => found[id])
    if (firstError) {
      document.getElementById(`limit-${firstError.id}`)?.focus()
      return
    }
    try {
      await setLimits(Object.fromEntries(categories.map(({ id }) => [id, readAmount(typed[id] ?? '')])))
    } catch {
      setErrors({ save: "That didn't save. Please try again." })
      return
    }
    navigate('/money', { replace: true })
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          {categories.map(({ id, name }) => (
            <Field key={id} id={`limit-${id}`} label={name} value={typed[id] ?? ''} onChange={(e) => setTyped({ ...typed, [id]: e.target.value })} error={errors[id]} maxLength={20} inputMode="decimal" autoComplete="off" enterKeyHint="done" />
          ))}
        </div>
      </Card>
      {errors.save && <ErrorText>{errors.save}</ErrorText>}
      <div className="grid gap-2">
        <Button type="submit">Save limits</Button>
        <ButtonLink look="quiet" to="/money" replace>Cancel</ButtonLink>
      </div>
    </form>
  )
}
