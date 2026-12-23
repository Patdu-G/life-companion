// Which account's entries this device is showing. Each account has its own database here,
// so people who share a phone or laptop never see each other's entries.
const FIRST = 'life-companion'
const OWNER = 'life-companion:owner'
const CURRENT = 'life-companion:database'

const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export const databaseName = read(CURRENT) ?? FIRST

/**
 * Picks the database for an account. The first account to sign in keeps what was already
 * on the device. Returns true when the app has to reload to open another database.
 */
export function openDatabaseOf(userId: string) {
  const owner = read(OWNER)
  if (!owner) localStorage.setItem(OWNER, userId)
  const name = !owner || owner === userId ? FIRST : `${FIRST}-${userId}`
  if (name === (read(CURRENT) ?? FIRST)) return name !== databaseName
  localStorage.setItem(CURRENT, name)
  return true
}
