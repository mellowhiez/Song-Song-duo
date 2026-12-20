import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('Home Screen launches the app at its Pages subpath, with the same name and usable icons', () => {
  const app = new URL('https://example.org/Song-Song-duo/')
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'))
  const html = readFileSync('index.html', 'utf8')
  assert.equal(manifest.name, 'Song song')
  assert.equal(manifest.short_name, manifest.name)
  assert.equal(manifest.display, 'standalone')
  for (const key of ['scope', 'start_url', 'id']) assert.equal(new URL(manifest[key], app).href, app.href)
  assert.match(html, /name="apple-mobile-web-app-title" content="Song song"/)
  assert.match(html, /rel="apple-touch-icon" sizes="180x180" href="\.\/touch.png"/)
  assert.match(html, /rel="manifest" href="\.\/manifest.webmanifest"/)
  for (const size of [180, 192, 512]) {
    const path =
      size === 180
        ? 'touch.png'
        : manifest.icons.find((icon) => icon.sizes === size + 'x' + size && icon.type === 'image/png')?.src
    assert.ok(path)
    const image = readFileSync('public/' + path)
    assert.equal(image.readUInt32BE(16), size)
    assert.equal(image.readUInt32BE(20), size)
  }
})
