import { PlaneGeometry, type ShaderMaterial, UnsignedByteType } from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'

// A single, low-resolution mirror spans both recycled sections of asphalt.
// Anchor its roughness to route metres so the pattern travels with the street.
export function wetRoad() {
  const mirror = new Reflector(new PlaneGeometry(11.28, 106), {
    textureWidth: 512,
    textureHeight: 288,
    multisample: 0,
    clipBias: 0.001,
    shader: {
      uniforms: {
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        color: { value: null },
        metres: { value: 0 },
      },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec4 reflected;
        varying vec2 asphalt;
        void main(){
          asphalt=position.xy;
          reflected=textureMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float metres;
        varying vec4 reflected;
        varying vec2 asphalt;
        float hash(vec2 p) {
          vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
          q+=dot(q,q.yzx+33.33);
          return fract((q.x+q.y)*q.z);
        }
        float field(vec2 p){
          vec2 f=fract(p);
          f=f*f*(3.-2.*f);
          vec2 cell=floor(p);
          return mix(mix(hash(cell),hash(cell+vec2(1.,0.)),f.x),
            mix(hash(cell+vec2(0.,1.)),hash(cell+1.),f.x),f.y);
        }
        void main(){
          vec2 p=asphalt+vec2(0.,metres);
          float wet=field(p*vec2(1.3,.58))+.26*field(p*5.2);
          float grain=field(p*vec2(15.,92.))-.5;
          vec2 coord=reflected.xy/reflected.w;
          float spread=.035+.065*(1.-wet);
          coord.y+=grain*spread;
          coord.x+=(field(p*9.)-.5)*.008;
          vec3 reflection=texture2D(tDiffuse,coord).rgb;
          reflection+=texture2D(tDiffuse,coord+vec2(.002,.009)).rgb;
          reflection+=texture2D(tDiffuse,coord-vec2(.002,.009)).rgb;
          float strength=.15+.37*smoothstep(.22,.97,wet)+grain*.14;
          gl_FragColor=vec4(reflection*.38,strength);
          #include <colorspace_fragment>
        }`,
    },
  })
  mirror.getRenderTarget().texture.type = UnsignedByteType
  const material = mirror.material as ShaderMaterial
  material.transparent = true
  material.depthWrite = false
  mirror.rotation.x = -Math.PI / 2
  mirror.position.set(0, 0.006, -44)
  mirror.renderOrder = -1
  return {
    mirror,
    update(m: number) {
      material.uniforms.metres.value = m
    },
  }
}
