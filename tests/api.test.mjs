import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import worker, { handle } from '../api/worker.js'
const origin = 'https://game.example'
function setup() {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec(readFileSync('api/migrations/0001_races.sql', 'utf8'))
  sqlite.exec(readFileSync('api/migrations/0002_companies.sql', 'utf8'))
  sqlite.exec(readFileSync('api/migrations/0003_vote_limits.sql', 'utf8'))
  sqlite.exec(readFileSync('api/migrations/0004_player_names.sql', 'utf8'))
  const changes = () => sqlite.prepare('SELECT total_changes() AS n').get().n
  const DB = {
    prepare(sql) {
      const stmt = sqlite.prepare(sql)
      return {
        args: [],
        bind(...args) {
          this.args = args
          return this
        },
        run() {
          // Match D1, which includes changes made by SQLite triggers.
          const before = changes()
          stmt.run(...this.args)
          return { meta: { changes: changes() - before } }
        },
        first() {
          return stmt.get(...this.args)
        },
        all() {
          return { results: stmt.all(...this.args) }
        },
      }
    },
    batch(statements) {
      sqlite.exec('BEGIN')
      try {
        const res = statements.map((x) => x.run())
        sqlite.exec('COMMIT')
        return res
      } catch (e) {
        sqlite.exec('ROLLBACK')
        throw e
      }
    },
  }
  const allowed = { limit: () => ({ success: true }) }
  const env = {
    DB,
    ALLOWED_ORIGINS: origin,
    STARTS: allowed,
    NEW_VOTES: allowed,
    WRITES: allowed,
    READS: allowed,
  }
  const call = (path, data, now = 0, from = origin, method = data ? 'POST' : 'GET') =>
    handle(
      new Request('https://worker.example/v1/' + path, {
        method,
        headers: { Origin: from, 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
      env,
      now,
    )
  return { call, env, sqlite }
}
test('upgrading a board keeps existing scores, ordering and the retention limit', () => {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync('api/migrations/0001_races.sql', 'utf8'))
  const insert = db.prepare('INSERT INTO scores(initials,team,elapsed,posted) VALUES(?,?,?,?)')
  for (let i = 0; i < 100; i++) insert.run(i ? 'DXB' : 'ABC', i % 5, 105000, 10)
  const rows = () => db.prepare('SELECT * FROM scores ORDER BY elapsed, posted, entry').all()
  const before = rows()
  db.exec(readFileSync('api/migrations/0004_player_names.sql', 'utf8'))
  assert.deepEqual(rows(), before)
  db.exec("INSERT INTO scores(initials,team,elapsed,posted) VALUES('@Rider_1',2,95000,20)")
  assert.equal(rows().length, 100)
  assert.equal(rows()[0].initials, '@Rider_1')
  assert.deepEqual(rows().slice(1), before.slice(0, -1))
  db.close()
})

test('players may post a nickname or a safe X handle and only handles become links', async () => {
  const { call, env, sqlite } = setup()
  const names = ['@Rider_123', 'DXB Ace', 'فارس دبي', 'Zoë-7', 'W'.repeat(20)]
  for (const name of names) {
    const { ticket } = await (await call('start', { team: 3 })).json()
    for (let lap = 1; lap <= 3; lap++) {
      const ms = lap * 37000
      assert.equal((await call('lap', { ticket, lap, ms }, ms)).status, 200)
    }
    const post = (initials) => call('post', { ticket, initials }, 112000)
    if (name === names[0]) {
      for (const value of [
        null,
        123,
        ['ABC'],
        '',
        ' ',
        '@',
        '@@abc',
        'a@b',
        '@name/path',
        '@user?ref',
        '@a.b',
        '@é',
        '@' + 'x'.repeat(16),
        'x'.repeat(21),
        'Name\n',
        'a\u202eb',
        '<b>rider</b>',
        'https://x.com/me',
      ])
        assert.equal((await post(value)).status, 400)
    }
    assert.equal((await post(name)).status, 201)
    assert.equal((await post(name)).status, 409)
  }
  sqlite.exec("INSERT INTO scores(initials,team,elapsed,posted) VALUES('<b>bad row</b>',2,110000,20)")
  const { scores } = await (await call('scores')).json()
  assert.deepEqual(
    scores.map((r) => r.initials),
    names,
  )
  const html = await (await handle(new Request('https://worker.example/?tab=players'), env)).text()
  assert(
    html.includes('href="https://x.com/Rider_123" target="_blank" rel="noopener noreferrer nofollow"'),
  )
  assert.equal((html.match(/href="https:\/\/x.com\//g) || []).length, 1)
  assert(!html.includes('bad row'))
  for (const name of names.slice(1)) assert(html.includes('>' + name + '</strong>'))
})

test('checks origin, methods, schema, body limit, rate budget and CORS', async () => {
  const { call, env } = setup()
  for (const from of ['null', 'https://game.example.org', 'http://game.example'])
    assert.equal((await call('start', { team: 4 }, 0, from)).status, 403)
  const opt = await call('lap', undefined, 0, origin, 'OPTIONS')
  assert.equal(opt.status, 204)
  assert.equal(opt.headers.get('access-control-allow-origin'), origin)
  assert.equal((await call('start')).status, 405)
  for (const data of [
    { team: 5 },
    { team: 1.5 },
    { team: '2' },
    { team: 0, extra: true },
    { team: 'A'.repeat(500) },
  ])
    assert.equal((await call('start', data)).status, 400)
  env.STARTS = { limit: () => ({ success: false }) }
  assert.equal((await call('start', { team: 4 })).status, 429)
})
test('completed run only, one publication, ordered laps and retries', async () => {
  const { call } = setup()
  const { ticket } = await (await call('start', { team: 4 })).json()
  assert.equal((await call('post', { ticket, initials: 'AAA' })).status, 409)
  assert.equal((await call('lap', { ticket, lap: 2, ms: 77000 }, 80000)).status, 409)
  assert.equal((await call('lap', { ticket, lap: 1, ms: 37000 }, 20000)).status, 409)
  for (let lap = 1; lap <= 3; lap++)
    for (let retry = 0; retry < 2; retry++) {
      let ms = lap * 39000
      assert.equal((await call('lap', { ticket, lap, ms }, ms + retry * 500)).status, 200)
    }
  assert.equal((await call('post', { ticket, initials: 'AB?' }, 120000)).status, 400)
  for (const s of [201, 409])
    assert.equal((await call('post', { ticket, initials: 'DXB' }, 120000)).status, s)
  assert.deepEqual((await (await call('scores')).json()).scores, [
    { initials: 'DXB', team: 4, elapsed: 117000 },
  ])
})
test('time-limited tickets, scheduled cleanup and bounded fastest scores', async () => {
  const { env, sqlite, call } = setup()
  const { ticket } = await (await call('start', { team: 3 })).json()
  assert.equal((await call('lap', { ticket, lap: 1, ms: 40000 }, 1900000)).status, 409)
  await worker.scheduled({ scheduledTime: 1900000 }, env)
  assert.equal(sqlite.prepare('select count(*) n from runs').get().n, 0)
  const insert = sqlite.prepare("insert into scores(initials,team,elapsed,posted) values('ABC',1,?,0)")
  for (let i = 0; i < 120; i++) insert.run(112000 - i)
  assert.equal(sqlite.prepare('select count(*) n from scores').get().n, 100)
  const { scores } = await (await call('scores')).json()
  assert.equal(scores.length, 10)
  assert.equal(scores[0].elapsed, 111881)
})
import { standings } from '../src/companies.js'
test('one choice per browser, switches count once, tied brands share rank', async () => {
  const { call } = setup()
  const voter = crypto.randomUUID(),
    other = crypto.randomUUID()
  const vote = (team, voter) => call('start', { team, voter })
  const read = async () => standings((await (await call('companies')).json()).companies)
  assert.equal((await read()).rows.length, 5)
  assert.equal((await vote(4, 'bad')).status, 400)
  await vote(4, voter)
  await vote(4, voter)
  assert.equal((await read()).total, 1)
  await vote(1, other)
  const board = await read()
  assert.deepEqual(
    board.rows.map((r) => r.rank),
    [1, 1, 0, 0, 0],
  )
  await vote(4, other)
  const top = await read()
  assert.equal(top.total, 2)
  assert.equal(top.rows[0].team, 4)
  assert.equal(top.rows[0].percent, 100)
})
test('expired finishes cannot report success even before hourly cleanup', async () => {
  const { call } = setup()
  const { ticket } = await (await call('start', { team: 1 })).json()
  for (let lap = 1; lap <= 3; lap++) {
    const ms = 40000 * lap
    assert.equal((await call('lap', { ticket, lap, ms }, ms)).status, 200)
  }
  assert.equal((await call('post', { ticket, initials: 'AAA' }, 1800001)).status, 409)
  assert.deepEqual((await (await call('scores')).json()).scores, [])
})
test('public standings use branded, nonce-protected HTML and fixed team names', async () => {
  const { env } = setup()
  const render = (query) => handle(new Request('https://worker.example/?' + query), env)
  const page = await render('team=instashop')
  const policy = page.headers.get('Content-Security-Policy')
  const html = await page.text()
  assert.match(html, /I ride for InstaShop · Yalla GP/)
  assert.match(html, /Race your favorite delivery/)
  assert.match(policy, /frame-ancestors 'none'/)
  const nonce = html.match(/<script nonce="([a-f0-9]+)"/)[1]
  assert(policy.includes("script-src 'nonce-" + nonce + "'"))
  const another = await render('tab=players&team=unlisted-value')
  assert(!another.headers.get('Content-Security-Policy').includes(nonce))
  assert.doesNotMatch(await another.text(), /unlisted-value|Dubai Rush/)
})
test('full D1 leaderboard accepts new times when retention triggers count a second change', async () => {
  const { call, sqlite } = setup()
  const insert = sqlite.prepare("INSERT INTO scores(initials,team,elapsed,posted) VALUES('ABC',2,?,0)")
  for (let i = 0; i < 100; i++) insert.run(130000 + i)
  for (const msPerLap of [37000, 49000]) {
    const { ticket } = await (await call('start', { team: 4 })).json()
    for (let lap = 1; lap <= 3; lap++) {
      const ms = msPerLap * lap
      assert.equal((await call('lap', { ticket, lap, ms }, ms)).status, 200)
    }
    const finish = () => call('post', { ticket, initials: 'YGP' }, msPerLap * 3)
    assert.equal((await finish()).status, 201)
    assert.equal((await finish()).status, 409)
    assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM scores').get().n, 100)
  }
  assert.equal((await (await call('scores')).json()).scores[0].elapsed, 111000)
  assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM scores WHERE initials='YGP'").get().n, 1)
})
test('public reads only expose team totals and opted-in score fields', async () => {
  const { call, env } = setup()
  const voter = crypto.randomUUID()
  const started = await call('start', { team: 4, voter })
  assert.equal(started.headers.get('cache-control'), 'no-store')
  const { ticket } = await started.json()
  for (let lap = 1; lap <= 3; lap++) {
    const ms = 40000 * lap
    assert.equal((await call('lap', { ticket, lap, ms }, ms)).status, 200)
  }
  assert.deepEqual((await (await call('scores')).json()).scores, [])
  assert.equal((await call('post', { ticket, initials: 'YGP' }, 121000)).status, 201)
  const { companies } = await (await call('companies')).json()
  assert.equal(companies.length, 5)
  for (const entry of companies) assert.deepEqual(Object.keys(entry).sort(), ['team', 'votes'])
  assert.deepEqual(await (await call('scores')).json(), {
    scores: [{ initials: 'YGP', team: 4, elapsed: 120000 }],
  })
  for (const query of ['team=instashop', 'tab=players']) {
    const page = await handle(new Request('https://worker.example/?' + query + '&private=' + voter), env)
    const html = await page.text()
    assert(!html.includes(ticket) && !html.includes(voter))
  }
})

test('race minimum applies to each split and to old tickets at publication', async () => {
  const { call, sqlite } = setup()
  const { ticket } = await (await call('start', { team: 1 })).json()
  const split = (lap, ms, now = ms) => call('lap', { ticket, lap, ms }, now)
  assert.equal((await split(1, 25000)).status, 400)
  assert.equal((await split(1, 31999)).status, 400)
  assert.equal((await split(1, 33000, 1000)).status, 409)
  assert.equal((await split(1, 33000)).status, 200)
  assert.equal((await split(2, 61000)).status, 409)
  assert.equal((await split(2, 62000)).status, 200)
  assert.equal((await split(3, 90000)).status, 409)
  assert.equal((await split(3, 91000)).status, 200)
  assert.equal((await call('post', { ticket, initials: 'YGP' }, 91000)).status, 201)
  const legacy = await (await call('start', { team: 0 })).json()
  sqlite.prepare('UPDATE runs SET elapsed=75000, laps=3 WHERE ticket=?').run(legacy.ticket)
  assert.equal((await call('post', { ticket: legacy.ticket, initials: 'OLD' }, 100000)).status, 409)
  sqlite.prepare("INSERT INTO scores(initials,team,elapsed,posted) VALUES('OLD',0,75000,0)").run()
  assert.equal((await (await call('scores')).json()).scores[0].initials, 'YGP')
})

test('temporary vote limits keep existing favorites, timing and other networks working', async () => {
  const { env, sqlite, call } = setup()
  const ip = '192.0.2.1'
  const start = async (voter, team = 0, now = 0, network = ip) => {
    const res = await handle(
      new Request('https://worker.example/v1/start', {
        method: 'POST',
        headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': network },
        body: JSON.stringify({ team, voter }),
      }),
      env,
      now,
    )
    assert.equal(res.status, 201)
    return res.json()
  }
  const a = crypto.randomUUID()
  assert.equal((await start(a)).voted, true)
  assert.equal((await start(a, 1)).voted, true)
  env.NEW_VOTES = { limit: () => ({ success: false }) }
  assert.equal((await start(a, 2)).voted, true)
  const refused = await start(crypto.randomUUID())
  assert.equal(refused.voted, false)
  assert.equal((await call('lap', { ticket: refused.ticket, lap: 1, ms: 41000 }, 41000)).status, 200)
  env.NEW_VOTES = { limit: () => ({ success: true }) }
  for (let i = 1; i < 12; i++) assert.equal((await start(crypto.randomUUID())).voted, true)
  assert.equal((await start(crypto.randomUUID())).voted, false)
  assert.equal((await start(a, 4)).voted, true)
  const counters = sqlite.prepare('SELECT * FROM vote_limits').all()
  assert.equal(counters.length, 1)
  assert.equal(counters[0].used, 12)
  assert(!JSON.stringify(counters).includes(ip) && !JSON.stringify(counters).includes(a))
  assert.equal((await start(crypto.randomUUID(), 2, 0, '192.0.2.2')).voted, true)
  assert.equal((await start(crypto.randomUUID(), 2, 3600000)).voted, true)
  await worker.scheduled({ scheduledTime: 3600000 }, env)
  const fresh = sqlite.prepare('SELECT * FROM vote_limits').all()
  assert.equal(fresh.length, 1)
  assert.notEqual(fresh[0].bucket, counters[0].bucket)
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM vote_windows').get().n, 1)
  assert.equal(sqlite.prepare('SELECT SUM(votes) n FROM companies').get().n, 14)
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM favorites').get().n, 14)
})
