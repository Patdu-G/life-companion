// Turning reminders on, choosing times, and what the real reminder function sends.
import { ok, start, w } from './browser.mjs'

const { B, end, person } = await start('reminders')
// A pretend browser push address, so the screens can be tried without a notification service.
const stub = `(()=>{let sub=null;const make=()=>({endpoint:'https://fcm.googleapis.com/fcm/send/'+(localStorage.fake),toJSON(){return{endpoint:this.endpoint,keys:{p256dh:'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',auth:'BTBZMqHH6r4Tts7J_aSIgg'}}},async unsubscribe(){delete localStorage.fake;return true}});
PushManager.prototype.getSubscription=async()=>localStorage.fake?make():null;PushManager.prototype.subscribe=async(o)=>{if(!o.applicationServerKey)throw Error('no key');localStorage.fake='D'+Math.random().toString(36).slice(2);return make()};
let p=localStorage.perm||'default';Object.defineProperty(Notification,'permission',{get:()=>localStorage.perm||'default'});Notification.requestPermission=async()=>{localStorage.perm=localStorage.answer||'granted';return localStorage.perm}})()`
const alex = await person('alex'),
  mom = await person('mom')
for (const p of [alex, mom]) await p.s('Page.addScriptToEvaluateOnNewDocument', { source: stub })
const sentTo = async () => (await (await fetch(B + '/check')).json()).sent
const call = () => fetch(B + '/functions/v1/remind', { method: 'POST' })
const tick = (p, id) => p.js(`(()=>{const l=[...document.querySelectorAll('main label')].find(l=>l.innerText.startsWith('${id}'));l.click();return !!l})()`).then(() => w(700))
await alex.go('/settings', 'Reminders')
await alex.shot('settings')
await alex.audit('settings')
await alex.click('Reminders')
await alex.until('Get reminders on this device')
await alex.shot('off')
await alex.audit('off')
await w(1500)
await alex.click('Turn on reminders')
await alex.until("aren't ready yet")
ok('says when the server part is not there yet', true)
await alex.shot('notready')
await call()
await alex.click('Turn on reminders')
await alex.until('Morning summary')
await alex.shot('on')
await alex.audit('on')
ok(
  'starts at 7 AM, 8 PM and 30 minutes, journal off',
  await alex.js(
    `document.getElementById('morning').value==='07:00'&&document.getElementById('evening').value==='20:00'&&document.getElementById('before').value==='30'&&!document.getElementById('journal')`,
  ),
)
await alex.click('Send me a test')
await alex.until('Sent. It should arrive')
ok('test reaches the notification service', (await sentTo()).length === 1)
await tick(alex, 'Journal')
ok('journal time appears', await alex.js(`document.getElementById('journal')?.value==='21:00'`))
await tick(alex, 'Evening')
await alex.set('morning', '06:30')
await w(700)
await alex.go('/settings/reminders', 'Morning summary')
ok(
  'choices are remembered',
  await alex.js(`document.getElementById('morning').value==='06:30'&&!document.getElementById('evening')&&document.getElementById('journal').value==='21:00'`),
)
await fetch(B + '/check?down=1')
await alex.set('morning', '05:00')
await alex.until("That didn't save")
ok('goes back when it could not save', await alex.js(`document.getElementById('morning').value==='06:30'`))
await alex.shot('nosave')
await fetch(B + '/check?down=0')
// A real reminder, made in the app and sent by the real function.
const soon = new Date(Date.now() + 25 * 60000),
  hm = (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
if (soon.getDate() === new Date().getDate() && hm(soon) < '23:50') {
  await call() // Anything else due right now, such as the journal at 9 PM, goes out first.
  const before = (await sentTo()).length
  await alex.go('/plans/new', 'Add')
  await alex.set('title', 'Gym')
  await alex.js(`document.getElementById('start')&&0`)
  await alex.set('start', hm(soon))
  await alex.set('end', '23:59')
  await alex.js(`document.querySelector('main form').requestSubmit()`)
  await w(2500)
  await call()
  await call()
  ok('a plan starting soon sends one reminder', (await sentTo()).length === before + 1)
} else console.log('ok   (plan step not run: too close to midnight, covered by tests)')
await alex.js(`navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:{open:'/money'}}))`)
await alex.until('How much do you have now?')
ok('tapping a reminder opens its place', true)
await alex.go('/tasks/new', 'Add')
await alex.js(`navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:{open:'/money'}}))`)
await w(400)
ok('but never closes a form', await alex.js(`location.pathname==='/tasks/new'`))
await alex.go('/settings/reminders', 'Morning summary')
await alex.size(390, 844, 'dark')
await w(200)
await alex.shot('dark')
await alex.audit('dark')
await alex.size(320, 700)
await alex.audit('320')
await alex.shot('small')
await alex.size(1280, 844)
await w(200)
await alex.shot('desk')
await alex.size(390, 844)
await alex.click('Turn off on this device')
await alex.until('Get reminders on this device')
const n = (await sentTo()).length
await alex.click('Turn on reminders')
await alex.until('Morning summary')
ok('choices come back when turned on again', await alex.js(`document.getElementById('morning').value==='06:30'`))
await alex.go('/settings', 'Sign out')
await w(2500) // Opening a page syncs. Signing out in the middle would make the server refuse the rest.
await alex.click('Sign out')
await alex.until('Continue with Google')
ok('signing out stops reminders here', await alex.js(`!localStorage.fake&&!localStorage['life-companion:reminders']`))
ok('and removes the device', (await (await fetch(B + '/check')).json()).devices === 0)
await mom.go('/settings/reminders', 'Get reminders')
await mom.js(`localStorage.answer='denied'`)
await mom.click('Turn on reminders')
await mom.until('Notifications are blocked')
await mom.go('/settings/reminders', 'Notifications are blocked')
ok('explains when blocked', true)
await mom.shot('blocked')
await mom.audit('blocked')
await mom.s('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' })
await mom.go('/settings/reminders', 'home screen first')
ok('iPhone is told to install first', true)
await mom.shot('iphone')
await mom.audit('iphone')
await end()
