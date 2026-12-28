import * as THREE from 'three';
import {
  FLAT_META,
  FLOOR_SCALE,
  ROOMS,
  RoomId,
  STRUCTURAL_ELEMENTS,
  WALL_SEGMENTS,
  WallFinish,
  WallSegmentSpec,
} from '../blueprint/flatData';
import { MaterialLibrary } from './materials';

export interface CollisionBox {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  /** Optional door ID — when that door is open, collision is bypassed */
  doorId?: string;
}

export interface FlatShellResult {
  root: THREE.Group;
  ceilingGroup: THREE.Group;
  furnitureGroup: THREE.Group;
  ceilingLampMat: THREE.MeshStandardMaterial;
  ceilingFanRotors: THREE.Group[];
  colliders: CollisionBox[];
  disposables: THREE.BufferGeometry[];
}

const FAN_ROOMS = new Set<RoomId>([
  'bedroom_a',
  'living_room',
  'bedroom_b',
  'dining_area',
  'bedroom_c',
]);

/**
 * Sets world-aligned UVs on a BoxGeometry so tiled finishes (2ft tiles, 1ft tiles,
 * marble wall tiles, sunflower kitchen dado border) never stretch across wall pieces.
 */
function applyWorldBoxUVs(
  geometry: THREE.BoxGeometry,
  originX: number,
  originY: number,
  originZ: number,
  sizeX: number,
  sizeY: number,
  sizeZ: number,
  posFaceFinish: WallFinish,
  negFaceFinish: WallFinish,
  axis: 'z' | 'x',
) {
  const posAttr = geometry.attributes.position;
  const normAttr = geometry.attributes.normal;
  const uvAttr = geometry.attributes.uv;

  const scaleForFinish = (
    finish: WallFinish,
  ): { uScale: number; vScale: number; fullHeightV?: boolean } => {
    switch (finish) {
      case 'white_marble_tile':
        return { uScale: 3.0, vScale: 3.0 };
      case 'sunflower_border_tile':
        return { uScale: 4.0, vScale: FLAT_META.ceilingHeight, fullHeightV: true };
      case 'plaster_interior':
      case 'plaster_exterior':
      default:
        return { uScale: 6.0, vScale: 6.0 };
    }
  };

  for (let i = 0; i < posAttr.count; i++) {
    const lx = posAttr.getX(i);
    const ly = posAttr.getY(i);
    const lz = posAttr.getZ(i);
    const nx = normAttr.getX(i);
    const ny = normAttr.getY(i);
    const nz = normAttr.getZ(i);

    const wx = originX + lx + sizeX * 0.5;
    const wy = originY + ly + sizeY * 0.5;
    const wz = originZ + lz + sizeZ * 0.5;

    let finish: WallFinish = 'plaster_interior';
    let uCoord = wx;
    let vCoord = wy;

    if (Math.abs(nz) > 0.5) {
      uCoord = wx;
      vCoord = wy;
      if (axis === 'z') {
        finish = nz > 0 ? posFaceFinish : negFaceFinish;
      }
    } else if (Math.abs(nx) > 0.5) {
      uCoord = wz;
      vCoord = wy;
      if (axis === 'x') {
        finish = nx > 0 ? posFaceFinish : negFaceFinish;
      }
    } else if (Math.abs(ny) > 0.5) {
      uCoord = wx;
      vCoord = wz;
    }

    const { uScale, vScale, fullHeightV } = scaleForFinish(finish);
    const u = uCoord / uScale;
    const v = fullHeightV
      ? THREE.MathUtils.clamp(vCoord / vScale, 0.002, 0.998)
      : vCoord / vScale;

    uvAttr.setXY(i, u, v);
  }
  uvAttr.needsUpdate = true;
}

/** Creates a box mesh covering [x1..x2] × [y1..y2] × [z1..z2] with world-space UVs */
function createWallBox(
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  wall: WallSegmentSpec,
  mats: MaterialLibrary,
  disposables: THREE.BufferGeometry[],
): THREE.Mesh | null {
  const sx = x2 - x1;
  const sy = y2 - y1;
  const sz = z2 - z1;
  if (sx < 0.015 || sy < 0.015 || sz < 0.015) return null;

  const geo = new THREE.BoxGeometry(sx, sy, sz);
  applyWorldBoxUVs(geo, x1, y1, z1, sx, sy, sz, wall.posFinish, wall.negFinish, wall.axis);
  disposables.push(geo);

  const edgeMat = wall.isExterior ? mats.walls.plaster_exterior : mats.walls.plaster_interior;
  const matArray =
    wall.axis === 'z'
      ? [
          edgeMat,
          edgeMat,
          mats.wallCap,
          mats.ceiling,
          mats.walls[wall.posFinish],
          mats.walls[wall.negFinish],
        ]
      : [
          mats.walls[wall.posFinish],
          mats.walls[wall.negFinish],
          mats.wallCap,
          mats.ceiling,
          edgeMat,
          edgeMat,
        ];

  const mesh = new THREE.Mesh(geo, matArray);
  mesh.position.set(x1 + sx * 0.5, y1 + sy * 0.5, z1 + sz * 0.5);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildWallSegment(
  wall: WallSegmentSpec,
  mats: MaterialLibrary,
  colliders: CollisionBox[],
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const group = new THREE.Group();
  group.name = wall.id;
  const H = FLAT_META.ceilingHeight;
  const halfT = wall.thickness * 0.5;

  const extStart = wall.start - halfT * 0.5;
  const extEnd = wall.end + halfT * 0.5;

  const sortedOpenings = [...(wall.openings ?? [])].sort((a, b) => a.start - b.start);

  // Offset exterior walls slightly outward so the interior face sits on the exact blueprint line
  let centerOffset = 0;
  if (wall.isExterior) {
    if (wall.negFinish === 'plaster_exterior' && wall.posFinish !== 'plaster_exterior') {
      centerOffset = -halfT;
    } else if (wall.posFinish === 'plaster_exterior' && wall.negFinish !== 'plaster_exterior') {
      centerOffset = halfT;
    }
  }

  const addPiece = (
    spanStart: number,
    spanEnd: number,
    y1: number,
    y2: number,
    addCollider: boolean,
  ) => {
    if (spanEnd - spanStart < 0.02 || y2 - y1 < 0.02) return;
    let x1: number, x2: number, z1: number, z2: number;
    if (wall.axis === 'z') {
      x1 = spanStart;
      x2 = spanEnd;
      z1 = wall.coord + centerOffset - halfT;
      z2 = wall.coord + centerOffset + halfT;
    } else {
      x1 = wall.coord + centerOffset - halfT;
      x2 = wall.coord + centerOffset + halfT;
      z1 = spanStart;
      z2 = spanEnd;
    }

    const mesh = createWallBox(x1, y1, z1, x2, y2, z2, wall, mats, disposables);
    if (mesh) group.add(mesh);

    // 4-inch glossy ceramic tile baseboard (skirting) along floor-touching plastered interior walls
    if (y1 <= 0.02 && y2 >= 0.5 && spanEnd - spanStart > 0.25) {
      const skirtH = 0.34;
      const skirtDepth = 0.028;
      const len = spanEnd - spanStart;

      const addSkirt = (faceSign: 1 | -1, finish: WallFinish) => {
        if (finish !== 'plaster_interior') return;
        const sGeo =
          wall.axis === 'z'
            ? new THREE.BoxGeometry(len, skirtH, skirtDepth)
            : new THREE.BoxGeometry(skirtDepth, skirtH, len);
        disposables.push(sGeo);
        const sm = new THREE.Mesh(sGeo, mats.skirting);
        if (wall.axis === 'z') {
          sm.position.set(
            (spanStart + spanEnd) * 0.5,
            skirtH * 0.5,
            wall.coord + centerOffset + faceSign * (halfT + skirtDepth * 0.5),
          );
        } else {
          sm.position.set(
            wall.coord + centerOffset + faceSign * (halfT + skirtDepth * 0.5),
            skirtH * 0.5,
            (spanStart + spanEnd) * 0.5,
          );
        }
        sm.receiveShadow = true;
        group.add(sm);
      };

      addSkirt(1, wall.posFinish);
      addSkirt(-1, wall.negFinish);
    }

    if (addCollider && y1 < 5.5 && y2 > 1.0) {
      colliders.push({
        id: `${wall.id}_${spanStart.toFixed(1)}`,
        x1,
        z1,
        x2,
        z2,
      });
    }
  };

  let cursor = extStart;
  for (const op of sortedOpenings) {
    if (op.start > cursor + 0.02) {
      addPiece(cursor, op.start, 0, H, true);
    }
    if (op.y1 > 0.02) {
      addPiece(op.start, op.end, 0, op.y1, true);
    }
    if (op.y2 < H - 0.02) {
      addPiece(op.start, op.end, op.y2, H, false);
    }
    cursor = Math.max(cursor, op.end);
  }

  if (extEnd > cursor + 0.02) {
    addPiece(cursor, extEnd, 0, H, true);
  }

  return group;
}

/** Floor tile mesh with exact foot-based UVs (2×2 tile sheet = 4ft for 2ft tiles, 2ft for 1ft tiles) */
function createTiledFloorMesh(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  elevation: number,
  sheetSizeFt: number,
  material: THREE.Material,
  edgeMaterial: THREE.Material,
  disposables: THREE.BufferGeometry[],
): THREE.Mesh {
  const sx = x2 - x1;
  const sz = z2 - z1;
  const thickness = 0.24;
  const geo = new THREE.BoxGeometry(sx, thickness, sz);

  const posAttr = geo.attributes.position;
  const normAttr = geo.attributes.normal;
  const uvAttr = geo.attributes.uv;

  for (let i = 0; i < posAttr.count; i++) {
    const ny = normAttr.getY(i);
    if (Math.abs(ny) > 0.5) {
      const wx = x1 + posAttr.getX(i) + sx * 0.5;
      const wz = z1 + posAttr.getZ(i) + sz * 0.5;
      uvAttr.setXY(i, wx / sheetSizeFt, wz / sheetSizeFt);
    }
  }
  uvAttr.needsUpdate = true;
  disposables.push(geo);

  const mesh = new THREE.Mesh(geo, [
    edgeMaterial,
    edgeMaterial,
    material,
    edgeMaterial,
    edgeMaterial,
    edgeMaterial,
  ]);
  mesh.position.set(x1 + sx * 0.5, elevation - thickness * 0.5, z1 + sz * 0.5);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

/** Composite built-in overhead loft cabinet above bathroom doors */
function createLoftCabinet(
  spec: (typeof STRUCTURAL_ELEMENTS)[number],
  mats: MaterialLibrary,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const group = new THREE.Group();
  group.name = spec.id;

  const sx = spec.x2 - spec.x1;
  const sy = spec.y2 - spec.y1;
  const sz = spec.z2 - spec.z1;
  const cx = (spec.x1 + spec.x2) * 0.5;
  const cy = (spec.y1 + spec.y2) * 0.5;
  const cz = (spec.z1 + spec.z2) * 0.5;

  const bodyGeo = new THREE.BoxGeometry(sx, sy, sz);
  disposables.push(bodyGeo);
  const body = new THREE.Mesh(bodyGeo, mats.loftWood);
  body.position.set(cx, cy, cz);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const frontX = spec.x1 - 0.025;
  const trimThickness = 0.05;
  const trimDepth = 0.05;

  const topTrimGeo = new THREE.BoxGeometry(trimDepth, trimThickness, sz + 0.04);
  const botTrimGeo = new THREE.BoxGeometry(trimDepth, trimThickness, sz + 0.04);
  const sideTrimGeo = new THREE.BoxGeometry(trimDepth, sy, trimThickness);
  disposables.push(topTrimGeo, botTrimGeo, sideTrimGeo);

  const topTrim = new THREE.Mesh(topTrimGeo, mats.loftTrim);
  topTrim.position.set(frontX, spec.y2 - trimThickness * 0.5, cz);
  const botTrim = new THREE.Mesh(botTrimGeo, mats.loftTrim);
  botTrim.position.set(frontX, spec.y1 + trimThickness * 0.5, cz);
  const leftTrim = new THREE.Mesh(sideTrimGeo, mats.loftTrim);
  leftTrim.position.set(frontX, cy, spec.z1 + trimThickness * 0.5);
  const rightTrim = new THREE.Mesh(sideTrimGeo, mats.loftTrim);
  rightTrim.position.set(frontX, cy, spec.z2 - trimThickness * 0.5);
  const midTrim = new THREE.Mesh(sideTrimGeo, mats.loftTrim);
  midTrim.position.set(frontX, cy, cz);
  group.add(topTrim, botTrim, leftTrim, rightTrim, midTrim);

  const shutterW = (sz - trimThickness * 3) * 0.5;
  const shutterH = sy - trimThickness * 2.6;
  const panelGeo = new THREE.BoxGeometry(0.03, shutterH, shutterW - 0.06);
  const knobGeo = new THREE.SphereGeometry(0.045, 12, 10);
  disposables.push(panelGeo, knobGeo);

  for (const side of [-1, 1]) {
    const zPos = cz + side * (shutterW * 0.5 + trimThickness * 0.5);
    const panel = new THREE.Mesh(panelGeo, mats.loftWood);
    panel.position.set(frontX - 0.01, cy, zPos);
    panel.castShadow = true;
    group.add(panel);

    const knob = new THREE.Mesh(knobGeo, mats.brassHardware);
    knob.position.set(frontX - 0.055, cy - 0.25, cz + side * 0.14);
    group.add(knob);
  }

  return group;
}

/** Authentic South-Asian White 3-Blade Ceiling Fan (Sheet 2 #3, #8; Sheet 3 #6) */
function createCeilingFan(
  x: number,
  z: number,
  mats: MaterialLibrary,
  disposables: THREE.BufferGeometry[],
): { fanGroup: THREE.Group; rotor: THREE.Group } {
  const fanGroup = new THREE.Group();
  fanGroup.position.set(x, FLAT_META.ceilingHeight, z);

  // Upper ceiling canopy cup + slender downrod
  const canopyGeo = new THREE.CylinderGeometry(0.14, 0.22, 0.16, 14);
  const rodGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.05, 10);
  disposables.push(canopyGeo, rodGeo);

  const canopy = new THREE.Mesh(canopyGeo, mats.ceilingFanWhite);
  canopy.position.y = -0.08;
  const rod = new THREE.Mesh(rodGeo, mats.ceilingFanWhite);
  rod.position.y = -0.56;
  fanGroup.add(canopy, rod);

  // Rotating hub & 3 tapered white blades (Y = 8.42 ft, well above 5.1 ft eye height)
  const rotor = new THREE.Group();
  rotor.position.y = -1.08;

  const motorGeo = new THREE.CylinderGeometry(0.42, 0.44, 0.22, 20);
  const trimRingGeo = new THREE.TorusGeometry(0.43, 0.016, 8, 22);
  const shankGeo = new THREE.BoxGeometry(0.46, 0.03, 0.14);
  const bladeGeo = new THREE.BoxGeometry(1.78, 0.025, 0.42);
  disposables.push(motorGeo, trimRingGeo, shankGeo, bladeGeo);

  const motor = new THREE.Mesh(motorGeo, mats.ceilingFanWhite);
  motor.castShadow = true;
  const trimRing = new THREE.Mesh(trimRingGeo, mats.brassHardware);
  trimRing.rotation.x = Math.PI / 2;
  trimRing.position.y = -0.02;
  rotor.add(motor, trimRing);

  for (let b = 0; b < 3; b++) {
    const arm = new THREE.Group();
    arm.rotation.y = (b / 3) * Math.PI * 2;
    const shank = new THREE.Mesh(shankGeo, mats.ceilingFanWhite);
    shank.position.set(0.56, 0.0, 0);
    const blade = new THREE.Mesh(bladeGeo, mats.ceilingFanWhite);
    blade.position.set(1.52, 0.0, 0);
    blade.rotation.x = 0.09; // subtle aerodynamic pitch
    blade.castShadow = true;
    arm.add(shank, blade);
    rotor.add(arm);
  }

  fanGroup.add(rotor);
  return { fanGroup, rotor };
}

export function buildFlatShell(mats: MaterialLibrary): FlatShellResult {
  const root = new THREE.Group();
  root.name = 'flat_shell_root';

  const ceilingGroup = new THREE.Group();
  ceilingGroup.name = 'ceiling_slab_group';

  const furnitureGroup = new THREE.Group();
  furnitureGroup.name = 'furniture_future_layer';

  const ceilingFanRotors: THREE.Group[] = [];
  const colliders: CollisionBox[] = [];
  const disposables: THREE.BufferGeometry[] = [];

  // 1. Architectural studio ground plinth & soft grounding shadow slab
  const groundGeo = new THREE.PlaneGeometry(260, 260);
  disposables.push(groundGeo);
  const groundMesh = new THREE.Mesh(groundGeo, mats.plinthConcrete);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.set(FLAT_META.center.x, -0.58, FLAT_META.center.z);
  groundMesh.receiveShadow = true;
  root.add(groundMesh);

  // Clean foundation concrete slab directly under the apartment footprint
  const subSlabGroup = new THREE.Group();
  subSlabGroup.name = 'foundation_slab';
  for (const room of ROOMS) {
    for (const b of room.bounds) {
      const pad = 0.22;
      const sx = b.x2 - b.x1 + pad * 2;
      const sz = b.z2 - b.z1 + pad * 2;
      const slabGeo = new THREE.BoxGeometry(sx, 0.34, sz);
      disposables.push(slabGeo);
      const slab = new THREE.Mesh(slabGeo, mats.plinthSlabEdge);
      slab.position.set((b.x1 + b.x2) * 0.5, -0.41, (b.z1 + b.z2) * 0.5);
      slab.receiveShadow = true;
      slab.castShadow = true;
      subSlabGroup.add(slab);
    }
  }
  root.add(subSlabGroup);

  // Exterior entry landing slab outside Main Entry
  const landingGeo = new THREE.BoxGeometry(7.8 * FLOOR_SCALE, 0.24, 3.6);
  disposables.push(landingGeo);
  const landing = new THREE.Mesh(landingGeo, mats.plinthSlabEdge);
  landing.position.set(1.9 * FLOOR_SCALE, -0.18, 33.6 * FLOOR_SCALE + 2.0);
  landing.receiveShadow = true;
  root.add(landing);

  // 2. Room floor slabs with exact 2ft & 1ft procedural 2×2 tile sheet scales
  const floorsGroup = new THREE.Group();
  floorsGroup.name = 'floors_group';
  for (const room of ROOMS) {
    // 2×2 tile sheet: 4ft UV span = 2ft × 2ft tiles; 2ft UV span = 1ft × 1ft tiles
    const sheetSize = room.floor === 'cream_tile_2ft' ? 4.0 : 2.0;
    const floorMat = mats.floors[room.floor];
    for (const b of room.bounds) {
      const mesh = createTiledFloorMesh(
        b.x1,
        b.z1,
        b.x2,
        b.z2,
        room.floorElevation,
        sheetSize,
        floorMat,
        mats.plinthSlabEdge,
        disposables,
      );
      mesh.name = `floor_${room.id}`;
      floorsGroup.add(mesh);
    }
  }
  root.add(floorsGroup);

  // 3. Watertight subdivided walls + ceramic tile baseboards
  const wallsGroup = new THREE.Group();
  wallsGroup.name = 'walls_group';
  for (const wall of WALL_SEGMENTS) {
    const wGroup = buildWallSegment(wall, mats, colliders, disposables);
    wallsGroup.add(wGroup);
  }
  root.add(wallsGroup);

  // 4. Structural members (2 columns, Living-Dining beam, 2 loft cabinets)
  const structuralGroup = new THREE.Group();
  structuralGroup.name = 'structural_group';
  for (const st of STRUCTURAL_ELEMENTS) {
    if (st.type === 'loft_cabinet') {
      structuralGroup.add(createLoftCabinet(st, mats, disposables));
    } else {
      const sx = st.x2 - st.x1;
      const sy = st.y2 - st.y1;
      const sz = st.z2 - st.z1;
      const geo = new THREE.BoxGeometry(sx, sy, sz);
      disposables.push(geo);
      const mat = st.type === 'ceiling_beam' ? mats.beamPlaster : mats.columnPlaster;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = st.id;
      mesh.position.set(st.x1 + sx * 0.5, st.y1 + sy * 0.5, st.z1 + sz * 0.5);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      structuralGroup.add(mesh);

      if (st.type === 'column') {
        colliders.push({
          id: st.id,
          x1: st.x1,
          z1: st.z1,
          x2: st.x2,
          z2: st.z2,
        });
      }
    }
  }
  root.add(structuralGroup);

  // 5. Toggleable ceiling slab + recessed warm LEDs + 5 white 3-blade ceiling fans
  const ceilingThickness = 0.36;
  const trimRingGeo = new THREE.RingGeometry(0.18, 0.28, 20);
  const lampFaceGeo = new THREE.CircleGeometry(0.18, 20);
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff8ea,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });
  disposables.push(trimRingGeo, lampFaceGeo);

  for (const room of ROOMS) {
    for (const b of room.bounds) {
      const pad = 0.21;
      const sx = b.x2 - b.x1 + pad * 2;
      const sz = b.z2 - b.z1 + pad * 2;
      const geo = new THREE.BoxGeometry(sx, ceilingThickness, sz);
      disposables.push(geo);
      const slab = new THREE.Mesh(geo, [
        mats.walls.plaster_exterior,
        mats.walls.plaster_exterior,
        mats.wallCap,
        mats.ceiling,
        mats.walls.plaster_exterior,
        mats.walls.plaster_exterior,
      ]);
      slab.position.set(
        (b.x1 + b.x2) * 0.5,
        FLAT_META.ceilingHeight + ceilingThickness * 0.5,
        (b.z1 + b.z2) * 0.5,
      );
      slab.castShadow = true;
      slab.receiveShadow = true;
      ceilingGroup.add(slab);
    }

    const [cx, cz] = room.focusCenter;
    if (FAN_ROOMS.has(room.id)) {
      const { fanGroup, rotor } = createCeilingFan(cx, cz, mats, disposables);
      ceilingGroup.add(fanGroup);
      ceilingFanRotors.push(rotor);

      // Offset warm ceiling LED slightly beside fan so both read cleanly
      const ring = new THREE.Mesh(trimRingGeo, mats.aluminumFrame);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(cx, FLAT_META.ceilingHeight - 0.012, cz + 2.4);
      const bulb = new THREE.Mesh(lampFaceGeo, lampMat);
      bulb.rotation.x = Math.PI / 2;
      bulb.position.set(cx, FLAT_META.ceilingHeight - 0.015, cz + 2.4);
      ceilingGroup.add(ring, bulb);
    } else {
      const ring = new THREE.Mesh(trimRingGeo, mats.aluminumFrame);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(cx, FLAT_META.ceilingHeight - 0.012, cz);
      const bulb = new THREE.Mesh(lampFaceGeo, lampMat);
      bulb.rotation.x = Math.PI / 2;
      bulb.position.set(cx, FLAT_META.ceilingHeight - 0.015, cz);
      ceilingGroup.add(ring, bulb);
    }
  }

  root.add(ceilingGroup);
  root.add(furnitureGroup);

  return {
    root,
    ceilingGroup,
    furnitureGroup,
    ceilingLampMat: lampMat,
    ceilingFanRotors,
    colliders,
    disposables,
  };
}
