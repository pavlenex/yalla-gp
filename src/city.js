import * as T from 'three'
import { V, dir, center, at, orient, right, curve, pi, TAU, L, W, mulberry, $ } from './shared'
import { box, group, gloss, light, mesh, bake, flat, plane, rod, texture, cylinder, oval } from './models'
const rand = mulberry(453),
  pick = (a) => a[Math.floor(rand() * a.length)]
function mapped(tex) {
  tex.wrapT = tex.wrapS = T.RepeatWrapping
  tex.anisotropy = 8
  return tex
}
function ribbon(parent, material, x1, x2, y1, y2, repeat = 1, s1 = 0, s2 = L, sub = 2.2) {
  let n = Math.ceil((s2 - s1) / sub),
    v = [],
    uv = [],
    idx = []
  for (let i = 0; i <= n; i++) {
    const s = s1 + ((s2 - s1) * i) / n
    v.push(...at(s, x1, y1).toArray(), ...at(s, x2, y2).toArray())
    uv.push(0, (repeat * i) / n, 1, (repeat * i) / n)
    if (i) {
      let j = 2 * i
      idx.push(j - 2, j - 1, j, j, j - 1, j + 1)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(v, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  let m = mesh(parent, geo, material)
  m.material.side = T.DoubleSide
  return m
}
function skybox() {
  const t = new T.Texture($('sky'))
  t.colorSpace = T.SRGBColorSpace
  t.needsUpdate = true
  const geo = new T.BufferGeometry(),
    v = [],
    uv = [],
    idx = []
  for (let i = 0; i <= 256; i++) {
    let a = (i / 256 - 0.25) * TAU + 0.14
    let u =
      i <= 128
        ? i / 128
        : i <= 161
          ? 1 - (i - 128) * 0.011
          : i <= 225
            ? 0.637 - (i - 161) * 0.005
            : ((256 - i) * 0.317) / 31
    for (let j = 0; j <= 1; j++) {
      v.push(Math.sin(a), j * 0.642 - 0.078, -Math.cos(a))
      uv.push(u, j)
    }
    if (i) {
      let j = i * 2
      idx.push(j - 2, j, j + 1, j + 1, j - 1, j - 2)
    }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(v, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  let sky = new T.Mesh(geo, flat(t, { fog: false, depthWrite: false, side: T.DoubleSide }))
  sky.scale.setScalar(850)
  sky.renderOrder = 10
  return sky
}
function asphalt() {
  let tex = texture(1024, 1024, (c, w, h) => {
    const data = c.createImageData(w, h)
    // Build the asphalt in scanline order without a million temporary arrays.
    const pixels = data.data,
      columns = new Float32Array(w)
    for (let x = 0; x < w; x++) {
      const lane = (x % 256) - 128
      const rubber = 7 * Math.exp(-(((Math.abs(lane) - 43) / 24) ** 2))
      const shoulder = 12 * Math.exp(-Math.min(x, w - x) / 49)
      columns[x] =
        67 +
        5 * Math.sin(x * 0.024) +
        rand() * 3 +
        (x % 242 < 3 ? -5 : 0) +
        2 * Math.sin(x * 0.052) -
        rubber -
        shoulder
    }
    for (let j = 0; j < pixels.length;) {
      for (let x = 0; x < w; x++) {
        const a = columns[x] + (rand() + rand() - 1) * 37
        pixels[j++] = a - 6
        pixels[j++] = a - 2
        pixels[j++] = a + 6
        pixels[j++] = 255
      }
    }
    c.putImageData(data, 0, 0)
    for (let i = 0; i < 1400; i++) {
      c.fillStyle = rand() < 0.5 ? '#1415241c' : '#f4dfce0c'
      c.fillRect(rand() * w, rand() * h, rand() * 2, rand() * 32)
    }
    // Short, feathered braking marks run parallel to the direction of travel.
    for (const [x, y, drift] of [
      [225, 210, -28],
      [836, 510, 35],
      [356, 112, 16],
      [603, 443, -42],
    ]) {
      const shade = c.createLinearGradient(0, y, 0, y + 456)
      shade.addColorStop(0, '#08081000')
      shade.addColorStop(0.57, '#08081052')
      shade.addColorStop(1, '#08081000')
      c.strokeStyle = shade
      for (const delta of [-3, 0, 3]) {
        c.lineWidth = 2.4
        c.beginPath()
        c.moveTo(x + delta, y)
        c.quadraticCurveTo(x + delta, y + 268, x + drift + delta, y + 456)
        c.stroke()
      }
    }
    c.fillStyle = '#ffcb48'
    c.fillRect(10, 0, 6, h)
    c.fillRect(w - 16, 0, 6, h)
    c.fillStyle = '#e3ded2'
    for (let x of [256, 512, 768])
      for (let i = 0; i < 3; i++) {
        c.fillRect(x - 4, (i * h) / 3, 8, 121)
        c.fillStyle = '#ffffff'
        c.fillRect(x - 2, (i * h) / 3 + 135, 4, 5)
        c.fillStyle = '#e3ded2'
      }
    for (let x of [44, 980]) c.fillRect(x, 0, 3, h)
  })
  return new T.MeshPhongMaterial({ map: mapped(tex), specular: 0x282121, shininess: 13 })
}
function makeRoad(world) {
  ribbon(world, asphalt(), -W, W, 0, 0, Math.round(L / 21)).receiveShadow = true
  const kerb = flat(
    mapped(
      texture(128, 256, (c) => {
        c.fillStyle = '#fff5df'
        c.fillRect(0, 0, 128, 256)
        c.fillStyle = '#e33331'
        c.fillRect(0, 0, 128, 128)
        c.fillStyle = '#30202250'
        for (let i = 0; i < 256; i += 16) c.fillRect(0, i, 128, 2)
      }),
    ),
  )
  let edge = flat(
    mapped(
      texture(128, 512, (c) => {
        c.fillStyle = '#b7ad9f'
        c.fillRect(0, 0, 128, 512)
        for (let x = 0; x < 128; x++) {
          c.fillStyle = 'rgba(20,21,30,' + 0.35 * Math.sin(x * 0.05) ** 2 + ')'
          c.fillRect(x, 0, 1, 512)
        }
        c.fillStyle = '#403c41'
        c.fillRect(0, 0, 128, 3)
        c.fillStyle = '#e1caac'
        c.fillRect(0, 3, 128, 3)
      }),
    ),
  )
  const base = new T.MeshLambertMaterial({ color: 0x354151 })
  for (let a of [-1, 1]) {
    ribbon(world, kerb, a * (W - 0.01), a * (W + 0.83), 0.016, 0.087, Math.round(L / 4.5))
    ribbon(world, base, a * (W + 0.83), a * (W + 7), 0.08, 0.04)
    ribbon(world, edge, a * (W + 0.79), a * (W + 1), 0.065, 1.04, Math.round(L / 5))
    ribbon(world, base, a * (W + 1), a * (W + 1.54), 1.04, 1.04)
    ribbon(world, base, a * (W + 0.83), a * (W + 0.83), 0, -9)
    ribbon(world, base, a * (W + 7), a * (W + 7), 0.04, -9)
  }
  const finish = texture(128, 1024, (c) => {
    c.fillStyle = '#151520'
    c.fillRect(0, 0, 128, 1024)
    c.fillStyle = '#eee'
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 32; j++) if ((i + j) % 2) c.fillRect(i * 32, j * 32, 32, 32)
    c.fillRect(0, 0, 5, 1024)
    c.fillRect(123, 0, 5, 1024)
  })
  let start = orient(group(world), 0)
  let line = plane(start, flat(finish), 0, 0.032, 0, 2.1, W * 2)
  line.rotation.set(-pi / 2, 0, pi / 2)
  for (let i = 0; i < 8; i++) {
    const g = orient(group(world), Math.floor(i / 2) * 6.8 + (i % 2) * 2.5, i % 2 ? 2.2 : -2.2)
    box(g, light(0xffffff), 0, 0.022, -1.34, 2.48, 0.01, 0.115)
    for (let a of [-1, 1]) box(g, light(0xffffff), a * 1.2, 0.022, -1.09, 0.08, 0.01, 0.51)
  }
}
function palmTree() {
  const leaf = flat(
    texture(512, 128, (c, w, h) => {
      c.fillStyle = '#53642a'
      c.fillRect(0, 62, 511, 4)
      for (let i = 0; i < 98; i++)
        for (let side of [-1, 1]) {
          let x = i * 4.77,
            r = 9 + 51 * Math.sin((i / 101) * pi) ** 0.66
          c.fillStyle = pick(['#243a22', '#475624', '#62652b', '#303b18', '#384920'])
          c.beginPath()
          c.moveTo(x, 64)
          c.lineTo(x + 12, 64)
          c.lineTo(x + 28 + rand() * 20, 64 + side * r * (0.84 + rand() * 0.16))
          c.closePath()
          c.fill()
        }
    }),
    { side: T.DoubleSide, alphaTest: 0.4 },
  )
  const g = group()
  cylinder(g, 0x6a4830, 0, 3.54, 0, 0.151, 0.32, 7.1, 8)
  for (let i = 0; i < 16; i++) {
    let angle = i * 2.4,
      len = 3 + rand() * 1.14,
      raise = 0.19 + i * 0.126
    const p = [],
      uv = [],
      idx = []
    for (let k = 0; k <= 7; k++) {
      let t = k / 7
      for (let sign of [-1, 1]) {
        p.push(t * len, 7.1 + t * raise * 3.1 - t * t * 4.1, sign * 0.55)
        uv.push(t, sign > 0 ? 1 : 0)
      }
      let j = k * 2
      if (k) idx.push(j - 2, j, j + 1, j + 1, j - 1, j - 2)
    }
    let geo = new T.BufferGeometry()
    geo.setIndex(idx)
    geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    mesh(g, geo, leaf).rotation.y = angle
  }
  return bake(g)
}
function makeFacades() {
  return Array.from({ length: 6 }, (_, i) => {
    const t = texture(256, 512, (c, w, h) => {
      const grad = c.createLinearGradient(0, 0, 220, 500)
      const palettes = [
        ['#346092', '#f7a168', '#2f4359'],
        ['#226184', '#8996a9', '#374255'],
        ['#213855', '#44718a', '#273848'],
        ['#c79070', '#ffcd8b', '#81555c'],
        ['#41788b', '#e9966a', '#275877'],
        ['#222d43', '#356388', '#343146'],
      ]
      palettes[i].forEach((v, j) => grad.addColorStop([0, 0.72, 1][j], v))
      c.fillStyle = grad
      c.fillRect(0, 0, w, h)
      for (let x = 0; x < w; x += 16)
        for (let y = 0; y < h; y += 12) {
          c.fillStyle =
            rand() < 0.071 ? pick(['#ffcc7b', '#f4be7899', '#ffefd7']) : 'rgba(1,10,33,' + rand() * 0.45 + ')'
          c.fillRect(x, y, 15, 10)
        }
      // Sunset glints on window corners and the lit crown of each tower.
      const reflection = c.createLinearGradient(0, 0, 256, 0)
      reflection.addColorStop(0, '#ffd9a660')
      reflection.addColorStop(0.12, '#ffc58614')
      reflection.addColorStop(0.67, '#09233c12')
      reflection.addColorStop(1, '#09162e71')
      c.fillStyle = reflection
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#ffe2a5'
      c.fillRect(0, 3, w, 2)
      c.fillStyle = i % 2 ? '#ead6ae88' : '#03101aab'
      for (let x = 0; x < 256; x += 32) c.fillRect(x, 0, i === 1 ? 4 : 1.75, h)
      for (let y = 0; y < 512; y += 12) c.fillRect(0, y, w, i === 4 ? 3 : 1.1)
      c.fillStyle = '#1b2435'
      for (let y = 0; y < 512; y += 132) c.fillRect(0, y, w, 4)
    })
    return new T.MeshLambertMaterial({ map: t })
  })
}
function gantry(world, s, text, arabic, number, finish = false) {
  const g = orient(group(world), s),
    steel = 0x455362
  for (let a of [-1, 1]) {
    box(g, steel, a * 11.05, 4, 0, 0.6, 8, 0.65)
    box(g, 0x0d1524, a * 11.05, 1, 0, 0.9, 2, 0.81)
    rod(g, steel, [a * 11, 4, 0], [a * 8, 6.45, 0], 0.125)
  }
  box(g, steel, 0, 7.38, 0, 22.9, 1.92, 0.48)
  let board = texture(2048, 200, (c, w, h) => {
    c.fillStyle = finish ? '#0c1827' : '#0a598c'
    c.fillRect(0, 0, w, h)
    c.fillStyle = 'white'
    if (finish) {
      for (let i = 0; i < 11; i++)
        for (let j = 0; j < 5; j++)
          if ((i + j) % 2) {
            c.fillRect(i * 40, j * 40, 40, 40)
            c.fillRect(w - 40 - i * 40, j * 40, 40, 40)
          }
      c.save()
      c.transform(1, 0, -0.22, 1, 20, 0)
      c.font = '900 134px Wide'
      c.textAlign = 'right'
      const split = w / 2 + (c.measureText('YALLA').width - c.measureText('GP').width) / 2
      c.fillText('YALLA', split - 13, 148)
      c.fillStyle = '#ff730d'
      c.textAlign = 'left'
      c.fillText('GP', split + 13, 148)
      c.restore()
    } else {
      c.strokeStyle = 'white'
      c.lineWidth = 6
      c.strokeRect(5, 5, w - 10, h - 10)
      for (let a of [200, 1848]) {
        c.beginPath()
        c.lineWidth = 16
        c.moveTo(a, 38)
        c.lineTo(a, 158)
        c.moveTo(a - 46, 105)
        c.lineTo(a, 158)
        c.lineTo(a + 46, 105)
        c.stroke()
      }
      c.textAlign = 'center'
      c.font = 'bold 86px Arial'
      c.fillText(arabic, 1024, 86)
      c.font = '700 92px Body'
      c.fillText(text, 1024, 179)
      c.fillStyle = '#23723f'
      c.fillRect(1490, 41, 170, 118)
      c.fillStyle = 'white'
      c.font = '800 61px Body'
      c.fillText(number, 1575, 123)
    }
  })
  plane(g, flat(board), 0, 7.4, 0.251, 22.9, 2.19)
  for (let a of [-1, 1])
    box(g, light(finish ? 0xff6500 : 0xc2eaff), 0, 7.4 + a * 1.13, 0.25, 22.9, 0.082, 0.09)
  if (finish) {
    box(g, 0x0e1420, 0, 5.97, 0, 4, 0.78, 0.26)
    for (let i = -2; i <= 2; i++)
      cylinder(g, light(0x74ffae), i * 0.71, 5.96, 0.14, 0.238, 0.238, 0.17, 18).rotation.x = pi / 2
  }
  bake(g)
}
export async function city(scene) {
  let lastFrame = performance.now()
  async function giveTimeToPaint() {
    if (performance.now() - lastFrame < 12) return
    await new Promise(requestAnimationFrame)
    lastFrame = performance.now()
  }
  scene.background = new T.Color(0x184d93)
  scene.fog = new T.FogExp2(0xeda683, 0.0043)
  let sky = skybox()
  scene.add(sky)
  let world = group(scene)
  scene.add(new T.HemisphereLight(0xfff8ff, 0xd1bbce, 1.6))
  let sun = new T.DirectionalLight(0xffdbac, 2.72)
  sun.position.set(44, 59, -62)
  scene.add(sun, sun.target)
  scene.userData.sun = sun
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -33, right: 33, bottom: -33, top: 33, near: 0.5, far: 187 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.029
  sun.shadow.bias = -0.0002
  let back = new T.DirectionalLight(0xc5deff, 0.79)
  back.position.set(-5, 5, 9)
  scene.add(back)
  await giveTimeToPaint()
  makeRoad(world)
  await giveTimeToPaint()
  const tide = mulberry(81)
  const ripples = mapped(
    texture(512, 512, (c, w, h) => {
      c.fillStyle = '#336981'
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 10000; i++) {
        c.fillStyle = ['#a2bbcc50', '#173e5554', '#ffcb8b4e', '#14254658'][i % 4]
        const x = tide() * 512,
          y = tide() * 512,
          width = tide() * 26 + 3
        c.fillRect(x, y, width, tide() * 3)
        if (x + width > 512) c.fillRect(x - 512, y, width, 2)
      }
    }),
  )
  ripples.repeat.set(28, 28)
  const water = new T.MeshPhongMaterial({
    color: 0xc2d5f1,
    map: ripples,
    specular: 0xfdb688,
    shininess: 22,
    fog: false,
  })
  water.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float distanceToWater = length(vViewPosition);
       float haze = smoothstep(25.,370.,distanceToWater);
       float ripple = diffuseColor.g - .17;
       vec3 skyGlow = mix(vec3(.123,.22,.295),vec3(.52,.338,.299),smoothstep(80.,660.,distanceToWater));
       outgoingLight=mix(outgoingLight,skyGlow*(1.+.34*ripple),haze*.91);
       #include <opaque_fragment>`,
    )
  }
  plane(world, water, 200, -4.5, -100, 2300, 2300).rotation.x = -pi / 2
  gantry(world, 0, '', '', '', true)
  gantry(world, 185, 'Downtown Dubai', 'وسط مدينة دبي', 'D71')
  gantry(world, 590, 'Business Bay', 'الخليج التجاري', 'E11')
  gantry(world, 1120, 'Dubai Canal', 'قناة دبي المائية', 'D69')
  gantry(world, 1580, 'Jumeirah', 'جميرا', 'D94')
  gantry(world, 1897, 'Burj Khalifa', 'برج خليفة', 'D71')
  scene.userData.ripples = ripples
  await giveTimeToPaint()
  let facades = (scene.userData.glass = makeFacades()),
    tree = palmTree()
  let adverts = Array.from({ length: 6 }, (_, i) =>
    flat(
      texture(768, 96, (c, w, h) => {
        c.fillStyle = ['#121b2c', '#ff6908', '#04bbb5', '#f51d77', '#ffe000', '#00a954'][i]
        c.fillRect(0, 0, w, h)
        c.fillStyle = i === 4 ? '#171830' : 'white'
        c.textAlign = 'center'
        c.font = '1000 67px Brand'
        for (let j of [192, 576])
          c.fillText(['YALLA GP', 'talabat', 'deliveroo', 'InstaShop', 'noon food', 'Careem'][i], j, 70)
      }),
    ),
  )
  const signs = [-1, 1].map((a) =>
    flat(
      texture(256, 128, (c) => {
        c.fillStyle = '#131b2b'
        c.fillRect(0, 0, 256, 128)
        c.fillStyle = '#ffb016'
        c.translate(128, 64)
        c.scale(a, 1)
        for (let i = -1; i <= 1; i++) {
          c.save()
          c.translate(i * 84, 0)
          c.beginPath()
          c.moveTo(-38, -51)
          c.lineTo(1, -51)
          c.lineTo(39, 0)
          c.lineTo(1, 51)
          c.lineTo(-38, 51)
          c.lineTo(0, 0)
          c.fill()
          c.restore()
        }
      }),
    ),
  )
  // Group street furniture by distance to keep the number of submitted meshes low.
  for (let k = 0; k < 20; k++) {
    await giveTimeToPaint()
    const section = group(world),
      palmLoc = []
    for (let j = 0; j < 10; j++) {
      const s = ((k * 10 + j) * L) / 200,
        bend = curve(s),
        a = bend > 0 ? -1 : 1
      let root = orient(group(section), s)
      if (Math.abs(bend) > 0.0085 && j % 2 === 0) {
        let sign = group(root, a * 10.88, 1.92, 0)
        sign.rotation.y = -a * 0.77
        plane(sign, signs[a < 0 ? 1 : 0], 0, 0, 0, 3.5, 1.65)
        for (let d of [-1, 1]) box(sign, 0x4d4647, d * 1.26, -0.96, -0.09, 0.105, 1.26, 0.105)
      }
      for (let b of [-1, 1]) {
        let sea = (s > 710 && s < 1160) || (s > 1515 && s < 1795)
        if (!sea && j % 2 === 1) {
          let p = at(s, b * (13.9 + rand() * 1.1))
          const o = new T.Object3D()
          o.position.copy(p)
          o.rotation.y = rand() * 6.28
          o.scale.setScalar(0.81 + rand() * 0.61)
          o.updateMatrix()
          palmLoc.push(o.matrix)
        }
        let pole = b * 11.77
        if (j % 4 === 0) {
          rod(root, 0x475465, [pole, 0, 0], [pole, 8.35, 0], 0.119, 0.064, 7)
          rod(root, 0x475465, [pole, 8.3, 0], [b * 8.81, 9.42, 0], 0.076, 0.054, 7)
          box(root, 0x242b3b, b * 8.34, 9.4, 0, 1.44, 0.15, 0.363)
          box(root, light(0xfff4cd), b * 8.34, 9.31, 0, 1.33, 0.038, 0.34)
        }
        if (j % 2 === 0 && Math.abs(bend) < 0.008) {
          const advert = plane(
            root,
            adverts[(k + (b + 1)) % adverts.length],
            b * (W + 0.82),
            0.54,
            0,
            8.28,
            0.82,
          )
          advert.rotation.y = (-b * pi) / 2
        }
        if (j % 2 === 1 || j === 0)
          box(root, light(b === 1 ? 0xff7142 : 0xffe6bb), b * 10.589, 1.088, 0, 0.12, 0.1, 0.36)
        if (!sea && j % 3 === 0 && (s > 135 || s < 33) && rand() > 0.22) {
          const height = 16 + rand() ** 1.4 * 86,
            width = 13 + rand() * 13,
            d = 17 + rand() * 16
          const g = group(root, b * (26 + rand() * 19 + d * 0.5), 0, 0)
          g.rotation.y = rand() * 0.49
          const body = pick(facades)
          if (rand() < 0.24)
            cylinder(g, body, 0, height * 0.5 - 5, 0, width * 0.5, width * 0.58, height + 10, 16)
          else {
            box(g, body, 0, height * 0.5 - 5, 0, width, height + 10, d)
            for (let m of [-1, 1])
              box(g, 0x8e919b, -b * width * 0.49, height * 0.5, m * d * 0.484, 0.49, height + 1, 0.49)
          }
          box(g, 0x445165, 0, height, 0, width * 0.69, 3, d * 0.61)
          if (rand() < 0.47) rod(g, 0x495668, [0, height, 0], [0, height + 9, 0], 0.47, 0.05)
          box(g, body, 0, -4, 0, width + 7, 15, d + 9)
        }
      }
    }
    bake(section)
    // Each batch has its own bounds for the view and shadow cameras.
    if (palmLoc.length)
      for (const part of tree.children) {
        const inst = new T.InstancedMesh(part.geometry, part.material, palmLoc.length)
        inst.castShadow = true
        palmLoc.forEach((m, i) => inst.setMatrixAt(i, m))
        inst.computeBoundingSphere()
        section.add(inst)
      }
  }
  world.updateMatrixWorld(true)
  world.traverse((node) => {
    node.matrixAutoUpdate = false
    node.matrixWorldAutoUpdate = false
  })
  return sky
}
