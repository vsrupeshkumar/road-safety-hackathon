import { Model } from './model.ts'

// The kerb, pedestrians and crossing share a single position measured from
// the near edge of the crossing, the reference point used by the drill.
export function crossing() {
  const b = new Model()
  for (let i = 0; i < 9; i++) b.box('#fffef6', (i - 4) * 1.22, 0.023, -1.68, 0.75, 0.018, 3.36)
  b.box('#f9f7e8', 0, 0.024, 0.8, 10.6, 0.016, 0.32)
  for (const side of [-1, 1]) {
    const x = side * 5.63
    b.rod('#393e43', 0.061, [x, 0.1, 0], [x, 3, 0])
    for (let i = 0; i < 6; i++)
      b.rod('#ffbc26', 0.066, [x, 0.4 * i + 0.28, 0], [x, 0.4 * i + 0.48, 0])
    b.box('#262a2c', x, 2.81, 0, 1.06, 1.06, 0.09, 0, 0, Math.PI / 4)
    b.box('#ffd63d', x, 2.81, 0.058, 0.975, 0.975, 0.045, 0, 0, Math.PI / 4)
    const ink = '#292a30'
    b.oval(ink, x + 0.055, 3.145, 0.097, 0.082, 0.082, 0.03)
    for (const dir of [-1, 1]) {
      b.rod(ink, 0.039, [x, 2.77, 0.09], [x + dir * 0.21, 2.5, 0.09])
      b.rod(ink, 0.036, [x + 0.03, 2.99, 0.09], [x + dir * 0.24, 2.84, 0.09])
    }
    b.rod(ink, 0.078, [x + 0.033, 3.015, 0.087], [x, 2.774, 0.087])
    b.box(ink, x, 2.43, 0.094, 0.46, 0.036, 0.025)
  }
  for (const [i, x] of [-6.19, -6.83].entries()) {
    const skin = '#a05e3d',
      z = -1.2 - i * 0.41
    b.oval('#252932', x, 1.747, z, 0.14, 0.17, 0.144)
    b.oval(skin, x + 0.066, 1.723, z + 0.02, 0.107, 0.129, 0.115)
    b.rod(i ? '#c94b2e' : '#f2a92a', 0.19, [x, 1, z], [x, 1.546, z])
    for (const s of [-1, 1]) {
      b.rod('#202e46', 0.083, [x, 0.998, z + s * 0.08], [x + s * 0.08, 0.25, z + s * 0.11])
      b.oval('#313238', x + 0.04 + s * 0.08, 0.234, z + s * 0.11, 0.154, 0.067, 0.078)
      b.rod(skin, 0.047, [x, 1.41, z + s * 0.19], [x + 0.11, 0.983, z + s * 0.22])
    }
  }
  return b.build()
}
