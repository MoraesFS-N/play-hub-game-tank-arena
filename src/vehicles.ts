import * as T from 'three';
import { elevation } from './relief';
import type { Tank } from './sim';
const paints = [0xcfaf76, 0x627047, 0x536145, 0x82a052, 0x858179, 0xabb9be];
export function customize(mesh: T.Mesh, variant: number, turret: boolean) {
  const geo = mesh.geometry;
  const { position, color } = geo.attributes;
  const saved = (geo.userData.original ??= position.array.slice());
  const base = (geo.userData.paint ??= color.array.slice());
  const pigment = new T.Color(paints[variant]);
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
    const factor = base[i * 3 + 1];
    if (factor > 0.22 && factor < 0.25 && base[i * 3 + 2] < 0.1)
      color.setXYZ(i, pigment.r, pigment.g, pigment.b);
  }
  position.needsUpdate = color.needsUpdate = true;
}
export function suspension() {
  const wheels = new T.InstancedMesh(
    new T.CylinderGeometry(0.29, 0.29, 0.09, 16).rotateZ(Math.PI / 2),
    new T.MeshStandardMaterial({ roughness: 0.73 }),
    20,
  );
  const marker = new T.Object3D();
  const offset = new Float32Array(10);
  for (let i = 0; i < 20; i++) wheels.setColorAt(i, new T.Color(i % 2 ? 0x272623 : 0x777258));
  wheels.frustumCulled = false;
  function update(t: Tank, y: number, pitch: number, roll: number, dt: number) {
    const s = Math.sin(t.yaw),
      c = Math.cos(t.yaw);
    for (let i = 0; i < 10; i++) {
      const side = i < 5 ? -1 : 1,
        z = ((i % 5) - 2) * 0.59,
        x = side * 1.03;
      const delta = elevation(t.x + x * c + z * s, t.z - x * s + z * c) - y + pitch * z - roll * x;
      offset[i] += (T.MathUtils.clamp(delta, -0.135, 0.135) - offset[i]) * (1 - Math.exp(-18 * dt));
      for (let k = 0; k < 2; k++) {
        marker.position.set(side * (1.29 + k * 0.021), 0.45 + offset[i], z);
        marker.scale.set(1, k ? 0.53 : 1, k ? 0.53 : 1);
        marker.updateMatrix();
        wheels.setMatrixAt(i * 2 + k, marker.matrix);
      }
    }
    wheels.instanceMatrix.needsUpdate = true;
  }
  return { wheels, update };
}
