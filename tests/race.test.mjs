import assert from 'node:assert/strict'
import { Race } from '../src/race.js'
import { teams } from '../src/companies.js'
import { L } from '../src/shared.js'
let seed = 19034
Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
function step(r, n = 1, steer = 0) {
  for (let i = 0; i < n; i++) r.step(1 / 60, { gas: true, steer })
}
for (let t = 0; t < teams.length; t++) {
  const r = new Race(t)
  assert.equal(r.p.team, t)
  assert.equal(new Set(r.riders.map((q) => q.team)).size, teams.length)
  assert.equal(r.riders.length, 8)
  step(r, 85, 1)
  assert(r.p.x > 0)
  let v = r.p.v
  r.step(1 / 30, { brake: true, steer: 0 })
  assert(r.p.v < v)
}
for (let o of ['box', 'pad', 'cone', 'barrier', 'slick']) {
  let r = new Race(0),
    p = r.p,
    f = r.fields.find((i) => i.type === o)
  p.s = f.s - 0.15
  p.x = f.x
  p.v = 30
  step(r)
  if (o === 'box') assert.equal(p.item, 'sauce')
  else if (o === 'pad') assert(p.boost > 1)
  else assert(p.spin > 0 && p.v < 29)
}
for (let k of ['sauce', 'falafel', 'oil', 'shield', 'coffee']) {
  let r = new Race(1),
    p = r.p
  r.fields = []
  p.s = 62
  p.v = 40
  p.x = 0
  p.item = k
  let b = r.riders[1]
  b.s = k === 'oil' ? 54 : 73
  b.v = 36
  b.x = 0
  b.think = 2
  r.fire()
  assert.equal(p.item, null)
  if (k === 'shield') {
    r.hit(p, 0.5, 'test')
    assert.equal(p.shield, 0)
    assert.equal(p.v, 40)
  } else if (k === 'coffee') assert(p.boost > 0)
  else {
    assert.equal(r.shots.length, k === 'falafel' ? 3 : 1)
    step(r, 23)
    assert.equal(r.hits, 1)
    assert(b.immune > 0)
  }
  console.log(k, 'ok')
}
let r = new Race(2)
while (!r.finished && r.time < 200) {
  const p = r.p
  if (p.item) r.fire()
  step(r, 1, Math.min(1, Math.max(-1, -0.54 * p.x - 0.082 * p.vx)))
}
assert(r.finished)
assert.equal(r.splits.length, 3)
assert(Math.abs(r.p.done - r.splits.reduce((a, b) => a + b)) < 0.001)
assert(r.boxes > 0 && r.boosts > 0 && r.hits > 0)
console.log({ splits: r.splits, rank: r.rank, boxes: r.boxes, hits: r.hits, boosts: r.boosts })
{
  // The same pad boosts again on the next lap, even if no other pad was hit between.
  const r = new Race(0),
    p = r.p,
    pad = r.fields.find((f) => f.type === 'pad')
  r.fields = [pad]
  for (const lap of [0, 1]) {
    p.s = pad.s - 5 + lap * L
    p.x = pad.x
    p.vx = 0
    p.v = 40
    p.boost = 0
    step(r, 20)
    assert.equal(r.boosts, lap + 1)
  }
}
{
  // Coasting after the flag brings rivals home without changing the player's time.
  const place = r.rank,
    time = r.p.done
  for (let i = 0; i < 600; i++) r.step(1 / 60, { gas: true, steer: 0, coast: true })
  assert.equal(r.p.done, time)
  assert.equal(r.rank, place)
  assert.deepEqual(
    r.results.map((o) => o.place),
    [1, 2, 3, 4, 5, 6, 7, 8],
  )
  assert.equal(r.results.filter((o) => o.player).length, 1)
}
