import { useState } from 'react'
import { Scene, type SceneCard } from '../components/Scene'
import { Button, ErrorText, usePageTitle } from '../components/ui'
import { signIn } from '../lib/account'

const CARDS: SceneCard[] = [
  { icon: 'check', small: 'Done', title: 'Call Mom', done: true, place: 'top-[18%] right-[56px]' },
  { icon: 'calendar', small: '8:00 AM', title: 'Morning class', place: 'top-[35%] left-[20px]' },
  { icon: 'mood-good', small: 'This evening', title: 'Feeling good', place: 'top-[52%] right-[22px]' },
]

export function Welcome({ problem }: { problem?: string }) {
  usePageTitle('Welcome')
  const [error, setError] = useState(problem)
  const [leaving, setLeaving] = useState(false)
  const start = async () => {
    setLeaving(true)
    setError(undefined)
    const failed = await signIn()
    // When it works the browser is already on its way to Google, so the button stays off.
    if (failed) {
      setError(failed)
      setLeaving(false)
    }
  }
  return (
    <Scene cards={CARDS} title={<>Your day, <br />all in one place</>} text="Tasks, journal, goals and school in one calm app. What you write is private to your account.">
      {error && <ErrorText>{error}</ErrorText>}
      <Button onClick={start} disabled={leaving} className="disabled:opacity-60">{leaving ? 'Opening Google…' : 'Continue with Google'}</Button>
      <p className="text-center text-caption text-muted">Use the Google account already on your phone. No new password needed.</p>
    </Scene>
  )
}
