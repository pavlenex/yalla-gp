import { L, W, finish, lapCount, curve, mod, clamp, mix, teams } from './shared.js'
export const inventory = {
  sauce: { name: 'Hot sauce', desc: 'Seeks a rider', color: '#ff4833' },
  falafel: { name: 'Falafel', desc: 'Triple throw', color: '#ffc042' },
  oil: { name: 'Fryer oil', desc: 'Drop behind', color: '#c2a0ff' },
  coffee: { name: 'Espresso', desc: 'Speed boost', color: '#35f4ff' },
  shield: { name: 'Foil shield', desc: 'Block hits', color: '#74ffab' },
}
export const obstacles = []
const place = (type, s, x, r) => obstacles.push({ type, s, x, r, timer: 0 })
for (const [i, s] of [63, 333, 527, 783, 995, 1234, 1490, 1720, 1911].entries()) {
  for (const x of i === 0 ? [-7.6, -4.1, -0.6, 2.9, 6.4] : i % 2 ? [0, -5, 5] : [-6.7, -2.2, 2.2, 6.7])
    place('box', s, x, i === 0 ? 1.77 : 1.55)
}
for (const [s, ...xs] of [
  [115, -2.3, 5],
  [266, 5],
  [412, -4, 3],
  [636, 4],
  [730, -5],
  [880, 2.3],
  [1060, -4, 4],
  [1175, -1],
  [1310, 5],
  [1420, -4],
  [1590, -5, 1.5],
  [1800, 5],
  [1963, -4.5, 2.6],
])
  for (let x of xs) place('pad', s, x, 1.82)
for (const [s, x] of [
  [183, 0],
  [298, -5],
  [465, 5],
  [581, -1],
  [664, -5],
  [822, 4],
  [940, -2],
  [1117, 3],
  [1279, -4],
  [1377, 0],
  [1548, 5],
  [1668, -2],
  [1861, 1],
]) {
  place('barrier', s, x, 1.67)
  for (let i = 1; i <= 3; i++) place('cone', s - i * 3.4, x + (x > 0 ? 1 : -1) * i * 0.54, 0.64)
}
for (const [s, x] of [
  [230, 4],
  [360, 1.8],
  [504, -4],
  [766, 3],
  [907, -6],
  [1017, 0],
  [1145, -5],
  [1355, 5],
  [1514, -2],
  [1617, 4],
  [1758, -4],
  [1931, 0],
])
  place('slick', s, x, 1.46)
const ACE = 15
const gap = (s, t) => mod(t - s + L / 2, L) - L / 2
// Use the nearest pass of the box so a rider on another lap has an independent set.
const boxLap = (box, s) => Math.round((s - box.s) / L)
export function boxAvailable(box, s) {
  const lap = boxLap(box, s)
  return lap >= 0 && lap < lapCount && !box.taken[lap]
}
const reduce = (e, k, dt) => (e[k] = Math.max(0, e[k] - dt))
export class Race {
  constructor(team, event = () => {}) {
    this.event = event
    this.time = 0
    this.nextLap = 1
    this.lastLap = 0
    this.splits = []
    this.finished = false
    this.hits = 0
    this.boxes = 0
    this.boosts = 0
    this.riders = Array.from({ length: 8 }, (_, i) => ({
      id: i,
      team: (team + i) % teams.length,
      s: Math.floor(i / 2) * 6.8 + (i % 2) * 2.5,
      x: i % 2 ? 2.2 : -2.2,
      v: 0,
      vx: 0,
      lean: 0,
      boost: 0,
      spin: 0,
      immune: 0,
      shield: 0,
      wall: 0,
      slip: 0,
      bump: 0,
      item: null,
      clock: 0,
      steer: 0,
      next: 0,
      target: 0,
      think: 0,
      skill: [0, 0.93, 0.87, 1, 0.95, 0.9, 0.97, 1.02][i],
      last: null,
      lastBox: null,
      done: 0,
    }))
    this.p = this.riders[0]
    this.fields = obstacles.map((o) => (o.type === 'box' ? { ...o, taken: [] } : { ...o }))
    this.shots = []
    this.order = [...this.riders].reverse()
  }
  get rank() {
    return this.order.indexOf(this.p) + 1
  }
  hit(r, power, reason, from = null) {
    if (r.done || r.immune > 0) return
    if (r.shield > 0) {
      r.shield = 0
      r.immune = 1.35
      this.event('block', r)
      return
    }
    r.boost = 0
    r.immune = 2.2
    r.v *= 1 - power
    r.spin = power > 0.3 ? 0.62 : 0.25
    r.slip = power > 0.3 ? 1.1 : 0.4
    r.vx += r.x > 0 ? -4 : 4
    if (from === this.p) this.hits++
    this.event('hit', r, { reason, from, power })
  }
  nearest(r, max = 170) {
    let low = max,
      hit = null
    for (let b of this.riders) {
      if (b === r || b.done) continue
      let ds = gap(r.s, b.s)
      if (
        ds > 0 &&
        ds < low &&
        b.immune < 0.35 &&
        (ds > Math.abs(b.x - r.x) * 1.5 || Math.abs(b.x - r.x) < 1.6)
      ) {
        low = ds
        hit = b
      }
    }
    return hit
  }
  award(r) {
    const pool =
      this.order[0] === r
        ? ['oil', 'oil', 'shield', 'coffee', 'oil', 'shield', 'falafel']
        : ['sauce', 'falafel', 'sauce', 'shield', 'coffee', 'oil', 'falafel', 'coffee', 'sauce']
    let kind = pool[Math.floor(Math.random() * pool.length)]
    if (r === this.p) {
      if (!this.boxes) kind = 'sauce'
      if (this.boxes === 1) kind = 'falafel'
      this.boxes++
    }
    r.item = kind
    r.clock = 1 + Math.random() * 1.7
    this.event('pickup', r, kind)
  }
  fire(r = this.p) {
    if (!r.item || r.spin > 0 || r.done || this.finished) return
    const k = r.item
    r.item = null
    if (k === 'coffee') r.boost = 2.55
    if (k === 'shield') r.shield = 7
    if (k === 'oil') this.shots.push({ s: r.s - 2.8, x: r.x, v: 0, t: 0, life: 14, k, owner: r })
    if (k === 'sauce' || k === 'falafel') {
      let target = this.nearest(r, 200)
      let reverse = !target
      if (reverse) {
        target = this.riders
          .filter((b) => b !== r && !b.done && gap(b.s, r.s) > 0)
          .sort((a, b) => gap(a.s, r.s) - gap(b.s, r.s))[0]
        if (!target) reverse = false
      }
      for (let a of k === 'falafel' ? [-1, 0, 1] : [0]) {
        let steer = target
          ? clamp(
              (target.x - r.x) * ((reverse ? 65 : 52) / Math.max(15, Math.abs(gap(r.s, target.s)))),
              -13,
              13,
            )
          : 0
        this.shots.push({
          s: r.s + (reverse ? -1.4 : 1.4),
          x: r.x,
          t: 0,
          v: reverse ? -41 : Math.max(84, r.v + 52),
          vx: steer + a * 7.5,
          life: k === 'sauce' ? 4.2 : 2.6,
          owner: r,
          k,
          target,
          reverse,
        })
      }
    }
    this.event('fire', r, k)
  }
  ai(r, dt, c) {
    if ((r.think -= dt) <= 0) {
      r.think = 0.13 + Math.random() * 0.15
      let target = c * 245 + 3.1 * Math.sin(r.s * 0.014 + r.id * 4)
      let best = 1e6
      const nearby = this.fields.filter((o) => {
        const d = gap(r.s, o.s)
        return d >= -1 && d <= 54 && o.timer <= 1 && (o.type !== 'box' || boxAvailable(o, r.s))
      })
      for (let x = -7; x <= 7; x += 0.875) {
        let cost = Math.abs(x - target) * 0.39 + Math.abs(x - r.x) * 0.54
        for (const o of nearby) {
          if (Math.abs(x - o.x) > o.r + 0.32) continue
          const d = gap(r.s, o.s)
          const f = 1 - Math.max(0, d - 23) / 48
          if (o.type === 'box') {
            if (!r.item) cost -= 4.2 * f
          } else if (o.type === 'pad') cost -= 5.9 * f
          else cost += (o.type === 'cone' ? 2 : 10) * f
        }
        for (let b of this.riders)
          if (b !== r && Math.abs(x - b.x) < 1.5 && gap(r.s, b.s) > -2 && gap(r.s, b.s) < 10) cost += 3.8
        if (cost < best) {
          best = cost
          r.target = x
        }
      }
    }
    if (r.item && (r.clock -= dt) <= 0) this.fire(r)
    return clamp((r.target - r.x) * 0.48 + c * r.v * r.v * 0.023, -0.94, 0.94)
  }
  // Finishing order. Riders still on track show the distance they have left.
  get results() {
    return this.order.map((r, i) => ({
      place: i + 1,
      team: r.team,
      player: r === this.p,
      time: r.done,
      left: r.done ? 0 : finish - r.s,
    }))
  }
  // After the player finishes, input.coast keeps the field moving for the finish shot.
  step(dt, input) {
    if (this.finished && !input.coast) return
    this.time += dt
    for (let item of this.fields) if (item.timer > 0) reduce(item, 'timer', dt)
    const p = this.p
    let pickups
    for (const r of this.riders) {
      let player = r === p
      for (let k of ['boost', 'spin', 'immune', 'shield', 'wall', 'bump', 'slip'])
        if (r[k] > 0) reduce(r, k, dt)
      let cv = curve(r.s + 5),
        turn = Math.abs(cv),
        bend = Math.max(turn, Math.abs(curve(r.s + 24)))
      let steer = player ? input.steer : this.ai(r, dt, cv)
      if (r.spin > 0.1) steer *= 0.25
      const boost = r.boost > 0,
        brake = player && input.brake,
        go = !player || input.gas
      let max = 56 - Math.min(11, turn * 430)
      const draft = this.riders.some(
        (b) => r !== b && Math.abs(b.x - r.x) < 1.6 && gap(r.s, b.s) > 2 && gap(r.s, b.s) < 15,
      )
      r.draft = draft && r.v > 25
      if (r.done) {
        max = 22
        steer = -r.x * 0.2
      } else if (!player) {
        let diff = p.s - r.s
        let pull = clamp(diff * 0.065, -6.8, 7.2)
        if (this.time < 5) pull *= 0.45
        if (finish - p.s < 250) pull *= 0.25
        // The three strongest rivals keep pace with a player who breaks away.
        if (diff > 30 && r.skill > 0.96) pull = Math.min(ACE, diff * 0.24)
        max = (53.65 - Math.min(13, bend * 580)) * r.skill + pull
      }
      if (boost) max += player ? 17 : 12
      else if (r.draft) max += 2.6
      let accel = boost ? 27 : (player ? 16.8 : 13.9 * r.skill + 1.5) - r.v * 0.167
      if (r.spin > 0) accel = 0
      if (brake) r.v = Math.max(0, r.v - 24 * dt)
      else if (go) r.v = r.v < max ? Math.min(max, r.v + accel * dt) : Math.max(max, r.v - 12 * dt)
      else r.v = Math.max(0, r.v - (5 + r.v * 0.068) * dt)
      const drive = Math.min(r.v * 0.53, 12.6)
      const force = clamp(cv * r.v * r.v * (boost ? 0.165 : 0.258), -11, 11)
      r.steer = mix(r.steer, steer, 1 - Math.exp(-dt * 9.5))
      r.vx = mix(r.vx, drive * r.steer - force, 1 - Math.exp(-dt * (r.slip > 0 ? 3.2 : 7.8)))
      const prevX = r.x
      r.x += r.vx * dt
      const edge = W - 0.57
      if (Math.abs(r.x) > edge) {
        r.x = Math.sign(r.x) * edge
        r.vx = -Math.sign(r.x) * 2.5
        if (!r.wall && r.v > 12) {
          r.wall = 0.76
          r.v *= 0.86
          this.event('scrape', r)
        }
        r.v = Math.max(0, r.v - dt * 14)
      }
      r.lean = mix(
        r.lean,
        clamp((r.steer * 0.54 + cv * r.v * r.v * 0.012) * Math.min(1, r.v / 13), -0.94, 0.94),
        1 - Math.exp(-dt * 7),
      )
      const prev = r.s
      r.s += Math.max(0, r.v * dt * (1 + clamp(r.x * cv, -0.12, 0.12) - 0.02 * Math.abs(r.steer)))
      if (r.done) continue
      if (r.s >= finish) {
        r.done = this.time - (r.s - finish) / Math.max(1, r.v)
        if (player) {
          this.finished = true
          this.splits.push(r.done - this.lastLap)
        }
        continue
      }
      if (player && r.s >= this.nextLap * L) {
        this.nextLap++
        this.splits.push(this.time - this.lastLap)
        this.lastLap = this.time
        this.event('lap', r, this.nextLap)
      }
      for (let o of this.fields) {
        if (o.timer > 0 || Math.abs(r.x - o.x) > o.r) continue
        let d = gap(r.s, o.s)
        if (d > (o.type === 'pad' ? 3 : 0.62) || d < (o.type === 'pad' ? -3 : -0.7) - (r.s - prev)) continue
        if (o.type === 'pad') {
          // One boost per pass. The same pad works again on the next lap.
          if (r.last === null || Math.abs(r.s - r.last) > 20) {
            r.last = r.s
            r.boost = 1.68
            if (player) this.boosts++
            this.event('boost', r)
          }
        } else if (o.type === 'box') {
          if (r.item || !boxAvailable(o, r.s)) continue
          const lap = boxLap(o, r.s)
          if (r.lastBox === o.s + lap * L) continue
          // Compare when each rider entered the box, even within a single physics tick.
          const travel = r.s - prev
          const forward = travel ? 1 + (d - 0.62) / travel : 0
          const side = Math.abs(prevX - o.x) - o.r
          const at = Math.max(forward, side > 0 ? side / Math.abs(r.x - prevX) : 0)
          if (!pickups) pickups = []
          pickups.push({ r, o, lap, at })
        } else if (o.type === 'cone') {
          this.hit(r, 0.19, 'Traffic cone')
          o.timer = 3
        } else if (o.type === 'slick') this.hit(r, 0.34, 'Oil slick')
        else this.hit(r, 0.48, 'Barrier')
      }
    }
    if (pickups) {
      pickups.sort((a, b) => a.at - b.at)
      for (const { r, o, lap } of pickups) {
        if (r.item || o.taken[lap]) continue
        o.taken[lap] = true
        r.lastBox = o.s + lap * L
        this.award(r)
      }
    }
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < i; j++) {
        let a = this.riders[i],
          b = this.riders[j],
          dx = b.x - a.x,
          dist = gap(a.s, b.s)
        if (a.done || b.done || Math.abs(dx) > 1.12 || Math.abs(dist) > 2.05) continue
        let push = (dx >= 0 ? 1 : -1) * (1.13 - Math.abs(dx)) * 0.5
        a.x -= push
        b.x += push
        if (!a.bump && !b.bump) {
          a.bump = b.bump = 0.44
          a.vx -= Math.sign(push) * 3.2
          b.vx += Math.sign(push) * 3.2
          if (!!a.boost !== !!b.boost) this.hit(a.boost ? b : a, 0.24, 'Boost bash', a.boost ? a : b)
          else {
            let rear = dist > 0 ? a : b
            rear.v *= 0.96
            if (b === p) this.event('bump', p)
          }
        }
      }
    for (let m of this.shots) {
      m.t += dt
      m.life -= dt
      let old = m.s
      m.s += m.v * dt
      if (m.k === 'sauce' && m.target) {
        let rate = m.owner === p ? 23 : 12
        m.x += clamp((m.target.x - m.x) * dt * (m.owner === p ? 15 : 9), -dt * rate, dt * rate)
      } else if (m.k === 'falafel') {
        m.x += m.vx * dt
        if (Math.abs(m.x) > W - 0.3) {
          m.vx *= -1
          m.x = clamp(m.x, -W + 0.31, W - 0.31)
        }
      }
      for (let r of this.riders) {
        if (r === m.owner || r.done || r.immune > 0 || Math.abs(m.x - r.x) > (m.k === 'oil' ? 1.87 : 1.29))
          continue
        let d = gap(m.s, r.s)
        if (Math.abs(d) < 1.65 || (Math.sign(gap(old, r.s)) !== Math.sign(d) && Math.abs(d) < 5)) {
          this.hit(r, m.k === 'falafel' ? 0.31 : 0.42, inventory[m.k].name, m.owner)
          m.life = 0
          break
        }
      }
    }
    this.shots = this.shots.filter((m) => m.life > 0)
    this.order.sort((a, b) => (a.done && b.done ? a.done - b.done : b.s - a.s))
  }
}
