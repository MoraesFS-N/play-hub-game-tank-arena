import { belts, weatherArmor, wornPaint } from './armor';
import { Quality } from './quality';
import { sky } from './weather';
import { ground } from './ground';
import { Suspension } from './suspension';
import { tracks } from './tracks';
import { fitHull, trackOffset, trackLength } from './hull';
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

export function scene(state: SceneState, playerId = 0, online = false) {
  const renderer = new T.WebGLRenderer({ antialias: true });
  const canvas = renderer.domElement;
  document.body.prepend(canvas);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const world = new T.Scene(),
    camera = new T.PerspectiveCamera(46, 1, 0.1, 140);
  world.background = new T.Color(0xb5bca0);
  const haze = new T.Fog(0x9eafbd, 47, 91);
  world.fog = haze;
  const sun = new T.DirectionalLight(0xffdfbc, 2.45);
  sun.position.set(-47, 40, -31);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, far: 130 });
  sun.shadow.radius = 2;
  sun.shadow.normalBias = 0.045;
  world.add(sun, new T.HemisphereLight(0xc1dafa, 0x79644f, 1.8));
  const floor = new T.Mesh(new T.PlaneGeometry(192, 192), ground());
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  world.add(floor);
  const weather = sky(world, sun, floor.material, haze);
  const quality = new Quality();
  const wind = { value: 0 };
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
        // Timber stockpiles share the exact footprint of their solid cover.
        if (i === 3 || i === 6 || i === 4) {
          part(box(w, 1.35, d), 0x44372d, x, 0.68, z);
          const count = Math.floor(d / 0.58);
          for (let j = 0; j < count; j++) {
            const tz = z + (j - (count - 1) / 2) * 0.58;
            const ty = 1.6 + Math.sin(j * 12) * 0.07;
            const length = w - 0.14 - (j % 4) * 0.1;
            part(
              new T.CylinderGeometry(0.3, 0.3, length, 10).rotateZ(Math.PI / 2),
              [0x775339, 0x664833, 0x916c46, 0x574334][j % 4],
              x,
              ty,
              tz,
            );
            for (let k = 0; k < 11; k++) {
              const lane = Math.sin(j * 33 + k * 5) * 0.21;
              part(
                box(0.19 + Math.abs(Math.cos(j + k)) * 0.83, 0.023, 0.038),
                k % 3 ? 0x493629 : 0xb08b56,
                x + length * (k - 5) * 0.082,
                ty + Math.sqrt(0.09 - lane * lane),
                tz + lane,
              );
            }
            for (const sign of [-1, 1])
              part(
                new T.CylinderGeometry(0.24, 0.24, 0.02, 10).rotateZ(Math.PI / 2),
                0xcda26e,
                x + (sign * length) / 2,
                ty,
                tz,
              );
          }
          for (const sign of [-1, 1]) {
            const sx = x + sign * w * 0.32;
            part(box(0.17, 0.08, d), 0x393d3d, sx, 1.98, z);
            for (const end of [-1, 1])
              part(box(0.24, 2.25, 0.24), 0x433e37, sx, 1.12, z + end * (d / 2 - 0.12));
          }
          return;
        }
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
    }),
  );
  const grove = assembly((part) => {
    let seed = 153;
    const random = () => (seed = Math.imul(16807, seed) >>> 0) / 4294967296;
    for (let i = 0; i < 225; i++) {
      const x = random() * 96 - 48,
        z = (42 + random() * 8) * (i % 2 ? 1 : -1),
        h = 2.4 + random() * 5;
      const tx = i % 4 < 2 ? x : z,
        tz = i % 4 < 2 ? z : x;
      part(box(0.34, 1.7, 0.34), 0x463427, tx, 0.85, tz);
      for (let k = 0; k < 5; k++) {
        const crown = new T.ConeGeometry(h * (0.29 - 0.042 * k), h * 0.48, 16, 1, true);
        const pos = crown.attributes.position;
        for (let j = 0; j < pos.count; j++) {
          if (pos.getY(j) > 0) continue;
          const scale = (j % 2 ? 0.66 : 1) * (0.92 + random() * 0.16);
          pos.setXYZ(
            j,
            pos.getX(j) * scale,
            pos.getY(j) + h * (j % 2 ? 0.12 : 0) + random() * 0.18,
            pos.getZ(j) * scale,
          );
        }
        part(
          crown.rotateY(random() * 6),
          [0x1f372c, 0x294437, 0x325340, 0x425f44, 0x607947][k],
          tx,
          h * (0.34 + 0.13 * k),
          tz,
        );
      }
    }
  });
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
  grove.customDepthMaterial = depth;
  for (const material of [grove.material, depth]) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.windTime = wind;
      shader.vertexShader =
        'uniform float windTime;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        float sway=smoothstep(1.3,7.0,position.y);
        transformed.x+=sway*0.32*sin(windTime*1.6+position.z*0.37+position.x*0.2);
        transformed.z+=sway*0.14*sin(windTime+position.x*0.45);
      `,
        );
    };
  }
  world.add(grove);
  const shadeCanvas = document.createElement('canvas');
  shadeCanvas.width = shadeCanvas.height = 64;
  const shade = shadeCanvas.getContext('2d')!;
  shade.filter = 'blur(5px)';
  shade.fillStyle = 'black';
  shade.fillRect(10, 10, 44, 44);
  const shadeMap = new T.CanvasTexture(shadeCanvas);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const paintMap = wornPaint();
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
        // Side skirts, worn edges, hinges and towing eyes.
        for (let j = -2; j <= 2; j++) {
          p(box(0.32, 0.08, 0.53), paint, s * 1.09, 1.06, j * 0.57);
          p(box(0.045, 0.04, 0.32), 0x9a9278, s * 1.235, 1.11, j * 0.57);
          p(new T.CylinderGeometry(0.045, 0.045, 0.045, 6), 0x302e29, s * 1.04, 1.12, j * 0.57 + 0.18);
        }
        p(new T.TorusGeometry(0.1, 0.033, 5, 9), 0x817966, s * 0.68, 0.72, -1.62, Math.PI / 2);
        p(box(0.28, 0.18, 2.9), paint, s * 0.9, 1, 0);
        p(box(0.24, 0.16, 0.15), 0xffdd91, s * 0.72, 1.16, 1.52);
      }
      for (let j = 0; j < 5; j++) p(box(1.2, 0.15, 0.08), 0x242726, 0, 1.22, -1.45 + j * 0.12);
    });
    const turret = assembly((p) => {
      for (let j = 0; j < 10; j++) {
        const angle = (j * Math.PI) / 5;
        p(
          new T.CylinderGeometry(0.04, 0.045, 0.045, 6),
          0x262a23,
          Math.cos(angle) * 0.69,
          1.89,
          Math.sin(angle) * 0.69,
        );
      }
      for (let j = 0; j < 3; j++)
        p(new T.CylinderGeometry(0.157, 0.157, 0.07, 10), 0x867f69, 0, 1.58, 1.7 + j * 0.4, Math.PI / 2);
      p(box(0.7, 0.035, 0.05), 0xa6a086, 0, 1.77, -1.05);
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
    for (const mesh of [hull, turret]) {
      weatherArmor(mesh, paintMap);
      mesh.material.roughness = 0.56;
      mesh.material.metalness = 0.23;
    }
    const contact = new T.Mesh(
      new T.PlaneGeometry(4, 5),
      new T.MeshBasicMaterial({
        map: shadeMap,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      }),
    );
    contact.rotation.order = 'YXZ';
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = 0.018;
    const ring = new T.Mesh(
      new T.RingGeometry(2, 2.08, 48),
      new T.MeshBasicMaterial({ color: mine ? 0x68edff : 0xff673f }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    const group = new T.Group();
    const chassis = new T.Group();
    const tracks = belts();
    chassis.add(hull, turret, tracks.belt);
    group.add(chassis, contact, ring);
    world.add(group);
    const label = document.createElement('div');
    label.className = 'label';
    label.textContent = name;
    label.hidden = true;
    document.body.append(label);
    return {
      group,
      chassis,
      contact,
      tracks,
      suspension: new Suspension(),
      turret,
      label,
      ring,
      dust: 0,
      smoke: 0,
    };
  });
  const shots = new T.InstancedMesh(
    new T.SphereGeometry(0.18, 8, 6),
    new T.MeshBasicMaterial({ color: 0xffeb90 }),
    64,
  );
  shots.frustumCulled = false;
  world.add(shots);
  const fx = Array.from({ length: 40 }, () => {
    const m = new T.Mesh(
      new T.IcosahedronGeometry(1),
      new T.MeshBasicMaterial({ transparent: true, depthWrite: false }),
    );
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
  // Bounded batches for sparks and debris. No point lights or postprocessing pass.
  const embers = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.062),
    new T.MeshBasicMaterial({ color: 0xffb748 }),
    96,
  );
  embers.frustumCulled = false;
  embers.count = 0;
  world.add(embers);
  const fragments = Array.from({ length: 96 }, () => ({
    scrap: false,
    p: new T.Vector3(),
    v: new T.Vector3(),
    life: 0,
  }));
  const debris = new T.InstancedMesh(
    new T.DodecahedronGeometry(0.18),
    new T.MeshStandardMaterial({ color: 0x443d31 }),
    96,
  );
  debris.frustumCulled = false;
  debris.count = 0;
  world.add(debris);
  const stamp = new T.Matrix4();
  let nextFragment = 0;
  function burst(e: SimEvent) {
    if (reduceMotion.matches) return;
    const death = e.type === 'death';
    for (let i = 0; i < (death ? 24 : 7); i++) {
      const bit = fragments[nextFragment++ % fragments.length];
      const angle = Math.random() * Math.PI * 2,
        speed = 2 + Math.random() * (death ? 7 : 4);
      bit.scrap = death && i % 3 === 0;
      bit.p.set(e.x, 1.55, e.z);
      bit.v.set(Math.sin(angle) * speed, Math.random() * (death ? 6 : 3), Math.cos(angle) * speed);
      bit.life = 0.14 + Math.random() * (death ? 0.56 : 0.19);
    }
  }
  const clouds = Array.from({ length: 120 }, () => {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({ map: cloudMap, transparent: true, depthWrite: false }),
    );
    sprite.visible = false;
    world.add(sprite);
    return { sprite, life: 0, smoke: false, blast: false, owner: undefined as number | undefined };
  });
  let cloudIndex = 0;
  function puff(x: number, y: number, z: number, smoke: boolean, owner?: number) {
    const f = clouds[cloudIndex++ % clouds.length];
    f.life = 1;
    f.smoke = smoke;
    f.blast = false;
    f.owner = owner;
    f.sprite.position.set(x, y, z);
    f.sprite.material.color.set(
      smoke ? (owner !== undefined && (state.tanks[owner]?.hp ?? 100) < 50 ? 0x171819 : 0x534e48) : 0xbda57b,
    );
  }
  let slot = 0;
  function effects() {
    trails.step(state.tanks);
    for (const e of state.events) {
      const f = fx[slot++ % fx.length];
      f.age = 0;
      f.flash = e.type === 'fire';
      if (f.flash) puff(e.x, 1.58, e.z, true);
      else burst(e);
      if (e.type === 'death') {
        // Layer hot cores and cooling smoke at separate depths around the wreck.
        const layers = reduceMotion.matches ? 3 : 6 + quality.level * 3;
        for (let j = 0; j < layers; j++) {
          const angle = j * 2.4,
            r = Math.sqrt(j / layers) * 1.85;
          puff(e.x + Math.sin(angle) * r, 0.65 + Math.random() * 1.65, e.z + Math.cos(angle) * r, true);
          const plume = clouds[(cloudIndex - 1) % clouds.length];
          plume.blast = true;
          plume.life = 0.84 + Math.random() * 0.16;
        }
      }
      f.size = e.type === 'death' ? 3 : e.type === 'hit' ? 1 : 0.52;
      f.m.position.set(e.x, 1.5, e.z);
    }
  }
  function resize() {
    renderer.setPixelRatio(
      Math.min(1.5, devicePixelRatio, Math.sqrt(2600000 / (innerWidth * innerHeight))) *
        [0.7, 0.85, 1][quality.level],
    );
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);
  const ray = new T.Raycaster(),
    ndc = new T.Vector2(),
    point = new T.Vector3(),
    plane = new T.Plane(new T.Vector3(0, 1, 0), -1.58);
  function aim(x: number, y: number) {
    ray.setFromCamera(ndc.set((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight), camera);
    const pos = ray.ray.intersectPlane(plane, point),
      me = state.tanks[playerId];
    return pos && me ? Math.atan2(pos.x - me.x, pos.z - me.z) : (me?.aim ?? 0);
  }
  const trails = tracks(world, tanks.length, online ? playerId : undefined);
  let last: SceneState['tanks'] = [];
  function beforeStep() {
    last = state.tanks.map((t) => t && { ...t });
  }
  let follow = false;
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
      const lead = reduceMotion.matches ? 0 : 0.14;
      const weight = follow && !reduceMotion.matches ? 1 - Math.exp(-dt * 10) : 1;
      x = T.MathUtils.lerp(x, T.MathUtils.clamp(me.x + lead * me.vx, -31, 31), weight);
      z = T.MathUtils.lerp(z, T.MathUtils.clamp(me.z + lead * me.vz, -31, 31), weight);
      follow = !!me.hp;
    } else {
      follow = false;
    }
    const scale = Math.max(1, Math.min(1.65, 1 / camera.aspect));
    // Portrait raises the camera. Keep the same clear distance around the player.
    if (quality.sample(dt)) resize();
    if (!reduceMotion.matches) wind.value += dt;
    weather.update(dt, x, z, scale, quality.level, reduceMotion.matches);
    camera.position.set(x, 29 * scale, z + 21 * scale);
    camera.lookAt(x, 0, z);
    camera.updateMatrixWorld();
    tanks.forEach((model, i) => {
      const { group, turret, label, ring } = model;
      const t = poses[i];
      if (!t?.hp) {
        model.tracks.reset();
        model.suspension.reset();
        group.visible = false;
        label.hidden = true;
        label.style.removeProperty('--hp');
        return;
      }
      model.tracks.update(t, dt);
      group.position.set(t.x, 0, t.z);
      group.visible = true;
      model.contact.rotation.y = t.yaw;
      if (!reduceMotion.matches) model.suspension.update(t, dt);
      else model.suspension.reset();
      model.chassis.rotation.set(model.suspension.pitch, t.yaw, model.suspension.roll, 'YXZ');
      turret.rotation.y = t.aim - t.yaw;
      const kick =
        (reduceMotion.matches ? 0.06 : 0.28) * Math.max(0, 1 - (reloadSeconds - t.cooldown) / 0.16) ** 2;
      turret.position.set(-Math.sin(turret.rotation.y) * kick, 0, -Math.cos(turret.rotation.y) * kick);
      model.dust -= dt;
      model.smoke -= dt;
      if (t.hp > 0 && Math.hypot(t.vx, t.vz) > 2 && model.dust <= 0) {
        model.dust = reduceMotion.matches ? 0.45 : 0.085;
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
      const v = point.set(t.x, 3, t.z - 1).project(camera);
      label.hidden = Math.abs(v.x) > 1 || Math.abs(v.y) > 1;
      const name = t.name ?? names[i];
      if (label.textContent !== name) label.textContent = name;
      label.style.left = (v.x + 1) * 50 + '%';
      label.style.top = (1 - v.y) * 50 + '%';
      label.style.setProperty('--hp', t.hp + '%');
    });
    shots.count = Math.min(64, state.shots.length);
    for (let i = 0; i < shots.count; i++) {
      const shot = state.shots[i];
      shots.setMatrixAt(i, stamp.makeTranslation(shot.x, 1.5, shot.z));
    }
    if (shots.count) shots.instanceMatrix.needsUpdate = true;
    debris.count = 0;
    embers.count = 0;
    for (const bit of fragments) {
      if (bit.life <= 0) continue;
      bit.life -= dt;
      bit.p.addScaledVector(bit.v, dt);
      bit.p.y -= 4.905 * dt * dt;
      bit.v.y -= 9.81 * dt;
      const size = T.MathUtils.clamp(bit.life * 9, 0, 1);
      if (bit.p.y < 0.08) {
        bit.life = 0;
        continue;
      }
      if (bit.scrap) {
        debris.setMatrixAt(debris.count++, stamp.makeRotationX(bit.life * 17).setPosition(bit.p));
        continue;
      }
      embers.setMatrixAt(embers.count++, stamp.makeScale(size, size, size).setPosition(bit.p));
    }
    if (debris.count) debris.instanceMatrix.needsUpdate = true;
    if (embers.count) embers.instanceMatrix.needsUpdate = true;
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
      if (f.blast) {
        f.sprite.material.color.set(
          f.life > 0.82 ? 0xffed96 : f.life > 0.64 ? 0xff7621 : f.life > 0.48 ? 0xa54822 : 0x242428,
        );
        f.sprite.material.opacity = Math.min(1, f.life * 1.65);
        f.sprite.scale.setScalar((1.65 - f.life) * 3.6);
        f.sprite.position.x += dt * 1.15;
        f.sprite.position.y += dt * 2.2;
        continue;
      }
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
    floor.material.bumpMap?.dispose();
    depth.dispose();
    weather.dispose();
    paintMap.dispose();
    shadeMap.dispose();
    cloudMap.dispose();
    sun.shadow.dispose();
    renderer.dispose();
    canvas.remove();
  }
  return { setWeather: weather.set, beforeStep, render, effects, aim, canvas, dispose };
}
