import { houses, wrecks } from './layout';
import * as T from 'three';
import { elevation } from './relief';

// Draw a crown from individual boughs, then reuse it across tiers of instanced firs.
export function forest(world: T.Scene, wind: { value: number }, snow = false) {
  let seed = 41352;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 384;
  const g = canvas.getContext('2d')!;
  g.translate(192, 192);
  g.lineCap = 'round';
  for (let i = 0; i < 17; i++) {
    g.rotate(2.4);
    const length = 124 + random() * 62;
    g.lineWidth = 6;
    g.strokeStyle = '#627064';
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(length, 0);
    g.stroke();
    for (let j = 0; j < 45; j++) {
      const t = j / 45;
      const width = (1 - t) * 46 + 3;
      for (const sign of [-1, 1]) {
        const x = length * t,
          y = (0.5 + random() * 0.5) * width * sign;
        g.strokeStyle = ['#9ea79c', '#d2d6c2', '#768572', '#f0eed4'][Math.floor(random() * 4)];
        g.lineWidth = 3 + random() * 4;
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x + Math.abs(y) * 0.7, y);
        g.stroke();
        g.lineWidth = 2;
        for (let k = 0; k < 7; k++) {
          const f = k / 7;
          g.beginPath();
          g.moveTo(x + Math.abs(y) * 0.7 * f, y * f);
          g.lineTo(x + Math.abs(y) * 0.7 * f + random() * 13, y * f + sign * 9);
          g.stroke();
        }
      }
    }
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const geo = new T.PlaneGeometry(2, 2, 6, 6).rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, 0.76 - 0.84 * Math.hypot(p.getX(i), p.getZ(i)));
  geo.computeVertexNormals();
  const foliage = new T.MeshStandardMaterial({
    map: texture,
    side: T.DoubleSide,
    alphaTest: 0.42,
    alphaToCoverage: true,
    roughness: 1,
  });
  const depth = new T.MeshDepthMaterial({ map: texture, alphaTest: 0.42, depthPacking: T.RGBADepthPacking });
  for (const material of [foliage, depth]) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.windTime = wind;
      shader.vertexShader =
        'uniform float windTime;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        vec3 center=instanceMatrix[3].xyz;
        transformed.x+=(0.075+0.042*sin(windTime*0.84+center.z*0.2))*sin(windTime*1.7+center.x*0.4+center.z*0.3);
        transformed.z+=0.055*cos(windTime+center.x*0.4);
     `,
        );
    };
  }
  const count = 272,
    layers = 7;
  const trees = new T.InstancedMesh(geo, foliage, count * layers);
  trees.customDepthMaterial = depth;
  const trunks = new T.InstancedMesh(
    new T.CylinderGeometry(0.12, 0.23, 1, 6),
    new T.MeshStandardMaterial({ color: 0x554333 }),
    count,
  );
  const marker = new T.Object3D(),
    color = new T.Color();
  const planted: { x: number; z: number }[] = [];
  for (let attempt = 0; attempt < count * 8 && planted.length < count; attempt++) {
    const i = planted.length;
    const u = random() * 102 - 51,
      v = (42.2 + random() * 10) * (i % 2 ? 1 : -1);
    const x = i % 4 < 2 ? u : v,
      z = i % 4 < 2 ? v : u;
    if (
      houses.some(([a, b]) => Math.abs(x - a) < 6 && Math.abs(z - b) < 5) ||
      wrecks.some(([a, b]) => Math.abs(x - a) < 3.8 && Math.abs(z - b) < 2.9) ||
      planted.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 2.5 ** 2)
    )
      continue;
    planted.push({ x, z });
    const h = 3.2 + random() * 5.4,
      y = elevation(x, z);
    marker.position.set(x, y + h * 0.32 - 0.25, z);
    marker.scale.set(1, h * 0.64 + 0.5, 1);
    marker.updateMatrix();
    trunks.setMatrixAt(i, marker.matrix);
    const tint = 0.8 + random() * 0.45;
    for (let k = 0; k < layers; k++) {
      const radius = h * (0.35 - k * 0.043);
      marker.position.set(x, y + h * (0.28 + k * 0.112), z);
      marker.rotation.y = random() * 6.28;
      marker.scale.set(radius, h * 0.17, radius);
      marker.updateMatrix();
      trees.setMatrixAt(i * layers + k, marker.matrix);
      trees.setColorAt(
        i * layers + k,
        color.set(snow ? 0xc7dfed : 0x769662).multiplyScalar(tint * (0.29 + k * 0.15)),
      );
    }
  }
  trunks.count = planted.length;
  trees.count = planted.length * layers;
  trees.castShadow = trees.receiveShadow = true;
  trunks.material.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = wind;
    shader.vertexShader =
      'uniform float windTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 origin=instanceMatrix[3].xyz;
      transformed.x+=0.13*(position.y+0.5)*sin(1.7*windTime+origin.x*0.4+origin.z*0.3);
      `,
      );
  };
  world.add(trees, trunks);
  return () => {
    texture.dispose();
    depth.dispose();
  };
}

// Soft shafts through gaps along the forest edge. One translucent batch, no depth writes.
export function shafts(world: T.Scene, sun: T.DirectionalLight, wind: { value: number }) {
  const intensity = { value: 0 };
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: { phase: wind, strength: intensity, lightDirection: { value: sun.position } },
    vertexShader: `
 uniform vec3 lightDirection;
 varying float weight;
 void main(){
   vec3 origin=instanceMatrix[3].xyz;
   vec3 axis=normalize(lightDirection);
   vec3 across=normalize(cross(axis,normalize(cameraPosition-origin))+vec3(0.00001));
   vec3 p=origin+axis*uv.y*12.+across*position.x*(1.6-uv.y)*instanceMatrix[0].x;
   weight=sin(uv.y*3.14159)*pow(max(0.,1.-4.*position.x*position.x),2.);
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,
    fragmentShader: `
 uniform float phase,strength;
 varying float weight;
 void main(){
   gl_FragColor=vec4(1.,0.89,0.66,strength*weight*(0.85+0.15*sin(phase*0.6)));
 }`,
  });
  const rays = new T.InstancedMesh(new T.PlaneGeometry(1, 1, 8, 8), material, 32);
  const matrix = new T.Matrix4();
  for (let i = 0; i < 32; i++) {
    const u = -35 + 10 * Math.floor(i / 4) + Math.sin(i) * 4;
    const x = i % 2 ? u : -37 + (i % 4),
      z = i % 2 ? -37 + (i % 4) : u;
    rays.setMatrixAt(i, matrix.makeScale(1.7 + Math.sin(i * 12.3), 1, 1).setPosition(x, elevation(x, z), z));
  }
  rays.frustumCulled = false;
  world.add(rays);
  return () => {
    intensity.value = Math.max(0, sun.intensity - 1.4) * 0.095;
    rays.visible = intensity.value > 0;
  };
}
