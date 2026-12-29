import { it, expect } from 'vitest';
import { impact, blocked } from './combat';
import { Sim } from './sim';
const idle = { dx: 0, dz: 0, aim: 0, fire: false };
it('resolves directional plates, chassis modifiers and ammunition', () => {
  expect(impact(1, false, 1)).toEqual({ power: 25, fault: 3 });
  expect(impact(0, false, 0)).toEqual({ power: 40, fault: 1 });
  expect(impact(-1, false, 2)).toEqual({ power: 43, fault: 2 });
  expect(impact(1, true, 1).power).toBe(42);
});
it('smoke interrupts visibility for five seconds and cannot be spammed', () => {
  const sim = new Sim();
  sim.step(0.1, { ...idle, smoke: true, chassis: 2 });
  expect(blocked(sim.tanks[0], { x: 5, z: -32 }, sim.combat.clouds)).toBe(true);
  sim.step(5.1, { ...idle, smoke: true, chassis: 0 });
  expect(sim.combat.clouds).toHaveLength(0);
  expect(sim.combat.chassis).toBe(2);
});
it('restores health and clears a breakdown only once per kit', () => {
  const sim = new Sim(),
    t = sim.tanks[0];
  Object.assign(t, { x: -33, z: 31, hp: 30 });
  Object.assign(sim.combat, { fault: 2, faultTime: 3 });
  sim.step(0.1, idle);
  expect(t.hp).toBe(70);
  expect(sim.combat.fault).toBe(0);
  expect(sim.combat.kits).toHaveLength(3);
});

import { attackerOf } from './visibility';
it('keeps the death camera on the last personal attacker during concurrent kills', () => {
  const feed = [
    { attacker: 0, victim: 1 },
    { attacker: 2, victim: 1 },
    { attacker: 1, victim: 3 },
  ];
  expect(attackerOf(feed, 1)).toBe(2);
  expect(attackerOf(feed, 0)).toBeUndefined();
});
