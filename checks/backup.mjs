// Saving a backup, on an iPhone too, and what a refused account sees.
import fs from 'node:fs'
import { ok, start, w } from './browser.mjs'
import { addSample } from './sample.mjs'

const { B, end, person } = await start('backup')
const version = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version.replace(/\.0$/, '')
const me = await person('alex', { sampleDay: true })
await me.go('/home', 'First one here?')
await me.click('Start a family')
await me.until('Groceries')
await addSample(me)

await me.size(390, 844)
await me.go('/settings', `Version ${version}`)
ok('version is only the number', await me.js(`[...document.querySelectorAll('main p')].at(-1).innerText.trim()===${JSON.stringify(`Version ${version}`)}`))
await w(500)
await me.shot('settings')
await me.audit('settings')
await me.s('Page.addScriptToEvaluateOnNewDocument', {
  source: `
window.__calls=[];window.__mode=[];window.__down=0;
Object.defineProperty(navigator,'canShare',{value:()=>window.__can!==false,configurable:true});
Object.defineProperty(navigator,'share',{configurable:true,value:async({files})=>{const m=__mode.shift()||'ok';__calls.push([m,files[0].name,await files[0].text()]);if(m==='refuse')throw new DOMException('no','NotAllowedError');if(m==='abort')throw new DOMException('no','AbortError')}});
HTMLAnchorElement.prototype.click=function(){if(this.download)__down++};`,
})
const ua = await me.js('navigator.userAgent')
await me.s('Network.setUserAgentOverride', {
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
})
const last = () => me.has('Not saved on this device yet')
await me.go('/settings/backup', 'Save a copy')
ok('starts as not saved', await last())
await me.js(`__mode=['abort']`)
await me.click('Save a backup')
await w(700)
ok('closing the share screen is not a save', (await last()) && !(await me.has('Backup saved')))
await me.js(`__mode=['refuse']`)
await me.click('Save a backup')
await w(700)
ok('refused share is not a save', (await last()) && (await me.sees('nothing is saved yet')) && !(await me.has('Backup saved')) && (await me.js('__down===0')))
await me.shot('refused')
await me.audit('refused')
await me.js(`__mode=['refuse']`)
await me.click('Save a backup')
await w(700)
ok('second refusal downloads but does not claim a save', (await last()) && (await me.sees("can't tell if the backup was saved")) && (await me.js('__down===1')))
await me.js(`__mode=['refuse','ok']`)
await me.click('Save a backup')
await w(700)
await me.click('Save a backup')
await w(700)
ok(
  'second tap shares the same file and counts',
  !(await last()) && (await me.sees('Backup saved')) && !(await me.has('nothing is saved yet')) && (await me.js('__calls.at(-1)[2]===__calls.at(-2)[2]&&__down===1')),
)
const page = await me.js('__calls.at(-1)[2]')
for (const x of ['<h2>Home</h2>', 'Rice, 5 kg', 'Beach trip', 'Clean the fridge', 'Electricity, ']) ok('file has ' + x, page.includes(x))
await me.s('Network.setUserAgentOverride', { userAgent: ua })
await me.go('/settings/backup', 'Save a copy')
await me.click('Save a backup')
await w(700)
ok('other devices still download', (await me.sees('Look in your downloads')) && (await me.js('__down===1&&__calls.length===0')))
await me.go('/settings', 'Sign out')
await w(2500) // Opening a page syncs. Signing out in the middle would make the server refuse the rest.
await me.click('Sign out')
await me.until('Continue with Google')
const Q = 'error=access_denied&error_code=signup_disabled&error_description=Signups+not+allowed+for+this+instance'
for (const u of ['/?' + Q, '/#' + Q, '/?' + Q + '#' + Q]) {
  await me.s('Page.navigate', { url: 'about:blank' })
  await w(200)
  await me.go(u, 'Continue with Google')
  await w(700)
  ok(
    'refused account message ' + u.slice(0, 8),
    (await me.sees('New accounts are closed right now')) && !(await me.has("didn't finish")) && (await me.js(`location.href==='${B}/'`)),
  )
}
await me.shot('welcome')
await me.audit('welcome refused')
await me.go('/?error=access_denied&error_code=other', 'Continue with Google')
await w(700)
ok('other errors keep the old message', (await me.sees("Sign-in didn't finish")) && !(await me.has('New accounts')))
await me.size(320, 700)
await me.s('Page.addScriptToEvaluateOnNewDocument', { source: "addEventListener('DOMContentLoaded',()=>document.documentElement.style.fontSize='32px')" })
await me.go('/?' + Q, 'Continue with Google')
await w(900)
await me.audit('200% welcome')
await me.shot('welcome-big')
await end()
