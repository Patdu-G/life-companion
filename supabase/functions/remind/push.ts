// Sends one notification to one device, the way browsers ask for it (RFC 8291 and RFC 8292).
// The message is locked so only that device can read it, not Google or Apple on the way.

export type Keys = { public: string; private: JsonWebKey }
export type Device = { endpoint: string; p256dh: string; auth: string }

const CURVE = { namedCurve: 'P-256' }
/** Push services want a contact for whoever sends. */
const CONTACT = 'https://github.com/Patdu-G/life-companion'

const utf8 = (text: string) => new TextEncoder().encode(text)
export const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
export const fromBase64 = (text: string) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
function join(...parts: Uint8Array[]) {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of parts) {
    all.set(part, at)
    at += part.length
  }
  return all
}

/** The app's own identity. Devices only accept notifications signed with it. */
export async function makeKeys(): Promise<Keys> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', ...CURVE }, true, ['sign', 'verify']) as CryptoKeyPair
  return {
    public: toBase64(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))),
    private: await crypto.subtle.exportKey('jwk', pair.privateKey),
  }
}

export async function signature(endpoint: string, keys: Keys, now = Date.now()) {
  const key = await crypto.subtle.importKey('jwk', keys.private, { name: 'ECDSA', ...CURVE }, false, ['sign'])
  const part = (value: unknown) => toBase64(utf8(JSON.stringify(value)))
  const claim = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: CONTACT })}`
  const signed = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf8(claim)))
  return `vapid t=${claim}.${toBase64(signed)}, k=${keys.public}`
}

async function derive(secret: Uint8Array, salt: Uint8Array, info: Uint8Array, length: number) {
  const key = await crypto.subtle.importKey('raw', secret as BufferSource, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: info as BufferSource }, key, length * 8))
}

/** Tests pass their own salt and key pair, so the result can be compared with the standard's example. */
export async function lock(text: string, device: Pick<Device, 'p256dh' | 'auth'>, salt = crypto.getRandomValues(new Uint8Array(16)), pair?: CryptoKeyPair) {
  const mine = pair ?? await crypto.subtle.generateKey({ name: 'ECDH', ...CURVE }, true, ['deriveBits']) as CryptoKeyPair
  const minePublic = new Uint8Array(await crypto.subtle.exportKey('raw', mine.publicKey))
  const theirs = fromBase64(device.p256dh)
  const theirKey = await crypto.subtle.importKey('raw', theirs, { name: 'ECDH', ...CURVE }, false, [])
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: theirKey }, mine.privateKey, 256))
  const secret = await derive(shared, fromBase64(device.auth), join(utf8('WebPush: info\0'), theirs, minePublic), 32)
  const key = await crypto.subtle.importKey('raw', await derive(secret, salt, utf8('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt'])
  const iv = await derive(secret, salt, utf8('Content-Encoding: nonce\0'), 12)
  // The 2 marks the last (and only) part of the message.
  const locked = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(utf8(text), Uint8Array.of(2))))
  return join(salt, Uint8Array.of(0, 0, 16, 0, minePublic.length), minePublic, locked)
}

/** 'gone' means the device turned notifications off or removed the app. */
export async function send(device: Device, message: unknown, keys: Keys): Promise<'sent' | 'gone' | 'failed'> {
  try {
    const answer = await fetch(device.endpoint, {
      method: 'POST',
      headers: { Authorization: await signature(device.endpoint, keys), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '3600', Urgency: 'high' },
      body: await lock(JSON.stringify(message), device),
      signal: AbortSignal.timeout(10_000),
      redirect: 'error',
    })
    if (answer.ok) return 'sent'
    if (answer.status === 404 || answer.status === 410) return 'gone'
    console.error('Not delivered', answer.status, await answer.text())
  } catch (error) {
    console.error('Not delivered', error)
  }
  return 'failed'
}
