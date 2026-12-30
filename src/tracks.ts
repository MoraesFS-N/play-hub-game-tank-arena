import { elevation } from './relief';
import * as T from 'three';
import { trackOffset, treadWidth } from './hull';
import type { Tank } from './sim';

// One bounded batch for all vehicles. Multiply fades back to white (unchanged soil).
export function tracks(world: T.Scene, count: number, rut: (x: number, z: number) => void, only?: number) {
  const capacity = 3072,
    lifetime = 8;
  // Feather the edges and leave an unpressed groove between the rubber pads.
  const pixels = new Uint8Array(64 * 24 * 4);
  for (let row = 0; row < 24; row++)
    for (let col = 0; col < 64; col++) {
      const x = Math.abs((col - 31.5) / 32),
        z = Math.abs((row - 11.5) / 12 - 0.36 * x);
      const pad = Math.min((x - 0.045) * 16, (0.78 - x) * 12, (0.76 - z) * 5);
      const edge = Math.min((1 - x) * 9, (0.87 - z) * 4) * 0.46;
      const i = (row * 64 + col) * 4;
      pixels[i + 1] = 255 * T.MathUtils.clamp(Math.max(pad, edge), 0, 1);
      pixels[i + 3] = 255;
    }
  const print = new T.DataTexture(pixels, 64, 24);
  print.magFilter = T.LinearFilter;
  print.generateMipmaps = true;
  print.minFilter = T.LinearMipmapLinearFilter;
  print.needsUpdate = true;
  const rubber = new T.MeshBasicMaterial({
    alphaMap: print,
    blending: T.MultiplyBlending,
    premultipliedAlpha: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetUnits: -3,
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
  const last = Array.from({ length: count }, () =>
    [-trackOffset, trackOffset].map((side) => ({ side, x: 0, z: 0, valid: false })),
  );
  const rotation = new T.Euler(0, 0, 0, 'YXZ');
  const stamp = new T.Matrix4(),
    tone = new T.Color();
  const born = new Float32Array(capacity);
  let cursor = 0,
    time = 0;
  function step(tanks: (Tank | undefined)[]) {
    last.forEach((sides, id) => {
      if (only !== undefined && id !== only) return;
      const tank = tanks[id];
      for (const prev of sides) {
        if (!tank?.hp) {
          prev.valid = false;
          continue;
        }
        const { x, z, yaw } = tank;
        const tx = x + prev.side * Math.cos(yaw),
          tz = z - prev.side * Math.sin(yaw);
        if (!prev.valid) {
          Object.assign(prev, { x: tx, z: tz, valid: true });
          continue;
        }
        const dx = tx - prev.x,
          dz = tz - prev.z,
          len = Math.hypot(dx, dz);
        if (len > 4) {
          prev.x = tx;
          prev.z = tz;
          continue;
        }
        for (let offset = 0.24; offset <= len; offset += 0.24) {
          prev.x += (0.24 * dx) / len;
          prev.z += (0.24 * dz) / len;
          rut(prev.x, prev.z);
          const s = dx / len,
            c = dz / len;
          const slope = (u: number, v: number) =>
            (elevation(prev.x + 0.2 * u, prev.z + 0.2 * v) - elevation(prev.x - 0.2 * u, prev.z - 0.2 * v)) /
            0.4;
          rotation.set(-Math.atan(slope(s, c)), Math.atan2(dx, dz), Math.atan(slope(c, -s)));
          stamp
            .makeRotationFromEuler(rotation)
            .setPosition(prev.x, elevation(prev.x, prev.z) + 0.021, prev.z);
          mesh.instanceMatrix.needsUpdate = true;
          mesh.setMatrixAt(cursor, stamp);
          born[cursor] = time;
          mesh.count = Math.min(capacity, mesh.count + 1);
          cursor = (cursor + 1) % capacity;
        }
      }
    });
  }
  function fade(dt: number) {
    time += dt;
    for (let i = 0; i < mesh.count; i++) {
      const strength = 0.42 * Math.max(0, 1 - (time - born[i]) / lifetime);
      mesh.setColorAt(i, tone.setRGB(1 - strength, 1 - strength * 1.16, 1 - strength * 1.24));
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  return { step, fade, dispose: () => print.dispose() };
}
