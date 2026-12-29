import * as T from 'three';
export type Weather = 'clear' | 'rain' | 'fog';
export function sky(
  world: T.Scene,
  sun: T.DirectionalLight,
  floor: T.MeshStandardMaterial,
  haze: T.Fog,
  field: number,
) {
  const winter = field === 3;
  let mode: Weather = 'clear';
  const rain = new T.BufferGeometry();
  const data = new Float32Array(1200 * 6);
  const pos = new T.BufferAttribute(data, 3).setUsage(T.DynamicDrawUsage);
  rain.setAttribute('position', pos);
  const drops = new T.LineSegments(
    rain,
    new T.LineBasicMaterial({ color: 0xd0eafa, transparent: true, opacity: 0.32, depthWrite: false }),
  );
  drops.frustumCulled = false;
  world.add(drops);
  const snow = new T.Points(
    rain,
    new T.PointsMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.87,
      size: 0.13,
      depthWrite: false,
    }),
  );
  snow.frustumCulled = false;
  world.add(snow);
  for (let i = 0; i < data.length; i += 6) {
    data[i] = Math.random() * 76 - 38;
    data[i + 1] = Math.random() * 18;
    data[i + 2] = Math.random() * 60 - 30;
  }
  function set(next: Weather) {
    mode = next;
    sun.color.set(winter ? 0xddeeff : next === 'clear' ? 0xffdfbc : 0xc7deff);
    sun.intensity = next === 'clear' ? 2.45 : next === 'rain' ? 1.35 : 1.75;
    floor.roughness = winter ? 0.32 : next === 'rain' ? 0.48 : 1;
    floor.color.set(next === 'rain' ? 0xadbcc5 : 0xffffff);
    haze.color.set(winter ? 0xe1ecff : field === 2 ? 0xe7c79d : next === 'fog' ? 0xc4ced1 : 0x9eafbd);
  }
  function update(
    dt: number,
    x: number,
    z: number,
    scale: number,
    level: number,
    reduced: boolean,
    phase: number,
  ) {
    const overcast = 0.5 - 0.5 * Math.cos(phase);
    sun.intensity = (mode === 'rain' ? 1.35 : mode === 'fog' ? 1.75 : 2.45) * (1 - 0.37 * overcast);
    haze.near = (mode === 'fog' ? 32 : mode === 'rain' ? 38 : 47) + Math.hypot(29, 21) * (scale - 1);
    haze.near -= 5 * overcast;
    haze.far = haze.near + (mode === 'fog' ? 28 : 44);
    snow.visible = winter && mode === 'rain' && !reduced;
    drops.visible = !winter && mode === 'rain' && !reduced;
    if (snow.visible) {
      snow.position.set(x, 0, z);
      const count = [450, 780, 1200][level];
      rain.setDrawRange(0, count * 2);
      for (let i = 0; i < count * 6; i += 3) {
        data[i] += dt * (6 + Math.sin(i + data[i + 1]));
        data[i + 1] -= dt * (4 + (i % 5));
        if (data[i + 1] < 0 || data[i] > 38) {
          data[i + 1] = 18;
          data[i] = Math.random() * 76 - 38;
          data[i + 2] = Math.random() * 60 - 30;
        }
      }
      pos.needsUpdate = true;
      return;
    }
    if (!drops.visible) return;
    drops.position.set(x, 0, z);
    const count = Math.floor([360, 720, 1200][level] * (0.52 + 0.48 * overcast));
    rain.setDrawRange(0, count * 2);
    for (let i = 0; i < count * 6; i += 6) {
      data[i] += dt * 3;
      data[i + 1] -= dt * 19;
      if (data[i + 1] < 0 || data[i] > 38) {
        data[i + 1] = 18;
        data[i] = Math.random() * 76 - 38;
        data[i + 2] = Math.random() * 60 - 30;
      }
      data[i + 3] = data[i] - 0.14;
      data[i + 4] = data[i + 1] + 0.88;
      data[i + 5] = data[i + 2];
    }
    pos.needsUpdate = true;
  }
  set(winter ? 'rain' : 'clear');
  return {
    set,
    update,
    dispose() {
      snow.material.dispose();
      rain.dispose();
      drops.material.dispose();
    },
  };
}
