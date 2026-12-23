import { useState } from 'react'
import { databaseName } from './device'

const keyOf = (name: string) => `${databaseName}:draft:${name}`

const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export const hasDraft = (name: string) => read(keyOf(name)) !== null

export function writeDraft(name: string, value: object) {
  try {
    localStorage.setItem(keyOf(name), JSON.stringify(value))
  } catch {
    // Storage can be blocked or full. The text is still on screen and can be saved.
  }
}

/** Updates part of a draft, only when there is one. */
export function changeDraft(name: string, part: object) {
  const text = read(keyOf(name))
  if (text) writeDraft(name, { ...JSON.parse(text), ...part })
}

/** Keeps unsaved writing on the device, so a wrong tap or a closed app doesn't lose it. */
export function useDraft<T extends object>(name: string, initial: T) {
  const key = keyOf(name)
  const [restored] = useState(() => read(key) !== null)
  const [value, setValue] = useState<T>(() => {
    try {
      return { ...initial, ...JSON.parse(read(key) ?? '{}') }
    } catch {
      return initial
    }
  })
  const change = (part: Partial<T>) => {
    const next = { ...value, ...part }
    setValue(next)
    writeDraft(name, next)
  }
  const clear = () => {
    try {
      localStorage.removeItem(key)
    } catch {
      // Nothing was stored.
    }
  }
  return { value, change, clear, restored }
}
