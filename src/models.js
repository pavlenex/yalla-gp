import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { V, teams, pi, TAU } from './shared'
export const group = (parent, x = 0, y = 0, z = 0) => {
  let g = new T.Group()
  g.position.set(x, y, z)
  parent?.add(g)
  return g
}
export function texture(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')
  draw(c, w, h)
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
const paints = new Map(),
  types = new Map()
export function mat(color, style = 'matte') {
  if (color?.isMaterial) return color
  const id = color + style
  if (!paints.has(id)) {
    const m =
      style === 'light'
        ? new T.MeshBasicMaterial({ color })
        : new T.MeshPhongMaterial({
            color,
            specular: style === 'metal' ? 0xbbcada : style === 'gloss' ? 0x777777 : 0x151519,
            shininess: style === 'metal' ? 72 : style === 'gloss' ? 38 : 9,
          })
    m.userData.kind = style
    paints.set(id, m)
  }
  return paints.get(id)
}
// Paint and chrome reflect one capture of the city, strongest at glancing angles.
let surroundings
function polish(m, kind) {
  const strength = { metal: 0.6, gloss: 0.3 }[kind]
  if (!strength || !surroundings) return
  m.envMap = surroundings
  m.combine = T.MixOperation
  m.reflectivity = strength
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <envmap_fragment>',
      T.ShaderChunk.envmap_fragment.replaceAll(
        'specularStrength * reflectivity',
        'specularStrength * reflectivity * (.2 + .8 * pow(1. - saturate(dot(normalize(vViewPosition), normal)), 2.5))',
      ),
    )
  }
  m.needsUpdate = true
}
export function reflect(texture) {
  surroundings = texture
  for (const [kind, m] of types) polish(m, kind)
}
export const light = (c) => mat(c, 'light'),
  metal = (c) => mat(c, 'metal'),
  gloss = (c) => mat(c, 'gloss')
export function flat(map, options = {}) {
  return new T.MeshBasicMaterial({ map, ...options })
}
export function mesh(g, geo, m, x = 0, y = 0, z = 0) {
  const obj = new T.Mesh(geo, mat(m))
  obj.position.set(x, y, z)
  g.add(obj)
  return obj
}
const unitBox = new T.BoxGeometry(),
  unitBall = new T.SphereGeometry(1, 16, 10),
  planeGeo = new T.PlaneGeometry()
export const box = (g, m, x, y, z, w, h, d, r = 0) => {
  let b = mesh(g, r ? new RoundedBoxGeometry(w, h, d, 1, r) : unitBox, m, x, y, z)
  if (!r) b.scale.set(w, h, d)
  return b
}
export const oval = (g, m, x, y, z, w, h, d) => {
  let b = mesh(g, unitBall, m, x, y, z)
  b.scale.set(w, h, d)
  return b
}
export const plane = (g, m, x, y, z, w, h) => {
  let b = mesh(g, planeGeo, m, x, y, z)
  b.scale.set(w, h, 1)
  return b
}
export function cylinder(g, m, x, y, z, rt, rb, h, n = 12) {
  return mesh(g, new T.CylinderGeometry(rt, rb, h, n), m, x, y, z)
}
export function rod(g, m, a, b, r, r2 = r, n = 10) {
  a = new V(...a)
  b = new V(...b)
  const o = cylinder(g, m, 0, 0, 0, r2, r, a.distanceTo(b), n)
  o.position.lerpVectors(a, b, 0.5)
  o.quaternion.setFromUnitVectors(new V(0, 1, 0), b.sub(a).normalize())
  return o
}
// Merge the rigid components of each model into a small set of indexed draw calls.
export function bake(root, paintsToSwap) {
  root.updateWorldMatrix(true, true)
  const inv = root.matrixWorld.clone().invert(),
    matrix = new T.Matrix4(),
    normal = new T.Matrix3(),
    v = new V(),
    parts = new Map()
  root.traverse((o) => {
    if (!o.isMesh) return
    let m = o.material,
      key = m.userData.kind || m
    if (!parts.has(key)) parts.set(key, { p: [], n: [], u: [], c: [], i: [] })
    const part = parts.get(key)
    let { p, n, u, c, i } = part
    const { position, normal: norm, uv } = o.geometry.attributes,
      idx = o.geometry.index,
      base = p.length / 3
    if (paintsToSwap?.has(m)) (part.paintRanges ??= []).push([base, base + position.count])
    matrix.multiplyMatrices(inv, o.matrixWorld)
    normal.getNormalMatrix(matrix)
    for (let j = 0; j < position.count; j++) {
      v.fromBufferAttribute(position, j).applyMatrix4(matrix)
      p.push(v.x, v.y, v.z)
      if (norm) {
        v.fromBufferAttribute(norm, j).applyNormalMatrix(normal)
        n.push(v.x, v.y, v.z)
      }
      if (typeof key === 'string') c.push(m.color.r, m.color.g, m.color.b)
      else if (uv) u.push(uv.getX(j), uv.getY(j))
    }
    if (idx) {
      for (let j of idx.array) i.push(base + j)
    } else for (let j = 0; j < position.count; j++) i.push(base + j)
  })
  root.clear()
  for (let [key, a] of parts) {
    let g = new T.BufferGeometry(),
      m = key
    if (typeof key === 'string') {
      if (!types.has(key)) {
        let q = mat(0xffffff, key).clone()
        q.vertexColors = true
        q.userData = {}
        polish(q, key)
        types.set(key, q)
      }
      m = types.get(key)
    }
    for (let [k, d, size] of [
      ['position', a.p, 3],
      ['normal', a.n, 3],
      ['color', a.c, 3],
      ['uv', a.u, 2],
    ])
      if (d.length) g.setAttribute(k, new T.Float32BufferAttribute(d, size))
    g.setIndex(a.i)
    if (a.paintRanges) g.userData.paintRanges = a.paintRanges
    mesh(root, g, m)
  }
  return root
}
export function glowTex(c1, c2) {
  return texture(128, 128, (c) => {
    const f = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    f.addColorStop(0, c1)
    f.addColorStop(0.4, c2)
    f.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = f
    c.fillRect(0, 0, 128, 128)
  })
}
export const shadowMat = flat(glowTex('rgba(7,8,17,.93)', 'rgba(10,9,16,.72)'), {
  transparent: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
})
export function shadow(g, x, z, w, d, y = 0.026) {
  let m = plane(g, shadowMat, x, y, z, w, d)
  m.rotation.x = -pi / 2
  return m
}
export function halo(g, x, y, z, size, color, opacity = 0.7) {
  const m = new T.SpriteMaterial({
    map: shine,
    color,
    transparent: true,
    opacity,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  let a = new T.Sprite(m)
  a.position.set(x, y, z)
  a.scale.set(size, size, 1)
  g.add(a)
  return a
}
const shine = glowTex('#fff', 'rgba(255,255,255,.32)')
function decal(t) {
  let base = teams[t]
  return flat(
    texture(512, 320, (c, w, h) => {
      c.fillStyle = t === 2 ? '#11152b' : '#fff'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = t === 1 || t === 4 ? '900 101px Body' : '1000 135px Brand'
      c.fillText(base.logo, 256, 158, 473)
      if (t === 2) {
        c.font = '900 48px Body'
        c.fillText('food', 338, 226)
      }
      for (let i = 0; i < 5; i++) {
        c.fillStyle = 'rgba(255,255,255,.88)'
        c.fillRect(14 + i * 25, 281, 18, 12)
        c.fillRect(382 + i * 25, 281, 18, 12)
      }
    }),
    { alphaTest: 0.4 },
  )
}
const charcoal = 0x141522,
  rubber = 0x11111a,
  white = 0xfaf7ef,
  graphite = metal(0x303141),
  silver = metal(0xbac0c9),
  black = 0x080a13
function wheel(g, z, w, col) {
  const y = 0.354
  let pts = [
    [0.23, -0.81],
    [0.25, -0.98],
    [0.31, -1],
    [0.337, -0.76],
    [0.353, -0.39],
    [0.355, 0],
    [0.353, 0.39],
    [0.337, 0.76],
    [0.31, 1],
    [0.25, 0.98],
    [0.23, 0.81],
  ].map(([r, x]) => new T.Vector2(r, x * w))
  mesh(g, new T.LatheGeometry(pts, 40), rubber, 0, y, z).rotation.z = pi / 2
  for (let side of [-1, 1]) {
    let x = side * w * 0.84
    for (let [r, thick, c] of [
      [0.23, 0.023, graphite],
      [0.247, 0.007, col],
      [0.192, 0.009, silver],
    ]) {
      mesh(g, new T.TorusGeometry(r, thick, 5, 28), c, x, y, z).rotation.y = pi / 2
    }
    for (let i = 0; i < 6; i++)
      rod(
        g,
        graphite,
        [x * 0.48, y, z],
        [x, y + 0.226 * Math.cos((i * pi) / 3), z + 0.226 * Math.sin((i * pi) / 3)],
        0.029,
        0.015,
        6,
      )
    cylinder(g, silver, side * (w + 0.012), y, z, 0.138, 0.138, 0.018, 28).rotation.z = pi / 2
    cylinder(g, graphite, side * (w + 0.023), y, z, 0.088, 0.088, 0.016, 24).rotation.z = pi / 2
  }
  cylinder(g, silver, 0, y, z, 0.046, 0.046, w * 2 + 0.18).rotation.z = pi / 2
}
function numberPlate(t) {
  return flat(
    texture(192, 82, (c) => {
      c.fillStyle = '#efece7'
      c.fillRect(0, 0, 192, 82)
      c.fillStyle = '#131422'
      c.textAlign = 'center'
      c.font = '800 24px Body'
      c.fillText('YALLA GP', 96, 25)
      c.font = '900 48px Body'
      c.fillText('DXB 0' + (t + 1), 96, 71)
    }),
  )
}
// Every delivery bike uses the same chassis. Share positions, normals and
// indices across the grid. Only paint, delivery logos and plates vary.
let template
function repaint(t) {
  const bike = template.bike.clone()
  const color = new T.Color(teams[t].color)
  for (const part of bike.children) {
    if (part.material === template.logo) part.material = decal(t)
    if (part.material === template.plate) part.material = numberPlate(t)
    const source = part.geometry
    if (!source.userData.paintRanges) continue
    const geometry = new T.BufferGeometry()
    geometry.setIndex(source.index)
    geometry.setAttribute('position', source.attributes.position)
    geometry.setAttribute('normal', source.attributes.normal)
    const paint = source.attributes.color.clone()
    for (const [from, to] of source.userData.paintRanges)
      for (let i = from; i < to; i++) paint.setXYZ(i, color.r, color.g, color.b)
    geometry.setAttribute('color', paint)
    part.geometry = geometry
  }
  return bike
}
const cache = {}
function model(t) {
  if (cache[t]) return cache[t]
  if (template) return (cache[t] = repaint(t))
  const g = group(),
    team = teams[t],
    col = gloss(team.color),
    cloth = team.color
  const gold = metal(0xee9917)
  wheel(g, 0.795, 0.142, col)
  wheel(g, -0.83, 0.099, col)
  // Engine, spine and fuel tank
  box(g, graphite, 0, 0.49, -0.02, 0.52, 0.57, 0.79, 0.13)
  box(g, col, 0, 0.32, -0.2, 0.6, 0.28, 0.8, 0.075).rotation.x = 0.12
  oval(g, col, 0, 0.88, -0.28, 0.327, 0.265, 0.47)
  oval(g, black, 0, 0.837, 0.228, 0.296, 0.117, 0.458)
  box(g, graphite, 0, 0.73, 0.445, 0.425, 0.153, 0.8, 0.05).rotation.x = -0.25
  box(g, col, 0, 0.855, 0.649, 0.514, 0.14, 0.53, 0.06).rotation.x = -0.12
  oval(g, col, 0, 0.827, -0.871, 0.35, 0.29, 0.315)
  oval(g, gloss(charcoal), 0, 1.023, -0.882, 0.269, 0.298, 0.191).rotation.x = 0.48
  for (let a of [-1, 1]) {
    rod(g, graphite, [a * 0.21, 0.48, -0.1], [a * 0.18, 0.36, 0.83], 0.092, 0.047)
    rod(g, silver, [a * 0.23, 0.49, 0.05], [a * 0.203, 0.36, 0.836], 0.03)
    rod(g, gold, [a * 0.138, 0.36, -0.84], [a * 0.138, 1.04, -0.575], 0.045, 0.04)
    rod(g, graphite, [a * 0.13, 0.36, -0.85], [a * 0.13, 0.56, -0.77], 0.055)
    rod(g, black, [a * 0.23, 1, -0.55], [a * 0.43, 1.04, -0.54], 0.035)
    rod(g, black, [a * 0.31, 1.0, -0.8], [a * 0.53, 1.2, -0.77], 0.019)
    oval(g, graphite, a * 0.534, 1.21, -0.74, 0.095, 0.051, 0.041)
    oval(g, silver, a * 0.53, 1.21, -0.71, 0.077, 0.037, 0.018)
    box(g, col, a * 0.26, 0.7, -0.495, 0.19, 0.52, 0.57, 0.07).rotation.x = -0.19
    box(g, graphite, a * 0.353, 0.685, -0.487, 0.034, 0.18, 0.38, 0.015).rotation.x = 0.23
    box(g, light(0xe4f6ff), a * 0.19, 0.882, -1.088, 0.26, 0.061, 0.062, 0.025).rotation.z = a * 0.18
    rod(g, graphite, [a * 0.19, 0.77, 0.5], [a * 0.27, 0.79, 0.9], 0.038)
    // Twin carbon exhausts
    rod(g, silver, [a * 0.24, 0.27, 0.12], [a * 0.31, 0.4, 0.55], 0.045, 0.055)
    rod(g, graphite, [a * 0.31, 0.4, 0.46], [a * 0.334, 0.634, 0.993], 0.082, 0.107, 16)
    for (let j of [0.57, 0.91, 0.98])
      rod(
        g,
        silver,
        [a * 0.33, 0.63 + (j - 0.99) * 0.45, j],
        [a * 0.33, 0.635 + (j - 0.97) * 0.45, j + 0.02],
        0.1,
        0.1,
        18,
      )
    rod(g, black, [a * 0.33, 0.638, 0.986], [a * 0.33, 0.653, 1.013], 0.078, 0.078, 16)
    box(g, light(0xff1431), a * 0.116, 0.817, 0.954, 0.235, 0.061, 0.054, 0.021).rotation.z = a * 0.21
    box(g, light(0xffb49a), a * 0.116, 0.819, 0.984, 0.208, 0.016, 0.005).rotation.z = a * 0.21
    box(g, light(0xff8a15), a * 0.282, 0.821, 0.885, 0.076, 0.034, 0.046, 0.012)
    // Rider's boots, legs, gloves, forearms and elbow armour
    const hip = [a * 0.162, 0.988, 0.214],
      knee = [a * 0.345, 0.744, -0.174],
      foot = [a * 0.302, 0.359, 0.244]
    rod(g, charcoal, hip, knee, 0.15, 0.113, 16)
    oval(g, charcoal, ...knee, 0.122, 0.122, 0.16)
    rod(g, black, knee, foot, 0.105, 0.087, 16)
    rod(g, cloth, [a * 0.35, 0.7, -0.134], [a * 0.324, 0.59, 0.0], 0.109, 0.091)
    oval(g, col, a * 0.421, 0.738, -0.13, 0.052, 0.09, 0.118)
    oval(g, black, ...foot, 0.104, 0.104, 0.196)
    box(g, graphite, a * 0.318, 0.32, 0.205, 0.157, 0.111, 0.298, 0.042)
    box(g, white, a * 0.32, 0.4, 0.405, 0.088, 0.032, 0.016)
    const sh = [a * 0.238, 1.399, -0.175],
      el = [a * 0.47, 1.157, 0.002],
      hand = [a * 0.417, 1.046, -0.509]
    rod(g, cloth, sh, el, 0.115, 0.096, 16)
    oval(g, col, ...sh, 0.133, 0.125, 0.14)
    rod(g, charcoal, el, hand, 0.095, 0.073, 14)
    oval(g, charcoal, ...el, 0.104, 0.093, 0.1)
    rod(g, white, [a * 0.465, 1.16, -0.024], [a * 0.459, 1.155, -0.078], 0.098, 0.097, 12)
    oval(g, black, ...hand, 0.094, 0.084, 0.1)
    oval(g, col, a * 0.435, 1.095, -0.51, 0.075, 0.052, 0.074)
  }
  oval(g, charcoal, 0, 1.02, 0.18, 0.304, 0.207, 0.285)
  oval(g, gloss(cloth), 0, 1.243, -0.03, 0.319, 0.386, 0.239).rotation.x = -0.648
  oval(g, charcoal, 0, 1.277, 0.027, 0.206, 0.32, 0.213).rotation.x = -0.568
  oval(g, cloth, 0, 1.415, -0.134, 0.317, 0.14, 0.191)
  oval(g, charcoal, 0, 1.485, -0.223, 0.154, 0.156, 0.159)
  // Full-face helmet with racing stripes, lip, visor and vents
  const helmet = group(g, 0, 1.711, -0.3)
  helmet.rotation.x = -0.135
  oval(helmet, black, 0, -0.114, 0, 0.211, 0.116, 0.232)
  oval(helmet, col, 0, 0.008, 0, 0.226, 0.237, 0.255)
  oval(helmet, gloss(0x0b1628), 0, -0.025, -0.104, 0.233, 0.15, 0.216)
  box(helmet, graphite, 0, 0.06, 0.192, 0.367, 0.043, 0.132, 0.02).rotation.x = -0.12
  for (let a of [-1, 1]) {
    oval(helmet, silver, 0.218 * a, -0.025, -0.041, 0.014, 0.043, 0.043)
    for (let j = 0; j < 2; j++) {
      const x = (j ? 0.095 : 0.061) * a,
        rad = Math.sqrt(1 - (x / 0.226) ** 2)
      let path = Array.from({ length: 19 }, (_, i) => {
        let b = i * 0.16 - 0.428
        return new V(x, 0.009 + 0.237 * rad * Math.sin(b), 0.256 * rad * Math.cos(b))
      })
      mesh(
        helmet,
        new T.TubeGeometry(new T.CatmullRomCurve3(path), 19, j ? 0.009 : 0.019, 5, false),
        j ? white : charcoal,
      )
    }
    box(helmet, black, 0.133 * a, 0.097, 0.173, 0.076, 0.027, 0.044, 0.008).rotation.z = 0.22 * a
  }
  box(helmet, black, 0, -0.047, 0.25, 0.128, 0.045, 0.02, 0.009)
  box(helmet, white, 0, -0.047, 0.262, 0.074, 0.016, 0.003)
  // Rear carrier and insulated case
  box(g, black, 0, 0.955, 0.761, 0.683, 0.08, 0.56, 0.035)
  const bag = group(g, 0, 1.224, 0.761)
  box(bag, cloth, 0, 0, 0, 0.701, 0.503, 0.561, 0.044)
  for (let y of [-0.227, 0.162, 0.232]) box(bag, black, 0, y, 0, 0.718, 0.023, 0.572, 0.011)
  for (let a of [-1, 1]) {
    for (let b of [-1, 1]) box(bag, charcoal, 0.337 * a, 0, 0.263 * b, 0.034, 0.461, 0.037, 0.015)
    box(bag, charcoal, a * 0.225, 0.253, 0, 0.035, 0.012, 0.555)
    box(bag, black, a * 0.225, 0.198, 0.285, 0.054, 0.075, 0.02, 0.006)
    box(bag, silver, a * 0.225, 0.212, 0.296, 0.027, 0.029, 0.009)
    // Reflective lid piping and reinforced corner seams.
    box(bag, white, a * 0.265, 0.253, 0, 0.012, 0.008, 0.535)
    box(bag, graphite, a * 0.327, -0.02, 0.281, 0.022, 0.37, 0.017)
    box(bag, silver, a * 0.327, -0.173, 0.293, 0.021, 0.063, 0.01)
    box(bag, light(0xff4025), a * 0.246, -0.228, 0.288, 0.106, 0.017, 0.007)
  }
  let logo = decal(t)
  plane(bag, logo, 0, -0.032, 0.283, 0.61, 0.364)
  for (let a of [-1, 1]) plane(bag, logo, 0.352 * a, -0.035, 0, 0.51, 0.33).rotation.y = (a * pi) / 2
  const plate = numberPlate(t)
  plane(g, plate, 0, 0.706, 1.02, 0.235, 0.103).rotation.x = -0.17
  template = { bike: bake(g, new Set([col, mat(cloth)])), logo, plate }
  return (cache[t] = template.bike)
}
// Beyond the pack, model the rider silhouette and delivery case with one draw.
const distant = []
function distantModel(t) {
  if (distant[t]) return distant[t]
  const g = group(),
    color = teams[t].color
  for (const z of [-0.83, 0.795]) cylinder(g, rubber, 0, 0.354, z, 0.35, 0.35, 0.235, 10).rotation.z = pi / 2
  box(g, 0x303141, 0, 0.62, 0, 0.54, 0.52, 1.51)
  box(g, color, 0, 0.86, -0.51, 0.64, 0.4, 0.86)
  box(g, color, 0, 1.25, 0, 0.6, 0.53, 0.42).rotation.x = -0.58
  const head = mesh(g, new T.SphereGeometry(0.23, 8, 6), color, 0, 1.71, -0.3)
  head.scale.z = 1.09
  box(g, color, 0, 1.22, 0.76, 0.706, 0.5, 0.565)
  box(g, black, 0, 1.4, 0.76, 0.72, 0.035, 0.58)
  box(g, 0xff2640, 0, 0.826, 0.97, 0.45, 0.065, 0.03)
  for (const side of [-1, 1]) {
    rod(g, color, [0.25 * side, 1.4, -0.17], [0.48 * side, 1.15, 0.0], 0.115, 0.1, 6)
    rod(g, black, [0.46 * side, 1.15, 0], [0.4 * side, 1.04, -0.5], 0.1, 0.07, 6)
    rod(g, black, [0.18 * side, 0.98, 0.18], [0.33 * side, 0.42, 0.1], 0.13, 0.1, 6)
    rod(g, 0x697581, [0.26 * side, 0.35, 0.3], [0.33 * side, 0.64, 0.99], 0.064, 0.1, 6)
  }
  return (distant[t] = bake(g))
}
let contact
export function motorcycle(t) {
  const g = group(),
    lean = group(g)
  const detail = model(t).clone(),
    low = distantModel(t).clone()
  lean.add(detail, low)
  // Small trim, mirrors, decals and rim highlights have little visible shadow.
  for (const part of [...detail.children, ...low.children]) {
    part.castShadow = part.material === types.get('matte') || part.material === types.get('gloss')
  }
  if (!contact) {
    contact = group()
    shadow(contact, 0, 0, 1.72, 3.8)
    shadow(contact, 0, 0.8, 0.62, 1.32)
    shadow(contact, 0, -0.8, 0.52, 1.22)
    bake(contact)
  }
  g.add(contact.clone())
  const flame = group(lean)
  for (let a of [-1, 1]) {
    cylinder(flame, light(0x38afff), 0.33 * a, 0.647, 1.35, 0.007, 0.084, 0.75, 12).rotation.x = pi / 2
    cylinder(flame, light(0xddfeff), 0.33 * a, 0.647, 1.22, 0.014, 0.09, 0.43, 12).rotation.x = pi / 2
    halo(flame, 0.33 * a, 0.647, 1.23, 0.76, 0x1abfff, 0.9)
  }
  const tail = halo(lean, 0, 0.834, 1.027, 0.69, 0xff1537, 0.43)
  tail.scale.y = 0.35
  const shield = mesh(
    lean,
    new T.SphereGeometry(1, 24, 16),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      vertexShader:
        'varying float edge;void main(){vec4 p=modelViewMatrix*vec4(position,1.0);edge=pow(1.0-abs(dot(normalize(normalMatrix*normal),normalize(p.xyz))),3.0);gl_Position=projectionMatrix*p;}',
      fragmentShader: 'varying float edge;void main(){gl_FragColor=vec4(0.15,1.,.75,.026+edge*.60);}',
    }),
    0,
    0.98,
    0,
  )
  shield.scale.set(1.1, 1.14, 1.57)
  const reflection = plane(g, boostLight, 0, 0.032, 1.36, 2.45, 3.4)
  reflection.rotation.x = -pi / 2
  return { g, lean, shield, flame, tail, detail, low, reflection }
}
const boostLight = flat(glowTex('#86ffff', 'rgba(0,142,255,.52)'), {
  transparent: true,
  blending: T.AdditiveBlending,
  opacity: 0.6,
  depthWrite: false,
})
