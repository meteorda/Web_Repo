import * as THREE from 'three';

export const snowGlobalUniform = { value: 0.0 };
const trackedMats = new Map();

export function setGlobalSnowMix(isSnow) {
  const v = isSnow ? 1.0 : 0.0;
  snowGlobalUniform.value = v;
  for (const [mat, cfg] of trackedMats.entries()) {
    if (isSnow) {
      if (cfg.clearMap && mat.map) {
        cfg.origMap = mat.map;
        mat.map = null;
        mat.needsUpdate = true;
      }
      if (mat.color && cfg.snowTint !== null) mat.color.setHex(cfg.snowTint);
      if (mat.emissive) {
        mat.emissive.setHex(cfg.snowEmissive);
        mat.emissiveIntensity = cfg.snowEmissiveI;
      }
    } else {
      if (cfg.clearMap && cfg.origMap) {
        mat.map = cfg.origMap;
        mat.needsUpdate = true;
      }
      if (mat.color && cfg.origColor !== null) mat.color.copy(cfg.origColor);
      if (mat.emissive && cfg.origEmissive !== null) {
        mat.emissive.copy(cfg.origEmissive);
        mat.emissiveIntensity = cfg.origEmissiveI;
      }
    }
  }
}

export function applySnowShader(mat, options = {}) {
  if (!mat || trackedMats.has(mat)) return mat;
  if (mat.transparent && (mat.opacity ?? 1) < 0.95) return mat;
  if (mat.depthWrite === false) return mat;
  if ((mat.emissiveIntensity ?? 0) > 0.35) return mat;

  const {
    clearMap = false,
    snowTint = null,
    snowEmissive = 0xdbeafe,
    snowEmissiveI = 0.38,
  } = options;

  trackedMats.set(mat, {
    origMap: mat.map || null,
    origColor: mat.color ? mat.color.clone() : null,
    origEmissive: mat.emissive ? mat.emissive.clone() : null,
    origEmissiveI: mat.emissiveIntensity ?? 0,
    clearMap,
    snowTint,
    snowEmissive,
    snowEmissiveI,
  });

  if (snowGlobalUniform.value > 0.5) {
    if (clearMap && mat.map) {
      mat.map = null;
      mat.needsUpdate = true;
    }
    if (mat.color && snowTint !== null) mat.color.setHex(snowTint);
    if (mat.emissive) {
      mat.emissive.setHex(snowEmissive);
      mat.emissiveIntensity = snowEmissiveI;
    }
  }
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
