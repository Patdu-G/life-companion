import { useLiveQuery } from 'dexie-react-hooks'
import { supabase, useAccount } from './account'
import { readFamily, type Family } from './sync'

/** The family, null when they aren't in one, or undefined until this device has checked. */
export const useFamily = () => useLiveQuery(readFamily)

export function useMe() {
  const account = useAccount()
  return account.status === 'signedIn' ? account.account.id : ''
}

export const nameOf = (family: Family, id: string | null, me: string) =>
  id === me ? 'you' : family.members.find((m) => m.id === id)?.name ?? 'someone who left'

export const OFFLINE = "This needs internet. Check your connection and try again."

/** Joining, leaving and codes only work online. Throws a message that can be shown. */
async function ask<T>(name: string, values?: Record<string, unknown>) {
  if (!navigator.onLine) throw new Error(OFFLINE)
  const { data, error, status } = await supabase!.rpc(name, values)
  if (error) throw new Error(status === 0 ? OFFLINE : "That didn't work. Please try again.")
  return data as T
}

export const startFamily = (name: string) => ask('start_family', { my_name: name })
export const joinFamily = (code: string, name: string) => ask<'joined' | 'wrong' | 'wait' | 'already'>('join_family', { family_code: code, my_name: name })
export const leaveFamily = (who?: string) => ask('leave_family', who ? { who } : {})
export const familyCode = async (makeNew = false) => (await ask<{ code: string; code_until: string }[]>('family_code', { make_new: makeNew }))[0]
