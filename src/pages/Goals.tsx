import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { GoalProgress } from '../components/GoalProgress'
import { ButtonLink, Card, LinkRow, PageHeader } from '../components/ui'
import { dayOf, finishText, formatFullDay, useNow } from '../lib/dates'
import { allGoals } from '../lib/db'

export function Goals() {
  const today = dayOf(useNow())
  const goals = useLiveQuery(allGoals)
  const open = goals?.filter((g) => !g.doneOn)
  const finished = goals?.filter((g) => g.doneOn).sort((a, b) => b.doneOn!.localeCompare(a.doneOn!))
  return (
    <>
      <PageHeader title="Goals" />
      {open && finished && (
        <>
          {open.length === 0 && (
            <Card>
              <h2 className="text-heading">What do you want to do?</h2>
              <p className="mt-1 text-muted">Pick something that matters to you and split it into small steps. You can send one step at a time to Today.</p>
            </Card>
          )}
          {open.map((goal) => (
            <Link key={goal.id} to={`/goals/${goal.id}`} className="group rounded-card bg-surface p-4">
              <h2 className="text-heading wrap-anywhere group-hover:underline">{goal.title}</h2>
              <p className="text-caption text-muted">{finishText(goal.finishBy, today)}</p>
              <GoalProgress goal={goal} />
            </Link>
          ))}
          <ButtonLink to="/goals/new">{goals?.length ? 'Add a goal' : 'Add your first goal'}</ButtonLink>
          {finished.length > 0 && (
            <Card>
              <h2 className="text-heading">Finished</h2>
              {finished.map((g) => <LinkRow key={g.id} to={`/goals/${g.id}`} icon="check" title={g.title} note={formatFullDay(g.doneOn!, today)} />)}
            </Card>
          )}
        </>
      )}
    </>
  )
}
