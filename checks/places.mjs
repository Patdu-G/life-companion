import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

export const PROJECT = fileURLToPath(new URL('..', import.meta.url))
/** Test builds. Git ignores this folder and the pictures. */
export const BUILDS = fileURLToPath(new URL('.builds', import.meta.url))
export const PICTURES = fileURLToPath(new URL('.pictures', import.meta.url))
/** The address the test build is made with. The pretend server swaps in its own. */
export const BUILT_FOR = 'http://localhost:5190'

const FOUND_AT = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
]
export const CHROME = FOUND_AT.find((place) => place && fs.existsSync(place))
if (!CHROME) throw Error('Chrome was not found. Set CHROME_PATH to where it is.')
