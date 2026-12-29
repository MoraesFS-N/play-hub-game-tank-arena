import * as T from 'three';
import { elevation } from './relief';
import fields from './fields.json';
import type { Tank } from './sim';

export function wildlife(world: T.Scene, field: number) {
  let seed = 34762;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const marker = new T.Object3D();
  const blades = new T.BufferGeometry();
  const vertices = [];
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4,
      x = Math.sin(a) * random() * 0.32,
      z = Math.cos(a) * random() * 0.32;
    vertices.push(x - 0.05, 0, z, x + 0.05, 0, z, x * 1.9, 0.22 + random() * 0.54, z * 1.8);
  }
  blades.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  const count = [1150, 165, 320, 410][field];
  const grass = new T.InstancedMesh(blades, new T.MeshBasicMaterial({ side: T.DoubleSide }), count);
  const bunches: { x: number; z: number; bend: number }[] = [];
  const color = new T.Color();
  while (bunches.length < count) {
    const x = random() * 79 - 39.5,
      z = random() * 79 - 39.5;
    if (fields[field].some((w) => Math.abs(w.x - x) < w.w / 2 + 0.3 && Math.abs(w.z - z) < w.d / 2 + 0.3))
      continue;
    const i = bunches.length;
    bunches.push({ x, z, bend: 0 });
    marker.position.set(x, elevation(x, z) - 0.05, z);
    marker.updateMatrix();
    grass.setMatrixAt(i, marker.matrix);
    grass.setColorAt(
      i,
      color.set([0x758342, 0x777650, 0xb99150, 0x788685][field]).multiplyScalar(0.38 + random() * 0.8),
    );
  }
  world.add(grass);
  const wings = new T.BufferGeometry();
  const wingPositions = new T.Float32BufferAttribute(new Float32Array(18), 3);
  wings.setAttribute('position', wingPositions);
  const birds = new T.InstancedMesh(
    wings,
    new T.MeshBasicMaterial({ color: 0x202122, side: T.DoubleSide }),
    8,
  );
  birds.frustumCulled = false;
  birds.visible = false;
  world.add(birds);
  let age = 12,
    ox = 0,
    oz = 0,
    heading = 0;
  function scatter(x: number, z: number) {
    if (age < 5) return;
    age = 0;
    heading = Math.atan2(-x, -z) + 0.5;
    ox = x + Math.sin(heading) * 4;
    oz = z + Math.cos(heading) * 4;
  }
  function update(dt: number, tanks: (Tank | undefined)[], reduced: boolean) {
    if (reduced) return;
    let dirty = false;
    bunches.forEach((b, i) => {
      const tank = tanks.find((t) => t?.hp && Math.abs(t.x - b.x) < 1.65 && Math.abs(t.z - b.z) < 1.65);
      if (!tank && !b.bend) return;
      b.bend = tank ? 1 : Math.max(0, b.bend - dt * 1.25);
      marker.position.set(b.x, elevation(b.x, b.z) - 0.05, b.z);
      marker.rotation.set(0, i * 2.4, b.bend * 1.26);
      marker.updateMatrix();
      grass.setMatrixAt(i, marker.matrix);
      dirty = true;
    });
    if (dirty) grass.instanceMatrix.needsUpdate = true;
    age += dt;
    birds.visible = age < 4;
    if (!birds.visible) return;
    const flap = 0.26 * Math.sin(age * 18);
    for (let j = 0; j < 2; j++) {
      wingPositions.setXYZ(3 * j, 0, 0, -0.15);
      wingPositions.setXYZ(3 * j + 1, 0, 0, 0.18);
      wingPositions.setXYZ(3 * j + 2, j ? 0.42 : -0.42, flap, -0.08);
    }
    wingPositions.needsUpdate = true;
    for (let i = 0; i < 8; i++) {
      const angle = heading + Math.sin(i * 5) * 0.49;
      const distance = age * (6 + i * 0.4) + i * 0.55;
      marker.position.set(
        ox + Math.sin(angle) * distance,
        elevation(ox, oz) + 0.7 + age * 3.2 + i * 0.23,
        oz + Math.cos(angle) * distance,
      );
      marker.rotation.set(0, angle, Math.sin(i + age) * 0.32);
      marker.updateMatrix();
      birds.setMatrixAt(i, marker.matrix);
    }
    birds.instanceMatrix.needsUpdate = true;
  }
  function burn(x: number, z: number) {
    bunches.forEach((b, i) => {
      if (Math.hypot(b.x - x, b.z - z) < 0.95) {
        grass.setColorAt(i, color.set(0x28221e));
        grass.instanceColor!.needsUpdate = true;
      }
    });
  }
  return { scatter, update, burn };
}
