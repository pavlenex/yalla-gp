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
  const env = { DB, ALLOWED_ORIGINS: origin, STARTS: allowed, WRITES: allowed, READS: allowed }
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
