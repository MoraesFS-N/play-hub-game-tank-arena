import { hardware, insignia, recoilDistance } from './fittings';
import { optics } from './optics';
import { rig, netTexture, repair, dent } from './rig';
import { theater, puddle } from './theater';
import { foliage } from './stowage';
import { camouflage } from './livery';
import { plating, crown } from './plating';
import {
  edgeLabel,
  projected,
  attackerOf,
  particleMask,
  prepareChassis,
  horizontalLimit,
} from './visibility';
import { battlefield } from './battlefield';
import type { Combat } from './combat';
import { breakables } from './breakables';
import { customize, suspension } from './vehicles';
import fields from './fields.json';
import { border, cover, wrecks, hamlet } from './scenery';
import { wildlife } from './wildlife';
import { surfaces, deposits } from './materials';
import { forest, shafts } from './forest';
import { imprint, drape, elevation, footing, terrainMesh } from './relief';
import { belts, weatherArmor, wornPaint } from './armor';
import { Quality } from './quality';
import { sky } from './weather';
import { ground } from './ground';
import { Suspension } from './suspension';
import { tracks } from './tracks';
import { fitHull, trackOffset } from './hull';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wallDistance, names, type SimEvent, type Tank } from './sim';

type SceneTank = Tank & { name?: string };
export interface SceneState {
  combat?: Combat;
  remaining?: number;
  inScene?: (t: Tank) => boolean;
  tanks: (SceneTank | undefined)[];
  events: SimEvent[];
  shots: { x: number; z: number; aim?: number }[];
}

function lerpAngle(from: number, to: number, alpha: number) {
  const delta = to - from;
  return from + Math.atan2(Math.sin(delta), Math.cos(delta)) * alpha;
}

export function scene(
  state: SceneState,
  playerId = 0,
  online = false,
  field = 0,
  renderer = new T.WebGLRenderer({ antialias: true }),
  variant = 0,
  pattern = 0,
) {
  const walls = fields[field];
  const barrelClearance = walls.map((w) => ({ ...w, w: w.w + 0.42, d: w.d + 0.42 }));
  const canvas = renderer.domElement;
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const software =
    !!info && /swiftshader|llvmpipe|softpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  document.body.prepend(canvas);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const world = new T.Scene(),
    camera = new T.PerspectiveCamera(46, 1, 1, 140);
  world.background = new T.Color(0xb5bca0);
  const haze = new T.Fog(0x9eafbd, 47, 91);
  world.fog = haze;
  const sun = new T.DirectionalLight(0xffdfbc, 2.45);
  sun.position.set(-47, 40, -31);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(software ? 512 : 2048);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, far: 130 });
  sun.shadow.radius = 1.5;
  sun.shadow.bias = -0.00012;
  sun.shadow.normalBias = 0.045;
  world.add(sun, new T.HemisphereLight(0xc1dafa, 0x79644f, 1.8));
  const bounce = new T.DirectionalLight(0xffefd4, 0.98);
  bounce.position.set(16, 9, 25);
  world.add(bounce);
  const floor = new T.Mesh(terrainMesh(walls, field), ground(field));

  const wind = { value: 0 };
  floor.material.vertexColors = true;
  const materials = surfaces(floor.material, wind, field);
  const fauna = wildlife(world, field);
  const crush = breakables(world, field);
  world.add(
    assembly((part) => {
      border(part, field);
      hamlet(part, field);
    }),
  );
  floor.receiveShadow = true;
  world.add(floor);
  const weather = sky(world, sun, floor.material, haze, field);
  const landscape = theater(world, field);
  const quality = new Quality();
  // Filter the procedural surfaces too, including oblique armor and textile cutouts.
  const anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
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
        if (cover(part, field, i)) return;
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
  const releaseForest = field === 0 || field === 3 ? forest(world, wind, field === 3) : () => {};
  const lightShafts = field === 0 || field === 3 ? shafts(world, sun, wind) : undefined;
  // Posts sit outside the driveable square and follow the embankment.
  world.add(
    assembly((part) => {
      for (let edge = 0; edge < 4; edge++) {
        const sign = edge % 2 === 0 ? 1 : -1;
        const alongX = edge < 2;
        for (let k = -40; k <= 40; k += 4) {
          const x = alongX ? k : 40.6 * sign,
            z = alongX ? 40.6 * sign : k;
          const h = elevation(x, z);
          part(box(0.19, 1.55, 0.19), 0x4c3d2a, x, h + 0.58, z);
          part(box(0.2, 0.19, 0.2), 0xe8af45, x, h + 1.17, z);
          if (k === 40) continue;
          const end = elevation(x + (alongX ? 4 : 0), z + (alongX ? 0 : 4));
          for (const tier of [0.45, 0.94]) {
            const beam = box(Math.hypot(4, end - h), 0.13, 0.1).rotateZ(Math.atan2(end - h, 4));
            if (!alongX) beam.rotateY(-Math.PI / 2);
            part(beam, 0x66503b, x + (alongX ? 2 : 0), (h + end) / 2 + tier, z + (alongX ? 0 : 2));
          }
        }
      }
    }),
  );
  const shadeCanvas = document.createElement('canvas');
  shadeCanvas.width = shadeCanvas.height = 64;
  const shade = shadeCanvas.getContext('2d')!;
  shade.filter = 'blur(5px)';
  shade.fillStyle = 'black';
  shade.fillRect(10, 10, 44, 44);
  const shadeMap = new T.CanvasTexture(shadeCanvas);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const paintMap = wornPaint();
  const net = netTexture();
  for (const map of [paintMap, net, floor.material.map, floor.material.bumpMap])
    if (map) map.anisotropy = anisotropy;
  const camo = camouflage();
  const soilTint = new T.Color([0x75522e, 0x827465, 0xc89454, 0xceebff][field]);
  const tanks = names.map((name, id) => {
    const mine = id === playerId;
    const paint = [0x74874e, 0x93543b, 0x536467, 0x947848, 0x756455, 0x596044][id];
    const hull = assembly((p) => {
      hardware(p);
      p(new T.BoxGeometry(2, 0.74, 3.2, 10, 5, 16), paint, 0, 0.84, 0);
      p(box(1.72, 0.14, 0.65), paint, 0, 1.2, 1.28, 0.28);
      p(box(1.45, 0.09, 0.62), 0x454438, 0, 1.23, -1.21);
      for (let i = -2; i <= 2; i++) p(box(0.13, 0.04, 0.28), 0x3a3f30, i * 0.28, 1.33, 1.08, 0.28);
      for (const s of [-1, 1]) {
        p(box(0.42, 0.52, 2.42), 0x272823, s * trackOffset, 0.49, 0);
        for (const end of [-1, 1]) {
          p(
            new T.CylinderGeometry(0.34, 0.34, 0.43, 20).rotateZ(Math.PI / 2),
            0x363731,
            s * trackOffset,
            0.47,
            end * 1.215,
          );
          p(box(0.61, 0.065, 0.36), paint, s * trackOffset, 0.984, end * 1.42, 0.16 * end);
        }
        for (let j = -2; j <= 2; j++) {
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
        p(box(0.3, 0.22, 0.18), 0x292c24, s * 0.72, 1.16, 1.53);
        p(new T.CylinderGeometry(0.088, 0.088, 0.025, 10), 0xffdd91, s * 0.72, 1.16, 1.63, Math.PI / 2);
        p(new T.TorusGeometry(0.085, 0.016, 5, 12), 0x827f6c, s * 0.72, 1.16, 1.65);
        p(new T.TorusGeometry(0.083, 0.025, 6, 10), 0x878371, s * 0.56, 0.76, 1.65);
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
      p(box(0.7, 0.035, 0.05), 0xa6a086, 0, 1.77, -1.05);
      p(new T.CylinderGeometry(0.67, 0.79, 0.68, 12), paint, 0, 1.53, 0);
      p(new T.CylinderGeometry(0.38, 0.4, 0.15, 12), 0x33362a, -0.2, 1.94, -0.14);
      p(new T.CylinderGeometry(0.3, 0.32, 0.06, 12), paint, -0.2, 2.03, -0.14);
      p(new T.TorusGeometry(0.298, 0.016, 5, 20), 0xa19b81, -0.2, 2.062, -0.14, Math.PI / 2);
      p(box(0.23, 0.056, 0.07), 0x535449, -0.2, 2.05, -0.44);
      p(box(0.23, 0.13, 0.14), 0x151b18, -0.2, 2.1, 0.05);
      p(box(0.34, 0.18, 0.29), 0x36382c, 0.37, 1.98, 0.23);
      p(box(0.23, 0.11, 0.05), 0x578894, 0.37, 1.99, 0.39);
      p(box(1.24, 0.41, 0.43), 0x474639, 0, 1.55, -0.88);

      for (const side of [-1, 1]) {
        for (let j = 0; j < 3; j++) p(box(0.24, 0.34, 0.32), paint, side * 0.81, 1.63, j * 0.34 - 0.4);
      }
      p(new T.CylinderGeometry(0.21, 0.26, 0.95, 12), paint, 0, 1.58, 1.13, Math.PI / 2);
      p(box(0.26, 0.03, 1.18), mine ? 0x65e4ff : 0xea7149, 0.36, 1.89, 0);
    });
    const barrel = assembly((p) => {
      for (let j = 0; j < 3; j++)
        p(new T.CylinderGeometry(0.157, 0.157, 0.07, 10), 0x867f69, 0, 1.58, 1.7 + j * 0.4, Math.PI / 2);
      p(new T.CylinderGeometry(0.115, 0.15, 2.4, 12), 0x343732, 0, 1.58, 1.75, Math.PI / 2);
      p(new T.CylinderGeometry(0.18, 0.155, 0.44, 12), 0x47463e, 0, 1.58, 2.9, Math.PI / 2);
      p(new T.TorusGeometry(0.143, 0.032, 6, 14), 0x746e61, 0, 1.58, 3.12);
      p(new T.CircleGeometry(0.12, 14), 0x080807, 0, 1.58, 3.121);
      for (const side of [-1, 1]) {
        for (let j = 0; j < 3; j++) p(box(0.04, 0.085, 0.05), 0x0d0d0c, side * 0.16, 1.58, 2.8 + j * 0.1);
      }
    });
    turret.add(barrel);
    const unit = insignia(id);
    hull.name = 'hull';
    for (const mesh of [hull, turret]) {
      weatherArmor(mesh, paintMap);
      materials.armor.push(mesh.material);
      mesh.material.roughness = 0.56;
      mesh.material.metalness = 0.23;
    }
    const contact = new T.Mesh(
      new T.PlaneGeometry(4, 5, 8, 10).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        map: shadeMap,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      }),
    );
    contact.renderOrder = -3;
    contact.material.polygonOffset = true;
    contact.material.polygonOffsetUnits = -2;
    contact.rotation.order = 'YXZ';

    contact.position.y = 0.025;
    const ring = new T.Mesh(
      new T.RingGeometry(1.86, 1.935, 64).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        polygonOffset: true,
        polygonOffsetUnits: -4,
        color: mine ? 0x68edff : 0xff673f,
      }),
    );

    ring.position.y = 0.04;
    const group = new T.Group();
    const chassis = new T.Group();
    const tracks = belts();
    const wheels = suspension();
    const scars = assembly((p) => {
      for (let j = 0; j < 9; j++)
        p(
          new T.SphereGeometry(0.11 + (j % 3) * 0.04, 7, 4).scale(1, 0.3, 1),
          0x211c18,
          Math.sin(j * 5) * 0.62,
          1.88,
          Math.cos(j * 5) * 0.58,
        );
    });
    scars.visible = false;
    turret.add(scars);
    const soil = deposits(hull.material, soilTint);
    if (mine) {
      camo.bind(hull, paint);
      camo.bind(turret, paint);
    }
    const plates = Array.from({ length: mine ? 6 : 1 }, (_, index) => {
      const part = assembly((p) => {
        const model = mine ? index : id;
        plating(p, model, paint);
      });
      weatherArmor(part, paintMap);
      materials.armor.push(part.material);
      if (mine) camo.bind(part, paint);
      chassis.add(part);
      return part;
    });
    const kit = Array.from({ length: mine ? 6 : 1 }, (_, index) => {
      const i = mine ? index : id;
      const accessory = assembly((p) => {
        crown(p, i, paint);

        if (i === 0 || i === 4) {
          // Broad bustle and open storage rails on heavier turret profiles.
          const rear = i === 4 ? -1.36 : -1.19;
          p(box(1.65, 0.36, 0.67), paint, 0, 1.55, rear + 0.27);
          for (const y of [1.58, 1.74]) p(box(1.82, 0.036, 0.038), 0x383a33, 0, y, rear - 0.14);
          for (let j = -2; j <= 2; j++) p(box(0.04, 0.31, 0.04), 0x383a33, 0.435 * j, 1.62, rear - 0.14);
        }
        if (i === 4 || i === 5)
          for (const side of [-1, 1]) {
            const heavy = i === 4;
            p(
              box(heavy ? 0.49 : 0.35, heavy ? 0.48 : 0.32, heavy ? 1.41 : 1.17).rotateY(-side * 0.16),
              paint,
              side * 0.85,
              1.57,
              -0.11,
              0.07,
            );
            for (let j = 0; j < 3; j++)
              p(
                new T.CylinderGeometry(0.06, 0.06, 0.3, 8),
                0x343531,
                side * (heavy ? 1.07 : 0.94),
                1.78,
                -0.57 + j * 0.17,
                0.62,
              );
          }
        if (i === 2)
          for (const side of [-1, 1]) {
            for (let j = 0; j < 4; j++) {
              const a = side * (0.35 + j * 0.35);
              p(box(0.3, 0.26, 0.18).rotateY(a), paint, Math.sin(a) * 0.9, 1.55, Math.cos(a) * 0.9);
            }
          }
        if (i === 2 || i === 4) {
          p(box(0.14, 0.42, 0.13), 0x333735, 0.25, 2.12, -0.28);
          p(box(0.18, 0.17, 0.55), 0x3d412d, 0.25, 2.35, -0.2);
          p(new T.CylinderGeometry(0.032, 0.032, 0.75, 8), 0x212325, 0.25, 2.35, 0.35, Math.PI / 2);
        }
        for (const side of [-1, 1]) {
          if (i === 0 || i === 3)
            for (let j = 0; j < 4; j++)
              p(box(0.17, 0.43, 0.32), paint, side * 0.99, 1.55, j * 0.34 - 0.55, 0.12);
          if (i === 1 || i === 5)
            p(box(0.53, 0.33, 0.72).rotateY(-side * 0.38), paint, side * 0.56, 1.55, 0.63, 0.26);
        }
      });
      weatherArmor(accessory, paintMap);
      materials.armor.push(accessory.material);
      if (mine) camo.bind(accessory, paint);
      turret.add(accessory);
      return accessory;
    });
    const branches = mine ? assembly(foliage) : undefined;
    if (branches) turret.add(branches);
    const gear = rig(chassis, turret, net, assembly);
    const choose = (n: number, livery = 0) => {
      gear.select(n);
      camo.select(livery);
      if (branches) branches.visible = livery === 1;
      plates.forEach((part, i) => (part.visible = i === n));
      for (const part of [plates[n], kit[n], hull]) customize(part, n, false, livery !== 0);
      kit.forEach((part, i) => (part.visible = i === n));
      scars.position.y = 0.3 * ([1, 0.91, 0.78, 0.9, 1.04, 0.8][n] - 1);
      customize(turret, n, true, livery !== 0);
    };
    if (mine) choose(variant, pattern);
    else {
      gear.select(id);
      customize(turret, id, true);
    }
    chassis.add(hull, turret, tracks.belt, wheels.wheels, unit, tracks.sprockets);
    group.add(chassis, contact, ring);
    world.add(group);
    const label = document.createElement('div');
    label.className = mine ? 'label own' : 'label';
    label.textContent = name;
    label.hidden = true;
    document.body.append(label);
    return {
      group,
      chassis,
      hull,
      plates,
      gear,
      exhaust: 0,
      contact,
      tracks,
      choose,
      wheels,
      scars,
      soil,
      suspension: new Suspension(),
      turret,
      label,
      ring,
      dust: 0,
      smoke: 0,
      lastCooldown: 0,
      barrel,
      unit,
      recoil: 1,
    };
  });
  for (const model of tanks) prepareChassis(model.chassis);
  const center = new T.Vector3();
  const lamps = [-1, 1].map((side) => {
    const lamp = new T.SpotLight(0xffdc97, 0, 12, 0.41, 0.74, 1.5);
    lamp.position.set(0.72 * side, 1.17, 1.73);
    lamp.target.position.set(side * 1.5, 0, 7.4);
    tanks[playerId].chassis.add(lamp, lamp.target);
    return lamp;
  });
  const shots = new T.InstancedMesh(
    new T.SphereGeometry(0.18, 8, 6),
    new T.MeshBasicMaterial({ color: 0xffeb90 }),
    64,
  );
  shots.frustumCulled = false;
  world.add(shots);
  const fx = Array.from({ length: 40 }, () => {
    const m = new T.Sprite(
      new T.SpriteMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending }),
    );
    world.add(m);
    return { m, age: 1, size: 0, flash: false };
  });
  const mist = document.createElement('canvas');
  mist.width = mist.height = 64;
  const ctx = mist.getContext('2d')!,
    gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'white');
  gradient.addColorStop(1, '#ffffff00');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 100; i++) {
    const angle = i * 2.4,
      r = 21 * Math.sqrt(Math.random()),
      radius = 4 + Math.random() * 7;
    const x = 32 + r * Math.cos(angle),
      y = 32 + r * Math.sin(angle);
    const wisp = ctx.createRadialGradient(x, y, 0, x, y, radius);
    wisp.addColorStop(0, '#ffffff55');
    wisp.addColorStop(1, '#ffffff00');
    ctx.fillStyle = wisp;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  const cloudMap = new T.CanvasTexture(mist);
  const glow = mist.cloneNode() as HTMLCanvasElement;
  const paint = glow.getContext('2d')!;
  const fireball = paint.createRadialGradient(32, 32, 0, 32, 32, 32);
  fireball.addColorStop(0, '#ffffff');
  fireball.addColorStop(0.14, '#fff7bc');
  fireball.addColorStop(0.27, '#ffac32cc');
  fireball.addColorStop(0.54, '#ff640044');
  fireball.addColorStop(1, '#ff450000');
  paint.fillStyle = fireball;
  paint.fillRect(0, 0, 64, 64);
  const glowMap = new T.CanvasTexture(glow);
  for (const f of fx) f.m.material.map = glowMap;
  const distortion = optics(world);
  const tracerGeometry = new T.ConeGeometry(0.076, 2.4, 6).rotateX(-Math.PI / 2).translate(0, 0, -1.2);
  const tracers = new T.InstancedMesh(
    tracerGeometry,
    new T.MeshBasicMaterial({
      color: 0xffac46,
      transparent: true,
      opacity: 0.88,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
    64,
  );
  tracers.frustumCulled = false;
  world.add(tracers);
  const halos = new T.InstancedMesh(
    new T.PlaneGeometry(1.55, 1.55),
    new T.MeshBasicMaterial({
      map: glowMap,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
    64,
  );
  halos.frustumCulled = false;
  world.add(halos);
  // Keep a single short-lived light for the strongest blast.
  const flash = new T.PointLight(0xffa04a, 0, 9, 2);
  world.add(flash);
  const embers = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.062),
    new T.MeshBasicMaterial({ color: 0xffffff }),
    96,
  );
  embers.frustumCulled = false;
  embers.count = 0;
  world.add(embers);
  const fragments = Array.from({ length: 96 }, () => ({
    scrap: false,
    water: false,
    settle: false,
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
  const wreckage = new T.InstancedMesh(
    new T.BoxGeometry(0.38, 0.07, 0.23),
    new T.MeshStandardMaterial({ color: 0x39362f, metalness: 0.44 }),
    160,
  );
  wreckage.count = 0;
  wreckage.frustumCulled = false;
  world.add(wreckage);
  let wreckIndex = 0;
  const rotationStamp = new T.Matrix4();
  const sparkColor = new T.Color();
  const stamp = new T.Matrix4();
  let nextFragment = 0;
  function burst(e: SimEvent) {
    if (reduceMotion.matches) return;
    const death = e.type === 'death';
    if (!e.ricochet) fauna.blast(e.x, e.z, death ? 8 : 4);
    distortion.pulse(e);
    for (let i = 0; i < (death ? 28 + quality.level * 8 : 9 + quality.level * 3); i++) {
      const bit = fragments[nextFragment++ % fragments.length];
      const angle = Math.random() * Math.PI * 2,
        speed = 2 + Math.random() * (death ? 7 : e.ricochet ? 12 : 4);
      bit.scrap = death && i % 3 === 0;
      bit.settle = bit.scrap;
      bit.water = false;
      bit.p.set(e.x, elevation(e.x, e.z) + 1.55, e.z);
      bit.v.set(Math.sin(angle) * speed, Math.random() * (death ? 6 : 3), Math.cos(angle) * speed);
      bit.life = bit.settle ? 2 : 0.14 + Math.random() * (death ? 0.56 : 0.19);
    }
  }
  const clouds = Array.from({ length: 120 }, () => {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({ map: cloudMap, transparent: true, depthWrite: false }),
    );
    sprite.visible = false;
    world.add(sprite);
    return {
      sprite,
      vx: 0,
      vz: 0,
      ambient: false,
      life: 0,
      smoke: false,
      blast: false,
      owner: undefined as number | undefined,
    };
  });
  let cloudIndex = 0;
  function puff(x: number, y: number, z: number, smoke: boolean, owner?: number) {
    const f = clouds[cloudIndex++ % clouds.length];
    f.life = 1;
    f.vx = f.vz = 0;
    f.ambient = false;
    f.smoke = smoke;
    f.sprite.material.rotation = Math.random() * Math.PI * 2;
    f.blast = false;
    f.owner = owner;
    f.sprite.position.set(x, y + elevation(x, z), z);
    f.sprite.material.color.set(
      smoke
        ? owner !== undefined && (state.tanks[owner]?.hp ?? 100) < 50
          ? 0x171819
          : 0x534e48
        : [0xbda57b, 0x958e88, 0xe3ad6d, 0xe5f6ff][field],
    );
  }
  const battle = battlefield(world, field, cloudMap, glowMap, tanks[playerId].turret, fauna.burn);
  const mask = particleMask(world);
  let rotation = 0;
  let slot = 0;
  const visibleTanks = () =>
    state.inScene ? projected(state.tanks, playerId, (t) => state.inScene!(t)) : state.tanks;
  function effects() {
    const seen = visibleTanks();
    trails.step(seen);
    seen.forEach((t, i) => {
      if (!t?.hp) return;
      const prev = last[i],
        model = tanks[i];
      const plate = model.plates.find((p) => p.visible)!;
      if (!prev?.hp || prev.hp < t.hp) {
        repair(model.hull.geometry);
        repair(plate.geometry);
        return;
      }
      if (prev.hp === t.hp) return;
      const hit = state.events.find((e) => e.type === 'hit' && Math.hypot(e.x - t.x, e.z - t.z) < 2.3);
      const angle =
        (hit ? Math.atan2(hit.x - t.x, hit.z - t.z) : i === playerId ? (state.combat?.bearing ?? 0) : t.yaw) -
        t.yaw;
      for (const mesh of [model.hull, plate])
        dent(mesh.geometry, 1.14 * Math.sin(angle), 1.42 * Math.cos(angle));
    });
    for (const e of state.events) {
      if (e.ricochet) {
        burst(e);
        continue;
      }
      if (e.type === 'fire' && !reduceMotion.matches) distortion.pulse(e);
      battle.event(e);
      const f = fx[slot++ % fx.length];
      f.age = 0;
      f.flash = e.type === 'fire';
      if (f.flash) {
        puff(e.x, 1.58, e.z, true);
        clouds[(cloudIndex - 1) % clouds.length].life = 0.62;
      } else {
        burst(e);
        const large = e.type === 'death';
        imprint(floor.geometry, e.x, e.z, large ? 3 : 1.32, large ? 0.4 : 0.14, true);
        const count = reduceMotion.matches ? 0 : large ? 18 : 8;
        for (let j = 0; j < count; j++) {
          const a = (j * 2 * Math.PI) / count;
          puff(e.x + 0.55 * Math.sin(a), 0.18, e.z + 0.55 * Math.cos(a), false);
          const wave = clouds[(cloudIndex - 1) % clouds.length];
          wave.vx = Math.sin(a) * (large ? 11 : 6);
          wave.vz = Math.cos(a) * (large ? 11 : 6);
        }
      }
      if (f.flash && !reduceMotion.matches) fauna.scatter(e.x, e.z);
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
      f.m.position.set(e.x, 1.5 + elevation(e.x, e.z), e.z);
      const energy = e.type === 'death' ? 210 : e.type === 'fire' ? 32 : 24;
      if (!reduceMotion.matches && energy >= flash.intensity) {
        flash.position.copy(f.m.position);
        flash.intensity = energy;
      }
    }
  }
  function resize() {
    renderer.setPixelRatio(
      Math.min(1.5, devicePixelRatio, Math.sqrt((software ? 340000 : 2600000) / (innerWidth * innerHeight))) *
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
    const me = state.tanks[playerId];
    plane.constant = -(1.58 + (me ? elevation(me.x, me.z) : 0));
    let pos = ray.ray.intersectPlane(plane, point);
    for (let i = 0; pos && i < 4; i++) {
      plane.constant = -(1.58 + elevation(pos.x, pos.z));
      pos = ray.ray.intersectPlane(plane, point);
    }
    return pos && me ? Math.atan2(pos.x - me.x, pos.z - me.z) : (me?.aim ?? 0);
  }
  let smokeDelay = 0;
  const trails = tracks(
    world,
    tanks.length,
    (x, z) => imprint(floor.geometry, x, z, 0.48, 0.027, false),
    online ? playerId : undefined,
  );
  let last: SceneState['tanks'] = [];
  function beforeStep() {
    last = visibleTanks().map((t) => t && { ...t });
  }
  let preview = !online;
  let follow = false;
  let spectating = false;
  let x = 0,
    z = 0;
  function render(dt: number, alpha = 1) {
    trails.fade(dt);
    if (!reduceMotion.matches && (smokeDelay -= dt) <= 0) {
      smokeDelay = 0.32;
      for (const [wx, wz] of wrecks) {
        puff(wx, 1.8, wz, true);
        clouds[(cloudIndex - 1) % clouds.length].ambient = true;
      }
    }
    const poses = visibleTanks().map((t, i) => {
      const from = last[i];
      if (!from?.hp || !t?.hp) return t;
      const pose = {
        ...t,
        x: T.MathUtils.lerp(from.x, t.x, alpha),
        z: T.MathUtils.lerp(from.z, t.z, alpha),
        yaw: lerpAngle(from.yaw, t.yaw, alpha),
        aim: lerpAngle(from.aim, t.aim, alpha),
      };
      return { ...pose, ...fitHull(pose.x, pose.z, pose.yaw, walls) };
    });
    battle.update(dt, state.combat, wind.value, reduceMotion.matches);
    const own = poses[playerId];
    const attacker = own?.respawn && state.combat ? attackerOf(state.combat.feed, playerId) : undefined;
    const killer = attacker === undefined ? undefined : poses[attacker];
    const me = own?.respawn && killer?.hp && !reduceMotion.matches ? killer : own;
    if (preview)
      poses.forEach((_, i) => {
        if (i !== playerId) poses[i] = undefined;
      });
    if (preview && me) poses[playerId] = { ...me, x: camera.aspect < 0.89 ? -17 : -9, z: -34 };
    fauna.update(dt, poses, reduceMotion.matches);
    if (!preview)
      crush(dt, poses, state.shots, reduceMotion.matches, (x, z) => {
        for (let k = 0; k < 5; k++) puff(x + Math.sin(k) * 0.6, 0.54, z + Math.cos(k) * 0.6, false);
      });
    if (me) {
      if (spectating && own?.hp) follow = false;
      spectating = !!own?.respawn;
      const lead = reduceMotion.matches ? 0 : 0.14;
      const limitX = horizontalLimit(camera.aspect);
      const weight = follow && !reduceMotion.matches ? 1 - Math.exp(-dt * 10) : 1;
      x = T.MathUtils.lerp(x, T.MathUtils.clamp(me.x + lead * me.vx, -limitX, limitX), weight);
      z = T.MathUtils.lerp(z, T.MathUtils.clamp(me.z + lead * me.vz, -31, 31), weight);
      follow = !!me.hp;
    } else {
      follow = false;
    }
    const scale = Math.max(1, Math.min(1.65, 1 / camera.aspect));
    // Portrait raises the camera. Keep the same clear distance around the player.
    if (!preview && quality.sample(dt)) resize();
    if (!reduceMotion.matches) wind.value += dt;
    const phase = ((300 - (state.remaining ?? 300)) * Math.PI) / 75;
    sun.position.x = -47 + 24 * Math.sin(phase);
    sun.position.y = 40 + 13 * Math.sin(phase * 0.5);
    weather.update(dt, x, z, scale, quality.level, reduceMotion.matches, phase);
    landscape.update(dt, wind.value);
    lightShafts?.();
    for (const lamp of lamps) lamp.intensity = preview ? 0 : Math.max(0, 1.78 - sun.intensity) * 65;
    const height = elevation(x, z) * 0.5;
    camera.position.set(x, height + 29 * scale, z + 21 * scale);
    camera.lookAt(x, height, z);
    if (preview && me) {
      // Stage the actual playable chassis in the north clearing.
      const portrait = camera.aspect < 0.89;
      const distance = portrait ? 6.3 / camera.aspect : Math.max(7.1, 8.9 / camera.aspect);
      const drift = reduceMotion.matches ? 0 : Math.sin(wind.value * 0.24) * 0.085;
      const angle = 0.84 + drift;
      const anchor = poses[playerId]!;
      const h = elevation(anchor.x, anchor.z);
      camera.position.set(
        anchor.x + distance * Math.sin(angle),
        h + 3.25 + distance * 0.16,
        anchor.z + distance * Math.cos(angle),
      );
      camera.lookAt(anchor.x, h + 1, anchor.z);
      camera.translateX(portrait ? 0 : -distance * camera.aspect * 0.178);
      if (portrait) camera.translateY(-distance * 0.233);
      haze.near = distance + 1;
      haze.far = distance + 24;
    }
    camera.updateMatrixWorld();
    tanks.forEach((model, i) => {
      const { group, turret, label, ring } = model;
      const t = poses[i];
      if (!t?.hp || (preview && i !== playerId)) {
        model.gear.reset();
        model.tracks.reset();
        model.wheels.reset();
        model.suspension.reset();
        group.visible = false;
        label.hidden = true;
        label.style.removeProperty('--hp');
        return;
      }
      if (!group.visible) model.soil.value = 0;
      if (!preview) model.soil.value = Math.min(1, model.soil.value + (dt * Math.hypot(t.vx, t.vz)) / 85);

      const groundPose = footing(t.x, t.z, t.yaw);
      const base = groundPose.y - 0.025;
      const wet = floor.material.roughness < 0.7;
      model.tracks.update(
        t,
        dt,
        base,
        groundPose.pitch,
        groundPose.roll,
        model.soil.value * (wet ? 1 : 0.48),
        field === 3,
      );
      model.wheels.update(t, base, groundPose.pitch, groundPose.roll, dt);
      model.scars.visible = t.hp < 100;
      model.scars.geometry.setDrawRange(0, t.hp <= 35 ? Infinity : 378);

      if (
        group.position.y !== base ||
        !group.visible ||
        group.position.x !== t.x ||
        group.position.z !== t.z ||
        model.contact.rotation.y !== t.yaw
      ) {
        drape(model.contact.geometry, t.x, base, t.z, t.yaw);
        drape(ring.geometry, t.x, base, t.z, 0);
      }
      group.position.set(t.x, base, t.z);
      group.visible = true;
      ring.visible = !preview;
      if (preview) group.rotation.y = 0.04 + rotation;
      else group.rotation.y = 0;
      model.contact.rotation.y = t.yaw;
      if (!reduceMotion.matches) model.suspension.update(t, dt);
      else model.suspension.reset();
      model.chassis.rotation.set(
        groundPose.pitch + model.suspension.pitch,
        t.yaw,
        groundPose.roll + model.suspension.roll,
        'YXZ',
      );
      turret.rotation.y = preview ? 0.33 + 0.06 * Math.sin(wind.value * 0.32) : t.aim - t.yaw;
      if (t.cooldown > model.lastCooldown + 0.2) model.recoil = 0;
      model.lastCooldown = t.cooldown;
      model.recoil = Math.min(1, model.recoil + dt);
      const room = preview
        ? Infinity
        : wallDistance(barrelClearance, t.x, t.z, Math.sin(t.aim), Math.cos(t.aim));
      model.barrel.scale.z = Math.min(1, room / 3.16);
      model.barrel.position.z = -recoilDistance(model.recoil) * (reduceMotion.matches ? 0.2 : 1);
      const load = model.gear.update(t, dt, wind.value, model.suspension.pitch, reduceMotion.matches);
      model.exhaust -= dt;
      if (!preview && !reduceMotion.matches && model.exhaust <= 0 && Math.hypot(t.vx, t.vz) > 0.3) {
        model.exhaust = 0.39 - 0.32 * load;
        puff(t.x - 1.64 * Math.sin(t.yaw), 0.87, t.z - 1.64 * Math.cos(t.yaw), true, i);
        const exhaust = clouds[(cloudIndex - 1) % clouds.length];
        exhaust.life = 0.22 + 0.48 * load;
      }
      model.dust -= dt;
      model.smoke -= dt;
      if (t.hp > 0 && Math.hypot(t.vx, t.vz) > 2 && model.dust <= 0) {
        model.dust = reduceMotion.matches ? 0.45 : 0.085;
        const side = Math.random() > 0.5 ? 1 : -1;
        const splash = wet && field !== 3 && puddle(t.x, t.z);
        if (splash && !reduceMotion.matches) landscape.wave(t.x, t.z);
        if (!reduceMotion.matches && wet)
          for (let k = 0; k < 3; k++) {
            const b = fragments[nextFragment++ % fragments.length];
            b.scrap = !splash;
            b.water = splash;
            b.settle = false;
            b.life = 0.23 + Math.random() * 0.14;
            b.p.set(t.x + side * Math.cos(t.yaw), base + 0.3, t.z - side * Math.sin(t.yaw));
            b.v.set(-t.vx * 0.4, 2 + Math.random() * 2, -t.vz * 0.4);
          }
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
      const v = point.set(t.x, base + 3, t.z - 1).project(camera);
      const pos = edgeLabel(center.set(t.x, base + 1, t.z).project(camera), v, innerWidth, innerHeight);
      label.hidden = pos.hidden;
      const name = t.name ?? names[i];
      if (label.textContent !== name) label.textContent = name;
      label.style.left = pos.left + '%';
      label.style.top = pos.top + '%';
      label.style.setProperty('--hp', t.hp + '%');
    });
    tracers.count = 0;
    shots.count = Math.min(64, state.shots.length);
    for (let i = 0; i < shots.count; i++) {
      const shot = state.shots[i];
      if (shot.aim !== undefined && !reduceMotion.matches)
        tracers.setMatrixAt(
          tracers.count++,
          stamp.makeRotationY(shot.aim).setPosition(shot.x, elevation(shot.x, shot.z) + 1.5, shot.z),
        );
      shots.setMatrixAt(i, stamp.makeTranslation(shot.x, elevation(shot.x, shot.z) + 1.5, shot.z));
    }
    if (tracers.count) tracers.instanceMatrix.needsUpdate = true;
    halos.count = shots.count;
    if (shots.count) {
      shots.instanceMatrix.needsUpdate = true;
      const billboard = new T.Matrix4();
      for (let i = 0; i < shots.count; i++) {
        shots.getMatrixAt(i, stamp);
        halos.setMatrixAt(i, billboard.makeRotationFromQuaternion(camera.quaternion).copyPosition(stamp));
      }
      halos.instanceMatrix.needsUpdate = true;
    }
    debris.count = 0;
    embers.count = 0;
    for (const bit of fragments) {
      if (bit.life <= 0) continue;
      bit.life -= dt;
      bit.p.addScaledVector(bit.v, dt);
      bit.p.y -= 4.905 * dt * dt;
      bit.v.y -= 9.81 * dt;
      const size = T.MathUtils.clamp(bit.life * 9, 0, 1);
      if (bit.p.y < elevation(bit.p.x, bit.p.z) + 0.08) {
        if (bit.settle) {
          wreckage.setMatrixAt(
            wreckIndex++ % 160,
            stamp.makeRotationY(bit.v.x).setPosition(bit.p.x, elevation(bit.p.x, bit.p.z) + 0.05, bit.p.z),
          );
          wreckage.count = Math.min(wreckage.count + 1, 160);
          wreckage.instanceMatrix.needsUpdate = true;
        }
        bit.life = 0;
        continue;
      }
      if (bit.scrap) {
        debris.setMatrixAt(debris.count++, stamp.makeRotationX(bit.life * 17).setPosition(bit.p));
        continue;
      }
      embers.setColorAt(
        embers.count,
        sparkColor.set(bit.water ? 0x8dd7ff : bit.life > 0.18 ? 0xfff9be : 0xff7322),
      );
      stamp.makeScale(size, size, bit.water ? size : size * 2.5);
      stamp.premultiply(rotationStamp.makeRotationY(Math.atan2(bit.v.x, bit.v.z)));
      embers.setMatrixAt(embers.count++, stamp.setPosition(bit.p));
    }
    if (debris.count) debris.instanceMatrix.needsUpdate = true;
    if (embers.count) embers.instanceColor!.needsUpdate = embers.instanceMatrix.needsUpdate = true;
    for (const f of fx) {
      f.age += dt * (f.flash ? 7 : 2);
      f.m.visible = f.age < 1;
      if (f.m.visible) {
        f.m.scale.setScalar(f.size * (3.6 + f.age * 1.9));
        f.m.position.y += dt * 3;
        f.m.material.color.set(f.flash || f.age < 0.2 ? 0xffda64 : f.age < 0.5 ? 0xec6924 : 0x403931);
        const secondary = f.size === 3 && f.age > 0.31 ? 0.43 * Math.exp(-(((f.age - 0.49) * 10) ** 2)) : 0;
        f.m.material.opacity = Math.min(1, (1 - f.age) ** 1.6 + secondary);
      }
    }
    for (const f of clouds) {
      if (f.owner !== undefined && !poses[f.owner]?.hp) f.life = 0;
      f.life -= dt * (f.ambient ? 0.28 : f.smoke ? 0.78 : f.vx || f.vz ? 1.65 : 0.82);
      f.sprite.visible = f.life > 0;
      if (!f.sprite.visible) continue;
      if (f.vx || f.vz) {
        const pos = f.sprite.position;
        pos.x += dt * f.vx * f.life;
        pos.z += dt * f.vz * f.life;
        pos.y = elevation(pos.x, pos.z) + 0.2 + (1 - f.life) * 0.55;
        f.sprite.scale.setScalar(1.1 + (1 - f.life) * 1.6);
        f.sprite.material.opacity = f.life * 0.68;
        continue;
      }
      f.sprite.material.rotation += dt * 0.38;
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
      if (f.ambient) {
        f.sprite.material.opacity = 0.62 * f.life;
        f.sprite.position.x += dt * 0.68;
        f.sprite.position.y += dt * 1.76;
        f.sprite.scale.setScalar(1.2 + 3.8 * (1 - f.life));
        continue;
      }
      f.sprite.material.opacity = f.life * (f.smoke ? 0.82 : 0.27);
      f.sprite.scale.setScalar((1.35 - f.life) * 2.25);
      if (!reduceMotion.matches) {
        const gust = 0.84 + 0.38 * Math.sin(wind.value * 1.25 + f.sprite.position.z * 0.17);
        f.sprite.position.x += dt * gust;
        f.sprite.position.z += dt * gust * 0.38;
      }
      f.sprite.position.y += dt * (f.smoke ? 2.5 : 0.62);
    }

    mask(camera, canvas, !preview && own?.hp ? tanks[playerId].group.position : undefined);
    distortion.update(
      dt,
      camera,
      !reduceMotion.matches && quality.level > 0 && Math.min(canvas.width, canvas.height) >= 192,
    );
    renderer.render(world, camera);
    flash.intensity *= Math.exp(-dt * 16);
  }
  function dispose(final = true) {
    window.removeEventListener('resize', resize);
    for (const { label, unit } of tanks) {
      label.remove();
      unit.material.map?.dispose();
    }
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
    releaseForest();
    weather.dispose();
    materials.dispose();
    distortion.dispose();
    net.dispose();
    trails.dispose();
    camo.dispose();
    paintMap.dispose();
    shadeMap.dispose();
    glowMap.dispose();
    cloudMap.dispose();
    sun.shadow.dispose();
    if (final) {
      renderer.dispose();
      canvas.remove();
    }
  }
  return {
    deploy() {
      preview = false;
      follow = false;
    },
    renderer,
    software,
    rotate: (angle: number) => (rotation += angle),
    changeModel(n: number, livery = 0) {
      tanks[playerId].choose(n, livery);
      prepareChassis(tanks[playerId].chassis);
    },
    setWeather: weather.set,
    beforeStep,
    render,
    effects,
    aim,
    canvas,
    dispose,
  };
}
