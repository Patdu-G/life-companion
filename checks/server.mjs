// A pretend Supabase for the browser checks. It serves a build of the app and answers sign-in, sync and
// reminders the way the real one does, using the real setup.sql in a small Postgres that lives in memory.
// Usage: node checks/server.mjs <folder with the build> [port]
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { BUILT_FOR } from './places.mjs'

const [, , folder, port = '0'] = process.argv
const PEOPLE = {
  alex: { id: '00000000-0000-4000-8000-000000000001', name: 'Alex Reyes', email: 'alex@example.com' },
  mom: { id: '00000000-0000-4000-8000-000000000002', name: 'Rosa Reyes', email: 'mom@example.com' },
}
const TYPES = {
  '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2',
}

const pg = new PGlite()
await pg.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth; grant usage on schema auth to anon, authenticated;
  create table auth.users(id uuid primary key);
  insert into auth.users values ('${PEOPLE.alex.id}'), ('${PEOPLE.mom.id}');
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`)
await pg.exec(fs.readFileSync(new URL('../supabase/setup.sql', import.meta.url), 'utf8'))

/** Who signs in next, and whether the server pretends to be unreachable. */
let who = 'alex', down = false
/** Requests the database refused, and where notifications were sent. */
const refused = [], sent = []

// The real reminder function, with its notifications caught instead of sent.
let origin = '', remind
const realFetch = globalThis.fetch
globalThis.Deno = {
  env: { get: (name) => ({ SUPABASE_URL: origin, SUPABASE_SERVICE_ROLE_KEY: 'service' })[name] },
  serve: (handler) => { remind = handler },
}
globalThis.fetch = async (url, options) => {
  if (String(url).startsWith(origin)) return realFetch(url, options)
  sent.push(new URL(url).host)
  return new Response(null, { status: 201 })
}

const base64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
function session(person) {
  const { id, name, email } = PEOPLE[person]
  const expires_at = Math.floor(Date.now() / 1000) + 3600
  return {
    access_token: `${base64({ alg: 'HS256', typ: 'JWT' })}.${base64({ sub: id, exp: expires_at, role: 'authenticated' })}.eA`,
    token_type: 'bearer', expires_in: 3600, expires_at, refresh_token: person,
    user: { id, aud: 'authenticated', email, app_metadata: {}, user_metadata: { full_name: name }, created_at: '2026-01-01T00:00:00Z' },
  }
}
const read = async (request) => {
  let body = ''
  for await (const part of request) body += part
  return body
}
const parse = (text) => { try { return JSON.parse(text) } catch { return {} } }

/** The few kinds of requests the app makes, run with that person's rights so the real security rules apply. */
async function database(request, url) {
  const table = url.pathname.slice('/rest/v1/'.length)
  const fn = table.match(/^rpc\/([a-z_]+)$/)?.[1]
  if (!fn && !/^[a-z]+$/.test(table)) throw Error('unknown table')
  const body = await read(request)
  const token = request.headers.authorization?.split(' ')[1]?.split('.')[1] ?? ''
  const { sub = '' } = parse(Buffer.from(token, 'base64url').toString())
  const role = request.headers.apikey === 'service' ? 'service_role' : sub ? 'authenticated' : 'anon'
  const asked = (name) => url.searchParams.get(name)

  return pg.transaction(async (tx) => {
    await tx.exec(`set local request.jwt.claim.sub = '${sub}'; set local role ${role}`)
    const query = async (sql, values) => (await tx.query(sql, values)).rows
    const rows = async (sql, values) => (await query(sql, values)).map((row) => row.r)
    if (fn) {
      const values = parse(body), names = Object.keys(values)
      const found = await query(`select * from ${fn}(${names.map((name, i) => `${name} => $${i + 1}`)})`, Object.values(values))
      return fn === 'family_code' ? found : (found[0]?.[fn] ?? null)
    }
    if (request.method === 'DELETE') {
      if (!asked('endpoint')) throw Error('delete without a filter')
      return rows(`delete from ${table} where endpoint = $1 returning to_jsonb(${table}) r`, [asked('endpoint').slice(3)])
    }
    if (request.method === 'PATCH') {
      return rows(`update ${table} set name = $1 where user_id = $2 returning to_jsonb(${table}) r`, [parse(body).name, asked('user_id').slice(3)])
    }
    if (request.method === 'GET') {
      const where = ['true'], values = []
      for (const column of ['user_id', 'family_id']) {
        if (asked(column)) where.push(`${column} = $${values.push(asked(column).slice(3))}`)
      }
      const after = asked('or')
      if (after) {
        const match = after.match(/^\(synced_at\.gt\."([^"]+)",and\(synced_at\.eq\."\1",id\.gt\.([0-9a-f-]+)\)\)$/)
        if (!match) throw Error(`unknown filter ${after}`)
        values.push(match[1], match[2])
        where.push(`(synced_at, id) > ($${values.length - 1}::timestamptz, $${values.length}::uuid)`)
      }
      const order = after ? 'order by synced_at, id' : table === 'members' ? 'order by joined_at' : ''
      return rows(`select to_jsonb(t) r from ${table} t where ${where.join(' and ')} ${order} limit ${Number(asked('limit')) || 1000}`, values)
    }
    const all = [parse(body)].flat(), columns = Object.keys(all[0])
    const key = { preferences: 'user_id', reminders: 'user_id', pushes: 'endpoint' }[table] ?? 'id'
    return rows(`insert into ${table} as t(${columns}) select ${columns} from jsonb_populate_recordset(null::${table}, $1::jsonb)
      on conflict (${key}) do update set ${columns.filter((c) => c !== key).map((c) => `${c} = excluded.${c}`)} returning to_jsonb(t) r`, [JSON.stringify(all)])
  })
}

/**
 * One build serves every check: the address inside it becomes the one this server got. Devices compare each
 * file with the fingerprint in sw.js, so those change along with it.
 */
const moved = new Map()
function move() {
  const code = fs.readdirSync(folder, { recursive: true }).filter((file) => file.endsWith('.js')).map((file) => path.resolve(folder, file))
  const worker = path.resolve(folder, 'sw.js')
  const fingerprint = (content) => createHash('sha256').update(content).digest('base64')
  let list = fs.readFileSync(worker, 'utf8')
  for (const file of code) {
    const before = fs.readFileSync(file, 'utf8')
    if (file === worker || !before.includes(BUILT_FOR)) continue
    const after = before.replaceAll(BUILT_FOR, origin)
    moved.set(file, after)
    list = list.replaceAll(fingerprint(before), fingerprint(after))
  }
  moved.set(worker, list)
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost')
  const open = {
    'access-control-allow-origin': '*', 'access-control-allow-methods': '*',
    'access-control-allow-headers': request.headers['access-control-request-headers'] ?? '*',
  }
  const send = (status, value) => response.writeHead(status, { 'content-type': 'application/json', ...open }).end(JSON.stringify(value))

  // How the checks steer this server and look inside it.
  if (url.pathname === '/check') {
    who = url.searchParams.get('user') ?? who
    if (url.searchParams.has('down')) down = url.searchParams.get('down') === '1'
    return send(200, { who, down, refused, sent, devices: (await pg.query('select 1 from pushes')).rows.length })
  }
  if (/^\/(auth|rest|functions)\//.test(url.pathname)) {
    if (request.method === 'OPTIONS') return response.writeHead(204, open).end()
    if (down && request.headers.apikey !== 'service') return request.socket.destroy()
  }
  if (url.pathname === '/functions/v1/remind') {
    const answer = await remind(new Request('http://localhost/', { method: request.method }))
    return response.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text())
  }
  if (url.pathname.endsWith('/authorize')) {
    const back = new URL(url.searchParams.get('redirect_to'))
    back.search = '?code=abc'
    return response.writeHead(302, { location: back.href }).end()
  }
  if (url.pathname.endsWith('/token')) {
    const { refresh_token } = parse(await read(request))
    return send(200, session(PEOPLE[refresh_token] ? refresh_token : who))
  }
  if (url.pathname.endsWith('/logout')) return response.writeHead(204, open).end()
  if (url.pathname.startsWith('/rest/v1/')) {
    try {
      return send(200, await database(request, url))
    } catch (error) {
      refused.push(`${url.pathname} ${error.message}`)
      return send(400, { code: error.code ?? 'X', message: error.message })
    }
  }

  let file = path.join(folder, url.pathname)
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(folder, 'index.html')
  const type = path.extname(file)
  const content = moved.get(path.resolve(file)) ?? fs.readFileSync(file)
  response.writeHead(200, { 'content-type': TYPES[type] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(content)
})

server.listen(Number(port), '127.0.0.1', async () => {
  origin = `http://localhost:${server.address().port}`
  if (origin !== BUILT_FOR) move()
  await import(new URL('.builds/remind/index.ts', import.meta.url).href)
  console.log(origin)
})
