import { fresh, type Combat } from './combat';
import type { SimEvent, Tank } from './sim';

export interface Score {
  id: number;
  name: string;
  kills: number;
  deaths: number;
  connected: boolean;
  eliminated: boolean;
}

export type TankView = Score & ({ visible: false } | ({ visible: true } & Tank));

export interface LiveState {
  combat?: Combat;
  type: 'state';
  tick: number;
  field: number;
  countdown: number;
  remaining: number;
  done: boolean;
  winners: number[];
  tanks: TankView[];
  shots: { x: number; z: number; aim?: number }[];
  events: SimEvent[];
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function number(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function integer(value: unknown): value is number {
  return number(value) && Number.isSafeInteger(value) && value >= 0;
}

function seat(value: unknown): value is number {
  return integer(value) && value < 6;
}

function point(value: unknown): value is { x: number; z: number } {
  return record(value) && number(value.x) && number(value.z);
}

function event(value: unknown): value is SimEvent {
  return (
    record(value) &&
    (value.ricochet === undefined || typeof value.ricochet === 'boolean') &&
    (value.type === 'fire' || value.type === 'hit' || value.type === 'death') &&
    point(value)
  );
}

function readTank(value: unknown): TankView | undefined {
  if (!record(value)) return;
  const { id, name, kills, deaths, connected, eliminated, visible } = value;
  if (
    !seat(id) ||
    typeof name !== 'string' ||
    !integer(kills) ||
    !integer(deaths) ||
    typeof connected !== 'boolean' ||
    typeof eliminated !== 'boolean' ||
    typeof visible !== 'boolean'
  )
    return;
  const score = { id, name, kills, deaths, connected, eliminated };
  if (!visible) return { ...score, visible };
  const { x, z, yaw, aim, hp, respawn, shield, cooldown, vx, vz } = value;
  if (
    number(x) &&
    number(z) &&
    number(yaw) &&
    number(aim) &&
    number(hp) &&
    number(respawn) &&
    number(shield) &&
    number(cooldown) &&
    number(vx) &&
    number(vz)
  ) {
    return { ...score, visible, x, z, yaw, aim, hp, respawn, shield, cooldown, vx, vz };
  }
}

export function readLiveMessage(data: unknown): LiveState | { type: 'closed' } | undefined {
  if (typeof data !== 'string' || data.length > 32_768) return;
  try {
    const value: unknown = JSON.parse(data);
    if (!record(value)) return;
    if (value.type === 'closed') return { type: 'closed' };
    const { field = 0 } = value;
    if (!integer(field) || field >= 4) return;
    const { type, tick, countdown, remaining, done, winners, shots, events } = value;
    if (
      type !== 'state' ||
      !integer(tick) ||
      !number(countdown) ||
      !number(remaining) ||
      typeof done !== 'boolean' ||
      !Array.isArray(winners) ||
      !winners.every(seat) ||
      !Array.isArray(shots) ||
      !shots.every((s) => record(s) && (s.aim === undefined || number(s.aim)) && point(s)) ||
      !Array.isArray(events) ||
      !events.every(event) ||
      !Array.isArray(value.tanks) ||
      value.tanks.length < 2 ||
      value.tanks.length > 6
    )
      return;

    const tanks: TankView[] = [];
    for (const entry of value.tanks) {
      const tank = readTank(entry);
      if (!tank || tanks.some(({ id }) => tank.id === id)) return;
      tanks.push(tank);
    }
    const combat = value.combat;
    if (combat !== undefined) {
      if (
        !record(combat) ||
        !Array.isArray(combat.feed) ||
        !combat.feed.every((k) => record(k) && seat(k.attacker) && seat(k.victim)) ||
        !Array.isArray(combat.clouds) ||
        !combat.clouds.every(point) ||
        !Array.isArray(combat.kits) ||
        !combat.kits.every(point)
      )
        return;
      for (const [key, v] of Object.entries(fresh()))
        if (typeof v === 'number' && !number(combat[key])) return;
    }
    return {
      combat: combat as Combat | undefined,
      type,
      field,
      tick,
      countdown,
      remaining,
      done,
      winners,
      tanks,
      shots,
      events,
    };
  } catch {
    return;
  }
}
