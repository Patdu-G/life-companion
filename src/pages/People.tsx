import { useLiveQuery } from 'dexie-react-hooks'
import { ReplyRow } from '../components/ReplyRow'
import { SkyHeader } from '../components/Sky'
import { ButtonLink, Card, LinkRow, SectionHead, SmallLink } from '../components/ui'
import { dayOf, formatDay, shortWhen, useNow } from '../lib/dates'
import { peopleByNext, repliesNow } from '../lib/people'

export function People() {
  const today = dayOf(useNow())
  const people = useLiveQuery(() => peopleByNext(today), [today])
  const replies = useLiveQuery(() => repliesNow(today), [today])
  const next = people?.[0]?.next
  return (
    <>
      <SkyHeader title="People" big={!people ? ' ' : next ? shortWhen(next.day, today) : undefined} text={next?.title} />
      {people && replies && (
        <>
          {people.length === 0 && (
            <Card>
              <h2 className="text-heading">Who do you want to remember?</h2>
              <p className="mt-1 text-muted">Add birthdays and other yearly days, and we'll tell you a week before. Only you can see this, even in a family.</p>
              <ButtonLink icon="plus" to="/people/new" className="mt-3">Add someone</ButtonLink>
            </Card>
          )}
          <Card>
            <SectionHead title="Replies you owe"><SmallLink icon="plus" to="/people/reply" state={{ from: '/people' }} aria-label="Add a reply you owe">Add</SmallLink></SectionHead>
            {replies.length > 0
              ? <ul className="mt-1">{replies.map((person) => <ReplyRow key={person.id} person={person} today={today} from="/people" />)}</ul>
              : <p className="mt-1 text-muted">Nobody is waiting for you.</p>}
          </Card>
          {people.length > 0 && (
            <Card>
              <SectionHead title="Everyone"><SmallLink icon="plus" to="/people/new" aria-label="Add someone">Add</SmallLink></SectionHead>
              {people.map((person) => (
                <LinkRow
                  key={person.id}
                  to={`/people/${person.id}`}
                  icon={person.next ? 'gift' : 'person'}
                  title={person.title}
                  note={person.next ? `${person.next.label}, ${formatDay(person.next.day)}` : 'No dates yet'}
                />
              ))}
            </Card>
          )}
        </>
      )}
    </>
  )
}
