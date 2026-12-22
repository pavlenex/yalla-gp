import { renderBoard } from './board.js'
import { allowVote, pruneVotes } from './votes.js'
import { firstLapMs, flyingLapMs, minimumElapsed, minimumRaceMs } from '../src/timing.js'
const lifetime = 30 * 60 * 1000
const validTicket = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const paths = new Set(['/v1/start', '/v1/lap', '/v1/post', '/v1/scores', '/v1/companies', '/'])
const exact = (obj, ...keys) =>
  Object.keys(obj).length === keys.length && keys.every((k) => Object.hasOwn(obj, k))

async function readSmallJson(request) {
  if (
    request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json' ||
    Number(request.headers.get('Content-Length')) > 384 ||
    !request.body
  )
    return null
  let size = 0
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const reader = request.body.getReader()
  let text = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.length
      if (size > 384) {
        await reader.cancel()
        return null
      }
      text += decoder.decode(value, { stream: true })
    }
    const input = JSON.parse(text + decoder.decode())
    return input && typeof input === 'object' && !Array.isArray(input) ? input : null
  } catch {
    return null
  }
}

export async function handle(request, env, now = Date.now()) {
  const { pathname, search } = new URL(request.url)
  const origin = request.headers.get('Origin')
  const allowed = origin && env.ALLOWED_ORIGINS.split(',').includes(origin)
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    Vary: 'Origin',
  }
  if (allowed) headers['Access-Control-Allow-Origin'] = origin
  const reply = (data, status = 200, extra = {}) =>
    new Response(data == null ? null : JSON.stringify(data), { status, headers: { ...headers, ...extra } })
  const fail = (status, error) => reply({ error }, status)
  const read = ['/', '/v1/scores', '/v1/companies'].includes(pathname)
  if (!paths.has(pathname) || (pathname !== '/' && search)) return fail(404, 'route')
  if (read && pathname !== '/') headers['Access-Control-Allow-Origin'] = '*'
  if (!allowed && !read) return fail(403, 'origin')
  const method = read ? 'GET' : 'POST'
  if (request.method === 'OPTIONS')
    return reply(null, 204, {
      'Access-Control-Allow-Methods': method,
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '600',
    })
  if (request.method !== method) return fail(405, 'method')
  try {
    const key = request.headers.get('CF-Connecting-IP') || 'local'
    const limit = read ? env.READS : pathname === '/v1/start' ? env.STARTS : env.WRITES
    if (!(await limit.limit({ key })).success)
      return reply({ error: 'slow_down' }, 429, { 'Retry-After': '60' })
    const db = env.DB
    if (pathname === '/') return await renderBoard(new URL(request.url), db)
    if (pathname === '/v1/companies') {
      const { results } = await db.prepare('SELECT team,votes FROM companies ORDER BY team').all()
      return reply({ companies: results })
    }
    if (read) {
      const { results } = await db
        .prepare(
          'SELECT initials, team, elapsed FROM scores WHERE elapsed >= ? ORDER BY elapsed, posted, entry LIMIT 10',
        )
        .bind(minimumRaceMs)
        .all()
      return reply({ scores: results }, 200, { 'Cache-Control': 'private, max-age=5' })
    }
    const input = await readSmallJson(request)
    if (!input) return fail(400, 'body')
    if (pathname === '/v1/start') {
      const voting =
        exact(input, 'team', 'voter') && typeof input.voter === 'string' && validTicket.test(input.voter)
      if (
        (!exact(input, 'team') && !voting) ||
        !Number.isInteger(input.team) ||
        input.team < 0 ||
        input.team > 4
      )
        return fail(400, 'team')
      const ticket = crypto.randomUUID()
      const tasks = [
        db
          .prepare('INSERT INTO runs (ticket,team,started,updated) VALUES (?,?,?,?)')
          .bind(ticket, input.team, now, now),
      ]
      const voted = voting && (await allowVote(env, input.voter, key, now))
      if (voted) {
        tasks.push(
          db
            .prepare(
              'INSERT INTO favorites(voter,team) VALUES(?,?) ON CONFLICT(voter) DO UPDATE SET team=excluded.team WHERE favorites.team<>excluded.team',
            )
            .bind(input.voter, input.team),
        )
      }
      await db.batch(tasks)
      return reply({ ticket, voted }, 201)
    }
    const { ticket, lap, ms, initials } = input
    if (typeof ticket !== 'string' || !validTicket.test(ticket)) return fail(400, 'ticket')
    if (pathname === '/v1/lap') {
      if (
        !exact(input, 'ticket', 'lap', 'ms') ||
        !Number.isInteger(lap) ||
        lap < 1 ||
        lap > 3 ||
        !Number.isInteger(ms) ||
        ms < minimumElapsed(lap) ||
        ms > lifetime
      )
        return fail(400, 'timing')
      // A lap may be retried after a network interruption, but its recorded time cannot change.
      const result = await db
        .prepare(
          `UPDATE runs SET elapsed=?,laps=?,updated=?
      WHERE ticket=? AND laps=? AND started>=? AND ?-elapsed>=?
        AND ?-started>=?-4000 AND ?-updated>=21000`,
        )
        .bind(
          ms,
          lap,
          now,
          ticket,
          lap - 1,
          now - lifetime,
          ms,
          lap === 1 ? firstLapMs : flyingLapMs,
          now,
          ms,
          now,
        )
        .run()
      if (result.meta.changes !== 1) {
        const prior = await db
          .prepare('SELECT 1 FROM runs WHERE ticket=? AND laps=? AND elapsed=? AND started>=?')
          .bind(ticket, lap, ms, now - lifetime)
          .first()
        if (!prior) return fail(409, 'invalid_lap')
      }
      return reply({ ok: true })
    }
    if (
      !exact(input, 'ticket', 'initials') ||
      typeof initials !== 'string' ||
      !/^[A-Z0-9]{3}$/.test(initials)
    )
      return fail(400, 'initials')
    const [inserted, consumed] = await db.batch([
      db
        .prepare(
          `INSERT INTO scores(initials,team,elapsed,posted)
      SELECT ?,team,elapsed,? FROM runs WHERE ticket=? AND laps=3 AND elapsed>=? AND started>=?`,
        )
        .bind(initials, now, ticket, minimumRaceMs, now - lifetime),
      db
        .prepare('DELETE FROM runs WHERE ticket=? AND laps=3 AND elapsed>=? AND started>=?')
        .bind(ticket, minimumRaceMs, now - lifetime),
    ])
    // D1 also counts the row removed by trim_board once the table reaches 100.
    return inserted.meta.changes > 0 && consumed.meta.changes === 1
      ? reply({ ok: true }, 201)
      : fail(409, 'invalid_run')
  } catch {
    return fail(503, 'unavailable')
  }
}
export default {
  fetch(request, env) {
    return handle(request, env)
  },
  async scheduled(controller, env) {
    const now = controller.scheduledTime
    await env.DB.batch([
      env.DB.prepare('DELETE FROM runs WHERE started < ?').bind(now - lifetime),
      ...pruneVotes(env.DB, now),
    ])
  },
}
