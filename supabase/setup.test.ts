// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, expect, test } from 'vitest'
import { GAB, MOM, setupSql, startAccount } from './testAccount'

const ENTRY = '00000000-0000-4000-8000-00000000000a'
const TABLES = ['tasks', 'plans', 'subjects', 'deadlines', 'notes', 'entries', 'goals', 'people', 'health', 'ledger', 'bills', 'savings', 'limits', 'preferences']
let pg: PGlite
let as: Awaited<ReturnType<typeof startAccount>>['as']

const write = (user: string, text: string, updated: string) => as(user, `
  insert into entries (id, day, mood, text, created_at, updated_at) values ('${ENTRY}', '2026-12-23', 4, '${text}', '${updated}', '${updated}')
  on conflict (id) do update set text = excluded.text, updated_at = excluded.updated_at`)
const text = async (user: string) => (await as(user, 'select text from entries')).rows.map((r) => r.text)

beforeAll(async () => {
  ;({ pg, as } = await startAccount())
  // Running it a second time has to be safe.
  await pg.exec(setupSql)
}, 60_000)

test('people see and change only their own entries', async () => {
  await write(GAB, 'Private', '2026-01-01T10:00:00Z')
  expect(await text(GAB)).toEqual(['Private'])
  expect(await text(MOM)).toEqual([])
  expect((await as(MOM, `update entries set text = 'Changed'`)).affectedRows).toBe(0)
  await expect(write(MOM, 'Taken over', '2026-01-02T10:00:00Z')).rejects.toThrow(/row-level security/)
  await expect(as(MOM, `insert into goals (id, user_id, title, created_at, updated_at) values (gen_random_uuid(), '${GAB}', 'x', now(), now())`)).rejects.toThrow(/row-level security/)
  await expect(as(GAB, `update entries set user_id = '${MOM}'`)).rejects.toThrow(/row-level security/)
  expect(await text(GAB)).toEqual(['Private'])
})

test('signed-out visitors can read nothing, and nobody can erase rows', async () => {
  for (const table of TABLES) {
    await expect(as(null, `select * from ${table}`)).rejects.toThrow(/permission denied/)
    await expect(as(GAB, `delete from ${table}`)).rejects.toThrow(/permission denied/)
    expect((await as(MOM, `select * from ${table}`)).rows).toEqual([])
  }
})

test('the newest change wins, and a late older one is sent back to the device', async () => {
  await write(GAB, 'Newest', '2026-03-01T10:00:00Z')
  const before = (await as(GAB, 'select synced_at from entries')).rows[0].synced_at as Date
  await write(GAB, 'Older', '2026-02-01T10:00:00Z')
  expect(await text(GAB)).toEqual(['Newest'])
  expect(((await as(GAB, 'select synced_at from entries')).rows[0].synced_at as Date).getTime()).toBeGreaterThanOrEqual(before.getTime())
})

test('a clock set years ahead cannot block later changes', async () => {
  await write(GAB, 'From the future', '2099-01-01T10:00:00Z')
  await pg.exec('select pg_sleep(0.01)')
  await write(GAB, 'After', new Date().toISOString())
  expect(await text(GAB)).toEqual(['After'])
})

test('deleting an account removes everything it wrote', async () => {
  await pg.exec(`delete from auth.users where id = '${GAB}'`)
  expect((await pg.query('select * from entries')).rows).toEqual([])
})
