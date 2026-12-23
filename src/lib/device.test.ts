import { beforeEach, expect, test, vi } from 'vitest'

const saved = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) })
const start = async () => {
  vi.resetModules()
  return import('./device')
}
beforeEach(() => saved.clear())

test('the first account keeps what was on the device, and others get their own', async () => {
  let app = await start()
  expect(app.databaseName).toBe('life-companion')
  expect(app.openDatabaseOf('gab')).toBe(false)

  expect(app.openDatabaseOf('mom')).toBe(true)
  app = await start()
  expect(app.databaseName).toBe('life-companion-mom')
  expect(app.openDatabaseOf('mom')).toBe(false)

  expect(app.openDatabaseOf('gab')).toBe(true)
  app = await start()
  expect(app.databaseName).toBe('life-companion')
})
