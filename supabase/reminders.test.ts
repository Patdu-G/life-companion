// @vitest-environment node
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { fromBase64, lock, makeKeys, signature, toBase64 } from './functions/remind/push'
import { GAB, MOM, SAM, startAccount } from './testAccount'

let account: Awaited<ReturnType<typeof startAccount>>
let run: (request: Request) => Promise<Response>
/** What the pretend notification service received, and how it answers. */
let sent: { url: string; headers: Record<string, string>; body: Uint8Array }[] = []
let answer = 201
let key = 'secret'

beforeAll(async () => {
  account = await startAccount()
  vi.stubGlobal('Deno', {
    env: { get: (name: string) => ({ SUPABASE_URL: 'https://db.test', SUPABASE_SECRET_KEYS: JSON.stringify({ default: key }) })[name] },
    serve: (handler: typeof run) => { run = handler },
  })
  vi.stubGlobal('fetch', async (url: string, options: { headers: Record<string, string>; body: never }) => {
    if (!url.startsWith('https://db.test/')) {
      sent.push({ url, headers: options.headers, body: options.body })
      return new Response(null, { status: answer })
    }
    expect(options.headers.apikey).toBe('secret')
    const name = url.split('/').at(-1)!
    const values = JSON.parse(options.body) as Record<string, unknown>
    const list = Object.keys(values).map((n, i) => `${n} => $${i + 1}`).join()
    const { rows } = await account.asServer(`select ${name}(${list}) as value`, Object.values(values))
    return rows[0].value === '' || rows[0].value == null ? new Response(null, { status: 204 }) : Response.json(rows[0].value)
  })
  await import('./functions/remind/index')
}, 60_000)

const now = () => run(new Request('https://db.test/functions/v1/remind', { method: 'POST' }))
const phones: Record<string, { pair: CryptoKeyPair; auth: string }> = {}
async function addPhone(user: string, name: string, test = false) {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair
  const auth = toBase64(crypto.getRandomValues(new Uint8Array(16)))
  phones[name] = { pair, auth }
  const p256dh = toBase64(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)))
  await account.as(user, 'insert into pushes (endpoint, p256dh, auth, test) values ($1, $2, $3, $4)', [`https://fcm.googleapis.com/fcm/send/${name}`, p256dh, auth, test])
}
/** Opens a message the way a phone does. */
async function open({ url, body }: (typeof sent)[number]) {
  const { pair, auth } = phones[url.split('/').at(-1)!]
  const text = new TextEncoder()
  const [salt, sender, locked] = [body.slice(0, 16), body.slice(21, 86), body.slice(86)]
  const mine = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  const theirs = await crypto.subtle.importKey('raw', sender, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: theirs }, pair.privateKey, 256)
  const derive = async (secret: ArrayBuffer, saltBytes: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, bits: number) =>
    crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: saltBytes, info }, await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']), bits)
  const secret = await derive(shared, fromBase64(auth), new Uint8Array([...text.encode('WebPush: info\0'), ...mine, ...sender]), 256)
  const aes = await crypto.subtle.importKey('raw', await derive(secret, salt as Uint8Array<ArrayBuffer>, text.encode('Content-Encoding: aes128gcm\0'), 128), 'AES-GCM', false, ['decrypt'])
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: await derive(secret, salt as Uint8Array<ArrayBuffer>, text.encode('Content-Encoding: nonce\0'), 96) }, aes, locked as Uint8Array<ArrayBuffer>))
  expect(plain.at(-1)).toBe(2)
  return JSON.parse(new TextDecoder().decode(plain.slice(0, -1)))
}

const choose = (user: string, journal: string | null = null) =>
  account.as(user, `insert into reminders (timezone, morning, evening, journal, before_start) values ('Asia/Manila', '07:00', '20:00', $1, 30)`, [journal])
const row = (table: string, values: Record<string, unknown>) => {
  const all: Record<string, unknown> = { id: crypto.randomUUID(), created_at: '2026-12-01', updated_at: '2026-12-01', ...values }
  return account.pg.query(`insert into ${table} (${Object.keys(all)}) values (${Object.keys(all).map((_, i) => `$${i + 1}`)})`, Object.values(all))
}
const TODAY = '2026-12-23'

beforeEach(async () => {
  sent = []
  answer = 201
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await account.pg.exec('truncate reminders, pushes, reminded, push_keys, tasks, plans, subjects, deadlines, entries, bills, people, health, preferences, families, members, chores, housebills cascade')
  // Only the clock the function reads. The database keeps the real one, so its dates are moved below.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T07:00:00+08:00`))
  await account.pg.exec(`create schema if not exists pretend; create or replace function pretend.today() returns date language sql as $$ select date '${TODAY}' $$;`)
  const { rows } = await account.pg.query<{ code: string }>(`select pg_get_functiondef('public.reminder_work'::regproc) as code`)
  await account.pg.exec(rows[0].code.replaceAll(/current_date/gi, 'pretend.today()'))
  await account.pg.exec('grant usage on schema pretend to service_role')
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

test("locks a message exactly like the standard's own example", async () => {
  const publicKey = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'
  const raw = fromBase64(publicKey)
  const jwk = { kty: 'EC', crv: 'P-256', d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', x: toBase64(raw.slice(1, 33)), y: toBase64(raw.slice(33)) }
  const curve = { name: 'ECDH', namedCurve: 'P-256' }
  const pair = { privateKey: await crypto.subtle.importKey('jwk', jwk, curve, false, ['deriveBits']), publicKey: await crypto.subtle.importKey('raw', raw, curve, true, []) }
  const device = { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }
  expect(toBase64(await lock('When I grow up, I want to be a watermelon', device, fromBase64('DGv6ra1nlYgDCS1FRnbzlw'), pair)))
    .toBe('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN')
})

test('signs with a key the notification service can check', async () => {
  const keys = await makeKeys()
  const [, token, shown] = (await signature('https://web.push.apple.com/abc', keys)).match(/^vapid t=(.+), k=(.+)$/)!
  const [head, claim, signed] = token.split('.')
  expect(shown).toBe(keys.public)
  expect(JSON.parse(atob(claim)).aud).toBe('https://web.push.apple.com')
  const check = await crypto.subtle.importKey('raw', fromBase64(shown), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
  expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, check, fromBase64(signed), new TextEncoder().encode(`${head}.${claim}`))).toBe(true)
})

test('each person gets their own things once, on all their devices', async () => {
  await account.as(GAB, `select start_family('Gab')`)
  const family = (await account.pg.query<{ id: string }>('select id from families')).rows[0].id
  await account.pg.query(`insert into members (user_id, family_id, name) values ($1, $2, 'Mom')`, [MOM, family])
  await choose(GAB); await choose(MOM)
  await addPhone(GAB, 'phone'); await addPhone(GAB, 'laptop'); await addPhone(MOM, 'moms')
  await row('tasks', { user_id: GAB, title: 'Call the bank', day: TODAY })
  await row('tasks', { user_id: GAB, title: 'Already done', day: TODAY, done_on: TODAY })
  await row('tasks', { user_id: GAB, title: 'Deleted', day: TODAY, deleted_at: TODAY })
  await row('chores', { family_id: family, title: 'Dishes', day: TODAY, for_id: MOM })
  await row('chores', { family_id: family, title: 'Anyone', day: TODAY })
  await row('bills', { user_id: GAB, title: 'Phone plan', amount: 29900, day: '2026-12-24' })
  await row('housebills', { family_id: family, title: 'Electricity', amount: 215075, day: '2026-12-26' })
  await row('deadlines', { user_id: GAB, title: 'Of a deleted subject', subject_id: crypto.randomUUID(), day: TODAY })
  expect((await now()).status).toBe(200)
  const got = Object.fromEntries(await Promise.all(sent.map(async (s) => [s.url.split('/').at(-1), (await open(s)).body])))
  const gabs = 'Today: Call the bank\nTomorrow: Phone plan\nIn 3 days: Electricity'
  expect(got).toEqual({ phone: gabs, laptop: gabs, moms: 'Today: Dishes\nIn 3 days: Electricity' })
  expect(JSON.stringify(got)).not.toMatch(/299|2150|215/)
  vi.setSystemTime(new Date(`${TODAY}T07:05:00+08:00`))
  await Promise.all([now(), now()])
  expect(sent).toHaveLength(3)
})

test('birthdays are sent, and hidden areas stay quiet', async () => {
  await account.as(GAB, `select start_family('Gab')`)
  const family = (await account.pg.query<{ id: string }>('select id from families')).rows[0].id
  await choose(GAB); await addPhone(GAB, 'phone')
  await row('people', { user_id: GAB, title: 'Ana', birthday: '12-30', dates: JSON.stringify([{ title: 'Name day', day: '12-23' }]), reply_since: TODAY, reply_note: 'private words' })
  await row('people', { user_id: GAB, title: 'Removed', birthday: '12-23', deleted_at: TODAY })
  await row('people', { user_id: MOM, title: 'Someone of Mom', birthday: '12-23' })
  await row('tasks', { user_id: GAB, title: 'Call the bank', day: TODAY })
  await row('deadlines', { user_id: GAB, title: 'Essay', day: TODAY })
  await row('bills', { user_id: GAB, title: 'Phone plan', amount: 29900, day: TODAY })
  await row('chores', { family_id: family, title: 'Dishes', day: TODAY, for_id: GAB })
  await now()
  expect((await open(sent[0])).body).toBe("Today: Name day, Ana, Call the bank, Dishes, Essay and 1 more\nIn a week: Ana's birthday")
  await account.pg.exec('truncate reminded')
  sent = []
  await account.pg.query(`insert into preferences (user_id, theme, mode, tabs, hidden, updated_at) values ($1, 'earthy', 'match', '[]', '["people","school","money","home"]', now())`, [GAB])
  await now()
  expect((await open(sent[0])).body).toBe('Today: Call the bank')
})

test('health goals are only mentioned to someone who asked, and never with numbers', async () => {
  await choose(GAB); await addPhone(GAB, 'phone')
  await account.pg.query(`insert into preferences (user_id, theme, mode, tabs, health_goals, updated_at) values ($1, 'earthy', 'match', '[]', '{"water": 8, "sleep": 480, "workouts": null}', now())`, [GAB])
  const log = (kind: string, amount: number, more = {}) => row('health', { user_id: GAB, kind, day: TODAY, amount, ...more })
  // Two devices counted water, and together they reach the goal.
  await log('water', 5); await log('water', 3); await log('sleep', 431)
  await row('health', { user_id: MOM, kind: 'sleep', day: TODAY, amount: 600 })
  vi.setSystemTime(new Date(`${TODAY}T20:00:00+08:00`))
  await now()
  expect(sent).toHaveLength(0)
  await account.as(GAB, 'update reminders set health = true')
  await now()
  expect(await open(sent[0])).toMatchObject({ title: 'Before the day ends', body: 'Health goals not reached yet: sleep', url: '/health' })
  await account.pg.exec('truncate reminded')
  sent = []
  await account.pg.exec(`update preferences set hidden = '["health"]'`)
  await now()
  expect(sent).toHaveLength(0)
})

test('two runs at the same moment still send once', async () => {
  await choose(GAB); await addPhone(GAB, 'phone')
  await now()
  await row('tasks', { user_id: GAB, title: 'Call Mom', day: TODAY })
  await Promise.all([now(), now(), now()])
  expect(sent).toHaveLength(1)
})

test('a journal nudge never carries what was written', async () => {
  await choose(GAB, '21:00'); await choose(MOM, '21:00')
  await addPhone(GAB, 'phone'); await addPhone(MOM, 'moms')
  await row('entries', { user_id: GAB, day: TODAY, text: 'Secret words' })
  await row('entries', { user_id: MOM, day: TODAY, mood: 3, text: ' ' })
  expect(JSON.stringify((await account.asServer('select reminder_work() as work')).rows)).not.toContain('Secret')
  vi.setSystemTime(new Date(`${TODAY}T21:00:00+08:00`))
  await now()
  expect(sent.map((s) => s.url.split('/').at(-1))).toEqual(['moms'])
})

test('tries again after a failure, and forgets devices that are gone', async () => {
  await choose(GAB); await addPhone(GAB, 'phone')
  await row('tasks', { user_id: GAB, title: 'Call Mom', day: TODAY })
  answer = 500; await now()
  answer = 201; await now(); await now()
  expect(sent).toHaveLength(2)
  await row('plans', { user_id: GAB, title: 'Gym', day: TODAY, start_time: '07:20', end_time: '08:00' })
  answer = 410; await now()
  expect((await account.pg.query('select * from pushes')).rows).toEqual([])
})

test('a test goes only to the device that asked, once, and keys never change', async () => {
  await addPhone(GAB, 'phone', true); await addPhone(GAB, 'laptop')
  await now()
  const first = (await account.as(GAB, 'select reminder_key() as key')).rows[0].key
  await now()
  expect(sent).toHaveLength(1)
  expect(await open(sent[0])).toMatchObject({ title: 'Reminders work' })
  expect((await account.as(GAB, 'select reminder_key() as key')).rows[0].key).toBe(first)
  expect(sent[0].headers.Authorization).toContain(`k=${first}`)
})

test('people reach only their own devices and choices, and never the keys', async () => {
  await choose(GAB); await addPhone(GAB, 'phone'); await now()
  for (const table of ['reminders', 'pushes']) {
    expect((await account.as(MOM, `select * from ${table}`)).rows).toEqual([])
    expect((await account.as(MOM, `delete from ${table}`)).affectedRows).toBe(0)
    await expect(account.as(null, `select * from ${table}`)).rejects.toThrow(/permission denied/)
  }
  for (const who of [null, SAM]) {
    for (const table of ['push_keys', 'reminded']) await expect(account.as(who, `select * from ${table}`)).rejects.toThrow(/permission denied/)
    for (const call of ['reminder_work()', `reminder_start('{}')`, `reminder_claim('${GAB}', 'x')`, `reminder_gone('x')`]) await expect(account.as(who, `select ${call}`)).rejects.toThrow(/permission denied/)
  }
  await expect(account.as(null, 'select reminder_key()')).rejects.toThrow(/permission denied/)
  await expect(account.as(MOM, `insert into pushes (endpoint, user_id, p256dh, auth) values ('https://fcm.googleapis.com/x', '${GAB}', 'a', 'b')`)).rejects.toThrow(/row-level security/)
})

test('only real notification services are accepted as addresses', async () => {
  const add = (endpoint: string) => account.as(GAB, `insert into pushes (endpoint, p256dh, auth) values ($1, 'a', 'b')`, [endpoint])
  for (const good of ['https://fcm.googleapis.com/fcm/send/a', 'https://web.push.apple.com/a', 'https://updates.push.services.mozilla.com/a', 'https://wns2-sg2p.notify.windows.com/a']) await add(good)
  for (const bad of ['http://fcm.googleapis.com/a', 'https://example.com/a', 'https://evilgoogle.com/a', 'https://example.com/https://google.com/', 'https://google.com.example.com/a', 'https://me@example.com/google.com/']) await expect(add(bad)).rejects.toThrow(/check constraint/)
})
