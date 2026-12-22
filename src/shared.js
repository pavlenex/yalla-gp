import * as T from 'three'
export { teams } from './companies.js'
export const $ = (s) => document.getElementById(s),
  ico = (n) => '<svg class="ic"><use href="#' + n + '"/></svg>',
  clamp = (n, a, b) => Math.max(a, Math.min(n, b)),
  mix = (a, b, t) => a + (b - a) * t,
  mod = (a, b) => ((a % b) + b) % b,
  pi = Math.PI,
  TAU = 2 * pi
export const lapCount = 3,
  V = T.Vector3,
  track = new T.CatmullRomCurve3(
    [
      [0, 0],
      [0, -142],
      [55, -238],
      [193, -303],
      [362, -322],
      [435, -245],
      [402, -160],
      [238, -122],
      [230, -39],
      [293, 41],
      [445, 100],
      [455, 204],
      [388, 256],
      [243, 245],
      [82, 172],
      [0, 106],
    ].map(([x, z]) => new V(x, 0, z)),
    true,
  )
track.arcLengthDivisions = 3600
export const L = track.getLength(),
  finish = lapCount * L,
  W = 9.6
const n = 4000,
  points = []
for (let i = 0; i < n; i++) {
  let p = track.getPointAt(i / n)
  p.y = 2 + 2.6 * Math.sin((i / n) * TAU * 2) + 1.4 * Math.cos((i / n) * TAU * 4)
  points.push(p)
}
export function center(s) {
  const i = (mod(s, L) * n) / L,
    j = Math.floor(i) % n
  return points[j].clone().lerp(points[(j + 1) % n], i % 1)
}
export const dir = (s) =>
    center(s + 1.6)
      .sub(center(s - 1.6))
      .normalize(),
  right = (f) => new V(-f.z, 0, f.x).normalize()
export function at(s, x = 0, h = 0) {
  const p = center(s)
  if (x) p.addScaledVector(right(dir(s)), x)
  p.y += h
  return p
}
export function curve(s) {
  let f = dir(s - 8),
    g = dir(s + 8)
  return (f.x * g.z - f.z * g.x) / 16
}
export function orient(g, s, x = 0, h = 0) {
  let f = dir(s)
  g.position.copy(at(s, x, h))
  g.rotation.set(Math.asin(f.y), Math.atan2(-f.x, -f.z), 0, 'YXZ')
  return g
}
export function circuit(hud = false) {
  const point = (p) => [-p.z * 0.96, p.x * 0.8],
    pts = Array.from({ length: 350 }, (_, i) =>
      point(center((i * L) / 350))
        .map((n) => n.toFixed(1))
        .join(','),
    ).join(' ')
  return (
    '<svg viewBox="-278 -38 605 452"><polygon points="' +
    pts +
    '" fill="none" stroke="#03122590" stroke-linejoin="round" stroke-width="' +
    (hud ? 31 : 41) +
    '"/><polygon points="' +
    pts +
    '" fill="none" stroke="#ffffffed" stroke-linejoin="round" stroke-width="' +
    (hud ? 13 : 24) +
    '"/>' +
    '<g aria-label="Start and finish" role="img">' +
    '<path d="M0 10V-80" stroke="#031225" stroke-width="15"/>' +
    '<path d="M0 10V-80" stroke="white" stroke-width="7"/>' +
    '<rect x="0" y="-80" width="64" height="48" stroke="#031225" stroke-width="6" fill="white"/>' +
    '<path fill="#031225" d="M0-80h16v16H0zM32-80h16v16H32zM16-64h16v16H16zM48-64h16v16H48zM0-48h16v16H0zM32-48h16v16H32z"/></g>' +
    (hud
      ? Array.from(
          { length: 8 },
          (_, i) =>
            '<circle id="dot' +
            (7 - i) +
            '" r="' +
            (i === 7 ? 24 : 16) +
            '" stroke="' +
            (i === 7 ? 'white' : '#031125') +
            '" stroke-width="' +
            (i === 7 ? 8 : 4) +
            '"/>',
        ).join('')
      : '') +
    '</svg>'
  )
}
export function mulberry(a) {
  return () => {
    let t = (a += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
