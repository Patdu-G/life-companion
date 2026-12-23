import { Component, type ReactNode } from 'react'
import { Button, Card, PageHeader } from './ui'

/** Shown instead of a blank page, for example when the browser blocks saving. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <>
        <PageHeader title="This didn't open" />
        <Card>
          <p>The app couldn't read what's saved on this device. If you're in a private window, open it in a normal one instead.</p>
          <Button className="mt-4" onClick={() => location.reload()}>Try again</Button>
        </Card>
      </>
    )
  }
}
