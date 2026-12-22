import { clamp } from './shared'
let ctx, master, motor, engine, sub, wind, filter, source
export let muted = false
export function unlock() {
  if (!window.AudioContext) return
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = muted ? 0 : 0.58
    master.connect(ctx.destination)
    motor = ctx.createGain()
    motor.gain.value = 0
    motor.connect(master)
    filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 670
    filter.Q.value = 1.6
    filter.connect(motor)
    engine = ctx.createOscillator()
    engine.type = 'sawtooth'
    engine.connect(filter)
    engine.start()
    sub = ctx.createOscillator()
    sub.type = 'triangle'
    sub.connect(filter)
    sub.start()
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    let d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    source = ctx.createBufferSource()
    source.buffer = buf
    source.loop = true
    source.start()
    wind = ctx.createGain()
    wind.gain.value = 0
    source.connect(wind)
    let lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 1080
    wind.connect(lp)
    lp.connect(master)
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
}
export function silence() {
  if (ctx) {
    motor.gain.setTargetAtTime(0, ctx.currentTime, 0.034)
    wind.gain.setTargetAtTime(0, ctx.currentTime, 0.04)
  }
}
export function mute() {
  muted = !muted
  if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.58, ctx.currentTime, 0.022)
}
export const gear = (v) => Math.min(6, 1 + Math.floor(Math.max(0, v - 6) / 9.3))
export const rev = (v) => clamp((v - (gear(v) - 1) * 9.3) / 15.4, 0, 1.15)
export function sound(r, gas, near) {
  if (!ctx) return
  const now = ctx.currentTime,
    speed = r.v,
    throttle = gas ? 1 : 0
  const f =
    46 + speed * 0.79 + (gas ? 84 : 55) * rev(speed) + throttle * 30 + r.boost * 7 + Math.sin(now * 30) * 1.3
  engine.frequency.setTargetAtTime(f, now, 0.057)
  sub.frequency.setTargetAtTime(f * 0.496, now, 0.047)
  filter.frequency.setTargetAtTime(155 + f * 3.1 + throttle * 180, now, 0.05)
  motor.gain.setTargetAtTime(0.052 + 0.058 * throttle + near * 0.009, now, 0.095)
  wind.gain.setTargetAtTime(speed * 0.00195 + (r.boost > 0 ? 0.108 : 0), now, 0.093)
}
function note(a, b, time = 0.14, vol = 0.16, type = 'sine', delay = 0) {
  if (!ctx || muted) return
  const now = ctx.currentTime + delay,
    amp = ctx.createGain(),
    o = ctx.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(a, now)
  o.frequency.exponentialRampToValueAtTime(b, now + time)
  amp.gain.setValueAtTime(0, now)
  amp.gain.linearRampToValueAtTime(vol, now + 0.012)
  amp.gain.exponentialRampToValueAtTime(0.0001, now + time)
  o.connect(amp)
  amp.connect(master)
  o.start(now)
  o.stop(now + time + 0.01)
}
export function fx(k) {
  switch (k) {
    case 'select':
      note(475, 800, 0.08, 0.105)
      break
    case 'start':
      note(180, 720, 0.26, 0.23, 'triangle')
      break
    case 'count':
      note(450, 450, 0.27, 0.25, 'triangle')
      break
    case 'go':
      note(905, 905, 0.52, 0.33, 'triangle')
      break
    case 'pickup':
    case 'block':
      note(740, 780, 0.14, 0.21)
      note(1100, 1320, 0.21, 0.17, 'sine', 0.07)
      break
    case 'hit':
    case 'bump':
    case 'scrape':
      note(155, 30, k === 'hit' ? 0.4 : 0.18, 0.3, 'sawtooth')
      note(85, 33, 0.32, 0.32, 'triangle')
      break
    case 'fire':
      note(720, 100, 0.32, 0.21, 'triangle')
      break
    case 'pass':
      note(620, 930, 0.12, 0.12)
      break
    case 'boost':
      note(95, 930, 0.5, 0.13, 'sawtooth')
      break
    case 'lap':
    case 'end':
      ;[523, 659, 784, 1047].forEach((a, i) => note(a, a, 0.43, 0.2, 'triangle', i * 0.102))
      break
  }
}
