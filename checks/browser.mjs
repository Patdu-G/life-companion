// Starts the pretend server and a hidden Chrome, and gives a check the steps a person would take.
// Chrome is driven through its own debugging connection, so no extra browser tool is needed.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { BUILDS, CHROME, PICTURES, PROJECT } from './places.mjs'

export const w = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Serves a build, on any free port unless one is given. */
export async function serve(build, port = 0) {
  const server = spawn(process.execPath, [path.join(PROJECT, 'checks/server.mjs'), path.join(BUILDS, build), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] })
  const address = await new Promise((resolve, reject) => {
    server.stdout.once('data', (text) => resolve(String(text).trim()))
    server.once('exit', () => reject(Error('The pretend server stopped before it was ready.')))
  })
  return { address, stop: () => new Promise((resolve) => { server.once('exit', resolve); server.kill() }) }
}

/** Opens a hidden Chrome with nothing in it. */
export async function openChrome() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'life-companion-check-'))
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' })
  const note = path.join(profile, 'DevToolsActivePort')
  for (let i = 0; i < 240 && !(fs.existsSync(note) && fs.readFileSync(note, 'utf8').includes('\n')); i++) await w(250)
  const [port, place] = fs.readFileSync(note, 'utf8').split('\n')
  const browser = await connect(`ws://127.0.0.1:${port}${place}`)
  const newTab = async (browserContextId) => {
    const { targetId } = await browser.s('Target.createTarget', { url: 'about:blank', browserContextId })
    return connect(`ws://127.0.0.1:${port}/devtools/page/${targetId}`)
  }
  const close = async () => {
    const closed = new Promise((resolve) => { chrome.once('exit', resolve) })
    void browser.s('Browser.close')
    await Promise.race([closed, w(5000)])
    chrome.kill()
    // Only the empty profile made above. Windows may hold on to it for a moment.
    try { fs.rmSync(profile, { recursive: true, maxRetries: 10, retryDelay: 200 }) } catch { /* The system clears its temporary folder by itself. */ }
  }
  return { browser, newTab, close }
}

async function connect(address) {
  const socket = new WebSocket(address)
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  let last = 0
  const waiting = new Map(), errs = []
  socket.onmessage = (event) => {
    const { id, result, method, params } = JSON.parse(event.data)
    if (id) { waiting.get(id)?.(result ?? {}); waiting.delete(id) }
    if (method === 'Runtime.exceptionThrown') errs.push(params.exceptionDetails.exception?.description)
    if (method === 'Runtime.consoleAPICalled' && params.type === 'error') errs.push(JSON.stringify(params.args.map((a) => a.value ?? a.description)))
  }
  const s = (method, params = {}) => new Promise((resolve) => {
    waiting.set(++last, resolve)
    socket.send(JSON.stringify({ id: last, method, params }))
  })
  return { errs, s }
}

let failed = 0
export const ok = (what, passed) => {
  if (!passed) failed++
  console.log(passed ? 'ok  ' : 'FAIL', what)
}

const AXE = fs.readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
const RUN_AXE = `(async () => {
  await new Promise((r) => setTimeout(r, 450)) // Half-faded text would fail on contrast.
  const { violations } = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'], resultTypes: ['violations'] })
  // Short words under a graph can be hidden from screen readers on purpose, when the label says them in full.
  const hidden = (e) => [...e.querySelectorAll('*')].every((part) => part.closest('[aria-hidden=true]')) && ![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())
  for (const v of violations) if (v.id === 'label-content-name-mismatch') v.nodes = v.nodes.filter((n) => !hidden(document.querySelector(n.target[0])))
  return violations.filter((v) => v.nodes.length).map((v) => v.id + ': ' + v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', '))
})()`
// Anything past the edge of the screen, or text wider than its own box.
const CUT_OFF = `[...document.querySelectorAll('main *')].filter((e) => !e.closest('[aria-hidden=true], .sr-only, svg') && e.getClientRects().length
  && (e.getBoundingClientRect().right > innerWidth + 1
    || e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline' && !e.className.includes?.('line-clamp') && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()))
  ).slice(0, 4).map((e) => e.innerText.slice(0, 30)).join(' | ')`

/** The morning of the day the sample entries are for. */
const SAMPLE_CLOCK = `{
  const Real = Date, ahead = new Real(2026, 11, 24, 10, 40).getTime() - Real.now()
  globalThis.Date = class extends Real {
    constructor(...parts) { parts.length ? super(...parts) : super(Real.now() + ahead) }
    static now() { return Real.now() + ahead }
  }
}`

/** Starts what one check needs. Its name is also the folder for its pictures. */
export async function start(name, build = 'app') {
  const pictures = path.join(PICTURES, name)
  fs.mkdirSync(pictures, { recursive: true })
  const server = await serve(build)
  const chrome = await openChrome()
  const B = server.address
  const people = []

  const end = async () => {
    const { refused } = await (await fetch(`${B}/check`)).json()
    ok(`the server refused nothing ${refused.join()}`, !refused.length)
    const errors = people.flatMap((person) => person.errs)
    ok(`no errors on the page ${errors.join()}`, !errors.length)
    await stop()
  }
  const stop = async () => {
    await Promise.all([chrome.close(), server.stop()])
    process.exit(failed ? 1 : 0)
  }
  const giveUp = async (why) => { ok(why, false); await stop() }
  setTimeout(() => giveUp('finished in time'), 240_000)
  process.once('uncaughtException', (error) => giveUp(error.stack))
  process.once('unhandledRejection', (error) => giveUp(error?.stack ?? String(error)))

  /** Someone with their own browser, signed in and past the first questions. */
  async function person(who, { sampleDay = false, studying = false } = {}) {
    const { browserContextId } = await chrome.browser.s('Target.createBrowserContext')
    const { s, errs } = await chrome.newTab(browserContextId)
    const js = async (expression) => (await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value
    const frame = (width, height) => s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1.5, mobile: width < 768 })
    const size = (width, height, mode = 'light') =>
      Promise.all([frame(width, height), s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: mode }] })])
    const has = (text) => js(`!!document.body?.innerText.includes(${JSON.stringify(text)})`)
    /** For something that should appear: gives a slow computer a moment. `has` is for what should not be there. */
    const sees = async (text) => {
      for (let i = 0; i < 34; i++) { if (await has(text)) return true; await w(150) }
      return false
    }
    const until = async (text) => {
      for (let i = 0; i < 130; i++) { if (await has(text)) return; await w(150) }
      await giveUp(`${who} sees "${text}", but there was: ${await js('location.pathname + " " + document.body.innerText')}`)
    }
    /** Presses the first thing whose words start with this, or the last one. */
    const click = async (text, last = false) => {
      const found = await js(`(() => {
        const all = [...document.querySelectorAll('button, main a, main label')].filter((e) => (e.getAttribute('aria-label') || e.innerText).trim().startsWith(${JSON.stringify(text)}))
        const one = ${last} ? all.at(-1) : all[0]
        one?.click()
        return !!one
      })()`)
      if (!found) await giveUp(`${who} can press "${text}", but there was: ${await js('document.body.innerText')}`)
      await w(300)
    }
    /** Waits for the field first, because a heading can be there a moment before its form. */
    const set = async (id, value) => {
      const there = () => js(`!!document.getElementById('${id}')`)
      for (let i = 0; i < 60 && !(await there()); i++) await w(100)
      if (!(await there())) await giveUp(`${who} finds the field "${id}", but there was: ${await js('location.pathname')}`)
      await js(`(() => {
        const field = document.getElementById('${id}')
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, ${JSON.stringify(value)})
        field.dispatchEvent(new Event('input', { bubbles: true }))
      })()`)
      await w(100)
    }
    const go = async (place, text) => { await s('Page.navigate', { url: B + place }); await until(text) }
    /** Coming back to the app makes it sync. */
    const sync = async () => { await js(`document.dispatchEvent(new Event('visibilitychange'))`); await w(900) }
    const shot = async (picture) => {
      const [width, height] = [await js('innerWidth'), await js('Math.max(document.body.scrollHeight, innerHeight)')]
      await frame(width, height)
      await w(300)
      const { data } = await s('Page.captureScreenshot', { format: 'png' })
      fs.writeFileSync(path.join(pictures, `${picture}.png`), Buffer.from(data, 'base64'))
      await frame(width, 844)
    }
    const audit = async (screen) => {
      if (!(await js('!!window.axe'))) await js(`${AXE};0`)
      const problems = await js(RUN_AXE)
      ok(`accessible: ${screen} ${problems?.join('; ') ?? 'could not check'}`, problems?.length === 0)
      ok(`no sideways scroll: ${screen}`, !(await js('document.documentElement.scrollWidth > innerWidth')))
      const cut = await js(CUT_OFF)
      ok(`nothing cut off: ${screen} ${cut}`, cut === '')
    }

    for (const part of ['Page', 'Runtime', 'Network']) await s(`${part}.enable`)
    // The offline copy has its own check, in update.mjs.
    await s('Network.setBypassServiceWorker', { bypass: true })
    if (sampleDay) await s('Page.addScriptToEvaluateOnNewDocument', { source: SAMPLE_CLOCK })
    await size(390, 844)
    await fetch(`${B}/check?user=${who}`)
    await go('/', 'Continue with Google')
    await click('Continue with Google')
    const onToday = () => js(`!!document.querySelector('section[aria-label="Your day"] li')`)
    // A second device of the same person has the answers already.
    for (let i = 0; i < 130 && !(await has('Are you studying?')) && !(await onToday()); i++) await w(150)
    if (await has('Are you studying?')) {
      await click(studying ? 'Yes, add School' : 'No, skip it')
      await until('Start my day')
      await click('Start my day')
    }
    for (let i = 0; i < 130 && !(await onToday()); i++) await w(150)
    if (!(await onToday())) await giveUp(`${who} gets to Today, but there was: ${await js('document.body.innerText')}`)
    const one = { s, js, errs, size, has, sees, until, click, set, go, sync, shot, audit }
    people.push(one)
    return one
  }
  return { B, person, end }
}
