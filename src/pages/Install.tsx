import { useState } from 'react'
import { Button, ButtonLink, PageHeader, Segmented } from '../components/ui'
import { useInstall } from '../lib/install'

type Phone = 'iphone' | 'android'
const STEPS: Record<Phone, { title: string; text: string }[]> = {
  iphone: [
    { title: 'Open this page in Safari', text: 'It is the blue compass icon.' },
    { title: 'Tap the Share button', text: 'A square with an arrow pointing up.' },
    { title: 'Tap Add to Home Screen', text: 'Scroll down the list to find it.' },
    { title: 'Tap Add', text: 'The icon appears on your home screen.' },
  ],
  android: [
    { title: 'Open this page in Chrome', text: 'It is the red, yellow and green icon.' },
    { title: 'Tap the three dots', text: 'They are at the top right.' },
    { title: 'Tap Add to Home screen', text: 'On some phones it says Install app.' },
    { title: 'Tap Install', text: 'The icon appears on your home screen.' },
  ],
}

export function Install() {
  const [phone, setPhone] = useState<Phone>(() => (/iPhone|iPad/.test(navigator.userAgent) ? 'iphone' : 'android'))
  const install = useInstall()
  return (
    <>
      <PageHeader title="Add to your home screen" back={{ to: '/settings', label: 'Settings' }} />
      {install && (
        <div className="grid gap-2">
          <Button onClick={install}>Install the app</Button>
          <p className="text-center text-caption text-muted">Or follow the steps below.</p>
        </div>
      )}
      <Segmented name="phone" legend={<legend className="sr-only">Your phone</legend>} value={phone} onChange={setPhone} options={[{ id: 'iphone', name: 'iPhone' }, { id: 'android', name: 'Android' }]} />
      <ol className="grid gap-4 rounded-card bg-surface p-4">
        {STEPS[phone].map((step, i) => (
          <li key={step.title} className="flex items-center gap-3">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-accent-soft text-row text-accent">{i + 1}</span>
            <span className="min-w-0">
              <span className="block text-row">{step.title}</span>
              <span className="block text-caption text-muted">{step.text}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="text-muted">The app will then open like any other app on your phone. It may ask you to sign in once more.</p>
      <ButtonLink to="/settings" look={install ? 'secondary' : 'primary'}>Done</ButtonLink>
    </>
  )
}
