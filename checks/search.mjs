// Finding things in every area, and coming back to the same results.
import { ok, start, w } from './browser.mjs'
import { addSample } from './sample.mjs'

const { end, person } = await start('search')
const me = await person('alex', { sampleDay: true, studying: true })
await me.go('/home', 'First one here?')
await me.click('Start a family')
await me.until('Groceries')
await addSample(me)

const type = async (x) => {
  await me.set('words', x)
  await w(250)
}
const rows = () => me.js(`[...document.querySelectorAll('main section a')].map(a=>a.innerText.replace(/\\n+/g,' | '))`)
const at = () => me.js('location.pathname+location.search')
const nav = async (x) => {
  await me.js(`document.querySelector('main header a').click()`)
  await w(500)
}
await me.size(390, 844)
await me.go('/', 'Search')
await w(900)
await me.shot('today')
await me.audit('today')
await me.click('Search')
ok('opens and is ready to type', (await at()) === '/search' && (await me.js(`document.activeElement.id==='words'`)))
await me.shot('empty')
await me.audit('empty')
await type('r')
ok('one letter shows nothing', (await rows()).length === 0 && (await me.sees('at least two letters')))
const cases = {
  sinigang: '/journal/',
  bank: '/tasks/',
  dentist: '/plans/',
  probability: '/school/deadlines/',
  'room 204': '/school/subjects/',
  portfolio: '/goals/',
  printing: '/money/',
  'new phone': '/money/savings/',
  electricity: '/home/bills/',
  trash: '/home/chores/',
  eggs: '/home/items/',
  'beach trip': '/home/lists/',
}
for (const [x, path] of Object.entries(cases)) {
  await type(x)
  const to = await me.js(`document.querySelector('main section a')?.getAttribute('href')`)
  await me.js(`document.querySelector('main section a')?.click()`)
  await w(450)
  const there = await at()
  const label = await me.js(`document.querySelector('main header a')?.innerText.trim()`)
  await nav()
  const back = await at(),
    kept = await me.js(`document.getElementById('words')?.value`)
  ok(`${x}: opens ${path}, Back keeps it`, to?.startsWith(path) && there === to && label === 'Search' && back === '/search' && kept === x && (await rows()).length > 0)
}
await type('sinigang')
await me.shot('journal')
ok('journal snippet marked', await me.js(`document.querySelector('mark')?.innerText==='sinigang'`))
ok('word is not in the address', !(await at()).includes('sinigang') && !(await me.js('JSON.stringify(history.state)+JSON.stringify(localStorage)')).includes('sinigang'))
await type('phone')
await me.js(`[...document.querySelectorAll('main section a')].find(a=>a.getAttribute('href').includes('/money/savings/')).click()`)
await w(450)
await me.click('Change or delete')
await nav()
ok('edit then Back still knows Search', await me.js(`document.querySelector('main header a').innerText.trim()==='Search'`))
await nav()
await type('bank')
await me.js(`document.querySelector('main section a').click()`)
await w(400)
await me.js('history.back()')
await w(600)
ok('the phone Back button keeps it too', (await me.js(`document.getElementById('words').value==='bank'`)) && (await rows()).length === 1)
await me.js(`document.querySelector('main section a').click()`)
await w(400)
await me.click('Delete task')
await w(500)
ok('deleting a result goes back and it is gone', (await at()) === '/search' && (await rows()).length === 0 && (await me.sees('Nothing found for')))
await me.shot('nothing')
await me.audit('nothing')
await me.click('Undo')
await w(500)
ok('undo brings it back by itself', (await rows()).length === 1)
await type('december')
ok(
  'long groups start short',
  (await me.js(`[...document.querySelectorAll('main section')].map(s=>s.querySelectorAll('a').length)`)).every((n) => n <= 5),
)
await me.click('Show all')
const many = (await rows()).length
ok('show all: ' + many, many > 15)
await me.js(`[...document.querySelectorAll('main section a')].at(-2).scrollIntoView({block:'center'})`)
await w(200)
const y = await me.js('scrollY')
await me.js(`[...document.querySelectorAll('main section a')].at(-2).click()`)
await w(500)
ok('a result opens at the top', await me.js('scrollY===0'))
await nav()
await w(300)
ok('Back returns to the same place: ' + y, y > 200 && Math.abs((await me.js('scrollY')) - y) < 3 && (await rows()).length === many)
await type('an')
await me.shot('many')
await me.audit('many')
await me.click('Today')
await w(500)
ok('Back from Search goes to Today', (await at()) === '/')
await me.click('Search')
ok('opening it again starts empty', await me.js(`document.getElementById('words').value===''`))
await me.go('/more', 'Find anything')
await me.shot('more')
await me.click('Search')
await nav()
ok('from More, Back goes to More', (await at()) === '/more')
await me.go(
  '/school/subjects/' +
    (await me.js(
      `new Promise(r=>{const q=indexedDB.open(localStorage.getItem('life-companion:database')||'life-companion');q.onsuccess=()=>{const g=q.result.transaction('subjects').objectStore('subjects').getAll();g.onsuccess=()=>r(g.result.find(x=>x.title==='Statistics').id)}})`,
    )),
  'Write a note',
)
await me.click('Write a note')
await me.set('title', 'Bayes')
await me.click('Save note')
await w(500)
ok('a note from its subject still goes back there', (await at()).startsWith('/school/subjects/'))
await me.go('/search', 'Find a word')
await type('bayes statistics')
await me.js(`document.querySelector('main section a').click()`)
await w(400)
await me.click('Save changes')
await w(500)
ok('saving a note returns to the results', (await at()) === '/search' && (await rows()).length === 1)
await me.size(390, 844, 'dark')
await me.go('/search', 'Find a word')
await type('an')
await w(300)
await me.shot('dark')
await me.audit('dark')
await me.size(1280, 844)
await me.go('/', 'Search')
await w(600)
await me.shot('desktop-today')
await me.js(`[...document.querySelectorAll('nav a')].find(a=>a.innerText.trim()==='Search').click()`)
await w(400)
await type('an')
await me.shot('desktop')
await me.audit('desktop')
ok('sidebar shows Search as current', await me.js(`document.querySelector('nav a[aria-current=page]')?.innerText.trim()==='Search'`))
await me.size(320, 700)
await me.s('Page.addScriptToEvaluateOnNewDocument', { source: "addEventListener('DOMContentLoaded',()=>document.documentElement.style.fontSize='32px')" })
await me.go('/', 'Search')
await w(900)
await me.shot('big-today')
await me.audit('200% today')
await me.go('/search', 'Find a word')
await type('an')
await w(300)
await me.shot('big')
await me.audit('200% search')
await end()
