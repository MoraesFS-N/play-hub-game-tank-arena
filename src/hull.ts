// Dimensions shared with the track meshes, in world units.
export const trackOffset = 1.03,
  treadWidth = 0.6,
  trackLength = 3.35;
const halfWidth = trackOffset + treadWidth / 2,
  halfLength = trackLength / 2;
type Wall = { x: number; z: number; w: number; d: number };

// Separating axes of the world-aligned cover and the rotated chassis.
// Return the smallest correction so a turn against a wall can still finish.
export function fitHull(x: number, z: number, yaw: number, walls: Wall[]) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    C = Math.abs(c),
    S = Math.abs(s);
  const extentX = C * halfWidth + S * halfLength,
    extentZ = S * halfWidth + C * halfLength;
  const limitX = 40 - extentX,
    limitZ = 40 - extentZ;
  x = Math.max(-limitX, Math.min(x, limitX));
  z = Math.max(-limitZ, Math.min(z, limitZ));
  for (const wall of walls) {
    // Include the projecting straps and a small clearance.
    const w = wall.w / 2 + 0.03,
      d = wall.d / 2 + 0.06;
    const dx = x - wall.x,
      dz = z - wall.z;
    const px = w + extentX - Math.abs(dx),
      pz = d + extentZ - Math.abs(dz);
    if (px <= 0 || pz <= 0) continue;
    const side = dx * c - dz * s,
      forward = dx * s + dz * c;
    const ps = halfWidth + w * C + d * S - Math.abs(side);
    const pf = halfLength + w * S + d * C - Math.abs(forward);
    if (ps <= 0 || pf <= 0) continue;
    const depth = Math.min(px, pz, ps, pf);
    if (depth === px) x += Math.sign(dx) * depth;
    else if (depth === pz) z += Math.sign(dz) * depth;
    else if (depth === ps) {
      x += Math.sign(side) * c * depth;
      z -= Math.sign(side) * s * depth;
    } else {
      x += Math.sign(forward) * s * depth;
      z += Math.sign(forward) * c * depth;
    }
  }
  return { x, z };
}
