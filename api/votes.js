const hourMs = 3600000
const encode = (s) => new TextEncoder().encode(s)

// Only a previously unseen browser consumes a new-vote allowance. Use a fresh
// key per UTC hour so the aggregate counters can't link networks across hours.
export async function allowVote(env, voter, address, now) {
  const db = env.DB
  if (await db.prepare('SELECT 1 FROM favorites WHERE voter=?').bind(voter).first()) return true
  if (!(await env.NEW_VOTES.limit({ key: address })).success) return false
  const hour = Math.floor(now / hourMs)
  const lookup = () => db.prepare('SELECT salt FROM vote_windows WHERE hour=?').bind(hour).first()
  let window = await lookup()
  if (!window) {
    await db.prepare('INSERT OR IGNORE INTO vote_windows VALUES (?,hex(randomblob(32)))').bind(hour).run()
    window = await lookup()
  }
  const key = await crypto.subtle.importKey(
    'raw',
    encode(window.salt),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, encode(address)))
  const bucket = btoa(String.fromCharCode(...bytes))
  const result = await db
    .prepare(
      `INSERT INTO vote_limits(hour,bucket,used) VALUES(?,?,1)
     ON CONFLICT(hour,bucket) DO UPDATE SET used=used+1 WHERE used<12`,
    )
    .bind(hour, bucket)
    .run()
  return result.meta.changes === 1
}

export function pruneVotes(db, now) {
  const hour = Math.floor(now / hourMs)
  return [
    db.prepare('DELETE FROM vote_limits WHERE hour < ?').bind(hour),
    db.prepare('DELETE FROM vote_windows WHERE hour < ?').bind(hour),
  ]
}
