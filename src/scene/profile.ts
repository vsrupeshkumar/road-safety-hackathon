import { DirectionalLight, HemisphereLight, OrthographicCamera, Scene, WebGLRenderer } from 'three'
import { buildRider } from './rider.ts'

// Reuse the street model. The comparison needs just one transparent side view,
// not an additional WebGL render loop while the timeline is running.
let cached: string | undefined
export function sideView() {
  if (cached) return cached
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' })
  try {
    renderer.setSize(224, 200, false)
    const camera = new OrthographicCamera(-1.19, 1.19, 1.063, -1.063, 0.1, 14)
    camera.position.set(6, 2.65, 0.14)
    camera.lookAt(0, 0.89, 0)
    const key = new DirectionalLight(0xfff3de, 2.55)
    key.position.set(5, 4, -1)
    const scene = new Scene()
    scene.add(buildRider(), key, new HemisphereLight(0xffffff, 0xc6cce5, 2))
    renderer.render(scene, camera)
    cached = renderer.domElement.toDataURL()
    return cached
  } finally {
    renderer.dispose()
    renderer.forceContextLoss()
  }
}
