import * as T from 'three'
import { orient } from './shared'
const PUFFS = 90,
  MARKS = 320
// Tyre smoke is one Points draw. Skid marks are one instanced draw in a ring buffer.
export class Tyres {
  constructor(scene) {
    this.puffs = []
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(PUFFS * 3), 3))
    geo.setAttribute('look', new T.BufferAttribute(new Float32Array(PUFFS * 2), 2))
    this.smoke = new T.Points(
      geo,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { height: { value: 720 } },
        vertexShader:
          'attribute vec2 look;varying float a;uniform float height;void main(){a=look.y;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=min(look.x*height/max(.5,-p.z),height*.5);gl_Position=projectionMatrix*p;}',
        fragmentShader:
          'varying float a;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(.8,.71,.67,a*smoothstep(1.,.1,r));}',
      }),
    )
    this.smoke.frustumCulled = false
    this.smoke.renderOrder = 5
    const mark = new T.PlaneGeometry(0.17, 0.95).rotateX(-Math.PI / 2)
    this.marks = new T.InstancedMesh(
      mark,
      new T.MeshBasicMaterial({
        color: 0x07070b,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      MARKS,
    )
    this.marks.frustumCulled = false
    this.dummy = new T.Object3D()
    scene.add(this.smoke, this.marks)
    this.reset()
  }
  reset() {
    this.puffs.length = 0
    this.next = 0
    this.marks.count = 0
    this.trail = new Map()
    this.update(0)
  }
  puff(pos, size, alpha, drift = 0.5) {
    if (this.puffs.length >= PUFFS) this.puffs.shift()
    const spread = () => (Math.random() - 0.5) * drift
    this.puffs.push({
      p: pos.clone(),
      x: spread(),
      y: 0.35 + Math.random() * 0.5,
      z: spread(),
      t: 0,
      life: 0.55 + Math.random() * 0.45,
      size,
      alpha,
    })
  }
  skid(r) {
    if (r.s - (this.trail.get(r.id) ?? -9) < 0.8) return
    this.trail.set(r.id, r.s)
    orient(this.dummy, r.s - 0.8, r.x, 0.03)
    this.dummy.updateMatrix()
    this.marks.setMatrixAt(this.next, this.dummy.matrix)
    this.marks.instanceMatrix.needsUpdate = true
    this.next = (this.next + 1) % MARKS
    this.marks.count = Math.min(MARKS, Math.max(this.marks.count, this.next || MARKS))
  }
  update(dt) {
    const { position, look } = this.smoke.geometry.attributes
    this.puffs = this.puffs.filter((a) => (a.t += dt) < a.life)
    this.puffs.forEach((a, i) => {
      a.p.x += a.x * dt
      a.p.y += a.y * dt
      a.p.z += a.z * dt
      const k = a.t / a.life
      position.setXYZ(i, a.p.x, a.p.y, a.p.z)
      look.setXY(i, a.size * (0.5 + k * 1.9), a.alpha * (1 - k) * Math.min(1, k * 8))
    })
    this.smoke.geometry.setDrawRange(0, this.puffs.length)
    this.smoke.visible = this.puffs.length > 0
    if (this.smoke.visible) position.needsUpdate = look.needsUpdate = true
  }
}
