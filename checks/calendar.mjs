// Calendar with a made-up month: week and month, one day, what comes later, and adding to a day.
import { ok, start, w } from './browser.mjs'
import { addSample } from './sample.mjs'

const { end, person } = await start('calendar')
const me = await person('alex', { sampleDay: true, studying: true })
await me.go('/home', 'First one here?')
await me.click('Start a family')
await me.until('Groceries')
await addSample(me)
const at = () => me.js('location.pathname + location.search')
const back = async () => { await me.js(`document.querySelector('main header a').click()`); await w(500) }
/** The words of one day in the list, found by its number. */
const day = (number) => me.js(`[...document.querySelectorAll('main li')].filter((l) => l.querySelector('h2') && l.querySelector('h2').innerText.split(/\\s+/).includes('${number}')).map((l) => l.innerText).join(' ')`)

await me.go('/home', 'Chores')
await me.shot('home')
await me.go('/calendar', 'Dec 21 to 27')
await me.until('Quiz on probability')
ok('the next thing is the answer on top', await me.js(`/Tomorrow\\s+Web development, 5:00/.test(document.querySelector('main header').innerText)`))
ok('what is due comes first in a day', await me.js(`(() => { const t = document.querySelector('main').innerText; return t.indexOf('Quiz on probability') < t.indexOf('5:00 to 7:00') })()`))
ok('each day has its own things', (await day(25)).includes('Lab 2') && (await day(26)).includes('Lunch with Tita Baby') && !(await day(26)).includes('Quiz'))
ok('free days in one line', await me.sees('Free this week: Sunday'))
ok('later is folded, but says what is next', (await me.sees('3 more after this week')) && (await me.sees('Next: Final project proposal')) && !(await me.has('Group call')))
await me.shot('week')
await me.audit('week')

await me.click('3 more after this week')
ok('later opens', (await me.sees('Group call')) && (await me.sees('Finish my portfolio site')) && (await me.sees('Weekly classes are not listed here')))
await me.shot('later')
await me.audit('later')
await me.click('Group call')
await me.until('Delete')
await back()
ok('coming back finds it still open', (await at()).includes('later=1') && (await me.sees('Group call')))
await me.click('3 more after this week')
ok('and it folds again', !(await me.has('Group call')))

await me.click('Today, Thursday')
await me.click('Open Today')
ok('today leads to Today', (await at()) === '/')
await me.go('/calendar?day=2026-12-27', 'This day is free')
await me.click('Add')
ok('Add knows the day', await me.sees('Add to Sun, Dec 27'))
await me.shot('add')
await me.audit('add')
await me.click('Plan')
await me.until('Starts')
ok('and fills it in', await me.js(`[...document.querySelectorAll('input[type=date]')].some((i) => i.value === '2026-12-27')`))
await me.set('title', 'Beach <b>day</b>')
await me.set('start', '11:00')
await me.set('end', '15:00')
await me.click('Save')
ok('back on that day, with the plan', (await me.sees('11:00 AM to 3:00 PM')) && (await at()).includes('day=2026-12-27') && (await me.sees('Beach <b>day</b>')))
await me.shot('day')
await me.audit('day')
await me.click('Add')
await me.click('Task')
await me.until('What do you need to do?')
await me.set('title', 'Pack a towel')
await me.click('Save')
ok('a task lands there too', (await me.sees('Pack a towel')) && (await me.sees('Any time')))
await me.click('Show all days')
ok('no free day left', (await me.sees('Quiz on probability')) && !(await me.has('Free this week')))

await me.click('Next week')
ok('next week has its classes', (await me.sees('Dec 28 to Jan 3')) && (await me.sees('Databases')) && (await me.sees('Back to this week')))
await me.audit('next week')
await me.click('Previous week')
await me.click('Previous week')
ok('a past week shows what was', await me.sees('Dec 14 to 20'))
await me.click('Back to this week')
ok('back to this week', await me.sees('Dec 21 to 27'))
await me.go('/calendar?day=2026-12-21', 'Monday, December 21')
ok('finished tasks say so', await me.sees('Done'))
await me.audit('past day')

await me.go('/calendar', 'Dec 21 to 27')
await me.click('Month view')
ok('month', (await me.sees('December 2026')) && (await me.sees('Group call')) && (await me.sees('Planned')))
await me.shot('month')
await me.audit('month')
await me.click('Week view')
ok('and back to the week', await me.sees('Dec 21 to 27'))

for (const [name, width, height, mode] of [['dark', 390, 844, 'dark'], ['small', 320, 700, 'light'], ['desk', 1280, 844, 'light']]) {
  await me.size(width, height, mode)
  for (const [view, place] of [['week', '/calendar?later=1'], ['month', '/calendar?view=month']]) {
    await me.go(place, 'Group call')
    await w(400)
    await me.shot(`${name}-${view}`)
    await me.audit(`${view} ${name}`)
  }
}
// Every main screen starts its list at the same place, with the same size of words on top.
await me.size(390, 844)
const AREAS = [['today', '/', 'Good morning'], ['calendar', '/calendar', 'after this week'], ['school', '/school', 'Deadlines'], ['journal', '/journal', 'What you wrote'], ['goals', '/goals', 'Your goals'], ['health', '/health', 'Workouts'], ['people', '/people', 'Replies you owe'], ['home', '/home', 'Chores'], ['money', '/money', "What's left"], ['more', '/more', 'Settings'], ['settings', '/settings', 'Your name']]
for (const [name, place, text] of AREAS) {
  await me.go(place, text)
  const height = await me.js(`Math.round(document.querySelector('main header').getBoundingClientRect().height)`)
  ok(`${name} has the same top`, height === 240)
}

// Words twice as big on the smallest phone.
await me.size(320, 700)
for (const [name, place, text] of [['week', '/calendar?later=1', 'Group call'], ['month', '/calendar?view=month', 'Group call'], ['home', '/home', 'Chores'], ...AREAS.filter(([name]) => ['school', 'journal', 'goals', 'health', 'people', 'money'].includes(name))]) {
  await me.go(place, text)
  await me.js(`document.documentElement.style.fontSize = '200%'`)
  await w(500)
  if (name === 'home') await me.click('Add groceries')
  await me.shot(`big-${name}`)
  // Past the sky, where the floating Add button isn't on top of the calendar's own buttons.
  await me.js('scrollTo(0, 380)')
  await me.audit(`${name}, big words`)
}
await end()
