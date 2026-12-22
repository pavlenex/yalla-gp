import fs from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { teams } from '../src/companies.js'
const dir = 'dist/'
const files = fs.readdirSync(dir)
const expected = new Set([
  '.nojekyll',
  'index.html',
  'licenses.txt',
  ...teams.map(({ slug }) => slug + '.webp'),
  'dubai.webp',
  'race.css',
  'race.js',
  'Body.woff2',
  'Brand.woff2',
  'Wide.woff2',
  'Race.woff2',
  'Display.woff2',
])
let total = 0
for (const file of files) {
  const stat = fs.lstatSync(dir + file)
  assert(stat.isFile() && stat.nlink === 1, 'Only regular standalone files may be uploaded')
  const name = file.replace(/^[a-f0-9]{12}-/, '')
  assert(expected.delete(name), 'Unexpected or duplicate Pages asset')
  if (!['.nojekyll', 'index.html', 'licenses.txt'].includes(name)) {
    const digest = createHash('sha256')
      .update(fs.readFileSync(dir + file))
      .digest('hex')
    assert.equal(file, digest.slice(0, 12) + '-' + name)
  } else assert.equal(file, name)
  total += stat.size
}
assert.equal(expected.size, 0, 'Missing required Pages asset')
const get = (name) => fs.readFileSync(dir + name, 'utf8')
const html = get('index.html')
assert(get('licenses.txt').startsWith('Yalla GP\nMIT License'))
assert(get('licenses.txt').includes('Pavlenex'))
assert(get('licenses.txt').includes('three\n'))

const css = get(files.find((f) => f.endsWith('.css')))
const js = get(files.find((f) => f.endsWith('.js')))
assert.equal((html.match(/data-team=/g) || []).length, teams.length)
const covers = teams.map(({ slug, name }, index) => {
  const file = files.find((f) => f.endsWith('-' + slug + '.webp'))
  assert(html.includes('data-team="' + index + '" data-cover="./' + file + '" aria-label="' + name + '"'))
  return fs.statSync(dir + file).size
})
assert.doesNotMatch(html + css + js, /voteHint|Start to vote|One favorite per browser/)
assert.doesNotMatch(html, /id="sharePick"|Share your pick/)
assert(js.includes('https://x.com/intent/tweet'))
assert.match(html, /Choose your favorite delivery service/)
assert.match(html, /<title>Yalla GP · Race your favorite delivery<\/title>/)
assert.doesNotMatch(html + js, /Dubai Rush|Delivery GP/i)
assert.match(
  html,
  /<footer id="credit">Made by <a href="https:\/\/x.com\/pavlenex" target="_blank" rel="noopener noreferrer"/,
)
const site = 'https://yallagp.com/'
assert(html.includes('<link rel="canonical" href="' + site + '">'))
assert(js.includes(site))
const image = new URL(html.match(/property="og:image" content="([^"]+)"/)[1])
assert.equal(image.origin + '/', site)
assert(files.includes(image.pathname.slice(1)))
assert(fs.readFileSync('wrangler.jsonc', 'utf8').includes(image.origin))
const sri = (text) => 'sha256-' + createHash('sha256').update(text).digest('base64')
assert(html.includes(`script-src '${sri(js)}';`))
assert(html.includes('<script integrity="' + sri(js) + '"'))
assert(html.includes('<link rel="stylesheet" integrity="' + sri(css) + '"'))
assert(html.includes('connect-src https://dubai-rush-scores.pavlenex.workers.dev;'))
assert.match(html, /Content-Security-Policy/)
assert.doesNotMatch(html, /unsafe-inline|unsafe-eval|<script>|<style>|HERO_DATA|SKY_DATA/)
assert.match(js, /dubai-rush-scores\.pavlenex\.workers\.dev/)
assert.doesNotMatch(js, /127\.0\.0\.1|localhost:|window\.dev=/)
for (const [, url] of (html + css).matchAll(/(?:src="|href="|url\()([^")]+)/g)) {
  if (url.startsWith('#')) {
    assert(html.includes('id="' + url.slice(1) + '"'))
    continue
  }
  if (url === site || url === 'https://x.com/pavlenex' || url.startsWith('data:image/svg+xml')) continue
  assert.match(url, /^\.\/[a-f0-9]{12}-[a-zA-Z0-9.]+$/)
  assert(files.includes(url.slice(2)), url + ' missing')
}
// The menu fetches just the selected rider. Budget for the largest possible first load.
const initial = total - covers.reduce((sum, size) => sum + size, 0) + Math.max(...covers)
assert(initial < 1500000, 'Check initial asset growth above 1.5 MB')
assert(total < 2400000, 'Check asset growth above 2.4 MB across all five riders')
console.log('Verified project-relative URLs, CSP and deploy contents · ' + total + ' bytes')
