import * as T from 'three';
import { elevation } from './relief';
import type { Tank } from './sim';
const paints = [0xcfaf76, 0x627047, 0x536145, 0x82a052, 0x858179, 0xabb9be];
export function customize(mesh: T.Mesh, variant: number, turret: boolean, patterned = false) {
  const geo = mesh.geometry;
  const { position, color } = geo.attributes;
  const saved = (geo.userData.original ??= position.array.slice());
  const pigment = new T.Color(patterned ? 0xffffff : paints[variant]);
  for (let i = 0; i < position.count; i++) {
    const x = saved[i * 3],
      y = saved[i * 3 + 1],
      z = saved[i * 3 + 2];
    if (turret) {
      const flat = [1, 0.91, 0.78, 0.9, 1.04, 0.8][variant];
      const breadth = [1.07, 1, 0.94, 1.03, 1.12, 0.97][variant];
      position.setXYZ(
        i,
        x * breadth,
        1.58 + (y - 1.58) * flat,
        z < 0 ? z * [1.25, 1.15, 0.94, 1.05, 1.35, 1][variant] : z,
      );
    }
    if (geo.attributes.painted?.getX(i)) color.setXYZ(i, pigment.r, pigment.g, pigment.b);
  }
  position.needsUpdate = color.needsUpdate = true;
  if (turret) {
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }
}
export function suspension() {
  const layers = [
    { radius: 1, color: 0x262622 },
    { radius: 0.82, color: 0x807967 },
    { radius: 0.64, color: 0x47483f },
    { radius: 0.32, color: 0x999078 },
  ];
  const wheels = new T.InstancedMesh(
    new T.CylinderGeometry(0.29, 0.29, 0.09, 16).rotateZ(Math.PI / 2),
    new T.MeshStandardMaterial({ roughness: 0.73 }),
    10 * layers.length,
  );
  const marker = new T.Object3D();
  const offset = new Float32Array(10);
  const velocity = new Float32Array(10);
  let fresh = true;
  for (let i = 0; i < wheels.count; i++) wheels.setColorAt(i, new T.Color(layers[i % layers.length].color));
  wheels.frustumCulled = false;
  function update(t: Tank, y: number, pitch: number, roll: number, dt: number) {
    const s = Math.sin(t.yaw),
      c = Math.cos(t.yaw);
    for (let i = 0; i < 10; i++) {
      const side = i < 5 ? -1 : 1,
        z = ((i % 5) - 2) * 0.59,
        x = side * 1.03;
      const delta = elevation(t.x + x * c + z * s, t.z - x * s + z * c) - y + pitch * z - roll * x;
      // Exact damped spring step keeps each wheel stable during slow frames.
      const target = T.MathUtils.clamp(delta, -0.12, 0.12);
      const error = fresh ? 0 : offset[i] - target;
      const rate = fresh ? 0 : velocity[i];
      const decay = Math.exp(-27 * dt),
        step = (rate + 27 * error) * dt;
      offset[i] = target + (error + step) * decay;
      velocity[i] = (rate - 27 * step) * decay;
      for (let k = 0; k < layers.length; k++) {
        marker.position.set(side * (1.29 + k * 0.013), 0.45 + offset[i], z);
        marker.scale.set(1, layers[k].radius, layers[k].radius);
        marker.updateMatrix();
        wheels.setMatrixAt(i * layers.length + k, marker.matrix);
      }
    }
    fresh = false;
    wheels.instanceMatrix.needsUpdate = true;
  }
  return {
    wheels,
    update,
    reset() {
      fresh = true;
    },
  };
}
