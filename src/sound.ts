import type { SceneState } from './scene';
import type { Tank } from './sim';

export function spatial(listener: Tank, x: number, z: number) {
  const dx = x - listener.x,
    dz = z - listener.z;
  return { pan: Math.tanh(dx / 11), gain: 1 / (1 + (dx * dx + dz * dz) / 150) };
}

// Procedural engine loops and short transients. Only projected tanks are audible.
export function sound(state: SceneState, player: number) {
  let context: AudioContext | undefined;
  let bus: GainNode;
  let noise: AudioBuffer;
  let enabled = true;
  let playing = false;
  const motors = new Map<number, { motor: OscillatorNode; volume: GainNode; position: StereoPannerNode }>();
  function mix() {
    if (context)
      bus.gain.setTargetAtTime(enabled && playing && !document.hidden ? 0.6 : 0, context.currentTime, 0.022);
  }
  function unlock() {
    if (!enabled || !window.AudioContext) return;
    if (!context) {
      context = new AudioContext();
      const compressor = context.createDynamicsCompressor();
      bus = context.createGain();
      bus.gain.value = 0;
      bus.connect(compressor).connect(context.destination);
      noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      mix();
    }
    if (context.state === 'suspended') void context.resume().catch(() => {});
  }
  let nextDistant = 5;
  function update() {
    const ctx = context;
    if (!ctx || !enabled || !playing || document.hidden) return;
    const me = state.tanks[player];
    const now = ctx.currentTime;
    if (now > nextDistant) {
      nextDistant = now + 6 + Math.random() * 9;
      const shot = ctx.createBufferSource(),
        bass = ctx.createBiquadFilter(),
        gain = ctx.createGain(),
        pan = ctx.createStereoPanner();
      shot.buffer = noise;
      shot.loop = true;
      bass.frequency.value = 135;
      pan.pan.value = Math.random() * 2 - 1;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
      shot.connect(bass).connect(gain).connect(pan).connect(bus);
      shot.start();
      shot.stop(now + 1.5);
    }
    for (const [id, voice] of motors) {
      if (!me || !state.tanks[id]?.hp) voice.volume.gain.setTargetAtTime(0, now, 0.015);
    }
    if (!me) return;
    for (const t of state.tanks) {
      if (!t?.hp) continue;
      let voice = motors.get(t.id);
      if (!voice) {
        const motor = ctx.createOscillator(),
          volume = ctx.createGain(),
          position = ctx.createStereoPanner();
        volume.gain.value = 0;
        motor.type = 'triangle';
        motor.connect(volume).connect(position).connect(bus);
        const rumble = ctx.createBufferSource(),
          exhaust = ctx.createBiquadFilter();
        rumble.buffer = noise;
        rumble.loop = true;
        exhaust.frequency.value = 180;
        exhaust.Q.value = 3;
        rumble.connect(exhaust).connect(volume);
        rumble.start(0, t.id / 6);
        motor.start();
        voice = { motor, volume, position };
        motors.set(t.id, voice);
      }
      const { pan, gain } = spatial(me, t.x, t.z);
      const speed = Math.hypot(t.vx, t.vz);
      voice.motor.frequency.setTargetAtTime(47 + t.id * 1.2 + speed * 5, now, 0.12);
      voice.position.pan.setTargetAtTime(pan, now, 0.04);
      voice.volume.gain.setTargetAtTime((0.046 + speed * 0.008) * gain, now, 0.07);
    }
  }
  function effects() {
    const ctx = context,
      me = state.tanks[player];
    if (!ctx || !me || !enabled || !playing || document.hidden || ctx.state !== 'running') return;
    for (const e of state.events) {
      const { pan, gain } = spatial(me, e.x, e.z);
      const now = ctx.currentTime,
        death = e.type === 'death',
        hit = e.type === 'hit',
        duration = death ? 0.86 : hit ? 0.18 : 0.4;
      const pos = ctx.createStereoPanner(),
        level = ctx.createGain(),
        tone = ctx.createOscillator(),
        rush = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter();
      pos.pan.value = pan;
      level.gain.setValueAtTime(0, now);
      level.gain.linearRampToValueAtTime(gain * (death ? 0.69 : hit ? 0.21 : 0.43), now + 0.006);
      level.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      level.connect(pos).connect(bus);
      tone.frequency.setValueAtTime(hit ? 840 : death ? 102 : 156, now);
      tone.frequency.exponentialRampToValueAtTime(hit ? 147 : 34, now + duration * 0.65);
      rush.buffer = noise;
      filter.frequency.setValueAtTime(hit ? 5200 : 3000, now);
      filter.frequency.exponentialRampToValueAtTime(145, now + duration);
      rush.connect(filter).connect(level);
      tone.connect(level);
      for (const source of [rush, tone]) {
        source.start(now);
        source.stop(now + duration);
      }
    }
  }
  document.addEventListener('visibilitychange', mix);
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  return {
    effects,
    update,
    play(value: boolean) {
      playing = value;
      mix();
    },
    toggle() {
      enabled = !enabled;
      unlock();
      mix();
      return enabled;
    },
    dispose() {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      document.removeEventListener('visibilitychange', mix);
      void context?.close();
    },
  };
}
