import { build } from 'vite'
import { existsSync, readFileSync, writeFileSync, cpSync, rmSync, readdirSync } from 'node:fs'
import { publicConfig } from '../src/connection.ts'

// Only the two public fields are allowed in the file served by GitHub Pages.
const configPath = 'docs/supabase.json'
const config = existsSync(configPath)
  ? JSON.parse(readFileSync(configPath, 'utf8'))
  : { url: '', publishableKey: '' }
if (Object.keys(config).sort().join(',') !== 'publishableKey,url')
  throw Error('Unexpected public config fields')
if (config.url !== '' || config.publishableKey !== '') publicConfig(config)

const { output } = await build({
  mode: 'pages',
  define: { 'import.meta.env.VITE_PROVIDER': JSON.stringify('supabase') },
  build: { outDir: 'dist-pages', emptyOutDir: true },
})
const js = output
  .filter((x) => x.type === 'chunk')
  .map((x) => x.code)
  .join('\n')
if (
  !js.includes('supabase.json') ||
  !js.includes('my_calendar_slot') ||
  !js.includes('duo_books') ||
  /sb_secret_[a-zA-Z0-9_-]+/.test(js)
) {
  throw Error('Unexpected production backend')
}
const packages = new Set(['@fontsource-variable/inter', 'tailwindcss'])
for (const part of output)
  for (const file of Object.keys(part.modules || {})) {
    const name = file.split('/node_modules/').at(-1)
    if (name === file) continue
    const pkg = name
      .split('/')
      .slice(0, name.startsWith('@') ? 2 : 1)
      .join('/')
    if (pkg && !pkg.startsWith('.')) packages.add(pkg)
  }
let licenses = ''
for (const pkg of [...packages].sort()) {
  const base = 'node_modules/' + pkg + '/'
  const filename = readdirSync(base).find((n) => /^licen[cs]e(\.[a-z]+)?$/i.test(n))
  if (!filename) throw Error('License unavailable for ' + pkg)
  const { version } = JSON.parse(readFileSync(base + 'package.json', 'utf8'))
  licenses += pkg + ' ' + version + '\n\n' + readFileSync(base + filename, 'utf8').trim() + '\n\n'
}
writeFileSync('dist-pages/third-party.txt', licenses)
writeFileSync('dist-pages/.nojekyll', '\n')
writeFileSync('dist-pages/supabase.json', JSON.stringify(config) + '\n')
rmSync('docs/assets', { force: true, recursive: true })
cpSync('dist-pages', 'docs', { recursive: true })
