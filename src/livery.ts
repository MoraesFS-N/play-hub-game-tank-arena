import * as T from 'three';

export const liveries = [
  { name: 'Original', colors: ['#74795e', '#b6aa81', '#383d36'] },
  { name: 'Mata', colors: ['#657644', '#2e412f', '#aaa166'] },
  { name: 'Deserto', colors: ['#d0b17a', '#935e3c', '#f2dcad'] },
  { name: 'Ártica', colors: ['#e0e7e6', '#61727e', '#a1b1ba'] },
  { name: 'Urbana', colors: ['#626972', '#282e36', '#a6a299'] },
  { name: 'Basalto', colors: ['#323639', '#171d22', '#8d4833'] },
];

export function savedLivery(value: string | null) {
  const index = Number(value);
  return Number.isInteger(index) && index >= 0 && index < liveries.length ? index : 0;
}

// Separate paint from metal hardware without additional draws or changes to wear UVs.
export function camouflage() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  let current = -1;
  function select(index: number) {
    if (index === current) return;
    current = index;
    const colors = liveries[index].colors;
    ctx.fillStyle = index ? colors[0] : '#ffffff';
    ctx.fillRect(0, 0, 256, 256);
    let seed = 294;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    if (index)
      for (let i = 0; i < 32; i++) {
        ctx.fillStyle = colors[i % 3 === 0 ? 2 : 1];
        const x = random() * 256,
          y = random() * 256;
        for (let k = 0; k < 7; k++) {
          const u = (x + random() * 56) % 256,
            v = (y + random() * 36) % 256;
          for (const dx of [-256, 0, 256])
            for (const dy of [-256, 0, 256]) {
              if (index >= 4) ctx.fillRect(Math.floor(u / 8) * 8 + dx, Math.floor(v / 8) * 8 + dy, 24, 16);
              else {
                ctx.beginPath();
                ctx.ellipse(u + dx, v + dy, 21, 12, -0.58, 0, Math.PI * 2);
                ctx.fill();
              }
            }
        }
      }
    // Break up the silhouettes of the three natural patterns, keeping the
    // digital liveries square. Warp only when the selection changes.
    if (index > 0 && index < 4) {
      const source = ctx.getImageData(0, 0, 256, 256).data;
      const frame = ctx.createImageData(256, 256);
      const wave = Float32Array.from({ length: 256 }, (_, i) => Math.sin((i * Math.PI) / 128));
      for (let y = 0; y < 256; y++)
        for (let x = 0; x < 256; x++) {
          const u =
            Math.round(
              x +
                11 * wave[(3 * y + x) & 255] +
                4 * wave[(9 * y - 3 * x) & 255] +
                1.8 * wave[(23 * y + x) & 255] +
                random(),
            ) & 255;
          const v =
            Math.round(
              y +
                9 * wave[(4 * x - y) & 255] +
                3 * wave[(7 * x + 6 * y) & 255] +
                1.7 * wave[(13 * x - 19 * y) & 255] +
                random(),
            ) & 255;
          const dest = (y * 256 + x) * 4,
            src = (v * 256 + u) * 4;
          for (let c = 0; c < 4; c++) frame.data[dest + c] = source[src + c];
        }
      ctx.putImageData(frame, 0, 0);
    }
    map.needsUpdate = true;
  }
  function bind(mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>, paint: number) {
    const { color } = mesh.geometry.attributes;
    const target = new T.Color(paint);
    const mask = new Float32Array(color.count);
    for (let i = 0; i < color.count; i++)
      if (
        Math.abs(color.getX(i) - target.r) +
          Math.abs(color.getY(i) - target.g) +
          Math.abs(color.getZ(i) - target.b) <
        0.00001
      )
        mask[i] = 1;
    mesh.geometry.setAttribute('painted', new T.BufferAttribute(mask, 1));
    mesh.geometry.setAttribute('edgeDistance', panelEdges(mesh.geometry, mask));
    const mat = mesh.material;
    const previous = mat.onBeforeCompile.bind(mat);
    const key = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => key + '-pattern';
    mat.onBeforeCompile = (shader, renderer) => {
      previous(shader, renderer);
      shader.uniforms.pattern = { value: map };
      shader.vertexShader =
        'attribute vec3 edgeDistance; varying vec3 edgeGap; attribute float painted; varying float paintMask;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\npaintMask=painted; edgeGap=edgeDistance;',
        );
      shader.fragmentShader =
        'uniform sampler2D pattern; varying float paintMask; varying vec3 edgeGap;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          diffuseColor.rgb*=mix(vec3(1.),texture2D(pattern,vMapUv).rgb,paintMask);
          float gap=min(edgeGap.x,min(edgeGap.y,edgeGap.z));
          float wearNoise=texture2D(map,vMapUv*1.8).g;
          // Fade subpixel scratches instead of sampling a different edge on every frame.
          float footprint=max(0.007,0.5*fwidth(gap));
          float wear=(1.-smoothstep(0.009-footprint,0.009+footprint,gap))
                     *min(1.,0.012/footprint)*smoothstep(0.68,0.99,wearNoise);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.53,0.46,0.35),wear*0.68*paintMask);`,
        );
    };
  }
  return { bind, select, dispose: () => map.dispose() };
}

// For each painted triangle, interpolate distance to its exposed edges.
// A shared diagonal of two coplanar triangles must never show as a scratch.
export function panelEdges(geometry: T.BufferGeometry, mask: Float32Array) {
  const position = geometry.attributes.position;
  const gaps = new Float32Array(position.count * 3).fill(1);
  const edges = new Map<string, { face: number; axis: number; normal: T.Vector3 }>();
  const vertices = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  const cross = new T.Vector3(),
    delta = new T.Vector3();
  for (let i = 0; i < position.count; i += 3) {
    if (!mask[i]) continue;
    vertices.forEach((v, k) => v.fromBufferAttribute(position, i + k));
    const [a, b, c] = vertices;
    cross.subVectors(b, a).cross(delta.subVectors(c, a));
    const area = cross.length();
    if (area < 0.004) continue;
    const normal = cross.clone().normalize();
    const keys = vertices.map((v) =>
      v
        .toArray()
        .map((q) => Math.round(q * 10000))
        .join(','),
    );
    for (let axis = 0; axis < 3; axis++) {
      const j = (axis + 1) % 3,
        k = (axis + 2) % 3;
      const key = [keys[j], keys[k]].sort().join(':');
      const other = edges.get(key);
      if (other && other.normal.dot(normal) > 0.985) {
        for (let t = 0; t < 3; t++) gaps[(other.face + t) * 3 + other.axis] = 1;
        continue;
      }
      edges.set(key, { face: i, axis, normal });
      const altitude = area / vertices[j].distanceTo(vertices[k]);
      for (let t = 0; t < 3; t++) gaps[(i + t) * 3 + axis] = axis === t ? altitude : 0;
    }
  }
  return new T.BufferAttribute(gaps, 3);
}
