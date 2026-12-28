import * as THREE from 'three';
import {
  applySubsurfaceScattering,
  createProceduralSurfaceMaps,
  downsampleCanvas,
  heightCanvasToAoCanvas,
  heightCanvasToNormalCanvas,
} from './proceduralPbr';

export interface FurnitureMaterialLab {
  // Woods (with procedural normal + roughness + AO maps)
  carvedTeak: THREE.MeshStandardMaterial;
  darkWalnut: THREE.MeshStandardMaterial;
  warmOak: THREE.MeshStandardMaterial;
  honeyTeak: THREE.MeshStandardMaterial;
  mahoganyBed: THREE.MeshStandardMaterial;
  deskWalnut: THREE.MeshStandardMaterial;
  // Fabrics & photo-accurate multi-map procedural prints
  maroonDamask: THREE.MeshStandardMaterial;
  roseFleeceBlanket: THREE.MeshStandardMaterial;
  plaidSheet: THREE.MeshStandardMaterial;
  stripedBlanket: THREE.MeshStandardMaterial;
  peachFloral: THREE.MeshStandardMaterial;
  purpleBlanket: THREE.MeshStandardMaterial;
  peachNet: THREE.MeshStandardMaterial;
  blueFloralCloth: THREE.MeshStandardMaterial;
  wovenRug: THREE.MeshStandardMaterial;
  ovalMat: THREE.MeshStandardMaterial;
  darkDoormat: THREE.MeshStandardMaterial;
  pillowWhite: THREE.MeshStandardMaterial;
  pillowDarkPattern: THREE.MeshStandardMaterial;
  sofaBrocade: THREE.MeshStandardMaterial;
  throwPillowGold: THREE.MeshStandardMaterial;
  throwPillowTeal: THREE.MeshStandardMaterial;
  orangeRuchedFabric: THREE.MeshStandardMaterial;
  blueWardrobeFabric: THREE.MeshStandardMaterial;
  pinkMosquitoNet: THREE.MeshStandardMaterial;
  greenTowel: THREE.MeshStandardMaterial;
  lampShade: THREE.MeshStandardMaterial;
  // Appliances, Kitchen & Bath
  porcelainWhite: THREE.MeshStandardMaterial;
  kitchenTileCounter: THREE.MeshStandardMaterial;
  concreteSlab: THREE.MeshStandardMaterial;
  brushedSteel: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  mirrorGlass: THREE.MeshStandardMaterial;
  mosaicMirrorFrame: THREE.MeshStandardMaterial;
  inductionGlass: THREE.MeshStandardMaterial;
  castIron: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  tealMetal: THREE.MeshStandardMaterial;
  lpgRed: THREE.MeshStandardMaterial;
  // Plastics & Accents
  blueRack: THREE.MeshStandardMaterial;
  pinkRack: THREE.MeshStandardMaterial;
  redPlastic: THREE.MeshStandardMaterial;
  crateBeige: THREE.MeshStandardMaterial;
  // PC Setup
  pcCaseWhite: THREE.MeshStandardMaterial;
  pcTemperedGlass: THREE.MeshStandardMaterial;
  pcBlackMatte: THREE.MeshStandardMaterial;
  pcScreen: THREE.MeshStandardMaterial;
  rgbCyan: THREE.MeshStandardMaterial;
  rgbViolet: THREE.MeshStandardMaterial;
  // 7Up Calibration Bottle, Plants & Wall Art
  sevenUpPet: THREE.MeshStandardMaterial;
  sevenUpLabel: THREE.MeshStandardMaterial;
  sevenUpCap: THREE.MeshStandardMaterial;
  terracotta: THREE.MeshStandardMaterial;
  soilDark: THREE.MeshStandardMaterial;
  foliageGreen: THREE.MeshStandardMaterial;
  foliageLight: THREE.MeshStandardMaterial;
  bookColors: THREE.MeshStandardMaterial[];
  wallArtMats: THREE.MeshStandardMaterial[];
  wallCalendarMat: THREE.MeshStandardMaterial;
  allMaterials: THREE.Material[];
  dispose: () => void;
}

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

let _mobileTexCap = 0;

function toTex(
  canvas: HTMLCanvasElement,
  aniso: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const source = _mobileTexCap > 0 ? downsampleCanvas(canvas, _mobileTexCap) : canvas;
  const tex = new THREE.CanvasTexture(source);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(aniso, _mobileTexCap > 0 ? 2 : 8);
  tex.needsUpdate = true;
  return tex;
}

/** 512px Rich Wood Albedo Map (paired with shared procedural fBm Normal + Roughness + AO) */
function makeWoodTexture(base: string, grain: string, seed: number, aniso: number) {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  const rand = mulberry32(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, s, s);

  for (let i = 0; i < 120; i++) {
    const x = rand() * s;
    const lw = 1 + rand() * 3.5;
    const c1 = x + (rand() - 0.5) * 26;
    const c2 = x + (rand() - 0.5) * 26;

    ctx.strokeStyle = grain;
    ctx.globalAlpha = 0.14 + rand() * 0.22;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(c1, s * 0.33, c2, s * 0.66, x, s);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return toTex(c, aniso, true, 2, 2);
}

/** 1024px Bedroom A Deep Maroon Damask Bedsheet with Intricate White Botanical Scrollwork (Sheet 3 #7, Sheet 4 #1–2) */
function makeMaroonDamaskTexture(aniso: number) {
  const s = 1024;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#532128';
  ctx.fillRect(0, 0, s, s);

  // Delicate cream/ivory damask ogee medallions & leafy scrollwork
  const step = 256;
  for (let row = 0; row <= 4; row++) {
    for (let col = 0; col <= 4; col++) {
      const cx = col * step + (row % 2 === 0 ? 0 : step * 0.5);
      const cy = row * step;

      // Outer lacy ivory ogee diamond frame
      ctx.strokeStyle = 'rgba(239, 232, 224, 0.72)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 92);
      ctx.quadraticCurveTo(cx + 68, cy - 42, cx + 88, cy);
      ctx.quadraticCurveTo(cx + 68, cy + 42, cx, cy + 92);
      ctx.quadraticCurveTo(cx - 68, cy + 42, cx - 88, cy);
      ctx.quadraticCurveTo(cx - 68, cy - 42, cx, cy - 92);
      ctx.stroke();

      // Inner floral rosette in crisp white outline
      for (let p = 0; p < 8; p++) {
        const a = (p / 8) * Math.PI * 2;
        ctx.save();
        ctx.translate(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34);
        ctx.rotate(a);
        ctx.fillStyle = 'rgba(244, 238, 232, 0.85)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 22, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#532128';
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#EFE8E0';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Corner filigree dots
      for (const [dx, dy] of [
        [-60, -60],
        [60, -60],
        [-60, 60],
        [60, 60],
      ]) {
        ctx.fillStyle = 'rgba(236, 228, 220, 0.58)';
        ctx.beginPath();
        ctx.arc(cx + dx, cy + dy, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Ornamental white scroll border strip near edge
  ctx.strokeStyle = 'rgba(242, 236, 228, 0.85)';
  ctx.lineWidth = 8;
  ctx.strokeRect(22, 22, s - 44, s - 44);
  ctx.lineWidth = 3;
  ctx.strokeRect(38, 38, s - 76, s - 76);

  return toTex(c, aniso, true, 1.5, 1.5);
}

/** 512px Dusty-Rose Floral Fleece Blanket (Bedroom A foot, Sheet 4 #2) */
function makeRoseFleeceTexture(aniso: number) {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const rand = mulberry32(811);

  ctx.fillStyle = '#B8747D';
  ctx.fillRect(0, 0, s, s);

  for (let i = 0; i < 18; i++) {
    const cx = rand() * s;
    const cy = rand() * s;
    const r = 20 + rand() * 24;
    ctx.fillStyle = 'rgba(232, 185, 195, 0.45)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(134, 152, 114, 0.38)';
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.8, cy + r * 0.4, r * 0.55, r * 0.25, 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTex(c, aniso, true, 1.5, 1.5);
}

/** 1024px Authentic Red, Navy, Forest-Green & Cream Woven Tartan Plaid (Bedroom B Bed, Sheet 3 #4) */
function makePlaidTexture(aniso: number) {
  const s = 1024;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#1E3454';
  ctx.fillRect(0, 0, s, s);

  const bands = [
    { pos: 0, w: 120, color: 'rgba(176, 36, 44, 0.58)' },
    { pos: 168, w: 72, color: 'rgba(26, 84, 58, 0.56)' },
    { pos: 280, w: 28, color: 'rgba(244, 238, 224, 0.62)' },
    { pos: 460, w: 132, color: 'rgba(24, 44, 78, 0.72)' },
    { pos: 640, w: 84, color: 'rgba(176, 36, 44, 0.52)' },
    { pos: 780, w: 48, color: 'rgba(32, 92, 64, 0.55)' },
    { pos: 910, w: 24, color: 'rgba(232, 188, 84, 0.55)' },
  ];

  for (const b of bands) {
    ctx.fillStyle = b.color;
    ctx.fillRect(b.pos, 0, b.w, s);
    ctx.fillRect(0, b.pos, s, b.w);
  }

  // Crisp fine overcheck threads
  ctx.fillStyle = 'rgba(250, 244, 232, 0.82)';
  ctx.fillRect(292, 0, 5, s);
  ctx.fillRect(0, 292, s, 5);
  ctx.fillStyle = 'rgba(240, 198, 86, 0.82)';
  ctx.fillRect(920, 0, 4, s);
  ctx.fillRect(0, 920, s, 4);

  return toTex(c, aniso, true, 2.8, 3.4);
}

/** 512px Bold Black & White Horizontal Striped Blanket (Bedroom B foot, Sheet 3 #4) */
function makeStripedBlanketTexture(aniso: number) {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const stripes = ['#22252A', '#EBE7DF', '#3A3E45', '#F0ECE4', '#1A1D21', '#D6D1C7'];
  const bandH = s / 12;
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = stripes[i % stripes.length];
    ctx.fillRect(0, i * bandH, s, bandH);
  }
  return toTex(c, aniso, true, 1, 2);
}

/** 1024px Warm Peach/Salmon-Pink Floral Bedsheet (Bedroom C real photos, Sheet 2 #3–5) */
function makePeachFloralTexture(aniso: number) {
  const s = 1024;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const rand = mulberry32(822);

  // Warm salmon-peach cotton ground
  ctx.fillStyle = '#E5A292';
  ctx.fillRect(0, 0, s, s);

  // Soft cream-peach decorative checks / subtle tonal striping
  ctx.fillStyle = 'rgba(250, 224, 212, 0.24)';
  for (let i = 0; i < s; i += 128) {
    ctx.fillRect(i, 0, 44, s);
  }

  // Lush rose, marigold-yellow & white floral clusters with sage foliage
  for (let i = 0; i < 42; i++) {
    const cx = rand() * s;
    const cy = rand() * s;
    const r = 22 + rand() * 24;

    ctx.fillStyle = '#6B8A5B';
    for (let l = 0; l < 3; l++) {
      const a = rand() * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.62, r * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const palette = i % 3 === 0 ? '#D6484E' : i % 3 === 1 ? '#F2B93B' : '#F8ECE6';
    for (let p = 0; p < 6; p++) {
      const a = (p / 6) * Math.PI * 2;
      ctx.fillStyle = palette;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r * 0.48, cy + Math.sin(a) * r * 0.48, r * 0.36, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#8C2F39';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  return toTex(c, aniso, true, 2.2, 2.0);
}

/** 1024px Vivid Royal-Blue & White Daisy Vinyl Tablecloth (Dining Table & Bed A Low Table, Sheet 1 #1, #4, Sheet 3 #8) */
function makeBlueFloralClothTexture(aniso: number) {
  const s = 1024;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  // Rich royal-blue vinyl background
  ctx.fillStyle = '#2466B0';
  ctx.fillRect(0, 0, s, s);

  // Subtle lighter-blue diagonal lattice
  ctx.strokeStyle = 'rgba(135, 190, 245, 0.34)';
  ctx.lineWidth = 6;
  for (let i = -s; i < s * 2; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + s, s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + s, 0);
    ctx.lineTo(i, s);
    ctx.stroke();
  }

  // Crisp white daisy blossoms patterned uniformly across the blue cloth
  const step = 128;
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const cx = col * step + (row % 2 === 0 ? 64 : 0);
      const cy = row * step + 64;
      for (let p = 0; p < 7; p++) {
        const a = (p / 7) * Math.PI * 2;
        ctx.save();
        ctx.translate(cx + Math.cos(a) * 24, cy + Math.sin(a) * 24);
        ctx.rotate(a);
        ctx.fillStyle = 'rgba(246, 250, 255, 0.92)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 19, 8.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#88BCEF';
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return toTex(c, aniso, true, 1.5, 2.0);
}

/** 512px Deep Crimson Floral-Brocade Sofa Upholstery (Living Room Sofas, Sheet 2 #8, Sheet 3 #5) */
function makeSofaBrocadeTexture(aniso: number) {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const rand = mulberry32(833);

  ctx.fillStyle = '#7C232A';
  ctx.fillRect(0, 0, s, s);

  // Subtle vertical brocade stripes
  ctx.fillStyle = 'rgba(42, 10, 14, 0.24)';
  for (let x = 0; x < s; x += 48) {
    ctx.fillRect(x, 0, 14, s);
  }

  // Golden-cream & rose traditional floral vine embroidery
  for (let i = 0; i < 32; i++) {
    const cx = rand() * s;
    const cy = rand() * s;
    const r = 14 + rand() * 14;
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      ctx.fillStyle = p % 2 === 0 ? '#D9A76A' : '#E8CFC2';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r * 0.45, cy + Math.sin(a) * r * 0.45, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#52151B';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  return toTex(c, aniso, true, 2.5, 2.5);
}

/** 512px Mustard-Ochre Ruched/Pleated Chair Cover Fabric (Living, Dining, Bed B, Sheet 1 #4, Sheet 3 #1–2) */
function makeOrangeRuchedPair(aniso: number) {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = s;
  b.height = s;
  const bctx = b.getContext('2d')!;

  ctx.fillStyle = '#D38529';
  ctx.fillRect(0, 0, s, s);
  bctx.fillStyle = 'rgb(128,128,128)';
  bctx.fillRect(0, 0, s, s);

  // Smocked honeycomb/horizontal ruched stretch pleats
  for (let y = 0; y < s; y += 16) {
    ctx.fillStyle = 'rgba(128, 68, 12, 0.24)';
    ctx.fillRect(0, y, s, 4);
    ctx.fillStyle = 'rgba(248, 198, 112, 0.22)';
    ctx.fillRect(0, y + 5, s, 5);

    bctx.fillStyle = 'rgb(70,70,70)';
    bctx.fillRect(0, y, s, 5);
    bctx.fillStyle = 'rgb(218,218,218)';
    bctx.fillRect(0, y + 6, s, 6);
  }
  for (let x = 0; x < s; x += 24) {
    ctx.fillStyle = 'rgba(110, 56, 10, 0.14)';
    ctx.fillRect(x, 0, 3, s);
  }

  return {
    map: toTex(c, aniso, true, 2, 2),
    bump: toTex(b, aniso, false, 2, 2),
  };
}

/** 512px Muted Taupe-Grey & Cream Woven Geometric Living Room Mat (Sheet 2 #8, Sheet 3 #5) */
function makeWovenRugTexture(aniso: number) {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#8F897E';
  ctx.fillRect(0, 0, w, h);

  // Woven beige & charcoal-grey border frame
  ctx.strokeStyle = '#CFC8BC';
  ctx.lineWidth = 24;
  ctx.strokeRect(24, 24, w - 48, h - 48);
  ctx.strokeStyle = '#5D574E';
  ctx.lineWidth = 10;
  ctx.strokeRect(48, 48, w - 96, h - 96);

  // Subtle woven diamond trellis in center
  ctx.strokeStyle = 'rgba(225, 218, 206, 0.45)';
  ctx.lineWidth = 4;
  for (let y = 80; y <= h - 80; y += 64) {
    for (let x = 80; x <= w - 80; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, y - 20);
      ctx.lineTo(x + 20, y);
      ctx.lineTo(x, y + 20);
      ctx.lineTo(x - 20, y);
      ctx.closePath();
      ctx.stroke();
    }
  }

  // Horizontal woven jute ribbing
  ctx.fillStyle = 'rgba(0,0,0,0.09)';
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 1);
  }
  return toTex(c, aniso, true, 1, 1);
}

/** 256px Terracotta-Bordered Woven Oval Doormat (Bed A & Bed C, Sheet 2 #4, Sheet 3 #7) */
function makeOvalMatTexture(aniso: number) {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#C95A3A';
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = '#3B7C78';
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#D9B68C';
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#9E432C';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s * 0.22, 0, Math.PI * 2);
  ctx.stroke();
  return toTex(c, aniso, true, 1, 1);
}

/** 512px Glossy Cream Ceramic Tiled Kitchen Countertop (matching real photos Sheet 1 #6–8) */
function makeKitchenTileCounterPair(aniso: number) {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = s;
  b.height = s;
  const bctx = b.getContext('2d')!;

  ctx.fillStyle = '#EFECE4';
  ctx.fillRect(0, 0, s, s);
  bctx.fillStyle = 'rgb(235,235,235)';
  bctx.fillRect(0, 0, s, s);

  const step = s / 2;
  ctx.strokeStyle = '#C8C2B6';
  ctx.lineWidth = 4;
  bctx.strokeStyle = 'rgb(75,75,75)';
  bctx.lineWidth = 5;
  for (let i = 0; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * step);
    ctx.lineTo(s, i * step);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo(i * step, 0);
    bctx.lineTo(i * step, s);
    bctx.stroke();
    bctx.beginPath();
    bctx.moveTo(0, i * step);
    bctx.lineTo(s, i * step);
    bctx.stroke();
  }

  return {
    map: toTex(c, aniso, true, 2, 2),
    bump: toTex(b, aniso, false, 2, 2),
  };
}

/** 256px Decorative Beaded Mosaic Mirror Frame (Dining Washbasin, Sheet 1 #5) */
function makeMosaicFrameTexture(aniso: number) {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const rand = mulberry32(844);
  const cols = ['#ECE7DC', '#9C8D7B', '#6E5E4F', '#C7B8A2', '#D9CCB8'];
  for (let y = 0; y < s; y += 16) {
    for (let x = 0; x < s; x += 16) {
      ctx.fillStyle = cols[Math.floor(rand() * cols.length)];
      ctx.fillRect(x + 1, y + 1, 14, 14);
    }
  }
  return toTex(c, aniso, true, 2, 2);
}

/** 256px Fine Diamond Mosquito Net Mesh Texture (Bedroom B hot-pink net) */
function makeMosquitoNetTexture(aniso: number) {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#F25A9E';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = 'rgba(255, 220, 238, 0.45)';
  ctx.lineWidth = 1.5;
  for (let i = -s; i < s * 2; i += 10) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + s, s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + s, 0);
    ctx.lineTo(i, s);
    ctx.stroke();
  }
  return toTex(c, aniso, true, 8, 8);
}

/** Crisp 7Up Extra Fizz 1.75L calibration bottle wraparound label */
function makeSevenUpLabelTexture(aniso: number) {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#008B45');
  grad.addColorStop(0.5, '#00A850');
  grad.addColorStop(1, '#007236');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const rand = mulberry32(777);
  for (let i = 0; i < 45; i++) {
    ctx.fillStyle = 'rgba(204, 255, 102, 0.34)';
    ctx.beginPath();
    ctx.arc(rand() * w, rand() * h, 4 + rand() * 14, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const cx of [140, 396]) {
    ctx.fillStyle = '#E52329';
    ctx.beginPath();
    ctx.arc(cx + 26, h * 0.44, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 82px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('7UP', cx - 6, h * 0.46);

    ctx.fillStyle = '#E6FF5C';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('EXTRA FIZZ · 1.75L', cx, h * 0.78);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

/** Glowing widescreen PC monitor UI texture */
function makePcScreenTexture(aniso: number) {
  const w = 512;
  const h = 288;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0F172A');
  bg.addColorStop(0.55, '#1E294B');
  bg.addColorStop(1, '#112A3E');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.72, h * 0.35, 10, w * 0.72, h * 0.35, 190);
  glow.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
  glow.addColorStop(0.6, 'rgba(139, 92, 246, 0.25)');
  glow.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.fillRect(36, 26, 290, 200);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 26, 290, 200);

  const codeColors = ['#38BDF8', '#A78BFA', '#34D399', '#FBBF24', '#E2E8F0'];
  for (let row = 0; row < 11; row++) {
    ctx.fillStyle = codeColors[row % codeColors.length];
    const indent = (row % 3) * 14;
    const lineW = 70 + ((row * 37) % 140);
    ctx.fillRect(54 + indent, 48 + row * 15, lineW, 6);
  }

  ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
  ctx.fillRect(342, 46, 134, 155);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.strokeRect(342, 46, 134, 155);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(356, 66, 106, 62);
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(356, 142, 82, 8);
  ctx.fillRect(356, 158, 60, 8);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
  ctx.fillRect(0, h - 24, w, 24);
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i === 1 ? '#38BDF8' : '#64748B';
    ctx.fillRect(190 + i * 24, h - 18, 14, 12);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

/** Framed Wall Paintings & Wall Calendar matching Living Room, Bed A & Bed B photos */
function makeWallArtTexture(variant: number, aniso: number) {
  const w = 256;
  const h = 320;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  if (variant === 0) {
    // Serene blue twilight river & boat painting (Living Room North wall, Sheet 2 #8)
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.6);
    sky.addColorStop(0, '#1D3557');
    sky.addColorStop(1, '#457B9D');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.6);
    ctx.fillStyle = '#F4D35E';
    ctx.beginPath();
    ctx.arc(w * 0.68, h * 0.25, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#264653';
    ctx.fillRect(0, h * 0.6, w, h * 0.4);
    ctx.fillStyle = '#E9C46A';
    ctx.beginPath();
    ctx.moveTo(60, h * 0.65);
    ctx.lineTo(145, h * 0.65);
    ctx.lineTo(125, h * 0.72);
    ctx.lineTo(75, h * 0.72);
    ctx.closePath();
    ctx.fill();
  } else if (variant === 1) {
    // Warm golden sunset pastoral village & green field (Bed A East wall, Sheet 3 #8)
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.55);
    sky.addColorStop(0, '#D98A4E');
    sky.addColorStop(1, '#F3D49B');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.55);
    ctx.fillStyle = '#4B7A47';
    ctx.fillRect(0, h * 0.55, w, h * 0.45);
    ctx.fillStyle = '#8C4A32';
    ctx.fillRect(72, h * 0.44, 58, 34);
    ctx.fillStyle = '#5C2C1B';
    ctx.beginPath();
    ctx.moveTo(64, h * 0.44);
    ctx.lineTo(101, h * 0.34);
    ctx.lineTo(138, h * 0.44);
    ctx.closePath();
    ctx.fill();
  } else if (variant === 2) {
    // Framed warm calligraphy / botanical parchment art (Living Room / Bed A)
    ctx.fillStyle = '#2E1E17';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#C9A14A';
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.strokeStyle = '#E8CA7A';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, 68, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#E8CA7A';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(72 + (i % 2) * 14, 118 + i * 15, 92 - (i % 3) * 18, 6);
    }
  } else {
    // Wall Calendar (Living Room West wall, Sheet 2 #8, Sheet 3 #6)
    ctx.fillStyle = '#FAF8F5';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#B82D35';
    ctx.fillRect(0, 0, w, 74);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('2026', w * 0.5, 48);
    ctx.fillStyle = '#334155';
    for (let r = 0; r < 5; r++) {
      for (let col = 0; col < 7; col++) {
        ctx.fillStyle = col === 5 ? '#C8323A' : '#475569';
        ctx.fillRect(18 + col * 32, 98 + r * 38, 20, 14);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

export function createFurnitureMaterialLab(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  isMobileMode = false,
): FurnitureMaterialLab {
  _mobileTexCap = isMobileMode ? 256 : 0;
  const skipSss = isSoftwareGl || isMobileMode;
  const textures: THREE.Texture[] = [];
  const allMaterials: THREE.Material[] = [];

  const trackMat = <T extends THREE.Material>(m: T): T => {
    allMaterials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  // Shared procedural fBm tangent-space Normal + Roughness + AO maps (skipped on Mobile Lite for 5x faster load & lower VRAM)
  const woodSurface = isMobileMode
    ? null
    : createProceduralSurfaceMaps({
        size: 256,
        baseFreq: 8,
        octaves: 4,
        seed: 951,
        normalStrength: 1.9,
        minRoughness: 0.24,
        maxRoughness: 0.56,
        aoDepth: 0.36,
        anisotropy: maxAnisotropy,
        stretchX: 3.0,
        stretchY: 0.5,
      });
  const fabricSurface = isMobileMode
    ? null
    : createProceduralSurfaceMaps({
        size: 256,
        baseFreq: 18,
        octaves: 3,
        seed: 972,
        normalStrength: 1.65,
        minRoughness: 0.78,
        maxRoughness: 0.96,
        aoDepth: 0.32,
        anisotropy: maxAnisotropy,
      });
  if (woodSurface) {
    trackTex(woodSurface.normalMap);
    trackTex(woodSurface.roughnessMap);
    trackTex(woodSurface.aoMap);
  }
  if (fabricSurface) {
    trackTex(fabricSurface.normalMap);
    trackTex(fabricSurface.roughnessMap);
    trackTex(fabricSurface.aoMap);
  }

  const teakMap = trackTex(makeWoodTexture('#64361C', '#3A1B0A', 901, maxAnisotropy));
  const walnutMap = trackTex(makeWoodTexture('#3E2417', '#211008', 902, maxAnisotropy));
  const oakMap = trackTex(makeWoodTexture('#A3784C', '#785430', 903, maxAnisotropy));
  const honeyMap = trackTex(makeWoodTexture('#B1824F', '#845B30', 905, maxAnisotropy));
  const mahogMap = trackTex(makeWoodTexture('#542316', '#301008', 904, maxAnisotropy));
  const deskMap = trackTex(makeWoodTexture('#7B4E2D', '#523018', 906, maxAnisotropy));

  const maroonDamaskTex = trackTex(makeMaroonDamaskTexture(maxAnisotropy));
  const roseFleeceTex = trackTex(makeRoseFleeceTexture(maxAnisotropy));
  const plaidTex = trackTex(makePlaidTexture(maxAnisotropy));
  const stripedBlanketTex = trackTex(makeStripedBlanketTexture(maxAnisotropy));
  const peachFloralTex = trackTex(makePeachFloralTexture(maxAnisotropy));
  const blueFloralTex = trackTex(makeBlueFloralClothTexture(maxAnisotropy));
  const sofaBrocadeTex = trackTex(makeSofaBrocadeTexture(maxAnisotropy));

  const orangeRuched = makeOrangeRuchedPair(maxAnisotropy);
  trackTex(orangeRuched.map);
  const ruchedNormal = isMobileMode
    ? null
    : trackTex(
        toTex(
          heightCanvasToNormalCanvas(orangeRuched.bump.image as HTMLCanvasElement, 2.8, true),
          maxAnisotropy,
          false,
          2,
          2,
        ),
      );
  const ruchedAo = isMobileMode
    ? null
    : trackTex(
        toTex(
          heightCanvasToAoCanvas(orangeRuched.bump.image as HTMLCanvasElement, 0.55),
          maxAnisotropy,
          false,
          2,
          2,
        ),
      );
  orangeRuched.bump.dispose();

  const rugTex = trackTex(makeWovenRugTexture(maxAnisotropy));
  const ovalMatTex = trackTex(makeOvalMatTexture(maxAnisotropy));

  const kitchenTilePair = makeKitchenTileCounterPair(maxAnisotropy);
  trackTex(kitchenTilePair.map);
  const kitchenTileNormal = isMobileMode
    ? null
    : trackTex(
        toTex(
          heightCanvasToNormalCanvas(kitchenTilePair.bump.image as HTMLCanvasElement, 2.4, true),
          maxAnisotropy,
          false,
          2,
          2,
        ),
      );
  const kitchenTileAo = isMobileMode
    ? null
    : trackTex(
        toTex(
          heightCanvasToAoCanvas(kitchenTilePair.bump.image as HTMLCanvasElement, 0.58),
          maxAnisotropy,
          false,
          2,
          2,
        ),
      );
  kitchenTilePair.bump.dispose();

  const mosaicFrameTex = trackTex(makeMosaicFrameTexture(maxAnisotropy));
  const mosquitoNetTex = trackTex(makeMosquitoNetTexture(maxAnisotropy));
  const sevenUpTex = trackTex(makeSevenUpLabelTexture(maxAnisotropy));
  const pcScreenTex = trackTex(makePcScreenTexture(maxAnisotropy));

  const wallArtMats = [0, 1, 2].map((v) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        map: trackTex(makeWallArtTexture(v, maxAnisotropy)),
        roughness: 0.42,
        metalness: 0.04,
      }),
    ),
  );
  const wallCalendarMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: trackTex(makeWallArtTexture(3, maxAnisotropy)),
      roughness: 0.62,
      metalness: 0.0,
    }),
  );

  const bookHexes = ['#264653', '#8C2F39', '#2A6F97', '#BC6C25', '#3D5A80', '#588157', '#6D597A'];
  const bookColors = bookHexes.map((hex) =>
    trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.72, metalness: 0.02 })),
  );

  const makeWoodMat = (map: THREE.CanvasTexture, envIntensity: number) =>
    trackMat(
      woodSurface
        ? new THREE.MeshStandardMaterial({
            map,
            normalMap: woodSurface.normalMap,
            normalScale: new THREE.Vector2(0.38, 0.38),
            roughnessMap: woodSurface.roughnessMap,
            aoMap: woodSurface.aoMap,
            aoMapIntensity: 0.45,
            roughness: 1.0,
            metalness: 0.05,
            envMapIntensity: envIntensity,
          })
        : new THREE.MeshStandardMaterial({
            map,
            roughness: 0.42,
            metalness: 0.05,
            envMapIntensity: envIntensity * 0.85,
          }),
    );

  const makeFabricMat = (
    params: THREE.MeshStandardMaterialParameters,
    sss?: { color: number; intensity: number; wrap?: number; power?: number },
  ) => {
    const m = new THREE.MeshStandardMaterial(
      fabricSurface
        ? {
            normalMap: fabricSurface.normalMap,
            normalScale: new THREE.Vector2(0.35, 0.35),
            roughnessMap: fabricSurface.roughnessMap,
            aoMap: fabricSurface.aoMap,
            aoMapIntensity: 0.38,
            roughness: 1.0,
            metalness: 0.0,
            ...params,
          }
        : {
            roughness: 0.88,
            metalness: 0.0,
            ...params,
          },
    );
    if (sss && !skipSss) {
      applySubsurfaceScattering(m, sss, skipSss);
    }
    return trackMat(m);
  };

  _mobileTexCap = 0;

  return {
    carvedTeak: makeWoodMat(teakMap, 0.82),
    darkWalnut: makeWoodMat(walnutMap, 0.76),
    warmOak: makeWoodMat(oakMap, 0.65),
    honeyTeak: makeWoodMat(honeyMap, 0.8),
    mahoganyBed: makeWoodMat(mahogMap, 0.88),
    deskWalnut: makeWoodMat(deskMap, 0.74),

    maroonDamask: makeFabricMat({ map: maroonDamaskTex }, { color: 0x9e3b4a, intensity: 0.16, wrap: 0.32 }),
    roseFleeceBlanket: makeFabricMat(
      { map: roseFleeceTex },
      { color: 0xf4a8b8, intensity: 0.24, wrap: 0.42 },
    ),
    plaidSheet: makeFabricMat({ map: plaidTex }),
    stripedBlanket: makeFabricMat({ map: stripedBlanketTex }),
    peachFloral: makeFabricMat(
      { map: peachFloralTex },
      { color: 0xffcfb8, intensity: 0.2, wrap: 0.36 },
    ),
    purpleBlanket: makeFabricMat(
      { color: 0x4c2454 },
      { color: 0x8f529c, intensity: 0.18, wrap: 0.38 },
    ),
    peachNet: trackMat(
      applySubsurfaceScattering(
        new THREE.MeshStandardMaterial({
          color: 0xe98b4e,
          roughness: 0.88,
          metalness: 0.0,
          transparent: true,
          opacity: 0.44,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
        { color: 0xffb37c, intensity: 0.48, wrap: 0.45, power: 2.0 },
        skipSss,
      ),
    ),
    blueFloralCloth: trackMat(
      new THREE.MeshStandardMaterial({
        map: blueFloralTex,
        ...(fabricSurface
          ? {
              normalMap: fabricSurface.normalMap,
              normalScale: new THREE.Vector2(0.16, 0.16),
            }
          : {}),
        roughness: 0.26,
        metalness: 0.04,
        envMapIntensity: 0.85,
      }),
    ),
    wovenRug: makeFabricMat({ map: rugTex, normalScale: new THREE.Vector2(0.52, 0.52) }),
    ovalMat: makeFabricMat({ map: ovalMatTex, normalScale: new THREE.Vector2(0.5, 0.5) }),
    darkDoormat: makeFabricMat({ color: 0x3b3532, normalScale: new THREE.Vector2(0.58, 0.58) }),
    pillowWhite: makeFabricMat(
      { color: 0xf4f0e8 },
      { color: 0xfff3de, intensity: 0.22, wrap: 0.4 },
    ),
    pillowDarkPattern: makeFabricMat({ color: 0x4b3838 }),
    sofaBrocade: makeFabricMat(
      { map: sofaBrocadeTex, normalScale: new THREE.Vector2(0.45, 0.45) },
      { color: 0xc95252, intensity: 0.18, wrap: 0.36 },
    ),
    throwPillowGold: makeFabricMat(
      { color: 0xd19a3d },
      { color: 0xf5c86b, intensity: 0.22, wrap: 0.38 },
    ),
    throwPillowTeal: makeFabricMat(
      { color: 0x2a7b76 },
      { color: 0x5ab8b0, intensity: 0.2, wrap: 0.38 },
    ),
    orangeRuchedFabric: trackMat(
      applySubsurfaceScattering(
        new THREE.MeshStandardMaterial({
          map: orangeRuched.map,
          ...(ruchedNormal && ruchedAo
            ? {
                normalMap: ruchedNormal,
                normalScale: new THREE.Vector2(0.72, 0.72),
                aoMap: ruchedAo,
                aoMapIntensity: 0.58,
              }
            : {}),
          roughness: 0.82,
          metalness: 0.0,
        }),
        { color: 0xf6bf68, intensity: 0.24, wrap: 0.4 },
        skipSss,
      ),
    ),
    blueWardrobeFabric: makeFabricMat({ color: 0x1d54a2 }),
    pinkMosquitoNet: trackMat(
      applySubsurfaceScattering(
        new THREE.MeshStandardMaterial({
          map: mosquitoNetTex,
          color: 0xff62a8,
          roughness: 0.84,
          metalness: 0.0,
          transparent: true,
          opacity: 0.54,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
        { color: 0xff8ec4, intensity: 0.55, wrap: 0.5, power: 1.8 },
        skipSss,
      ),
    ),
    greenTowel: makeFabricMat({ color: 0x2f6b47, normalScale: new THREE.Vector2(0.48, 0.48) }),
    lampShade: makeFabricMat(
      {
        color: 0xf7efe0,
        emissive: new THREE.Color(0xffdfa6),
        emissiveIntensity: 0.14,
        side: THREE.DoubleSide,
      },
      { color: 0xffe4b3, intensity: 0.42, wrap: 0.5, power: 1.9 },
    ),

    porcelainWhite: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf9fafb,
        roughness: 0.12,
        metalness: 0.05,
        envMapIntensity: 1.1,
      }),
    ),
    kitchenTileCounter: trackMat(
      new THREE.MeshStandardMaterial({
        map: kitchenTilePair.map,
        ...(kitchenTileNormal && kitchenTileAo
          ? {
              normalMap: kitchenTileNormal,
              normalScale: new THREE.Vector2(0.48, 0.48),
              aoMap: kitchenTileAo,
              aoMapIntensity: 0.6,
            }
          : {}),
        roughness: 0.18,
        metalness: 0.04,
        envMapIntensity: 1.05,
      }),
    ),
    concreteSlab: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe6e1d6, roughness: 0.82, metalness: 0.0 }),
    ),
    brushedSteel: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xcbd2d9,
        roughness: 0.22,
        metalness: 0.92,
        envMapIntensity: 1.2,
      }),
    ),
    chrome: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe6ebef,
        roughness: 0.1,
        metalness: 0.97,
        envMapIntensity: 1.3,
      }),
    ),
    mirrorGlass: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdce7f0,
        roughness: 0.04,
        metalness: 0.96,
        envMapIntensity: 1.4,
      }),
    ),
    mosaicMirrorFrame: trackMat(
      new THREE.MeshStandardMaterial({
        map: mosaicFrameTex,
        roughness: 0.38,
        metalness: 0.12,
      }),
    ),
    inductionGlass: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x16191e,
        roughness: 0.1,
        metalness: 0.2,
        envMapIntensity: 1.0,
      }),
    ),
    castIron: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.65, metalness: 0.55 }),
    ),
    brass: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xc9a043, roughness: 0.24, metalness: 0.92 }),
    ),
    tealMetal: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e8a8a,
        roughness: 0.22,
        metalness: 0.48,
        envMapIntensity: 1.0,
      }),
    ),
    lpgRed: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xb92b27, roughness: 0.36, metalness: 0.28 }),
    ),

    blueRack: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x2665b8, roughness: 0.4, metalness: 0.1 }),
    ),
    pinkRack: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe684a0, roughness: 0.42, metalness: 0.06 }),
    ),
    redPlastic: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd12c2c, roughness: 0.32, metalness: 0.04 }),
    ),
    crateBeige: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd7ccb8, roughness: 0.55, metalness: 0.02 }),
    ),

    pcCaseWhite: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf3f5f8,
        roughness: 0.22,
        metalness: 0.16,
        envMapIntensity: 0.9,
      }),
    ),
    // Crisp specular PC tempered glass — DoubleSide, NO transmission extra full-scene pass!
    pcTemperedGlass: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        roughness: 0.06,
        metalness: 0.18,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        side: THREE.DoubleSide,
        envMapIntensity: 1.45,
      }),
    ),
    pcBlackMatte: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1e222a, roughness: 0.48, metalness: 0.25 }),
    ),
    pcScreen: trackMat(
      new THREE.MeshStandardMaterial({
        map: pcScreenTex,
        emissiveMap: pcScreenTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 1.25,
        roughness: 0.16,
        metalness: 0.08,
      }),
    ),
    rgbCyan: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: new THREE.Color(0x38bdf8),
        emissiveIntensity: 2.2,
        roughness: 0.2,
      }),
    ),
    rgbViolet: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xa78bfa,
        emissive: new THREE.Color(0xa78bfa),
        emissiveIntensity: 2.0,
        roughness: 0.2,
      }),
    ),

    sevenUpPet: trackMat(
      applySubsurfaceScattering(
        new THREE.MeshStandardMaterial({
          color: 0x1ca34c,
          roughness: 0.08,
          metalness: 0.05,
          transparent: true,
          opacity: 0.82,
          envMapIntensity: 1.2,
        }),
        { color: 0x52ff88, intensity: 0.35, wrap: 0.35, power: 2.6 },
        skipSss,
      ),
    ),
    sevenUpLabel: trackMat(
      new THREE.MeshStandardMaterial({ map: sevenUpTex, roughness: 0.28, metalness: 0.04 }),
    ),
    sevenUpCap: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x168a3e, roughness: 0.42, metalness: 0.02 }),
    ),
    terracotta: trackMat(
      new THREE.MeshStandardMaterial({ color: 0xb85d3b, roughness: 0.82, metalness: 0.0 }),
    ),
    soilDark: trackMat(
      new THREE.MeshStandardMaterial({ color: 0x3a2b20, roughness: 0.96, metalness: 0.0 }),
    ),
    foliageGreen: trackMat(
      applySubsurfaceScattering(
        new THREE.MeshStandardMaterial({
          color: 0x386e3b,
          roughness: 0.56,
          metalness: 0.0,
          side: THREE.DoubleSide,
        }),
        { color: 0x9be65c, intensity: 0.52, wrap: 0.45, power: 2.2 },
        skipSss,
      ),
    ),
    foliageLight: trackMat(
      applySubsurfaceScattering(
        new THREE.MeshStandardMaterial({
          color: 0x579447,
          roughness: 0.52,
          metalness: 0.0,
          side: THREE.DoubleSide,
        }),
        { color: 0xbef56e, intensity: 0.56, wrap: 0.48, power: 2.0 },
        skipSss,
      ),
    ),
    bookColors,
    wallArtMats,
    wallCalendarMat,
    allMaterials,
    dispose: () => {
      for (const t of textures) t.dispose();
      for (const m of allMaterials) m.dispose();
    },
  };
}
