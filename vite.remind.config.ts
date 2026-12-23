import { readFileSync } from 'node:fs'
import { defineConfig, loadEnv } from 'vite'

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = loadEnv('production', '.')
const read = (name: string) => readFileSync(`supabase/${name}.sql`, 'utf8')

// Makes the two things to paste into Supabase: index.ts (the function) and database.sql (all tables and the timer).
export default defineConfig({
  plugins: [{
    name: 'database',
    generateBundle() {
      if (!url || !key?.startsWith('sb_publishable_')) return this.warn('No project in .env.local, so database.sql was not made.')
      const timer = read('reminders').replace('PROJECT_URL/', `${url.replace(/\/$/, '')}/`).replace('"PUBLIC_KEY"', `"${key}"`)
      this.emitFile({ type: 'asset', fileName: 'database.sql', source: `${read('setup')}\n${timer}` })
    },
  }],
  publicDir: false,
  build: {
    ssr: 'supabase/functions/remind/index.ts',
    outDir: 'dist-remind',
    minify: false,
    // dates.ts also has a React hook, which the function doesn't use.
    rollupOptions: { external: ['react'], treeshake: { moduleSideEffects: (id) => id !== 'react' }, output: { entryFileNames: 'index.ts' } },
  },
})
