import * as T from 'three';

// Keep the procedural surfaces usable while the local detail maps decode.
export function surfaces(floor: T.MeshStandardMaterial) {
  const loader = new T.TextureLoader();
  const textures: T.Texture[] = [];
  const armor: T.MeshStandardMaterial[] = [];
  let disposed = false;
  function load(name: string, repeat: number, apply: (texture: T.Texture) => void) {
    loader.load('./textures/' + name + '.jpg', (map) => {
      if (disposed) {
        map.dispose();
        return;
      }
      textures.push(map);
      map.wrapS = map.wrapT = T.RepeatWrapping;
      map.repeat.setScalar(repeat);
      map.anisotropy = 4;
      apply(map);
    });
  }
  load('grass_path_2_Diffuse', 1, (map) => {
    floor.onBeforeCompile = (shader) => {
      shader.uniforms.soil = { value: map };
      shader.fragmentShader =
        'uniform sampler2D soil;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
     #include <map_fragment>
     vec3 detail=texture2D(soil,vMapUv*24.).rgb;
     diffuseColor.rgb*=clamp(0.32+detail*2.05,0.45,1.8);
   `,
        );
    };
    floor.needsUpdate = true;
  });
  load('grass_path_2_nor_gl', 24, (map) => {
    floor.normalMap = map;
    floor.normalScale.setScalar(0.48);
    floor.needsUpdate = true;
  });
  load('rusty_metal_02_nor_gl', 2, (map) => {
    for (const material of armor) {
      material.normalMap = map;
      material.normalScale.setScalar(0.35);
      material.needsUpdate = true;
    }
  });
  load('rusty_metal_02_Rough', 2, (map) => {
    for (const material of armor) {
      material.roughnessMap = map;
      material.roughness = 0.86;
      material.needsUpdate = true;
    }
  });
  return {
    armor,
    dispose() {
      disposed = true;
      for (const map of textures) map.dispose();
    },
  };
}
