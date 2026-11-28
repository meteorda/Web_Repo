import * as THREE from 'three';

// 全域共用雪景混合係數 (0 = 一般季節, 1 = 冬季雪景)
export const snowGlobalUniform = { value: 0.0 };
const compiledShaders = new Set();

export function setGlobalSnowMix(isSnow) {
  const v = isSnow ? 1.0 : 0.0;
  snowGlobalUniform.value = v;
  for (const s of compiledShaders) {
    if (s?.uniforms?.uSnowMix) {
      s.uniforms.uSnowMix.value = v;
    }
  }
}

/**
 * 為任意 MeshStandardMaterial / MeshPhysicalMaterial 注入輕量朝上表面積雪 Shader
 * 支援一般 Mesh 與 InstancedMesh（樹木／石塊），不需額外貼圖且不影響透明水面與發光物件
 */
export function applySnowShader(mat, options = {}) {
  if (!mat || mat.userData?.snowPatched) return mat;
  if (mat.transparent && (mat.opacity ?? 1) < 0.95) return mat;
  if (mat.depthWrite === false) return mat;
  if ((mat.emissiveIntensity ?? 0) > 0.35) return mat;

  const {
    strength = 0.85,
    threshold = 0.50,
    snowColor = 0xf1f6fb,
  } = options;

  mat.userData = mat.userData || {};
  mat.userData.snowPatched = true;
  const col = new THREE.Color(snowColor);

  const prevOnBeforeCompile = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prevOnBeforeCompile) prevOnBeforeCompile(shader, renderer);

    compiledShaders.add(shader);
    shader.uniforms.uSnowMix = { value: snowGlobalUniform.value };
    shader.uniforms.uSnowStrength = { value: strength };
    shader.uniforms.uSnowThreshold = { value: threshold };
    shader.uniforms.uSnowColor = { value: col };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vSnowWorldNormal;`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        #ifdef USE_INSTANCING
          vSnowWorldNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
        #else
          vSnowWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
        #endif`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uSnowMix;
        uniform float uSnowStrength;
        uniform float uSnowThreshold;
        uniform vec3 uSnowColor;
        varying vec3 vSnowWorldNormal;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        if (uSnowMix > 0.001) {
          float snowUp = smoothstep(uSnowThreshold - 0.18, uSnowThreshold + 0.18, normalize(vSnowWorldNormal).y);
          diffuseColor.rgb = mix(diffuseColor.rgb, uSnowColor, snowUp * uSnowStrength * uSnowMix);
        }`
      );
  };
  mat.customProgramCacheKey = () => `snow_v1_${strength}_${threshold}`;
  mat.needsUpdate = true;
  return mat;
}

export function applySnowToGroup(root, options = {}) {
  if (!root) return;
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    if (obj.userData?.ignoreRaycast || obj.userData?.skipSnow) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((m) => applySnowShader(m, options));
  });
}
