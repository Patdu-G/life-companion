import { useLiveQuery } from 'dexie-react-hooks'
import { ReplyRow } from '../components/ReplyRow'
import { SkyHeader } from '../components/Sky'
import { ButtonLink, Card, LinkRow, Pair } from '../components/ui'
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
            </Card>
          )}
          {replies.length > 0 && (
            <Card>
              <h2 className="text-heading">Replies you owe</h2>
              <ul className="mt-1">{replies.map((person) => <ReplyRow key={person.id} person={person} today={today} from="/people" />)}</ul>
            </Card>
          )}
          <Pair>
            <ButtonLink icon="plus" to="/people/new">Add someone</ButtonLink>
            <ButtonLink icon="plus" look="secondary" to="/people/reply" state={{ from: '/people' }}>I owe a reply</ButtonLink>
          </Pair>
          {people.length > 0 && (
            <Card>
              <h2 className="text-heading">Everyone</h2>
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
