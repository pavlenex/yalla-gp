import { minimumRaceMs } from '../src/timing.js'
import { teams, standings } from '../src/companies.js'
import { validPlayerName, xProfile } from '../src/player.js'

export async function topPlayers(db) {
  const { results } = await db
    .prepare(
      'SELECT initials, team, elapsed FROM scores WHERE elapsed >= ? ORDER BY elapsed, posted, entry LIMIT 10',
    )
    .bind(minimumRaceMs)
    .all()
  return results.filter(
    (row) => validPlayerName(row.initials) && teams[row.team] && Number.isSafeInteger(row.elapsed),
  )
}

function playerLabel(name) {
  const profile = xProfile(name)
  const label = name.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  if (!profile) return label
  return '<a href="' + profile + '" target="_blank" rel="noopener noreferrer nofollow">' + label + '</a>'
}

export async function renderBoard(url, db) {
  const nonce = crypto.randomUUID().replaceAll('-', '')
  const players = url.searchParams.get('tab') === 'players'
  const selected = teams.find((t) => t.slug === url.searchParams.get('team'))
  const teamQuery = selected ? 'team=' + selected.slug : ''
  const canonical = '/?' + [players && 'tab=players', teamQuery].filter(Boolean).join('&')
  const title = selected
    ? 'I ride for ' + selected.name + ' · Yalla GP'
    : 'Yalla GP · Race your favorite delivery'
  let rows = '',
    info = ''
  if (players) {
    const results = await topPlayers(db)
    for (const [i, entry] of results.entries()) {
      const time = new Date(entry.elapsed).toISOString().slice(14, 23)
      rows +=
        '<li class="player"><b>' +
        (i + 1) +
        '</b><strong dir="auto">' +
        playerLabel(entry.initials) +
        '</strong><span>' +
        teams[entry.team].name +
        '</span><em>' +
        time +
        '</em></li>'
    }
    info = rows ? 'Best three-lap times' : 'No published times yet.'
  } else {
    const { rows: data, total } = standings(
      (await db.prepare('SELECT team,votes FROM companies').all()).results,
    )
    for (const r of data) {
      rows +=
        '<li class="co' +
        r.team +
        (selected === teams[r.team] ? ' chosen' : '') +
        '"><b>' +
        (r.rank || '–') +
        '</b><div><strong>' +
        r.name +
        '</strong><meter aria-label="Share of votes for ' +
        r.name +
        '" value="' +
        r.percent +
        '" min="0" max="100"></meter></div><span>' +
        r.count +
        (r.count === 1 ? ' vote' : ' votes') +
        '</span><em>' +
        r.percent +
        '%</em></li>'
    }
    info = total
      ? total.toLocaleString('en-US') + ' total ' + (total === 1 ? 'vote' : 'votes')
      : 'Voting opens with the first online race.'
  }
  const css = teams.map((t, i) => '.co' + i + '{--color:' + t.color + '}').join('')
  const body = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer">
 <title>${title}</title><meta property="og:title" content="${title}"><meta property="og:description" content="Which delivery service leads Yalla GP? View the live company standings and fastest riders.">
 <style nonce="${nonce}">
 *{box-sizing:border-box}body{margin:0;color:white;background:radial-gradient(ellipse at 75% 0,#22374c,transparent 58%),#050d18;min-height:100svh;font:500 16px -apple-system,BlinkMacSystemFont,Arial,sans-serif}
 main{max-width:580px;margin:auto;padding:clamp(28px,6vh,68px) 18px}
 h1,h2{font:italic 1000 clamp(36px,8vw,60px)/.95 'Arial Black',Arial,sans-serif;letter-spacing:-.05em;margin:0;text-transform:uppercase}h1 i{color:#ff8316}
 small{display:block;color:#ffad43;text-transform:uppercase;letter-spacing:.14em;font-size:12px;font-weight:900;margin:12px 0 32px}
 h2{font-size:clamp(25px,6vw,36px);margin-bottom:20px;letter-spacing:-.03em}nav{display:flex;gap:8px}
 nav a,button{padding:14px 12px;color:white;font:700 15px Arial;border:0;border-radius:10px;text-decoration:none;background:#ffffff10;text-align:center;flex:1;cursor:pointer}
 .player strong{overflow-wrap:anywhere;min-width:0;text-align:left}.player span,.player em{white-space:nowrap}
 .player a{color:#ffd184;text-decoration:underline;text-underline-offset:3px}
 :focus-visible{outline:3px solid #ffbd55;outline-offset:3px}button{width:100%;margin-top:12px;border:1px solid #ffffff36}
 a[aria-current="page"]{background:#ff9324;color:#080f1c}
 ol{padding:0;margin:16px 0}li{display:flex;align-items:center;padding:17px 12px;gap:14px;border-bottom:1px solid #ffffff26}
 li div{flex:1}meter{width:100%;display:block;appearance:none;height:6px;margin-top:8px;border:none;background:#26344c;border-radius:6px}
 meter::-webkit-meter-bar{background:#26344c;border:none;height:6px}
 meter::-webkit-meter-optimum-value{background:var(--color);border-radius:8px}
 meter::-moz-meter-bar{background:var(--color)}
 em{font-weight:850;font-style:normal;text-align:right;font-variant-numeric:tabular-nums;min-width:51px}
 b{width:21px;color:#ffb254;font:italic 900 20px Arial}span{font-size:14px;color:#b9c9de;margin-left:auto}
 p{color:#c3d0e3;font-size:14px;line-height:1.55}.chosen{border-radius:9px;outline:1px solid var(--color);background:#ffffff09}
 @media(max-width:480px){li{gap:9px;padding:13px 6px;font-size:14px}span{font-size:12px}
 .player{display:grid;grid-template-columns:21px minmax(0,1fr) auto;row-gap:4px}
 .player b,.player em{grid-row:1/3}.player em{grid-column:3}.player span{grid-column:2;margin:0}}
 ${css}</style></head>
 <body><main><h1>Yalla <i>GP</i></h1><small>Race your favorite delivery</small>
 <h2>${selected ? 'I ride for ' + selected.name : 'Leaderboard'}</h2>
 <nav><a href="/?${teamQuery}" aria-current="${players ? 'false' : 'page'}">Companies</a><a href="/?tab=players&amp;${teamQuery}" aria-current="${players ? 'page' : 'false'}">Players</a></nav>
 <ol>${rows}</ol><p>${info}</p>
 <p>${players ? 'Players enter their own names. X handles are unverified.' : 'Starting an online race casts one vote per browser. Racing for a different service moves your vote.'}</p>
 <button id="share">Share standings</button><p>Independent game. No sponsorship or endorsement by the featured brands.</p></main>
 <script nonce="${nonce}">const link=new URL('${canonical}',location.origin).href,b=document.getElementById('share');b.onclick=async()=>{try{if(navigator.share){await navigator.share({title:document.title,url:link});return}await navigator.clipboard.writeText(link);b.textContent='Link copied'}catch(e){if(e.name!=='AbortError')window.prompt('Copy this link',link)}};</script></body></html>`
  return new Response(body, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy':
        "default-src 'none'; script-src 'nonce-" +
        nonce +
        "'; style-src 'nonce-" +
        nonce +
        "'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    },
  })
}
