import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  Group,
  InstancedMesh,
  MeshLambertMaterial,
  Object3D,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three'

type XYZ = [number, number, number]
const up = new Vector3(0, 1, 0)
const vector = new Vector3()
const shape = {
  box: new BoxGeometry(),
  oval: new SphereGeometry(1, 24, 16),
  leaf: new DodecahedronGeometry(1, 0),
  tube: new CylinderGeometry(1, 1, 1, 16),
  ring: new TorusGeometry(0.253, 0.073, 16, 40),
}
type Kind = keyof typeof shape

// Group by shape so hundreds of individual details share one draw per geometry.
export class Model {
  group = new Group()
  private parts = new Map<Kind, { color: Color; item: Object3D }[]>()
  private add(
    kind: Kind,
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const item = new Object3D()
    item.position.set(x, y, z)
    item.scale.set(w, h, d)
    item.rotation.set(rx, ry, rz)
    if (!this.parts.has(kind)) this.parts.set(kind, [])
    this.parts.get(kind)?.push({ color: new Color(color), item })
    return item
  }
  box(
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    return this.add('box', color, x, y, z, w, h, d, rx, ry, rz)
  }
  oval(
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    return this.add('oval', color, x, y, z, w, h, d, rx, ry, rz)
  }
  leaf(
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    return this.add('leaf', color, x, y, z, w, h, d, rx, ry, rz)
  }
  tyre(z: number) {
    this.add('ring', '#181b23', 0, 0.326, z, 1, 1, 1, 0, Math.PI / 2)
  }
  rod(color: string, r: number, a: XYZ, b: XYZ, radius = r) {
    vector.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const obj = this.add(
      'tube',
      color,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      r,
      vector.length(),
      radius,
    )
    obj.quaternion.setFromUnitVectors(up, vector.normalize())
    return obj
  }
  build(shadows = true) {
    const material = new MeshLambertMaterial()
    for (const [kind, parts] of this.parts) {
      const mesh = new InstancedMesh(shape[kind], material, parts.length)
      parts.forEach(({ item, color }, index) => {
        item.updateMatrix()
        mesh.setMatrixAt(index, item.matrix)
        mesh.setColorAt(index, color)
      })
      mesh.castShadow = shadows
      mesh.receiveShadow = shadows
      this.group.add(mesh)
    }
    this.parts.clear()
    return this.group
  }
}

export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
