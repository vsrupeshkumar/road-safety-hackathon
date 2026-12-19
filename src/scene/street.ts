import { MeshBasicMaterial } from 'three'
import { Model, seeded } from './model.ts'

const tar = '#505255',
  dark = '#212933',
  amber = '#f5ad28',
  white = '#f8f5e9'
export const period = 96

export function street() {
  const b = new Model()
  b.box(tar, 4, -0.15, 0, 23, 0.28, period)
  for (const x of [-5.45, 5.45, 7.1]) b.box(white, x, 0.01, 0, 0.107, 0.012, period)
  for (const x of [-1.8, 1.8, 10.8]) {
    for (let i = -48; i < 48; i += 6) b.box(white, x, 0.011, i + 1.4, 0.13, 0.013, 2.8)
  }
  b.box('#b8ac98', -7.1, 0.072, 0, 2.65, 0.15, period)
  b.box('#729549', 6.32, 0.11, 0, 1.05, 0.26, period)
  b.box('#a4ad78', 0, -0.34, 0, 170, 0.29, period)
  for (let i = -48; i < 48; i++) {
    for (const x of [-5.81, 5.79]) {
      b.box(i % 2 ? '#313339' : '#efb83d', x, 0.112, i + 0.5, 0.34, 0.255, 1)
    }
    b.box(i % 2 ? '#2d3135' : '#e7e4d8', -8.4, 0.55, i + 0.5, 0.24, 1.06, 1)
  }
  for (const z of [-44, -20, 4, 28]) {
    b.rod('#606c77', 0.076, [6.28, 0.12, z], [6.28, 8, z])
    b.rod('#606c77', 0.063, [6.28, 0.15, z], [6.28, 9, z])
    for (const s of [-1, 1]) {
      b.rod('#6e7981', 0.046, [6.28, 8.4, z], [6.28 + 2.4 * s, 9.3, z])
      b.box('#49525a', 6.28 + 2.57 * s, 9.28, z, 0.91, 0.13, 0.32, 0, 0, s * 0.12)
      b.box('#fff1bf', 6.28 + 2.57 * s, 9.21, z, 0.77, 0.035, 0.302, 0, 0, s * 0.12)
    }
    b.rod('#a6a698', 0.102, [-7.76, 0, z + 4], [-7.76, 8, z + 4])
    b.box('#61696e', -7.76, 7.55, z + 4, 1.73, 0.11, 0.12)
    for (const dx of [-0.7, 0.7]) {
      for (let j = 0; j < 6; j++) {
        const y = (n: number) => 7.61 - 0.89 * Math.sin((Math.PI * n) / 6)
        b.rod(
          '#424446',
          0.018,
          [-7.76 + dx, y(j), z + 4 + j * 4],
          [-7.76 + dx, y(j + 1), z + 8 + j * 4],
        )
      }
    }
  }
  return b.build()
}

function palm(b: Model, x: number, z: number, height: number, random: () => number) {
  const bend = random() - 0.5
  b.rod('#8d7150', 0.145, [x, 0, z], [x + bend, height, z])
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4
    const size = 1.4 + random() * 1.6
    const rise = i < 4 ? 1.1 : i < 7 ? 0.6 : 0.21
    for (let k = 0; k < 3; k++) {
      const dx = ((k + 0.5) * size) / 3
      const angle = (1 - k) * 0.52 + rise - 0.5
      const leaf = b.leaf(
        ['#497637', '#77963f', '#94af47', '#588135'][i % 4],
        x + bend + dx * Math.cos(a),
        height + dx * rise - (dx * dx * 0.6) / size,
        z + dx * Math.sin(a),
        size * 0.25,
        0.11,
        k === 2 ? 0.25 : 0.41,
      )
      leaf.rotation.order = 'YXZ'
      leaf.rotation.set(0, -a, angle)
    }
  }
}

export function avenue() {
  const rand = seeded(16)
  const windows = new Model()
  const b = new Model()
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const z = i * 11 - 45
      const x = s < 0 ? -16 - rand() * 6 : 20 + rand() * 5
      const levels = Math.floor(rand() * 3) + 2
      const color = ['#e7decb', '#ffedcb', '#ebd3b5', '#e6e9e4', '#e0ac82'][Math.floor(rand() * 5)]
      b.box(color, x, levels * 1.5, z, 10, levels * 3, 10)
      b.box('#d6cfba', x, levels * 3, z, 10.5, 0.41, 10.5)
      b.box(color, x + 1, levels * 3 + 0.8, z + 2, 5, 1.64, 3)
      b.rod('#4a4e4d', 0.87, [x - 3, levels * 3, z - 2], [x - 3, levels * 3 + 1.5, z - 2])
      for (let floor = 0; floor < levels; floor++) {
        const y = floor * 3
        b.box('#fff3db', x - s * 5, y + 0.14, z, 1.31, 0.26, 10.6)
        for (const k of [-3, 0, 3]) {
          const glass = rand() < 0.42 ? '#414e56' : '#6f8891'
          b.box(glass, x - s * 5, y + 1.63, z + k, 0.11, 1.59, 1.91)
          b.box(glass, x + k, y + 1.63, z + 5, 1.79, 1.56, 0.09)
          if (glass === '#414e56' && floor > 0) {
            const warm = (floor + i) % 3 ? '#ffcf88' : '#ffe8bb'
            windows.box(warm, x + k, y + 1.63, z + 5.055, 1.72, 1.48, 0.025)
            windows.box(warm, x - s * 5.065, y + 1.63, z + k, 0.026, 1.48, 1.84)
          }
          for (const dx of [-0.9, 0, 0.9])
            b.box('#343e4a', x + k + dx, y + 1.63, z + 5.079, 0.066, 1.58, 0.05)
          b.box('#eee4d0', x + k, y + 2.46, z + 5.145, 2.07, 0.112, 0.45)
          b.box('#eee4d0', x + k, y + 0.838, z + 5.086, 1.97, 0.122, 0.28)
        }
        if (i % 2) {
          b.box('#f0ddbb', x - s * 5.49, y + 0.55, z, 0.19, 1.1, 10.4)
          b.box('#737a78', x - s * 5.5, y + 1.18, z, 0.21, 0.062, 10.43)
        }
      }
      if (s < 0)
        b.box(
          ['#bd5532', '#438478', '#267091'][i % 3],
          x + 5.4,
          3.16,
          z,
          1.67,
          0.38,
          9.9,
          0,
          0,
          -0.14,
        )
    }
    for (let i = 0; i < 18; i++) {
      const x = s < 0 ? -9.1 - rand() * 2 : 14 + rand() * 2
      const z = -46 + 5.4 * i
      const height = 3 + rand() * 3
      if (i % 4 === 2 || i === 7 || i === 8) {
        palm(b, x, z, height + 3.4, rand)
        continue
      }
      b.rod('#765b42', 0.21, [x, 0, z], [x, height, z])
      for (let j = 0; j < 8; j++) {
        const a = j * 2.4
        const hue = ['#517a3f', '#62873e', '#87a846', '#a1b852', '#74994d'][Math.floor(rand() * 5)]
        b.leaf(
          hue,
          x + Math.cos(a) * 1.64,
          height + rand() * 2,
          z + Math.sin(a) * 1.64,
          1.7 + rand(),
          1.42 + rand(),
          1.72,
          rand() * 0.4,
          rand(),
        )
      }
    }
  }
  for (let z = -47; z < 48; z += 1.35)
    b.leaf(z % 2 < 1 ? '#5c873e' : '#8ca443', 6.29, 0.43, z, 0.58, 0.44 + rand() * 0.47, 0.99)
  const facade = b.build()
  const lit = windows.build(false)
  lit.name = 'window-light'
  for (const mesh of lit.children) {
    if ('material' in mesh) mesh.material = new MeshBasicMaterial()
  }
  facade.add(lit)
  return facade
}

export function skyline() {
  const b = new Model(),
    rand = seeded(606)
  for (let i = 0; i < 46; i++) {
    const x = (rand() - 0.5) * 360,
      z = -102 - rand() * 80
    const h = 9 + rand() * 18
    b.box('#b1bdbe', x, h / 2, z, 13, h, 14)
    for (let n = 2; n < h; n += 3.8) b.box('#607282', x, n, z + 7, 12, 1.55, 0.24)
    b.box('#adbab9', x, h, z, 7, 4, 9)
  }
  return b.build(false)
}

export function gantry() {
  const b = new Model()
  const pole = '#6b767b'
  b.rod(pole, 0.165, [-6.54, 0.04, 0], [-6.54, 7.12, 0])
  b.rod(pole, 0.099, [-6.54, 4.24, 0], [-4.32, 6.2, 0])
  for (const y of [6.18, 7.08]) b.rod(pole, 0.093, [-6.54, y, 0], [3.32, y, 0])
  for (let j = -6; j < 4; j++) b.rod(pole, 0.048, [j, 6.18, 0], [j + 1, 7.08, 0])
  b.box('#214940', 0.14, 6.66, 0.12, 6.75, 2.6, 0.22)
  return b.build()
}

export function traffic(kind: 'auto' | 'car' | 'bus') {
  const b = new Model()
  const auto = kind === 'auto',
    bus = kind === 'bus'
  const w = auto ? 1.42 : bus ? 2.44 : 1.78
  const l = auto ? 2.5 : bus ? 8 : 3.92
  const color = auto ? '#158054' : bus ? '#269b9a' : '#f9f7ed'
  for (const z of [-l * 0.33, l * 0.33])
    for (const s of [-1, 1]) {
      b.rod(
        '#202126',
        bus ? 0.445 : 0.315,
        [s * (w / 2 - 0.2), 0.319, z],
        [s * (w / 2 + 0.015), 0.319, z],
      )
      b.rod('#aaaba3', 0.163, [s * (w / 2 - 0.03), 0.319, z], [s * (w / 2 + 0.025), 0.319, z])
    }
  b.box(dark, 0, 0.388, 0, w, 0.176, l)
  b.box(color, 0, 0.733, 0, w, 0.55, l)
  if (auto || bus) {
    b.box(dark, 0, 1.388, 0, w * 0.97, 0.77, l - 0.065)
    b.box(auto ? amber : color, 0, 1.875, 0, w, 0.226, l)
    if (auto) {
      b.box(amber, 0, 1.997, 0, w - 0.091, 0.109, l - 0.125)
      b.box(dark, 0, 1.367, l / 2, 0.991, 0.694, 0.066)
      b.box(amber, 0, 1.738, l / 2, 0.996, 0.061, 0.089)
      for (const s of [-1, 1]) {
        b.box(amber, s * 0.624, 1.362, l / 2, 0.147, 0.882, 0.07)
        b.box('#222734', s * 0.337, 0.694, l / 2, 0.426, 0.162, 0.07)
        b.box('#e5ebcc', s * 0.337, 0.694, l / 2 + 0.043, 0.271, 0.048, 0.012)
      }
      b.box('#829899', 0, 1.437, l / 2 + 0.043, 0.91, 0.39, 0.045)
      b.box(amber, 0, 0.96, l / 2, w, 0.105, 0.079)
      for (let i = 0; i < 4; i++)
        b.box('#234539', 0, 0.66 + i * 0.042, l / 2 + 0.024, 0.4, 0.017, 0.033)
      b.box('#adae9f', 0, 0.402, l / 2 + 0.008, w + 0.04, 0.085, 0.098)
      b.box('#ffce4e', 0, 0.51, l / 2 + 0.06, 0.382, 0.122, 0.05)
    } else {
      b.box(color, 0, 2.48, 0, w, 0.96, l)
      for (let i = -3; i < 4; i++) b.box('#344855', 0, 2.11, i, w + 0.03, 1.23, 0.96)
      b.box('#253744', 0, 2.09, l / 2, w - 0.13, 1.22, 0.091)
    }
  } else {
    b.box('#354859', 0, 1.149, 0.12, w - 0.14, 0.45, l - 0.97)
    b.box('#516576', 0, 1.178, 1.674, w - 0.2, 0.444, 0.073, -0.59)
    b.box(white, 0, 1.413, 1.474, w - 0.145, 0.095, 0.423)
    b.box('#292b31', 0, 0.798, 1.98, w - 0.3, 0.087, 0.045)
    b.box('#989898', 0, 0.769, 2, 0.116, 0.075, 0.025)
    b.box('#7fa5ba', 0, 1.011, 1.89, w - 0.28, 0.026, 0.057)
    for (const s of [-1, 1]) {
      b.box(white, s * 0.796, 1.156, 1.68, 0.152, 0.54, 0.146, -0.59)
      b.box(white, s * 0.938, 1.057, -1.19, 0.19, 0.142, 0.113)
    }
    b.box(white, 0, 1.402, 0.12, w - 0.17, 0.106, l - 1.28)
    for (const s of [-1, 1])
      for (const z of [-1.23, 0.17, 1.49]) {
        b.box(white, s * (w / 2 - 0.074), 1.14, z, 0.118, 0.51, 0.126)
      }
  }
  for (const s of [-1, 1]) {
    b.box('#be2823', s * (w / 2 - 0.17), 0.812, l / 2, 0.296, 0.157, 0.065)
    b.box('#fc9623', s * (w / 2 - 0.134), 0.879, l / 2 + 0.031, 0.169, 0.065, 0.019)
  }
  b.box(auto || bus ? amber : white, 0, 0.581, l / 2 + 0.02, 0.518, 0.16, 0.045)
  return b.build()
}
