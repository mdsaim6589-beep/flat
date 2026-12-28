import * as THREE from 'three';
import { FLAT_META, ROOMS } from '../blueprint/flatData';

export interface AmbientOcclusionBuildResult {
  floorAoGroup: THREE.Group;
  ceilingAoGroup: THREE.Group;
  disposables: THREE.BufferGeometry[];
  dispose: () => void;
}

/**
 * Generates a soft 1D gradient texture (v=1 dark edge -> v=0 transparent) used for
 * room floor-wall perimeter ambient occlusion and ceiling-wall cove ambient occlusion.
 */
function createEdgeAoTexture(peakAlpha: number): THREE.CanvasTexture {
  const w = 16;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);
  // Top of canvas (y=0 -> UV v=1) sits tight against the wall base; fades smoothly inward
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, `rgba(20, 16, 12, ${peakAlpha.toFixed(3)})`);
  grad.addColorStop(0.24, `rgba(22, 18, 14, ${(peakAlpha * 0.56).toFixed(3)})`);
  grad.addColorStop(0.62, `rgba(24, 20, 16, ${(peakAlpha * 0.16).toFixed(3)})`);
  grad.addColorStop(1.0, 'rgba(24, 20, 16, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft rounded-rectangle contact AO shadow texture for heavy furniture pieces
 * (beds, sofas, tables, wardrobes, desks, counters) to ground them realistically on glossy tiles.
 */
function createContactAoTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const dst = img.data;

  // Rounded-box SDF falloff in normalized [-1, 1] coordinates
  const halfExtent = 0.62;
  const cornerR = 0.18;

  for (let y = 0; y < size; y++) {
    const ny = (y / (size - 1)) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const nx = (x / (size - 1)) * 2 - 1;
      const qx = Math.abs(nx) - (halfExtent - cornerR);
      const qy = Math.abs(ny) - (halfExtent - cornerR);
      const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
      const inside = Math.min(Math.max(qx, qy), 0);
      const sdf = outside + inside - cornerR; // <= 0 inside footprint, > 0 outside

      let alpha: number;
      if (sdf <= 0) {
        // Darkest directly under the core of the furniture, softening gently toward the perimeter
        const core = Math.min(1, -sdf / 0.35);
        alpha = 0.36 + 0.16 * core;
      } else {
        // Smooth penumbra bleeding softly outward past legs/skirts
        const t = Math.max(0, 1 - sdf / 0.36);
        alpha = 0.36 * t * t * (3 - 2 * t);
      }

      const idx = (y * size + x) * 4;
      dst[idx] = 20;
      dst[idx + 1] = 16;
      dst[idx + 2] = 12;
      dst[idx + 3] = Math.round(Math.max(0, Math.min(1, alpha)) * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

const SKIP_CONTACT_NAMES = new Set([
  'center_woven_rug',
  'green_7up_175l_reference_bottle',
  'balcony1_potted_plants',
  'balcony2_red_laundry_drum_crate',
  'attached_bath_western_commode',
  'common_bath_raised_squat_platform',
]);

/**
 * Builds zero-cost baked Ambient Occlusion geometry:
 *  1. Floor-wall perimeter AO bands inside every room (natural indirect crease darkening)
 *  2. Grounded contact AO shadows under all major floor-standing furniture pieces
 *  3. Ceiling-wall cove AO bands (mounted into ceilingGroup so Cutaway hides them automatically)
 *
 * Uses ultra-cheap MeshBasicMaterial planes (no extra render pass / zero SSAO shader overhead)
 * and batches cleanly into just 3 draw calls!
 */
export function buildAmbientOcclusion(
  furnitureRoots: THREE.Object3D[],
): AmbientOcclusionBuildResult {
  const floorAoGroup = new THREE.Group();
  floorAoGroup.name = 'BakedFloorAndContactAO';

  const ceilingAoGroup = new THREE.Group();
  ceilingAoGroup.name = 'BakedCeilingCoveAO';

  const disposables: THREE.BufferGeometry[] = [];

  const floorEdgeTex = createEdgeAoTexture(0.28);
  const ceilingEdgeTex = createEdgeAoTexture(0.24);
  const contactTex = createContactAoTexture();

  const floorEdgeMat = new THREE.MeshBasicMaterial({
    map: floorEdgeTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const ceilingEdgeMat = new THREE.MeshBasicMaterial({
    map: ceilingEdgeTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const contactMat = new THREE.MeshBasicMaterial({
    map: contactTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const addPerimeterStrips = (
    target: THREE.Group,
    mat: THREE.MeshBasicMaterial,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    y: number,
    bandDepth: number,
    faceDown: boolean,
  ) => {
    const w = x2 - x1;
    const d = z2 - z1;
    if (w < 1.2 || d < 1.2) return;
    const depth = Math.min(bandDepth, w * 0.28, d * 0.28);
    const rx = faceDown ? Math.PI / 2 : -Math.PI / 2;

    // North wall (z = z1, dark edge along z1 extending toward +Z)
    const northGeo = new THREE.PlaneGeometry(w, depth);
    disposables.push(northGeo);
    const north = new THREE.Mesh(northGeo, mat);
    north.rotation.x = rx;
    north.rotation.z = faceDown ? Math.PI : 0;
    north.position.set((x1 + x2) * 0.5, y, z1 + depth * 0.5);
    north.renderOrder = 1;
    target.add(north);

    // South wall (z = z2, dark edge along z2 extending toward -Z)
    const southGeo = new THREE.PlaneGeometry(w, depth);
    disposables.push(southGeo);
    const south = new THREE.Mesh(southGeo, mat);
    south.rotation.x = rx;
    south.rotation.z = faceDown ? 0 : Math.PI;
    south.position.set((x1 + x2) * 0.5, y, z2 - depth * 0.5);
    south.renderOrder = 1;
    target.add(south);

    // West wall (x = x1, dark edge along x1 extending toward +X)
    const westGeo = new THREE.PlaneGeometry(d, depth);
    disposables.push(westGeo);
    const west = new THREE.Mesh(westGeo, mat);
    west.rotation.x = rx;
    west.rotation.z = Math.PI / 2;
    west.position.set(x1 + depth * 0.5, y, (z1 + z2) * 0.5);
    west.renderOrder = 1;
    target.add(west);

    // East wall (x = x2, dark edge along x2 extending toward -X)
    const eastGeo = new THREE.PlaneGeometry(d, depth);
    disposables.push(eastGeo);
    const east = new THREE.Mesh(eastGeo, mat);
    east.rotation.x = rx;
    east.rotation.z = -Math.PI / 2;
    east.position.set(x2 - depth * 0.5, y, (z1 + z2) * 0.5);
    east.renderOrder = 1;
    target.add(east);
  };

  // 1. Room floor-wall perimeter AO & ceiling-wall cove AO
  const wallInset = 0.24;
  for (const room of ROOMS) {
    const floorY = room.floorElevation + 0.009;
    const ceilY = FLAT_META.ceilingHeight - 0.035;

    for (const b of room.bounds) {
      const ix1 = b.x1 + wallInset;
      const iz1 = b.z1 + wallInset;
      const ix2 = b.x2 - wallInset;
      const iz2 = b.z2 - wallInset;

      addPerimeterStrips(floorAoGroup, floorEdgeMat, ix1, iz1, ix2, iz2, floorY, 1.05, false);

      if (!room.isBalcony) {
        addPerimeterStrips(ceilingAoGroup, ceilingEdgeMat, ix1, iz1, ix2, iz2, ceilY, 0.95, true);
      }
    }
  }

  // 2. Automatic grounded contact AO decals beneath every floor-standing furniture group
  const tmpBox = new THREE.Box3();
  const tmpSize = new THREE.Vector3();
  const tmpCenter = new THREE.Vector3();

  for (const root of furnitureRoots) {
    root.updateWorldMatrix(true, true);
    for (const child of root.children) {
      if (SKIP_CONTACT_NAMES.has(child.name)) continue;

      tmpBox.setFromObject(child);
      if (tmpBox.isEmpty()) continue;

      tmpBox.getSize(tmpSize);
      tmpBox.getCenter(tmpCenter);

      // Only ground floor-resting solid furniture (skip high wall art, ceiling items, flat mats)
      if (tmpBox.min.y > 0.35 || tmpBox.max.y < 0.85) continue;
      if (tmpSize.x < 0.85 || tmpSize.z < 0.7) continue;
      if (tmpSize.x > 10.5 || tmpSize.z > 10.5) continue;

      // Expand shadow pad gently past legs/base so contact AO softly frames the piece
      const padW = tmpSize.x * 1.18 + 0.35;
      const padD = tmpSize.z * 1.18 + 0.35;
      const geo = new THREE.PlaneGeometry(padW, padD);
      disposables.push(geo);

      const decal = new THREE.Mesh(geo, contactMat);
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(tmpCenter.x, Math.max(0.012, tmpBox.min.y + 0.012), tmpCenter.z);
      decal.renderOrder = 1;
      floorAoGroup.add(decal);
    }
  }

  return {
    floorAoGroup,
    ceilingAoGroup,
    disposables,
    dispose: () => {
      floorEdgeTex.dispose();
      ceilingEdgeTex.dispose();
      contactTex.dispose();
      floorEdgeMat.dispose();
      ceilingEdgeMat.dispose();
      contactMat.dispose();
    },
  };
}
