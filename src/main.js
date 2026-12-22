import { $, teams, ico, circuit, L, finish, clamp, mod, center } from './shared'
import { initialTeam } from './companies'
import { saveLocal, begin, leaderboard, online } from './scores'
import { setupResultSharing } from './result.js'
let run = null,
  focusBefore = null
import { Race, inventory } from './race'
import { View } from './view'
import { art } from './icons'
import * as audio from './audio'
let team = 0,
  mode = 'menu',
  race,
  view,
  screen = '',
  count = 0,
  stamp = 0,
  back = 'menu',
  tNotice = 0,
  tBig = 0,
  red = 0,
  lastItem = '',
  lastCount = 0,
  mapAge = 0,
  boot = 0,
  resultNodes = [],
  intro = false,
  outro = 0,
  shownRank = 8,
  rankAge = 0,
  padButtons = [],
  auto = matchMedia('(pointer:coarse)').matches
// Keep the original on-device keys so existing players retain settings and records.
const keys = new Set(),
  pad = new Map(),
  bestKey = 'DubaiRushGP.best.v1'
const read = (key, d) => {
  try {
    return localStorage.getItem(key) ?? d
  } catch {
    return d
  }
}
const write = (k, v) => {
  try {
    localStorage.setItem(k, v)
  } catch {}
}
const fmt = (t) => {
  const ms = Math.round(t * 1000)
  return (
    Math.floor(ms / 60000)
      .toString()
      .padStart(2, '0') +
    ':' +
    (Math.floor(ms / 1000) % 60).toString().padStart(2, '0') +
    '.' +
    (ms % 1000).toString().padStart(3, '0')
  )
}
const choices = document.querySelectorAll('[data-team]')
function select(t) {
  team = Number.isSafeInteger(t) ? mod(t, teams.length) : 0
  choices.forEach((el, i) => el.setAttribute('aria-pressed', String(i === team)))
  $('hero').src = choices[team].dataset.cover
}
function tap() {
  audio.unlock()
  audio.fx('select')
}
choices.forEach((el, i) => {
  el.insertAdjacentHTML('beforeend', '<b>' + ico('check') + '</b>')
  el.onclick = () => {
    tap()
    select(i)
  }
})
select(initialTeam(new URLSearchParams(location.search).get('team')))
let localOnly = read('YallaGP.localOnly', 'false') === 'true'
$('menu').hidden = false
$('actions').hidden = false
$('route').innerHTML = circuit()
$('length').textContent = ((L * 3) / 1000).toFixed(1) + ' KM'
$('map').innerHTML = circuit(true)
function soundUI() {
  const a = $('audio'),
    s = audio.muted ? 'Unmute' : 'Mute'
  a.innerHTML = ico(audio.muted ? 'muted' : 'volume')
  a.title = s
  a.setAttribute('aria-label', s)
}
if (read('DubaiRushGP.mute', 'false') === 'true') audio.mute()
soundUI()
$('audio').onclick = () => {
  audio.unlock()
  audio.mute()
  write('DubaiRushGP.mute', audio.muted)
  audio.fx('select')
  soundUI()
}
if (!document.fullscreenEnabled) $('full').hidden = true
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {}
}
document.addEventListener('fullscreenchange', () => {
  let on = !!document.fullscreenElement,
    el = $('full')
  el.innerHTML = ico(on ? 'shrink' : 'expand')
  el.title = on ? 'Exit fullscreen' : 'Enter fullscreen'
  el.setAttribute('aria-label', el.title)
})
function clear() {
  keys.clear()
  pad.clear()
  document.querySelectorAll('#mobile button').forEach((el) => el.classList.remove('down'))
}
function screens(m) {
  let menu = m === 'menu'
  $('menu').inert = false
  $('menu').hidden = !menu
  $('world').hidden = menu
  $('hud').hidden = menu
  $('help').hidden = !menu
  $('board').hidden = !menu
  $('freeze').hidden = menu
  mode = m
  $('overlay').hidden = true
  $('actions').hidden = false
  screen = ''
  document.activeElement?.blur()
}
function big(s, t = 1, c = '#fff') {
  const el = $('big')
  el.classList.remove('pop')
  el.offsetWidth
  el.classList.add('pop')
  el.textContent = s
  el.style.color = c
  tBig = t
}
function notice(s, c = '#fff', dur = 1.28) {
  $('notice').textContent = s
  $('notice').style.color = c
  tNotice = dur
}
function event(k, r, d) {
  view.event(k, r, d)
  if (k === 'hit' && d.from === race.p) {
    notice('Hit • ' + teams[r.team].name, '#ffb32a')
    audio.fx('block')
  }
  if (r !== race.p) return
  audio.fx(k)
  switch (k) {
    case 'pickup':
      notice(inventory[d].name + ' ready', inventory[d].color, 0.94)
      break
    case 'fire':
      notice(
        {
          shield: 'Shield up',
          oil: 'Oil dropped',
          sauce: 'Hot sauce away',
          falafel: 'Triple throw',
          coffee: 'Espresso boost',
        }[d],
        inventory[d].color,
        0.9,
      )
      break
    case 'boost':
      buzz(18)
      notice('Speed boost', '#4dfaff', 1)
      break
    case 'lap':
      run?.checkpoint(Math.round(race.lastLap * 1000))
      big(d === 3 ? 'Final lap' : 'Lap ' + d, 1.15, '#ffb52e')
      notice(fmt(race.splits.at(-1)), 'white', 1.45)
      break
    case 'block':
      notice('Blocked!', '#6bffb5')
      break
    case 'scrape':
      red = 0.45
      break
    case 'hit':
      red = 0.88
      buzz(70)
      notice(d.reason + '!', '#ff9274', 1)
      break
  }
}
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const ease = (t) => t * t * (3 - 2 * t)
const ordinal = (n) => n + (['', 'st', 'nd', 'rd'][n] || 'th')
// The opening shot circles from the headlight to the riding position before GO.
const sweep = (left) => 2.75 * ease(clamp((left - 0.7) / 2.3, 0, 1))
function buzz(ms) {
  if (auto && !calm.matches) navigator.vibrate?.(ms)
}
async function start() {
  if (mode === 'boot') return
  run?.close()
  run = null
  resultNodes = []
  $('toast').hidden = true
  boot++
  let token = boot
  mode = 'boot'
  $('menu').inert = true
  clear()
  audio.unlock()
  audio.silence()
  audio.fx('start')
  screen = ''
  $('overlay').hidden = true
  $('loading').hidden = false
  $('actions').hidden = true
  await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)))
  try {
    // Fonts drawn into textures are not on the page yet, so request them by name.
    await Promise.all([
      document.fonts.ready,
      ...['900 134px Wide', '900 101px Body', '1000 135px Brand'].map((f) => document.fonts.load(f)),
      $('sky').decode(),
    ])
    const firstRace = !view
    if (firstRace) {
      view = new View()
      await new Promise(requestAnimationFrame)
      view.renderer.domElement.addEventListener('webglcontextlost', (event) => {
        event.preventDefault()
        pause()
      })
      view.renderer.domElement.addEventListener('webglcontextrestored', () => {
        if (mode === 'pause') view.render(0)
      })
    }
    race = new Race(team, event)
    await view.reset(race)
    if (firstRace) {
      // Give the loading screen a frame between scene setup and shader work.
      await new Promise(requestAnimationFrame)
      await view.compile()
    } else view.resize()
    race.riders.forEach((r) => $('dot' + r.id).setAttribute('fill', teams[r.team].color))
    count = 3
    lastCount = 0
    lastItem = 'init'
    tBig = 0
    tNotice = 0
    red = 0
    $('notice').textContent = ''
    $('big').textContent = ''
    intro = !calm.matches
    shownRank = 8
    rankAge = 0
    if (intro) view.orbit = sweep(count)
    view.render(0)
    hud(0)
    if (boot !== token) return
    run = localOnly ? null : begin(team)
    screens('count')
    $('loading').hidden = true
    stamp = performance.now()
    animate()
  } catch (err) {
    console.error(err)
    $('loading').hidden = true
    screens('menu')
    modal(
      'error',
      '<h2>3D unavailable</h2><p class="rule">This race needs WebGL 2. Open the game in a recent browser with hardware acceleration enabled.</p>' +
        primary('home', 'Back to menu'),
    )
  }
}
$('start').onclick = start
const primary = (id, label) =>
  '<button class="cta" id="' + id + '"><span>' + label + '</span><svg><use href="#arrows"/></svg></button>'
const btn = (id, label) => '<button class="secondary" id="' + id + '">' + label + '</button>'
const title = (small, big) => '<div class="mini"><i></i>' + small + '</div><h2>' + big + '</h2>'
function modal(name, html) {
  if (!screen) focusBefore = document.activeElement
  screen = name
  $('menu').inert = true
  $('overlay').hidden = false
  $('actions').hidden = true
  $('dialog').setAttribute(
    'aria-label',
    name === 'scores' ? 'Leaderboard' : name === 'how' ? 'How to play' : name,
  )
  $('dialog').innerHTML = html
  $('dialog').scrollTop = 0
  // Space is also the item key. Never put focus on a button as the race ends.
  const target = name === 'results' ? $('dialog') : $('dialog').querySelector('.cta,button')
  target?.focus({ preventScroll: true })
}
function how() {
  tap()
  const controls = auto
    ? '<div class="rule">' +
      ico('gamepad') +
      '<span>Throttle is automatic. Hold the arrows to steer. Tap the target to use your item, or hold Brake to slow down.</span></div>'
    : '<div class="keys"><div><kbd>W</kbd><kbd>↑</kbd><span>Throttle</span></div><div><kbd>S</kbd><kbd>↓</kbd><span>Brake</span></div><div><kbd>A</kbd><kbd>D</kbd><span>Steer</span></div><div><kbd>Space</kbd><span>Use item</span></div></div>'
  modal(
    'how',
    '<button id="closeHelp" class="round" aria-label="Close">' +
      ico('close') +
      '</button>' +
      title('YALLA GP', 'How to play') +
      controls +
      '<div class="rule">' +
      ico('turn') +
      '<span><strong>Finish first in three laps.</strong> Brake before tight turns and dodge barriers, cones and oil.</span></div>' +
      '<div class="rule">' +
      ico('bolt') +
      '<span><strong>Ride over blue arrows</strong> for a speed boost. Tuck in behind another bike to slipstream.</span></div>' +
      '<div class="rule">' +
      ico('parcel') +
      '<span><strong>First rider to a gold box gets the item.</strong> Boxes return next lap. Throw hot sauce or falafel, drop oil, boost with espresso or shield with foil.</span></div>' +
      '<div class="rule">' +
      ico('target') +
      '<span><strong>Throws aim automatically.</strong> If there’s no target in front, you fire backward.</span></div>' +
      primary('closeGuide', 'Got it'.toUpperCase()),
  )
}
$('help').onclick = how
$('privacy').onclick = () => {
  modal(
    'privacy',
    '<button id="closePrivacy" class="round" aria-label="Close">' +
      ico('close') +
      '</button>' +
      title('YALLA GP', 'Privacy') +
      '<p class="footnote">This browser saves your settings and best times. Opening the leaderboard requests public standings from Cloudflare.</p>' +
      (online
        ? '<p class="footnote">Online races send your team, a random voting ID and lap times. Clearing browser data leaves your previous vote in place. To limit new votes, we count them by network using a temporary code that changes hourly. The game database stores no IP addresses.</p>' +
          '<p class="footnote">Race tickets expire after 30 minutes. Posting is optional. We keep the fastest 100 results and publicly show the top 10 names, teams and times. Names starting with @ link to X.</p>' +
          '<label class="localChoice"><input type="checkbox" id="localOnly">Race locally without voting or sending times</label>'
        : '<p class="footnote">This version races locally. It sends no votes or lap times.</p>') +
      '<p class="footnote">Yalla GP is an independent game. The featured brands do not sponsor or endorse it.</p>' +
      primary('donePrivacy', 'DONE'),
  )
  const choice = $('localOnly')
  if (choice) {
    choice.checked = localOnly
    choice.onchange = () => {
      localOnly = choice.checked
      write('YallaGP.localOnly', localOnly)
    }
  }
}
$('board').onclick = () => {
  tap()
  leaderboard(modal, title, team)
}
function closeGuide() {
  $('menu').inert = false
  $('overlay').hidden = true
  $('actions').hidden = false
  screen = ''
  if (mode === 'pause') pauseMenu()
  else if (mode === 'results') {
    modal('results', '')
    $('dialog').replaceChildren(...resultNodes)
  } else if (focusBefore?.isConnected && focusBefore !== document.body)
    focusBefore.focus({ preventScroll: true })
  else $('start').focus({ preventScroll: true })
}
function pauseMenu() {
  modal(
    'pause',
    title('YALLA GP  /  DOWNTOWN DUBAI', 'Paused') +
      '<div class="summary"><span><small>TEAM</small>' +
      teams[team].name +
      '</span><span><small>LAP</small>' +
      race.nextLap +
      ' / 3</span><span><small>TIME</small>' +
      fmt(race.time) +
      '</span></div>' +
      primary('resume', 'RESUME') +
      '<div class="actions">' +
      btn('again', 'Restart') +
      btn('guide', 'How to play') +
      btn('home', 'Main menu') +
      '</div>',
  )
}
function pause() {
  if (!['count', 'race'].includes(mode)) return
  back = mode
  mode = 'pause'
  clear()
  audio.silence()
  pauseMenu()
}
function resume() {
  if (mode !== 'pause') return
  clear()
  // Count the rider back in. The race clock stays stopped until GO.
  if (back === 'race') {
    back = 'count'
    count = 3
    lastCount = 0
  }
  stamp = performance.now()
  screens(back)
  animate()
}
function home() {
  run?.close()
  run = null
  resultNodes = []
  $('toast').hidden = true
  boot++
  clear()
  audio.silence()
  screens('menu')
}
function cross() {
  const elapsed = Math.round(race.p.done * 1000)
  run?.checkpoint(elapsed)
  clear()
  $('hitfx').style.opacity = 0
  $('freeze').hidden = true
  audio.fx('end')
  if (calm.matches) return end()
  mode = 'finish'
  outro = 0
  tNotice = 0
  $('notice').textContent = ''
  $('hud').classList.add('over')
  big(ordinal(race.rank) + ' place', 9, race.rank === 1 ? '#ffb52e' : '#fff')
}
function end() {
  $('hud').classList.remove('over')
  $('big').textContent = ''
  view.orbit = 0
  let total = race.p.done,
    old = Number(read(bestKey, 0)),
    pb = !Number.isFinite(old) || old < 75 || total < old
  const elapsed = Math.round(total * 1000)
  const saved = saveLocal(team, elapsed)
  if (pb) write(bestKey, total)
  mode = 'results'
  audio.silence()
  clear()
  let pos = race.rank,
    suffix = ['', 'ST', 'ND', 'RD'][pos] || 'TH'
  let splits = race.splits.map((s, i) => '<div>LAP ' + (i + 1) + '<br><b>' + fmt(s) + '</b></div>').join('')
  const lead = race.results[0]
  const order = race.results
    .map((r) => {
      const mark = r.time
        ? r.place === 1
          ? fmt(r.time)
          : '+' + (r.time - lead.time).toFixed(2) + ' s'
        : Math.ceil(r.left) + ' m left'
      return (
        '<li' +
        (r.player ? ' class="you"' : '') +
        '><b>' +
        r.place +
        '</b><span>' +
        (r.player ? 'You' : teams[r.team].name) +
        '</span><em>' +
        mark +
        '</em></li>'
      )
    })
    .join('')
  modal(
    'results',
    '<div class="half">' +
      title('YALLA GP  /  ' + teams[team].name.toUpperCase(), '<em>' + pos + suffix + '</em> PLACE') +
      '<div class="summary"><span><small>TIME</small>' +
      fmt(total) +
      '</span><span><small>BOXES</small>' +
      race.boxes +
      '</span><span><small>HITS</small>' +
      race.hits +
      '</span><span><small>BOOSTS</small>' +
      race.boosts +
      '</span></div>' +
      '<div class="splits">' +
      splits +
      '</div><p class="record">' +
      (pb ? 'New personal best!' : 'Personal best  ' + fmt(old)) +
      '</p>' +
      '<div class="resultShare">' +
      '<a class="cta" id="shareResult" target="_blank" rel="noopener noreferrer" aria-label="Share on X (opens in a new tab)">' +
      'SHARE ON <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 2h6.9l5.5 7.3L19.8 2h2.5l-7.7 8.8L23 22h-6.9l-5.8-7.8L3.5 22H1l8.1-9.3zm3.8 1.8L17 20.2h2.3L7 3.8z" fill-rule="evenodd"/></svg></a>' +
      '<button class="secondary" id="saveCard" disabled>Save image</button></div>' +
      (saved ? '' : '<p class="footnote">Storage is unavailable. Times last for this session.</p>') +
      (run ? '<div id="submitRun" class="submitRun" aria-live="polite"></div>' : '') +
      '</div><div class="half"><ol class="order" aria-label="Finishing order">' +
      order +
      '</ol>' +
      '<div class="actions">' +
      btn('again', 'Race again') +
      btn('home', 'Change team') +
      btn('showBoard', 'Leaderboard') +
      '</div></div>',
  )
  // The content security policy blocks style attributes, so set team colors here.
  const riders = race.results
  document
    .querySelectorAll('.order li')
    .forEach((el, i) => el.style.setProperty('--team', teams[riders[i].team].color))
  run?.attach($('submitRun'))
  setupResultSharing(teams[team], fmt(total), ordinal(pos))
}
$('freeze').onclick = pause
$('overlay').onclick = (e) => {
  let b = e.target.closest('button')
  if (!b) {
    if (e.target === $('overlay') && ['how', 'scores', 'privacy'].includes(screen)) closeGuide()
    return
  }
  const fn = {
    closeBoard: closeGuide,
    closePrivacy: closeGuide,
    donePrivacy: closeGuide,
    showBoard: () => {
      // Keep the live nodes so an unposted time and typed name survive.
      resultNodes = [...$('dialog').childNodes]
      leaderboard(modal, title, team)
    },
    again: start,
    resume,
    home,
    guide: how,
    closeGuide,
    closeHelp: closeGuide,
  }[b.id]
  if (fn) {
    tap()
    fn()
  }
}
function pressed(...codes) {
  return codes.some((code) => keys.has(code) || [...pad.values()].includes(code))
}
// Standard gamepad layout: stick or d-pad steers, A or RT throttle, B or LT brake, X item, Start pause.
function gamepad() {
  const g = [...(navigator.getGamepads?.() ?? [])].find((c) => c?.connected && c.mapping === 'standard')
  if (!g) return null
  const down = g.buttons.map((b) => b.pressed || b.value > 0.3),
    hit = (i) => down[i] && !padButtons[i]
  const tapped = { item: hit(2) || hit(5), pause: hit(9) }
  padButtons = down
  const x = g.axes[0] ?? 0
  const stick = Math.abs(x) < 0.12 ? 0 : x
  return {
    ...tapped,
    gas: down[0] || down[7],
    brake: down[1] || down[6],
    steer: clamp(stick + Number(!!down[15]) - Number(!!down[14]), -1, 1),
  }
}
function control(g = null) {
  const steer = Number(pressed('KeyD', 'ArrowRight')) - Number(pressed('KeyA', 'ArrowLeft'))
  return {
    gas: auto || pressed('KeyW', 'ArrowUp') || !!g?.gas,
    brake: pressed('KeyS', 'ArrowDown') || !!g?.brake,
    steer: steer || g?.steer || 0,
  }
}
function use() {
  if (mode === 'race') race.fire()
}
for (const el of document.querySelectorAll('#mobile button')) {
  el.onpointerdown = (e) => {
    e.preventDefault()
    auto = true
    el.setPointerCapture(e.pointerId)
    pad.set(e.pointerId, el.dataset.key)
    el.classList.add('down')
    if (el.dataset.key === 'Space') use()
  }
  // A thumb can slide between the two arrows without lifting.
  if (el.dataset.key.startsWith('Arrow') && el.dataset.key !== 'ArrowDown')
    el.onpointermove = (e) => {
      if (!pad.has(e.pointerId)) return
      const [l, r] = document.querySelectorAll('#mobile button')
      const middle = (l.getBoundingClientRect().right + r.getBoundingClientRect().left) / 2
      const key = e.clientX < middle ? 'ArrowLeft' : 'ArrowRight'
      pad.set(e.pointerId, key)
      l.classList.toggle('down', key === 'ArrowLeft')
      r.classList.toggle('down', key === 'ArrowRight')
    }
  el.onpointerup =
    el.onlostpointercapture =
    el.onpointercancel =
      (e) => {
        const held = pad.get(e.pointerId)
        pad.delete(e.pointerId)
        for (const b of document.querySelectorAll('#mobile button'))
          if (b === el || b.dataset.key === held) b.classList.remove('down')
      }
}
$('hud').addEventListener('contextmenu', (e) => e.preventDefault())
document.addEventListener(
  'pointerdown',
  (e) => {
    if (e.pointerType === 'touch') auto = true
  },
  { capture: true },
)
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey) return
  let code = e.code
  if (code === 'Tab' && screen) {
    let a = Array.from($('dialog').querySelectorAll('button:not(:disabled),input:not(:disabled),a[href]')),
      i = a.indexOf(document.activeElement)
    e.preventDefault()
    a[i < 0 && e.shiftKey ? a.length - 1 : mod(i + (e.shiftKey ? -1 : 1), a.length)]?.focus()
    return
  }
  if (e.target instanceof HTMLInputElement && code !== 'Escape') return
  if (mode === 'finish' && ['Enter', 'Escape'].includes(code) && !e.repeat) {
    end()
    return
  }
  if (['Escape', 'KeyP'].includes(code) && !e.repeat) {
    if (['how', 'scores', 'privacy'].includes(screen)) closeGuide()
    else if (screen === 'pause') resume()
    else pause()
    return
  }
  if (mode === 'boot' && ['ArrowUp', 'KeyW'].includes(code)) {
    keys.add(code)
    e.preventDefault()
    return
  }
  if (screen || mode === 'boot') return
  if (mode === 'menu') {
    if (code === 'Enter' && !document.activeElement?.matches('button, a') && !e.repeat) start()
    else if (['ArrowRight', 'ArrowLeft', 'KeyD', 'KeyA'].includes(code) && !e.repeat) {
      tap()
      select(team + (['ArrowRight', 'KeyD'].includes(code) ? 1 : -1))
      document.activeElement.blur()
    }
    return
  }
  if (
    ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyS', 'KeyA', 'KeyD'].includes(
      code,
    )
  ) {
    e.preventDefault()
    if (code === 'Space' && !e.repeat) use()
    keys.add(code)
  }
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', () => {
  clear()
  pause()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
addEventListener('resize', () => {
  if (view && mode !== 'menu') {
    view.resize()
    if (mode === 'pause' || mode === 'results') view.render(0)
  }
})
function showValue(id, value) {
  const el = $(id),
    s = String(value)
  if (el.textContent !== s) el.textContent = s
}
function hud(dt) {
  const p = race.p,
    t = p.done || race.time
  showValue('pos', race.rank)
  // Call a new position once it has held for a moment, so close duels do not chatter.
  rankAge = race.rank === shownRank ? 0 : rankAge + dt
  if (mode === 'race' && rankAge > 0.45) {
    const gained = race.rank < shownRank
    shownRank = race.rank
    rankAge = 0
    $('pos').classList.remove('up', 'down')
    $('pos').offsetWidth
    $('pos').classList.add(gained ? 'up' : 'down')
    if (gained && t > 3) {
      audio.fx('pass')
      if (tNotice <= 0) notice(ordinal(shownRank) + ' place', '#ffcf5c', 0.9)
    }
  }
  showValue('lap', race.nextLap)
  $('clock').textContent = fmt(t)
  showValue('speed', Math.round(p.v * 3.6))
  showValue('gear', audio.gear(p.v))
  $('rpm').style.transform = 'scaleX(' + Math.min(1, audio.rev(p.v)).toFixed(3) + ')'
  $('speedo').classList.toggle('boost', !!p.boost)
  if (p.item !== lastItem) {
    lastItem = p.item
    let k = p.item
    $('itemPic').innerHTML = k ? art(k) : ico('parcel')
    $('itemPic').classList.toggle('loaded', !!k)
    $('itemInfo').innerHTML = k
      ? inventory[k].name + '<small>' + (auto ? 'TAP' : 'SPACE') + ' • ' + inventory[k].desc + '</small>'
      : ''
    $('itemPic').parentNode.style.setProperty('--power', inventory[k]?.color || '#fff')
  }
  if (tNotice > 0 && (tNotice -= dt) <= 0) $('notice').textContent = ''
  if (tBig > 0 && (tBig -= dt) <= 0) $('big').textContent = ''
  red = Math.max(0, red - 1.6 * dt)
  $('hitfx').style.opacity = red
  let tip = ''
  if (mode === 'finish') tip = ''
  else if (count > 0 || (p.v < 0.7 && !auto && !control().gas))
    tip = auto ? 'Auto throttle • Steer with arrows' : 'Hold W or ↑ to accelerate'
  else if (t < 3.6 && !auto) tip = 'A / D  or  ← / →  to steer'
  else if (p.shield) tip = 'Shield • ' + p.shield.toFixed(1) + ' s'
  else if (p.draft && !p.boost) tip = 'Slipstream'
  else if (!auto && p.item && race.boxes === 1) tip = 'Space to use item'
  showValue('cue', tip)
  const incoming = race.shots.some((m) => m.target === p && Math.abs(mod(m.s - p.s + L / 2, L) - L / 2) < 52)
  showValue('danger', incoming ? 'Incoming!' : '')
  // The minimap moves only a few pixels per second. Keep steering at display speed.
  mapAge += dt
  if (dt && mapAge < 0.066) return
  mapAge = 0
  for (let r of race.riders) {
    let pos = center(r.s),
      dot = $('dot' + r.id)
    dot.setAttribute('cx', -pos.z * 0.96)
    dot.setAttribute('cy', pos.x * 0.8)
  }
}
function tick(time) {
  if (mode !== 'count' && mode !== 'race' && mode !== 'finish') return
  let dt = clamp((time - stamp) * 0.001, 0.001, 0.1)
  stamp = time
  const g = gamepad()
  if (g?.pause && mode !== 'finish') return pause()
  if (g?.item) use()
  const input = control(g)
  if (mode === 'count') {
    count -= dt
    if (intro) view.orbit = sweep(count)
    if (count <= 0) {
      mode = 'race'
      intro = false
      view.orbit = 0
      big('GO!', 0.79, '#ffb21f')
      audio.fx('go')
    } else if (lastCount !== Math.ceil(count)) {
      lastCount = Math.ceil(count)
      big(lastCount, 1.1)
      audio.fx('count')
    }
  } else if (mode === 'finish') {
    // Slow the moment the line is crossed, then circle the bike while rivals come home.
    outro += dt
    const slow = dt * (0.3 + 0.7 * ease(clamp((outro - 0.35) / 0.9, 0, 1)))
    const steps = Math.ceil(slow * 100)
    for (let i = 0; i < steps; i++) race.step(slow / steps, { gas: true, steer: 0, coast: true })
    view.orbit = 2.5 * ease(clamp(outro / 3, 0, 1))
    if (race.rank <= 3) view.confetti(center(race.p.s))
    if (outro > 3.2) return end()
  } else {
    let steps = Math.ceil(dt * 100)
    for (let i = 0; i < steps; i++) race.step(dt / steps, input)
  }
  hud(dt)
  view.render(dt, input)
  audio.sound(race.p, input.gas, race.riders.filter((r) => Math.abs(r.s - race.p.s) < 10).length)
  if (race.finished && mode === 'race') cross()
  if (mode !== 'results') animate()
}
let pending = 0
function animate() {
  cancelAnimationFrame(pending)
  pending = requestAnimationFrame(tick)
}
