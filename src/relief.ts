import * as T from 'three';
import { walls } from './sim';
import { trackOffset } from './hull';

const extent = 56,
  resolution = 2,
  segments = extent * 2 * resolution;
const stride = segments + 1;
function profile(x: number, z: number, cover: typeof walls, field: number) {
  let clearance = Infinity;
  for (const wall of cover) {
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
  return shoulder * hills * [1, 0.13, 1.25, 0.68][field] + bank * (3 + 1.8 * Math.sin(0.29 * x + 0.33 * z));
}
// One active arena per iframe. Rebuild the height field on every map change.
const heights = new Float32Array(stride * stride);
const initial = new Float32Array(heights.length);
function reset(cover: typeof walls, field: number) {
  for (let i = 0; i < heights.length; i++)
    initial[i] = heights[i] = profile(
      (i % stride) / resolution - extent,
      Math.floor(i / stride) / resolution - extent,
      cover,
      field,
    );
}
reset(walls, 0);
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

export function terrainMesh(cover = walls, field = 0) {
  reset(cover, field);
  const plane = new T.PlaneGeometry(2 * extent, 2 * extent, segments, segments).rotateX(-Math.PI / 2);
  const { position, uv } = plane.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = position.getZ(i);
    position.setY(i, heights[i]);
    uv.setXY(i, 0.5 + x / 192, 0.5 - z / 192);
  }
  plane.computeVertexNormals();
  plane.setAttribute('color', new T.BufferAttribute(new Float32Array(heights.length * 3).fill(1), 3));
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

// Modify only the affected patch. Repeated passes compact soil up to a fixed depth.
export function imprint(
  mesh: T.PlaneGeometry,
  x: number,
  z: number,
  radius: number,
  depth: number,
  blast: boolean,
) {
  const { position, color, normal } = mesh.attributes;
  const x0 = Math.max(1, Math.floor((x - radius + extent) * resolution)),
    x1 = Math.min(segments - 1, Math.ceil((x + radius + extent) * resolution));
  const z0 = Math.max(1, Math.floor((z - radius + extent) * resolution)),
    z1 = Math.min(segments - 1, Math.ceil((z + radius + extent) * resolution));
  for (let row = z0; row <= z1; row++)
    for (let col = x0; col <= x1; col++) {
      const i = row * stride + col;
      const r = Math.hypot(position.getX(i) - x, position.getZ(i) - z) / radius;
      if (r >= 1) continue;
      const weight = (1 - r * r) ** 2;
      const bowl = blast ? weight - 0.24 * Math.exp(-(((r - 0.77) * 8) ** 2)) : weight;
      heights[i] = T.MathUtils.clamp(
        heights[i] - bowl * depth,
        initial[i] - (blast ? 0.5 : Math.max(0.085, initial[i] - heights[i])),
        initial[i] + 0.12,
      );
      position.setY(i, heights[i]);
      const value = Math.min(color.getX(i), 1 - (blast ? 0.96 : 0.31) * (1 - r * r));
      color.setXYZ(i, value, value, value);
    }
  const n = new T.Vector3();
  for (let row = z0; row <= z1; row++)
    for (let col = x0; col <= x1; col++) {
      const i = row * stride + col;
      n.set(heights[i - 1] - heights[i + 1], 1, heights[i - stride] - heights[i + stride]).normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
    }
  for (const attribute of [normal, color, position]) {
    // Three merges adjacent dirty ranges at the next upload.
    if (attribute instanceof T.BufferAttribute)
      for (let row = z0; row <= z1; row++)
        attribute.addUpdateRange(3 * (row * stride + x0), 3 * (x1 - x0 + 1));
    attribute.needsUpdate = true;
  }
}
