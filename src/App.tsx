import { lazy, useEffect, type ComponentProps, type ComponentType } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Shell } from './components/Shell'
import { useAccount } from './lib/account'
import { useSync } from './lib/SyncProvider'
import { FirstSteps } from './pages/FirstSteps'
import { Today } from './pages/Today'
import { Welcome } from './pages/Welcome'

// Today comes with the app, so it opens fast. The other screens are one more file that loads right after it.
type Rest = typeof import('./pages/rest')
const loadRest = () => import('./pages/rest')
const later = <Name extends keyof Rest>(name: Name) => lazy(async () => ({ default: (await loadRest())[name] as ComponentType<ComponentProps<Rest[Name]>> }))
const Appearance = later('Appearance')
const Areas = later('Areas')
const BackupPage = later('BackupPage')
const Calendar = later('Calendar')
const DeadlineForm = later('DeadlineForm')
const GoalForm = later('GoalForm')
const GoalPage = later('GoalPage')
const Goals = later('Goals')
const BillForm = later('BillForm')
const ChoreForm = later('ChoreForm')
const FamilyPage = later('FamilyPage')
const Health = later('Health')
const HealthBack = later('HealthBack')
const MealForm = later('MealForm')
const SleepForm = later('SleepForm')
const WorkoutForm = later('WorkoutForm')
const HealthGoals = later('HealthGoals')
const Home = later('Home')
const HomeItem = later('HomeItem')
const HomeList = later('HomeList')
const HomeListForm = later('HomeListForm')
const Install = later('Install')
const Journal = later('Journal')
const JournalEntry = later('JournalEntry')
const JournalForm = later('JournalForm')
const Money = later('Money')
const MoneyForm = later('MoneyForm')
const MoneyLimits = later('MoneyLimits')
const Moods = later('Moods')
const More = later('More')
const NoteForm = later('NoteForm')
const People = later('People')
const PersonForm = later('PersonForm')
const PlanForm = later('PlanForm')
const Reminders = later('Reminders')
const ReplyForm = later('ReplyForm')
const SavingsForm = later('SavingsForm')
const SavingsPage = later('SavingsPage')
const School = later('School')
const Search = later('Search')
const Settings = later('Settings')
const SubjectForm = later('SubjectForm')
const SubjectPage = later('SubjectPage')
const TaskForm = later('TaskForm')
const YourName = later('YourName')
const YourTabs = later('YourTabs')

export function App() {
  const account = useAccount()
  const { started, checking, start } = useSync()
  if (account.status === 'loading' || (account.status === 'signedIn' && !started && checking)) return <p role="status" className="p-10 text-center text-muted">Opening your day…</p>
  if (account.status === 'signedOut') return <Welcome problem={account.problem} />
  if (account.status === 'signedIn' && !started) return <FirstSteps onDone={start} />
  return <Screens />
}

function Screens() {
  // Once Today is up, get the rest ready so every tap after this is instant.
  useEffect(() => {
    const timer = setTimeout(() => { void loadRest().catch(() => {}) }, 500)
    return () => clearTimeout(timer)
  }, [])
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Today />} />
        <Route path="tasks/new" element={<TaskForm />} />
        <Route path="tasks/:id" element={<TaskForm />} />
        <Route path="plans/new" element={<PlanForm />} />
        <Route path="plans/:id" element={<PlanForm />} />
        <Route path="calendar" element={<Calendar />} />
        <Route path="school" element={<School />} />
        <Route path="school/subjects/new" element={<SubjectForm />} />
        <Route path="school/subjects/:id" element={<SubjectPage />} />
        <Route path="school/subjects/:id/edit" element={<SubjectForm />} />
        <Route path="school/subjects/:subjectId/notes/new" element={<NoteForm />} />
        <Route path="school/notes/:id" element={<NoteForm />} />
        <Route path="school/deadlines/new" element={<DeadlineForm />} />
        <Route path="school/deadlines/:id" element={<DeadlineForm />} />
        <Route path="journal" element={<Journal />} />
        <Route path="journal/moods" element={<Moods />} />
        <Route path="journal/:day" element={<JournalEntry />} />
        <Route path="journal/:day/edit" element={<JournalForm />} />
        <Route path="goals" element={<Goals />} />
        <Route path="goals/new" element={<GoalForm />} />
        <Route path="goals/:id" element={<GoalPage />} />
        <Route path="goals/:id/edit" element={<GoalForm />} />
        <Route path="health" element={<Health />} />
        <Route path="health/back" element={<HealthBack />} />
        <Route path="health/goals" element={<HealthGoals />} />
        <Route path="health/sleep" element={<SleepForm />} />
        <Route path="health/meals/new" element={<MealForm />} />
        <Route path="health/meals/:id" element={<MealForm />} />
        <Route path="health/workouts/new" element={<WorkoutForm />} />
        <Route path="health/workouts/:id" element={<WorkoutForm />} />
        <Route path="people" element={<People />} />
        <Route path="people/new" element={<PersonForm />} />
        <Route path="people/reply" element={<ReplyForm />} />
        <Route path="people/:id" element={<PersonForm />} />
        <Route path="home" element={<Home />} />
        <Route path="home/family" element={<FamilyPage />} />
        <Route path="home/chores/new" element={<ChoreForm />} />
        <Route path="home/chores/:id" element={<ChoreForm />} />
        <Route path="home/lists/new" element={<HomeListForm />} />
        <Route path="home/lists/:id" element={<HomeList />} />
        <Route path="home/lists/:id/edit" element={<HomeListForm />} />
        <Route path="home/bills/new" element={<BillForm key="home" home />} />
        <Route path="home/bills/:id" element={<BillForm key="home" home />} />
        <Route path="home/items/:id" element={<HomeItem />} />
        <Route path="money" element={<Money />} />
        <Route path="money/new" element={<MoneyForm />} />
        <Route path="money/limits" element={<MoneyLimits />} />
        <Route path="money/bills/new" element={<BillForm key="mine" />} />
        <Route path="money/bills/:id" element={<BillForm key="mine" />} />
        <Route path="money/savings/new" element={<SavingsForm />} />
        <Route path="money/savings/:id" element={<SavingsPage />} />
        <Route path="money/savings/:id/edit" element={<SavingsForm />} />
        <Route path="money/:id" element={<MoneyForm />} />
        <Route path="search" element={<Search />} />
        <Route path="more" element={<More />} />
        <Route path="settings" element={<Settings />} />
        <Route path="settings/appearance" element={<Appearance />} />
        <Route path="settings/areas" element={<Areas />} />
        <Route path="settings/backup" element={<BackupPage />} />
        <Route path="settings/install" element={<Install />} />
        <Route path="settings/name" element={<YourName />} />
        <Route path="settings/reminders" element={<Reminders />} />
        <Route path="settings/tabs" element={<YourTabs />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
