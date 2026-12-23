import type { GoalWithSteps } from '../lib/db'

/** One block per step, or a single bar when there are too many blocks to tell apart. */
export function GoalProgress({ goal }: { goal: GoalWithSteps }) {
  const total = goal.steps.length
  const done = goal.steps.filter((s) => s.doneOn).length
  if (total === 0) return <span className="block text-caption text-muted">No steps yet</span>
  return (
    <>
      <span aria-hidden="true" className="my-2 flex gap-1">
        {total <= 10
          ? goal.steps.map((s, i) => <span key={s.id} className={`h-2 min-w-0 flex-1 rounded-full ${i < done ? 'bg-support' : 'bg-support-soft'}`} />)
          : <span className="h-2 flex-1 overflow-hidden rounded-full bg-support-soft"><span className="block h-full rounded-full bg-support" style={{ width: `${(done / total) * 100}%` }} /></span>}
      </span>
      <span className="block text-caption text-muted">{done} of {total} {total === 1 ? 'step' : 'steps'} done</span>
    </>
  )
}
