import { describe, expect, it } from 'vitest';
import { Sim } from './sim';

const idle = { dx: 0, dz: 0, aim: 0, fire: false };
const fire = { ...idle, aim: Math.PI / 2, fire: true };

function duel() {
  const sim = new Sim();
  const [player, target, ...bots] = sim.tanks;
  for (const bot of bots) Object.assign(bot, { hp: 0, respawn: 500 });
  Object.assign(player, { x: -4, z: 9 });
  Object.assign(target, { x: 0, z: 9, shield: 0, cooldown: 10 });
  return { sim, player, target };
}

describe('offline arena simulation', () => {
  it('starts a five-minute round with six protected tanks and stops at expiry', () => {
    const sim = new Sim();
    expect(sim.remaining).toBe(300);
    expect(sim.tanks).toHaveLength(6);
    expect(sim.tanks.every((tank) => tank.hp === 100 && tank.shield === 2)).toBe(true);
    sim.remaining = 0.25;
    sim.step(1, idle);
    expect(sim.done).toBe(true);
    expect(sim.remaining).toBe(0);
    sim.step(1, fire);
    expect(sim.events).toEqual([]);
  });

  it('keeps vehicles inside the arena and out of cover', () => {
    const { sim, player, target } = duel();
    Object.assign(target, { hp: 0, respawn: 500 });
    Object.assign(player, { x: -5, z: -9 });
    sim.step(1, { ...idle, dz: 1 });
    expect(player.z).toBeLessThanOrEqual(-7.735);
    expect(player.z).toBeGreaterThan(-7.87);
    sim.step(6, { ...idle, dx: 1 });
    expect(player.x).toBeGreaterThan(38.18);
    expect(player.x).toBeLessThanOrEqual(38.325);
  });

  it('applies 35 damage, drops the shooter shield, and blocks shots during reload', () => {
    const { sim, player, target } = duel();
    sim.step(0.1, fire);
    expect(target.hp).toBe(65);
    expect(player.shield).toBe(0);
    expect(sim.events.map(({ type }) => type)).toEqual(['fire', 'hit']);
    sim.step(1.3, fire);
    expect(sim.events.some(({ type }) => type === 'fire')).toBe(false);
    sim.step(0.15, fire);
    expect(sim.events.filter(({ type }) => type === 'fire')).toHaveLength(1);
  });

  it('absorbs projectiles in cover or on a protected vehicle', () => {
    const { sim, player, target } = duel();
    target.shield = 2;
    sim.step(0.15, fire);
    expect(target.hp).toBe(100);
    expect(sim.shots).toHaveLength(0);

    Object.assign(player, { x: -17, z: 0, cooldown: 0 });
    Object.assign(target, { x: 6, z: 0, shield: 0 });
    sim.step(0.2, fire);
    expect(target.hp).toBe(100);
    expect(sim.events.map(({ type }) => type)).toContain('hit');
    expect(sim.shots).toHaveLength(0);
  });

  it('awards one kill, then brings the destroyed vehicle back with protection', () => {
    const { sim, player, target } = duel();
    target.hp = 35;
    sim.step(0.1, fire);
    expect([player.kills, target.hp, target.deaths]).toEqual([1, 0, 1]);
    sim.step(3.8, idle);
    expect(target.hp).toBe(0);
    sim.step(0.3, idle);
    expect(target.hp).toBe(100);
    expect(target.shield).toBeGreaterThan(1.5);
  });

  it('ends immediately on the tenth kill', () => {
    const { sim, player, target } = duel();
    player.kills = 9;
    target.hp = 1;
    sim.step(0.1, fire);
    expect(player.kills).toBe(10);
    expect(sim.done).toBe(true);
    expect(sim.remaining).toBeGreaterThan(0);
  });

  it('lets bots move around the arena and score without player participation', () => {
    const sim = new Sim();
    sim.step(45, idle);
    expect(sim.tanks.slice(1).filter((tank) => tank.kills > 0).length).toBeGreaterThan(0);
  });
});

it('accelerates gradually, takes the short turn, brakes and stops without drift', () => {
  const { sim, player, target } = duel();
  Object.assign(target, { hp: 0, respawn: 500 });
  Object.assign(player, { yaw: Math.PI - 0.05, x: 0, z: 15 });
  sim.step(1 / 60, { ...idle, dx: -0.1, dz: -1 });
  expect(player.yaw).toBeGreaterThan(Math.PI - 0.05);
  expect(Math.hypot(player.vx, player.vz)).toBeLessThan(1);
  sim.step(0.5, { ...idle, dx: 1, dz: 1 });
  // This route climbs the shoulder north of the central road.
  expect(Math.hypot(player.vx, player.vz)).toBeGreaterThan(6);
  expect(Math.hypot(player.vx, player.vz)).toBeLessThan(8);
  sim.step(0.2, idle);
  const stopped = [player.x, player.z];
  sim.step(1, { ...idle, dx: 0.09 });
  expect([player.x, player.z]).toEqual(stopped);
});

it('keeps both track corners clear while turning against the central wall', () => {
  const { sim, player, target } = duel();
  Object.assign(target, { hp: 0, respawn: 500 });
  Object.assign(player, { x: -5, z: -7.74, yaw: 0 });
  for (let i = 0; i < 60; i++) {
    sim.step(1 / 60, { ...idle, dx: 1, dz: 1 });
    const reach = 1.33 * Math.abs(Math.sin(player.yaw)) + 1.675 * Math.abs(Math.cos(player.yaw));
    expect(player.z + reach).toBeLessThanOrEqual(-6.05);
  }
  expect(player.yaw).toBeCloseTo(Math.PI / 4);
  expect(player.x).toBeGreaterThan(-2);
});

it('keeps the muzzle flash in front of nearby cover', () => {
  const { sim, player } = duel();
  Object.assign(player, { x: -15.5, z: 0, yaw: Math.PI / 2 });
  sim.step(1 / 60, fire);
  expect(sim.events[0].x).toBeGreaterThan(-15);
  expect(sim.events[0].x).toBeLessThan(-13);
});

it('ducks behind the central wall during reload without shooting through it', () => {
  const { sim, player, target } = duel();
  Object.assign(player, { x: -20, z: 4.5, shield: 0 });
  Object.assign(target, { x: 0, z: 10, cooldown: 1.45 });
  sim.step(1, idle);
  expect(4.5 + ((target.z - 4.5) * 7) / (target.x + 20)).toBeLessThan(6);
  expect(target.z).toBeGreaterThan(6);
  expect(sim.shots).toHaveLength(0);
});

it('kicks the chassis back and extends braking on wet ground', () => {
  const { sim, player } = duel();
  sim.step(1 / 60, fire);
  expect(player.vx).toBeLessThan(0);
  const brake = (wet: boolean) => {
    const { sim, player } = duel();
    sim.wet = wet;
    player.vx = 8;
    sim.step(0.15, idle);
    return player.x;
  };
  expect(brake(true)).toBeGreaterThan(brake(false));
});
it('reflects glancing shots once but absorbs frontal hits', () => {
  const { sim, player } = duel();
  sim.shots = [
    { owner: player, x: -8, z: 6.08, aim: Math.PI / 2 + 0.2 },
    { owner: player, x: -8, z: 6.1, aim: Math.PI },
  ];
  sim.step(1 / 60, idle);
  expect(sim.shots).toHaveLength(1);
  expect(sim.shots[0].bounced).toBe(true);
  expect(sim.events.filter((e) => e.ricochet)).toHaveLength(1);
  expect(Math.cos(sim.shots[0].aim)).toBeGreaterThan(0);
});
