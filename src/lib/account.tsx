import { createClient, isAuthRetryableFetchError, type User } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { openDatabaseOf } from './device'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export type Account = { id: string; name: string; email: string }
type State =
  /** No Supabase keys yet, so the app runs without accounts. */
  | { status: 'off' }
  | { status: 'loading' }
  | { status: 'signedOut'; problem?: string }
  | { status: 'signedIn'; account: Account }

// Google sends people back with ?error=... when they cancel. Read it before the client tidies the address.
const cameBack = window.location.search + window.location.hash
const cameBackWithError = /[?&#]error=/.test(cameBack)
// New sign-ups are turned off in Supabase, and this Google account has never been used here.
const refused = /[?&#]error_code=signup_disabled(&|#|$)/.test(cameBack)

export const supabase = url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null

const REMEMBERED = 'life-companion:account'
function remembered(): Account | null {
  try {
    return JSON.parse(localStorage.getItem(REMEMBERED) ?? 'null')
  } catch {
    return null
  }
}

const toAccount = (user: User): Account => ({
  id: user.id,
  name: user.user_metadata.full_name || user.user_metadata.name || user.email || 'You',
  email: user.email ?? '',
})

const AccountContext = createContext<State>({ status: 'off' })
export const useAccount = () => useContext(AccountContext)

export function AccountProvider({ children }: { children: ReactNode }) {
  // Someone already signed in goes straight in. Checking the session can take half a minute on bad internet.
  const [state, setState] = useState<State>(() => {
    if (!supabase) return { status: 'off' }
    const last = remembered()
    return last ? { status: 'signedIn', account: last } : { status: 'loading' }
  })

  useEffect(() => {
    if (!supabase) return
    const signedIn = (account: Account) => {
      localStorage.setItem(REMEMBERED, JSON.stringify(account))
      if (openDatabaseOf(account.id)) window.location.reload()
      else setState((old) => (old.status === 'signedIn' && JSON.stringify(old.account) === JSON.stringify(account) ? old : { status: 'signedIn', account }))
    }
    const signedOut = (problem?: string) => {
      localStorage.removeItem(REMEMBERED)
      setState({ status: 'signedOut', problem })
    }

    const last = remembered()
    supabase.auth.getSession().then(({ data, error }) => {
      if (data.session) signedIn(toAccount(data.session.user))
      // Without internet an old session can't be renewed yet, but the person is still signed in.
      else if (last && error && isAuthRetryableFetchError(error)) return
      else if (cameBackWithError || (error && !last)) signedOut(refused
        ? "New accounts are closed right now. If you've used this app before, pick the Google account you used then."
        : "Sign-in didn't finish. Please try again.")
      else signedOut(last ? 'Please sign in again. What you wrote is still on this device.' : undefined)
      if (cameBackWithError) window.history.replaceState(null, '', '/')
    })
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') signedOut()
      else if (event !== 'INITIAL_SESSION' && session) signedIn(toAccount(session.user))
    })
    return () => data.subscription.unsubscribe()
  }, [])

  return <AccountContext.Provider value={state}>{children}</AccountContext.Provider>
}

/** Goes to Google and comes back signed in. Returns what went wrong, if anything. */
export async function signIn() {
  if (!navigator.onLine) return 'You need internet to sign in. After that, the app works without it.'
  const { error } = await supabase!.auth.signInWithOAuth({
    provider: 'google',
    // Always ask which account, because family members may share a device.
    options: { redirectTo: `${window.location.origin}/`, queryParams: { prompt: 'select_account' } },
  })
  return error ? "Sign-in didn't start. Please try again." : null
}

/** Signs out on this device only. Works without internet, so an error here (Supabase couldn't be told) is safe to ignore. */
export async function signOut() {
  await supabase!.auth.signOut({ scope: 'local' })
}
