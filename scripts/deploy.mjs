// Tests, builds and puts a new version online, then checks that the live files are the ones just built.
// npm run deploy             everything
// npm run deploy -- --try    everything except the upload itself
// The key is in .env.cloudflare, which Git ignores (see docs/going-online.md).
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'

const PROJECT = fileURLToPath(new URL('..', import.meta.url))
const DIST = path.join(PROJECT, 'dist')
const WRANGLER = 'wrangler@4.177.0'
const onlyTry = process.argv.includes('--try')
const databaseDone = process.argv.includes('--database-done')

const stop = (why) => {
  console.error(`\nStopped, and nothing was uploaded. ${why}`)
  process.exit(1)
}
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const file = (name) => path.join(PROJECT, name)
const git = (...words) => execFileSync('git', words, { cwd: PROJECT, encoding: 'utf8', maxBuffer: 1e8 })
/** Runs npm the way this script was started, which works the same on every system. */
function npm(words, env = process.env) {
  if (!process.env.npm_execpath) stop('Start it with: npm run deploy')
  execFileSync(process.execPath, [process.env.npm_execpath, ...words], { cwd: PROJECT, stdio: 'inherit', env })
}
const step = (words, what) => {
  console.log(`\n${what}`)
  try { npm(words) } catch { stop('Fix what is shown above first.') }
}

// The key and which project it's for.
if (!fs.existsSync(file('.env.cloudflare'))) stop('There is no .env.cloudflare yet. See docs/going-online.md.')
const { CLOUDFLARE_API_TOKEN: token = '', CLOUDFLARE_ACCOUNT_ID: account = '', CLOUDFLARE_PROJECT: name = '' } = parseEnv(fs.readFileSync(file('.env.cloudflare'), 'utf8'))
const empty = Object.entries({ CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_PROJECT: name }).filter(([, value]) => !value.trim()).map(([key]) => key)
if (empty.length) stop(`Fill in ${empty.join(' and ')} in .env.cloudflare.`)

const answer = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/pages/projects/${encodeURIComponent(name)}`, { headers: { Authorization: `Bearer ${token}` } })
  .catch(() => stop("Cloudflare can't be reached. Check the internet connection."))
if (!answer.ok) stop(`Cloudflare didn't accept the key, the account ID or the project name (${answer.status}).`)
const { result: project } = await answer.json()
const live = `https://${project.subdomain}`
console.log(`Cloudflare accepts the key for the project ${project.name}.`)

// Which version is live, so the same number isn't used twice.
const { version } = JSON.parse(fs.readFileSync(file('package.json'), 'utf8'))
const shown = version.replace(/\.0$/, '')
/** Tries a few times, because one lost connection shouldn't stop an upload. */
async function read(place, tries = 4) {
  try {
    const response = await fetch(`${live}/${place}`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) })
    if (!response.ok) throw Error(`${place}: ${response.status}`)
    return Buffer.from(await response.arrayBuffer())
  } catch (error) {
    if (tries <= 1) throw error
    await wait(2000)
    return read(place, tries - 1)
  }
}
// The app's code is in a few files, and sw.js lists them all.
const list = String(await read('sw.js').catch(() => stop("The live app can't be reached.")))
const parts = [...new Set(list.match(/assets\/[\w.-]+\.js/g) ?? stop("The live app's code wasn't found."))]
const code = (await Promise.all(parts.map((part) => read(part))).catch(() => stop("The live app can't be reached."))).join('\n')
const tags = git('log', '--format=%H', '--', 'package.json').trim().split('\n')
const versionAt = (commit) => JSON.parse(git('show', `${commit}:package.json`)).version
const isLive = (number) => new RegExp(`[\`"']${number.replace(/\.0$/, '').replaceAll('.', '\\.')}[\`"']`).test(code)
if (isLive(version)) {
  const why = `Version ${shown} is already live. Raise the number first, for example: npm version minor --no-git-tag-version`
  if (onlyTry) console.log(`Note: ${why}`)
  else stop(why)
} else console.log(`This will be version ${shown}.`)

// New tables have to be there before an app that uses them.
const before = tags.find((commit) => isLive(versionAt(commit)))
const changed = before && git('diff', '--name-only', before, '--', 'supabase/setup.sql', 'supabase/reminders.sql', 'supabase/functions', 'src/lib/reminders.ts', 'src/lib/repeats.ts').trim()
if (changed && !databaseDone) {
  const why = `These changed since the live version:\n${changed}\nPut them in Supabase first, then run: npm run deploy -- --database-done`
  if (onlyTry) console.log(`Note: ${why}`)
  else stop(why)
}

step(['test'], 'Testing')
step(['run', 'check'], 'Walking through the app in a browser')
step(['run', 'build'], 'Building')

const files = fs.readdirSync(DIST, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
  .map((entry) => path.relative(DIST, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
const built = files.filter((name) => name.endsWith('.js')).map((name) => fs.readFileSync(path.join(DIST, name), 'utf8')).join('\n')
if (built.includes('http://localhost:5190')) stop('The build has the test address in it.')
if (!/https:\/\/[a-z0-9]+\.supabase\.co/.test(built)) stop('The build has no Supabase address, so nobody could sign in. Check .env.local.')
if (/sb_secret_[A-Za-z0-9]{8}/.test(built) || built.includes(token)) stop('The build has a secret key in it.')

if (onlyTry) {
  console.log(`\nEverything is ready: ${files.length} files. Nothing was uploaded, because this was only a try.`)
  process.exit(0)
}

console.log('\nUploading')
try {
  // Cloudflare's own tool. The branch makes it the live version instead of a preview.
  npm(['exec', '--yes', `--package=${WRANGLER}`, '--', 'wrangler', 'pages', 'deploy', 'dist', `--project-name=${name}`, `--branch=${project.production_branch}`, `--commit-message=Version ${shown}`, '--commit-dirty=true'],
    { ...process.env, CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account, WRANGLER_SEND_METRICS: 'false' })
} catch {
  console.error('\nThe upload failed. The live app is still the version before.')
  process.exit(1)
}

console.log('\nComparing the live files with the ones just built')
const print = (content) => createHash('sha256').update(content).digest('hex')
let different = files
for (let i = 0; i < 24 && different.length; i++) {
  if (i) await wait(5000)
  const same = await Promise.all(different.map(async (name) => {
    try { return print(await read(name === 'index.html' ? '' : name)) === print(fs.readFileSync(path.join(DIST, name))) } catch { return false }
  }))
  different = different.filter((_, i) => !same[i])
}
if (different.length) {
  console.error(`\nUploaded, but these live files are still different after two minutes: ${different.join(', ')}`)
  process.exit(1)
}
console.log(`\nVersion ${shown} is live. All ${files.length} files match.`)
