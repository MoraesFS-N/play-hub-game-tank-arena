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
    const mat = mesh.material;
    const previous = mat.onBeforeCompile.bind(mat);
    const key = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => key + '-pattern';
    mat.onBeforeCompile = (shader, renderer) => {
      previous(shader, renderer);
      shader.uniforms.pattern = { value: map };
      shader.vertexShader =
        'attribute float painted; varying float paintMask;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npaintMask=painted;');
      shader.fragmentShader =
        'uniform sampler2D pattern; varying float paintMask;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          '#include <color_fragment>\ndiffuseColor.rgb*=mix(vec3(1.),texture2D(pattern,vMapUv).rgb,paintMask);',
        );
    };
  }
  return { bind, select, dispose: () => map.dispose() };
}
