export type Point = { x: number; z: number };
export type Combat = {
  chassis: number;
  fault: number;
  faultTime: number;
  bearing: number;
  fired: number;
  hits: number;
  damage: number;
  streak: number;
  best: number;
  smokeDelay: number;
  clouds: Point[];
  kits: Point[];
  feed: { attacker: number; victim: number }[];
};
export const stations = [
  { x: -33, z: -32 },
  { x: 33, z: -32 },
  { x: 33, z: 31 },
  { x: -33, z: 31 },
];
export const classes = [1, 1, 0, 0, 2, 2];
export function fresh(): Combat {
  return {
    chassis: 1,
    fault: 0,
    faultTime: 0,
    bearing: 0,
    fired: 0,
    hits: 0,
    damage: 0,
    streak: 0,
    best: 0,
    smokeDelay: 0,
    clouds: [],
    kits: stations,
    feed: [],
  };
}
export function blocked(a: Point, b: Point, clouds: Point[]) {
  const x = b.x - a.x,
    z = b.z - a.z,
    d = x * x + z * z;
  return (
    d > 4 &&
    clouds.some((c) => {
      const t = Math.max(0, Math.min(1, ((c.x - a.x) * x + (c.z - a.z) * z) / d));
      return Math.hypot(c.x - a.x - t * x, c.z - a.z - t * z) < 4;
    })
  );
}
export function impact(facing: number, ap: boolean, chassis: number) {
  const fault = facing > 0.82 ? 3 : facing < -0.82 ? 2 : 1;
  return { fault, power: (ap ? 42 : fault === 3 ? 25 : fault === 2 ? 48 : 35) + 5 * (1 - chassis) };
}
