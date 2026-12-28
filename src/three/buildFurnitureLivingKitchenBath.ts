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

/** Framed wall painting / calendar mounted cleanly on wall */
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

/** Sculpted traditional dark carved teak armchair or 3-seat sofa with crimson floral-brocade upholstery (Sheet 2 #8, Sheet 3 #5) */
function buildCarvedSeating(
  depthX: number,
  widthZ: number,
  seatCount: number,
  facingEast: boolean,
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  const dir = facingEast ? 1 : -1;

  // 4 carved turned dark-teak legs
  const legGeo = new THREE.CylinderGeometry(0.08, 0.06, 0.72, 10);
  disposables.push(legGeo);
  for (const lx of [-depthX * 0.42, depthX * 0.42]) {
    for (const lz of [-widthZ * 0.45, widthZ * 0.45]) {
      const leg = new THREE.Mesh(legGeo, fm.darkWalnut);
      leg.position.set(lx, 0.36, lz);
      leg.castShadow = true;
      g.add(leg);
    }
  }

  // Carved wood seat box apron
  addBox(g, depthX - 0.14, 0.34, widthZ - 0.12, 0, 0.85, 0, fm.carvedTeak, disposables);

  // Carved wooden side armrests with vertical balusters
  for (const side of [-1, 1]) {
    const az = side * (widthZ * 0.5 - 0.12);
    addBox(g, depthX - 0.1, 0.16, 0.22, 0, 2.02, az, fm.carvedTeak, disposables);
    addBox(g, 0.16, 1.15, 0.16, dir * (depthX * 0.42), 1.44, az, fm.carvedTeak, disposables);
    for (let sp = -1; sp <= 1; sp++) {
      addBox(g, 0.09, 1.0, 0.09, sp * 0.45, 1.48, az, fm.darkWalnut, disposables);
    }
  }

  // Sculpted carved wooden backrest frame & curved ornate crest rail
  const backX = -dir * (depthX * 0.5 - 0.12);
  addBox(g, 0.16, 2.25, widthZ - 0.08, backX, 1.98, 0, fm.carvedTeak, disposables);
  addBox(g, 0.22, 0.22, widthZ + 0.08, backX, 3.16, 0, fm.darkWalnut, disposables);
  // Central decorative carved crown motif
  addBox(g, 0.24, 0.36, widthZ * 0.28, backX, 3.32, 0, fm.darkWalnut, disposables);

  // Segmented plush crimson floral-brocade seat & backrest cushions
  const usableW = widthZ - 0.48;
  const cushionW = usableW / seatCount - 0.04;
  for (let i = 0; i < seatCount; i++) {
    const cz = -usableW * 0.5 + (i + 0.5) * (usableW / seatCount);
    addBox(g, depthX - 0.42, 0.44, cushionW, dir * 0.1, 1.24, cz, fm.sofaBrocade, disposables);
    const bc = addBox(
      g,
      0.38,
      1.35,
      cushionW,
      backX + dir * 0.26,
      2.12,
      cz,
      fm.sofaBrocade,
      disposables,
    );
    bc.rotation.z = dir * 0.12;
  }

  // Accent brocade & dark throw cushions (Sheet 2 #8)
  if (seatCount >= 3) {
    for (const [pz, mat] of [
      [-widthZ * 0.34, fm.pillowDarkPattern],
      [widthZ * 0.34, fm.throwPillowGold],
    ] as const) {
      const tp = addBox(g, 0.26, 0.82, 0.82, backX + dir * 0.52, 1.82, pz, mat, disposables);
      tp.rotation.set(0.15, dir * 0.25, dir * 0.18);
    }
  } else {
    const tp = addBox(g, 0.24, 0.72, 0.72, backX + dir * 0.52, 1.78, 0, fm.pillowDarkPattern, disposables);
    tp.rotation.z = dir * 0.2;
  }

  return g;
}

/** 10 & 17. Mustard-Ochre Ruched & Pleated Skirted Chair (Sheet 1 #4, Sheet 3 #1) */
function buildOrangeSkirtedChair(
  w: number,
  d: number,
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
  withDrapedTowel = false,
): THREE.Group {
  const g = new THREE.Group();
  // Ruched smocked pleated skirt + subtle ruffled flare at bottom hem
  addBox(g, w, 1.48, d, 0, 0.76, 0, fm.orangeRuchedFabric, disposables);
  addBox(g, w + 0.12, 0.28, d + 0.12, 0, 0.16, 0, fm.orangeRuchedFabric, disposables);
  for (const sx of [-w * 0.48, w * 0.48]) {
    for (const sz of [-d * 0.48, d * 0.48]) {
      addBox(g, 0.09, 1.44, 0.09, sx, 0.74, sz, fm.orangeRuchedFabric, disposables);
    }
  }
  // Upholstered seat & tall tapered ruched backrest
  addBox(g, w - 0.06, 0.2, d - 0.06, 0, 1.56, 0, fm.orangeRuchedFabric, disposables);
  addBox(g, 0.22, 1.65, d - 0.04, w * 0.5 - 0.11, 2.38, 0, fm.orangeRuchedFabric, disposables);

  // Draped green printed lungi/towel over dining chair backrest (exact detail from Sheet 1 #4!)
  if (withDrapedTowel) {
    addBox(g, 0.34, 0.18, d * 0.72, w * 0.5 - 0.1, 3.24, 0.05, fm.greenTowel, disposables);
    addBox(g, 0.1, 1.42, d * 0.65, w * 0.5 + 0.06, 2.55, 0.05, fm.greenTowel, disposables);
  }
  return g;
}

/** 8. Living Room: Blue Corner Rack (Sheet 3 #5) */
function buildBlueCornerRack(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'blue_corner_rack';
  const w = 1.2;
  const h = 3.8;

  const poleGeo = new THREE.CylinderGeometry(0.036, 0.036, h, 8);
  disposables.push(poleGeo);
  for (const [px, pz] of [
    [-w * 0.44, -w * 0.44],
    [w * 0.44, -w * 0.44],
    [-w * 0.44, w * 0.44],
    [w * 0.44, w * 0.44],
  ]) {
    const p = new THREE.Mesh(poleGeo, fm.blueRack);
    p.position.set(px, h * 0.5, pz);
    p.castShadow = true;
    g.add(p);
  }

  for (let t = 0; t < 4; t++) {
    const ty = 0.3 + t * 1.1;
    addBox(g, w, 0.07, w, 0, ty, 0, fm.blueRack, disposables);
    addBox(g, w, 0.14, 0.04, 0, ty + 0.09, -w * 0.48, fm.blueRack, disposables);
    addBox(g, 0.04, 0.14, w, -w * 0.48, ty + 0.09, 0, fm.blueRack, disposables);
  }
  addBox(g, 0.52, 0.26, 0.34, 0, 3.76, 0, fm.pillowWhite, disposables);
  addBox(g, 0.48, 0.42, 0.48, -0.1, 2.75, 0.1, fm.crateBeige, disposables);

  g.position.set(0.74, 0, S(21.0));
  return g;
}

/** 11. Living Room: Muted Taupe-Grey Woven Center Mat (Sheet 2 #8, Sheet 3 #5) */
function buildCenterWovenRug(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'center_woven_rug';
  const w = 3.2;
  const d = 4.4;

  const rugGeo = new THREE.BoxGeometry(w, 0.03, d);
  disposables.push(rugGeo);
  const rug = new THREE.Mesh(rugGeo, fm.wovenRug);
  rug.position.set(0, 0.018, 0);
  rug.receiveShadow = true;
  g.add(rug);

  addBox(g, w - 0.08, 0.015, 0.12, 0, 0.01, -d * 0.5 - 0.05, fm.pillowWhite, disposables, false);
  addBox(g, w - 0.08, 0.015, 0.12, 0, 0.01, d * 0.5 + 0.05, fm.pillowWhite, disposables, false);

  g.position.set(S(4.4), 0, S(16.8));
  return g;
}

/** 16. Dining Area: Dining Table Draped in Royal-Blue Daisy Cloth + Steel Pot, Pink-Lid Jug & 7Up (Sheet 1 #1, #4) */
function buildDiningTable(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'dining_table_blue_floral_cloth';
  const w = 2.8;
  const d = 4.2;
  const h = 2.5;

  for (const lx of [-w * 0.44, w * 0.44]) {
    for (const lz of [-d * 0.45, d * 0.45]) {
      addBox(g, 0.12, h - 0.1, 0.12, lx, (h - 0.1) * 0.5, lz, fm.castIron, disposables);
    }
  }
  // Royal-blue & white daisy vinyl cloth draped gracefully over table
  addBox(g, w + 0.12, 0.12, d + 0.12, 0, h - 0.04, 0, fm.blueFloralCloth, disposables);
  addBox(g, w + 0.14, 0.82, 0.05, 0, h - 0.44, -d * 0.5 - 0.04, fm.blueFloralCloth, disposables);
  addBox(g, w + 0.14, 0.82, 0.05, 0, h - 0.44, d * 0.5 + 0.04, fm.blueFloralCloth, disposables);
  addBox(g, 0.05, 0.82, d + 0.14, -w * 0.5 - 0.04, h - 0.44, 0, fm.blueFloralCloth, disposables);
  addBox(g, 0.05, 0.82, d + 0.14, w * 0.5 + 0.04, h - 0.44, 0, fm.blueFloralCloth, disposables);

  // Tabletop details from Sheet 1 #1 & #4: stainless pot, pink-lidded translucent water jug, & green 7Up bottle!
  const potGeo = new THREE.CylinderGeometry(0.46, 0.42, 0.52, 18);
  const potLidGeo = new THREE.CylinderGeometry(0.42, 0.47, 0.1, 18);
  const jugGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.68, 14);
  const jugLidGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.14, 14);
  const bottleGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.88, 16);
  const capGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.08, 12);
  disposables.push(potGeo, potLidGeo, jugGeo, jugLidGeo, bottleGeo, capGeo);

  const pot = new THREE.Mesh(potGeo, fm.brushedSteel);
  pot.position.set(-0.35, h + 0.28, 0.65);
  pot.castShadow = true;
  const potLid = new THREE.Mesh(potLidGeo, fm.brushedSteel);
  potLid.position.set(-0.35, h + 0.56, 0.65);

  const jug = new THREE.Mesh(jugGeo, fm.pcTemperedGlass);
  jug.position.set(0.32, h + 0.36, -0.58);
  const jugLid = new THREE.Mesh(jugLidGeo, fm.pinkRack);
  jugLid.position.set(0.32, h + 0.72, -0.58);

  const btl = new THREE.Mesh(bottleGeo, fm.sevenUpPet);
  btl.position.set(-0.18, h + 0.46, -0.25);
  const bCap = new THREE.Mesh(capGeo, fm.sevenUpCap);
  bCap.position.set(-0.18, h + 0.94, -0.25);

  g.add(pot, potLid, jug, jugLid, btl, bCap);

  g.position.set(S(-2.0) + w * 0.5 + 0.26, 0, S(25.2));
  return g;
}

/** 18. Dining Area: Pedestal Washbasin + Mosaic-Framed Mirror + Towel Ring (Sheet 1 #5) */
function buildPedestalWashbasin(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'pedestal_washbasin_mirror';

  const pedPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.46, 0.0),
    new THREE.Vector2(0.42, 0.24),
    new THREE.Vector2(0.3, 0.72),
    new THREE.Vector2(0.28, 1.95),
    new THREE.Vector2(0.38, 2.35),
    new THREE.Vector2(0.0, 2.35),
  ];
  const pedGeo = new THREE.LatheGeometry(pedPts, 20);
  disposables.push(pedGeo);
  const pedestal = new THREE.Mesh(pedGeo, fm.porcelainWhite);
  pedestal.position.set(0.1, 0, 0);
  pedestal.castShadow = true;
  pedestal.receiveShadow = true;
  g.add(pedestal);

  const bowlGeo = new THREE.CylinderGeometry(0.88, 0.58, 0.56, 22);
  disposables.push(bowlGeo);
  const bowl = new THREE.Mesh(bowlGeo, fm.porcelainWhite);
  bowl.scale.set(0.82, 1, 1.12);
  bowl.position.set(-0.08, 2.54, 0);
  bowl.castShadow = true;
  g.add(bowl);

  const drainGeo = new THREE.CylinderGeometry(0.62, 0.42, 0.04, 18);
  disposables.push(drainGeo);
  const drain = new THREE.Mesh(drainGeo, fm.concreteSlab);
  drain.scale.set(0.78, 1, 1.08);
  drain.position.set(-0.1, 2.82, 0);
  g.add(drain);

  const tapStemGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.42, 10);
  const tapSpoutGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.38, 10);
  disposables.push(tapStemGeo, tapSpoutGeo);
  const stem = new THREE.Mesh(tapStemGeo, fm.chrome);
  stem.position.set(0.42, 3.0, 0);
  const spout = new THREE.Mesh(tapSpoutGeo, fm.chrome);
  spout.rotation.z = Math.PI / 2.4;
  spout.position.set(0.24, 3.16, 0);
  g.add(stem, spout);

  const soapGeo = new THREE.CylinderGeometry(0.09, 0.1, 0.34, 10);
  disposables.push(soapGeo);
  const soap = new THREE.Mesh(soapGeo, fm.tealMetal);
  soap.position.set(0.36, 2.98, 0.56);
  g.add(soap);

  // Decorative beaded mosaic-framed rectangular mirror matching Sheet 1 #5!
  addBox(g, 0.09, 2.68, 2.1, 0.66, 5.25, 0, fm.mosaicMirrorFrame, disposables);
  const mGeo = new THREE.PlaneGeometry(1.78, 2.34);
  disposables.push(mGeo);
  const mirror = new THREE.Mesh(mGeo, fm.mirrorGlass);
  mirror.rotation.y = -Math.PI / 2;
  mirror.position.set(0.61, 5.25, 0);
  g.add(mirror);
  // Narrow glass toiletry shelf + small toothbrush cup
  addBox(g, 0.36, 0.05, 1.7, 0.48, 3.72, 0, fm.pcTemperedGlass, disposables, false);

  // Wall-mounted chrome towel ring & folded yellow-gold hand towel on North side of mirror (Sheet 1 #5)
  const ringGeo = new THREE.TorusGeometry(0.24, 0.024, 8, 18);
  disposables.push(ringGeo);
  const tRing = new THREE.Mesh(ringGeo, fm.chrome);
  tRing.rotation.y = Math.PI / 2;
  tRing.position.set(0.6, 4.95, -1.55);
  g.add(tRing);
  addBox(g, 0.14, 1.05, 0.32, 0.58, 4.32, -1.55, fm.throwPillowGold, disposables);

  g.position.set(S(10.5) - 0.84, 0, S(23.8));
  return g;
}

/** 19. Dining Area: Red Plastic Stool + Common Bath Oval Doormat (Sheet 2 #1, Sheet 4 #6) */
function buildRedPlasticStool(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'red_plastic_stool';
  addBox(g, 0.96, 0.09, 0.96, 0, 0.76, 0, fm.redPlastic, disposables);
  addBox(g, 0.22, 0.095, 0.09, 0, 0.76, 0, fm.pcBlackMatte, disposables, false);
  for (const [lx, lz] of [
    [-0.38, -0.38],
    [0.38, -0.38],
    [-0.38, 0.38],
    [0.38, 0.38],
  ]) {
    const leg = addBox(g, 0.11, 0.76, 0.11, lx, 0.38, lz, fm.redPlastic, disposables);
    leg.rotation.z = lx > 0 ? 0.08 : -0.08;
    leg.rotation.x = lz > 0 ? -0.08 : 0.08;
  }
  g.position.set(S(10.5) - 0.74, 0, S(30.0));
  return g;
}

/** 20 & 21. Kitchen: West Ceramic-Tiled Concrete Counter + Induction + Overhead Tiled Shelf (Sheet 1 #8) */
function buildKitchenWestZone(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'kitchen_west_counter_and_shelf';

  const cW = 1.75;
  const cD = 3.2;
  const cH = 2.7;
  const counterX = S(10.5) + cW * 0.5 + 0.12;
  const counterZ = S(24.3);

  // Built-in glossy white/cream tiled concrete piers & slab top (matching Sheet 1 #8!)
  addBox(g, cW, cH - 0.12, 0.22, counterX, (cH - 0.12) * 0.5, counterZ - cD * 0.5 + 0.11, fm.kitchenTileCounter, disposables);
  addBox(g, cW, cH - 0.12, 0.22, counterX, (cH - 0.12) * 0.5, counterZ + cD * 0.5 - 0.11, fm.kitchenTileCounter, disposables);
  addBox(g, cW - 0.12, 0.14, cD - 0.3, counterX, 1.28, counterZ, fm.kitchenTileCounter, disposables);
  addBox(g, cW + 0.08, 0.16, cD + 0.06, counterX + 0.03, cH - 0.07, counterZ, fm.kitchenTileCounter, disposables);

  // Black Glass Induction Cooktop + steel saucepan
  addBox(g, 1.05, 0.14, 1.25, counterX + 0.06, cH + 0.07, counterZ - 0.22, fm.inductionGlass, disposables);
  const ringGeo = new THREE.RingGeometry(0.24, 0.28, 20);
  disposables.push(ringGeo);
  const ring = new THREE.Mesh(ringGeo, fm.redPlastic);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(counterX + 0.06, cH + 0.145, counterZ - 0.22);
  g.add(ring);

  const panGeo = new THREE.CylinderGeometry(0.32, 0.28, 0.34, 16);
  disposables.push(panGeo);
  const pan = new THREE.Mesh(panGeo, fm.brushedSteel);
  pan.position.set(counterX + 0.06, cH + 0.31, counterZ - 0.22);
  pan.castShadow = true;
  addBox(g, 0.45, 0.04, 0.07, counterX + 0.48, cH + 0.42, counterZ - 0.22, fm.pcBlackMatte, disposables);
  g.add(pan);

  const potGeo = new THREE.CylinderGeometry(0.38, 0.36, 0.48, 14);
  disposables.push(potGeo);
  const p1 = new THREE.Mesh(potGeo, fm.brushedSteel);
  p1.position.set(counterX, 0.26, counterZ - 0.55);
  const p2 = new THREE.Mesh(potGeo, fm.brushedSteel);
  p2.position.set(counterX, 0.26, counterZ + 0.48);
  p2.scale.set(0.85, 0.78, 0.85);
  g.add(p1, p2);

  // 21. West Overhead Tiled Concrete Shelf (Y = 5.2 ft) packed with oil bottles & spice jars (Sheet 1 #8)
  const sW = 1.3;
  const sD = 3.8;
  const shelfX = S(10.5) + sW * 0.5 + 0.12;
  const shelfZ = S(24.0);
  addBox(g, sW, 0.34, sD, shelfX, 5.38, shelfZ, fm.kitchenTileCounter, disposables);

  const jarGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.46, 12);
  const oilGeo = new THREE.CylinderGeometry(0.16, 0.18, 0.78, 14);
  disposables.push(jarGeo, oilGeo);
  const jarMats = [fm.porcelainWhite, fm.throwPillowGold, fm.terracotta, fm.tealMetal, fm.brushedSteel];
  for (let j = 0; j < 7; j++) {
    const isOil = j < 2;
    const jar = new THREE.Mesh(isOil ? oilGeo : jarGeo, isOil ? fm.throwPillowGold : jarMats[j % jarMats.length]);
    jar.position.set(shelfX + 0.12, isOil ? 5.94 : 5.78, shelfZ - 1.45 + j * 0.48);
    jar.castShadow = true;
    g.add(jar);
  }

  return g;
}

/** 22. Kitchen: Pink 4-Tier Curved-Top Dish Rack with stacked plates & bowls (Sheet 1 #8) */
function buildPinkDishRack(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'pink_4_tier_dish_rack';
  const w = 2.0;
  const d = 1.1;
  const h = 3.8;

  for (const lx of [-w * 0.46, w * 0.46]) {
    for (const lz of [-d * 0.44, d * 0.44]) {
      addBox(g, 0.08, h, 0.08, lx, h * 0.5, lz, fm.pinkRack, disposables);
    }
  }
  // Signature curved pink arch top rails from Sheet 1 #8
  const archGeo = new THREE.TorusGeometry(d * 0.44, 0.04, 8, 16, Math.PI);
  disposables.push(archGeo);
  for (const lx of [-w * 0.46, w * 0.46]) {
    const arch = new THREE.Mesh(archGeo, fm.pinkRack);
    arch.rotation.y = Math.PI / 2;
    arch.position.set(lx, h, 0);
    g.add(arch);
  }

  const plateGeo = new THREE.CylinderGeometry(0.32, 0.24, 0.06, 14);
  const bowlGeo = new THREE.CylinderGeometry(0.24, 0.15, 0.18, 12);
  disposables.push(plateGeo, bowlGeo);

  for (let t = 0; t < 4; t++) {
    const ty = 0.32 + t * 1.08;
    addBox(g, w, 0.07, d, 0, ty, 0, fm.pinkRack, disposables);
    if (t === 1 || t === 2 || t === 3) {
      for (let s = 0; s < 4; s++) {
        const pl = new THREE.Mesh(plateGeo, fm.porcelainWhite);
        pl.position.set(-0.46, ty + 0.08 + s * 0.065, 0);
        g.add(pl);
      }
      for (let b = 0; b < 3; b++) {
        const bl = new THREE.Mesh(bowlGeo, t === 2 ? fm.redPlastic : fm.porcelainWhite);
        bl.position.set(0.42, ty + 0.12 + b * 0.12, 0);
        g.add(bl);
      }
    }
  }

  g.position.set(S(11.9), 0, S(21.8) + d * 0.5 + 0.14);
  return g;
}

/** 23 & 24. Kitchen: East Dual-Height Tiled Concrete Slabs (Lower Gas Stove + Higher SS Sink, Sheet 1 #6–7) */
function buildKitchenEastSlabs(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'kitchen_east_stove_and_sink_slabs';
  const cW = 2.0;
  const eastX = S(17.2) - cW * 0.5 - 0.12;

  // 23. Lower Gas Stove Slab (North half, h = 2.2 ft, tiled cream concrete matching Sheet 1 #7!)
  const stoveD = 3.8;
  const stoveZ = S(23.6);
  const stoveH = 2.2;
  addBox(g, cW, stoveH - 0.12, 0.22, eastX, (stoveH - 0.12) * 0.5, stoveZ - stoveD * 0.5 + 0.11, fm.kitchenTileCounter, disposables);
  addBox(g, cW, stoveH - 0.12, 0.22, eastX, (stoveH - 0.12) * 0.5, stoveZ + stoveD * 0.5 - 0.11, fm.kitchenTileCounter, disposables);
  addBox(g, cW + 0.08, 0.16, stoveD + 0.04, eastX - 0.03, stoveH - 0.07, stoveZ, fm.kitchenTileCounter, disposables);

  // 2-Burner Stainless LPG Gas Stove on top
  addBox(g, 1.35, 0.24, 2.35, eastX - 0.04, stoveH + 0.12, stoveZ, fm.brushedSteel, disposables);
  const grateGeo = new THREE.TorusGeometry(0.32, 0.035, 8, 16);
  const burnerGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.06, 12);
  disposables.push(grateGeo, burnerGeo);
  for (const bz of [stoveZ - 0.58, stoveZ + 0.58]) {
    const grate = new THREE.Mesh(grateGeo, fm.castIron);
    grate.rotation.x = Math.PI / 2;
    grate.position.set(eastX - 0.04, stoveH + 0.28, bz);
    const burner = new THREE.Mesh(burnerGeo, fm.brass);
    burner.position.set(eastX - 0.04, stoveH + 0.26, bz);
    g.add(grate, burner);
    addBox(g, 0.08, 0.09, 0.09, eastX - 0.74, stoveH + 0.12, bz, fm.pcBlackMatte, disposables);
  }

  // Red LPG gas cylinder tucked below stove slab
  const cylGeo = new THREE.CylinderGeometry(0.48, 0.48, 1.55, 18);
  const neckGeo = new THREE.TorusGeometry(0.24, 0.04, 8, 14);
  disposables.push(cylGeo, neckGeo);
  const lpg = new THREE.Mesh(cylGeo, fm.lpgRed);
  lpg.position.set(eastX, 0.78, stoveZ - 0.55);
  lpg.castShadow = true;
  const collar = new THREE.Mesh(neckGeo, fm.lpgRed);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(eastX, 1.66, stoveZ - 0.55);
  g.add(lpg, collar);

  // 24. Higher SS Sink Slab (South half, h = 2.7 ft, glossy tiled concrete matching Sheet 1 #6–7!)
  const sinkD = 4.4;
  const sinkZ = S(27.05);
  const sinkH = 2.7;
  addBox(g, cW, sinkH - 0.12, 0.22, eastX, (sinkH - 0.12) * 0.5, sinkZ - sinkD * 0.5 + 0.11, fm.kitchenTileCounter, disposables);
  addBox(g, cW, sinkH - 0.12, 0.22, eastX, (sinkH - 0.12) * 0.5, sinkZ + sinkD * 0.5 - 0.11, fm.kitchenTileCounter, disposables);
  addBox(g, cW + 0.08, 0.16, sinkD + 0.04, eastX - 0.03, sinkH - 0.07, sinkZ, fm.kitchenTileCounter, disposables);

  // Brushed Stainless Steel Sink + Drainboard + High-Arc Gooseneck Tap
  addBox(g, 1.55, 0.06, 2.35, eastX - 0.05, sinkH + 0.02, sinkZ + 0.25, fm.brushedSteel, disposables);
  addBox(g, 1.25, 0.04, 1.45, eastX - 0.05, sinkH + 0.05, sinkZ + 0.52, fm.castIron, disposables, false);

  const tapPostGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.85, 10);
  const tapArcGeo = new THREE.TorusGeometry(0.24, 0.036, 8, 16, Math.PI);
  disposables.push(tapPostGeo, tapArcGeo);
  const post = new THREE.Mesh(tapPostGeo, fm.chrome);
  post.position.set(eastX + 0.68, sinkH + 0.44, sinkZ + 0.52);
  const arc = new THREE.Mesh(tapArcGeo, fm.chrome);
  arc.position.set(eastX + 0.44, sinkH + 0.84, sinkZ + 0.52);
  g.add(post, arc);

  const soapGeo = new THREE.CylinderGeometry(0.09, 0.1, 0.36, 10);
  disposables.push(soapGeo);
  const soap = new THREE.Mesh(soapGeo, fm.tealMetal);
  soap.position.set(eastX + 0.52, sinkH + 0.2, sinkZ - 0.65);
  g.add(soap);

  return g;
}

/** 5. Attached Bathroom: Western Commode + Chrome Hand-Bidet & Shower Fixture (Sheet 4 #4–5) */
function buildAttachedBathFixtures(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'attached_bath_western_commode';
  const bathFloorY = -0.04;

  const cx = S(12.5) + 1.25;
  const cz = S(9.5);
  const commode = new THREE.Group();
  commode.position.set(cx, bathFloorY, cz);

  addBox(commode, 0.72, 1.38, 1.35, -0.74, 1.92, 0, fm.porcelainWhite, disposables);
  addBox(commode, 0.78, 0.1, 1.42, -0.74, 2.62, 0, fm.porcelainWhite, disposables);
  const btnGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.05, 12);
  disposables.push(btnGeo);
  const btn = new THREE.Mesh(btnGeo, fm.chrome);
  btn.position.set(-0.74, 2.68, 0);
  commode.add(btn);

  const bowlPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.46, 0),
    new THREE.Vector2(0.38, 0.45),
    new THREE.Vector2(0.54, 1.05),
    new THREE.Vector2(0.66, 1.32),
    new THREE.Vector2(0, 1.32),
  ];
  const bowlGeo = new THREE.LatheGeometry(bowlPts, 20);
  disposables.push(bowlGeo);
  const bowl = new THREE.Mesh(bowlGeo, fm.porcelainWhite);
  bowl.scale.set(1.22, 1, 0.96);
  bowl.position.set(0.28, 0, 0);
  bowl.castShadow = true;
  commode.add(bowl);

  const lidGeo = new THREE.CylinderGeometry(0.65, 0.65, 0.09, 20);
  disposables.push(lidGeo);
  const lid = new THREE.Mesh(lidGeo, fm.porcelainWhite);
  lid.scale.set(1.2, 1, 0.95);
  lid.position.set(0.26, 1.38, 0);
  commode.add(lid);

  const railGeo = new THREE.CylinderGeometry(0.032, 0.032, 2.1, 10);
  disposables.push(railGeo);
  const rail = new THREE.Mesh(railGeo, fm.chrome);
  rail.rotation.z = Math.PI / 2;
  rail.position.set(S(14.8), 4.2, S(11.3) - 0.25);
  g.add(commode, rail);

  const showerArmGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.9, 10);
  const showerHeadGeo = new THREE.CylinderGeometry(0.18, 0.08, 0.14, 14);
  disposables.push(showerArmGeo, showerHeadGeo);
  const sArm = new THREE.Mesh(showerArmGeo, fm.chrome);
  sArm.rotation.z = Math.PI / 2;
  sArm.position.set(S(17.2) - 0.55, 6.8, S(9.2));
  const sHead = new THREE.Mesh(showerHeadGeo, fm.chrome);
  sHead.position.set(S(17.2) - 0.96, 6.72, S(9.2));
  g.add(sArm, sHead);

  return g;
}

/** 25. Common Bathroom: Raised Tiled Squat Pan Platform + Ceramic Pan + Tap + Blue Bucket (Sheet 4 #7) */
function buildCommonBathFixtures(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'common_bath_raised_squat_platform';
  const bathFloorY = -0.04;
  const platW = 2.75;
  const platD = S(33.6 - 29.0) - 0.24;
  const platH = 0.45;
  const platX = S(17.2) - platW * 0.5 - 0.12;
  const platZ = S(31.3);

  addBox(g, platW, platH, platD, platX, bathFloorY + platH * 0.5, platZ, fm.kitchenTileCounter, disposables);
  addBox(g, 1.55, 0.05, 1.9, platX - 0.1, bathFloorY + platH + 0.025, platZ, fm.porcelainWhite, disposables);
  addBox(g, 0.62, 0.04, 1.25, platX - 0.1, bathFloorY + platH + 0.045, platZ, fm.concreteSlab, disposables, false);
  for (const fx of [-0.52, 0.34]) {
    addBox(g, 0.3, 0.07, 0.92, platX + fx, bathFloorY + platH + 0.04, platZ, fm.porcelainWhite, disposables);
  }

  const bucketGeo = new THREE.CylinderGeometry(0.45, 0.34, 0.95, 16);
  disposables.push(bucketGeo);
  const bucket = new THREE.Mesh(bucketGeo, fm.blueRack);
  bucket.position.set(platX - platW * 0.5 - 0.72, bathFloorY + 0.48, platZ - 1.25);
  bucket.castShadow = true;
  g.add(bucket);

  const tapGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.45, 10);
  disposables.push(tapGeo);
  const tap = new THREE.Mesh(tapGeo, fm.chrome);
  tap.rotation.x = Math.PI / 2;
  tap.position.set(platX - platW * 0.5 - 0.72, bathFloorY + 1.85, S(29.0) + 0.32);
  g.add(tap);

  return g;
}

/** 30. Balcony 2 (South): Ribbed Red Laundry Drum + Laundry Crate (Sheet 2 #7) */
function buildBalcony2Laundry(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'balcony2_red_laundry_drum_crate';
  const balcY = -0.05;

  const drumPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.72, 0),
    new THREE.Vector2(0.78, 0.7),
    new THREE.Vector2(0.74, 0.8),
    new THREE.Vector2(0.8, 1.55),
    new THREE.Vector2(0.75, 1.65),
    new THREE.Vector2(0.78, 2.38),
    new THREE.Vector2(0.82, 2.48),
    new THREE.Vector2(0.82, 2.6),
    new THREE.Vector2(0, 2.6),
  ];
  const drumGeo = new THREE.LatheGeometry(drumPts, 22);
  disposables.push(drumGeo);
  const drum = new THREE.Mesh(drumGeo, fm.redPlastic);
  drum.position.set(S(17.2) - 1.05, balcY, S(46.8) - 1.15);
  drum.castShadow = true;
  drum.receiveShadow = true;
  g.add(drum);

  const crateX = S(17.2) - 2.95;
  const crateZ = S(46.8) - 1.15;
  addBox(g, 1.55, 1.15, 1.35, crateX, balcY + 0.575, crateZ, fm.crateBeige, disposables);
  addBox(g, 1.32, 0.25, 1.1, crateX, balcY + 1.16, crateZ, fm.blueFloralCloth, disposables);
  addBox(g, 0.95, 0.22, 0.85, crateX + 0.1, balcY + 1.32, crateZ - 0.08, fm.orangeRuchedFabric, disposables);

  return g;
}

export function buildLivingKitchenBathFurniture(
  fm: FurnitureMaterialLab,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'living_dining_kitchen_bath_furniture';

  // Living Room (6 blueprint items + framed art & 2026 calendar matching Sheet 2 #8 & Sheet 3 #6)
  const arm1 = buildCarvedSeating(2.4, 2.4, 1, true, fm, disposables);
  arm1.name = 'carved_armchair_1';
  arm1.position.set(1.36, 0, S(14.5));

  const arm2 = buildCarvedSeating(2.4, 2.4, 1, true, fm, disposables);
  arm2.name = 'carved_armchair_2';
  arm2.position.set(1.36, 0, S(17.5));

  const sofa = buildCarvedSeating(2.5, 4.6, 3, false, fm, disposables);
  sofa.name = 'carved_3_seat_sofa';
  sofa.position.set(S(8.8) - 1.4, 0, S(14.6));

  const livingOrange = buildOrangeSkirtedChair(1.7, 1.5, fm, disposables, false);
  livingOrange.name = 'orange_skirted_chair';
  livingOrange.position.set(S(8.8) - 1.15, 0, S(17.6));
  livingOrange.rotation.y = 0.22;

  group.add(
    arm1,
    arm2,
    buildBlueCornerRack(fm, disposables),
    sofa,
    livingOrange,
    buildCenterWovenRug(fm, disposables),
  );

  // Living Room framed paintings & hanging wall calendar (Sheet 2 #8, Sheet 3 #6)
  addFramedArt(group, 1.4, 1.8, S(7.1), 6.2, S(11.3) + 0.14, 0, fm.wallArtMats[0], fm.darkWalnut, disposables);
  addFramedArt(group, 1.5, 1.9, S(7.1), 4.1, S(11.3) + 0.14, 0, fm.wallArtMats[2], fm.darkWalnut, disposables);
  addFramedArt(group, 1.35, 1.75, 0.06, 5.7, S(14.6), Math.PI / 2, fm.wallArtMats[1], fm.darkWalnut, disposables);
  addFramedArt(group, 1.15, 1.75, 0.06, 5.4, S(12.8), Math.PI / 2, fm.wallCalendarMat, fm.darkWalnut, disposables);

  // Dining Area (4 blueprint items + dark doormat outside Common Bath)
  const diningOrange = buildOrangeSkirtedChair(1.6, 1.6, fm, disposables, true);
  diningOrange.name = 'orange_dining_chair';
  diningOrange.position.set(S(-2.0) + 2.8 + 1.15, 0, S(25.2));
  group.add(
    buildDiningTable(fm, disposables),
    diningOrange,
    buildPedestalWashbasin(fm, disposables),
    buildRedPlasticStool(fm, disposables),
  );

  // Dark oval doormat in front of Common Bath PVC leaf door (Sheet 2 #1, Sheet 4 #6)
  const matGeo = new THREE.CylinderGeometry(0.95, 0.95, 0.025, 20);
  disposables.push(matGeo);
  const bathMat = new THREE.Mesh(matGeo, fm.darkDoormat);
  bathMat.scale.set(0.68, 1, 1.12);
  bathMat.position.set(S(10.5) - 0.95, 0.015, S(32.2));
  bathMat.receiveShadow = true;
  group.add(bathMat);

  // Kitchen (5 items)
  group.add(
    buildKitchenWestZone(fm, disposables),
    buildPinkDishRack(fm, disposables),
    buildKitchenEastSlabs(fm, disposables),
  );

  // Bathrooms & Balcony 2 (3 items)
  group.add(
    buildAttachedBathFixtures(fm, disposables),
    buildCommonBathFixtures(fm, disposables),
    buildBalcony2Laundry(fm, disposables),
  );

  return group;
}
