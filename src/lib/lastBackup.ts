import { databaseName } from './device'

// Kept per account on this device, only as a reminder.
const KEY = `${databaseName}:backup`

export function lastBackup() {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function markBackup(day: string) {
  try {
    localStorage.setItem(KEY, day)
  } catch {
    // Private browsing can block storage. The file itself is saved either way.
  }
}
