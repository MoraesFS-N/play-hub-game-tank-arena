import { roadDistance } from './ground';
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
  const count = [1650, 285, 470, 690][field];
  const leaves = new T.BufferGeometry();
  const fans: number[] = [];
  for (let j = 0; j < 11; j++) {
    const a = j * 2.4,
      s = Math.sin(a),
      c = Math.cos(a),
      h = 0.24 + 0.55 * random();
    const tip = [0.56 * s, h, 0.56 * c];
    const left = [0.32 * s + 0.1 * c, h * 0.84, 0.32 * c - 0.1 * s],
      right = [0.32 * s - 0.1 * c, h * 0.84, 0.32 * c + 0.1 * s];
    fans.push(0, 0, 0, ...left, ...right, ...left, ...tip, ...right);
  }
  leaves.setAttribute('position', new T.Float32BufferAttribute(fans, 3));
  const grass = new T.InstancedMesh(blades, new T.MeshBasicMaterial({ side: T.DoubleSide }), count);
  const shrubs = new T.InstancedMesh(
    leaves,
    new T.MeshBasicMaterial({ side: T.DoubleSide }),
    Math.ceil(count / 5),
  );
  const bunches: {
    x: number;
    z: number;
    height: number;
    bend: number;
    direction: number;
    mesh: T.InstancedMesh;
    slot: number;
  }[] = [];
  grass.count = shrubs.count = 0;
  const color = new T.Color();
  while (bunches.length < count) {
    const x = random() * 79 - 39.5,
      z = random() * 79 - 39.5;
    if (fields[field].some((w) => Math.abs(w.x - x) < w.w / 2 + 0.3 && Math.abs(w.z - z) < w.d / 2 + 0.3))
      continue;
    const i = bunches.length;
    const mesh = i % 5 === 0 ? shrubs : grass,
      slot = mesh.count++;
    const height =
      mesh === grass && roadDistance(field, x, z) > 3.6
        ? 1 + 0.87 * Math.max(0, Math.sin(x * 0.48) + Math.cos(z * 0.54) - 0.72)
        : 1;
    marker.scale.set(1, height, 1);
    bunches.push({ x, z, height, bend: 0, direction: i * 2.4, mesh, slot });
    marker.rotation.y = i * 2.4;
    marker.position.set(x, elevation(x, z) - 0.05, z);
    marker.updateMatrix();
    mesh.setMatrixAt(slot, marker.matrix);
    mesh.setColorAt(
      slot,
      color
        .set(
          mesh === shrubs
            ? [0x568443, 0x648049, 0xae9641, 0x587264][field]
            : [0x758342, 0x777650, 0xb99150, 0x788685][field],
        )
        .multiplyScalar(0.38 + random() * 0.8),
    );
  }
  world.add(grass, shrubs);
  function blast(x: number, z: number, radius: number) {
    for (const b of bunches) {
      const distance = Math.hypot(b.x - x, b.z - z);
      if (distance >= radius) continue;
      b.bend = Math.max(b.bend, 1.45 - distance / radius);
      b.direction = Math.atan2(b.z - z, x - b.x);
    }
  }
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
    bunches.forEach((b) => {
      const tank = tanks.find((t) => t?.hp && Math.abs(t.x - b.x) < 1.65 && Math.abs(t.z - b.z) < 1.65);
      if (!tank && !b.bend) return;
      b.bend = tank ? 1 : Math.max(0, b.bend - dt * 1.25);
      marker.position.set(b.x, elevation(b.x, b.z) - 0.05, b.z);
      marker.scale.set(1, b.height, 1);
      marker.rotation.set(0, b.direction, Math.min(1.45, b.bend * 1.26));
      marker.updateMatrix();
      b.mesh.setMatrixAt(b.slot, marker.matrix);
      dirty = true;
    });
    if (dirty) grass.instanceMatrix.needsUpdate = shrubs.instanceMatrix.needsUpdate = true;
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
    bunches.forEach((b) => {
      if (Math.hypot(b.x - x, b.z - z) < 0.95) {
        b.mesh.setColorAt(b.slot, color.set(0x28221e));
        b.mesh.instanceColor!.needsUpdate = true;
      }
    });
  }
  return { scatter, update, burn, blast };
}
