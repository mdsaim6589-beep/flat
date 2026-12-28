import * as THREE from 'three';
import { FLOOR_SCALE } from '../blueprint/flatData';
import { FurnitureMaterialLab } from './furnitureMaterials';

const S = (v: number) => v * FLOOR_SCALE;

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  disposables: THREE.BufferGeometry[],
  castShadow = true,
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  disposables.push(geo);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Framed wall painting mounted cleanly proud of interior wall */
function addFramedArt(
  parent: THREE.Object3D,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rotY: number,
  artMat: THREE.Material,
  frameMat: THREE.Material,
  disposables: THREE.BufferGeometry[],
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  addBox(g, w + 0.14, h + 0.14, 0.06, 0, 0, 0, frameMat, disposables, false);
  const pGeo = new THREE.PlaneGeometry(w, h);
  disposables.push(pGeo);
  const p = new THREE.Mesh(pGeo, artMat);
  p.position.set(0, 0, 0.036);
  g.add(p);
  parent.add(g);
}

/** Braided oval floor mat (Sheet 2 #4, Sheet 3 #7, Sheet 4 #2) */
function addOvalMat(
  parent: THREE.Object3D,
  rx: number,
  rz: number,
  x: number,
  z: number,
  mat: THREE.Material,
  disposables: THREE.BufferGeometry[],
) {
  const geo = new THREE.CylinderGeometry(1, 1, 0.025, 22);
  disposables.push(geo);
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(rx, 1, rz);
  m.position.set(x, 0.015, z);
  m.receiveShadow = true;
  parent.add(m);
}

function addPottedPlant(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  scale: number,
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
  leafStyle: 'bushy' | 'tall' = 'bushy',
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const potPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.18 * scale, 0),
    new THREE.Vector2(0.24 * scale, 0.34 * scale),
    new THREE.Vector2(0.26 * scale, 0.38 * scale),
    new THREE.Vector2(0.26 * scale, 0.44 * scale),
    new THREE.Vector2(0.21 * scale, 0.44 * scale),
    new THREE.Vector2(0.2 * scale, 0.36 * scale),
  ];
  const potGeo = new THREE.LatheGeometry(potPts, 14);
  const soilGeo = new THREE.CylinderGeometry(0.21 * scale, 0.2 * scale, 0.04 * scale, 12);
  disposables.push(potGeo, soilGeo);

  const pot = new THREE.Mesh(potGeo, fm.terracotta);
  pot.castShadow = true;
  pot.receiveShadow = true;
  const soil = new THREE.Mesh(soilGeo, fm.soilDark);
  soil.position.y = 0.37 * scale;
  g.add(pot, soil);

  const leafCount = leafStyle === 'tall' ? 7 : 10;
  const leafGeo =
    leafStyle === 'tall'
      ? new THREE.ConeGeometry(0.065 * scale, 0.72 * scale, 4)
      : new THREE.SphereGeometry(0.14 * scale, 7, 6);
  disposables.push(leafGeo);

  for (let i = 0; i < leafCount; i++) {
    const a = (i / leafCount) * Math.PI * 2 + (i % 2) * 0.3;
    const mat = i % 2 === 0 ? fm.foliageGreen : fm.foliageLight;
    const leaf = new THREE.Mesh(leafGeo, mat);
    if (leafStyle === 'tall') {
      leaf.scale.set(1, 1, 0.28);
      leaf.position.set(
        Math.cos(a) * 0.08 * scale,
        0.65 * scale + (i % 3) * 0.08 * scale,
        Math.sin(a) * 0.08 * scale,
      );
      leaf.rotation.set(Math.sin(a) * 0.18, a, -Math.cos(a) * 0.18);
    } else {
      leaf.scale.set(1.1, 0.32, 0.65);
      leaf.position.set(
        Math.cos(a) * 0.18 * scale,
        0.48 * scale + (i % 3) * 0.12 * scale,
        Math.sin(a) * 0.18 * scale,
      );
      leaf.rotation.set(0.35, a, 0.22);
    }
    leaf.castShadow = true;
    g.add(leaf);
  }

  parent.add(g);
}

/** 1. Bedroom A: Master Bed (Honey-Teak Box Bed + Maroon White-Scroll Damask + Rose Fleece Blanket, Sheet 3 #7, Sheet 4 #1–2) */
function buildMasterBed(fm: FurnitureMaterialLab, disposables: THREE.BufferGeometry[]): THREE.Group {
  const g = new THREE.Group();
  g.name = 'master_bed_maroon_damask';
  const w = 7.0; // X length (headboard West -> foot East)
  const d = 6.0; // Z width

  // Honey-teak solid box-bed plinth (matches Sheet 3 #7 & Sheet 4 #1!)
  addBox(g, w, 1.08, d, 0, 0.56, 0, fm.honeyTeak, disposables);
  addBox(g, w + 0.1, 0.1, d + 0.1, 0, 1.12, 0, fm.warmOak, disposables);

  // Carved Arched Honey-Teak West Headboard via ExtrudeGeometry
  const hbShape = new THREE.Shape();
  const halfD = d * 0.5 + 0.06;
  hbShape.moveTo(-halfD, 0);
  hbShape.lineTo(-halfD, 2.35);
  hbShape.quadraticCurveTo(-halfD * 0.45, 3.15, 0, 3.55);
  hbShape.quadraticCurveTo(halfD * 0.45, 3.15, halfD, 2.35);
  hbShape.lineTo(halfD, 0);
  hbShape.closePath();

  const hbGeo = new THREE.ExtrudeGeometry(hbShape, {
    depth: 0.2,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 24,
  });
  hbGeo.rotateY(Math.PI / 2);
  disposables.push(hbGeo);
  const hbMesh = new THREE.Mesh(hbGeo, fm.honeyTeak);
  hbMesh.position.set(-w * 0.5, 0, 0);
  hbMesh.castShadow = true;
  hbMesh.receiveShadow = true;
  g.add(hbMesh);

  // Low footboard trim at East end
  addBox(g, 0.16, 1.48, d + 0.08, w * 0.5 - 0.08, 0.74, 0, fm.honeyTeak, disposables);

  // Plush mattress dressed in deep maroon damask with ornate white scrollwork
  addBox(g, w - 0.3, 0.68, d - 0.22, 0.04, 1.48, 0, fm.maroonDamask, disposables);

  // Folded dusty-rose floral fleece blanket resting on East foot third (Sheet 4 #2)
  addBox(g, 2.1, 0.22, 2.8, w * 0.24, 1.92, -0.35, fm.roseFleeceBlanket, disposables);
  addBox(g, 1.75, 0.14, 2.35, w * 0.26, 2.08, -0.25, fm.roseFleeceBlanket, disposables);

  // Stacked sleeping pillows along West headboard (Sheet 4 #1)
  const pillowGeo = new THREE.BoxGeometry(1.15, 0.3, 1.85);
  disposables.push(pillowGeo);
  for (const [pz, mat] of [
    [-1.45, fm.roseFleeceBlanket],
    [1.45, fm.pillowWhite],
  ] as const) {
    const p = new THREE.Mesh(pillowGeo, mat);
    p.position.set(-w * 0.34, 1.96, pz);
    p.rotation.z = -0.15;
    p.castShadow = true;
    p.receiveShadow = true;
    g.add(p);
  }
  const topPillow = new THREE.Mesh(pillowGeo, fm.peachFloral);
  topPillow.position.set(-w * 0.32, 2.26, -1.42);
  topPillow.rotation.set(0.06, 0.1, -0.14);
  topPillow.castShadow = true;
  g.add(topPillow);

  g.position.set(w * 0.5 + 0.14, 0, S(5.8));
  return g;
}

/** 2. Bedroom A: Wooden Shelf & Potted Plants + Balcony 1 Lush Potted Plants (Sheet 4 #2–3) */
function buildWoodenPlantShelf(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'wooden_shelf_potted_plants';
  const w = 2.6;
  const d = 1.6;
  const h = 4.2;

  for (const px of [-w * 0.46, w * 0.46]) {
    for (const pz of [-d * 0.44, d * 0.44]) {
      addBox(g, 0.11, h, 0.11, px, h * 0.5, pz, fm.warmOak, disposables);
    }
  }
  for (const sy of [0.35, 1.55, 2.75, 3.95]) {
    addBox(g, w, 0.08, d, 0, sy, 0, fm.warmOak, disposables);
  }

  addPottedPlant(g, -0.75, 4.0, 0.05, 0.95, fm, disposables, 'bushy');
  addPottedPlant(g, 0.05, 4.0, -0.1, 1.1, fm, disposables, 'tall');
  addPottedPlant(g, 0.82, 4.0, 0.1, 0.85, fm, disposables, 'bushy');
  // Floor potted plants beside shelf matching Sheet 4 #2
  addPottedPlant(g, -1.65, 0, 0.65, 1.35, fm, disposables, 'tall');
  addPottedPlant(g, -1.15, 0, 1.25, 1.05, fm, disposables, 'bushy');

  for (let b = 0; b < 5; b++) {
    addBox(g, 0.14, 0.72 + (b % 3) * 0.08, 0.58, 0.22 + b * 0.16, 3.16, 0, fm.bookColors[b], disposables);
  }
  addBox(g, 1.05, 0.65, 1.05, -0.52, 1.92, 0, fm.crateBeige, disposables);
  addBox(g, 1.05, 0.65, 1.05, 0.58, 0.72, 0, fm.crateBeige, disposables);

  g.position.set(S(10.5), 0, d * 0.5 + 0.14);
  return g;
}

/** 3. Bedroom A: Dark 5-Shelf Bookcase with top potted plant (Sheet 3 #8) */
function buildDarkBookcase(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'dark_5_shelf_bookcase';
  const w = 1.1;
  const d = 2.6;
  const h = 4.0;

  addBox(g, 0.06, h, d, w * 0.5 - 0.03, h * 0.5, 0, fm.darkWalnut, disposables);
  addBox(g, w, h, 0.09, 0, h * 0.5, -d * 0.5 + 0.045, fm.darkWalnut, disposables);
  addBox(g, w, h, 0.09, 0, h * 0.5, d * 0.5 - 0.045, fm.darkWalnut, disposables);

  for (let i = 0; i <= 5; i++) {
    const sy = 0.08 + (i * (h - 0.16)) / 5;
    addBox(g, w, 0.07, d, 0, sy, 0, fm.darkWalnut, disposables);
    if (i < 5) {
      let zCursor = -d * 0.42;
      let idx = i * 3;
      while (zCursor < d * 0.36) {
        const bw = 0.1 + ((idx * 7) % 5) * 0.025;
        const bh = 0.48 + ((idx * 13) % 4) * 0.055;
        addBox(
          g,
          0.62,
          bh,
          bw,
          0.08,
          sy + 0.035 + bh * 0.5,
          zCursor + bw * 0.5,
          fm.bookColors[idx % fm.bookColors.length],
          disposables,
        );
        zCursor += bw + 0.02;
        idx++;
      }
    }
  }
  // Small potted plant perched on top of bookcase & terracotta pot at base (Sheet 3 #8)
  addPottedPlant(g, 0, h + 0.02, 0.72, 0.72, fm, disposables, 'tall');
  addPottedPlant(g, -0.78, 0, 1.05, 0.8, fm, disposables, 'bushy');

  g.position.set(S(12.5) - w * 0.5 - 0.14, 0, S(9.6));
  return g;
}

/** 4. Bedroom A: Low Table Draped in Blue Daisy Cloth + Teal Rice Cooker (Sheet 3 #8) */
function buildLowTableRiceCooker(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'low_table_teal_rice_cooker';
  const w = 3.2;
  const d = 1.6;
  const h = 2.0;

  for (const lx of [-w * 0.45, w * 0.45]) {
    for (const lz of [-d * 0.42, d * 0.42]) {
      addBox(g, 0.12, h - 0.08, 0.12, lx, (h - 0.08) * 0.5, lz, fm.carvedTeak, disposables);
    }
  }
  // Vivid royal-blue & white daisy draped tablecloth matching Sheet 3 #8!
  addBox(g, w + 0.08, 0.1, d + 0.08, 0, h - 0.05, 0, fm.blueFloralCloth, disposables);
  addBox(g, w + 0.1, 0.52, 0.04, 0, h - 0.3, -d * 0.5 - 0.03, fm.blueFloralCloth, disposables);
  addBox(g, w + 0.1, 0.52, 0.04, 0, h - 0.3, d * 0.5 + 0.03, fm.blueFloralCloth, disposables);
  addBox(g, 0.04, 0.52, d + 0.1, -w * 0.5 - 0.03, h - 0.3, 0, fm.blueFloralCloth, disposables);
  addBox(g, 0.04, 0.52, d + 0.1, w * 0.5 + 0.03, h - 0.3, 0, fm.blueFloralCloth, disposables);

  // Detailed Metallic Teal Electric Rice Cooker (Sheet 3 #8)
  const rcX = -0.58;
  const rcBaseY = h;
  const bodyGeo = new THREE.CylinderGeometry(0.46, 0.44, 0.62, 22);
  const lidGeo = new THREE.CylinderGeometry(0.38, 0.47, 0.15, 22);
  const handleGeo = new THREE.BoxGeometry(0.24, 0.06, 0.08);
  const panelGeo = new THREE.BoxGeometry(0.24, 0.18, 0.05);
  disposables.push(bodyGeo, lidGeo, handleGeo, panelGeo);

  const rcBody = new THREE.Mesh(bodyGeo, fm.tealMetal);
  rcBody.position.set(rcX, rcBaseY + 0.32, 0);
  rcBody.castShadow = true;
  const rcLid = new THREE.Mesh(lidGeo, fm.brushedSteel);
  rcLid.position.set(rcX, rcBaseY + 0.68, 0);
  const rcKnob = new THREE.Mesh(handleGeo, fm.pcBlackMatte);
  rcKnob.position.set(rcX, rcBaseY + 0.78, 0);
  const rcPanel = new THREE.Mesh(panelGeo, fm.pcBlackMatte);
  rcPanel.position.set(rcX, rcBaseY + 0.25, -0.44);
  g.add(rcBody, rcLid, rcKnob, rcPanel);

  // Electric kettle & ceramic mug beside rice cooker
  const kettleGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.52, 16);
  const mugGeo = new THREE.CylinderGeometry(0.1, 0.09, 0.24, 12);
  disposables.push(kettleGeo, mugGeo);
  const kettle = new THREE.Mesh(kettleGeo, fm.brushedSteel);
  kettle.position.set(0.62, h + 0.28, -0.08);
  kettle.castShadow = true;
  const mug = new THREE.Mesh(mugGeo, fm.porcelainWhite);
  mug.position.set(1.04, h + 0.14, 0.14);
  g.add(kettle, mug);

  g.position.set(S(9.4), 0, S(11.3) - d * 0.5 - 0.14);
  return g;
}

/** 12. Bedroom B: Arched-Mirror Dresser */
function buildArchedMirrorDresser(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'arched_mirror_dresser';
  const w = 1.5;
  const d = 2.6;

  addBox(g, w, 2.45, d, 0, 1.3, 0, fm.mahoganyBed, disposables);
  addBox(g, w + 0.12, 0.09, d + 0.14, 0.03, 2.56, 0, fm.mahoganyBed, disposables);

  for (let i = 0; i < 3; i++) {
    const dy = 0.55 + i * 0.74;
    addBox(g, 0.06, 0.62, d - 0.26, w * 0.5 + 0.02, dy, 0, fm.carvedTeak, disposables);
    for (const pz of [-0.55, 0.55]) {
      addBox(g, 0.06, 0.05, 0.26, w * 0.5 + 0.07, dy, pz, fm.brass, disposables);
    }
  }

  const archW = d * 0.76;
  const archR = archW * 0.5;
  const straightH = 1.85;
  const frameShape = new THREE.Shape();
  frameShape.moveTo(-archR, 0);
  frameShape.lineTo(-archR, straightH);
  frameShape.absarc(0, straightH, archR, Math.PI, 0, true);
  frameShape.lineTo(archR, 0);
  frameShape.closePath();

  const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 20,
  });
  frameGeo.rotateY(Math.PI / 2);
  disposables.push(frameGeo);

  const frameMesh = new THREE.Mesh(frameGeo, fm.mahoganyBed);
  frameMesh.position.set(-w * 0.5 + 0.08, 2.6, 0);
  frameMesh.castShadow = true;
  g.add(frameMesh);

  const innerR = archR - 0.16;
  const mirrorShape = new THREE.Shape();
  mirrorShape.moveTo(-innerR, 0.14);
  mirrorShape.lineTo(-innerR, straightH);
  mirrorShape.absarc(0, straightH, innerR, Math.PI, 0, true);
  mirrorShape.lineTo(innerR, 0.14);
  mirrorShape.closePath();

  const mirrorGeo = new THREE.ShapeGeometry(mirrorShape, 20);
  mirrorGeo.rotateY(Math.PI / 2);
  disposables.push(mirrorGeo);
  const mirrorPane = new THREE.Mesh(mirrorGeo, fm.mirrorGlass);
  mirrorPane.position.set(-w * 0.5 + 0.24, 2.6, 0);
  g.add(mirrorPane);

  const bottleGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.34, 10);
  disposables.push(bottleGeo);
  const b1 = new THREE.Mesh(bottleGeo, fm.tealMetal);
  b1.position.set(0.22, 2.78, -0.78);
  const b2 = new THREE.Mesh(bottleGeo, fm.pinkRack);
  b2.position.set(0.18, 2.74, -0.52);
  b2.scale.set(0.85, 0.78, 0.85);
  addBox(g, 0.42, 0.18, 0.55, 0.18, 2.7, 0.68, fm.warmOak, disposables);
  g.add(b1, b2);

  g.position.set(S(8.8) + w * 0.5 + 0.14, 0, S(13.2));
  return g;
}

/** 13. Bedroom B: Warm Wooden PC Desk + White Glass RGB Tower + Glowing Monitor + Mustard Ruched Chair (Sheet 3 #2–3) */
function buildPcDeskStation(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): { group: THREE.Group; glowPos: THREE.Vector3 } {
  const g = new THREE.Group();
  g.name = 'pc_desk_white_glass_tower_monitor';
  const w = 2.15;
  const d = 3.7;
  const h = 2.52;

  // Classic warm walnut wooden computer desk with side storage pedestal & keyboard tray (Sheet 3 #3!)
  addBox(g, w, 0.1, d, 0, h - 0.05, 0, fm.deskWalnut, disposables);
  // Left (North) panel leg & Right (South) drawer/cabinet pedestal
  addBox(g, w - 0.12, h - 0.1, 0.1, 0, (h - 0.1) * 0.5, -d * 0.5 + 0.08, fm.deskWalnut, disposables);
  addBox(g, w - 0.14, h - 0.1, 1.15, -0.02, (h - 0.1) * 0.5, d * 0.5 - 0.62, fm.deskWalnut, disposables);
  // Drawer fronts & modesty back panel
  addBox(g, 0.06, 0.58, 1.02, w * 0.45, h - 0.5, d * 0.5 - 0.62, fm.carvedTeak, disposables);
  addBox(g, 0.06, 1.55, 1.02, w * 0.45, 0.9, d * 0.5 - 0.62, fm.carvedTeak, disposables);
  addBox(g, 0.08, h * 0.65, d - 0.2, -w * 0.44, h * 0.62, 0, fm.deskWalnut, disposables);

  // Pull-out keyboard tray slightly extended East (+X)
  addBox(g, 0.95, 0.06, 1.85, 0.36, h - 0.34, -0.45, fm.deskWalnut, disposables);
  addBox(g, 0.44, 0.05, 1.18, 0.42, h - 0.28, -0.48, fm.pcBlackMatte, disposables);
  addBox(g, 0.36, 0.02, 1.1, 0.42, h - 0.25, -0.48, fm.rgbCyan, disposables, false);
  addBox(g, 0.28, 0.07, 0.18, 0.42, h - 0.28, 0.32, fm.pcCaseWhite, disposables);

  // Glowing Widescreen Monitor (facing East/+X toward user)
  const monX = -0.44;
  const monZ = -0.52;
  addBox(g, 0.42, 0.04, 0.72, monX, h + 0.02, monZ, fm.pcBlackMatte, disposables);
  addBox(g, 0.08, 0.65, 0.14, monX - 0.08, h + 0.35, monZ, fm.pcBlackMatte, disposables);
  addBox(g, 0.08, 1.15, 1.92, monX + 0.02, h + 1.06, monZ, fm.pcBlackMatte, disposables);
  const screenGeo = new THREE.PlaneGeometry(1.82, 1.04);
  disposables.push(screenGeo);
  const screenMesh = new THREE.Mesh(screenGeo, fm.pcScreen);
  screenMesh.rotation.y = Math.PI / 2;
  screenMesh.position.set(monX + 0.068, h + 1.06, monZ);
  g.add(screenMesh);

  // Gaming headset & notebook resting on desk (Sheet 3 #3)
  const hsGeo = new THREE.TorusGeometry(0.18, 0.035, 8, 16, Math.PI);
  disposables.push(hsGeo);
  const hs = new THREE.Mesh(hsGeo, fm.pcBlackMatte);
  hs.rotation.x = Math.PI / 2;
  hs.position.set(0.32, h + 0.05, 0.25);
  g.add(hs);
  addBox(g, 0.65, 0.07, 0.82, 0.38, h + 0.04, 1.28, fm.pillowWhite, disposables);
  addBox(g, 0.22, 0.03, 0.4, 0.4, h + 0.09, 1.28, fm.pcBlackMatte, disposables);

  // White Tempered Glass Compact PC Tower perched right beside monitor (North-back corner, Sheet 3 #3!)
  const tcX = -0.14;
  const tcZ = -1.32;
  const tcW = 1.38;
  const tcH = 1.38;
  const tcD = 0.74;
  addBox(g, tcW, 0.07, tcD, tcX, h + 0.04, tcZ, fm.pcCaseWhite, disposables);
  addBox(g, tcW, 0.07, tcD, tcX, h + tcH - 0.035, tcZ, fm.pcCaseWhite, disposables);
  addBox(g, 0.07, tcH, tcD, tcX - tcW * 0.5 + 0.035, h + tcH * 0.5, tcZ, fm.pcCaseWhite, disposables);
  addBox(g, 0.07, tcH, tcD, tcX + tcW * 0.5 - 0.035, h + tcH * 0.5, tcZ, fm.pcCaseWhite, disposables);
  addBox(g, tcW, tcH, 0.05, tcX, h + tcH * 0.5, tcZ - tcD * 0.5 + 0.025, fm.pcCaseWhite, disposables);

  // Interior dark motherboard, GPU with RGB violet bar & 3 glowing cyan/violet fans
  addBox(g, tcW - 0.2, tcH - 0.2, 0.05, tcX, h + tcH * 0.5, tcZ - tcD * 0.34, fm.pcBlackMatte, disposables, false);
  addBox(g, 0.82, 0.12, 0.34, tcX - 0.05, h + 0.6, tcZ - 0.05, fm.pcBlackMatte, disposables, false);
  addBox(g, 0.78, 0.04, 0.04, tcX - 0.05, h + 0.6, tcZ + 0.14, fm.rgbViolet, disposables, false);
  addBox(g, 0.05, 0.26, 0.04, tcX - 0.22, h + 0.92, tcZ - 0.16, fm.rgbCyan, disposables, false);

  const fanRingGeo = new THREE.TorusGeometry(0.14, 0.024, 8, 16);
  disposables.push(fanRingGeo);
  for (let f = 0; f < 3; f++) {
    const fan = new THREE.Mesh(fanRingGeo, f === 1 ? fm.rgbViolet : fm.rgbCyan);
    fan.rotation.y = Math.PI / 2;
    fan.position.set(tcX + tcW * 0.42, h + 0.3 + f * 0.36, tcZ);
    g.add(fan);
  }

  // Clear tempered glass side panel facing South (+Z) toward room center
  const tgGeo = new THREE.PlaneGeometry(tcW - 0.1, tcH - 0.1);
  disposables.push(tgGeo);
  const tgMesh = new THREE.Mesh(tgGeo, fm.pcTemperedGlass);
  tgMesh.position.set(tcX, h + tcH * 0.5, tcZ + tcD * 0.5 - 0.02);
  g.add(tgMesh);

  // Mustard-Ochre Ruched Skirted Chair matching real photo Sheet 3 #2–3!
  const chX = 1.65;
  const chZ = -0.35;
  addBox(g, 1.55, 1.48, 1.5, chX, 0.75, chZ, fm.orangeRuchedFabric, disposables);
  addBox(g, 1.46, 0.2, 1.42, chX, 1.54, chZ, fm.orangeRuchedFabric, disposables);
  addBox(g, 0.22, 1.68, 1.46, chX + 0.68, 2.38, chZ, fm.orangeRuchedFabric, disposables);

  const worldX = S(8.8) + w * 0.5 + 0.14;
  const worldZ = S(16.2);
  g.position.set(worldX, 0, worldZ);

  const glowPos = new THREE.Vector3(worldX + 0.45, h + 1.25, worldZ - 0.6);
  return { group: g, glowPos };
}

/** 14. Bedroom B: Tartan Plaid Bed + Striped Blanket + Gathered Hot-Pink Mosquito Net (Sheet 3 #4) */
function buildPlaidBedWithNet(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'plaid_bed_pink_mosquito_net';
  const w = 4.5;
  const d = 6.8;

  for (const lx of [-w * 0.46, w * 0.46]) {
    for (const lz of [-d * 0.47, d * 0.47]) {
      addBox(g, 0.2, 0.65, 0.2, lx, 0.325, lz, fm.carvedTeak, disposables);
    }
  }
  addBox(g, w, 0.52, d, 0, 0.84, 0, fm.carvedTeak, disposables);
  addBox(g, w + 0.12, 3.1, 0.18, 0, 1.55, -d * 0.5 + 0.09, fm.carvedTeak, disposables);
  addBox(g, w + 0.08, 1.55, 0.16, 0, 0.78, d * 0.5 - 0.08, fm.carvedTeak, disposables);

  // Mattress dressed in red/navy/green tartan plaid
  addBox(g, w - 0.24, 0.68, d - 0.32, 0, 1.44, 0.02, fm.plaidSheet, disposables);

  // Dark patterned pillow at North headboard (Sheet 3 #4)
  const pGeo = new THREE.BoxGeometry(1.85, 0.3, 1.15);
  disposables.push(pGeo);
  const p = new THREE.Mesh(pGeo, fm.pillowDarkPattern);
  p.position.set(-0.35, 1.9, -d * 0.36);
  p.rotation.x = 0.14;
  p.castShadow = true;
  g.add(p);

  // Folded bold black-and-white horizontal striped blanket at South foot (Sheet 3 #4!)
  addBox(g, w - 0.55, 0.34, 2.05, 0.05, 1.94, d * 0.26, fm.stripedBlanket, disposables);

  // Dramatically Gathered Hot-Pink Mosquito Net tied up to North-East corner (matching Sheet 3 #4!)
  const netPts = [
    new THREE.Vector2(0.06, 0.0),
    new THREE.Vector2(0.18, 0.8),
    new THREE.Vector2(0.45, 2.0),
    new THREE.Vector2(0.88, 3.2),
    new THREE.Vector2(1.05, 3.9),
    new THREE.Vector2(0.65, 4.3),
    new THREE.Vector2(0.0, 4.35),
  ];
  const gatheredGeo = new THREE.LatheGeometry(netPts, 18);
  // Invert vertically so wide billowy base rests on the bed and narrow knot ties high at NE wall!
  gatheredGeo.rotateX(Math.PI);
  disposables.push(gatheredGeo);
  const gatheredNet = new THREE.Mesh(gatheredGeo, fm.pinkMosquitoNet);
  gatheredNet.position.set(w * 0.28, 6.25, -d * 0.22);
  gatheredNet.rotation.z = 0.12;
  gatheredNet.rotation.x = -0.08;
  g.add(gatheredNet);

  // Secondary billowing pink fabric fold resting on the East edge of the bed
  const puffGeo = new THREE.SphereGeometry(0.72, 12, 10);
  disposables.push(puffGeo);
  const puff = new THREE.Mesh(puffGeo, fm.pinkMosquitoNet);
  puff.scale.set(0.85, 0.52, 1.45);
  puff.position.set(w * 0.26, 2.05, -d * 0.14);
  g.add(puff);

  g.position.set(S(17.2) - w * 0.5 - 0.2, 0, S(12.25) + d * 0.5 + 0.22);
  return g;
}

/** 15. Bedroom B: SE Shoe Rack with sculpted shoes */
function buildShoeRack(fm: FurnitureMaterialLab, disposables: THREE.BufferGeometry[]): THREE.Group {
  const g = new THREE.Group();
  g.name = 'se_shoe_rack';
  const w = 2.8;
  const d = 1.1;
  const h = 2.2;

  for (const lx of [-w * 0.47, w * 0.47]) {
    for (const lz of [-d * 0.44, d * 0.44]) {
      addBox(g, 0.08, h, 0.08, lx, h * 0.5, lz, fm.darkWalnut, disposables);
    }
  }
  const tiers = [0.25, 0.92, 1.58, 2.16];
  for (const ty of tiers) {
    addBox(g, w, 0.06, d, 0, ty, 0, fm.warmOak, disposables);
  }

  const shoeMats = [fm.pcCaseWhite, fm.pcBlackMatte, fm.blueRack, fm.carvedTeak, fm.redPlastic];
  for (let t = 0; t < 3; t++) {
    for (let p = 0; p < 3; p++) {
      const mat = shoeMats[(t * 3 + p) % shoeMats.length];
      const baseX = -0.82 + p * 0.82;
      for (const s of [-0.14, 0.14]) {
        addBox(g, 0.22, 0.18, 0.68, baseX + s, tiers[t] + 0.12, 0.04, mat, disposables);
        addBox(g, 0.23, 0.05, 0.7, baseX + s, tiers[t] + 0.045, 0.04, fm.pillowWhite, disposables);
      }
    }
  }

  g.position.set(S(15.2), 0, S(21.8) - d * 0.5 - 0.14);
  return g;
}

/** 26. Bedroom C: Blue Portable Fabric Wardrobe (Sheet 2 #4) */
function buildBlueFabricWardrobe(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'blue_portable_fabric_wardrobe';
  const w = 3.6;
  const d = 1.8;
  const h = 5.6;

  addBox(g, w, h - 0.12, d, 0, (h - 0.12) * 0.5 + 0.12, 0, fm.blueWardrobeFabric, disposables);
  for (const lx of [-w * 0.46, 0, w * 0.46]) {
    for (const lz of [-d * 0.44, d * 0.44]) {
      addBox(g, 0.07, 0.14, 0.07, lx, 0.07, lz, fm.pcBlackMatte, disposables);
    }
  }
  for (const zx of [-w * 0.17, w * 0.17]) {
    addBox(g, 0.04, h - 0.3, 0.03, zx, h * 0.5, d * 0.5 + 0.015, fm.pcBlackMatte, disposables, false);
    addBox(g, 0.06, 0.14, 0.05, zx, 3.2, d * 0.5 + 0.03, fm.chrome, disposables, false);
  }
  addBox(g, w + 0.04, 0.22, 0.08, 0, h - 0.24, d * 0.5 + 0.03, fm.blueRack, disposables);

  g.position.set(S(12.6), 0, S(33.6) + d * 0.5 + 0.14);
  return g;
}

/** 27. Bedroom C: Peach-Floral Double Bed with Curved Headboard, Purple Blanket & Draped Sheer Scarf (Sheet 2 #3–5) */
function buildFloralCurvedBed(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'floral_double_bed_curved_headboard';
  const w = 6.8;
  const d = 5.4;

  for (const lx of [-w * 0.46, w * 0.46]) {
    for (const lz of [-d * 0.46, d * 0.46]) {
      addBox(g, 0.2, 0.64, 0.2, lx, 0.32, lz, fm.mahoganyBed, disposables);
    }
  }
  addBox(g, w, 0.54, d, 0, 0.84, 0, fm.mahoganyBed, disposables);

  const hbShape = new THREE.Shape();
  const halfD = d * 0.5 + 0.08;
  hbShape.moveTo(-halfD, 0);
  hbShape.lineTo(-halfD, 2.35);
  hbShape.quadraticCurveTo(0, 3.85, halfD, 2.35);
  hbShape.lineTo(halfD, 0);
  hbShape.closePath();

  const hbGeo = new THREE.ExtrudeGeometry(hbShape, {
    depth: 0.2,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 24,
  });
  hbGeo.rotateY(Math.PI / 2);
  disposables.push(hbGeo);

  const hbMesh = new THREE.Mesh(hbGeo, fm.mahoganyBed);
  hbMesh.position.set(w * 0.5 - 0.22, 0, 0);
  hbMesh.castShadow = true;
  hbMesh.receiveShadow = true;
  g.add(hbMesh);

  addBox(g, 0.18, 1.55, d + 0.08, -w * 0.5 + 0.09, 0.78, 0, fm.mahoganyBed, disposables);

  // Exact warm peach-pink floral bedsheet + deep plum-purple folded blanket (Sheet 2 #3–5!)
  addBox(g, w - 0.34, 0.7, d - 0.24, -0.02, 1.44, 0, fm.peachFloral, disposables);
  addBox(g, 1.95, 0.2, d - 0.35, -w * 0.26, 1.88, 0.1, fm.purpleBlanket, disposables);

  const pGeo = new THREE.BoxGeometry(1.12, 0.3, 1.85);
  disposables.push(pGeo);
  for (const pz of [-1.25, 1.25]) {
    const p = new THREE.Mesh(pGeo, fm.pillowWhite);
    p.position.set(w * 0.34, 1.92, pz);
    p.rotation.z = 0.16;
    p.castShadow = true;
    g.add(p);
  }

  // Translucent apricot-orange sheer scarf/net draped across the curved headboard (Sheet 2 #4!)
  const drapeGeo = new THREE.SphereGeometry(1.15, 14, 10);
  disposables.push(drapeGeo);
  const drape = new THREE.Mesh(drapeGeo, fm.peachNet);
  drape.scale.set(0.45, 0.65, 1.65);
  drape.position.set(w * 0.42, 3.25, -0.2);
  g.add(drape);

  g.position.set(S(17.2) - w * 0.5 - 0.14, 0, S(40.7));
  return g;
}

/** 28. Bedroom C: Dark 4-Drawer Chest with patterned runner (Sheet 2 #5–6) */
function buildDarkDrawerChest(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'dark_4_drawer_chest';
  const w = 1.7;
  const d = 3.4;
  const h = 3.5;

  addBox(g, w, h - 0.12, d, 0, (h - 0.12) * 0.5 + 0.06, 0, fm.darkWalnut, disposables);
  addBox(g, w + 0.12, 0.1, d + 0.14, 0.03, h - 0.04, 0, fm.darkWalnut, disposables);
  // Patterned cloth top runner (Sheet 2 #5–6)
  addBox(g, w - 0.08, 0.03, d - 0.16, 0.02, h + 0.02, 0, fm.maroonDamask, disposables, false);

  for (let i = 0; i < 4; i++) {
    const dy = 0.52 + i * 0.77;
    addBox(g, 0.07, 0.66, d - 0.24, w * 0.5 + 0.02, dy, 0, fm.carvedTeak, disposables);
    for (const pz of [-0.75, 0.75]) {
      addBox(g, 0.06, 0.05, 0.3, w * 0.5 + 0.07, dy, pz, fm.brass, disposables);
    }
  }

  const lampBaseGeo = new THREE.CylinderGeometry(0.16, 0.2, 0.38, 12);
  const shadeGeo = new THREE.CylinderGeometry(0.24, 0.38, 0.52, 16, 1, true);
  disposables.push(lampBaseGeo, shadeGeo);
  const lampBase = new THREE.Mesh(lampBaseGeo, fm.brass);
  lampBase.position.set(0.05, h + 0.22, -0.95);
  const shade = new THREE.Mesh(shadeGeo, fm.lampShade);
  shade.position.set(0.05, h + 0.64, -0.95);
  g.add(lampBase, shade);

  addBox(g, 0.62, 0.11, 0.85, 0.1, h + 0.08, 0.72, fm.bookColors[0], disposables);
  addBox(g, 0.55, 0.09, 0.76, 0.12, h + 0.18, 0.7, fm.bookColors[3], disposables);

  g.position.set(S(5.8) + w * 0.5 + 0.14, 0, S(39.4));
  return g;
}

/** 29. Bedroom C: Green 7Up Extra Fizz 1.75L Reference Bottle (exact 1.04 ft tall!) */
function buildSevenUpBottle(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'green_7up_175l_reference_bottle';

  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.145, 0.0),
    new THREE.Vector2(0.155, 0.08),
    new THREE.Vector2(0.155, 0.34),
    new THREE.Vector2(0.135, 0.48),
    new THREE.Vector2(0.155, 0.64),
    new THREE.Vector2(0.135, 0.78),
    new THREE.Vector2(0.052, 0.92),
    new THREE.Vector2(0.05, 0.98),
    new THREE.Vector2(0.0, 0.98),
  ];
  const bottleGeo = new THREE.LatheGeometry(pts, 24);
  const labelGeo = new THREE.CylinderGeometry(0.157, 0.157, 0.28, 24, 1, true);
  const capGeo = new THREE.CylinderGeometry(0.056, 0.056, 0.075, 16);
  disposables.push(bottleGeo, labelGeo, capGeo);

  const bottle = new THREE.Mesh(bottleGeo, fm.sevenUpPet);
  bottle.castShadow = true;
  const label = new THREE.Mesh(labelGeo, fm.sevenUpLabel);
  label.position.y = 0.24;
  const cap = new THREE.Mesh(capGeo, fm.sevenUpCap);
  cap.position.y = 1.002;

  g.add(bottle, label, cap);
  g.position.set(S(17.2) - 0.34, 0, S(35.8));
  return g;
}

/** Balcony 1 Lush Potted Plant Corner (Sheet 4 #3) */
function buildBalcony1Plants(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'balcony1_potted_plants';
  const balcY = -0.05;
  addPottedPlant(g, S(16.2), balcY, S(1.0), 1.2, fm, disposables, 'tall');
  addPottedPlant(g, S(14.5), balcY, S(0.9), 1.05, fm, disposables, 'bushy');
  addPottedPlant(g, S(16.2), balcY, S(3.8), 1.15, fm, disposables, 'bushy');
  addPottedPlant(g, S(15.2), balcY, S(4.1), 0.9, fm, disposables, 'tall');
  return g;
}

export function buildBedroomFurniture(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): { group: THREE.Group; pcGlowPos: THREE.Vector3 } {
  const group = new THREE.Group();
  group.name = 'bedrooms_furniture_group';

  // Bedroom A (4 blueprint items + real-photo mats, framed paintings & Balcony 1 plants)
  group.add(buildMasterBed(fm, disposables));
  group.add(buildWoodenPlantShelf(fm, disposables));
  group.add(buildDarkBookcase(fm, disposables));
  group.add(buildLowTableRiceCooker(fm, disposables));
  group.add(buildBalcony1Plants(fm, disposables));

  // Oval woven bedside mat & dark bath doormat in Bedroom A (Sheet 3 #7–8, Sheet 4 #2)
  addOvalMat(group, 1.05, 0.72, S(3.8), S(9.2), fm.ovalMat, disposables);
  addOvalMat(group, 0.95, 0.65, S(11.3), S(6.4), fm.darkDoormat, disposables);

  // Framed wall art in Bedroom A (Sheet 3 #8, Sheet 4 #1)
  addFramedArt(group, 1.25, 1.6, S(2.0), 5.9, S(0.0) + 0.05, 0, fm.wallArtMats[2], fm.darkWalnut, disposables);
  addFramedArt(group, 1.55, 1.15, S(12.5) - 0.14, 5.7, S(9.4), -Math.PI / 2, fm.wallArtMats[1], fm.darkWalnut, disposables);
  addFramedArt(group, 1.35, 1.05, S(12.5) - 0.14, 6.2, S(10.4), -Math.PI / 2, fm.wallArtMats[0], fm.darkWalnut, disposables);

  // Bedroom B (4 blueprint items + framed gallery wall art)
  group.add(buildArchedMirrorDresser(fm, disposables));
  const pc = buildPcDeskStation(fm, disposables);
  group.add(pc.group);
  group.add(buildPlaidBedWithNet(fm, disposables));
  group.add(buildShoeRack(fm, disposables));
  addFramedArt(group, 1.1, 1.35, S(13.2), 6.2, S(11.3) + 0.14, 0, fm.wallArtMats[0], fm.darkWalnut, disposables);
  addFramedArt(group, 0.72, 0.92, S(14.5), 5.6, S(11.3) + 0.14, 0, fm.wallArtMats[2], fm.darkWalnut, disposables);

  // Bedroom C (4 blueprint items + oval woven bedside mat)
  group.add(buildBlueFabricWardrobe(fm, disposables));
  group.add(buildFloralCurvedBed(fm, disposables));
  group.add(buildDarkDrawerChest(fm, disposables));
  group.add(buildSevenUpBottle(fm, disposables));
  addOvalMat(group, 1.05, 0.72, S(11.6), S(37.6), fm.ovalMat, disposables);

  return { group, pcGlowPos: pc.glowPos };
}
