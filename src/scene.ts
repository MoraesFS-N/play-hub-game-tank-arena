import { tracks } from './tracks';
import { fitHull, trackOffset, treadWidth, trackLength } from './hull';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { reloadSeconds, names, walls, type SimEvent, type Tank } from './sim';

type SceneTank = Tank & { name?: string };
export interface SceneState {
  tanks: (SceneTank | undefined)[];
  events: SimEvent[];
  shots: { x: number; z: number }[];
}

function lerpAngle(from: number, to: number, alpha: number) {
  const delta = to - from;
  return from + Math.atan2(Math.sin(delta), Math.cos(delta)) * alpha;
}

function terrain() {
  const c = document.createElement('canvas');
  c.width = c.height = 1536;
  const g = c.getContext('2d')!,
    data = g.createImageData(c.width, c.width);
  for (let i = 0; i < data.data.length; i += 4) {
    const x = ((i / 4) % 1536) / 8 - 96,
      z = Math.floor(i / 6144) / 8 - 96;
    const r = Math.min(
      Math.abs(x + 4 * Math.sin(z / 9)),
      Math.abs(z - 3 * Math.sin(x / 8)),
      Math.abs(Math.hypot(x, z) - 27),
    );
    const noise = Math.random() * 32 + 6 * Math.sin(x * 2 + Math.sin(z * 3)) + 7 * Math.cos(z + x * 0.3);
    const road = T.MathUtils.smoothstep(r + Math.random() * 1.4, 3, 6);
    const v = noise + (r > 1 && r < 1.55 ? -19 : 0);
    data.data.set([137 + v - 63 * road, 110 + v - 23 * road, 76 + v - 35 * road, 255], i);
  }
  g.putImageData(data, 0, 0);
  // Worn patches, stones and grass tufts baked into the ground once.
  for (let i = 0; i < 32000; i++) {
    const x = 395 + Math.random() * 746,
      y = 395 + Math.random() * 746;
    g.fillStyle = ['#43351f44', '#af9b6244', '#373e2766', '#cdba8938'][i % 4];
    g.beginPath();
    g.ellipse(x, y, 0.35 + Math.random(), 0.7 + Math.random() * 2, Math.random() * 3, 0, 2 * Math.PI);
    g.fill();
  }
  for (const { x, z, w, d } of walls) {
    g.shadowColor = '#191809aa';
    g.shadowBlur = 9;
    g.fillStyle = '#302c20';
    g.fillRect(768 + 8 * x - 4 * w, 768 + 8 * z - 4 * d, 8 * w, 8 * d);
  }
  g.shadowBlur = 0;
  g.strokeStyle = '#f4cb78';
  g.lineWidth = 1.5;
  g.setLineDash([9, 7]);
  g.strokeRect(448, 448, 640, 640);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
export function scene(state: SceneState, playerId = 0, online = false) {
  const renderer = new T.WebGLRenderer({ antialias: true });
  const canvas = renderer.domElement;
  document.body.prepend(canvas);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const world = new T.Scene(),
    camera = new T.PerspectiveCamera(46, 1, 0.1, 140);
  world.background = new T.Color(0xb5bca0);
  world.fog = new T.Fog(0xc1c6ab, 54, 90);
  const sun = new T.DirectionalLight(0xffe4b9, 2.6);
  sun.position.set(-32, 48, 21);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, far: 130 });
  sun.shadow.normalBias = 0.045;
  world.add(sun, new T.HemisphereLight(0xe6efff, 0x886347, 1.65));
  const floor = new T.Mesh(new T.PlaneGeometry(192, 192), new T.MeshStandardMaterial({ map: terrain() }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  world.add(floor);
  // Bake fixed parts together so each assembly needs just one draw call.
  function assembly(
    draw: (
      part: (geo: T.BufferGeometry, color: number, x: number, y: number, z: number, rx?: number) => void,
    ) => void,
  ) {
    const parts: T.BufferGeometry[] = [];
    draw((geo, color, x, y, z, rx = 0) => {
      const shape = geo.index ? geo.toNonIndexed() : geo;
      const colors = new Float32Array(shape.attributes.position.count * 3),
        c = new T.Color(color);
      for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
      shape.setAttribute('color', new T.BufferAttribute(colors, 3));
      shape.deleteAttribute('uv');
      parts.push(shape.rotateX(rx).translate(x, y, z));
    });
    const mesh = new T.Mesh(
      mergeGeometries(parts),
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
    );
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  const box = (w: number, h: number, d: number) => new T.BoxGeometry(w, h, d);
  world.add(
    assembly((part) => {
      walls.forEach(({ x, z, w, d }, i) => {
        const steel = [0x62644d, 0x80503c, 0x546264][i % 3];
        part(box(w, 2, d), steel, x, 1, z);
        for (let k = -w / 2 + 0.22; k < w / 2 - 0.12; k += 0.46) {
          part(box(0.17, 0.08, d - 0.21), steel, x + k, 2.04, z);
          for (const sign of [-1, 1]) part(box(0.17, 1.82, 0.06), steel, x + k, 1, z + (sign * d) / 2);
        }
        for (const sign of [-1, 1]) {
          part(box(w, 0.14, 0.14), 0x3f3c32, x, 2.06, z + sign * (d / 2 - 0.06));
          for (const side of [-1, 1])
            part(box(0.26, 2.2, 0.28), 0x393931, x + side * (w / 2 - 0.13), 1.1, z + sign * (d / 2 - 0.14));
        }
        for (let j = 0; j < 4; j++)
          part(box(0.27, 0.03, 1.3), 0xbba56b, x - w / 2 + 0.56 + j * 0.42, 2.1, z + d / 2 - 1.1);
        for (let j = -1; j <= 1; j++) part(box(w + 0.04, 0.1, d + 0.04), 0x4d493b, x, 1 + j * 0.73, z);
        for (const s of [-1, 1]) part(box(0.18, 2.12, d + 0.1), 0x484a3f, x + s * w * 0.39, 1, z);
      });
      for (let i = 0; i < 240; i++) {
        const x = Math.random() * 94 - 47,
          z = (41 + Math.random() * 6) * (i % 2 ? 1 : -1),
          h = 2 + Math.random() * 4;
        for (let k = 0; k < 3; k++)
          part(
            new T.ConeGeometry(h * (0.36 - 0.06 * k), h * 0.58, 8),
            [0x213820, 0x304a28, 0x42582a][k],
            i % 4 < 2 ? x : z,
            h * (0.32 + 0.2 * k),
            i % 4 < 2 ? z : x,
          );
      }
    }),
  );
  const tanks = names.map((name, id) => {
    const mine = id === playerId;
    const paint = [0x74874e, 0x93543b, 0x536467, 0x947848, 0x756455, 0x596044][id];
    const hull = assembly((p) => {
      p(box(2, 0.74, 3.2), paint, 0, 0.84, 0);
      p(box(1.72, 0.14, 0.65), paint, 0, 1.2, 1.28, 0.28);
      p(box(1.45, 0.09, 0.62), 0x454438, 0, 1.23, -1.21);
      for (let i = -2; i <= 2; i++) p(box(0.13, 0.04, 0.28), 0x3a3f30, i * 0.28, 1.33, 1.08, 0.28);
      for (const s of [-1, 1]) {
        p(box(0.55, 0.8, trackLength), 0x282826, s * trackOffset, 0.47, 0);
        for (let j = -2; j <= 2; j++) {
          p(
            new T.CylinderGeometry(0.29, 0.29, 0.055, 12).rotateZ(Math.PI / 2),
            paint,
            s * 1.296,
            0.45,
            j * 0.59,
          );
          p(
            new T.CylinderGeometry(0.13, 0.13, 0.05, 10).rotateZ(Math.PI / 2),
            0x282920,
            s * 1.305,
            0.45,
            j * 0.59,
          );
          p(box(0.26, 0.14, 0.46), j % 2 ? paint : 0x50543b, s * 0.93, 1.11, j * 0.49);
        }
        for (let i = -6; i <= 6; i++)
          p(box(treadWidth, 0.09, 0.13), 0x494640, s * trackOffset, 0.89, i * 0.26);
        p(box(0.28, 0.18, 2.9), paint, s * 0.9, 1, 0);
        p(box(0.24, 0.16, 0.15), 0xffdd91, s * 0.72, 1.16, 1.52);
      }
      for (let j = 0; j < 5; j++) p(box(1.2, 0.15, 0.08), 0x242726, 0, 1.22, -1.45 + j * 0.12);
    });
    const turret = assembly((p) => {
      p(new T.CylinderGeometry(0.78, 1, 0.68, 8), paint, 0, 1.53, 0);
      p(new T.CylinderGeometry(0.38, 0.4, 0.15, 12), 0x33362a, -0.2, 1.94, -0.14);
      p(new T.CylinderGeometry(0.3, 0.32, 0.06, 12), paint, -0.2, 2.03, -0.14);
      p(box(0.23, 0.13, 0.14), 0x151b18, -0.2, 2.1, 0.05);
      p(box(0.34, 0.18, 0.29), 0x36382c, 0.37, 1.98, 0.23);
      p(box(0.23, 0.11, 0.05), 0x578894, 0.37, 1.99, 0.39);
      p(box(1.24, 0.41, 0.43), 0x474639, 0, 1.55, -0.88);
      p(new T.CylinderGeometry(0.026, 0.03, 1.17, 6), 0x2e322d, -0.52, 2.13, -0.73);
      for (const side of [-1, 1]) {
        for (let j = 0; j < 3; j++) p(box(0.24, 0.34, 0.32), paint, side * 0.81, 1.63, j * 0.34 - 0.4);
      }
      p(new T.CylinderGeometry(0.21, 0.26, 0.95, 12), paint, 0, 1.58, 1.13, Math.PI / 2);
      p(new T.CylinderGeometry(0.115, 0.15, 2.4, 12), 0x343732, 0, 1.58, 1.75, Math.PI / 2);
      p(box(0.34, 0.35, 0.43), 0x222222, 0, 1.58, 2.9);
      p(box(0.26, 0.03, 1.18), mine ? 0x65e4ff : 0xea7149, 0.36, 1.89, 0);
    });
    const ring = new T.Mesh(
      new T.RingGeometry(2, 2.08, 48),
      new T.MeshBasicMaterial({ color: mine ? 0x68edff : 0xff673f }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    const group = new T.Group();
    group.add(hull, turret, ring);
    world.add(group);
    const label = document.createElement('div');
    label.className = 'label';
    label.textContent = name;
    label.hidden = true;
    document.body.append(label);
    return { group, hull, turret, label, ring, dust: 0, smoke: 0 };
  });
  const shots = new T.InstancedMesh(
    new T.SphereGeometry(0.18, 8, 6),
    new T.MeshBasicMaterial({ color: 0xffeb90 }),
    64,
  );
  shots.frustumCulled = false;
  world.add(shots);
  const fx = Array.from({ length: 40 }, () => {
    const m = new T.Mesh(new T.IcosahedronGeometry(1), new T.MeshBasicMaterial({ transparent: true }));
    world.add(m);
    return { m, age: 1, size: 0, flash: false };
  });
  const mist = document.createElement('canvas');
  mist.width = mist.height = 64;
  const ctx = mist.getContext('2d')!,
    gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'white');
  gradient.addColorStop(1, 'transparent');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const cloudMap = new T.CanvasTexture(mist);
  const clouds = Array.from({ length: 120 }, () => {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({ map: cloudMap, transparent: true, depthWrite: false }),
    );
    sprite.visible = false;
    world.add(sprite);
    return { sprite, life: 0, smoke: false, owner: undefined as number | undefined };
  });
  let cloudIndex = 0;
  function puff(x: number, y: number, z: number, smoke: boolean, owner?: number) {
    const f = clouds[cloudIndex++ % clouds.length];
    f.life = 1;
    f.smoke = smoke;
    f.owner = owner;
    f.sprite.position.set(x, y, z);
    f.sprite.material.color.set(smoke ? 0x282624 : 0xbda57b);
  }
  let slot = 0;
  function effects() {
    trails.step(state.tanks);
    for (const e of state.events) {
      const f = fx[slot++ % fx.length];
      f.age = 0;
      f.flash = e.type === 'fire';
      if (f.flash) puff(e.x, 1.58, e.z, true);
      f.size = e.type === 'death' ? 3 : e.type === 'hit' ? 1 : 0.52;
      f.m.position.set(e.x, 1.5, e.z);
    }
  }
  function resize() {
    renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);
  const ray = new T.Raycaster(),
    plane = new T.Plane(new T.Vector3(0, 1, 0), -1.58);
  function aim(x: number, y: number) {
    ray.setFromCamera(new T.Vector2((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight), camera);
    const pos = ray.ray.intersectPlane(plane, new T.Vector3()),
      me = state.tanks[playerId];
    return pos && me ? Math.atan2(pos.x - me.x, pos.z - me.z) : (me?.aim ?? 0);
  }
  const trails = tracks(world, tanks.length, online ? playerId : undefined);
  let last: SceneState['tanks'] = [];
  function beforeStep() {
    last = state.tanks.map((t) => t && { ...t });
  }
  let x = 0,
    z = 0;
  function render(dt: number, alpha = 1) {
    trails.fade(dt);
    const poses = state.tanks.map((t, i) => {
      const from = last[i];
      if (!from?.hp || !t?.hp) return t;
      const pose = {
        ...t,
        x: T.MathUtils.lerp(from.x, t.x, alpha),
        z: T.MathUtils.lerp(from.z, t.z, alpha),
        yaw: lerpAngle(from.yaw, t.yaw, alpha),
        aim: lerpAngle(from.aim, t.aim, alpha),
      };
      return online ? pose : { ...pose, ...fitHull(pose.x, pose.z, pose.yaw, walls) };
    });
    const me = poses[playerId];
    if (me) {
      x = T.MathUtils.clamp(me.x, -31, 31);
      z = T.MathUtils.clamp(me.z, -31, 31);
    }
    const scale = Math.max(1, Math.min(1.65, 1 / camera.aspect));
    camera.position.set(x, 29 * scale, z + 21 * scale);
    camera.lookAt(x, 0, z);
    camera.updateMatrixWorld();
    tanks.forEach((model, i) => {
      const { group, hull, turret, label, ring } = model;
      const t = poses[i];
      if (!t?.hp) {
        group.visible = false;
        label.hidden = true;
        label.style.removeProperty('--hp');
        return;
      }
      group.position.set(t.x, 0, t.z);
      group.visible = true;
      hull.rotation.y = t.yaw;
      turret.rotation.y = t.aim;
      const kick = 0.28 * Math.max(0, 1 - (reloadSeconds - t.cooldown) / 0.16) ** 2;
      turret.position.set(-Math.sin(t.aim) * kick, 0, -Math.cos(t.aim) * kick);
      model.dust -= dt;
      model.smoke -= dt;
      if (t.hp > 0 && Math.hypot(t.vx, t.vz) > 2 && model.dust <= 0) {
        model.dust = 0.085;
        const side = Math.random() > 0.5 ? 1 : -1;
        puff(
          t.x - 1.35 * Math.sin(t.yaw) + side * Math.cos(t.yaw),
          0.22,
          t.z - 1.35 * Math.cos(t.yaw) - side * Math.sin(t.yaw),
          false,
          i,
        );
      }
      if (t.hp > 0 && t.hp < 100 && model.smoke <= 0) {
        model.smoke = t.hp < 50 ? 0.09 : 0.24;
        puff(t.x - 1.15 * Math.sin(t.yaw), 1.35, t.z - 1.15 * Math.cos(t.yaw), true, i);
      }
      ring.material.color.set(t.shield > 0 ? 0xfff5ac : i === playerId ? 0x68edff : 0xff673f);
      const v = new T.Vector3(t.x, 3, t.z - 1).project(camera);
      label.hidden = Math.abs(v.x) > 1 || Math.abs(v.y) > 1;
      const name = t.name ?? names[i];
      if (label.textContent !== name) label.textContent = name;
      label.style.left = (v.x + 1) * 50 + '%';
      label.style.top = (1 - v.y) * 50 + '%';
      label.style.setProperty('--hp', t.hp + '%');
    });
    shots.count = Math.min(64, state.shots.length);
    state.shots
      .slice(0, shots.count)
      .forEach((s, i) => shots.setMatrixAt(i, new T.Matrix4().makeTranslation(s.x, 1.5, s.z)));
    shots.instanceMatrix.needsUpdate = true;
    for (const f of fx) {
      f.age += dt * (f.flash ? 7 : 2);
      f.m.visible = f.age < 1;
      if (f.m.visible) {
        f.m.scale.setScalar(f.size * (0.35 + f.age));
        f.m.position.y += dt * 3;
        f.m.material.color.set(f.flash || f.age < 0.2 ? 0xffda64 : f.age < 0.5 ? 0xec6924 : 0x403931);
        f.m.material.opacity = 1 - f.age;
      }
    }
    for (const f of clouds) {
      if (online && f.owner !== undefined && !state.tanks[f.owner]) f.life = 0;
      f.life -= dt * (f.smoke ? 0.78 : 1.65);
      f.sprite.visible = f.life > 0;
      if (!f.sprite.visible) continue;
      f.sprite.material.opacity = f.life * (f.smoke ? 0.82 : 0.42);
      f.sprite.scale.setScalar((1.35 - f.life) * 2.25);
      f.sprite.position.x += dt * 0.52;
      f.sprite.position.y += dt * (f.smoke ? 2.5 : 0.62);
    }
    renderer.render(world, camera);
  }
  function dispose() {
    window.removeEventListener('resize', resize);
    for (const { label } of tanks) label.remove();
    world.traverse((object) => {
      if (object instanceof T.Mesh) {
        object.geometry.dispose();
        object.material.dispose();
      }
      if (object instanceof T.Sprite) object.material.dispose();
      if (object instanceof T.InstancedMesh) object.dispose();
    });
    floor.material.map?.dispose();
    cloudMap.dispose();
    sun.shadow.dispose();
    renderer.dispose();
    canvas.remove();
  }
  return { beforeStep, render, effects, aim, canvas, dispose };
}
