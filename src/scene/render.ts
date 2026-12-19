import {
  CanvasTexture,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three'
import { comparison, type Comparison } from './review.ts'
import { crossing } from './crossing.ts'
import { cockpit } from './cockpit.ts'
import { wetRoad } from './wetRoad.ts'
import { buildRider } from './rider.ts'
import { seeded } from './model.ts'
import { avenue, gantry, period, skyline, street, traffic } from './street.ts'
import { startM } from '../route.ts'
import { stopping, type Hazard } from '../engine.ts'

function texture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  if (!ctx) throw Error('Canvas unavailable')
  draw(ctx)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

function sign(width: number, height: number, t: CanvasTexture) {
  const mesh = new Mesh(
    new PlaneGeometry(width, height),
    new MeshBasicMaterial({ map: t, transparent: true }),
  )
  return mesh
}
function directionBoard(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#08684d'
  ctx.fillRect(0, 0, 1024, 396)
  ctx.strokeStyle = 'white'
  ctx.lineWidth = 7
  ctx.beginPath()
  ctx.roundRect(12, 12, 1000, 372, 19)
  ctx.stroke()
  ctx.fillStyle = 'white'
  ctx.font = '600 104px Indic, sans-serif'
  ctx.fillText('ବାଣୀ ବିହାର', 65, 159)
  ctx.font = 'bold 108px Inter,sans-serif'
  ctx.fillText('Vani Vihar', 61, 304)
  ctx.fillStyle = '#ffcb3e'
  ctx.beginPath()
  ctx.roundRect(690, 125, 129, 134, 12)
  ctx.fill()
  ctx.fillStyle = '#202528'
  ctx.textAlign = 'center'
  ctx.font = 'bold 43px Inter,sans-serif'
  ctx.fillText('NH', 754, 177)
  ctx.font = 'bold 73px Inter,sans-serif'
  ctx.fillText('16', 754, 240)
  ctx.lineWidth = 27
  ctx.beginPath()
  ctx.moveTo(906, 281)
  ctx.lineTo(906, 116)
  ctx.moveTo(849, 169)
  ctx.lineTo(906, 105)
  ctx.lineTo(963, 169)
  ctx.stroke()
}

function sky(dark: boolean) {
  return texture(1024, 512, (ctx) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 225)
    gradient.addColorStop(0, dark ? '#0f1833' : '#609eee')
    gradient.addColorStop(0.69, dark ? '#2a4061' : '#ffd3af')
    gradient.addColorStop(1, dark ? '#435271' : '#ffefc9')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 1024, 512)
    if (!dark) {
      const glow = ctx.createRadialGradient(732, 148, 0, 732, 148, 209)
      glow.addColorStop(0, '#fffdee')
      glow.addColorStop(0.1, '#ffedbfce')
      glow.addColorStop(0.68, '#ffd3bc3d')
      glow.addColorStop(1, '#ffdebe00')
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, 1024, 512)
    }
    const rand = seeded(31)
    if (dark) {
      ctx.fillStyle = '#eaf2ffab'
      for (let i = 0; i < 90; i++) ctx.fillRect(rand() * 1024, rand() * 147, rand() + 0.7, 1)
    }
    for (let i = 0; i < 19; i++) {
      const x = rand() * 1040,
        y = rand() * 142
      for (let j = 0; j < 12; j++) {
        const cx = x + rand() * 143 - 71,
          cy = y + rand() * 16
        const r = rand() * 17 + 14
        ctx.save()
        ctx.translate(cx, cy)
        ctx.scale(1.79, 0.42)
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
        g.addColorStop(0, dark ? '#94a5ae0d' : '#fffef65e')
        g.addColorStop(1, '#ffffff00')
        ctx.fillStyle = g
        ctx.fillRect(-r, -r, r * 2, r * 2)
        ctx.restore()
      }
    }
  })
}

export type Frame = {
  m: number
  speed: number
  playing: boolean
  dark: boolean
  wet: boolean
  angle: number
  next?: Hazard
  tracking?: number
  helmet?: boolean
  practiceGap?: number
  review?: Comparison
}
export function createScene(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'low-power',
  })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const scene = new Scene()
  const camera = new PerspectiveCamera(49, 1, 0.09, 290)
  const fog = new FogExp2(0xffedd8, 0.012)
  scene.fog = fog
  const day = sky(false),
    night = sky(true)
  const sun = new DirectionalLight(0xffe7c2, 2.18)
  sun.position.set(-21, 32, 12)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, {
    left: -18,
    right: 18,
    top: 20,
    bottom: -17,
    near: 0.1,
    far: 72,
  })
  sun.shadow.normalBias = 0.018
  sun.shadow.bias = -0.00035
  sun.shadow.radius = 2
  const ambient = new HemisphereLight(0xfff8ee, 0xe5dcde, 1.79)
  scene.add(ambient, sun, skyline())
  const board = gantry()
  const lettering = sign(6.75, 2.6, texture(1024, 396, directionBoard))
  lettering.position.set(0.14, 6.66, 0.245)
  board.add(lettering)
  const rider = buildRider()
  const plate = sign(
    0.239,
    0.105,
    texture(256, 116, (ctx) => {
      ctx.fillStyle = '#101316'
      ctx.textAlign = 'center'
      ctx.font = '800 56px Inter,sans-serif'
      ctx.fillText('OD 02', 128, 54)
      ctx.fillText('RR 07', 128, 106)
    }),
  )
  plate.position.set(0, 0.635, 0.913)
  plate.rotation.x = -0.22
  rider.add(plate)
  const logo = sign(
    0.153,
    0.074,
    texture(240, 120, (ctx) => {
      ctx.fillStyle = 'white'
      ctx.font = 'italic 950 115px Inter,sans-serif'
      ctx.fillText('RR', 31, 103)
    }),
  )
  logo.position.set(0, 1.211, 0.23)
  logo.rotation.x = -0.23
  rider.add(logo)
  const crossingMark = crossing()
  scene.add(crossingMark, camera)
  let dash: ReturnType<typeof cockpit> | undefined
  const busRoute = sign(
    1.76,
    0.38,
    texture(576, 126, (ctx) => {
      ctx.fillStyle = '#14171b'
      ctx.fillRect(0, 0, 576, 126)
      ctx.fillStyle = '#ffd278'
      ctx.font = 'bold 66px Inter,sans-serif'
      ctx.fillText('16   VANI VIHAR', 25, 88)
    }),
  )
  busRoute.position.set(0, 2.48, 4.05)
  const ground = street()
  const trees = avenue()
  const asphalt = texture(384, 384, (ctx) => {
    const rnd = seeded(47)
    const pixels = ctx.createImageData(384, 384)
    for (let i = 0; i < pixels.data.length; i += 4) {
      const value = 86 + Math.floor((rnd() - 0.5) * 34)
      pixels.data.set([value, value + 1, value + 3, 255], i)
    }
    ctx.putImageData(pixels, 0, 0)
  })
  asphalt.wrapS = asphalt.wrapT = RepeatWrapping
  asphalt.repeat.set(4, period / 6)
  asphalt.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
  const surface = new MeshLambertMaterial({ map: asphalt })
  const pavement = new Mesh(new PlaneGeometry(22, period), surface)
  pavement.rotation.x = -Math.PI / 2
  pavement.position.set(4, 0, 0)
  pavement.receiveShadow = true
  ground.add(pavement, trees)
  const streetB = ground.clone()
  scene.add(ground, streetB, rider, board)
  const windows = [ground, streetB].map((part) => part.getObjectByName('window-light'))
  const contact = texture(96, 96, (ctx) => {
    const g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
    g.addColorStop(0, '#090a0def')
    g.addColorStop(0.58, '#0a0b107a')
    g.addColorStop(1, '#03050700')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 96, 96)
  })
  function shadow(width: number, depth: number) {
    const s = sign(width, depth, contact)
    s.rotation.x = -Math.PI / 2
    s.position.y = 0.022
    return s
  }
  rider.add(shadow(1.22, 3.16))
  const vehicles = [traffic('auto'), traffic('car'), traffic('bus')]
  for (const car of vehicles) {
    car.add(shadow(3.6, 6.1))
    scene.add(car)
  }
  vehicles[2].add(busRoute)
  const lights: MeshBasicMaterial[] = []
  function glow(color: string) {
    return texture(96, 96, (ctx) => {
      const g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
      g.addColorStop(0, `${color}ff`)
      g.addColorStop(0.2, `${color}99`)
      g.addColorStop(1, `${color}00`)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 96, 96)
    })
  }
  const bulb = glow('#ffe4a0')
  const brake = glow('#ff3320')
  for (const z of [-44, -20, 4, 28]) {
    for (const dir of [-1, 1]) {
      const lamp = sign(4.6, 3.5, bulb)
      lamp.position.set(6.28 + dir * 2.57, 9.18, z + 0.18)
      const pool = sign(11, 19, bulb)
      pool.position.set(6.28 + dir * 2.57, 0.02, z)
      pool.rotation.x = -Math.PI / 2
      pool.material.opacity = 0.24
      ground.add(lamp, pool)
      streetB.add(lamp.clone(), pool.clone())
      lights.push(lamp.material, pool.material)
    }
  }
  const rear = sign(0.96, 0.51, brake)
  rear.position.set(0, 0.8, 0.88)
  const beam = sign(4, 14, bulb)
  beam.rotation.x = -Math.PI / 2
  beam.position.set(0, 0.029, -6.7)
  beam.material.opacity = 0.46
  rider.add(rear, beam)
  lights.push(beam.material)
  vehicles.forEach((c, index) => {
    for (const dir of [-1, 1]) {
      const light = sign(0.97, 0.67, brake)
      light.position.set(dir * [0.54, 0.72, 1.04][index], 0.822, [1.3, 2.02, 4.05][index])
      c.add(light)
      lights.push(light.material)
    }
  })
  const brakeLine = new Mesh(
    new PlaneGeometry(3.35, 0.32),
    new MeshBasicMaterial({ color: 0xff630c }),
  )
  brakeLine.rotation.x = -Math.PI / 2
  scene.add(brakeLine)
  const hazard = sign(
    2.3,
    1.6,
    texture(160, 120, (ctx) => {
      const random = seeded(19)
      ctx.beginPath()
      for (let i = 0; i < 27; i++) {
        const a = (2 * Math.PI * i) / 27
        const r = 0.69 + random() * 0.27
        ctx.lineTo(80 + 76 * r * Math.cos(a), 60 + 55 * r * Math.sin(a))
      }
      ctx.closePath()
      ctx.strokeStyle = '#938c79'
      ctx.lineWidth = 5
      ctx.stroke()
      ctx.fillStyle = '#232329'
      ctx.fill()
    }),
  )
  hazard.rotation.x = -Math.PI / 2
  hazard.position.y = 0.024
  scene.add(hazard)
  let overview: ReturnType<typeof comparison> | undefined
  let reflection: ReturnType<typeof wetRoad> | undefined
  let width = 0,
    height = 0
  let moving = false,
    firstPerson = false
  function draw({
    m,
    dark,
    wet,
    speed,
    playing,
    angle,
    next,
    tracking,
    helmet = false,
    practiceGap,
    review,
  }: Frame) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    if (w !== width || h !== height || moving !== playing || firstPerson !== helmet) {
      firstPerson = helmet
      moving = playing
      width = w
      height = h
      renderer.setPixelRatio(
        Math.min(
          window.devicePixelRatio,
          1.75,
          Math.sqrt((playing ? (practiceGap === undefined ? 630000 : 370000) : 1950000) / (w * h)),
        ),
      )
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.fov = helmet
        ? camera.aspect < 1.1
          ? 64
          : 54
        : Math.max(47, Math.min(64, 48 / camera.aspect))
      camera.updateProjectionMatrix()
    }
    if (wet && !reflection) {
      reflection = wetRoad()
      scene.add(reflection.mirror)
    }
    if (reflection) {
      reflection.mirror.visible = wet && !review
      if (wet) reflection.update(m)
    }
    for (const facade of windows) if (facade) facade.visible = dark
    for (const item of lights) item.visible = dark || wet
    rear.material.opacity = dark || wet ? 0.98 : 0.34
    scene.background = dark ? night : day
    fog.color.set(dark ? 0x394862 : wet ? 0xb6c6d3 : 0xffe1c4)
    sun.color.set(dark ? 0xbed8ff : wet ? 0xd1e0ef : 0xffdfaf)
    ambient.color.set(dark ? 0x99b3ea : 0xe8edff)
    ambient.intensity = dark ? 0.97 : 1.65
    sun.intensity = dark ? 1.34 : wet ? 1.91 : 2.56
    surface.color.set(wet ? '#778193' : '#ffffff')
    const offset = m - startM
    const phase = ((((offset + 24) % period) + period) % period) - 24
    ground.position.z = phase
    streetB.position.z = phase - period
    board.visible = !review
    board.position.z = ((((offset + 96) % 320) + 320) % 320) - 122
    vehicles[0].position.set(-3.77, 0, -12 + 4 * Math.cos(offset / 61))
    vehicles[1].position.set(3.48, 0, -14 + 5 * Math.sin(offset / 71))
    vehicles[2].position.set(-0.66, 0, -44 + 10 * Math.sin(offset / 97))
    const gap = practiceGap ?? (next ? next.m - m : Infinity)
    const drill = practiceGap !== undefined
    // Keep traffic clear of the crossing in the practice lane.
    vehicles[0].visible = !drill
    vehicles[1].visible = !drill
    vehicles[2].visible = !drill
    rider.visible = !helmet && !review
    if (helmet && !dash) {
      dash = cockpit()
      camera.add(dash.body)
    }
    if (dash) dash.body.visible = helmet
    const brakingPoint = gap - stopping(speed, wet)
    brakeLine.visible = !drill && gap <= 150 && brakingPoint >= 0 && speed > 0
    if (brakeLine.visible) brakeLine.position.set(0, 0.027, -brakingPoint)
    hazard.visible = !drill && gap < 75 && next?.kind !== 'Blind crossing'
    if (hazard.visible) hazard.position.z = -gap
    crossingMark.visible = drill || (gap < 100 && next?.kind === 'Blind crossing')
    if (crossingMark.visible) crossingMark.position.z = -gap
    if (overview) overview.body.visible = !!review
    if (review) {
      if (!overview) {
        overview = comparison(rider)
        scene.add(overview.body)
      }
      const view = overview.frame(review, wet, w, h)
      renderer.render(scene, view)
      return
    }
    const small = w < 600 || h < 490
    const a = (angle * Math.PI) / 180
    if (helmet) {
      camera.position.set(0, 1.55, 0.2)
      camera.lookAt(0, drill ? 0.48 : 1.44, -9)
      const inset = !drill && w > 880 ? Math.min(390, Math.max(316, w * 0.26)) : 0
      camera.setViewOffset(w, h, -inset * 0.49, drill ? 0 : h * (small ? 0.145 : 0.064), w, h)
      dash?.update(
        speed,
        dark,
        wet,
        m,
        renderer,
        scene,
        camera.aspect,
        camera.fov,
        drill,
        inset / w,
        reflection?.mirror,
      )
    } else if (tracking !== undefined) {
      const radius = 3.55 + tracking * 2.6
      camera.position.set(Math.sin(a) * radius, 1.27 + tracking * 0.8, Math.cos(a) * radius)
      camera.lookAt(0, 1.13, -0.3)
      camera.setViewOffset(w, h, -w * 0.18, h * 0.015, w, h)
    } else {
      const radius = small ? 6.38 : 5.99
      camera.position.set(Math.sin(a) * radius, small ? 1.94 : 1.86, Math.cos(a) * radius)
      camera.lookAt(-0.19, 1.38, -2.15)
      const inset = w > 880 ? Math.min(390, Math.max(316, w * 0.26)) : 0
      camera.setViewOffset(w, h, -inset * 0.51, h * (small ? 0.069 : h < 765 ? 0.068 : 0.035), w, h)
    }
    renderer.render(scene, camera)
  }
  return {
    draw,
    dispose() {
      if (reflection) {
        scene.remove(reflection.mirror)
        reflection.mirror.geometry.dispose()
        reflection.mirror.dispose()
      }
      scene.traverse((item) => {
        if (item instanceof InstancedMesh) item.dispose()
        if (item instanceof Mesh) {
          item.geometry.dispose()
          item.material.map?.dispose()
          item.material.dispose()
        }
      })
      dash?.dispose()
      day.dispose()
      night.dispose()
      sun.shadow.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
