import { teams, $, ico } from './shared'
import { standings } from './companies.js'
import { reportLap, minimumRaceMs } from './timing.js'
import { validPlayerName, xProfile } from './player.js'
const publicBoard = STANDINGS_URL
const endpoint = SCORES_URL || publicBoard
const savedKey = 'DubaiRushGP.times.v2'
// Forks and previews can display public standings without sending identifiers.
export const online = !!SCORES_URL && location.origin === new URL(GAME_URL).origin && self === top
const validTime = (v) => Number.isSafeInteger(v) && v >= 75000 && v <= 86400000
const validRow = (o) => o && Number.isInteger(o.team) && teams[o.team] && validTime(o.elapsed)
const readLocal = () => {
  try {
    const rows = JSON.parse(localStorage.getItem(savedKey))
    if (Array.isArray(rows)) return rows.filter(validRow).slice(0, 10)
  } catch {}
  return []
}
const local = readLocal()
export function saveLocal(team, ms) {
  local.push({ team, elapsed: ms })
  local.sort((a, b) => a.elapsed - b.elapsed)
  local.length = Math.min(10, local.length)
  try {
    localStorage.setItem(savedKey, JSON.stringify(local))
    return true
  } catch {
    return false
  }
}
async function request(path, data) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5200)
  try {
    const res = await fetch(endpoint + '/v1/' + path, {
      method: data ? 'POST' : 'GET',
      headers: data ? { 'Content-Type': 'application/json' } : {},
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
      body: JSON.stringify(data),
    })
    if (!res.ok) throw Object.assign(Error('Unavailable'), { status: res.status })
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}
// The ticket stays in memory. All requests are optional and never block the race loop.
export function begin(team) {
  if (!online) return null
  let voter
  try {
    const key = 'DubaiRushGP.ballot.v1'
    voter = localStorage.getItem(key)
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(voter)) {
      voter = crypto.randomUUID()
      localStorage.setItem(key, voter)
    }
  } catch {
    voter = undefined
  }
  let active = true
  let chain = request('start', { team, voter })
    .catch(() => null)
    .then((result) => {
      if (!active) return null
      if (!result?.ticket) toast('Local race · Vote not recorded')
      else if (!voter) toast('Timing active · Voting unavailable')
      else if (result.voted === false) toast('Vote limit reached · Timing active')
      return result?.ticket || null
    })
  let lap = 0
  return {
    close() {
      active = false
    },
    checkpoint(ms) {
      const n = ++lap
      chain = chain
        .then(async (ticket) => {
          if (!ticket || !active) return null
          const result = await reportLap(() =>
            active ? request('lap', { ticket, lap: n, ms }) : { ok: false },
          )
          return result.ok ? ticket : null
        })
        .catch(() => null)
    },
    async attach(el) {
      el.textContent = 'Checking lap times…'
      const ticket = await chain
      if (!ticket || lap !== 3) {
        el.textContent = 'Online timing unavailable. Your time is on this device.'
        return
      }
      el.innerHTML =
        '<label for="playerName">Public leaderboard</label>' +
        '<div class="entry"><input id="playerName" dir="auto" aria-label="Public nickname or X handle" placeholder="Nickname or @handle" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="send" aria-describedby="nameHint">' +
        '<button disabled id="publishScore">Post time</button></div><div id="nameHint" class="scoreFeedback" role="status"></div>'
      const field = el.querySelector('input'),
        send = el.querySelector('button'),
        feedback = el.querySelector('.scoreFeedback')
      const readName = () => field.value.trim().normalize('NFC')
      field.oninput = () => {
        const name = readName()
        send.disabled = !validPlayerName(name)
        field.setAttribute('aria-invalid', String(!!name && send.disabled))
        feedback.textContent = ''
        el.querySelector('label').textContent = xProfile(name)
          ? 'Public leaderboard · Links to X'
          : 'Public leaderboard'
        if (name && send.disabled)
          feedback.textContent = name.startsWith('@')
            ? 'Use @ followed by 1–15 letters, numbers or underscores.'
            : 'Start with a letter or number. Use up to 20 letters, numbers, single spaces, _ or -.'
      }
      field.onkeydown = (e) => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault()
          send.click()
        }
      }
      send.onclick = async () => {
        const name = readName()
        if (!validPlayerName(name) || send.disabled) return
        field.disabled = send.disabled = true
        feedback.textContent = 'Posting…'
        try {
          if (!(await request('post', { ticket, initials: name })).ok) throw Error()
          el.textContent = 'Time posted. The top 10 appear under Players.'
        } catch (error) {
          if (error.status === 409) {
            el.textContent =
              'This race expired or was already posted. Check Players or start another race.'
            return
          }
          field.disabled = send.disabled = false
          feedback.textContent = 'Couldn’t confirm the post. Check the board or try again.'
        }
      }
    },
  }
}
const timeLabel = (ms) =>
  [
    String(Math.floor(ms / 60000)).padStart(2, '0'),
    String(Math.floor(ms / 1000) % 60).padStart(2, '0') + '.' + String(ms % 1000).padStart(3, '0'),
  ].join(':')
function node(tag, text) {
  const n = document.createElement(tag)
  n.textContent = text
  return n
}
export function leaderboard(modal, title, selection) {
  modal(
    'scores',
    '<button id="closeBoard" class="round" aria-label="Close">' +
      ico('close') +
      '</button>' +
      title('YALLA GP  /  DUBAI', 'Leaderboard') +
      '<div class="boards">' +
      '<button id="companies">Companies</button><button id="globalTimes">Players</button>' +
      '<button id="myTimes">My times</button></div><div id="rows" aria-live="polite"></div><p class="footnote"></p><div class="sharing"><button class="shareTeam" id="shareTeam">Share my pick</button><button class="copyLink" id="copyLink">Copy link</button></div>',
  )
  const div = $('rows'),
    foot = $('dialog').querySelector('.footnote'),
    world = $('globalTimes'),
    personal = $('myTimes')
  const brands = $('companies')
  $('shareTeam').onclick = () => sharePick(selection)
  $('copyLink').onclick = () => sharePick(selection, undefined, true)
  $('shareTeam').textContent = 'Share ' + teams[selection].name
  let generation = 0
  async function companies() {
    const current = ++generation
    brands.setAttribute('aria-pressed', 'true')
    personal.setAttribute('aria-pressed', 'false')
    world.setAttribute('aria-pressed', 'false')
    foot.textContent =
      'Each browser gets one vote. Starting an online race for another company moves your vote.'
    div.textContent = 'Loading standings…'
    try {
      const stats = standings((await request('companies')).companies)
      if (current !== generation) return
      div.replaceChildren()
      const counts = node(
        'p',
        stats.total
          ? stats.total.toLocaleString() + ' total ' + (stats.total === 1 ? 'vote' : 'votes')
          : 'No votes yet · Be the first to race online',
      )
      counts.className = 'voteTotals'
      div.append(counts)
      for (const entry of stats.rows) {
        const line = node('div', ''),
          name = node('div', ''),
          meter = node('div', ''),
          bar = node('div', '')
        line.className = 'company' + (entry.team === selection ? ' picked' : '')
        line.style.setProperty('--team', entry.color)
        name.className = 'companyName'
        meter.className = 'bar'
        bar.style.width = entry.percent + '%'
        meter.append(bar)
        name.append(node('strong', entry.name))
        if (entry.team === selection) name.append(node('small', 'Your pick'))
        name.append(meter)
        line.append(
          node('b', entry.rank ? String(entry.rank).padStart(2, '0') : '–'),
          name,
          node('span', entry.count.toLocaleString() + (entry.count === 1 ? ' vote' : ' votes')),
          node('em', entry.percent + '%'),
        )
        div.append(line)
      }
    } catch {
      if (generation === current)
        div.textContent = 'Standings unavailable. Check your connection and tap Companies to retry.'
    }
  }
  brands.onclick = companies
  async function render(global) {
    const current = ++generation
    brands.setAttribute('aria-pressed', 'false')
    world?.setAttribute('aria-pressed', String(global))
    personal.setAttribute('aria-pressed', String(!global))
    foot.textContent = global
      ? 'Fastest three-lap times · X handles are unverified'
      : 'Fastest three-lap times on this device'
    div.textContent = 'Loading times…'
    let rows = local
    if (global) {
      try {
        const response = await request('scores')
        rows = response.scores
          .filter((o) => validRow(o) && o.elapsed >= minimumRaceMs && validPlayerName(o.initials))
          .slice(0, 10)
      } catch {
        if (current === generation) {
          div.textContent = 'Global times are unavailable. Try again or view My times.'
        }
        return
      }
    }
    if (current !== generation) return
    div.replaceChildren()
    if (!rows.length) {
      div.textContent = global
        ? 'No published times yet. Finish a race to post the first.'
        : 'Finish a race to set your first time.'
      return
    }
    rows.forEach((row, i) => {
      const line = document.createElement('div'),
        team = teams[row.team]
      line.className = 'scoreRow'
      line.style.setProperty('--team', team.color)
      line.append(node('b', String(i + 1).padStart(2, '0')))
      if (global) {
        const profile = xProfile(row.initials)
        const name = node(profile ? 'a' : 'strong', row.initials)
        name.dir = 'auto'
        if (profile) {
          name.href = profile
          name.target = '_blank'
          name.rel = 'noopener noreferrer nofollow'
          name.setAttribute('aria-label', row.initials + ' on X (opens in a new tab)')
        }
        line.append(name)
      }
      line.append(node('span', team.name), node('time', timeLabel(row.elapsed)))
      div.append(line)
    })
  }
  personal.onclick = () => render(false)
  if (world) world.onclick = () => render(true)
  companies()
}

let hideToast
function toast(text) {
  const element = $('toast')
  element.textContent = text
  element.hidden = false
  clearTimeout(hideToast)
  hideToast = setTimeout(() => (element.hidden = true), 3200)
}
export async function sharePick(id, ms, copyOnly = false) {
  const pick = teams[id]
  const hosted = location.protocol === 'https:' && !!SCORES_URL
  const url = new URL(hosted ? GAME_URL : publicBoard)
  url.searchParams.set('team', pick.slug)
  const title = 'Yalla GP · Race your favorite delivery'
  const text = ms
    ? 'I finished in ' + timeLabel(ms) + ' for ' + pick.name + ' in Yalla GP. Can you beat me?'
    : 'I ride for ' + pick.name + ' in Yalla GP. Who’s your favorite?'
  const data = { title, text, url: url.href }
  try {
    if (!copyOnly && navigator.share) {
      await navigator.share(data)
      return
    }
    await navigator.clipboard.writeText(copyOnly ? url.href : text + ' ' + url.href)
    toast(hosted ? 'Challenge link copied' : 'Standings link copied')
  } catch (e) {
    if (e.name !== 'AbortError')
      window.prompt('Copy your challenge', copyOnly ? url.href : text + ' ' + url.href)
  }
}
