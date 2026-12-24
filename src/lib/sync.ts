import type { SupabaseClient } from '@supabase/supabase-js'
import type { Table } from 'dexie'
import { after, db, fillRepeats, joinTexts, type Entry, type Saved } from './db'
import { dropOldPayments } from './money'

// Keeps this device and the account the same. Every row remembers in `sent` which version the
// account has, so anything where `sent` and `updatedAt` differ still has to go up.

/** The account's column for each field, by table. */
const COLUMNS = {
  tasks: { title: 'title', day: 'day', doneOn: 'done_on', goalId: 'goal_id', order: 'sort_order', repeat: 'repeat_rule' },
  plans: { title: 'title', day: 'day', start: 'start_time', end: 'end_time', repeat: 'repeat_rule', skipped: 'skipped' },
  subjects: { title: 'title', classTimes: 'class_times', firstDay: 'first_day', lastDay: 'last_day', skipped: 'skipped' },
  deadlines: { title: 'title', subjectId: 'subject_id', day: 'day', doneOn: 'done_on' },
  notes: { subjectId: 'subject_id', title: 'title', text: 'text' },
  entries: { day: 'day', mood: 'mood', text: 'text' },
  goals: { title: 'title', finishBy: 'finish_by', doneOn: 'done_on' },
  people: { title: 'title', birthday: 'birthday', dates: 'dates', replySince: 'reply_since', replyNote: 'reply_note', repliedOn: 'replied_on' },
  health: { kind: 'kind', day: 'day', title: 'title', part: 'part', amount: 'amount', start: 'start_time', end: 'end_time', note: 'note' },
  // Not called money, because Postgres has a type with that name.
  ledger: { kind: 'kind', amount: 'amount', category: 'category', note: 'note', day: 'day', forId: 'for_id' },
  bills: { title: 'title', amount: 'amount', day: 'day', repeat: 'repeat_rule', doneOn: 'done_on' },
  savings: { title: 'title', target: 'target', finishBy: 'finish_by', doneOn: 'done_on' },
  limits: { category: 'category', amount: 'amount' },
  items: { list: 'list', title: 'title', amount: 'amount', price: 'price', link: 'link', onList: 'on_list', addedBy: 'added_by', tickedBy: 'ticked_by' },
  chores: { title: 'title', day: 'day', repeat: 'repeat_rule', forId: 'for_id', addedBy: 'added_by', doneOn: 'done_on', doneBy: 'done_by' },
  lists: { title: 'title', addedBy: 'added_by' },
  housebills: { title: 'title', amount: 'amount', day: 'day', repeat: 'repeat_rule', doneOn: 'done_on', doneBy: 'done_by', addedBy: 'added_by' },
} as const
type SyncTable = keyof typeof COLUMNS
/** What belongs to the family. These sync on their own, after everything that belongs to one person. */
const SHARED = ['items', 'chores', 'lists', 'housebills'] as const
export type TableName = Exclude<SyncTable, (typeof SHARED)[number]>
export const TABLES = (Object.keys(COLUMNS) as SyncTable[]).filter((name) => !(SHARED as readonly string[]).includes(name)) as TableName[]

type Row = Saved & { text?: string }
export type AccountRow = Record<string, unknown> & { id: string; synced_at: string }
type Place = { at: string; id: string }

/** What sync needs from the account. Tests use a local Postgres instead of Supabase. */
export type Server = {
  /** Rows saved after a place, oldest first. */
  pull(table: SyncTable, from: Place, limit: number): Promise<AccountRow[]>
  /** Saves rows and returns what the account has now, which is newer when another device won. */
  push(table: SyncTable, rows: Record<string, unknown>[]): Promise<AccountRow[]>
}

export class SyncError extends Error {
  constructor(message: string, readonly offline: boolean, readonly code = '') {
    super(message)
  }
}

export function check<T>({ data, error, status }: { data: T; error: { message: string; code?: string } | null; status: number }) {
  if (error) throw new SyncError(error.message, status === 0, error.code)
  return data as NonNullable<T>
}

/** Always names the person or family, so a tab still open for someone else can't mix up two accounts. */
const serverOf = (client: SupabaseClient, column: 'user_id' | 'family_id', id: string): Server => ({
  pull: async (table, from, limit) =>
    check(await client.from(table).select('*').eq(column, id)
      .or(`synced_at.gt."${from.at}",and(synced_at.eq."${from.at}",id.gt.${from.id})`)
      .order('synced_at').order('id').limit(limit)),
  push: async (table, rows) =>
    check(await client.from(table).upsert(rows.map((row) => ({ ...row, [column]: id })), { onConflict: 'id' }).select()),
})
export const supabaseServer = (client: SupabaseClient, userId: string) => serverOf(client, 'user_id', userId)

type MemberRow = { user_id: string; family_id: string; name: string }
export type FamilyServer = {
  /** Everyone in this person's family, the one who joined first on top. Empty when they aren't in one. */
  members(): Promise<MemberRow[]>
  rename(name: string): Promise<unknown>
  shared(familyId: string): Server
}
export const supabaseFamily = (client: SupabaseClient, userId: string): FamilyServer => ({
  members: async () => check(await client.from('members').select('user_id, family_id, name').order('joined_at').order('user_id')),
  rename: async (name) => check(await client.from('members').update({ name }).eq('user_id', userId).select('user_id')),
  shared: (familyId) => serverOf(client, 'family_id', familyId),
})

const time = (value: unknown) => new Date(value as string).toISOString()

function toAccount(table: SyncTable, row: Row) {
  const out: Record<string, unknown> = { id: row.id, created_at: row.createdAt, updated_at: row.updatedAt, deleted_at: row.deletedAt }
  for (const [field, column] of Object.entries(COLUMNS[table])) out[column] = (row as Record<string, unknown>)[field] ?? null
  return out
}

function fromAccount(table: SyncTable, row: AccountRow): Row {
  const updatedAt = time(row.updated_at)
  const out: Record<string, unknown> = {
    id: row.id, createdAt: time(row.created_at), updatedAt, deletedAt: row.deleted_at ? time(row.deleted_at) : null, sent: updatedAt,
  }
  for (const [field, column] of Object.entries(COLUMNS[table])) out[field] = row[column]
  return out as Row
}

const tableOf = (name: SyncTable) => db[name] as unknown as Table<Row, string>
const isUnsent = (row: Saved) => row.sent !== row.updatedAt

/** Decides what this device keeps when the account has a version of a row. Null means no change here. */
function settle(local: Row | undefined, server: Row): Row | null {
  if (!local) return server
  if (local.sent === server.updatedAt) return null
  if (!isUnsent(local) || local.updatedAt === server.updatedAt) return server
  // Both changed since they last matched. The newest wins, but nobody's writing is dropped.
  const winner = local.updatedAt > server.updatedAt ? local : server
  if (local.text !== undefined && server.text !== undefined && !local.deletedAt && !server.deletedAt) {
    const text = joinTexts(server.text, local.text)
    if (text !== winner.text) return { ...winner, text, updatedAt: after(winner.updatedAt), sent: server.updatedAt }
  }
  return winner === server ? server : { ...local, sent: server.updatedAt }
}

const PAGE = 500
// A slow save can land just behind newer ones, so each pull looks back a little.
const LOOK_BACK = 60_000
const FIRST_ID = '00000000-0000-0000-0000-000000000000'

async function pull(server: Server, name: SyncTable) {
  const key = `pulled:${name}`
  const seen = (await db.state.get(key))?.value
  let from: Place = { at: new Date(seen ? Date.parse(seen) - LOOK_BACK : 0).toISOString(), id: FIRST_ID }
  for (;;) {
    const rows = await server.pull(name, from, PAGE)
    const last = rows.at(-1)
    if (!last) return
    await db.transaction('rw', tableOf(name), db.state, async () => {
      const locals = await tableOf(name).bulkGet(rows.map((r) => r.id))
      const kept = rows.map((row, i) => settle(locals[i], fromAccount(name, row))).filter((row) => row !== null)
      if (kept.length) await tableOf(name).bulkPut(kept)
      if (last.synced_at !== seen) await db.state.put({ key, value: last.synced_at })
    })
    if (rows.length < PAGE) return
    from = { at: last.synced_at, id: last.id }
  }
}

/** Two devices can each start an entry for the same day without internet. They become one, with both texts. */
export const joinSameDays = () =>
  db.transaction('rw', db.entries, async () => {
    const byDay: Record<string, Entry[]> = {}
    await db.entries.each((entry) => { if (!entry.deletedAt) (byDay[entry.day] ??= []).push(entry) })
    for (const entries of Object.values(byDay)) {
      if (entries.length < 2) continue
      // Every device picks the same one to keep, so they all end up with the same entry.
      const [keep, ...rest] = [...entries].sort((a, b) => a.id.localeCompare(b.id))
      const text = [...entries].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((e) => e.text).reduce(joinTexts)
      const mood = [...entries].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).find((e) => e.mood)?.mood ?? null
      await db.entries.put({ ...keep, text, mood, updatedAt: after(keep.updatedAt) })
      const now = new Date().toISOString()
      await db.entries.bulkPut(rest.map((e) => ({ ...e, deletedAt: now, updatedAt: after(e.updatedAt) })))
    }
  })

const BATCH = 200

async function push(server: Server, name: SyncTable) {
  const table = tableOf(name)
  const waiting = await table.filter(isUnsent).toArray()
  let refused: unknown
  const send = async (rows: Row[]): Promise<void> => {
    let saved: AccountRow[]
    try {
      saved = await server.push(name, rows.map((row) => toAccount(name, row)))
    } catch (error) {
      // Codes 22 and 23 mean the database refused a value. One bad row shouldn't hold back the others.
      if (!(error instanceof SyncError) || !/^2[23]/.test(error.code)) throw error
      if (rows.length === 1) refused = error
      else for (const row of rows) await send([row])
      return
    }
    const sent = new Map(rows.map((row) => [row.id, row.updatedAt]))
    await db.transaction('rw', table, async () => {
      for (const row of saved) {
        const server = fromAccount(name, row)
        const local = await table.get(row.id)
        const ours = server.updatedAt <= sent.get(row.id)!
        // Edited again while this was going up: keep the edit, and note which version the account has.
        const next = ours && local && local.updatedAt !== sent.get(row.id) ? { ...local, sent: server.updatedAt } : ours ? server : settle(local, server)
        if (next) await table.put(next)
      }
    })
  }
  for (let i = 0; i < waiting.length; i += BATCH) await send(waiting.slice(i, i + BATCH))
  if (refused) throw refused
}

// The database codes for a table or column that isn't there, when the app was updated before the database.
const notSetUp = (error: unknown) => error instanceof SyncError && ['PGRST205', 'PGRST204', '42P01'].includes(error.code)

/** Runs for every table even when one fails, then reports the first problem. A table that isn't there yet can wait. */
async function each<T extends SyncTable>(tables: readonly T[], work: (name: T) => Promise<void>) {
  const results = await Promise.allSettled(tables.map(work))
  const failed = results.find((r) => r.status === 'rejected' && !notSetUp(r.reason))
  if (failed?.status === 'rejected') throw failed.reason
}

export async function syncEntries(server: Server) {
  await each(TABLES, (name) => pull(server, name))
  await joinSameDays()
  await fillRepeats()
  await each(TABLES, (name) => push(server, name))
}

export type Family = { id: string; members: { id: string; name: string }[] }
const FAMILY = 'family'
/** The family as last seen. Null means not in one, and undefined means this device hasn't checked yet. */
export async function readFamily(): Promise<Family | null | undefined> {
  const saved = (await db.state.get(FAMILY))?.value
  return saved === undefined ? undefined : JSON.parse(saved)
}

export async function syncFamily(server: FamilyServer, me: { id: string; name: string }) {
  let rows: MemberRow[]
  try {
    rows = await server.members()
  } catch (error) {
    if (notSetUp(error)) return
    throw error
  }
  const mine = rows.find((row) => row.user_id === me.id)
  if (mine && mine.name !== me.name) {
    await server.rename(me.name)
    mine.name = me.name
  }
  const family: Family | null = mine ? { id: mine.family_id, members: rows.map((row) => ({ id: row.user_id, name: row.name })) } : null
  await db.transaction('rw', [...SHARED.map(tableOf), db.state], async () => {
    const before = await readFamily()
    if (before?.id !== family?.id) {
      // What another family shares, or one they've left, has no place on this device.
      for (const name of SHARED) {
        await tableOf(name).clear()
        await db.state.delete(`pulled:${name}`)
      }
    }
    const value = JSON.stringify(family)
    if ((await db.state.get(FAMILY))?.value !== value) await db.state.put({ key: FAMILY, value })
  })
  if (!family) return
  const shared = server.shared(family.id)
  await each(SHARED, async (name) => {
    await pull(shared, name)
    await push(shared, name)
  })
  await dropOldPayments(me.id)
}

export async function hasUnsent() {
  for (const name of [...TABLES, ...SHARED]) if (await tableOf(name).filter(isUnsent).first()) return true
  return false
}
