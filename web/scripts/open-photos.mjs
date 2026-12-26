// Offline only. Import explicitly reviewed, hash-pinned OFF thumbnails or check the existing set.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const root = fileURLToPath(new URL('../', import.meta.url))
const json = file => JSON.parse(readFileSync(resolve(root, 'src/features/barcode', file), 'utf8'))
const photos = json('openPhotos.json')
const { records } = json('iowa-whiskey-2026-12.json')
const dir = resolve(root, 'public/bottle-photos')
const input = process.argv[2]
const seen = new Set()
const assets = []
const license = 'https://creativecommons.org/licenses/by-sa/3.0/'
const entries = photos.map(({ code, name, size, proof, url, author, sha256 }) => {
  assert.match(code, /^\d{13}$/)
  assert.match(sha256, /^[a-f0-9]{64}$/)
  assert.match(author, /^[\w.-]+$/)
  assert.ok(!seen.has(code) && !seen.has(sha256), 'Duplicate photo or product')
  seen.add(code)
  seen.add(sha256)
  const rows = records['0' + code]
  assert.equal(rows?.length, 1, 'Require one catalog listing for ' + code)
  const [label, , ml, , proofs] = rows[0]
  assert.deepEqual([name, size, [proof]], [label, ml, proofs])
  const path = code.replace(/^(...)(...)(...)(....)$/, '$1/$2/$3/$4')
  assert.match(url, /^https:\/\/images\.openfoodfacts\.org\/images\/products\/[0-9/]+\/front_[a-z]{2}\.\d+\.400\.jpg$/)
  assert.ok(url.includes('/products/' + path + '/'))
  const out = resolve(dir, sha256 + '.jpg')
  const src = input && !existsSync(out) ? resolve(input, code + '.jpg') : out
  const bytes = readFileSync(src)
  assert.equal(bytes.readUInt16BE(0), 0xffd8)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256, 'Review changed bytes for ' + code)
  if (src !== out) assets.push([out, bytes])
  const title = name.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  return `<section id="p${code}"><h2>${title} · ${size} mL · ${proof} proof</h2>
<p>Photo by ${author} via <a href="https://world.openfoodfacts.org/product/${code}" rel="noreferrer">Open Food Facts (${code})</a>.
<a href="${url}" rel="noreferrer">Source image</a> reproduced unchanged under
<a href="${license}" rel="noreferrer">CC BY-SA 3.0</a>.</p></section>`
})
const page = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Bottle photo credits · Fully Involved Pour</title>
<style>body{background:#11161c;color:#f3e7d4;font:1rem/1.6 system-ui;max-width:42rem;margin:auto;padding:1rem}a{color:#edb263}section{padding:1rem}section:target{background:#25303b}h2{font-size:1.1rem}</style>
<h1>Bottle photo credits</h1>
${entries.join('\n')}
<p>The license applies to each photograph. Brand names and label artwork belong to their respective owners. No endorsement is implied.</p>
</html>
`
const credits = resolve(dir, 'credits.html')
if (input) {
  mkdirSync(dir, { recursive: true })
  for (const [file, bytes] of assets) writeFileSync(file, bytes, { flag: 'wx' })
  writeFileSync(credits, page)
} else {
  assert.equal(readFileSync(credits, 'utf8'), page, 'Regenerate credits after reviewing the manifest')
}
console.log(photos.length, 'distinct verified photo files and catalog bindings')
