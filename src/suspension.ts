import type { Tank } from './sim';

export class Suspension {
  private vx = 0;
  private vz = 0;
  pitch = 0;
  roll = 0;
  reset() {
    this.vx = this.vz = this.pitch = this.roll = 0;
  }
  update(tank: Tank, dt: number) {
    if (dt <= 0) return;
    // Filter velocity changes across render frames, including repeated network frames.
    const decay = Math.exp(-dt * 11);
    const dx = tank.vx - this.vx,
      dz = tank.vz - this.vz;
    this.vx = tank.vx;
    this.vz = tank.vz;
    const s = Math.sin(tank.yaw),
      c = Math.cos(tank.yaw);
    const tilt = (angle: number, change: number) =>
      Math.max(-0.042, Math.min(0.042, angle * decay + change * 0.009));
    this.pitch = tilt(this.pitch, -dx * s - dz * c);
    this.roll = tilt(this.roll, dx * c - dz * s);
  }
}
