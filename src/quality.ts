// Use sustained frame times, with longer recovery to avoid resolution oscillation.
export class Quality {
  level = 2;
  private frames = 0;
  private seconds = 0;
  sample(dt: number) {
    if (dt <= 0 || dt > 0.2) return false;
    this.frames++;
    this.seconds += dt;
    if (this.seconds < 2) return false;
    const fps = this.frames / this.seconds;
    if (fps > 55 && this.seconds < 6) return false;
    const next = fps < 43 ? Math.max(0, this.level - 1) : fps > 55 ? Math.min(2, this.level + 1) : this.level;
    this.frames = this.seconds = 0;
    if (next === this.level) return false;
    this.level = next;
    return true;
  }
}
