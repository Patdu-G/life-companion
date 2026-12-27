import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useSearchParams } from 'react-router-dom'
import { fullness } from '../components/Lake'
import { NightStrip } from '../components/NightStrip'
import { SkyHeader } from '../components/Sky'
import { ButtonLink, Card, LinkRow, Pair, SectionHead, SmallButton, SmallLink, StepLink } from '../components/ui'
import { addDays, dayOf, formatFullDay, readDay, useNow } from '../lib/dates'
import { changeWater, FELT, formatLength, glasses, healthOn, mealName, shortLength, workoutsInWeek } from '../lib/health'
import { usePreferences } from '../lib/preferences'

/** The day in the address, or today when it's missing or hasn't come yet. */
export function useHealthDay() {
  const today = dayOf(useNow())
  const asked = readDay(useSearchParams()[0].get('day'))
  return { today, day: asked && asked < today ? asked : today }
}
export const healthAt = (day: string, today: string) => `/health${day === today ? '' : `?day=${day}`}`
export const dayName = (day: string, today: string) => (day === today ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : formatFullDay(day, today))
export const feltText = (part: string) => FELT.find((f) => f.id === part)?.name.toLowerCase()

export function Health() {
  const { today, day } = useHealthDay()
  const goals = usePreferences().preferences.healthGoals
  // Keeping the day with its data means the last day stays on screen until the next one is ready.
  const data = useLiveQuery(async () => ({ day, ...(await healthOn(day)), week: await workoutsInWeek(day) }), [day])
  if (!data) return <SkyHeader title="Health" big=" " />
  const { water, sleep, meals, workouts, week } = data
  const from = healthAt(day, today)
  const form = (path: string) => `/health/${path}?day=${day}`
  const isToday = day === today
  const felt = sleep && feltText(sleep.part)
  return (
    <>
      <SkyHeader
        title="Health"
        big={sleep ? shortLength(sleep.amount ?? 0) : undefined}
        text={sleep ? `slept ${isToday ? 'last night' : 'the night before'}${felt ? `, felt ${felt}` : ''}` : isToday ? 'How did you sleep last night?' : 'No sleep added for this day'}
        lake={fullness(water, goals.water)}
      />
      <div className="-mb-3 flex items-center justify-between gap-2">
        <StepLink to={`?day=${addDays(day, -1)}`} label="Day before" back />
        <h2 className="min-w-0 text-center text-heading wrap-anywhere" aria-live="polite">{dayName(day, today)}</h2>
        {isToday ? <span className="size-[min(2.75rem,52px)] shrink-0" /> : <StepLink to={addDays(day, 1) === today ? '' : `?day=${addDays(day, 1)}`} label="Next day" />}
      </div>

      <Card>
        <SectionHead title="Water" note={<span role="status">{goals.water ? `${water} of ${glasses(goals.water)}` : glasses(water)}</span>}>
          <span className="flex gap-2">
            <SmallButton icon="minus" aria-label="Take one back" onClick={() => changeWater(day, -1)} disabled={!water} />
            <SmallButton icon="plus" aria-label="Add a glass" onClick={() => changeWater(day, 1)}>Add</SmallButton>
          </span>
        </SectionHead>
        {goals.water !== null && water >= goals.water && <p className="text-caption font-bold text-accent">Goal reached</p>}
      </Card>

      <Card>
        <SectionHead title="Sleep">{!sleep && <SmallLink icon="plus" to={form('sleep')} state={{ from }} aria-label="Add sleep">Add</SmallLink>}</SectionHead>
        {sleep && (
          <Link to={form('sleep')} state={{ from }} className="group mt-3 block rounded-card">
            {/* Without the times, a strip would show a bedtime nobody gave. */}
            {sleep.start && sleep.end && <NightStrip start={sleep.start} end={sleep.end} />}
            <span className="mt-2 block text-row group-hover:underline">{formatLength(sleep.amount ?? 0)}{felt && `, felt ${felt}`}</span>
            <span className="block text-caption text-muted">Tap to change it</span>
          </Link>
        )}
      </Card>

      <Card>
        <SectionHead title="Meals"><SmallLink icon="plus" to={form('meals/new')} state={{ from }} aria-label="Add a meal">Add</SmallLink></SectionHead>
        {meals.map((meal) => <LinkRow key={meal.id} to={form(`meals/${meal.id}`)} from={from} icon="food" title={mealName(meal.part)} note={meal.title} />)}
      </Card>

      <Card>
        <SectionHead title="Workouts"><SmallLink icon="plus" to={form('workouts/new')} state={{ from }} aria-label="Add a workout">Add</SmallLink></SectionHead>
        {workouts.map((workout) => <LinkRow key={workout.id} to={form(`workouts/${workout.id}`)} from={from} icon="workout" title={`${workout.title}, ${formatLength(workout.amount ?? 0)}`} note={workout.note || 'No note'} />)}
        {goals.workouts !== null && <p className="mt-2 text-caption text-muted">{week} of {goals.workouts} {isToday ? 'this' : 'that'} week</p>}
      </Card>

      <Pair>
        <ButtonLink look="secondary" icon="chart" to="/health/back">Look back</ButtonLink>
        <ButtonLink look="secondary" icon="flag" to="/health/goals">Goals</ButtonLink>
      </Pair>
    </>
  )
}
