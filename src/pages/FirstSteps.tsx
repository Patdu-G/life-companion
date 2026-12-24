import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon, type IconName } from '../components/Icon'
import { Scene, type SceneCard } from '../components/Scene'
import { Button, PageHeader, usePageTitle } from '../components/ui'
import { isInstalled } from '../lib/install'
import { usePreferences } from '../lib/preferences'
import { useName } from '../lib/SyncProvider'

const CARDS: SceneCard[] = [
  { icon: 'school', small: 'Due tomorrow', title: 'Database project', place: 'top-[21%] right-[34px]' },
  { icon: 'calendar', small: 'Class at 8:00 AM', title: 'Systems Integration', place: 'top-[42%] left-[24px]' },
]
const TIPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'today', title: 'Today shows your day', text: 'Your schedule, tasks and mood in one screen.' },
  { icon: 'check', title: 'Tap to tick things off', text: 'Tapped by mistake? Tap again to undo.' },
  { icon: 'more', title: 'Everything else is in More', text: 'Settings and anything not in your tabs.' },
]

/** Shown once per account on each device, right after the first sign-in. */
export function FirstSteps({ onDone }: { onDone: () => void }) {
  const { update } = usePreferences()
  const [answered, setAnswered] = useState(false)
  const answer = (studying: boolean) => {
    update({ studying, tabs: studying ? ['calendar', 'school', 'journal'] : ['calendar', 'journal', 'goals'], hidden: studying ? [] : ['school'] })
    setAnswered(true)
    window.scrollTo(0, 0)
  }
  return answered ? <HowItWorks onDone={onDone} /> : <Studying onAnswer={answer} />
}

function Studying({ onAnswer }: { onAnswer: (studying: boolean) => void }) {
  usePageTitle('Are you studying?')
  return (
    <Scene cards={CARDS} title="Are you studying?" text="We can add a School tab for your classes, deadlines and notes. You can change this any time in Settings.">
      <Button onClick={() => onAnswer(true)}>Yes, add School</Button>
      <Button look="secondary" onClick={() => onAnswer(false)}>No, skip it</Button>
    </Scene>
  )
}

function HowItWorks({ onDone }: { onDone: () => void }) {
  const name = useName()
  const navigate = useNavigate()
  const install = () => {
    onDone()
    navigate('/settings/install')
  }
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:justify-center">
      <PageHeader title={`Welcome, ${name}`} />
      <p className="text-muted">Here is all you need to know.</p>
      <ul className="grid gap-4 rounded-card bg-surface p-4">
        {TIPS.map((tip) => (
          <li key={tip.title} className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-control bg-accent-soft text-accent"><Icon name={tip.icon} /></span>
            <span className="min-w-0">
              <span className="block text-row">{tip.title}</span>
              <span className="block text-caption text-muted">{tip.text}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-auto grid gap-2 lg:mt-4">
        <Button onClick={onDone}>Start my day</Button>
        {!isInstalled() && <Button look="quiet" onClick={install}>Put the app on my home screen</Button>}
      </div>
    </main>
  )
}
