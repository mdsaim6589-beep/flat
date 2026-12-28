import * as THREE from 'three';
import { FloorFinish, WallFinish } from '../blueprint/flatData';
import {
  applySubsurfaceScattering,
  createProceduralSurfaceMaps,
  downsampleCanvas,
  heightCanvasToAoCanvas,
  heightCanvasToNormalCanvas,
} from './proceduralPbr';

export interface MaterialLibrary {
  floors: Record<FloorFinish, THREE.MeshStandardMaterial>;
  walls: Record<WallFinish, THREE.MeshStandardMaterial>;
  wallCap: THREE.MeshStandardMaterial;
  ceiling: THREE.MeshStandardMaterial;
  beamPlaster: THREE.MeshStandardMaterial;
  columnPlaster: THREE.MeshStandardMaterial;
  skirting: THREE.MeshStandardMaterial;
  woodCarved: THREE.MeshStandardMaterial;
  woodPanel: THREE.MeshStandardMaterial;
  woodFrame: THREE.MeshStandardMaterial;
  pvcDoor: THREE.MeshStandardMaterial;
  pvcFrame: THREE.MeshStandardMaterial;
  loftWood: THREE.MeshStandardMaterial;
  loftTrim: THREE.MeshStandardMaterial;
  brassHardware: THREE.MeshStandardMaterial;
  chromeRod: THREE.MeshStandardMaterial;
  aluminumFrame: THREE.MeshStandardMaterial;
  grilleIron: THREE.MeshStandardMaterial;
  windowSill: THREE.MeshStandardMaterial;
  windowGlass: THREE.MeshStandardMaterial;
  frostedGlass: THREE.MeshStandardMaterial;
  curtainFabric: THREE.MeshStandardMaterial;
  ceilingFanWhite: THREE.MeshStandardMaterial;
  parapetCap: THREE.MeshStandardMaterial;
  plinthConcrete: THREE.MeshStandardMaterial;
  plinthSlabEdge: THREE.MeshStandardMaterial;
  allMaterials: THREE.Material[];
  dispose: () => void;
}

/** Deterministic pseudo-random helper for crisp procedural tile veining & grain */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  isColor: boolean,
  repeatWrap = true,
  mobileMaxDim = 0,
): THREE.CanvasTexture {
  const source = mobileMaxDim > 0 ? downsampleCanvas(canvas, mobileMaxDim) : canvas;
  const tex = new THREE.CanvasTexture(source);
  tex.wrapS = repeatWrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatWrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = Math.min(maxAnisotropy, mobileMaxDim > 0 ? 2 : 8);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1024px Ultra-Realistic Glossy Veined Cream Marble Ceramic Tiles
 * Renders a 2×2 grid of distinct 2ft × 2ft tiles (so 1 UV unit = 4ft × 4ft)
 * eliminating repetitive tiling while keeping exact 2ft grout cadence + clearcoat glaze.
 */
function createCreamTile2ft(
  maxAnisotropy: number,
  textures: THREE.Texture[],
  isSoftwareGl: boolean,
  isMobileMode: boolean,
) {
  const size = 1024;
  const half = size / 2;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const rand = mulberry32(101);

  // Subtle tile-by-tile warm ivory variation across the 2×2 tile sheet
  const tileTints = ['#F3EEE3', '#EFE9DC', '#F1ECE1', '#F4EFE4'];
  for (let ty = 0; ty < 2; ty++) {
    for (let tx = 0; tx < 2; tx++) {
      const ox = tx * half;
      const oy = ty * half;
      ctx.save();
      ctx.beginPath();
      ctx.rect(ox, oy, half, half);
      ctx.clip();

      ctx.fillStyle = tileTints[ty * 2 + tx];
      ctx.fillRect(ox, oy, half, half);

      // Soft warm beige marble clouds
      for (let i = 0; i < 28; i++) {
        const cx = ox + rand() * half;
        const cy = oy + rand() * half;
        const rad = 45 + rand() * 130;
        const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
        const tone =
          rand() > 0.45 ? 'rgba(218, 203, 178, 0.17)' : 'rgba(255, 253, 248, 0.28)';
        g.addColorStop(0, tone);
        g.addColorStop(1, 'rgba(243, 238, 227, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(ox, oy, half, half);
      }

      // Layered diagonal golden-beige marble veining (matching real flat glossy floor)
      for (let v = 0; v < 9; v++) {
        const startX = ox + rand() * half;
        const startY = oy + rand() * half;
        const alpha = 0.12 + rand() * 0.18;
        ctx.strokeStyle =
          v % 3 === 0
            ? `rgba(182, 165, 138, ${alpha})`
            : `rgba(205, 191, 168, ${alpha})`;
        ctx.lineWidth = 1.2 + rand() * 3.2;
        ctx.beginPath();
        let x = startX;
        let y = startY;
        ctx.moveTo(x, y);
        for (let s = 0; s < 7; s++) {
          const nx = x + 38 + rand() * 55;
          const ny = y + (rand() - 0.35) * 65;
          ctx.quadraticCurveTo(x + 18, y + (rand() - 0.5) * 28, nx, ny);
          x = nx;
          y = ny;
        }
        ctx.stroke();

        // Crisp secondary hair-vein
        ctx.strokeStyle = `rgba(164, 146, 118, ${alpha * 0.55})`;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Roughness map: ultra-glossy ceramic glaze (~0.13–0.19) with matte grout (~0.88)
  rctx.fillStyle = 'rgb(38, 38, 38)';
  rctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 65; i++) {
    const shade = 28 + Math.floor(rand() * 24);
    rctx.fillStyle = `rgba(${shade},${shade},${shade},0.28)`;
    rctx.beginPath();
    rctx.arc(rand() * size, rand() * size, 35 + rand() * 90, 0, Math.PI * 2);
    rctx.fill();
  }

  // Bump map: flat polished ceramic face with micro-bevel & recessed grout joints
  bctx.fillStyle = 'rgb(242, 242, 242)';
  bctx.fillRect(0, 0, size, size);

  const grout = 5;
  for (let ty = 0; ty < 2; ty++) {
    for (let tx = 0; tx < 2; tx++) {
      const ox = tx * half;
      const oy = ty * half;

      // Recessed warm-grey grout border
      ctx.strokeStyle = '#CFC7B8';
      ctx.lineWidth = grout;
      ctx.strokeRect(ox + grout * 0.5, oy + grout * 0.5, half - grout, half - grout);

      // Subtle glazed edge highlight catching sunlight
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(ox + grout + 1, oy + grout + 1, half - grout * 2 - 2, half - grout * 2 - 2);

      rctx.strokeStyle = 'rgb(225, 225, 225)';
      rctx.lineWidth = grout + 3;
      rctx.strokeRect(ox + grout * 0.5, oy + grout * 0.5, half - grout, half - grout);

      bctx.strokeStyle = 'rgb(52, 52, 52)';
      bctx.lineWidth = grout + 3;
      bctx.strokeRect(ox + grout * 0.5, oy + grout * 0.5, half - grout, half - grout);
    }
  }

  if (isMobileMode) {
    const map = configureTexture(colorCanvas, maxAnisotropy, true, true, 384);
    textures.push(map);
    return new THREE.MeshStandardMaterial({
      map,
      roughness: 0.16,
      metalness: 0.04,
      envMapIntensity: 0.95,
    });
  }

  const map = configureTexture(colorCanvas, maxAnisotropy, true);
  const roughnessMap = configureTexture(roughCanvas, maxAnisotropy, false);
  const normalMap = configureTexture(
    heightCanvasToNormalCanvas(bumpCanvas, 2.2, true),
    maxAnisotropy,
    false,
  );
  const aoMap = configureTexture(heightCanvasToAoCanvas(bumpCanvas, 0.55), maxAnisotropy, false);
  textures.push(map, roughnessMap, normalMap, aoMap);

  return new THREE.MeshPhysicalMaterial({
    map,
    roughnessMap,
    normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    aoMap,
    aoMapIntensity: 0.65,
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: isSoftwareGl ? 0.35 : 0.88,
    clearcoatRoughness: 0.09,
    reflectivity: 0.82,
    envMapIntensity: 1.05,
  });
}

/** 512px 2×2 anti-skid 1ft matte ceramic floor tiles for bathrooms & balconies (1 UV unit = 2ft) */
function createMatteTile1ft(
  maxAnisotropy: number,
  textures: THREE.Texture[],
  isMobileMode: boolean,
) {
  const size = 512;
  const half = size / 2;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const rand = mulberry32(202);
  const tones = ['#DEDCD5', '#D9D7CF', '#DCDBD3', '#DFDDD6'];

  for (let ty = 0; ty < 2; ty++) {
    for (let tx = 0; tx < 2; tx++) {
      const ox = tx * half;
      const oy = ty * half;
      ctx.fillStyle = tones[ty * 2 + tx];
      ctx.fillRect(ox, oy, half, half);

      for (let i = 0; i < 420; i++) {
        const shade = 192 + Math.floor(rand() * 42);
        ctx.fillStyle = `rgba(${shade},${shade - 2},${shade - 5},0.34)`;
        ctx.fillRect(ox + rand() * half, oy + rand() * half, 2, 2);
      }
    }
  }

  rctx.fillStyle = 'rgb(185, 185, 185)';
  rctx.fillRect(0, 0, size, size);
  bctx.fillStyle = 'rgb(212, 212, 212)';
  bctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1200; i++) {
    const v = 180 + Math.floor(rand() * 52);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(rand() * size, rand() * size, 2, 2);
  }

  const grout = 4;
  for (let ty = 0; ty < 2; ty++) {
    for (let tx = 0; tx < 2; tx++) {
      const ox = tx * half;
      const oy = ty * half;
      ctx.strokeStyle = '#B8B5AC';
      ctx.lineWidth = grout;
      ctx.strokeRect(ox + grout * 0.5, oy + grout * 0.5, half - grout, half - grout);

      rctx.strokeStyle = 'rgb(235, 235, 235)';
      rctx.lineWidth = grout + 2;
      rctx.strokeRect(ox + grout * 0.5, oy + grout * 0.5, half - grout, half - grout);

      bctx.strokeStyle = 'rgb(60, 60, 60)';
      bctx.lineWidth = grout + 2;
      bctx.strokeRect(ox + grout * 0.5, oy + grout * 0.5, half - grout, half - grout);
    }
  }

  if (isMobileMode) {
    const map = configureTexture(colorCanvas, maxAnisotropy, true, true, 256);
    textures.push(map);
    return new THREE.MeshStandardMaterial({
      map,
      roughness: 0.72,
      metalness: 0.02,
      envMapIntensity: 0.45,
    });
  }

  const map = configureTexture(colorCanvas, maxAnisotropy, true);
  const roughnessMap = configureTexture(roughCanvas, maxAnisotropy, false);
  const normalMap = configureTexture(
    heightCanvasToNormalCanvas(bumpCanvas, 2.6, true),
    maxAnisotropy,
    false,
  );
  const aoMap = configureTexture(heightCanvasToAoCanvas(bumpCanvas, 0.6), maxAnisotropy, false);
  textures.push(map, roughnessMap, normalMap, aoMap);

  return new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    aoMap,
    aoMapIntensity: 0.65,
    roughness: 1.0,
    metalness: 0.02,
    envMapIntensity: 0.52,
  });
}

/** 1024px Glossy Swirled White & Silver-Grey Marble Bathroom Wall Tiles (matching Sheet 4 #4–7) */
function createWhiteMarbleWallTile(
  maxAnisotropy: number,
  textures: THREE.Texture[],
  isSoftwareGl: boolean,
  isMobileMode: boolean,
) {
  const size = 1024;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const rand = mulberry32(303);

  ctx.fillStyle = '#F6F7F8';
  ctx.fillRect(0, 0, size, size);

  // Soft cloudy grey marble mottling seen in the real bathroom photos
  for (let i = 0; i < 65; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rad = 35 + rand() * 95;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    g.addColorStop(0, `rgba(176, 180, 186, ${0.14 + rand() * 0.14})`);
    g.addColorStop(1, 'rgba(246, 247, 248, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  // Organic swirling grey Carrara marble veins
  for (let v = 0; v < 26; v++) {
    ctx.strokeStyle = `rgba(148, 154, 164, ${0.14 + rand() * 0.2})`;
    ctx.lineWidth = 1.5 + rand() * 5;
    ctx.beginPath();
    let x = rand() * size;
    let y = rand() * size;
    ctx.moveTo(x, y);
    for (let s = 0; s < 8; s++) {
      const nx = x + (rand() - 0.35) * 95;
      const ny = y + (rand() - 0.35) * 95;
      ctx.quadraticCurveTo(x + (rand() - 0.5) * 50, y + (rand() - 0.5) * 50, nx, ny);
      x = nx;
      y = ny;
    }
    ctx.stroke();
  }

  rctx.fillStyle = 'rgb(44, 44, 44)';
  rctx.fillRect(0, 0, size, size);
  bctx.fillStyle = 'rgb(240, 240, 240)';
  bctx.fillRect(0, 0, size, size);

  // 3 cols × 4 rows rectangular bathroom ceramic tile courses (~3ft × 3ft repeat)
  const cols = 3;
  const rows = 4;
  const cw = size / cols;
  const rh = size / rows;

  ctx.strokeStyle = '#CFD4DC';
  ctx.lineWidth = 4;
  rctx.strokeStyle = 'rgb(220, 220, 220)';
  rctx.lineWidth = 6;
  bctx.strokeStyle = 'rgb(64, 64, 64)';
  bctx.lineWidth = 6;

  for (let r = 0; r <= rows; r++) {
    const y = r * rh;
    for (const target of [ctx, rctx, bctx]) {
      target.beginPath();
      target.moveTo(0, y);
      target.lineTo(size, y);
      target.stroke();
    }
  }
  for (let c = 0; c <= cols; c++) {
    const x = c * cw;
    for (const target of [ctx, rctx, bctx]) {
      target.beginPath();
      target.moveTo(x, 0);
      target.lineTo(x, size);
      target.stroke();
    }
  }

  if (isMobileMode) {
    const map = configureTexture(colorCanvas, maxAnisotropy, true, true, 384);
    textures.push(map);
    return new THREE.MeshStandardMaterial({
      map,
      roughness: 0.18,
      metalness: 0.04,
      envMapIntensity: 0.85,
    });
  }

  const map = configureTexture(colorCanvas, maxAnisotropy, true);
  const roughnessMap = configureTexture(roughCanvas, maxAnisotropy, false);
  const normalMap = configureTexture(
    heightCanvasToNormalCanvas(bumpCanvas, 2.1, true),
    maxAnisotropy,
    false,
  );
  const aoMap = configureTexture(heightCanvasToAoCanvas(bumpCanvas, 0.52), maxAnisotropy, false);
  textures.push(map, roughnessMap, normalMap, aoMap);

  return new THREE.MeshPhysicalMaterial({
    map,
    roughnessMap,
    normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    aoMap,
    aoMapIntensity: 0.6,
    roughness: 1.0,
    metalness: 0.03,
    clearcoat: isSoftwareGl ? 0.3 : 0.82,
    clearcoatRoughness: 0.1,
    envMapIntensity: 0.95,
  });
}

/**
 * 1024px Kitchen & Dining Washbasin Wall Tile (V=0..1 maps to full 9.5 ft wall height).
 * Matches Sheet 1 #5–8 & Sheet 4 #6: glossy tiled cream ceramic up to Y=7.2ft,
 * decorative golden sunflower dado strip at Y=4.15..4.75ft, and warm matte plaster above 7.2ft!
 */
function createSunflowerKitchenTile(
  maxAnisotropy: number,
  textures: THREE.Texture[],
  isSoftwareGl: boolean,
  isMobileMode: boolean,
) {
  const width = 1024; // 4 ft horizontal repeat
  const height = 1024; // full 9.5 ft vertical height
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rctx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bctx = bumpCanvas.getContext('2d')!;

  const rand = mulberry32(355);

  // Canvas Y=0 is ceiling (9.5ft), Y=height is floor (0ft)
  const tileTopY = Math.round(height * (1 - 7.3 / 9.5));
  const borderCenterY = Math.round(height * (1 - 4.45 / 9.5));
  const borderHalfH = Math.round(height * (0.35 / 9.5));

  // Upper wall above tile line (7.3..9.5 ft): warm cream matte plaster
  ctx.fillStyle = '#ECE5D7';
  ctx.fillRect(0, 0, width, tileTopY);
  rctx.fillStyle = 'rgb(225, 225, 225)';
  rctx.fillRect(0, 0, width, tileTopY);
  bctx.fillStyle = 'rgb(220, 220, 220)';
  bctx.fillRect(0, 0, width, tileTopY);

  // Glossy tiled zone (0..7.3 ft): soft creamy-ivory ceramic glaze
  ctx.fillStyle = '#F4EFE4';
  ctx.fillRect(0, tileTopY, width, height - tileTopY);
  rctx.fillStyle = 'rgb(44, 44, 44)';
  rctx.fillRect(0, tileTopY, width, height - tileTopY);
  bctx.fillStyle = 'rgb(242, 242, 242)';
  bctx.fillRect(0, tileTopY, width, height - tileTopY);

  // Delicate ceramic glaze mottling
  for (let i = 0; i < 45; i++) {
    const cx = rand() * width;
    const cy = tileTopY + rand() * (height - tileTopY);
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 70 + rand() * 90);
    g.addColorStop(0, 'rgba(222, 212, 194, 0.16)');
    g.addColorStop(1, 'rgba(244, 239, 228, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, tileTopY, width, height - tileTopY);
  }

  // Decorative sunflower dado strip (Sheet 1 #5, #6, #8)
  ctx.fillStyle = '#FAF6EB';
  ctx.fillRect(0, borderCenterY - borderHalfH, width, borderHalfH * 2);

  // Delicate golden-ochre & sage hairline border accents
  ctx.fillStyle = 'rgba(210, 158, 48, 0.65)';
  ctx.fillRect(0, borderCenterY - borderHalfH, width, 4);
  ctx.fillRect(0, borderCenterY + borderHalfH - 4, width, 4);

  // Flowing golden sunflower vine & blooms along the dado band
  ctx.strokeStyle = '#7E9652';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  for (let x = 0; x <= width; x += 16) {
    const y = borderCenterY + Math.sin((x / width) * Math.PI * 8) * 14;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  const motifs = 4;
  const motifW = width / motifs;
  for (let i = 0; i < motifs; i++) {
    const cx = motifW * (i + 0.5);
    const cy = borderCenterY;

    // Botanical leaves flanking each sunflower
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(cx + dir * 48, cy + dir * 6);
      ctx.rotate(dir * 0.35);
      ctx.fillStyle = '#6A8742';
      ctx.beginPath();
      ctx.ellipse(0, 0, 26, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4B632D';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-20, 0);
      ctx.lineTo(20, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Layered double-ring golden sunflower petals
    for (let ring = 0; ring < 2; ring++) {
      const petals = 14;
      const dist = ring === 0 ? 22 : 16;
      for (let p = 0; p < petals; p++) {
        const ang = (p / petals) * Math.PI * 2 + ring * 0.22;
        ctx.save();
        ctx.translate(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist);
        ctx.rotate(ang);
        ctx.fillStyle = ring === 0 ? '#E8A51C' : '#F4C642';
        ctx.beginPath();
        ctx.ellipse(0, 0, 15, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Warm dark brown seed disc with golden ring highlight
    ctx.fillStyle = '#5E391B';
    ctx.beginPath();
    ctx.arc(cx, cy, 13.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8C582B';
    ctx.beginPath();
    ctx.arc(cx - 2, cy - 2, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tile grout grid ONLY inside tiled zone (0..7.3 ft)
  ctx.strokeStyle = '#CFC8BA';
  ctx.lineWidth = 3.5;
  rctx.strokeStyle = 'rgb(218, 218, 218)';
  rctx.lineWidth = 5;
  bctx.strokeStyle = 'rgb(68, 68, 68)';
  bctx.lineWidth = 5;

  const cols = 4;
  for (let c = 0; c <= cols; c++) {
    const x = (c * width) / cols;
    for (const t of [ctx, rctx, bctx]) {
      t.beginPath();
      t.moveTo(x, tileTopY);
      t.lineTo(x, height);
      t.stroke();
    }
  }

  const tiledHeight = height - tileTopY;
  const rows = 8;
  for (let r = 0; r <= rows; r++) {
    const y = tileTopY + (r * tiledHeight) / rows;
    for (const t of [ctx, rctx, bctx]) {
      t.beginPath();
      t.moveTo(0, y);
      t.lineTo(width, y);
      t.stroke();
    }
  }

  // Crisp ceramic tile top trim edge at 7.3 ft
  ctx.fillStyle = '#D5CEC0';
  ctx.fillRect(0, tileTopY - 3, width, 6);
  bctx.fillStyle = 'rgb(95, 95, 95)';
  bctx.fillRect(0, tileTopY - 3, width, 6);

  if (isMobileMode) {
    const map = new THREE.CanvasTexture(downsampleCanvas(colorCanvas, 384));
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = Math.min(maxAnisotropy, 2);
    map.needsUpdate = true;
    textures.push(map);
    return new THREE.MeshStandardMaterial({
      map,
      roughness: 0.28,
      metalness: 0.03,
      envMapIntensity: 0.78,
    });
  }

  const aniso = Math.min(maxAnisotropy, 8);
  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = aniso;
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.anisotropy = aniso;
  roughnessMap.needsUpdate = true;

  const normalMap = new THREE.CanvasTexture(heightCanvasToNormalCanvas(bumpCanvas, 2.0, false));
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.ClampToEdgeWrapping;
  normalMap.anisotropy = aniso;
  normalMap.needsUpdate = true;

  const aoMap = new THREE.CanvasTexture(heightCanvasToAoCanvas(bumpCanvas, 0.5));
  aoMap.wrapS = THREE.RepeatWrapping;
  aoMap.wrapT = THREE.ClampToEdgeWrapping;
  aoMap.anisotropy = aniso;
  aoMap.needsUpdate = true;

  textures.push(map, roughnessMap, normalMap, aoMap);

  return new THREE.MeshPhysicalMaterial({
    map,
    roughnessMap,
    normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    aoMap,
    aoMapIntensity: 0.58,
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: isSoftwareGl ? 0.25 : 0.7,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.85,
  });
}

/** 512px Warm Interior/Exterior Painted Plaster with Subtle Micro-Grain Bump */
function createPlasterMaterial(
  baseHex: string,
  grainHex: string,
  roughness: number,
  maxAnisotropy: number,
  textures: THREE.Texture[],
  seed: number,
  isMobileMode: boolean,
) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const rand = mulberry32(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = 'rgb(128, 128, 128)';
  bctx.fillRect(0, 0, size, size);

  // Broad subtle plaster roller variation
  for (let i = 0; i < 36; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 55 + rand() * 85);
    g.addColorStop(0, rand() > 0.5 ? 'rgba(255,252,245,0.08)' : 'rgba(180,168,148,0.07)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  // Fine matte mineral plaster stipple
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1.5 + rand() * 3;
    ctx.fillStyle = grainHex;
    ctx.globalAlpha = 0.03 + rand() * 0.05;
    ctx.fillRect(x, y, w, w);

    const bv = 112 + Math.floor(rand() * 32);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, w, w);
  }
  ctx.globalAlpha = 1;

  if (isMobileMode) {
    const map = configureTexture(canvas, maxAnisotropy, true, true, 256);
    textures.push(map);
    return new THREE.MeshStandardMaterial({
      map,
      roughness,
      metalness: 0.0,
      envMapIntensity: 0.38,
    });
  }

  const map = configureTexture(canvas, maxAnisotropy, true);
  const fbmMaps = createProceduralSurfaceMaps({
    size: 256,
    baseFreq: 10,
    octaves: 4,
    seed: seed + 17,
    normalStrength: 1.35,
    minRoughness: Math.max(0.65, roughness - 0.12),
    maxRoughness: Math.min(0.98, roughness + 0.06),
    aoDepth: 0.22,
    anisotropy: maxAnisotropy,
  });
  textures.push(map, fbmMaps.normalMap, fbmMaps.roughnessMap, fbmMaps.aoMap);

  return new THREE.MeshStandardMaterial({
    map,
    normalMap: fbmMaps.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: fbmMaps.roughnessMap,
    aoMap: fbmMaps.aoMap,
    aoMapIntensity: 0.35,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.42,
  });
}

/** 512px Rich Wood Grain with Bump Map & Satin Varnish Clearcoat */
function createWoodMaterial(
  baseHex: string,
  streakHex: string,
  roughness: number,
  maxAnisotropy: number,
  textures: THREE.Texture[],
  seed: number,
  isSoftwareGl: boolean,
  isMobileMode: boolean,
) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const rand = mulberry32(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = 'rgb(145, 145, 145)';
  bctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 120; i++) {
    const x = rand() * size;
    const lw = 1 + rand() * 3.8;
    const cp1 = x + (rand() - 0.5) * 26;
    const cp2 = x + (rand() - 0.5) * 26;
    const ex = x + (rand() - 0.5) * 12;

    ctx.strokeStyle = streakHex;
    ctx.globalAlpha = 0.12 + rand() * 0.22;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(cp1, size * 0.33, cp2, size * 0.66, ex, size);
    ctx.stroke();

    const bv = 100 + Math.floor(rand() * 45);
    bctx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    bctx.lineWidth = lw;
    bctx.beginPath();
    bctx.moveTo(x, 0);
    bctx.bezierCurveTo(cp1, size * 0.33, cp2, size * 0.66, ex, size);
    bctx.stroke();
  }
  ctx.globalAlpha = 1;

  if (isMobileMode) {
    const map = configureTexture(canvas, maxAnisotropy, true, true, 256);
    textures.push(map);
    return new THREE.MeshStandardMaterial({
      map,
      roughness,
      metalness: 0.05,
      envMapIntensity: 0.7,
    });
  }

  const map = configureTexture(canvas, maxAnisotropy, true);
  const normalMap = configureTexture(
    heightCanvasToNormalCanvas(bumpCanvas, 1.8, true),
    maxAnisotropy,
    false,
  );
  const aoMap = configureTexture(heightCanvasToAoCanvas(bumpCanvas, 0.38), maxAnisotropy, false);
  const roughMaps = createProceduralSurfaceMaps({
    size: 256,
    baseFreq: 6,
    octaves: 3,
    seed: seed + 31,
    normalStrength: 0.8,
    minRoughness: Math.max(0.2, roughness - 0.12),
    maxRoughness: Math.min(0.72, roughness + 0.16),
    aoDepth: 0.2,
    anisotropy: maxAnisotropy,
    stretchX: 2.5,
    stretchY: 0.5,
  });
  roughMaps.normalMap.dispose();
  roughMaps.aoMap.dispose();
  textures.push(map, normalMap, aoMap, roughMaps.roughnessMap);

  void isSoftwareGl;
  return new THREE.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: roughMaps.roughnessMap,
    aoMap,
    aoMapIntensity: 0.45,
    roughness: 1.0,
    metalness: 0.05,
    envMapIntensity: 0.75,
  });
}

/**
 * 512×1024 Ornate Carved Main Entry Door (Sheet 1 #2–3):
 * Rich dark mahogany with carved circular floral mandala medallions & relief moldings.
 */
function createCarvedEntryDoorMaterial(
  maxAnisotropy: number,
  textures: THREE.Texture[],
  isSoftwareGl: boolean,
  isMobileMode: boolean,
) {
  const w = 512;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const bctx = b.getContext('2d')!;

  const rand = mulberry32(551);

  ctx.fillStyle = '#5B341C';
  ctx.fillRect(0, 0, w, h);
  bctx.fillStyle = 'rgb(140, 140, 140)';
  bctx.fillRect(0, 0, w, h);

  // Vertical teak/mahogany wood grain
  for (let i = 0; i < 140; i++) {
    const x = rand() * w;
    ctx.strokeStyle = i % 2 === 0 ? '#3E200F' : '#734427';
    ctx.globalAlpha = 0.18;
    ctx.lineWidth = 1.5 + rand() * 3;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (rand() - 0.5) * 14, h);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Recessed carved rectangular border frames
  const drawPanelFrame = (x: number, y: number, pw: number, ph: number) => {
    ctx.strokeStyle = '#33190B';
    ctx.lineWidth = 14;
    ctx.strokeRect(x, y, pw, ph);
    ctx.strokeStyle = '#825230';
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 12, y + 12, pw - 24, ph - 24);

    bctx.strokeStyle = 'rgb(40, 40, 40)';
    bctx.lineWidth = 14;
    bctx.strokeRect(x, y, pw, ph);
    bctx.strokeStyle = 'rgb(235, 235, 235)';
    bctx.lineWidth = 8;
    bctx.strokeRect(x + 12, y + 12, pw - 24, ph - 24);
  };

  drawPanelFrame(54, 62, w - 108, 490);
  drawPanelFrame(54, 590, w - 108, 368);

  // Ornate circular floral mandala medallion carved in center of top & bottom panels
  const drawMandala = (cx: number, cy: number, radius: number) => {
    // Outer carved ring
    ctx.strokeStyle = '#311709';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    bctx.strokeStyle = 'rgb(30, 30, 30)';
    bctx.lineWidth = 12;
    bctx.beginPath();
    bctx.arc(cx, cy, radius, 0, Math.PI * 2);
    bctx.stroke();

    // 16 sculpted relief lotus petals
    for (let p = 0; p < 16; p++) {
      const ang = (p / 16) * Math.PI * 2;
      for (const [target, fill, stroke] of [
        [ctx, '#794B2B', '#2E1508'],
        [bctx, 'rgb(238,238,238)', 'rgb(45,45,45)'],
      ] as const) {
        target.save();
        target.translate(cx + Math.cos(ang) * (radius * 0.56), cy + Math.sin(ang) * (radius * 0.56));
        target.rotate(ang);
        target.fillStyle = fill;
        target.strokeStyle = stroke;
        target.lineWidth = 3;
        target.beginPath();
        target.ellipse(0, 0, radius * 0.34, radius * 0.13, 0, 0, Math.PI * 2);
        target.fill();
        target.stroke();
        target.restore();
      }
    }

    // Center rosette boss
    ctx.fillStyle = '#875634';
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.24, 0, Math.PI * 2);
    ctx.fill();
    bctx.fillStyle = 'rgb(250, 250, 250)';
    bctx.beginPath();
    bctx.arc(cx, cy, radius * 0.24, 0, Math.PI * 2);
    bctx.fill();
  };

  drawMandala(w * 0.5, 307, 138);
  drawMandala(w * 0.5, 774, 112);

  if (isMobileMode) {
    const map = configureTexture(c, maxAnisotropy, true, false, 384);
    textures.push(map);
    return new THREE.MeshStandardMaterial({
      map,
      roughness: 0.36,
      metalness: 0.06,
      envMapIntensity: 0.72,
    });
  }

  const map = configureTexture(c, maxAnisotropy, true, false);
  const normalMap = configureTexture(
    heightCanvasToNormalCanvas(b, 3.6, false),
    maxAnisotropy,
    false,
    false,
  );
  const aoMap = configureTexture(heightCanvasToAoCanvas(b, 0.68), maxAnisotropy, false, false);
  textures.push(map, normalMap, aoMap);

  void isSoftwareGl;
  return new THREE.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    aoMap,
    aoMapIntensity: 0.72,
    roughness: 0.34,
    metalness: 0.06,
    envMapIntensity: 0.78,
  });
}

/**
 * 512×1024 Tan Wood-Grain PVC Leaf-Motif Door (Sheet 2 #5–6, Sheet 4 #3–7):
 * Warm caramel-tan woodgrain PVC with vertical panel grooves and twin columns of
 * painted chocolate-brown botanical leaves running down the center.
 */
function createPvcLeafDoorMaterial(
  maxAnisotropy: number,
  textures: THREE.Texture[],
  isSoftwareGl: boolean,
  isMobileMode: boolean,
) {
  const w = 512;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const bctx = b.getContext('2d')!;

  const rand = mulberry32(588);

  // Warm caramel-tan PVC base
  ctx.fillStyle = '#C39F78';
  ctx.fillRect(0, 0, w, h);
  bctx.fillStyle = 'rgb(200, 200, 200)';
  bctx.fillRect(0, 0, w, h);

  // Fine printed wood-grain streaks on PVC
  for (let i = 0; i < 110; i++) {
    const x = rand() * w;
    ctx.strokeStyle = i % 2 === 0 ? '#AE8760' : '#D4B38D';
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 1.5 + rand() * 3.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 8, h * 0.35, x - 8, h * 0.7, x, h);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Vertical recessed stile grooves separating outer panels & center strip
  for (const gx of [96, 118, w - 118, w - 96]) {
    ctx.strokeStyle = '#8F6A46';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(gx, 28);
    ctx.lineTo(gx, h - 28);
    ctx.stroke();

    bctx.strokeStyle = 'rgb(80, 80, 80)';
    bctx.lineWidth = 6;
    bctx.beginPath();
    bctx.moveTo(gx, 28);
    bctx.lineTo(gx, h - 28);
    bctx.stroke();
  }

  // Twin vertical decorative columns of dark-brown painted leaf clusters (iconic real-photo look!)
  const drawLeafSprig = (cx: number, cy: number, flip: number) => {
    // Slender curved stem
    ctx.strokeStyle = '#5B3E28';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 52);
    ctx.quadraticCurveTo(cx + flip * 14, cy, cx - flip * 6, cy + 52);
    ctx.stroke();

    // 5 dark-brown/olive-brown leaves per sprig
    const offsets = [
      [-18, -32, -0.55],
      [18, -16, 0.55],
      [-20, 4, -0.5],
      [19, 22, 0.5],
      [-12, 42, -0.4],
    ];
    for (const [ox, oy, rot] of offsets) {
      ctx.save();
      ctx.translate(cx + ox * flip, cy + oy);
      ctx.rotate(rot * flip);
      ctx.fillStyle = '#593C27';
      ctx.beginPath();
      ctx.ellipse(0, 0, 21, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8C6A4A';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(14, 0);
      ctx.stroke();
      ctx.restore();
    }
  };

  for (let row = 0; row < 6; row++) {
    const cy = 115 + row * 158;
    drawLeafSprig(w * 0.38, cy, 1);
    drawLeafSprig(w * 0.62, cy + 36, -1);
  }

  if (isMobileMode) {
    const map = configureTexture(c, maxAnisotropy, true, false, 384);
    textures.push(map);
    return new THREE.MeshStandardMaterial({
      map,
      roughness: 0.34,
      metalness: 0.04,
      envMapIntensity: 0.7,
    });
  }

  const map = configureTexture(c, maxAnisotropy, true, false);
  const normalMap = configureTexture(
    heightCanvasToNormalCanvas(b, 2.2, false),
    maxAnisotropy,
    false,
    false,
  );
  const aoMap = configureTexture(heightCanvasToAoCanvas(b, 0.5), maxAnisotropy, false, false);
  textures.push(map, normalMap, aoMap);

  void isSoftwareGl;
  return new THREE.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(0.48, 0.48),
    aoMap,
    aoMapIntensity: 0.55,
    roughness: 0.32,
    metalness: 0.04,
    envMapIntensity: 0.74,
  });
}

/**
 * 512×1024 Real-Photo Striped & Floral-Band Sheer/Semi-Sheer Curtains
 * (Sheet 1 #4, Sheet 2 #1–5, #8, Sheet 3 #1–2, #4–7):
 * Off-white & silver-grey vertical stripes crossed by dark charcoal-taupe floral bands.
 */
function createCurtainMaterial(
  maxAnisotropy: number,
  textures: THREE.Texture[],
  isSoftwareGl: boolean,
  isMobileMode: boolean,
) {
  const w = 512;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const bctx = b.getContext('2d')!;

  // Warm off-white / silver-grey linen base
  ctx.fillStyle = '#DDD9D0';
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical pleated stripes
  for (let x = 0; x < w; x += 32) {
    ctx.fillStyle = x % 64 === 0 ? 'rgba(92, 86, 80, 0.22)' : 'rgba(255, 252, 245, 0.32)';
    ctx.fillRect(x, 0, 14, h);
  }

  // Signature horizontal dark charcoal-brown/taupe floral bands repeated down curtain height
  const bandYs = [130, 390, 650, 900];
  for (const by of bandYs) {
    ctx.fillStyle = 'rgba(72, 66, 62, 0.72)';
    ctx.fillRect(0, by - 46, w, 92);
    ctx.fillStyle = 'rgba(235, 230, 222, 0.75)';
    ctx.fillRect(0, by - 54, w, 6);
    ctx.fillRect(0, by + 48, w, 6);

    // Stylized pale-cream floral rosettes across each band
    for (let fx = 38; fx < w; fx += 76) {
      for (let p = 0; p < 6; p++) {
        const a = (p / 6) * Math.PI * 2;
        ctx.fillStyle = '#CFC8BC';
        ctx.beginPath();
        ctx.arc(fx + Math.cos(a) * 16, by + Math.sin(a) * 16, 10, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#524943';
      ctx.beginPath();
      ctx.arc(fx, by, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Fine woven textile crosshatch bump map
  bctx.fillStyle = 'rgb(135, 135, 135)';
  bctx.fillRect(0, 0, w, h);
  bctx.fillStyle = 'rgb(165, 165, 165)';
  for (let i = 0; i < w; i += 4) bctx.fillRect(i, 0, 1, h);
  for (let j = 0; j < h; j += 4) bctx.fillRect(0, j, w, 1);

  if (isMobileMode) {
    const map = configureTexture(c, maxAnisotropy, true, true, 384);
    textures.push(map);
    return new THREE.MeshStandardMaterial({
      map,
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
  }

  const map = configureTexture(c, maxAnisotropy, true);
  const normalMap = configureTexture(
    heightCanvasToNormalCanvas(b, 1.8, true),
    maxAnisotropy,
    false,
  );
  const aoMap = configureTexture(heightCanvasToAoCanvas(b, 0.35), maxAnisotropy, false);
  textures.push(map, normalMap, aoMap);

  const curtainMat = new THREE.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    aoMap,
    aoMapIntensity: 0.42,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  // Backlit sunlit subsurface scattering through woven curtain folds
  return applySubsurfaceScattering(
    curtainMat,
    { color: 0xffefd2, intensity: 0.42, wrap: 0.42, power: 2.2 },
    isSoftwareGl,
  );
}

export function createMaterialLibrary(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  isMobileMode = false,
): MaterialLibrary {
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const track = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const creamTile = track(createCreamTile2ft(maxAnisotropy, textures, isSoftwareGl, isMobileMode));
  const matteTile = track(createMatteTile1ft(maxAnisotropy, textures, isMobileMode));
  const whiteMarble = track(
    createWhiteMarbleWallTile(maxAnisotropy, textures, isSoftwareGl, isMobileMode),
  );
  const sunflowerKitchen = track(
    createSunflowerKitchenTile(maxAnisotropy, textures, isSoftwareGl, isMobileMode),
  );

  // Warm cream-ivory painted plaster matching the sunlit real-flat photos
  const plasterInterior = track(
    createPlasterMaterial('#EDE6D8', '#D1C7B6', 0.88, maxAnisotropy, textures, 401, isMobileMode),
  );
  const plasterExterior = track(
    createPlasterMaterial('#DFD9CE', '#BEB5A7', 0.92, maxAnisotropy, textures, 402, isMobileMode),
  );
  const wallCap = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4cec4,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const ceiling = track(
    new THREE.MeshStandardMaterial({
      color: 0xf7f4ee,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const beamPlaster = track(
    createPlasterMaterial('#EAE3D4', '#CEC4B3', 0.88, maxAnisotropy, textures, 403, isMobileMode),
  );
  const columnPlaster = track(
    createPlasterMaterial('#ECE5D7', '#D0C6B5', 0.86, maxAnisotropy, textures, 404, isMobileMode),
  );
  const skirting = track(
    new THREE.MeshStandardMaterial({
      color: 0xeae3d4,
      roughness: 0.18,
      metalness: 0.04,
      envMapIntensity: 0.9,
    }),
  );

  const woodCarved = track(
    createCarvedEntryDoorMaterial(maxAnisotropy, textures, isSoftwareGl, isMobileMode),
  );
  const woodPanel = track(
    createWoodMaterial(
      '#6B3D22',
      '#42220F',
      0.38,
      maxAnisotropy,
      textures,
      502,
      isSoftwareGl,
      isMobileMode,
    ),
  );
  const woodFrame = track(
    createWoodMaterial(
      '#462513',
      '#291307',
      0.44,
      maxAnisotropy,
      textures,
      503,
      isSoftwareGl,
      isMobileMode,
    ),
  );
  // Warm chestnut wooden loft storage doors matching Sheet 2 #1 & Sheet 4 #6
  const loftWood = track(
    createWoodMaterial(
      '#8D5530',
      '#63371B',
      0.44,
      maxAnisotropy,
      textures,
      504,
      isSoftwareGl,
      isMobileMode,
    ),
  );
  const loftTrim = track(
    createWoodMaterial(
      '#6A3B1E',
      '#472510',
      0.48,
      maxAnisotropy,
      textures,
      505,
      isSoftwareGl,
      isMobileMode,
    ),
  );

  // Warm caramel-tan leaf-motif PVC doors & matching frame
  const pvcDoor = track(
    createPvcLeafDoorMaterial(maxAnisotropy, textures, isSoftwareGl, isMobileMode),
  );
  const pvcFrame = track(
    createWoodMaterial(
      '#B38C63',
      '#96714B',
      0.4,
      maxAnisotropy,
      textures,
      508,
      isSoftwareGl,
      isMobileMode,
    ),
  );

  const brassHardware = track(
    new THREE.MeshStandardMaterial({
      color: 0xc9a14a,
      roughness: 0.22,
      metalness: 0.92,
      envMapIntensity: 1.2,
    }),
  );
  const chromeRod = track(
    new THREE.MeshStandardMaterial({
      color: 0xdce2e8,
      roughness: 0.18,
      metalness: 0.94,
      envMapIntensity: 1.2,
    }),
  );
  // Bright silver/white aluminum window tracks matching photos
  const aluminumFrame = track(
    new THREE.MeshStandardMaterial({
      color: 0xcfd6de,
      roughness: 0.28,
      metalness: 0.74,
      envMapIntensity: 1.05,
    }),
  );
  // Crisp glossy white-painted steel security grilles (lean MeshStandardMaterial for 60 FPS)
  const grilleIron = track(
    new THREE.MeshStandardMaterial({
      color: 0xf2f4f7,
      roughness: 0.22,
      metalness: 0.18,
      envMapIntensity: 0.95,
    }),
  );
  const windowSill = track(
    new THREE.MeshStandardMaterial({
      color: 0xe6e0d4,
      roughness: 0.48,
      metalness: 0.02,
    }),
  );
  const parapetCap = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4cfc5,
      roughness: 0.58,
      metalness: 0.04,
    }),
  );

  // Crisp Fresnel specular window glass — DoubleSide for interior/exterior views, NO extra transmission pass!
  const windowGlass = track(
    new THREE.MeshStandardMaterial({
      color: 0xdcf0ff,
      roughness: 0.05,
      metalness: 0.14,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
      envMapIntensity: 1.5,
    }),
  );

  const frostedGlass = track(
    new THREE.MeshStandardMaterial({
      color: 0xeaf1f7,
      roughness: 0.42,
      metalness: 0.04,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      side: THREE.DoubleSide,
      envMapIntensity: 0.85,
    }),
  );

  const curtainFabric = track(
    createCurtainMaterial(maxAnisotropy, textures, isSoftwareGl, isMobileMode),
  );

  const ceilingFanWhite = track(
    new THREE.MeshStandardMaterial({
      color: 0xf7f8fa,
      roughness: 0.2,
      metalness: 0.14,
      envMapIntensity: 0.9,
    }),
  );

  const plinthConcrete = track(
    createPlasterMaterial('#E3E0DA', '#CDC8BF', 0.94, maxAnisotropy, textures, 601, isMobileMode),
  );
  const plinthSlabEdge = track(
    new THREE.MeshStandardMaterial({
      color: 0xc2bdb4,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );

  return {
    floors: {
      cream_tile_2ft: creamTile,
      matte_tile_1ft: matteTile,
    },
    walls: {
      plaster_interior: plasterInterior,
      plaster_exterior: plasterExterior,
      white_marble_tile: whiteMarble,
      sunflower_border_tile: sunflowerKitchen,
    },
    wallCap,
    ceiling,
    beamPlaster,
    columnPlaster,
    skirting,
    woodCarved,
    woodPanel,
    woodFrame,
    pvcDoor,
    pvcFrame,
    loftWood,
    loftTrim,
    brassHardware,
    chromeRod,
    aluminumFrame,
    grilleIron,
    windowSill,
    windowGlass,
    frostedGlass,
    curtainFabric,
    ceilingFanWhite,
    parapetCap,
    plinthConcrete,
    plinthSlabEdge,
    allMaterials: materials,
    dispose: () => {
      for (const t of textures) t.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
