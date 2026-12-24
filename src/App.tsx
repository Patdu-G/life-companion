import { Navigate, Route, Routes } from 'react-router-dom'
import { Shell } from './components/Shell'
import { useAccount } from './lib/account'
import { useSync } from './lib/SyncProvider'
import { Appearance } from './pages/Appearance'
import { Areas } from './pages/Areas'
import { BackupPage } from './pages/Backup'
import { Calendar } from './pages/Calendar'
import { DeadlineForm } from './pages/DeadlineForm'
import { FirstSteps } from './pages/FirstSteps'
import { GoalForm } from './pages/GoalForm'
import { GoalPage } from './pages/GoalPage'
import { Goals } from './pages/Goals'
import { BillForm } from './pages/BillForm'
import { ChoreForm } from './pages/ChoreForm'
import { FamilyPage } from './pages/Family'
import { Health } from './pages/Health'
import { HealthBack } from './pages/HealthBack'
import { MealForm, SleepForm, WorkoutForm } from './pages/HealthForms'
import { HealthGoals } from './pages/HealthGoals'
import { Home } from './pages/Home'
import { HomeItem } from './pages/HomeItem'
import { HomeList } from './pages/HomeList'
import { HomeListForm } from './pages/HomeListForm'
import { Install } from './pages/Install'
import { Journal } from './pages/Journal'
import { JournalEntry, JournalForm } from './pages/JournalEntry'
import { Money } from './pages/Money'
import { MoneyForm } from './pages/MoneyForm'
import { MoneyLimits } from './pages/MoneyLimits'
import { Moods } from './pages/Moods'
import { More } from './pages/More'
import { NoteForm } from './pages/NoteForm'
import { People } from './pages/People'
import { PersonForm } from './pages/PersonForm'
import { PlanForm } from './pages/PlanForm'
import { Reminders } from './pages/Reminders'
import { ReplyForm } from './pages/ReplyForm'
import { SavingsForm } from './pages/SavingsForm'
import { SavingsPage } from './pages/SavingsPage'
import { School } from './pages/School'
import { Search } from './pages/Search'
import { Settings } from './pages/Settings'
import { SubjectForm } from './pages/SubjectForm'
import { SubjectPage } from './pages/SubjectPage'
import { TaskForm } from './pages/TaskForm'
import { Today } from './pages/Today'
import { Welcome } from './pages/Welcome'
import { YourName } from './pages/YourName'
import { YourTabs } from './pages/YourTabs'

export function App() {
  const account = useAccount()
  const { started, checking, start } = useSync()
  if (account.status === 'loading' || (account.status === 'signedIn' && !started && checking)) return <p role="status" className="p-10 text-center text-muted">Opening your day…</p>
  if (account.status === 'signedOut') return <Welcome problem={account.problem} />
  if (account.status === 'signedIn' && !started) return <FirstSteps onDone={start} />
  return <Screens />
}

function Screens() {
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
