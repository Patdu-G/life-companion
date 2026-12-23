import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Makes the app installable and keeps a copy of it on the device, so it opens without internet.
    // Only built versions have this. src/lib/install.ts decides when a new version takes over.
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,woff2}'] },
      manifest: {
        id: '/',
        name: 'Life companion',
        short_name: 'Companion',
        description: 'Tasks, journal, goals and school in one calm app.',
        lang: 'en',
        theme_color: '#F3EBDD',
        background_color: '#F3EBDD',
        display: 'standalone',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  server: { port: 5180, strictPort: true, host: '127.0.0.1' },
})
