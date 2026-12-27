// Takes the pictures for the README, with the made-up sample. Run a check first, so there is a fresh build:
// npm run check -- today && node checks/pictures.mjs
import fs from 'node:fs'
import { start, w } from './browser.mjs'
import { addSample } from './sample.mjs'

const FOLDER = new URL('../docs/images/', import.meta.url)
const { end, person } = await start('readme')
const me = await person('alex', { sampleDay: true, studying: true })
await me.go('/home', 'First one here?')
await me.click('Start a family')
await me.until('Groceries')
await addSample(me)

/** What the screen shows without scrolling, sharp enough for a big display. */
async function picture(name, place, text, { width = 390, height = 844, mode = 'light' } = {}) {
  await me.size(width, height, mode)
  await me.s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: width < 768 ? 2 : 1.5, mobile: width < 768 })
  await me.go(place, text)
  await w(1600)
  const { data } = await me.s('Page.captureScreenshot', { format: 'png' })
  fs.writeFileSync(new URL(`${name}.png`, FOLDER), Buffer.from(data, 'base64'))
  console.log(name)
}

// A little more life than the sample has: a night, some water, people and goals.
await me.go('/health/goals', 'All of them are optional')
await me.click('Set a goal for Water')
await me.click('Set a goal for Sleep')
await me.go('/health/sleep', 'Fell asleep')
await me.set('start', '22:50')
await me.set('end', '06:40')
await me.click('Good')
await me.click('Save sleep')
await me.until('slept last night')
for (let i = 0; i < 5; i++) await me.click('Add a glass')
const pick = (id, value) => me.js(`(() => { const field = document.getElementById('${id}'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(field, '${value}'); field.dispatchEvent(new Event('change', { bubbles: true })) })()`)
for (const [name, day] of [['Mom', '29'], ['Lola', '31'], ['Ben', '30']]) {
  await me.go('/people/new', 'Birthday (optional)')
  await me.set('title', name)
  await pick('birthday-month', '12')
  await w(150)
  await pick('birthday-day', day)
  await w(150)
  await me.click('Save')
  await me.until('Everyone')
}
await me.go('/people/reply', 'Who is waiting?')
await me.set('name', 'Ben')
await me.set('note', 'dinner on Sunday')
await me.click('Save')
await me.until('Replies you owe')

await picture('today', '/', 'Good morning')
await picture('calendar', '/calendar', 'after this week')
await picture('health', '/health', 'slept last night')
await picture('people', '/people', 'Everyone')
await picture('money', '/money', "What's left")
await picture('journal-dark', '/journal', 'What you wrote', { mode: 'dark' })
await picture('school-dark', '/school', 'Deadlines', { mode: 'dark' })
await picture('home-dark', '/home', 'Chores', { mode: 'dark' })
await picture('desktop', '/', 'Good morning', { width: 1280, height: 800 })
await end()
