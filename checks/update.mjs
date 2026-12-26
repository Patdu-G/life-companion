// Opening without internet, and updating from the version before without losing anything or closing a form.
import { ok, openChrome, serve, w } from './browser.mjs'
import { BUILT_FOR } from './places.mjs'

// Each device checks its saved files, so here the build has to be served at the very address it was made for.
const PORT = new URL(BUILT_FOR).port
let server = await serve('before', PORT)
const chrome = await openChrome()
const stop = async (code) => {
  await Promise.all([chrome.close(), server.stop()])
  process.exit(code)
}
setTimeout(() => { ok('finished in time', false); void stop(1) }, 240_000)

const { s } = await chrome.newTab()
const js = async (expression) => {
  const { result, exceptionDetails } = await s('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true })
  if (exceptionDetails) throw Error(exceptionDetails.exception?.description)
  return result?.value
}
const until = async (what, test) => {
  for (let i = 0; i < 200; i++) {
    // While a page is loading there is nothing to ask yet.
    try { if (await js(`return ${test}`)) return } catch { /* Try again. */ }
    await w(150)
  }
  throw Error(`never: ${what} | ${await js('return location.href + " " + document.body.innerText.slice(0, 300)').catch((error) => error.message)}`)
}
const shows = (text) => `document.body.innerText.includes(${JSON.stringify(text)})`
const click = (text) => js(`[...document.querySelectorAll('button, a')].find((e) => e.textContent.trim().includes(${JSON.stringify(text)})).click()`)
const go = (place) => s('Page.navigate', { url: BUILT_FOR + place })
const type = (text) => js(`
  const field = document.querySelector('main input')
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, ${JSON.stringify(text)})
  field.dispatchEvent(new Event('input', { bubbles: true }))
  await new Promise((r) => setTimeout(r, 100))`)
/** Which version is running, by the name of its code. */
const running = () => js(`return document.querySelector('script[src*="assets/index"]').getAttribute('src')`)
const isWaiting = '!!(await navigator.serviceWorker.getRegistration()).waiting'
/** The app leaves the screen or comes back to it. */
const appIs = (state) => js(`
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => '${state}' })
  document.dispatchEvent(new Event('visibilitychange'))`)

try {
  await s('Page.enable')
  await go('/')
  await until('welcome', shows('Continue with Google'))
  await click('Continue with Google')
  await until('first question', shows('Are you studying?'))
  await click('No, skip it')
  await until('ready', shows('Start my day'))
  await click('Start my day')
  await until('today', shows("See what's next"))
  await js('await navigator.serviceWorker.ready')
  const { installabilityErrors } = await s('Page.getInstallabilityErrors')
  ok(`can be installed ${JSON.stringify(installabilityErrors)}`, installabilityErrors.length === 0)

  await go('/tasks/new')
  await until('form', `!!document.querySelector('main input')`)
  await type('Buy rice')
  await js(`document.querySelector('main button[type=submit]').click()`)
  await until('task', shows('Buy rice'))
  await w(2000)
  const before = await running()

  await server.stop()
  await go('/')
  await until('offline', shows('Buy rice'))
  ok('opens without internet, with what was written', true)
  await go('/settings/install')
  await until('another page offline', shows('Add to your home screen'))
  ok('other pages open without internet too', true)
  ok('the letters are saved on the device', await js(`return (await document.fonts.load('16px "Manrope Variable"')).length > 0`))

  server = await serve('app', PORT)
  await go('/tasks/new')
  await until('form', `!!document.querySelector('main input')`)
  await type('Half typed')
  await js('window.samePage = true')
  await appIs('visible')
  await until('new version ready', isWaiting)
  await w(500)
  await appIs('hidden')
  await w(2500)
  ok('an open form is not closed by an update', await js(`return document.querySelector('main input')?.value === 'Half typed' && window.samePage === true && ${isWaiting}`))

  await go('/')
  await until('today again', shows('Buy rice'))
  ok('still the version before', (await running()) === before)
  await until('new version still ready', isWaiting)
  await appIs('hidden')
  await until('the new version', `document.querySelector('script[src*="assets/index"]').getAttribute('src') !== ${JSON.stringify(before)}`)
  await until('entries', shows('Buy rice'))
  ok('updated in the background, with everything kept', true)
  await stop(0)
} catch (error) {
  ok(error.message, false)
  await stop(1)
}
