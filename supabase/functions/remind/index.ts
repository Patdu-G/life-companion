import { remindersFor, type Person } from '../../../src/lib/reminders'
import { makeKeys, send, type Device, type Keys } from './push'

// Runs every five minutes (see supabase/reminders.sql) and sends the reminders that are due.
// `npm run build:remind` turns this into one file to paste into Supabase.
//
// Anyone may call it, because calling it only makes it look at the clock early: each reminder goes
// out once, only to the person's own devices, and the answer says nothing about anyone.

declare const Deno: { env: { get(name: string): string | undefined }; serve(answer: (request: Request) => Promise<Response>): void }
type Work = { keys: Keys | null; people: (Person & { devices: Device[] })[]; tests: Device[] }

/** Calls a function in the database that only the server's own key may use. */
async function ask<T>(name: string, values: Record<string, unknown> = {}): Promise<T> {
  const secret = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default as string | undefined
  const older = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  // The older kind of key also has to be sent as a sign-in. The newer kind can't be.
  const headers: Record<string, string> = secret ? { apikey: secret } : { apikey: older!, Authorization: `Bearer ${older}` }
  const answer = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(values),
  })
  if (!answer.ok) throw new Error(`${name}: ${answer.status} ${await answer.text()}`)
  const text = await answer.text()
  return (text ? JSON.parse(text) : undefined) as T
}

async function deliver(devices: Device[], message: unknown, keys: Keys) {
  const results = await Promise.all(devices.map(async (device) => {
    const result = await send(device, message, keys)
    if (result === 'gone') await ask('reminder_gone', { address: device.endpoint })
    return result
  }))
  return results.includes('sent') || !results.includes('failed')
}

async function remind() {
  const work = await ask<Work>('reminder_work')
  const keys = work.keys ?? await ask<Keys>('reminder_start', { new_keys: await makeKeys() })
  const now = new Date()
  const jobs = work.people.flatMap((person) => remindersFor(person, now).map(async ({ key, ...message }) => {
    // Only one run gets to send each reminder, even when two overlap.
    if (!await ask<boolean>('reminder_claim', { person: person.id, reminder: key })) return
    if (!await deliver(person.devices, { ...message, tag: key }, keys)) await ask('reminder_claim', { person: person.id, reminder: key, undo: true })
  }))
  if (work.tests.length) jobs.push(deliver(work.tests, { title: 'Reminders work', body: 'This is what they look like on this device.', url: '/settings/reminders', tag: 'test' }, keys).then(() => {}))
  const failed = (await Promise.allSettled(jobs)).find((job) => job.status === 'rejected')
  if (failed) throw failed.reason
}

const OPEN = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }
Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: OPEN })
  try {
    await remind()
    return Response.json({ ok: true }, { headers: OPEN })
  } catch (error) {
    console.error('Reminders failed', error)
    return Response.json({ ok: false }, { status: 500, headers: OPEN })
  }
})
