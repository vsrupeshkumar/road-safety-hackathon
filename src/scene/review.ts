import {
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three'
import { attempt, crossingDistance } from '../practice.ts'

export type Comparison = { speed: number; time: number }

// Lay out both stops in world metres. The front tyre, not the model origin,
// marks the end of each coloured trace. The crossing begins at z = 0.
export function comparison(rider: Group) {
  const body = new Group()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 200)
  function strip(color: string) {
    const mesh = new Mesh(new PlaneGeometry(0.58, 1), new MeshBasicMaterial({ color }))
    mesh.rotation.x = -Math.PI / 2
    body.add(mesh)
    return mesh
  }
  function lane(x: number) {
    const bike = rider.clone()
    bike.visible = true
    const before = strip('#ffae69'),
      after = strip('#8dbbfc')
    const c = document.createElement('canvas')
    c.width = 320
    c.height = 108
    const ctx = c.getContext('2d')
    if (!ctx) throw new Error('Label unavailable')
    const t = new CanvasTexture(c)
    t.colorSpace = SRGBColorSpace
    const tag = new Mesh(
      new PlaneGeometry(),
      new MeshBasicMaterial({
        map: t,
        transparent: true,
        fog: false,
        depthTest: false,
        depthWrite: false,
      }),
    )
    tag.renderOrder = 20
    body.add(tag, bike)
    return (speed: number, wet: boolean, time: number, index: number) => {
      const result = attempt(speed, wet, time)
      bike.position.set(x, 0, result.reserve + 1.05)
      before.position.set(x, 0.041, crossingDistance - result.reaction / 2)
      before.scale.y = result.reaction
      after.position.set(x, 0.041, result.reserve + result.braking / 2)
      after.scale.y = result.braking
      ctx.clearRect(0, 0, 320, 108)
      ctx.fillStyle = index === 0 ? '#ff692e' : '#171c25'
      ctx.beginPath()
      ctx.roundRect(0, 0, 320, 88, 44)
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(138, 87)
      ctx.lineTo(160, 108)
      ctx.lineTo(182, 87)
      ctx.fill()
      ctx.fillStyle = index === 0 ? '#131518' : 'white'
      ctx.textAlign = 'center'
      ctx.font = 'bold 46px Inter, sans-serif'
      ctx.fillText(`${speed} km/h`, 160, 61)
      t.needsUpdate = true
      return result.reserve
    }
  }
  const main = lane(0),
    other = lane(-3.6)
  const tags = body.children.filter((child) => child.renderOrder === 20)
  function frame({ speed, time }: Comparison, wet: boolean, width: number, height: number) {
    const positions = [main(speed, wet, time, 0), other(speed === 30 ? 48 : 30, wet, time, 1)]
    const near = Math.min(-4, ...positions),
      far = Math.max(4, ...positions)
    const aspect = width / height
    const focus = new Vector3(-1, 0, (near + far) / 2)
    const wide = aspect > 1.58
    const span = Math.max(
      17,
      (far - near + 7) * (wide ? 0.69 : 1.19),
      ((far - near + 6) * (wide ? 1.15 : 0.44)) / aspect,
      16 / aspect,
    )
    const half = span / 2
    camera.left = -half * aspect
    camera.right = half * aspect
    camera.top = half
    camera.bottom = -half
    camera.position.copy(focus).add(new Vector3(wide ? 29 : 6, 39, wide ? 5 : 17))
    camera.lookAt(focus)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const scale = (Math.min(108, Math.max(62, width * 0.155)) * span) / height
    tags.forEach((tag, i) => {
      tag.position.set(i ? -3.6 : 0, 1.66, positions[i] + 1.05)
      tag.quaternion.copy(camera.quaternion)
      tag.translateY(scale * 0.2 + 0.385)
      tag.scale.set(scale, (scale * 108) / 320, 1)
    })
    return camera
  }
  return { body, frame }
}
