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

// Apply only to projected vehicles. Keep the depth shift consistent across depth formats.
export function protectChassis(chassis: T.Group, depthBits = 24) {
  const materials = new Set<T.Material>();
  chassis.traverse((object) => {
    if (!(object instanceof T.Mesh)) return;
    object.frustumCulled = false;
    for (const mat of Array.isArray(object.material) ? object.material : [object.material])
      materials.add(mat);
  });
  return (active: boolean) => {
    for (const mat of materials) {
      mat.polygonOffset = active;
      mat.polygonOffsetUnits = active ? -Math.pow(2, Math.min(depthBits, 24) - 9) : 0;
    }
  };
}

// Leave room for the hull and follow lag at the horizontal edges on narrow screens.
export function horizontalLimit(aspect: number) {
  const scale = Math.max(1, Math.min(1.65, 1 / aspect));
  const halfSpan = aspect * scale * 29 * Math.tan((23 * Math.PI) / 180);
  return T.MathUtils.clamp(40 - halfSpan + 3.5, 31, 40);
}

// Decide visibility before interpolation. Hidden poses must not drive secondary effects.
export function projected<T extends { id: number }>(
  tanks: (T | undefined)[],
  player: number,
  visible: (tank: T) => boolean,
) {
  return tanks.map((t) => (t && (t.id === player || visible(t)) ? t : undefined));
}

// Anchor to the hull, not the point above the turret, which crosses the top edge first.
export function edgeLabel(center: T.Vector3, anchor: T.Vector3, width: number, height: number) {
  const padX = Math.min(0.45, 34 / width),
    padY = Math.min(0.45, 30 / height);
  return {
    hidden: Math.abs(center.x) > 1.05 || Math.abs(center.y) > 1.05 || Math.abs(center.z) > 1,
    left: 100 * T.MathUtils.clamp(0.5 + anchor.x / 2, padX, 1 - padX),
    top: 100 * T.MathUtils.clamp(0.5 - anchor.y / 2, padY, 0.99),
  };
}
