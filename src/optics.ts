import * as T from 'three';
import { elevation } from './relief';
import type { SimEvent } from './sim';

// Refract a small patch of the already drawn scene. At most one GPU copy per frame.
export function optics(world: T.Scene) {
  const size = 192;
  const patch = new T.FramebufferTexture(size, size);
  patch.magFilter = patch.minFilter = T.LinearFilter;
  const origin = new T.Vector2();
  const point = new T.Vector3();
  const uniforms = {
    source: { value: patch },
    origin: { value: origin },
    age: { value: 0 },
    shock: { value: 0 },
  };
  const glass = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms,
      vertexShader: `varying vec2 plane;
    void main(){plane=uv-0.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform sampler2D source;
    uniform vec2 origin;uniform float age,shock;varying vec2 plane;
    void main(){
      vec2 uv=(gl_FragCoord.xy-origin)/192.;
      float r=length(plane);
      float delta=r-age*0.46;
      vec2 ring=plane/max(r,0.001)*exp(-800.*delta*delta)*4.;
      vec2 heat=vec2(sin(plane.y*47.-age*15.),cos(plane.x*29.+age*12.))*2.;
      float falloff=(1.-smoothstep(0.24,0.5,r))*(1.-age);
      float inside=smoothstep(0.,0.045,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
      gl_FragColor=vec4(texture2D(source,uv+mix(heat,ring,shock)*falloff/192.).rgb,inside*falloff);
    }`,
    }),
  );
  glass.renderOrder = -2;
  glass.visible = false;
  glass.onBeforeRender = (renderer, _, camera) => {
    const w = renderer.domElement.width,
      h = renderer.domElement.height;
    point.copy(glass.position).project(camera);
    origin.set(
      Math.round(T.MathUtils.clamp(((point.x + 1) * w) / 2 - size / 2, 0, w - size)),
      Math.round(T.MathUtils.clamp(((point.y + 1) * h) / 2 - size / 2, 0, h - size)),
    );
    renderer.copyFramebufferToTexture(patch, origin);
  };
  world.add(glass);
  let life = 0,
    duration = 1;
  function pulse(e: SimEvent) {
    if (e.ricochet || (life > 0 && uniforms.shock.value && e.type === 'fire')) return;
    const shot = e.type === 'fire';
    duration = shot ? 0.32 : 0.46;
    life = duration;
    glass.position.set(e.x, elevation(e.x, e.z) + 1.6, e.z);
    uniforms.shock.value = shot ? 0 : 1;
    glass.scale.setScalar(shot ? 3 : e.type === 'death' ? 12 : 6);
  }
  function update(dt: number, camera: T.Camera, enabled: boolean) {
    glass.visible = (life -= dt) > 0 && enabled;
    if (!glass.visible) return;
    glass.quaternion.copy(camera.quaternion);
    uniforms.age.value = 1 - life / duration;
    if (!uniforms.shock.value) glass.position.y += dt * 1.9;
  }
  return { pulse, update, dispose: () => patch.dispose() };
}
