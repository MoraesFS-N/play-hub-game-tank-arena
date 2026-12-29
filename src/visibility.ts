import * as T from 'three';
import type { Combat } from './combat';

// Ignore unrelated eliminations while the player waits to respawn.
export function attackerOf(feed: Combat['feed'], player: number) {
  for (let i = feed.length - 1; i >= 0; i--) if (feed[i].victim === player) return feed[i].attacker;
}

// Share the same projected hull across particle materials, without extra render passes.
export function particleMask(world: T.Scene) {
  const hull = new T.Vector3();
  world.traverse((object) => {
    if (!(object instanceof T.Sprite)) return;
    object.material.onBeforeCompile = (shader: T.WebGLProgramParametersWithUniforms) => {
      shader.uniforms.playerHull = { value: hull };
      shader.fragmentShader =
        'uniform vec3 playerHull;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
   if(playerHull.z>0.0){
     float radius=length(gl_FragCoord.xy-playerHull.xy)/playerHull.z;
     diffuseColor.a *= mix(0.045,1.0,smoothstep(1.05,3.65,radius));
   }
   #include <opaque_fragment>`,
        );
    };
  });
  const point = new T.Vector3();
  return (camera: T.PerspectiveCamera, canvas: HTMLCanvasElement, center?: T.Vector3) => {
    if (!center) {
      hull.z = 0;
      return;
    }
    point.copy(center);
    point.y += 1;
    point.applyMatrix4(camera.matrixWorldInverse);
    const pixels = (canvas.height * camera.projectionMatrix.elements[5]) / (-2 * point.z);
    point.applyMatrix4(camera.projectionMatrix);
    hull.set(((point.x + 1) * canvas.width) / 2, ((point.y + 1) * canvas.height) / 2, pixels);
  };
}
