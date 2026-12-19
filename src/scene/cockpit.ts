import {
  CanvasTexture,
  CircleGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  SRGBColorSpace,
  WebGLRenderTarget,
  type Scene,
  type WebGLRenderer,
} from 'three'
import { Model } from './model.ts'

// The instruments move with the camera. Both mirrors sample their own side of
// one small rear view, rendered without the cockpit or the wet-road reflector.
export function cockpit() {
  const body = new Group()
  const rear = new PerspectiveCamera(46, 3, 0.15, 140)
  const view = new WebGLRenderTarget(384, 128)
  const metal = '#a8afba',
    rubber = '#17191f',
    slate = '#313841'
  const parts = new Model()
  parts.box(rubber, 0, -0.51, -1.18, 0.56, 0.33, 0.1, -0.32)
  parts.box(slate, 0, -0.362, -1.23, 0.52, 0.039, 0.16, -0.32)
  parts.rod(metal, 0.036, [-0.42, -0.664, -1.01], [0.42, -0.664, -1.01])
  parts.oval('#1c2129', 0, -0.883, -0.876, 0.511, 0.183, 0.296)
  parts.oval('#333d46', 0, -0.841, -0.9, 0.45, 0.136, 0.298)
  parts.box('#2a3039', 0, -0.664, -0.97, 0.286, 0.105, 0.135, -0.26)
  parts.box('#181a21', 0, -0.664, -0.893, 0.144, 0.067, 0.024, -0.26)
  for (const s of [-1, 1]) {
    parts.rod(metal, 0.023, [s * 0.105, -0.654, -0.902], [s * 0.105, -0.649, -0.883])
    parts.rod(rubber, 0.012, [s * 0.105, -0.649, -0.883], [s * 0.105, -0.645, -0.879])
    parts.rod(slate, 0.061, [s * 0.34, -0.664, -1.01], [s * 0.34, -0.797, -0.989])
    parts.rod(rubber, 0.011, [s * 0.508, -0.471, -1.037], [s * 0.34, -0.563, -1.09])
    parts.rod(rubber, 0.011, [s * 0.34, -0.563, -1.09], [s * 0.259, -0.586, -1.18])
    parts.rod(metal, 0.028, [s * 0.539, -0.468, -1.063], [s * 0.568, -0.419, -1.072])
    parts.rod(rubber, 0.045, [s * 0.485, -0.528, -1.03], [s * 0.508, -0.508, -1.03])
    parts.oval('#171a22', s * 0.712, -0.539, -0.929, 0.102, 0.061, 0.087)
    parts.oval('#2a2e36', s * 0.691, -0.49, -0.95, 0.107, 0.068, 0.072)

    parts.box(rubber, s * 0.294, -0.512, -1.16, 0.087, 0.29, 0.15, -0.29, 0, -s * 0.38)
    parts.rod(slate, 0.042, [s * 0.32, -0.664, -1.01], [s * 0.58, -0.443, -1.03])
    parts.rod(metal, 0.034, [s * 0.558, -0.45, -1.03], [s * 0.79, -0.45, -1.04])
    parts.rod(rubber, 0.06, [s * 0.49, -0.48, -1.02], [s * 0.598, -0.44, -1.03])
    parts.box(
      s > 0 ? '#f24520' : '#444e5e',
      s * 0.54,
      -0.429,
      -0.995,
      0.054,
      0.035,
      0.04,
      0,
      0,
      s * 0.2,
    )
    parts.rod(rubber, 0.017, [s * 0.545, -0.466, -1.048], [s * 0.674, -0.268, -1.13])
    parts.rod(slate, 0.018, [s * 0.667, -0.278, -1.128], [s * 0.748, -0.238, -1.18])
    parts.rod(metal, 0.013, [s * 0.595, -0.422, -1.081], [s * 0.861, -0.4, -1.16])
    parts.rod('#242730', 0.085, [s * 0.63, -0.45, -1.028], [s * 0.775, -0.45, -1.04])
    for (let j = 0; j < 4; j++) {
      parts.oval(slate, s * (0.64 + j * 0.04), -0.405, -1.057, 0.026, 0.044, 0.051)
      parts.oval('#53585e', s * (0.64 + j * 0.04), -0.381, -1.043, 0.015, 0.013, 0.034)
    }
    parts.rod('#181e25', 0.093, [s * 0.711, -0.454, -1.041], [s * 0.69, -0.55, -0.956])
    parts.rod('#e45216', 0.11, [s * 0.699, -0.535, -0.961], [s * 0.755, -1.24, -0.49])
    parts.rod('#e2e6ed', 0.118, [s * 0.701, -0.564, -0.934], [s * 0.703, -0.59, -0.918])
    parts.oval(rubber, s * 0.829, -0.181, -1.208, 0.216, 0.116, 0.069, 0, 0, s * 0.21)
    parts.oval('#4b5461', s * 0.829, -0.179, -1.177, 0.2, 0.102, 0.055, 0, 0, s * 0.21)
    const lens = new CircleGeometry(1, 48)
    const uv = lens.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (s < 0 ? 0.76 : 0.24) - (uv.getX(i) - 0.5) * 0.45, 0.19 + uv.getY(i) * 0.67)
    }
    const mirror = new Mesh(lens, new MeshBasicMaterial({ map: view.texture, fog: false }))
    mirror.scale.set(0.187, 0.092, 1)
    mirror.position.set(s * 0.822, -0.168, -1.119)
    mirror.rotation.z = s * 0.21
    body.add(mirror)
  }
  body.add(parts.build(false))
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Instrument panel unavailable')
  const display = ctx
  const panel = new CanvasTexture(canvas)
  panel.colorSpace = SRGBColorSpace
  const face = new Mesh(
    new PlaneGeometry(0.476, 0.238),
    new MeshBasicMaterial({ map: panel, fog: false }),
  )
  face.rotation.x = -0.32
  face.position.set(0, -0.488, -1.111)
  body.add(face)
  let last = '',
    lastMirror = -Infinity,
    lighting = ''
  function update(
    kph: number,
    dark: boolean,
    wet: boolean,
    m: number,
    renderer: WebGLRenderer,
    scene: Scene,
    aspect: number,
    fov: number,
    drill: boolean,
    inset: number,
    reflector?: Mesh,
  ) {
    const value = Math.round(kph)
    const key = `${value}-${wet}`
    if (last !== key) {
      last = key
      display.fillStyle = '#0c1016'
      display.fillRect(0, 0, 512, 256)
      for (let i = 0; i < 32; i++) {
        display.fillStyle = i < value / 2 ? (i < 20 ? '#f5fcff' : '#ff6c30') : '#303946'
        display.fillRect(19 + i * 15, 28 - Math.min(1, i / 15) * 10, 11, i % 4 === 0 ? 28 : 20)
      }
      display.fillStyle = '#f7fbff'
      display.font = 'italic 760 148px Inter, sans-serif'
      display.textAlign = 'center'
      display.fillText(String(value).padStart(2, '0'), 257, 184)
      display.font = '600 28px Inter,sans-serif'
      display.fillText('km/h', 256, 229)
      display.fillStyle = wet ? '#86cfff' : '#ff9458'
      display.fillText(wet ? 'WET' : 'DRY', 432, 144)
      display.fillStyle = '#79e9bd'
      display.fillText('NH 16', 82, 144)
      panel.needsUpdate = true
    }
    const half = Math.tan((fov * Math.PI) / 360)
    const scale = Math.min(drill ? 0.81 : 0.66, aspect * (1 - inset) * half * 1.015)
    body.scale.setScalar(scale)
    body.position.z = -1.12 * (1 - scale)
    body.position.y = scale * 0.488 - half * (drill ? 0.737 : 0.632)
    const next = String(dark) + wet
    if (Math.abs(m - lastMirror) > 4 || lighting !== next) {
      lighting = next
      lastMirror = m
      rear.position.set(0, 1.38, 0)
      rear.lookAt(0, 1.14, 10)
      body.visible = false
      if (reflector) reflector.visible = false
      const target = renderer.getRenderTarget()
      renderer.setRenderTarget(view)
      renderer.render(scene, rear)
      renderer.setRenderTarget(target)
      body.visible = true
      if (reflector) reflector.visible = wet
    }
  }
  return { body, update, dispose: () => view.dispose() }
}
