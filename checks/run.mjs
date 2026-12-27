// Builds the app and walks through it in a hidden Chrome, the way a family would use it.
// npm run check            everything
// npm run check -- money   only some, by name
// CHECKS_AT_ONCE=1         for a busy computer
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { BUILDS, BUILT_FOR, PROJECT } from './places.mjs'

const ALL = ['today', 'calendar', 'family', 'chores', 'lists', 'money', 'bills', 'reminders', 'backup', 'search', 'people', 'health', 'update']
const asked = process.argv.slice(2)
const unknown = asked.filter((name) => !ALL.includes(name))
if (unknown.length) {
  console.error(`No check called ${unknown.join(', ')}. There is: ${ALL.join(', ')}.`)
  process.exit(1)
}
const names = asked.length ? asked : ALL

const run = (file, folder, more = []) => execFileSync(process.execPath, [path.join(PROJECT, 'node_modules/vite/bin/vite.js'), 'build', ...more, '--outDir', path.join(BUILDS, file), '--emptyOutDir'], {
  cwd: folder, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, VITE_SUPABASE_URL: BUILT_FOR, VITE_SUPABASE_PUBLISHABLE_KEY: 'test' },
})
const git = (...words) => execFileSync('git', words, { cwd: PROJECT, encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'inherit'] })

console.log('Building the app and the reminder function')
run('app', PROJECT)
run('remind', PROJECT, ['--config', 'vite.remind.config.ts', '--logLevel', 'error'])
if (names.includes('update')) buildBefore()

/** The version before this one, from Git, to check that updating keeps what people wrote. */
function buildBefore() {
  const versionIn = (text) => JSON.parse(text).version
  const now = versionIn(fs.readFileSync(path.join(PROJECT, 'package.json'), 'utf8'))
  const commit = git('log', '--format=%H', '--', 'package.json').trim().split('\n').find((hash) => versionIn(git('show', `${hash}:package.json`)) !== now)
  if (!commit) throw Error('No earlier version in Git. Get the whole history first.')
  console.log(`Building version ${versionIn(git('show', `${commit}:package.json`))} to update from`)
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'life-companion-before-'))
  const packages = path.join(folder, 'node_modules')
  try {
    git('archive', '--format=tar', '-o', path.join(folder, 'before.tar'), commit)
    execFileSync('tar', ['-xf', 'before.tar'], { cwd: folder })
    fs.symlinkSync(path.join(PROJECT, 'node_modules'), packages, 'junction')
    run('before', folder)
  } finally {
    // The link goes first and by itself, so the project's own packages are never touched.
    if (fs.lstatSync(packages, { throwIfNoEntry: false })?.isSymbolicLink()) fs.unlinkSync(packages)
    if (!fs.existsSync(packages)) fs.rmSync(folder, { recursive: true, maxRetries: 10, retryDelay: 200 })
  }
}

const started = Date.now()
const results = []
const waiting = [...names], again = []

/** Runs one check. When it fails it says why, so a problem that only shows sometimes isn't hidden by a second try. */
async function walk(name, second = false) {
  const child = spawn(process.execPath, [path.join(PROJECT, 'checks', `${name}.mjs`)], { stdio: ['ignore', 'pipe', 'pipe'] })
  let text = ''
  for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', (part) => { text += part })
  const code = await new Promise((resolve) => { child.once('close', resolve) })
  const passed = text.match(/^ok /gm)?.length ?? 0
  const good = code === 0 && passed > 0
  console.log(`${good ? 'PASS' : 'FAIL'} ${name}: ${passed} ok${second ? ', on the second try' : ''}`)
  if (!good) console.log(text.split('\n').filter((line) => !line.startsWith('ok ')).join('\n').slice(0, 4000))
  if (good || second) results.push(good)
  else again.push(name)
}
async function next() {
  for (let name = waiting.shift(); name; name = waiting.shift()) await walk(name)
}
await Promise.all(Array.from({ length: Number(process.env.CHECKS_AT_ONCE) || 2 }, next))
// A busy computer can be too slow for a check. Each one that failed gets one more try, by itself.
for (const name of again) await walk(name, true)
console.log(`${results.filter(Boolean).length} of ${names.length} checks passed in ${Math.round((Date.now() - started) / 1000)} seconds`)
process.exit(results.every(Boolean) ? 0 : 1)
