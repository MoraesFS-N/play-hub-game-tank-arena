import { spawns } from './layout';
import { fresh, blocked, stations, impact } from './combat';
import { profile } from './grade';
import fields from './fields.json';
import { fitHull } from './hull';
export const reloadSeconds = 1.5;
export const names = ['Você', 'Lobo', 'Cobra', 'Falcão', 'Urso', 'Corvo'];
export interface Tank {
  vx: number;
  vz: number;
  id: number;
  x: number;
  z: number;
  yaw: number;
  aim: number;
  hp: number;
  kills: number;
  deaths: number;
  respawn: number;
  shield: number;
  cooldown: number;
}

export interface Input {
  dx: number;
  dz: number;
  aim: number;
  fire: boolean;
  chassis?: number;
  ap?: boolean;
  smoke?: boolean;
}

interface Shot {
  bounced?: boolean;
  ap?: boolean;
  x: number;
  z: number;
  aim: number;
  owner: Tank;
}

export interface SimEvent {
  x: number;
  z: number;
  type: 'hit' | 'fire' | 'death';
  ricochet?: boolean;
}

export const walls = fields[0];
export const fieldNames = ['Serraria', 'Zona Zero', 'Fronteira', 'Inverno Vermelho'];
const radius = 1.4;
const arenaLimit = 40;
const maxStep = 1 / 60;
const shotSpeed = 54;
const botTurns = [0, 0.45, -0.45, 0.9, -0.9, 1.45, -1.45, 2, -2, Math.PI];

export function wallDistance(
  walls: (typeof fields)[number],
  x: number,
  z: number,
  dx: number,
  dz: number,
): number {
  let closest = Infinity;
  for (const wall of walls) {
    const halfW = wall.w / 2;
    const halfD = wall.d / 2;
    const offsetX = wall.x - x;
    const offsetZ = wall.z - z;
    if ((dx === 0 && Math.abs(offsetX) >= halfW) || (dz === 0 && Math.abs(offsetZ) >= halfD)) {
      continue;
    }
    const nearX = dx === 0 ? -Infinity : offsetX / dx - halfW / Math.abs(dx);
    const farX = dx === 0 ? Infinity : offsetX / dx + halfW / Math.abs(dx);
    const nearZ = dz === 0 ? -Infinity : offsetZ / dz - halfD / Math.abs(dz);
    const farZ = dz === 0 ? Infinity : offsetZ / dz + halfD / Math.abs(dz);
    const entry = Math.max(0, nearX, nearZ);
    if (entry <= Math.min(farX, farZ)) closest = Math.min(closest, entry);
  }
  return closest;
}

function canSee(
  walls: (typeof fields)[number],
  x: number,
  z: number,
  target: Pick<Tank, 'x' | 'z'>,
): boolean {
  const dx = target.x - x;
  const dz = target.z - z;
  const length = Math.hypot(dx, dz);
  return length === 0 || wallDistance(walls, x, z, dx / length, dz / length) >= length;
}

export class Sim {
  wet = false;
  stats = Array.from({ length: 6 }, fresh);
  combat = this.stats[0];
  private stationDelay = [0, 0, 0, 0];
  private smokeLife = 0;
  private locked = false;
  // The training camera sees over cover. Radar and bot targeting retain line of sight.
  inScene(t: Tank) {
    return t.id === 0 || !blocked(this.tanks[0], t, this.combat.clouds);
  }
  visible(t: Tank) {
    const player = this.tanks[0];
    if (t.id === 0) return true;
    if (blocked(player, t, this.combat.clouds)) return false;
    if (canSee(this.walls, player.x, player.z, t)) return true;
    // Sample inside the shot collider on either side of the center ray.
    const x = t.x - player.x,
      z = t.z - player.z;
    const distance = Math.hypot(x, z);
    if (distance > 24) return false;
    const scale = (radius * 0.9) / distance;
    return (
      canSee(this.walls, player.x, player.z, { x: t.x + z * scale, z: t.z - x * scale }) ||
      canSee(this.walls, player.x, player.z, { x: t.x - z * scale, z: t.z + x * scale })
    );
  }

  walls = walls;
  readonly tanks: Tank[] = spawns.map(({ x, z }, id) => {
    const yaw = Math.atan2(-x, -z);
    return {
      id,
      x,
      z,
      vx: 0,
      vz: 0,
      yaw,
      aim: yaw,
      hp: 100,
      kills: 0,
      deaths: 0,
      respawn: 0,
      shield: 2,
      cooldown: 0,
    };
  });
  shots: Shot[] = [];
  readonly events: SimEvent[] = [];
  remaining = 300;
  done = false;

  step(dt: number, input: Input): void {
    this.events.length = 0;
    if (this.done || !Number.isFinite(dt) || dt <= 0) return;
    let advance = Math.min(dt, this.remaining);
    while (advance > 1e-8 && !this.done) {
      const delta = Math.min(maxStep, advance);
      this.remaining = Math.max(0, this.remaining - delta);
      advance -= delta;
      if (!this.locked) {
        this.combat.chassis = input.chassis ?? 1;
        this.locked = true;
      }
      this.stationDelay = this.stationDelay.map((v) => Math.max(0, v - delta));
      this.combat.kits = stations.filter((_, i) => !this.stationDelay[i]);
      this.combat.smokeDelay = Math.max(0, this.combat.smokeDelay - delta);
      if ((this.smokeLife -= delta) <= 0) this.combat.clouds.length = 0;
      if (input.smoke && this.tanks[0].hp && !this.combat.smokeDelay) {
        const { x, z } = this.tanks[0];
        this.combat.clouds = [{ x, z }];
        this.smokeLife = 5;
        this.combat.smokeDelay = 20;
      }
      for (const tank of this.tanks) this.updateTank(tank, delta, input);
      this.updateShots(delta);
    }
    if (this.remaining < 1e-8) {
      this.remaining = 0;
      this.done = true;
    }
  }

  private updateTank(tank: Tank, dt: number, input: Input): void {
    if (tank.hp === 0) {
      tank.respawn = Math.max(0, tank.respawn - dt);
      if (tank.respawn < 1e-8) this.respawnTank(tank);
      return;
    }
    const stat = this.stats[tank.id];
    stat.faultTime = Math.max(0, stat.faultTime - dt);
    if (!stat.faultTime) stat.fault = 0;
    stations.forEach(({ x, z }, i) => {
      if (!this.stationDelay[i] && (tank.hp < 100 || stat.fault) && Math.hypot(tank.x - x, tank.z - z) < 2) {
        tank.hp = Math.min(100, tank.hp + 40);
        stat.fault = stat.faultTime = 0;
        this.stationDelay[i] = 25;
      }
    });
    tank.shield = Math.max(0, tank.shield - dt);
    tank.cooldown = Math.max(0, tank.cooldown - dt * (stat.fault === 3 ? 0.55 : 1));
    const { dx, dz, aim, fire } = tank.id === 0 ? input : this.botInput(tank);
    if (Number.isFinite(aim)) tank.aim = aim;
    const length = Math.hypot(dx, dz);
    const moving = Number.isFinite(length) && length > 0.12;
    const field = fields.indexOf(this.walls);
    const rise = moving
      ? profile(tank.x + dx / length, tank.z + dz / length, this.walls, field) -
        profile(tank.x, tank.z, this.walls, field)
      : 0;
    const traction = this.wet ? 0.52 : 1;
    const grade = 1 - Math.min(0.32, Math.max(0, rise - 0.08));
    const speed = moving
      ? ((1.25 - 0.25 * stat.chassis) * (stat.fault === 2 ? 0.55 : 1) * (grade * (tank.id === 0 ? 8 : 6))) /
        Math.max(1, length)
      : 0;
    const changeX = (moving ? dx * speed : 0) - tank.vx,
      changeZ = (moving ? dz * speed : 0) - tank.vz;
    const blend = Math.min(
      1,
      ((moving ? 34 : 55) * dt * traction) / Math.max(0.001, Math.hypot(changeX, changeZ)),
    );
    tank.vx += changeX * blend;
    tank.vz += changeZ * blend;
    if (moving) {
      const delta = Math.atan2(dx, dz) - tank.yaw;
      const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
      const limit = (stat.fault === 1 ? 2 : 7) * dt;
      const yaw = tank.yaw + Math.max(-limit, Math.min(turn, limit));
      const pose = fitHull(tank.x, tank.z, yaw, this.walls);
      if (this.canMove(tank, pose.x, pose.z, yaw)) Object.assign(tank, pose, { yaw });
    }
    const x = tank.x + tank.vx * dt,
      z = tank.z + tank.vz * dt;
    if (this.canMove(tank, x, tank.z)) tank.x = x;
    else tank.vx = 0;
    if (this.canMove(tank, tank.x, z)) tank.z = z;
    else tank.vz = 0;
    if (fire && tank.cooldown < 1e-8) {
      this.shots.push({ x: tank.x, z: tank.z, aim: tank.aim, owner: tank, ap: tank.id === 0 && input.ap });
      stat.fired++;
      tank.cooldown = tank.id === 0 && input.ap ? 2 : reloadSeconds;
      tank.shield = 0;
      const sx = Math.sin(tank.aim),
        sz = Math.cos(tank.aim);
      tank.vx -= sx * 2.8;
      tank.vz -= sz * 2.8;
      const muzzle = Math.min(3.12, wallDistance(this.walls, tank.x, tank.z, sx, sz) - 0.08);
      this.events.push({ x: tank.x + sx * muzzle, z: tank.z + sz * muzzle, type: 'fire' });
    }
  }

  private canMove(tank: Tank, x: number, z: number, yaw = tank.yaw): boolean {
    const pose = fitHull(x, z, yaw, this.walls);
    if (Math.abs(pose.x - x) > 1e-7 || Math.abs(pose.z - z) > 1e-7) return false;
    return !this.tanks.some(
      (other) =>
        other !== tank && other.hp > 0 && (x - other.x) ** 2 + (z - other.z) ** 2 < (2 * radius) ** 2,
    );
  }

  private cover = new Map<number, { x: number; z: number }>();
  private nextScan = new Map<number, number>();

  // During reload, sample short, traversable paths into the shadow of a wall.
  private seekCover(tank: Tank, enemy: Tank) {
    if ((this.nextScan.get(tank.id) ?? Infinity) > this.remaining) {
      this.nextScan.set(tank.id, this.remaining - 0.22);
      const range = Math.min(7, tank.cooldown * 6);
      for (let d = 2; d <= range; d += 1.5) {
        for (let j = 0; j < 16; j++) {
          const angle = tank.yaw + (j * Math.PI) / 8;
          const dx = Math.sin(angle),
            dz = Math.cos(angle);
          const x = tank.x + dx * d,
            z = tank.z + dz * d;
          if (canSee(this.walls, x, z, enemy) || wallDistance(this.walls, tank.x, tank.z, dx, dz) <= d)
            continue;
          if (
            !this.canMove(tank, x, z, angle) ||
            !this.canMove(tank, x - (dx * d) / 2, z - (dz * d) / 2, angle)
          )
            continue;
          this.cover.set(tank.id, { x, z });
          return;
        }
      }
    }
  }

  private botInput(tank: Tank): Input {
    let closest = Infinity;
    let target: Tank | undefined;
    let visible = false;
    for (const other of this.tanks) {
      if (other === tank || other.hp <= 0) continue;
      const clear = !blocked(tank, other, this.combat.clouds) && canSee(this.walls, tank.x, tank.z, other);
      const distance = Math.hypot(other.x - tank.x, other.z - tank.z) + (clear ? 0 : 16);
      if (distance >= closest) continue;
      target = other;
      closest = distance;
      visible = clear;
    }
    if (!target) return { dx: 0, dz: 0, aim: tank.aim, fire: false };

    if (tank.cooldown < 0.2) this.cover.delete(tank.id);
    else if (visible && !this.cover.has(tank.id) && tank.cooldown > 0.4) this.seekCover(tank, target);
    const spot = this.cover.get(tank.id);
    if (spot) {
      const dx = spot.x - tank.x,
        dz = spot.z - tank.z;
      const distance = Math.hypot(dx, dz);
      const aim = visible ? Math.atan2(target.x - tank.x, target.z - tank.z) : tank.aim;
      if (distance > 0.45) return { dx: dx / distance, dz: dz / distance, aim, fire: false };
      if (!visible) return { dx: 0, dz: 0, aim, fire: false };
      this.cover.delete(tank.id);
    }
    const bearing = Math.atan2(target.x - tank.x, target.z - tank.z);
    let heading = bearing;
    if (visible && closest < 24) {
      const orbit = Math.floor((300 - this.remaining) / 6 + tank.id) % 2 ? 1 : -1;
      heading += orbit * (closest < 10 ? 2.1 : 1.35);
    }
    const side = tank.id % 2 ? 1 : -1;
    const turn = botTurns.find((offset) => {
      const angle = heading + offset * side;
      const dx = Math.sin(angle);
      const dz = Math.cos(angle);
      return (
        this.canMove(tank, tank.x + dx * 2.4, tank.z + dz * 2.4, angle) &&
        wallDistance(this.walls, tank.x, tank.z, dx, dz) > 2.8
      );
    });
    const angle = heading + (turn ?? 0) * side;
    const drift = Math.sin(this.remaining * 2 + tank.id) * (0.018 + closest * 0.001);
    return {
      dx: turn === undefined ? 0 : Math.sin(angle),
      dz: turn === undefined ? 0 : Math.cos(angle),
      aim: bearing + drift,
      fire: visible && closest < 36 && target.shield <= 0.05,
    };
  }

  private respawnTank(tank: Tank): void {
    let best = spawns[tank.id];
    let bestScore = -Infinity;
    for (const spawn of spawns) {
      if (!this.canMove(tank, spawn.x, spawn.z, Math.atan2(-spawn.x, -spawn.z))) continue;
      let distance = Infinity;
      let visible = 0;
      for (const other of this.tanks) {
        if (other.hp === 0) continue;
        distance = Math.min(distance, Math.hypot(other.x - spawn.x, other.z - spawn.z));
        if (canSee(this.walls, spawn.x, spawn.z, other)) visible++;
      }
      const score = distance - visible * 12;
      if (score > bestScore) {
        best = spawn;
        bestScore = score;
      }
    }
    if (bestScore === -Infinity) return;
    const yaw = Math.atan2(-best.x, -best.z);
    this.cover.delete(tank.id);
    this.nextScan.delete(tank.id);
    this.stats[tank.id].fault = this.stats[tank.id].faultTime = 0;
    Object.assign(tank, best, { vx: 0, vz: 0, hp: 100, respawn: 0, shield: 2, cooldown: 0, yaw, aim: yaw });
  }

  private updateShots(dt: number): void {
    const travel = dt * shotSpeed;
    this.shots = this.shots.filter((shot) => {
      if (this.done) return false;
      const dx = Math.sin(shot.aim);
      const dz = Math.cos(shot.aim);
      let distance = wallDistance(this.walls, shot.x, shot.z, dx, dz);
      let victim: Tank | undefined;
      for (const tank of this.tanks) {
        if (tank === shot.owner || tank.hp === 0) continue;
        const x = tank.x - shot.x;
        const z = tank.z - shot.z;
        const along = x * dx + z * dz;
        const across = x * dz - z * dx;
        if (along < -radius || Math.abs(across) > radius) continue;
        const halfChord = Math.sqrt(radius ** 2 - across ** 2);
        if (along + halfChord < 0) continue;
        const entry = Math.max(0, along - halfChord);
        if (entry >= distance) continue;
        distance = entry;
        victim = tank;
      }
      shot.x += dx * Math.min(distance, travel);
      shot.z += dz * Math.min(distance, travel);
      if (distance <= travel) {
        this.events.push({ x: shot.x, z: shot.z, type: 'hit' });
        if (!victim && !shot.bounced) {
          for (const w of this.walls) {
            const u = Math.abs(shot.x - w.x) - w.w / 2,
              v = Math.abs(shot.z - w.z) - w.d / 2;
            const side = Math.abs(u) < 1e-6 && v < 0 && Math.abs(dx) < 0.4;
            const end = Math.abs(v) < 1e-6 && u < 0 && Math.abs(dz) < 0.4;
            if (!side && !end) continue;
            shot.aim = Math.atan2(side ? -dx : dx, end ? -dz : dz);
            shot.x += Math.sin(shot.aim) * 0.001;
            shot.z += Math.cos(shot.aim) * 0.001;
            this.events[this.events.length - 1].ricochet = true;
            shot.bounced = true;
            return true;
          }
        }
        if (victim && victim.shield <= 0) this.damage(victim, shot);
        return false;
      }
      return Math.abs(shot.x) < arenaLimit && Math.abs(shot.z) < arenaLimit;
    });
  }

  private damage(victim: Tank, shot: Shot) {
    const attacker = shot.owner,
      v = this.stats[victim.id],
      a = this.stats[attacker.id];
    const { power, fault } = impact(-Math.cos(shot.aim - victim.yaw), !!shot.ap, v.chassis);
    v.fault = fault;
    v.faultTime = 4;
    v.bearing = shot.aim + Math.PI;
    a.hits++;
    a.damage += Math.min(power, victim.hp);
    victim.hp = Math.max(0, victim.hp - power);
    if (victim.hp > 0) return;
    victim.deaths++;
    v.streak = 0;
    a.best = Math.max(a.best, ++a.streak);
    this.combat.feed.push({ attacker: attacker.id, victim: victim.id });
    victim.respawn = 4;
    attacker.kills++;
    this.events.push({ x: victim.x, z: victim.z, type: 'death' });
    this.done = attacker.kills >= 10;
  }
}
