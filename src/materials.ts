import * as T from 'three';

// Keep the procedural surfaces usable while the local detail maps decode.
export function surfaces(floor: T.MeshStandardMaterial, time: { value: number }, field: number) {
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
      shader.uniforms.phase = time;
      shader.uniforms.detailAmount = { value: [1, 0.32, 0.52, 0.24][field] };
      shader.uniforms.soil = { value: map };
      shader.fragmentShader =
        'uniform float phase,detailAmount; uniform sampler2D soil;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
     #include <map_fragment>
     vec3 detail=texture2D(soil,vMapUv*24.).rgb;
     vec2 q=vMapUv*39.+vec2(phase*0.21,phase*0.08);
     float cloud=smoothstep(0.18,1.5,sin(q.x+cos(q.y))+cos(q.y+0.5*sin(q.x*2.)));
     diffuseColor.rgb*=mix(vec3(1.),clamp(0.32+detail*2.05,0.45,1.8),detailAmount)*(1.-0.24*cloud);
   `,
        );
      // Approximate a reflected horizon in slick parts of the roughness map.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec3 reflected=reflect(-normalize(vViewPosition),normal);
        vec2 groundXZ=vec2(vMapUv.x-0.5,0.5-vMapUv.y)*192.;
        float basin=sin(0.58*groundXZ.x+0.33*groundXZ.y)+cos(0.85*groundXZ.y-0.25*groundXZ.x)+0.35*sin(2.2*groundXZ.x+groundXZ.y);
        float slick=(1.-smoothstep(0.49,0.69,roughness))*smoothstep(1.12,1.44,basin);
        reflected.y+=0.09*sin(11.*groundXZ.x+phase*2.)*cos(6.*groundXZ.y-phase);
        
        float horizon=smoothstep(-0.2,0.55,reflected.y+0.14*sin(31.*reflected.x));
        outgoingLight=mix(outgoingLight,vec3(0.38,0.52,0.69),slick*(0.12+0.42*horizon));
        #include <opaque_fragment>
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

// Splash line rises with distance. UV noise keeps the deposits fixed on the chassis.
export function deposits(material: T.MeshStandardMaterial, tint: T.Color) {
  const amount = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.soilLevel = amount;
    shader.uniforms.soilColor = { value: tint };
    shader.vertexShader =
      'varying float clearance;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n clearance=position.y;',
      );
    shader.fragmentShader =
      'varying float clearance; uniform float soilLevel; uniform vec3 soilColor;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
   #include <map_fragment>
   float grit=fract(sin(dot(floor(vMapUv*185.),vec2(12.9898,78.233)))*43758.545);
   float line=clearance+0.34*grit+0.12*sin(87.*vMapUv.x);
   float mask=(1.-smoothstep(0.68,1.66,line))*soilLevel;
   diffuseColor.rgb=mix(diffuseColor.rgb,soilColor*(0.35+grit*0.48),mask);
  `,
      );
  };
  return amount;
}
