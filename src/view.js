import * as T from 'three'
import { V, dir, center, at, orient, right, curve, pi, TAU, L, W, mod, mix, clamp, $, teams } from './shared'
import {
  box,
  group,
  gloss,
  light,
  mesh,
  bake,
  flat,
  plane,
  rod,
  texture,
  cylinder,
  oval,
  shadow,
  halo,
  motorcycle,
  mat,
  reflect,
} from './models'
import { city } from './city'
import { inventory, boxAvailable } from './race'
import { nextQuality } from './quality.js'
import { Post } from './post'
import { Tyres } from './effects'
const pool = {}
function prefab(type) {
  if (pool[type]) return pool[type].clone()
  let g = group()
  if (type === 'box') {
    const tex = texture(256, 256, (c, w, h) => {
      const bg = c.createLinearGradient(0, 0, 85, 256)
      bg.addColorStop(0, '#ffd322')
      bg.addColorStop(1, '#ff6303')
      c.fillStyle = bg
      c.fillRect(0, 0, w, h)
      c.strokeStyle = '#fff9ce'
      c.lineWidth = 11
      c.strokeRect(6, 6, 244, 244)
      c.fillStyle = '#ffed8d'
      c.fillRect(0, 29, 256, 7)
      c.fillRect(103, 3, 50, 45)
      c.fillRect(105, 219, 46, 34)
      c.fillStyle = '#4b1f0a'
      c.font = '900 179px Wide'
      c.textAlign = 'center'
      c.fillText('?', 128, 197)
      c.fillStyle = '#fff'
      c.fillText('?', 128, 189)
    })
    let face = flat(tex)
    box(g, light(0xffcf38), 0, 0, 0, 1.31, 1.31, 1.31, 0.1)
    for (let i = 0; i < 4; i++) {
      let f = group(g)
      f.rotation.y = (i * pi) / 2
      plane(f, face, 0, 0, 0.659, 1.26, 1.26)
    }
    box(g, light(0xfff8b5), 0, 0.671, 0, 0.24, 0.022, 1.29)
    bake(g)
    halo(g, 0, 0, 0, 3.8, 0xff9b00, 0.56)
  } else if (type === 'pad') {
    let pad = texture(256, 512, (c, w, h) => {
      const f = c.createLinearGradient(0, 0, 256, 0)
      ;['#31fcff', '#0382bc', '#084584', '#0382bc', '#31fcff'].forEach((a, i) => f.addColorStop(i / 4, a))
      c.fillStyle = f
      c.fillRect(0, 0, w, h)
      c.fillStyle = 'white'
      for (let y of [26, 186, 346]) {
        c.beginPath()
        c.moveTo(20, y + 85)
        c.lineTo(128, y)
        c.lineTo(236, y + 85)
        c.lineTo(236, y + 152)
        c.lineTo(128, y + 67)
        c.lineTo(20, y + 152)
        c.fill()
      }
      c.fillRect(5, 0, 7, h)
      c.fillRect(w - 12, 0, 7, h)
    })
    plane(g, flat(pad), 0, 0.052, 0, 3.5, 7).rotation.x = -pi / 2
    for (let a of [-1, 1]) {
      box(g, light(0x10eaff), a * 1.76, 0.05, 0, 0.102, 0.126, 7)
      halo(g, a * 1.75, 0.14, -2, 2, 0x24e6ff, 0.7)
    }
  } else if (type === 'barrier') {
    let pattern = flat(
      texture(512, 128, (c, w, h) => {
        c.fillStyle = '#fffbec'
        c.fillRect(0, 0, w, h)
        c.fillStyle = '#ed2605'
        c.transform(1, 0, -0.58, 1, 0, 0)
        for (let i = 0; i <= 6; i++) c.fillRect(i * 100, 0, 51, h)
      }),
    )
    box(g, 0xce250b, 0, 0.56, 0, 2.77, 1.12, 0.8, 0.099)
    plane(g, pattern, 0, 0.62, 0.406, 2.72, 0.69)
    for (let a of [-1, 1]) {
      box(g, 0x261d25, a * 1, 0.1, 0, 0.52, 0.2, 1.06)
      box(g, light(0xffb814), a * 1, 1.19, 0, 0.19, 0.175, 0.19, 0.04)
    }
    bake(g)
    shadow(g, 0, 0, 5, 2)
  } else if (type === 'cone') {
    box(g, 0x221f24, 0, 0.056, 0, 0.64, 0.111, 0.64, 0.033)
    cylinder(g, 0xff4c08, 0, 0.49, 0, 0.065, 0.3, 0.87)
    cylinder(g, 0xfff5dc, 0, 0.58, 0, 0.13, 0.181, 0.166)
    bake(g)
    shadow(g, 0, 0, 1.4, 1.1)
  } else if (type === 'slick' || type === 'oil') {
    let oil = texture(256, 256, (c) => {
      const grad = c.createLinearGradient(34, 8, 183, 181)
      ;['#190f29', '#272057', '#8c52bd', '#31265a', '#141220', '#0b0d1d'].forEach((v, i) =>
        grad.addColorStop(i / 5, v),
      )
      c.fillStyle = grad
      c.beginPath()
      for (let i = 0; i <= 128; i++) {
        let a = (i * TAU) / 128,
          r = 102 + Math.sin(7 * a) * 11 + Math.sin(5 * a + 0.6) * 8
        c.lineTo(128 + r * Math.cos(a), 128 + r * Math.sin(a))
      }
      c.closePath()
      c.fill()
      c.strokeStyle = '#bba0e6'
      c.lineWidth = 3
      c.stroke()
      c.fillStyle = '#fff7'
      c.beginPath()
      c.ellipse(82, 84, 38, 5, -0.4, 0, TAU)
      c.fill()
    })
    plane(g, flat(oil, { alphaTest: 0.5 }), 0, 0.043, 0, 3.95, 4.7).rotation.x = -pi / 2
  } else if (type === 'sauce') {
    cylinder(g, gloss(0xfe1804), 0, 0, 0, 0.14, 0.17, 0.51)
    cylinder(g, light(0xffdf3e), 0, 0.023, 0, 0.166, 0.183, 0.22)
    cylinder(g, 0xff2800, 0, 0.31, 0, 0.061, 0.14, 0.14)
    cylinder(g, 0x064823, 0, 0.421, 0, 0.037, 0.082, 0.14)
    bake(g)
    halo(g, 0, 0, 0, 1.5, 0xff2900, 0.82)
  } else {
    oval(g, 0xc07619, 0, 0, 0, 0.212, 0.233, 0.237)
    for (let i = 0; i < 18; i++)
      oval(
        g,
        i % 2 ? 0xa05c20 : 0x72812b,
        Math.sin(2 * i) * 0.16,
        Math.cos(2 * i) * 0.16,
        Math.sin(i) * 0.143,
        0.058,
        0.068,
        0.07,
      )
    bake(g)
    halo(g, 0, 0, 0, 1.16, 0xffaf29, 0.62)
  }
  pool[type] = g
  return g.clone()
}
export class View {
  constructor() {
    this.renderer = new T.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.scene = new T.Scene()
    this.camera = new T.PerspectiveCamera(54, innerWidth / innerHeight, 0.065, 1250)
    $('world').appendChild(this.renderer.domElement)
    this.post = new Post(this.renderer)
    // Phones start with the direct path. A weak GPU drops to it before losing resolution.
    this.glow = !matchMedia('(pointer: coarse)').matches
    this.tyres = new Tyres(this.scene)
    this.orbit = 0
    this.dynamic = group(this.scene)
    this.sparks = []
    this.dust = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial(), 220)
    this.particle = new T.Object3D()
    this.dust.setColorAt(0, new T.Color(0xffffff))
    this.dust.frustumCulled = false
    this.scene.add(this.dust)
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)')
    this.quality = 1
    this.sampling = 0
    this.frames = 0
    this.cappedFrames = 0
    this.trial = 0
    this.tried = false
    this.resize()
    this.active = []
    this.x = 0
    this.jolt = 0
  }
  // Capture the skyline once for paint, chrome and tower glass.
  mirror() {
    const target = new T.WebGLCubeRenderTarget(256, {
      type: T.HalfFloatType,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    })
    const eye = new T.CubeCamera(0.5, 1200, target)
    eye.position.copy(at(690, 0, 3))
    this.sky.position.copy(eye.position)
    this.scene.add(eye)
    eye.update(this.renderer, this.scene)
    this.scene.remove(eye)
    reflect(target.texture)
    for (const m of this.scene.userData.glass)
      Object.assign(m, {
        envMap: target.texture,
        combine: T.MixOperation,
        reflectivity: 0.13,
        needsUpdate: true,
      })
  }
  // Compile for the output that will be used, so the first frame does not stall.
  async compile() {
    const { renderer, scene, camera } = this
    renderer.setRenderTarget(this.glow ? this.post.frame : null)
    if (renderer.extensions?.has('KHR_parallel_shader_compile')) {
      const ready = renderer.compileAsync(scene, camera)
      renderer.setRenderTarget(null)
      await Promise.race([ready, new Promise((resolve) => setTimeout(resolve, 2500))])
    } else {
      renderer.compile(scene, camera)
      renderer.setRenderTarget(null)
      await new Promise(requestAnimationFrame)
    }
  }
  // Try the direct path once before cutting resolution. Restore the glow if dropping it gained nothing.
  adapt(fps, steady30) {
    if (this.trial) {
      const gained = fps > this.trial * 1.08
      this.trial = 0
      if (!gained) {
        this.glow = true
        this.resize()
        return
      }
    }
    if (this.glow && !this.tried && fps < 48) {
      this.tried = true
      this.trial = fps
      this.glow = false
      return
    }
    const next = nextQuality(this.quality, fps, steady30)
    if (next !== this.quality) {
      this.quality = next
      this.resize()
    }
  }
  async reset(race) {
    if (!this.sky) {
      this.sky = await city(this.scene)
      this.mirror()
    }
    this.trial = 0
    this.tried = false
    this.sampling = 0
    this.frames = 0
    this.cappedFrames = 0
    this.orbit = 0
    this.tyres.reset()
    // Body meshes are cached by team. Dispose only race-specific effects.
    for (const b of this.bikes || []) {
      b.shield.geometry.dispose()
      b.shield.material.dispose()
      b.tail.material.dispose()
      b.flame.traverse((node) => {
        if (node.isSprite) node.material.dispose()
        else if (node.isMesh) node.geometry.dispose()
      })
    }
    const lines = $('lines')
    lines.getContext('2d').clearRect(0, 0, lines.width, lines.height)
    this.dynamic.clear()
    this.sparks = []
    this.race = race
    this.active = []
    this.hasLines = false
    this.bikes = race.riders.map((r) => {
      const b = motorcycle(r.team)
      this.dynamic.add(b.g)
      return b
    })
    this.objects = race.fields.map((o) => {
      let g = orient(group(this.dynamic), o.s, o.x),
        m = prefab(o.type)
      if (o.type === 'box') shadow(g, 0, 0, 2.8, 2.6)
      g.add(m)
      return { g, m }
    })
    this.x = race.p.x
    this.jolt = 0
    this.roll = 0
    this.zoom = 0
    this.t = 0
  }
  resize() {
    let w = innerWidth,
      h = innerHeight
    this.camera.aspect = w / h
    const ratio = Math.min(window.devicePixelRatio, 1.65, Math.sqrt(2000000 / (w * h))) * this.quality
    // Resize the WebGL buffer once. A quality change leaves the HUD canvas alone.
    this.renderer.setDrawingBufferSize(w, h, ratio)
    if (this.glow) this.post.resize()
    this.tyres.smoke.material.uniforms.height.value = h * ratio
    const c = $('lines')
    if (c.width !== w || c.height !== h) {
      c.width = w
      c.height = h
      this.hasLines = false
    }
  }
  burst(pos, color, n = 18, force = 1) {
    for (let i = 0; i < n; i++) {
      const v = new V(Math.random() - 0.5, Math.random() * 0.75, Math.random() - 0.5).multiplyScalar(
        8 * force,
      )
      this.sparks.push({
        p: pos.clone(),
        v,
        t: 0,
        life: 0.27 + Math.random() * 0.42,
        col: new T.Color(i % 4 ? color : 0xffffff),
      })
    }
    if (this.sparks.length > 215) this.sparks.splice(0, this.sparks.length - 215)
  }
  confetti(pos) {
    for (let i = 0; i < 5 && this.sparks.length < 215; i++)
      this.sparks.push({
        p: pos
          .clone()
          .add(new V((Math.random() - 0.5) * 5, 2.6 + Math.random() * 1.6, (Math.random() - 0.5) * 5)),
        v: new V((Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3),
        t: 0,
        life: 1.2 + Math.random(),
        paper: true,
        col: new T.Color(teams[Math.floor(Math.random() * teams.length)].color),
      })
  }
  // Smoke and rubber appear when a tyre slides, brakes hard or launches.
  tread(r, dt, braking) {
    const launch = this.race.time > 0 && this.race.time < 1.1 && r.v > 0.5
    const slide = (r.slip > 0 || r.spin > 0) && r.v > 9
    if (!launch && !slide && !(braking && r.v > 14)) return
    this.tyres.skid(r)
    if (Math.random() < dt * (launch ? 46 : 34))
      this.tyres.puff(at(r.s - 0.9, r.x + (Math.random() - 0.5) * 0.3, 0.2), launch ? 0.8 : 0.62, 0.34, 1.2)
  }
  event(k, r, d) {
    if (k === 'pickup' || k === 'hit' || k === 'scrape' || k === 'block' || k === 'bump' || k === 'boost') {
      const col = {
        pickup: 0xffab0a,
        hit: 0xff4512,
        scrape: 0xffce42,
        block: 0x49ff94,
        bump: 0xffac20,
        boost: 0x11ffff,
      }[k]
      this.burst(at(r.s, r.x, 0.65), col, k === 'hit' ? 36 : 18)
      if (!this.reduced.matches && r.id === 0 && (k === 'hit' || k === 'scrape' || k === 'bump'))
        this.jolt = k === 'hit' ? 0.15 : 0.057
    }
  }
  updateFx(dt, p) {
    const o = this.particle
    this.sparks = this.sparks.filter((a) => a.t < a.life)
    this.sparks.forEach((a, i) => {
      a.t += dt
      a.v.y -= (a.paper ? 2.4 : 12) * dt
      if (a.paper) a.v.multiplyScalar(1 - 1.1 * dt)
      a.p.addScaledVector(a.v, dt)
      let sz = a.paper ? 0.07 * Math.min(1, (a.life - a.t) * 3) : 0.062 * (1 - a.t / a.life)
      o.position.copy(a.p)
      o.rotation.set(a.t * 5, a.t * 12, i * 1.52)
      o.scale.set(sz, sz * 3, sz)
      o.updateMatrix()
      this.dust.setMatrixAt(i, o.matrix)
      this.dust.setColorAt(i, a.col)
    })
    this.dust.count = this.sparks.length
    this.dust.visible = this.dust.count > 0
    if (this.dust.visible) {
      this.dust.instanceMatrix.needsUpdate = true
      this.dust.instanceColor.needsUpdate = true
    }
    let c = $('lines'),
      ctx = c.getContext('2d'),
      w = c.width,
      h = c.height
    if (this.zoom > 0.04 || this.hasLines) {
      ctx.clearRect(0, 0, w, h)
      this.hasLines = this.zoom > 0.04
      if (this.hasLines) {
        ctx.lineWidth = 1.6
        ctx.strokeStyle = 'rgba(194,248,255,' + 0.52 * this.zoom + ')'
        ctx.beginPath()
        for (let i = 0; i < 64; i++) {
          let a = i * 2.4,
            x = w * 0.5 * Math.sin(a),
            y = h * 0.5 * Math.cos(a),
            s = 0.73 + mod(i * 2.362 + this.t * 1.8, 0.77)
          ctx.moveTo(w * 0.5 + x * s, h * 0.44 + y * s)
          ctx.lineTo(w * 0.5 + x * (s + 0.18), h * 0.44 + y * (s + 0.18))
        }
        ctx.stroke()
      }
    }
  }
  render(dt, input) {
    this.t += dt
    if (dt > 0) {
      this.sampling += dt
      this.frames++
      if (Math.abs(dt - 1 / 30) < 0.003) this.cappedFrames++
      if (this.sampling > 2.5) {
        this.adapt(this.frames / this.sampling, this.cappedFrames >= this.frames * 0.9)
        this.cappedFrames = 0
        this.frames = 0
        this.sampling = 0
      }
    }
    const race = this.race,
      p = race.p,
      time = this.t
    const near = (s) => {
      let d = mod(s - p.s + L / 2, L) - L / 2
      return d > -11 && d < 265
    }
    race.riders.forEach((r, i) => {
      const { g, lean, shield, flame, tail, low, detail, reflection } = this.bikes[i]
      const distance = mod(r.s - p.s + L / 2, L) - L / 2
      g.visible = distance > -11 && distance < 265
      if (!g.visible) return
      // Hysteresis prevents flicker as a rival hovers near the detail boundary.
      const detailRange = this.quality < 0.9 ? 18 : 28
      low.visible = distance > detailRange + (low.visible ? -2 : 3)
      detail.visible = !low.visible
      reflection.visible = r.boost > 0 && detail.visible
      tail.visible = detail.visible
      orient(g, r.s, r.x, 0.018)
      lean.rotation.z = -r.lean * 0.86 + (r.slip > 0 ? Math.sin(r.slip * 21) * 0.19 : 0)
      lean.rotation.y = -r.vx * 0.016 + (r.spin > 0 ? Math.sin(r.spin * 10) * 0.39 : 0)
      lean.position.y = 0.118 * (1 - Math.cos(lean.rotation.z)) + 0.004 * Math.sin(56 * time + i)
      shield.visible = r.shield > 0
      shield.rotation.y = time
      flame.visible = r.boost > 0
      flame.scale.z = 1 + 0.088 * Math.sin(65 * time)
      const braking = i === 0 && !!input?.brake
      tail.material.opacity = braking ? 1 : r.boost ? 0.29 : 0.59
      tail.scale.setScalar(braking ? 1.15 : 0.69)
      tail.scale.y = braking ? 0.62 : 0.35
      if (dt && distance < 70) this.tread(r, dt, braking)
    })
    race.fields.forEach((f, i) => {
      const { g, m } = this.objects[i]
      const d = mod(f.s - p.s + L / 2, L) - L / 2
      g.visible =
        f.timer <= 0 &&
        d > -11 &&
        d < (this.quality < 0.9 ? 185 : 245) &&
        (f.type !== 'box' || boxAvailable(f, p.s))
      if (g.visible && f.type === 'box') {
        m.position.y = 1.16 + Math.sin(3.2 * time + f.x) * 0.135
        m.rotation.y = time * 1.46 + f.x * 0.12
        m.rotation.z = 0.09 * Math.sin(time * 2.4)
      }
    })
    for (let m of this.active) if (m.life <= 0) this.dynamic.remove(m.obj)
    for (let m of race.shots) {
      if (!m.obj) {
        m.obj = prefab(m.k)
        this.dynamic.add(m.obj)
      }
      m.obj.visible = near(m.s)
      if (!m.obj.visible) continue
      orient(m.obj, m.s, m.x, m.k === 'oil' ? 0 : 1.04 + Math.abs(Math.sin(m.t * 6.4)) * 0.5)
      if (m.k !== 'oil') {
        m.obj.rotation.z = m.t * 11
        m.obj.rotation.x = m.t * 6
        this.burst(m.obj.position, inventory[m.k].color, 2, 0.17)
      }
    }
    this.active = race.shots
    const cam = this.camera,
      portrait = clamp(1.34 - cam.aspect, 0, 1)
    this.zoom = mix(this.zoom, p.boost > 0 && !this.reduced.matches ? 1 : 0, 1 - Math.exp(-dt * 7))
    const zoom = this.zoom
    this.x = mix(this.x, p.x, 1 - Math.exp(-dt * 10))
    this.roll = mix(this.roll, this.reduced.matches ? 0 : p.lean, 1 - Math.exp(-dt * 6))
    this.jolt = Math.max(0, this.jolt - dt * 0.42)
    const pace = this.reduced.matches ? 0 : clamp(p.v / 56, 0, 1)
    let distance = 5.44 + portrait * 1.45 + zoom * 0.44 - pace * 0.15
    let camPos = at(p.s - distance, this.x, 2.62 + portrait * 0.45 + zoom * 0.15 - 0.17 * pace)
    let look = at(p.s + 11, p.x * 0.8 + this.x * 0.2 + p.vx * 0.099, 0.16)
    if (this.orbit) {
      // Opening sweep and finish shot: circle the rider, then settle behind.
      const a = this.orbit,
        swing = Math.min(1, a / 0.7),
        reach = distance + a * 0.75
      camPos = at(
        p.s - Math.cos(a) * reach,
        this.x + Math.sin(a) * Math.min(reach, 6.4),
        camPos.y - at(p.s - distance).y - swing * 0.35 + Math.sin(a) * 0.5,
      )
      look.lerp(at(p.s + 0.4, p.x, 0.95), swing)
    }
    camPos.x += this.jolt * (Math.random() - 0.5)
    camPos.y += this.jolt * (Math.random() - 0.5) + Math.sin(time * 81) * pace * 0.006
    cam.position.copy(camPos)
    cam.lookAt(look)
    cam.rotateZ(-this.roll * 0.084)
    cam.fov = 52 + portrait * 14 + pace * 6.4 + zoom * 7
    cam.updateProjectionMatrix()
    this.scene.userData.ripples.offset.set(time * 0.006, time * 0.011)
    const sun = this.scene.userData.sun
    sun.target.position.copy(at(p.s + 14))
    sun.position.copy(sun.target.position).add(new V(55, 56, -61))
    this.sky.position.copy(cam.position)
    this.tyres.update(dt)
    this.updateFx(dt, p)
    if (this.glow) this.post.render(this.scene, cam, this.reduced.matches ? 0 : zoom)
    else this.renderer.render(this.scene, cam)
  }
}
