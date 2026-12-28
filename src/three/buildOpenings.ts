import * as THREE from 'three';
import {
  ARCHWAYS,
  BALCONY_GRILLES,
  DOORS,
  DoorSpec,
  FLAT_META,
  FLOOR_SCALE,
  WINDOWS,
  WindowSpec,
} from '../blueprint/flatData';
import { CollisionBox } from './buildShell';
import { MaterialLibrary } from './materials';

export const DOOR_RAYCAST_LAYER = 1;

export interface InteractiveDoorRig {
  id: string;
  label: string;
  pivot: THREE.Group;
  hitMesh: THREE.Mesh;
  closedAngle: number;
  openAngle: number;
  currentAngle: number;
  targetOpen: boolean;
}

export interface OpeningsBuildResult {
  group: THREE.Group;
  doorRigs: Map<string, InteractiveDoorRig>;
  doorHitMeshes: THREE.Mesh[];
  colliders: CollisionBox[];
  disposables: THREE.BufferGeometry[];
  disposeMaterials: THREE.Material[];
}

/** Computes exact Y-axis open angle matching right-handed (+X East, +Y Up, +Z South) blueprint swing */
function computeOpenAngle(door: DoorSpec): number {
  const swingRad = THREE.MathUtils.degToRad(86);

  if (door.axis === 'z') {
    if (door.hinge === 'west') {
      return door.swingDir.startsWith('north') ? swingRad : -swingRad;
    }
    return door.swingDir.startsWith('north') ? -swingRad : swingRad;
  } else {
    if (door.hinge === 'north') {
      return door.swingDir.startsWith('east') ? swingRad : -swingRad;
    }
    return door.swingDir.startsWith('east') ? -swingRad : swingRad;
  }
}

/**
 * Builds a realistic sinusoidal pleated curtain panel (striped floral-band fabric)
 * draped cleanly alongside doorways and windows without obstructing sightlines.
 */
function createPleatedCurtainMesh(
  width: number,
  height: number,
  pleatCount: number,
  depthAmp: number,
  mats: MaterialLibrary,
  disposables: THREE.BufferGeometry[],
): THREE.Mesh {
  const segX = Math.max(14, pleatCount * 4);
  const segY = 6;
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = (x + width * 0.5) / width;
    const v = 1 - (y + height * 0.5) / height; // 0 at top rod -> 1 at bottom hem
    const wave = Math.sin(u * Math.PI * 2 * pleatCount) * depthAmp * (0.7 + 0.35 * v);
    // Slight natural inward gather near mid-height
    const sway = Math.sin(v * Math.PI) * 0.04;
    pos.setZ(i, wave + sway);
  }
  geo.computeVertexNormals();
  disposables.push(geo);

  const mesh = new THREE.Mesh(geo, mats.curtainFabric);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Builds a detailed multi-part hinged door assembly matching all 31 real-flat photos */
function buildDoor(
  door: DoorSpec,
  mats: MaterialLibrary,
  sharedHitMat: THREE.MeshBasicMaterial,
  colliders: CollisionBox[],
  disposables: THREE.BufferGeometry[],
): InteractiveDoorRig {
  const assembly = new THREE.Group();
  assembly.name = `door_assembly_${door.id}`;

  const span = door.end - door.start;
  const h = door.height;
  const frameDepth = door.outwardOffset ? 0.34 : 0.25;
  const jambThick = 0.085;
  const isPvc = door.type === 'pvc_leaf_door';
  const isCarved = door.type === 'wood_door_carved';
  const frameMat = isPvc ? mats.pvcFrame : mats.woodFrame;
  const leafMat = isPvc ? mats.pvcDoor : isCarved ? mats.woodCarved : mats.woodPanel;

  // 1. Door frame jambs & top head (built in local space along +X for width = span)
  const frameGroup = new THREE.Group();
  const jambGeo = new THREE.BoxGeometry(jambThick, h, frameDepth);
  const headGeo = new THREE.BoxGeometry(span, jambThick, frameDepth);
  disposables.push(jambGeo, headGeo);

  const leftJamb = new THREE.Mesh(jambGeo, frameMat);
  leftJamb.position.set(jambThick * 0.5, h * 0.5, 0);
  leftJamb.castShadow = true;
  leftJamb.receiveShadow = true;

  const rightJamb = new THREE.Mesh(jambGeo, frameMat);
  rightJamb.position.set(span - jambThick * 0.5, h * 0.5, 0);
  rightJamb.castShadow = true;
  rightJamb.receiveShadow = true;

  const topHead = new THREE.Mesh(headGeo, frameMat);
  topHead.position.set(span * 0.5, h - jambThick * 0.5, 0);
  topHead.castShadow = true;
  topHead.receiveShadow = true;

  frameGroup.add(leftJamb, rightJamb, topHead);

  if (isPvc) {
    const sillGeo = new THREE.BoxGeometry(span, 0.04, frameDepth + 0.04);
    disposables.push(sillGeo);
    const sill = new THREE.Mesh(sillGeo, mats.windowSill);
    sill.position.set(span * 0.5, 0.015, 0);
    sill.receiveShadow = true;
    frameGroup.add(sill);
  }

  // Overhead chrome curtain rod + sculpted pleated striped-floral curtains on bedroom doorways!
  if (door.type === 'wood_door_curtain') {
    const rodLen = span + 0.85;
    const rodGeo = new THREE.CylinderGeometry(0.032, 0.032, rodLen, 12);
    const finialGeo = new THREE.SphereGeometry(0.065, 10, 8);
    const bracketGeo = new THREE.BoxGeometry(0.05, 0.09, 0.26);
    disposables.push(rodGeo, finialGeo, bracketGeo);

    // Mount curtain rod on the hall/living/dining approach face (opposite the inward swing!)
    const swingToNegLocalZ =
      door.axis === 'z'
        ? door.swingDir.startsWith('north')
        : door.swingDir.startsWith('east');
    const rodZOffset = swingToNegLocalZ ? frameDepth * 0.5 + 0.16 : -(frameDepth * 0.5 + 0.16);

    const rod = new THREE.Mesh(rodGeo, mats.chromeRod);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(span * 0.5, h + 0.24, rodZOffset);
    frameGroup.add(rod);

    for (const endX of [span * 0.5 - rodLen * 0.5, span * 0.5 + rodLen * 0.5]) {
      const finial = new THREE.Mesh(finialGeo, mats.chromeRod);
      finial.position.set(endX, h + 0.24, rodZOffset);
      frameGroup.add(finial);
    }

    for (const bx of [0.12, span - 0.12]) {
      const bracket = new THREE.Mesh(bracketGeo, mats.chromeRod);
      bracket.position.set(bx, h + 0.24, rodZOffset * 0.55);
      frameGroup.add(bracket);
    }

    // Draped gathered side curtains flanking the doorway (matches Sheet 2 #1, #8 & Sheet 3 #1, #6)
    const curtainH = h + 0.08;
    const curtainW = 0.78;
    const leftDrape = createPleatedCurtainMesh(curtainW, curtainH, 4, 0.08, mats, disposables);
    leftDrape.position.set(curtainW * 0.25, curtainH * 0.5 + 0.12, rodZOffset);
    const rightDrape = createPleatedCurtainMesh(curtainW, curtainH, 4, 0.08, mats, disposables);
    rightDrape.position.set(span - curtainW * 0.25, curtainH * 0.5 + 0.12, rodZOffset);
    frameGroup.add(leftDrape, rightDrape);
  }

  const alignedWallCoord = door.wallCoord + (door.outwardOffset ?? 0);

  if (door.axis === 'z') {
    frameGroup.position.set(door.start, 0, alignedWallCoord);
  } else {
    frameGroup.position.set(alignedWallCoord, 0, door.start);
    frameGroup.rotation.y = -Math.PI / 2;
  }
  assembly.add(frameGroup);

  // 2. Hinged Leaf Pivot positioned precisely at the blueprint hinge edge
  const leafW = span - jambThick * 2 - 0.03;
  const leafH = h - jambThick - 0.03;
  const leafT = isPvc ? 0.085 : 0.11;

  const pivot = new THREE.Group();
  pivot.name = `door_pivot_${door.id}`;

  let leafDir: 1 | -1 = 1;
  if (door.axis === 'z') {
    if (door.hinge === 'west') {
      pivot.position.set(door.start + jambThick + 0.02, 0, alignedWallCoord);
      leafDir = 1;
    } else {
      pivot.position.set(door.end - jambThick - 0.02, 0, alignedWallCoord);
      leafDir = -1;
    }
  } else {
    if (door.hinge === 'north') {
      pivot.position.set(alignedWallCoord, 0, door.start + jambThick + 0.02);
      leafDir = 1;
    } else {
      pivot.position.set(alignedWallCoord, 0, door.end - jambThick - 0.02);
      leafDir = -1;
    }
  }

  const leafLocal = new THREE.Group();
  const mainSlabGeo = new THREE.BoxGeometry(leafW, leafH, leafT);
  disposables.push(mainSlabGeo);
  const mainSlab = new THREE.Mesh(mainSlabGeo, leafMat);
  mainSlab.position.set(leafW * 0.5, leafH * 0.5 + 0.02, 0);
  mainSlab.castShadow = true;
  mainSlab.receiveShadow = true;
  leafLocal.add(mainSlab);

  if (isCarved) {
    // Crisp sculpted perimeter stile rails framing our carved circular medallion relief texture
    const stileGeo = new THREE.BoxGeometry(0.16, leafH - 0.08, leafT + 0.035);
    const railGeo = new THREE.BoxGeometry(leafW - 0.08, 0.18, leafT + 0.035);
    disposables.push(stileGeo, railGeo);
    const lStile = new THREE.Mesh(stileGeo, mats.woodFrame);
    lStile.position.set(0.1, leafH * 0.5 + 0.02, 0);
    const rStile = new THREE.Mesh(stileGeo, mats.woodFrame);
    rStile.position.set(leafW - 0.1, leafH * 0.5 + 0.02, 0);
    const tRail = new THREE.Mesh(railGeo, mats.woodFrame);
    tRail.position.set(leafW * 0.5, leafH - 0.1, 0);
    const bRail = new THREE.Mesh(railGeo, mats.woodFrame);
    bRail.position.set(leafW * 0.5, 0.14, 0);
    leafLocal.add(lStile, rStile, tRail, bRail);

    // Brass peephole accent
    const peepGeo = new THREE.CylinderGeometry(0.04, 0.04, leafT + 0.04, 12);
    disposables.push(peepGeo);
    const peep = new THREE.Mesh(peepGeo, mats.brassHardware);
    peep.rotation.x = Math.PI / 2;
    peep.position.set(leafW * 0.5, 5.15, 0);
    leafLocal.add(peep);
  } else if (isPvc) {
    // Slim perimeter tan PVC frame molding around our unobstructed dual-column leaf-motif panel!
    const stileGeo = new THREE.BoxGeometry(0.11, leafH - 0.06, leafT + 0.024);
    const railGeo = new THREE.BoxGeometry(leafW - 0.06, 0.12, leafT + 0.024);
    disposables.push(stileGeo, railGeo);
    const lStile = new THREE.Mesh(stileGeo, mats.pvcFrame);
    lStile.position.set(0.07, leafH * 0.5 + 0.02, 0);
    const rStile = new THREE.Mesh(stileGeo, mats.pvcFrame);
    rStile.position.set(leafW - 0.07, leafH * 0.5 + 0.02, 0);
    const tRail = new THREE.Mesh(railGeo, mats.pvcFrame);
    tRail.position.set(leafW * 0.5, leafH - 0.07, 0);
    const bRail = new THREE.Mesh(railGeo, mats.pvcFrame);
    bRail.position.set(leafW * 0.5, 0.09, 0);
    leafLocal.add(lStile, rStile, tRail, bRail);
  } else {
    // Authentic flush-framed mahogany bedroom door with stainless slide bolt (Sheet 2 #1–2)
    const stileGeo = new THREE.BoxGeometry(0.08, leafH - 0.1, leafT + 0.02);
    disposables.push(stileGeo);
    const lStile = new THREE.Mesh(stileGeo, mats.woodFrame);
    lStile.position.set(0.06, leafH * 0.5 + 0.02, 0);
    const rStile = new THREE.Mesh(stileGeo, mats.woodFrame);
    rStile.position.set(leafW - 0.06, leafH * 0.5 + 0.02, 0);
    leafLocal.add(lStile, rStile);
  }

  // Stainless/brass door hardware (handles + tower bolt latch seen in real photos)
  const handleMat = isCarved ? mats.brassHardware : mats.chromeRod;
  const plateGeo = new THREE.BoxGeometry(0.1, 0.42, leafT + 0.04);
  const stemGeo = new THREE.CylinderGeometry(0.024, 0.024, leafT + 0.26, 10);
  const leverGeo = new THREE.BoxGeometry(0.3, 0.045, 0.042);
  const boltGeo = new THREE.BoxGeometry(0.34, 0.06, 0.04);
  disposables.push(plateGeo, stemGeo, leverGeo, boltGeo);

  const handleX = leafW - 0.26;
  const handleY = 3.25;
  const plate = new THREE.Mesh(plateGeo, handleMat);
  plate.position.set(handleX, handleY, 0);
  const stem = new THREE.Mesh(stemGeo, handleMat);
  stem.rotation.x = Math.PI / 2;
  stem.position.set(handleX, handleY, 0);

  for (const side of [-1, 1]) {
    const lever = new THREE.Mesh(leverGeo, handleMat);
    lever.position.set(handleX - 0.11, handleY, side * (leafT * 0.5 + 0.13));
    leafLocal.add(lever);

    const bolt = new THREE.Mesh(boltGeo, mats.chromeRod);
    bolt.position.set(handleX - 0.06, handleY + 0.72, side * (leafT * 0.5 + 0.03));
    leafLocal.add(bolt);
  }
  leafLocal.add(plate, stem);

  // Invisible raycast hit proxy on layer 1 (shares single material for zero leak)
  const hitGeo = new THREE.BoxGeometry(leafW + 0.1, leafH, 0.42);
  disposables.push(hitGeo);
  const hitMesh = new THREE.Mesh(hitGeo, sharedHitMat);
  hitMesh.position.set(leafW * 0.5, leafH * 0.5, 0);
  hitMesh.layers.set(DOOR_RAYCAST_LAYER);
  hitMesh.userData.doorId = door.id;
  hitMesh.userData.doorLabel = door.label;
  leafLocal.add(hitMesh);

  if (door.axis === 'z') {
    leafLocal.rotation.y = leafDir === 1 ? 0 : Math.PI;
  } else {
    leafLocal.rotation.y = leafDir === 1 ? -Math.PI / 2 : Math.PI / 2;
  }

  pivot.add(leafLocal);
  assembly.add(pivot);

  const halfC = 0.22;
  if (door.axis === 'z') {
    colliders.push({
      id: `collider_${door.id}`,
      doorId: door.id,
      x1: door.start,
      z1: door.wallCoord - halfC,
      x2: door.end,
      z2: door.wallCoord + halfC,
    });
  } else {
    colliders.push({
      id: `collider_${door.id}`,
      doorId: door.id,
      x1: door.wallCoord - halfC,
      z1: door.start,
      x2: door.wallCoord + halfC,
      z2: door.end,
    });
  }

  const openAngle = computeOpenAngle(door);
  return {
    id: door.id,
    label: door.label,
    pivot,
    hitMesh,
    closedAngle: 0,
    openAngle,
    currentAngle: 0,
    targetOpen: false,
  };
}

/** Builds clean plastered trim for the open Kitchen Archway (matches Sheet 1 #5 rectangular cased opening) */
function buildArchways(
  mats: MaterialLibrary,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'archways_group';

  for (const arch of ARCHWAYS) {
    const span = arch.end - arch.start;
    const h = arch.height;
    const depth = 0.34;
    const radius = 0.42;

    const makeSpandrel = (flipX: boolean) => {
      const shape = new THREE.Shape();
      if (!flipX) {
        shape.moveTo(0, 0);
        shape.lineTo(radius, 0);
        shape.absarc(radius, -radius, radius, Math.PI / 2, Math.PI, false);
        shape.lineTo(0, 0);
      } else {
        shape.moveTo(0, 0);
        shape.lineTo(-radius, 0);
        shape.absarc(-radius, -radius, radius, Math.PI / 2, 0, true);
        shape.lineTo(0, 0);
      }
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: false,
        curveSegments: 14,
      });
      geo.translate(0, 0, -depth * 0.5);
      disposables.push(geo);
      return geo;
    };

    const archGroup = new THREE.Group();
    const leftSpandrel = new THREE.Mesh(makeSpandrel(false), mats.beamPlaster);
    leftSpandrel.position.set(0, h, 0);
    leftSpandrel.castShadow = true;
    leftSpandrel.receiveShadow = true;

    const rightSpandrel = new THREE.Mesh(makeSpandrel(true), mats.beamPlaster);
    rightSpandrel.position.set(span, h, 0);
    rightSpandrel.castShadow = true;
    rightSpandrel.receiveShadow = true;

    const trimGeo = new THREE.BoxGeometry(0.07, h, depth + 0.04);
    disposables.push(trimGeo);
    const leftTrim = new THREE.Mesh(trimGeo, mats.beamPlaster);
    leftTrim.position.set(0.035, h * 0.5, 0);
    const rightTrim = new THREE.Mesh(trimGeo, mats.beamPlaster);
    rightTrim.position.set(span - 0.035, h * 0.5, 0);

    archGroup.add(leftSpandrel, rightSpandrel, leftTrim, rightTrim);

    if (arch.axis === 'z') {
      archGroup.position.set(arch.start, 0, arch.wallCoord);
    } else {
      archGroup.position.set(arch.wallCoord, 0, arch.start);
      archGroup.rotation.y = -Math.PI / 2;
    }
    group.add(archGroup);
  }

  return group;
}

/** Builds a detailed composite grilled window (glossy white grilles + pleated curtains) or bathroom exhaust vent */
function buildWindow(
  win: WindowSpec,
  mats: MaterialLibrary,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const winGroup = new THREE.Group();
  winGroup.name = `window_${win.id}`;

  const w = win.end - win.start;
  const h = win.y2 - win.y1;
  const wallDepth = 0.34;
  const frameT = 0.09;

  // 1. Protruding interior & exterior stone window sill
  const sillGeo = new THREE.BoxGeometry(w + 0.24, 0.1, wallDepth + 0.22);
  disposables.push(sillGeo);
  const sill = new THREE.Mesh(sillGeo, mats.windowSill);
  sill.position.set(w * 0.5, 0.04, 0);
  sill.castShadow = true;
  sill.receiveShadow = true;
  winGroup.add(sill);

  // 2. Outer silver aluminum perimeter frame
  const horizGeo = new THREE.BoxGeometry(w, frameT, wallDepth * 0.72);
  const vertGeo = new THREE.BoxGeometry(frameT, h, wallDepth * 0.72);
  disposables.push(horizGeo, vertGeo);

  const botBar = new THREE.Mesh(horizGeo, mats.aluminumFrame);
  botBar.position.set(w * 0.5, frameT * 0.5 + 0.08, 0);
  const topBar = new THREE.Mesh(horizGeo, mats.aluminumFrame);
  topBar.position.set(w * 0.5, h - frameT * 0.5, 0);
  const leftBar = new THREE.Mesh(vertGeo, mats.aluminumFrame);
  leftBar.position.set(frameT * 0.5, h * 0.5, 0);
  const rightBar = new THREE.Mesh(vertGeo, mats.aluminumFrame);
  rightBar.position.set(w - frameT * 0.5, h * 0.5, 0);
  winGroup.add(botBar, topBar, leftBar, rightBar);

  // Determine local interior vs exterior Z direction:
  // If axis === 'z', local +Z = world +Z; exterior is in sign(win.outwardOffset).
  // If axis === 'x' (rotated -PI/2 around Y), local +Z = world -X; so world +X (outwardOffset>0) is local -Z!
  const localExtSign =
    win.axis === 'z' ? Math.sign(win.outwardOffset) : -Math.sign(win.outwardOffset);
  const localIntSign = -localExtSign;

  if (win.type === 'grilled_window') {
    const innerW = w - frameT * 2;
    const innerH = h - frameT * 2 - 0.06;
    const sashW = innerW * 0.52;
    const sashFrameT = 0.065;

    const glassGeo = new THREE.PlaneGeometry(sashW - sashFrameT * 2, innerH - sashFrameT * 2);
    const sashVertGeo = new THREE.BoxGeometry(sashFrameT, innerH, 0.06);
    const sashHorizGeo = new THREE.BoxGeometry(sashW, sashFrameT, 0.06);
    disposables.push(glassGeo, sashVertGeo, sashHorizGeo);

    for (let s = 0; s < 2; s++) {
      const sx = s === 0 ? frameT + sashW * 0.5 : w - frameT - sashW * 0.5;
      const sz = s === 0 ? -0.04 : 0.04;
      const sy = frameT + 0.06 + innerH * 0.5;

      const pane = new THREE.Mesh(glassGeo, mats.windowGlass);
      pane.position.set(sx, sy, sz);
      pane.renderOrder = 2;
      winGroup.add(pane);

      const svL = new THREE.Mesh(sashVertGeo, mats.aluminumFrame);
      svL.position.set(sx - sashW * 0.5 + sashFrameT * 0.5, sy, sz);
      const svR = new THREE.Mesh(sashVertGeo, mats.aluminumFrame);
      svR.position.set(sx + sashW * 0.5 - sashFrameT * 0.5, sy, sz);
      const shT = new THREE.Mesh(sashHorizGeo, mats.aluminumFrame);
      shT.position.set(sx, sy + innerH * 0.5 - sashFrameT * 0.5, sz);
      const shB = new THREE.Mesh(sashHorizGeo, mats.aluminumFrame);
      shB.position.set(sx, sy - innerH * 0.5 + sashFrameT * 0.5, sz);
      winGroup.add(svL, svR, shT, shB);
    }

    // 4. Glossy White Painted Steel Security Grilles (dense horizontal + vertical bars matching real photos!)
    const grilleZ = localExtSign * 0.14;
    const vBarCount = Math.max(4, Math.round(innerW / 0.85));
    const vBarGeo = new THREE.BoxGeometry(0.036, innerH + 0.04, 0.036);
    disposables.push(vBarGeo);
    for (let i = 1; i < vBarCount; i++) {
      const bx = frameT + (innerW * i) / vBarCount;
      const bar = new THREE.Mesh(vBarGeo, mats.grilleIron);
      bar.position.set(bx, frameT + 0.06 + innerH * 0.5, grilleZ);
      bar.castShadow = true;
      winGroup.add(bar);
    }

    const hBarCount = Math.max(7, Math.round(innerH / 0.48));
    const hBarGeo = new THREE.BoxGeometry(innerW + 0.04, 0.036, 0.036);
    disposables.push(hBarGeo);
    for (let j = 1; j < hBarCount; j++) {
      const by = frameT + 0.06 + (innerH * j) / hBarCount;
      const bar = new THREE.Mesh(hBarGeo, mats.grilleIron);
      bar.position.set(w * 0.5, by, grilleZ);
      bar.castShadow = true;
      winGroup.add(bar);
    }

    // 5. Interior Chrome Curtain Rod + Sculpted Striped Floral Curtains on Bedroom & Dining Windows!
    if (win.id !== 'win_kitchen_e') {
      const rodZ = localIntSign * (wallDepth * 0.5 + 0.16);
      const rodLen = w + 0.9;
      const rodY = h + 0.28;
      const rodGeo = new THREE.CylinderGeometry(0.028, 0.028, rodLen, 10);
      const finGeo = new THREE.SphereGeometry(0.058, 10, 8);
      disposables.push(rodGeo, finGeo);

      const rod = new THREE.Mesh(rodGeo, mats.chromeRod);
      rod.rotation.z = Math.PI / 2;
      rod.position.set(w * 0.5, rodY, rodZ);
      winGroup.add(rod);

      for (const ex of [w * 0.5 - rodLen * 0.5, w * 0.5 + rodLen * 0.5]) {
        const fin = new THREE.Mesh(finGeo, mats.chromeRod);
        fin.position.set(ex, rodY, rodZ);
        winGroup.add(fin);
      }

      // Twin side-drawn pleated curtains letting bright sunlight pour through the center panes!
      const curtH = h + 1.05;
      const curtW = Math.min(1.25, w * 0.28);
      const leftC = createPleatedCurtainMesh(curtW, curtH, 5, 0.075, mats, disposables);
      leftC.position.set(curtW * 0.35, rodY - curtH * 0.5 - 0.06, rodZ);
      const rightC = createPleatedCurtainMesh(curtW, curtH, 5, 0.075, mats, disposables);
      rightC.position.set(w - curtW * 0.35, rodY - curtH * 0.5 - 0.06, rodZ);
      winGroup.add(leftC, rightC);
    }
  } else {
    // Bathroom exhaust vent window (glossy white grid + frosted glass)
    const innerW = w - frameT * 2;
    const innerH = h - frameT * 2 - 0.06;
    const frostedGeo = new THREE.PlaneGeometry(innerW, innerH);
    const vBarGeo = new THREE.BoxGeometry(0.028, innerH, 0.028);
    const hBarGeo = new THREE.BoxGeometry(innerW, 0.028, 0.028);
    disposables.push(frostedGeo, vBarGeo, hBarGeo);

    const glass = new THREE.Mesh(frostedGeo, mats.frostedGlass);
    glass.position.set(w * 0.5, frameT + 0.05 + innerH * 0.5, 0);
    winGroup.add(glass);

    for (let i = 1; i <= 3; i++) {
      const bar = new THREE.Mesh(vBarGeo, mats.grilleIron);
      bar.position.set(frameT + (innerW * i) / 4, frameT + 0.05 + innerH * 0.5, localExtSign * 0.12);
      winGroup.add(bar);
    }
    for (let j = 1; j <= 2; j++) {
      const bar = new THREE.Mesh(hBarGeo, mats.grilleIron);
      bar.position.set(w * 0.5, frameT + 0.05 + (innerH * j) / 3, localExtSign * 0.12);
      winGroup.add(bar);
    }
  }

  if (win.axis === 'z') {
    winGroup.position.set(win.start, win.y1, win.wallCoord + win.outwardOffset);
  } else {
    winGroup.position.set(win.wallCoord + win.outwardOffset, win.y1, win.start);
    winGroup.rotation.y = -Math.PI / 2;
  }

  return winGroup;
}

/** High East Wall Kitchen Exhaust Fan (Sheet 1 #6, mounted above Kitchen East window) */
function buildKitchenExhaustFan(
  mats: MaterialLibrary,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'kitchen_exhaust_fan';

  const frameGeo = new THREE.BoxGeometry(0.18, 1.15, 1.15);
  const shroudGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.22, 18);
  const hubGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.24, 12);
  const bladeGeo = new THREE.BoxGeometry(0.03, 0.36, 0.14);
  disposables.push(frameGeo, shroudGeo, hubGeo, bladeGeo);

  const frame = new THREE.Mesh(frameGeo, mats.ceilingFanWhite);
  const shroud = new THREE.Mesh(shroudGeo, mats.aluminumFrame);
  shroud.rotation.z = Math.PI / 2;
  const hub = new THREE.Mesh(hubGeo, mats.aluminumFrame);
  hub.rotation.z = Math.PI / 2;
  g.add(frame, shroud, hub);

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const b = new THREE.Mesh(bladeGeo, mats.ceilingFanWhite);
    b.position.set(-0.04, Math.cos(a) * 0.22, Math.sin(a) * 0.22);
    b.rotation.x = a;
    g.add(b);
  }

  g.position.set(17.2 * FLOOR_SCALE - 0.12, 8.15, 25.5 * FLOOR_SCALE);
  return g;
}

/** Builds 3ft plastered parapet + coping stone + floor-to-ceiling glossy white balcony security grille */
function buildBalconyGrilles(
  mats: MaterialLibrary,
  colliders: CollisionBox[],
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'balcony_grilles_group';

  const wallT = 0.28;
  const H = FLAT_META.ceilingHeight;

  for (const seg of BALCONY_GRILLES) {
    const segGroup = new THREE.Group();
    segGroup.name = seg.id;
    const len = seg.end - seg.start;
    const pH = seg.parapetH;

    const parapetGeo = new THREE.BoxGeometry(len + wallT * 0.6, pH, wallT);
    const capGeo = new THREE.BoxGeometry(len + wallT * 0.85, 0.12, wallT + 0.12);
    disposables.push(parapetGeo, capGeo);

    const parapet = new THREE.Mesh(parapetGeo, mats.walls.plaster_exterior);
    parapet.position.set(len * 0.5, pH * 0.5, 0);
    parapet.castShadow = true;
    parapet.receiveShadow = true;

    const cap = new THREE.Mesh(capGeo, mats.parapetCap);
    cap.position.set(len * 0.5, pH + 0.06, 0);
    cap.castShadow = true;
    cap.receiveShadow = true;
    segGroup.add(parapet, cap);

    // Glossy white safety grille enclosure matching Sheet 2 #7 & Sheet 4 #3
    const grilleBaseY = pH + 0.12;
    const grilleH = H - grilleBaseY;

    const railGeo = new THREE.BoxGeometry(len, 0.075, 0.075);
    const postGeo = new THREE.BoxGeometry(0.075, grilleH, 0.075);
    disposables.push(railGeo, postGeo);

    const topRail = new THREE.Mesh(railGeo, mats.grilleIron);
    topRail.position.set(len * 0.5, H - 0.04, 0);
    const botRail = new THREE.Mesh(railGeo, mats.grilleIron);
    botRail.position.set(len * 0.5, grilleBaseY + 0.04, 0);
    const leftPost = new THREE.Mesh(postGeo, mats.grilleIron);
    leftPost.position.set(0.04, grilleBaseY + grilleH * 0.5, 0);
    const rightPost = new THREE.Mesh(postGeo, mats.grilleIron);
    rightPost.position.set(len - 0.04, grilleBaseY + grilleH * 0.5, 0);
    segGroup.add(topRail, botRail, leftPost, rightPost);

    // Vertical white grille posts via InstancedMesh
    const vCount = Math.max(3, Math.floor(len / 0.85));
    const vBarGeo = new THREE.BoxGeometry(0.038, grilleH - 0.08, 0.038);
    disposables.push(vBarGeo);
    const vInst = new THREE.InstancedMesh(vBarGeo, mats.grilleIron, vCount - 1);
    const dummy = new THREE.Object3D();
    for (let i = 1; i < vCount; i++) {
      dummy.position.set((len * i) / vCount, grilleBaseY + grilleH * 0.5, 0);
      dummy.updateMatrix();
      vInst.setMatrixAt(i - 1, dummy.matrix);
    }
    vInst.instanceMatrix.needsUpdate = true;
    vInst.computeBoundingSphere();
    vInst.castShadow = true;
    segGroup.add(vInst);

    // Dense horizontal white flat-bar safety louvers matching Sheet 2 #7 & Sheet 4 #3
    const hCount = 10;
    const hBarGeo = new THREE.BoxGeometry(len - 0.08, 0.04, 0.048);
    disposables.push(hBarGeo);
    for (let j = 1; j < hCount; j++) {
      const by = grilleBaseY + (grilleH * j) / hCount;
      const bar = new THREE.Mesh(hBarGeo, mats.grilleIron);
      bar.position.set(len * 0.5, by, 0);
      bar.castShadow = true;
      segGroup.add(bar);
    }

    const halfT = wallT * 0.5;
    const alignedCoord = seg.wallCoord + seg.outwardNormal * halfT;
    if (seg.axis === 'z') {
      segGroup.position.set(seg.start, 0, alignedCoord);
      colliders.push({
        id: seg.id,
        x1: seg.start,
        z1: alignedCoord - halfT,
        x2: seg.end,
        z2: alignedCoord + halfT,
      });
    } else {
      segGroup.position.set(alignedCoord, 0, seg.start);
      segGroup.rotation.y = -Math.PI / 2;
      colliders.push({
        id: seg.id,
        x1: alignedCoord - halfT,
        z1: seg.start,
        x2: alignedCoord + halfT,
        z2: seg.end,
      });
    }

    group.add(segGroup);
  }

  return group;
}

export function buildAllOpenings(mats: MaterialLibrary): OpeningsBuildResult {
  const group = new THREE.Group();
  group.name = 'openings_group';

  const doorRigs = new Map<string, InteractiveDoorRig>();
  const doorHitMeshes: THREE.Mesh[] = [];
  const colliders: CollisionBox[] = [];
  const disposables: THREE.BufferGeometry[] = [];
  const sharedDoorHitMat = new THREE.MeshBasicMaterial({ visible: false });
  const disposeMaterials: THREE.Material[] = [sharedDoorHitMat];

  const doorsGroup = new THREE.Group();
  doorsGroup.name = 'doors_group';
  for (const door of DOORS) {
    const rig = buildDoor(door, mats, sharedDoorHitMat, colliders, disposables);
    doorRigs.set(door.id, rig);
    doorHitMeshes.push(rig.hitMesh);
    doorsGroup.add(rig.pivot.parent!);
  }
  group.add(doorsGroup);

  group.add(buildArchways(mats, disposables));

  const windowsGroup = new THREE.Group();
  windowsGroup.name = 'windows_group';
  for (const win of WINDOWS) {
    windowsGroup.add(buildWindow(win, mats, disposables));
  }
  windowsGroup.add(buildKitchenExhaustFan(mats, disposables));
  group.add(windowsGroup);

  group.add(buildBalconyGrilles(mats, colliders, disposables));

  return {
    group,
    doorRigs,
    doorHitMeshes,
    colliders,
    disposables,
    disposeMaterials,
  };
}
