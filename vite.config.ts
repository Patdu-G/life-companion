import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

let folder = 'dist'
// Shown in Settings, to tell which version a device is running. Raise the number in package.json with every upload: 1.6.0 shows as 1.6.
const version = JSON.parse(readFileSync('package.json', 'utf8')).version.replace(/\.0$/, '')

export default defineConfig({
  define: { __VERSION__: JSON.stringify(version) },
  plugins: [
    { name: 'build-folder', configResolved: (config) => { folder = config.build.outDir } },
    react(),
    tailwindcss(),
    // Makes the app installable and keeps a copy of it on the device, so it opens without internet.
    // Only built versions have this. src/lib/install.ts decides when a new version takes over.
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,woff2}'], importScripts: ['/notifications.js'],
        // While an upload is still spreading, Cloudflare answers a missing file with the front page. Saved as the
        // app's code, that left a blank screen. Now a device checks each file, and keeps the old version until all are right.
        manifestTransforms: [(entries) => ({
          manifest: entries.map((entry) => {
            const hash = createHash('sha256').update(readFileSync(`${folder}/${entry.url}`)).digest('base64')
            // The revision also stops a wrong copy saved earlier from being used again.
            return { ...entry, revision: hash.slice(0, 16), integrity: `sha256-${hash}` }
          }),
        })],
      },
      manifest: {
        id: '/',
        name: 'Life companion',
        short_name: 'Companion',
        description: 'Tasks, journal, goals and school in one calm app.',
        lang: 'en',
        theme_color: '#F7B45B',
        background_color: '#FBF1DF',
        display: 'standalone',
        // Chrome on Android only fetches a changed icon when its address changes, so rename these files with every new logo.
        icons: [
          { src: '/road-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/road-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/road-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  server: { port: 5180, strictPort: true, host: '127.0.0.1' },
})
