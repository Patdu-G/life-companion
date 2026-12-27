import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { GoalProgress } from '../components/GoalProgress'
import { SkyHeader } from '../components/Sky'
import { ButtonLink, Card, LinkRow, SectionHead, SmallLink } from '../components/ui'
import { dayOf, finishText, formatFullDay, useNow } from '../lib/dates'
import { allGoals } from '../lib/db'

export function Goals() {
  const today = dayOf(useNow())
  const goals = useLiveQuery(allGoals)
  const open = goals?.filter((g) => !g.doneOn)
  const finished = goals?.filter((g) => g.doneOn).sort((a, b) => b.doneOn!.localeCompare(a.doneOn!))
  // The one with the nearest finish date that has steps to count.
  const next = open?.find((g) => g.steps.length > 0)
  const big = !goals ? ' ' : next && `${next.steps.filter((s) => s.doneOn).length} of ${next.steps.length}`
  return (
    <>
      <SkyHeader title="Goals" big={big} text={next && `steps done for ${next.title}`} />
      {open && finished && (
        <>
          <Card>
            <SectionHead title={open.length ? 'Your goals' : 'What do you want to do?'}>
              {goals!.length > 0 && <SmallLink icon="plus" to="/goals/new" aria-label="Add a goal">Add</SmallLink>}
            </SectionHead>
            {open.length === 0 && <p className="mt-1 text-muted">Pick something that matters to you and split it into small steps. You can send one step at a time to Today.</p>}
            <ul className="divide-y divide-line">
              {open.map((goal) => (
                <li key={goal.id}>
                  <Link to={`/goals/${goal.id}`} className="group block py-3.5">
                    <h3 className="text-row wrap-anywhere group-hover:underline">{goal.title}</h3>
                    <p className="text-caption text-muted">{finishText(goal.finishBy, today)}</p>
                    <GoalProgress goal={goal} />
                  </Link>
                </li>
              ))}
            </ul>
            {goals!.length === 0 && <ButtonLink icon="plus" to="/goals/new" className="mt-3">Add your first goal</ButtonLink>}
          </Card>
          {finished.length > 0 && (
            <Card>
              <h2 className="text-heading">Finished</h2>
              {finished.map((g) => <LinkRow key={g.id} to={`/goals/${g.id}`} icon="flag" title={g.title} note={formatFullDay(g.doneOn!, today)} />)}
            </Card>
          )}
        </>
      )}
    </>
  )
}
