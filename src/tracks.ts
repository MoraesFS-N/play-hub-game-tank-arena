import * as T from 'three';
import { trackOffset, treadWidth } from './hull';
import type { Tank } from './sim';

// One bounded batch for all vehicles. Multiply fades back to white (unchanged soil).
export function tracks(world: T.Scene, tanks: Tank[]) {
  const capacity = 3072,
    lifetime = 8;
  const rubber = new T.MeshBasicMaterial({
    blending: T.MultiplyBlending,
    premultipliedAlpha: true,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  const mesh = new T.InstancedMesh(
    new T.PlaneGeometry(treadWidth, 0.19).rotateX(-Math.PI / 2),
    rubber,
    capacity,
  );
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.renderOrder = -1;
  world.add(mesh);
  const last = tanks.map(() =>
    [-trackOffset, trackOffset].map((side) => ({ side, x: 0, z: 0, valid: false })),
  );
  const stamp = new T.Matrix4(),
    tone = new T.Color();
  const born = new Float32Array(capacity);
  let cursor = 0,
    time = 0;
  function step() {
    tanks.forEach(({ x, z, yaw, hp }, id) => {
      for (const prev of last[id]) {
        if (!hp) {
          prev.valid = false;
          continue;
        }
        const tx = x + prev.side * Math.cos(yaw),
          tz = z - prev.side * Math.sin(yaw);
        if (!prev.valid) {
          Object.assign(prev, { x: tx, z: tz, valid: true });
          continue;
        }
        const dx = tx - prev.x,
          dz = tz - prev.z,
          len = Math.hypot(dx, dz);
        if (len < 0.24) continue;
        prev.x += (0.24 * dx) / len;
        prev.z += (0.24 * dz) / len;
        stamp.makeRotationY(Math.atan2(dx, dz)).setPosition(prev.x, 0.012, prev.z);
        mesh.instanceMatrix.needsUpdate = true;
        mesh.setMatrixAt(cursor, stamp);
        born[cursor] = time;
        mesh.count = Math.min(capacity, mesh.count + 1);
        cursor = (cursor + 1) % capacity;
      }
    });
  }
  function fade(dt: number) {
    time += dt;
    for (let i = 0; i < mesh.count; i++) {
      const strength = 0.58 * Math.max(0, 1 - (time - born[i]) / lifetime);
      mesh.setColorAt(i, tone.setRGB(1 - strength, 1 - strength * 1.16, 1 - strength * 1.24));
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  return { step, fade };
}
