// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, beforeEach, expect, test } from 'vitest'
import { GAB, MOM, SAM, setupSql, startAccount } from './testAccount'

let pg: PGlite
let as: Awaited<ReturnType<typeof startAccount>>['as']
const RICE = '00000000-0000-4000-8000-0000000000aa'

beforeAll(async () => {
  ;({ pg, as } = await startAccount())
  await pg.exec(setupSql)
}, 60_000)
beforeEach(() => pg.exec('truncate families, members, items, chores, lists, housebills, join_tries cascade'))

const start = (who: string, name = 'Gab') => as(who, 'select start_family($1)', [name])
const code = async (who = GAB, fresh = false) => (await as(who, 'select * from family_code($1)', [fresh])).rows[0].code as string
const join = async (who: string, text: string, name = 'Mom') => (await as(who, 'select join_family($1, $2) as r', [text, name])).rows[0].r
const names = async (who: string) => (await as(who, 'select name from members order by joined_at')).rows.map((r) => r.name)
const family = async (who: string) => (await as(who, 'select my_family() as f')).rows[0].f
const add = (who: string, familyId: unknown, id = RICE) => as(who, `insert into items (id, family_id, list, title, created_at, updated_at) values ($1, $2, 'groceries', 'Rice', now(), now())`, [id, familyId])
const items = async (who: string) => (await as(who, 'select title from items')).rows.map((r) => r.title)

test('a code brings someone in, however it is typed, and both share the list', async () => {
  await start(GAB)
  const c = await code()
  expect(c).toMatch(/^[A-HJ-NP-Z2-9]{8}$/)
  expect(await code()).toBe(c)
  expect(await join(MOM, ` ${c.slice(0, 4).toLowerCase()}-${c.slice(4)} `)).toBe('joined')
  expect(await names(GAB)).toEqual(['Gab', 'Mom'])
  expect(await names(MOM)).toEqual(['Gab', 'Mom'])
  await add(MOM, await family(MOM))
  expect(await items(GAB)).toEqual(['Rice'])
  expect((await as(GAB, `update items set ticked_by = '${GAB}', updated_at = now()`)).affectedRows).toBe(1)
})

test('people outside the family see nothing and can change nothing', async () => {
  await start(GAB)
  const f = await family(GAB)
  await add(GAB, f)
  await start(SAM, 'Sam')
  for (const outsider of [MOM, SAM]) {
    expect(await items(outsider)).toEqual([])
    expect(await names(outsider)).not.toContain('Gab')
    expect((await as(outsider, `update items set title = 'x'`)).affectedRows).toBe(0)
    await expect(add(outsider, f, '00000000-0000-4000-8000-0000000000bb')).rejects.toThrow(/row-level security/)
    // Taking over a row by reusing its id.
    await expect(as(outsider, `insert into items (id, family_id, list, title, created_at, updated_at) values ('${RICE}', $1, 'groceries', 'Mine', now(), now()) on conflict (id) do update set title = excluded.title, family_id = excluded.family_id`, [await family(outsider)])).rejects.toThrow()
  }
  await expect(as(GAB, 'update items set family_id = $1', [await family(SAM)])).rejects.toThrow(/row-level security/)
  expect(await items(GAB)).toEqual(['Rice'])
})

test('nobody can put themselves in a family, read codes, or skip the functions', async () => {
  await start(GAB)
  const f = await family(GAB)
  await code()
  for (const query of [
    'select * from families', 'select * from join_tries', 'delete from join_tries', 'delete from members', 'delete from items',
    `insert into members (user_id, family_id, name) values ('${MOM}', '${f}', 'Mom')`, `update members set family_id = '${f}'`, `update families set code = 'AAAAAAAA'`,
  ]) await expect(as(MOM, query)).rejects.toThrow(/permission denied/)
  await expect(code(MOM)).rejects.toThrow(/Only the person/)
  for (const query of ['select * from members', 'select * from items', 'select my_family()', `select start_family('x')`, `select join_family('x', 'x')`, 'select * from family_code()', 'select leave_family()', 'select looks_after_family()']) {
    await expect(as(null, query)).rejects.toThrow(/permission denied/)
  }
})

test('members see the code only if they look after the family, and rename only themselves', async () => {
  await start(GAB)
  await join(MOM, await code())
  await expect(code(MOM)).rejects.toThrow(/Only the person/)
  await expect(as(MOM, `select leave_family('${GAB}')`)).rejects.toThrow(/Only the person/)
  await as(MOM, `update members set name = 'Mama'`)
  expect(await names(GAB)).toEqual(['Gab', 'Mama'])
})

test('old, replaced and wrong codes fail, and guessing gets stopped', async () => {
  await start(GAB)
  const first = await code()
  const second = await code(GAB, true)
  expect(second).not.toBe(first)
  expect(await join(MOM, first)).toBe('wrong')
  await pg.exec(`update families set code_until = now() - interval '1 minute'`)
  expect(await join(MOM, second)).toBe('wrong')
  expect(await join(MOM, '')).toBe('wrong')
  const third = await code()
  expect(third).not.toBe(second)
  for (let i = 0; i < 7; i++) expect(await join(MOM, 'WRONG')).toBe('wrong')
  expect(await join(MOM, third)).toBe('wait')
  expect(await join(SAM, third, 'Sam')).toBe('joined')
  await pg.exec(`update join_tries set tried_at = now() - interval '2 hours'`)
  expect(await join(MOM, third)).toBe('joined')
  expect(await join(MOM, third)).toBe('already')
})

test('someone removed loses the list at once and cannot use the old code', async () => {
  await start(GAB)
  const c = await code()
  await join(MOM, c)
  await add(MOM, await family(MOM))
  await as(GAB, `select leave_family('${MOM}')`)
  expect(await items(MOM)).toEqual([])
  expect(await family(MOM)).toBeNull()
  expect(await join(MOM, c)).toBe('wrong')
  expect(await items(GAB)).toEqual(['Rice'])
})

test('when the first one leaves the next one looks after it, and an empty family is deleted', async () => {
  await start(GAB)
  await join(MOM, await code())
  await add(GAB, await family(GAB))
  await as(GAB, 'select leave_family()')
  expect(await items(MOM)).toEqual(['Rice'])
  expect(await code(MOM)).toMatch(/^.{8}$/)
  await as(MOM, 'select leave_family()')
  expect((await pg.query('select (select count(*) from families)::int as f, (select count(*) from items)::int as i')).rows).toEqual([{ f: 0, i: 0 }])
})

test.each(['chores', 'lists', 'housebills'])('%s stay inside the family too', async (table) => {
  await start(GAB)
  const f = await family(GAB)
  const chore = (who: string, familyId: unknown, id: string) => as(who, `insert into ${table} (id, family_id, title, ${table === 'lists' ? '' : table === 'chores' ? 'day, ' : 'day, amount, '}created_at, updated_at) values ($1, $2, 'Trash', ${table === 'lists' ? '' : table === 'chores' ? 'now(), ' : 'now(), 100, '}now(), now())`, [id, familyId])
  await chore(GAB, f, RICE)
  await start(SAM, 'Sam')
  for (const outsider of [MOM, SAM]) {
    expect((await as(outsider, `select * from ${table}`)).rows).toEqual([])
    expect((await as(outsider, `update ${table} set title = 'x'`)).affectedRows).toBe(0)
    await expect(chore(outsider, f, '00000000-0000-4000-8000-0000000000bb')).rejects.toThrow(/row-level security/)
  }
  await expect(as(GAB, `delete from ${table}`)).rejects.toThrow(/permission denied/)
  await expect(as(null, `select * from ${table}`)).rejects.toThrow(/permission denied/)
  await expect(as(GAB, `update ${table} set family_id = $1`, [await family(SAM)])).rejects.toThrow(/row-level security/)
  await join(MOM, await code())
  expect((await as(MOM, `update ${table} set title = 'Changed', updated_at = now()`)).affectedRows).toBe(1)
})
