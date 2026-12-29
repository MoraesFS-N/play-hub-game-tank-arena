import * as T from 'three';
import { walls } from './sim';
import { trackOffset } from './hull';

const extent = 56,
  resolution = 2,
  segments = extent * 2 * resolution;
const stride = segments + 1;
function profile(x: number, z: number) {
  let clearance = Infinity;
  for (const wall of walls) {
    const u = Math.max(0, Math.abs(x - wall.x) - wall.w / 2);
    const v = Math.max(0, Math.abs(z - wall.z) - wall.d / 2);
    clearance = Math.min(clearance, u * u + v * v);
  }
  const shoulder = T.MathUtils.smoothstep(Math.sqrt(clearance), 0.5, 5.5);
  const hills =
    0.88 * Math.sin(0.27 * x + 0.14 * z) * Math.cos(0.24 * z - 0.06 * x) +
    0.34 * Math.sin(0.39 * z - 0.17 * x) +
    0.16 * Math.cos(0.51 * x + 0.31 * z);
  const bank = T.MathUtils.smoothstep(Math.max(Math.abs(x), Math.abs(z)), 40, 55);
  return shoulder * hills + bank * (3 + 1.8 * Math.sin(0.29 * x + 0.33 * z));
}
const heights = Float32Array.from({ length: stride * stride }, (_, i) =>
  profile((i % stride) / resolution - extent, Math.floor(i / stride) / resolution - extent),
);

// Match the diagonal of each triangle in PlaneGeometry, including at cell edges.
export function elevation(x: number, z: number) {
  const a = T.MathUtils.clamp((x + extent) * resolution, 0, segments);
  const b = T.MathUtils.clamp((z + extent) * resolution, 0, segments);
  const col = Math.min(segments - 1, Math.floor(a)),
    row = Math.min(segments - 1, Math.floor(b));
  const u = a - col,
    v = b - row,
    i = row * stride + col;
  return u + v <= 1
    ? heights[i] * (1 - u - v) + heights[i + 1] * u + heights[i + stride] * v
    : heights[i + 1] * (1 - v) + heights[i + stride] * (1 - u) + heights[i + stride + 1] * (u + v - 1);
}

export function terrainMesh() {
  const plane = new T.PlaneGeometry(2 * extent, 2 * extent, segments, segments).rotateX(-Math.PI / 2);
  const { position, uv } = plane.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = position.getZ(i);
    position.setY(i, heights[i]);
    uv.setXY(i, 0.5 + x / 192, 0.5 - z / 192);
  }
  plane.computeVertexNormals();
  return plane;
}

export function footing(x: number, z: number, yaw: number) {
  const s = Math.sin(yaw),
    c = Math.cos(yaw);
  const sample = (side: number, end: number) => elevation(x + side * c + end * s, z - side * s + end * c);
  const fl = sample(-trackOffset, 1.25),
    fr = sample(trackOffset, 1.25);
  const bl = sample(-trackOffset, -1.25),
    br = sample(trackOffset, -1.25);
  return {
    y: (fl + fr + bl + br) / 4,
    pitch: Math.atan((bl + br - fl - fr) / 5),
    roll: Math.atan((fr + br - fl - bl) / (4 * trackOffset)),
  };
}

// Project flat markers onto the actual surface. Both geometries lie in local XZ.
export function drape(geo: T.BufferGeometry, x: number, y: number, z: number, yaw: number) {
  const pos = geo.attributes.position,
    s = Math.sin(yaw),
    c = Math.cos(yaw);
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i),
      v = pos.getZ(i);
    pos.setY(i, elevation(x + c * u + s * v, z - s * u + c * v) - y);
  }
  pos.needsUpdate = true;
}
