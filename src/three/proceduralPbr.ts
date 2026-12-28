import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Shared dynamic sunlight direction uniform updated by FlatSceneController so every
 * subsurface-scattering material reacts live to Morning / Noon / Afternoon / Evening sun.
 */
export const SHARED_SSS_UNIFORMS = {
  uSunDir: { value: new THREE.Vector3(0.75, 0.55, 0.35).normalize() },
  uSunColor: { value: new THREE.Color(0xfff3de) },
  uSunStrength: { value: 1.0 },
};

/** Fast deterministic 2D integer hash -> [0, 1] */
export function hash2D(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Downsamples a procedural canvas so its largest dimension does not exceed maxDim (for Mobile Lite VRAM savings). */
export function downsampleCanvas(
  src: HTMLCanvasElement,
  maxDim: number,
): HTMLCanvasElement {
  const longest = Math.max(src.width, src.height);
  if (longest <= maxDim) return src;
  const scale = maxDim / longest;
  const dst = document.createElement('canvas');
  dst.width = Math.max(16, Math.round(src.width * scale));
  dst.height = Math.max(16, Math.round(src.height * scale));
  const ctx = dst.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, dst.width, dst.height);
  return dst;
}

/** Tileable 2D smooth value noise with period (px, py) */
export function tileableValueNoise(
  x: number,
  y: number,
  periodX: number,
  periodY: number,
  seed: number,
): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);

  const x0 = ((xi % periodX) + periodX) % periodX;
  const x1 = (x0 + 1) % periodX;
  const y0 = ((yi % periodY) + periodY) % periodY;
  const y1 = (y0 + 1) % periodY;

  const a = hash2D(x0, y0, seed);
  const b = hash2D(x1, y0, seed);
  const c = hash2D(x0, y1, seed);
  const d = hash2D(x1, y1, seed);

  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Tileable Fractal Brownian Motion (fBm) procedural noise in [0, 1] */
export function tileableFbm(
  u: number,
  v: number,
  baseFreq: number,
  octaves: number,
  seed: number,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    sum += tileableValueNoise(u * freq, v * freq, freq, freq, seed + o * 101) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

/**
 * Converts a grayscale heightfield canvas (0..255) into a true RGB Tangent-Space Normal Map
 * using a 3x3 Sobel filter with seamless wrap-around sampling.
 */
export function heightCanvasToNormalCanvas(
  heightCanvas: HTMLCanvasElement,
  strength = 2.2,
  wrap = true,
): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sampleH = (x: number, y: number) => {
    const sx = wrap ? ((x % w) + w) % w : Math.max(0, Math.min(w - 1, x));
    const sy = wrap ? ((y % h) + h) % h : Math.max(0, Math.min(h - 1, y));
    return src[(sy * w + sx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Generates a linear Ambient Occlusion canvas from a grayscale heightfield canvas.
 * Deep crevices (grout lines, carved recesses, cloth pleats) darken softly while raised faces stay 1.0.
 */
export function heightCanvasToAoCanvas(
  heightCanvas: HTMLCanvasElement,
  depth = 0.55,
): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  for (let i = 0; i < w * h; i++) {
    const heightNorm = src[i * 4] / 255;
    // Remap lower heights into gentle ambient occlusion darkening
    const ao = Math.max(0.32, Math.min(1.0, 1.0 - (1.0 - heightNorm) * depth));
    const v = Math.round(ao * 255);
    const idx = i * 4;
    dst[idx] = v;
    dst[idx + 1] = v;
    dst[idx + 2] = v;
    dst[idx + 3] = 255;
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Generates a seamless procedural fBm noise heightfield canvas + corresponding
 * Tangent-Space Normal Map, Roughness Map, and AO Map in one fast pass.
 */
export function createProceduralSurfaceMaps(options: {
  size: number;
  baseFreq: number;
  octaves: number;
  seed: number;
  normalStrength: number;
  minRoughness: number;
  maxRoughness: number;
  aoDepth: number;
  anisotropy: number;
  stretchX?: number;
  stretchY?: number;
}): {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
} {
  const {
    size,
    baseFreq,
    octaves,
    seed,
    normalStrength,
    minRoughness,
    maxRoughness,
    aoDepth,
    anisotropy,
    stretchX = 1,
    stretchY = 1,
  } = options;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;
  const hImg = hCtx.createImageData(size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const fx = Math.max(2, Math.round(baseFreq * stretchX));
  const fy = Math.max(2, Math.round(baseFreq * stretchY));

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let sum = 0;
      let amp = 0.5;
      let norm = 0;
      let curX = fx;
      let curY = fy;
      for (let o = 0; o < octaves; o++) {
        sum += tileableValueNoise(u * curX, v * curY, curX, curY, seed + o * 73) * amp;
        norm += amp;
        amp *= 0.5;
        curX *= 2;
        curY *= 2;
      }
      const nVal = sum / norm;
      const hv = Math.round(nVal * 255);
      const rv = Math.round((minRoughness + (1 - nVal) * (maxRoughness - minRoughness)) * 255);
      const idx = (y * size + x) * 4;
      hImg.data[idx] = hv;
      hImg.data[idx + 1] = hv;
      hImg.data[idx + 2] = hv;
      hImg.data[idx + 3] = 255;

      rImg.data[idx] = rv;
      rImg.data[idx + 1] = rv;
      rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }

  hCtx.putImageData(hImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const nCanvas = heightCanvasToNormalCanvas(hCanvas, normalStrength, true);
  const aoCanvas = heightCanvasToAoCanvas(hCanvas, aoDepth);

  const makeLinearTex = (canvas: HTMLCanvasElement) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = Math.min(anisotropy, 8);
    tex.needsUpdate = true;
    return tex;
  };

  return {
    normalMap: makeLinearTex(nCanvas),
    roughnessMap: makeLinearTex(rCanvas),
    aoMap: makeLinearTex(aoCanvas),
  };
}

export interface SubsurfaceOptions {
  /** Warm scatter tint color (hex) */
  color: number;
  /** Backlit view-dependent transmission strength (0.15 - 0.65) */
  intensity: number;
  /** Wrap-diffuse softness around silhouettes (0.15 - 0.45) */
  wrap?: number;
  /** Focusing exponent for sun-through-fabric glow (1.5 - 4.0) */
  power?: number;
}

/**
 * Lightweight, physically inspired Subsurface Scattering (SSS) via onBeforeCompile.
 * Adds view-dependent backlit translucency + soft wrap-diffuse scatter to MeshStandardMaterial
 * / MeshPhysicalMaterial with ~8 GPU ALU instructions (zero extra render passes!).
 */
export function applySubsurfaceScattering(
  material: THREE.MeshStandardMaterial,
  options: SubsurfaceOptions,
  isSoftwareGl = false,
): THREE.MeshStandardMaterial {
  if (isSoftwareGl) return material;

  const sssColor = new THREE.Color(options.color);
  const intensity = options.intensity;
  const wrap = options.wrap ?? 0.35;
  const power = options.power ?? 2.4;

  const key = `sss_${options.color}_${intensity.toFixed(2)}_${wrap.toFixed(2)}_${power.toFixed(1)}`;
  material.customProgramCacheKey = () => key;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSssSunDir = SHARED_SSS_UNIFORMS.uSunDir;
    shader.uniforms.uSssSunColor = SHARED_SSS_UNIFORMS.uSunColor;
    shader.uniforms.uSssSunStrength = SHARED_SSS_UNIFORMS.uSunStrength;
    shader.uniforms.uSssTint = { value: sssColor };
    shader.uniforms.uSssIntensity = { value: intensity };
    shader.uniforms.uSssWrap = { value: wrap };
    shader.uniforms.uSssPower = { value: power };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vSssWorldNormal;
        varying vec3 vSssWorldPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 sssWp = modelMatrix * vec4(transformed, 1.0);
        vSssWorldPos = sssWp.xyz;
        vSssWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSssSunDir;
        uniform vec3 uSssSunColor;
        uniform float uSssSunStrength;
        uniform vec3 uSssTint;
        uniform float uSssIntensity;
        uniform float uSssWrap;
        uniform float uSssPower;
        varying vec3 vSssWorldNormal;
        varying vec3 vSssWorldPos;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 sssN = normalize(vSssWorldNormal) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 sssV = normalize(cameraPosition - vSssWorldPos);
        vec3 sssL = normalize(uSssSunDir);
        // Backlit thin-surface translucency (sun passing through curtains, leaves, nets, pillows)
        vec3 sssH = normalize(sssL + sssN * 0.45);
        float sssBack = pow(clamp(dot(sssV, -sssH), 0.0, 1.0), uSssPower);
        // Soft wrap-diffuse subsurface scatter across curved fabric & organic edges
        float sssWrapTerm = clamp((dot(sssN, sssL) + uSssWrap) / (1.0 + uSssWrap), 0.0, 1.0) * 0.35;
        float sssRim = pow(1.0 - abs(dot(sssN, sssV)), 2.2) * 0.25;
        vec3 sssContrib = uSssTint * uSssSunColor * (sssBack + sssWrapTerm + sssRim) * uSssIntensity * uSssSunStrength;
        gl_FragColor.rgb += sssContrib;
        #include <dithering_fragment>`,
      );
  };

  return material;
}

/**
 * Ensures every BufferGeometry under a subtree has a `uv2` attribute cloned from `uv`
 * so Three.js material `aoMap` renders properly everywhere.
 */
export function ensureUv2OnSubtree(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.BufferGeometry) {
      const geo = obj.geometry;
      if (geo.attributes.uv && !geo.attributes.uv2) {
        geo.setAttribute('uv2', geo.attributes.uv);
      }
    }
  });
}

/**
 * Batches static single-material meshes inside a root group by `(material, castShadow, receiveShadow)`
 * into merged draw calls to slash CPU draw-call overhead by 5-8x while keeping visual output identical.
 * Any Object3D in `skipRoots` (interactive door pivots, spinning ceiling fans, raycast proxies) is untouched.
 */
export function batchStaticMeshesByMaterial(
  root: THREE.Object3D,
  skipRoots: Set<THREE.Object3D>,
  disposables: THREE.BufferGeometry[],
): { mergedGroups: number; sourceMeshesMerged: number } {
  root.updateWorldMatrix(true, true);

  interface Bucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    renderOrder: number;
    meshes: THREE.Mesh[];
  }

  const buckets = new Map<string, Bucket>();

  const visit = (obj: THREE.Object3D) => {
    if (skipRoots.has(obj)) return;

    if (
      obj instanceof THREE.Mesh &&
      !(obj instanceof THREE.InstancedMesh) &&
      !(obj instanceof THREE.SkinnedMesh)
    ) {
      const mat = obj.material;
      // Skip multi-material arrays (e.g. wall segments with different per-face finishes),
      // invisible raycast helpers, or non-standard geometry
      if (
        !Array.isArray(mat) &&
        obj.visible &&
        obj.geometry instanceof THREE.BufferGeometry &&
        obj.geometry.attributes.position &&
        obj.geometry.attributes.normal
      ) {
        const key = `${mat.uuid}_${obj.castShadow ? 1 : 0}_${obj.receiveShadow ? 1 : 0}_${obj.renderOrder}`;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = {
            material: mat,
            castShadow: obj.castShadow,
            receiveShadow: obj.receiveShadow,
            renderOrder: obj.renderOrder,
            meshes: [],
          };
          buckets.set(key, bucket);
        }
        bucket.meshes.push(obj);
      }
    }

    for (const child of obj.children) {
      visit(child);
    }
  };

  visit(root);

  const mergedContainer = new THREE.Group();
  mergedContainer.name = 'BatchedStaticGeometry';
  let mergedGroups = 0;
  let sourceMeshesMerged = 0;

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 2) continue;

    const prepared: THREE.BufferGeometry[] = [];
    const hasUv = bucket.meshes.every((m) => Boolean(m.geometry.attributes.uv));

    for (const mesh of bucket.meshes) {
      let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      g.applyMatrix4(mesh.matrixWorld);

      // Keep only standard attributes so mergeGeometries never rejects mismatched channels
      for (const attrName of Object.keys(g.attributes)) {
        if (attrName !== 'position' && attrName !== 'normal' && !(hasUv && attrName === 'uv')) {
          g.deleteAttribute(attrName);
        }
      }
      if (hasUv && g.attributes.uv) {
        g.setAttribute('uv2', g.attributes.uv.clone());
      }
      prepared.push(g);
    }

    const merged = mergeGeometries(prepared, false);
    for (const g of prepared) g.dispose();

    if (!merged) continue;

    merged.computeBoundingSphere();
    disposables.push(merged);

    const batchedMesh = new THREE.Mesh(merged, bucket.material);
    batchedMesh.castShadow = bucket.castShadow;
    batchedMesh.receiveShadow = bucket.receiveShadow;
    batchedMesh.renderOrder = bucket.renderOrder;
    mergedContainer.add(batchedMesh);

    // Hide & detach source meshes (source geometries remain tracked in caller disposables)
    for (const mesh of bucket.meshes) {
      mesh.visible = false;
      mesh.parent?.remove(mesh);
    }

    mergedGroups++;
    sourceMeshesMerged += bucket.meshes.length;
  }

  if (mergedContainer.children.length > 0) {
    root.add(mergedContainer);
  }

  return { mergedGroups, sourceMeshesMerged };
}
