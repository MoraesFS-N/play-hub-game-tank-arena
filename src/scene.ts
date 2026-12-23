import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { names, walls, type Sim } from './sim';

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
  g.strokeStyle = '#f4cb78';
  g.lineWidth = 1.5;
  g.setLineDash([9, 7]);
  g.strokeRect(448, 448, 640, 640);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
export function scene(sim: Sim) {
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
        part(box(w, 2, d), i % 2 ? 0x796548 : 0x888579, x, 1, z);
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
  const tanks = sim.tanks.map(({ id }) => {
    const paint = [0x74874e, 0x93543b, 0x536467, 0x947848, 0x756455, 0x596044][id];
    const hull = assembly((p) => {
      p(box(2, 0.74, 3.2), paint, 0, 0.84, 0);
      for (const s of [-1, 1]) {
        p(box(0.55, 0.8, 3.35), 0x282826, s * 1.03, 0.47, 0);
        for (let i = -6; i <= 6; i++) p(box(0.6, 0.09, 0.13), 0x494640, s * 1.03, 0.89, i * 0.26);
        p(box(0.28, 0.18, 2.9), paint, s * 0.9, 1, 0);
        p(box(0.24, 0.16, 0.15), 0xffdd91, s * 0.72, 1.16, 1.52);
      }
      for (let j = 0; j < 5; j++) p(box(1.2, 0.05, 0.08), 0x242726, 0, 1.22, -1.45 + j * 0.12);
    });
    const turret = assembly((p) => {
      p(new T.CylinderGeometry(0.78, 1, 0.68, 8), paint, 0, 1.53, 0);
      p(new T.CylinderGeometry(0.38, 0.4, 0.15, 12), 0x33362a, -0.2, 1.94, -0.14);
      p(new T.CylinderGeometry(0.115, 0.15, 2.4, 12), 0x343732, 0, 1.58, 1.75, Math.PI / 2);
      p(box(0.34, 0.35, 0.43), 0x222222, 0, 1.58, 2.9);
      p(box(0.26, 0.03, 1.18), id ? 0xea7149 : 0x65e4ff, 0.36, 1.89, 0);
    });
    const ring = new T.Mesh(
      new T.RingGeometry(2, 2.08, 48),
      new T.MeshBasicMaterial({ color: id ? 0xff673f : 0x68edff }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    const group = new T.Group();
    group.add(hull, turret, ring);
    world.add(group);
    const label = document.createElement('div');
    label.className = 'label';
    label.textContent = names[id];
    document.body.append(label);
    return { group, hull, turret, label, ring };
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
    return { m, age: 1, size: 0 };
  });
  let slot = 0;
  function effects() {
    for (const e of sim.events) {
      const f = fx[slot++ % fx.length];
      f.age = 0;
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
      me = sim.tanks[0];
    return pos ? Math.atan2(pos.x - me.x, pos.z - me.z) : me.aim;
  }
  const last = sim.tanks.map((t) => ({ ...t }));
  function beforeStep() {
    sim.tanks.forEach((t, i) => Object.assign(last[i], t));
  }
  function render(dt: number, alpha = 1) {
    const poses = sim.tanks.map((t, i) => {
      const from = last[i];
      if (from.hp === 0 || t.hp === 0) return t;
      return {
        ...t,
        x: T.MathUtils.lerp(from.x, t.x, alpha),
        z: T.MathUtils.lerp(from.z, t.z, alpha),
        yaw: T.MathUtils.lerp(from.yaw, t.yaw, alpha),
      };
    });
    const me = poses[0],
      x = T.MathUtils.clamp(me.x, -31, 31),
      z = T.MathUtils.clamp(me.z, -31, 31);
    const scale = Math.max(1, Math.min(1.65, 1 / camera.aspect));
    camera.position.set(x, 29 * scale, z + 21 * scale);
    camera.lookAt(x, 0, z);
    camera.updateMatrixWorld();
    poses.forEach((t, i) => {
      const { group, hull, turret, label, ring } = tanks[i];
      group.position.set(t.x, 0, t.z);
      group.visible = t.respawn <= 0;
      hull.rotation.y = t.yaw;
      turret.rotation.y = t.aim;
      ring.material.color.set(t.shield > 0 ? 0xfff5ac : i ? 0xff673f : 0x68edff);
      const v = new T.Vector3(t.x, 3, t.z - 1).project(camera);
      label.hidden = !group.visible || Math.abs(v.x) > 1 || Math.abs(v.y) > 1;
      label.style.left = (v.x + 1) * 50 + '%';
      label.style.top = (1 - v.y) * 50 + '%';
      label.style.setProperty('--hp', t.hp + '%');
    });
    shots.count = sim.shots.length;
    sim.shots.forEach((s, i) => shots.setMatrixAt(i, new T.Matrix4().makeTranslation(s.x, 1.5, s.z)));
    shots.instanceMatrix.needsUpdate = true;
    for (const f of fx) {
      f.age += dt * 2;
      f.m.visible = f.age < 1;
      if (f.m.visible) {
        f.m.scale.setScalar(f.size * (0.35 + f.age));
        f.m.position.y += dt * 3;
        f.m.material.color.set(f.age < 0.2 ? 0xffda64 : f.age < 0.5 ? 0xec6924 : 0x403931);
        f.m.material.opacity = 1 - f.age;
      }
    }
    renderer.render(world, camera);
  }
  return { beforeStep, render, effects, aim, canvas };
}
