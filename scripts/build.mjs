import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { build } from 'esbuild'
import { teams } from '../src/companies.js'

const offline = process.argv.includes('--offline')
const local = process.argv.includes('--local')
const publicBoard = 'https://dubai-rush-scores.pavlenex.workers.dev'
const game = 'https://yallagp.com/'
const api = offline ? '' : local ? 'http://127.0.0.1:8787' : publicBoard
const dir = offline ? 'offline' : 'dist'
fs.mkdirSync(dir, { recursive: true })
for (const file of fs.readdirSync(dir))
  if (/^[a-f0-9]{12}-[a-zA-Z0-9.-]+$/.test(file)) fs.unlinkSync(dir + '/' + file)
const get = (f) => fs.readFileSync(f, 'utf8')
function asset(name, type, content) {
  const bytes = Buffer.from(content)
  if (offline) return 'data:' + type + ';base64,' + bytes.toString('base64')
  const file = createHash('sha256').update(bytes).digest('hex').slice(0, 12) + '-' + name
  fs.writeFileSync(dir + '/' + file, bytes)
  return './' + file
}
const fonts = [
  ['Wide', '@fontsource/archivo-black', '400'],
  ['Display', '@fontsource/barlow-condensed', '800'],
  ['Body', '@fontsource-variable/inter', 'wght'],
  ['Brand', '@fontsource-variable/nunito', 'wght'],
  ['Race', '@fontsource/russo-one', '400'],
]
const css =
  fonts
    .map(([name, folder, w]) => {
      const file =
        'node_modules/' + folder + '/files/' + folder.split('/')[1] + '-latin-' + w + '-normal.woff2'
      return `@font-face{font-family:${name};src:url(${asset(name + '.woff2', 'font/woff2', fs.readFileSync(file))});font-weight:${w === 'wght' ? '100 1000' : '100 900'};font-display:swap}`
    })
    .join('') + get('src/style.css')
const bundle = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: true,
  write: false,
  legalComments: 'none',
  define: {
    SCORES_URL: JSON.stringify(api),
    STANDINGS_URL: JSON.stringify(publicBoard),
    GAME_URL: JSON.stringify(local ? 'http://127.0.0.1:4173/' : game),
  },
})
const licenses =
  'Yalla GP\n' +
  get('LICENSE') +
  '\n' +
  ['three', ...fonts.map((f) => f[1])]
    .map((m) => m + '\n' + get('node_modules/' + m + '/LICENSE'))
    .join('\n\n')
// Pages cannot set framing headers. Keep the game inert unless opened directly.
const script =
  `if(self!==top){document.getElementById('standalone').hidden=false}else{${bundle.outputFiles[0].text}}`.replace(
    /<\/script/gi,
    '<\\/script',
  )
const hash = (content) => 'sha256-' + createHash('sha256').update(content).digest('base64')
const csp = `default-src 'none'; script-src '${hash(script)}'; style-src ${offline ? "'" + hash(css) + "'" : "'self'"}; img-src ${offline ? 'data:' : "'self' data:"}; font-src ${offline ? 'data:' : "'self'"}; connect-src ${api || publicBoard}; base-uri 'none'; form-action 'none'; object-src 'none'`
const sky = fs.readFileSync('assets/sky.webp')
const covers = teams.map(({ slug }) => {
  const file = slug === 'talabat' ? 'hero' : 'hero-' + slug
  return asset(slug + '.webp', 'image/webp', fs.readFileSync('assets/' + file + '.webp'))
})
let html = get('src/index.html')
  .replace(
    '<meta charset="utf-8">',
    () =>
      `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%23ff7200'/%3E%3Cpath d='M9 7h6l-4 18H5zm9 0h8l-4 18h-8z' fill='%23071223'/%3E%3C/svg%3E">`,
  )
  .replace('<style>/*STYLE*/</style>', () =>
    offline
      ? '<style>' + css + '</style>'
      : '<link rel="stylesheet" integrity="' +
        hash(css) +
        '" href="' +
        asset('race.css', 'text/css', css) +
        '">',
  )
  .replace(/data-team="(\d+)"/g, (match, index) => match + ' data-cover="' + covers[index] + '"')
  .replace('SKY_DATA', () => asset('dubai.webp', 'image/webp', sky))
  .replace('<script>/*APP*/</script>', () =>
    offline
      ? '<script>' + script + '</script>'
      : '<script integrity="' +
        hash(script) +
        '" src="' +
        asset('race.js', 'text/javascript', script) +
        '" defer></script>',
  )
  .replace('LICENSES', () =>
    offline ? licenses.replaceAll('--', '—') : 'Game and third-party licenses are in licenses.txt',
  )
if (!offline && !local) {
  const image = new URL(covers[0], game).href
  html = html.replace(
    '</title>',
    `</title><link rel="canonical" href="${game}"><meta property="og:url" content="${game}"><meta property="og:image" content="${image}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:creator" content="@pavlenex">`,
  )
}
if (!offline) {
  fs.writeFileSync(dir + '/licenses.txt', licenses)
  fs.writeFileSync(dir + '/.nojekyll', '')
}
fs.writeFileSync(dir + (offline ? '/Yalla GP.html' : '/index.html'), html)
console.log(offline ? 'Created standalone game' : 'Built Pages site', dir)
