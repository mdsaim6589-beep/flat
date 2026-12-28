export type FloorFinish = 'cream_tile_2ft' | 'matte_tile_1ft';
export type WallFinish =
  | 'plaster_interior'
  | 'plaster_exterior'
  | 'white_marble_tile'
  | 'sunflower_border_tile';

export type RoomId =
  | 'bedroom_a'
  | 'balcony_1'
  | 'attached_bath'
  | 'living_room'
  | 'bedroom_b'
  | 'dining_area'
  | 'kitchen'
  | 'common_bath'
  | 'bedroom_c'
  | 'balcony_2';

export type FocusTargetId = 'overview' | RoomId;

/** 20% horizontal floor expansion while retaining 9.5 ft ceiling and 1:1 human-scale furniture */
export const FLOOR_SCALE = 1.2;
const S = (v: number) => Number((v * FLOOR_SCALE).toFixed(3));

export interface RectBounds {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}

export interface RoomSpec {
  id: RoomId;
  label: string;
  shortLabel: string;
  dimensionsText: string;
  areaSqFt: number;
  floor: FloorFinish;
  walls?: WallFinish;
  floorElevation: number;
  isBalcony?: boolean;
  isBath?: boolean;
  bounds: RectBounds[];
  /** Clear point inside the room for first-person walkthrough spawn and orbit focus */
  focusCenter: [number, number];
  /** Ideal elevated dollhouse camera position for this room */
  orbitCamPos: [number, number, number];
  /** Default yaw (radians) when spawning in first-person walkthrough inside this room */
  walkYaw: number;
}

export interface StructuralSpec {
  id: string;
  type: 'column' | 'ceiling_beam' | 'loft_cabinet';
  label: string;
  room?: RoomId;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  y1: number;
  y2: number;
}

export type DoorType = 'wood_door_carved' | 'wood_door_curtain' | 'pvc_leaf_door';

export interface DoorSpec {
  id: string;
  label: string;
  type: DoorType;
  axis: 'z' | 'x'; // 'z' = constant Z wall (spans X); 'x' = constant X wall (spans Z)
  wallCoord: number;
  start: number; // x1 or z1
  end: number; // x2 or z2
  height: number;
  hinge: 'west' | 'east' | 'north' | 'south';
  swingDir: 'north_inward' | 'south_inward' | 'south_outward' | 'east_inward' | 'east_outward';
  /** Outward offset matching exterior wall shift so frames stay dead-center */
  outwardOffset?: number;
}

export interface ArchwaySpec {
  id: string;
  label: string;
  axis: 'z' | 'x';
  wallCoord: number;
  start: number;
  end: number;
  height: number;
}

export interface WindowSpec {
  id: string;
  label: string;
  type: 'grilled_window' | 'exhaust_window';
  axis: 'z' | 'x';
  wallCoord: number;
  start: number;
  end: number;
  y1: number;
  y2: number;
  /** Outward offset matching exterior wall shift (±0.15 ft) */
  outwardOffset: number;
}

export interface BalconyGrilleSegment {
  id: string;
  balconyId: 'balcony_1' | 'balcony_2';
  axis: 'z' | 'x';
  wallCoord: number;
  start: number;
  end: number;
  parapetH: number;
  outwardNormal: 1 | -1;
}

export interface WallOpeningCutout {
  start: number;
  end: number;
  y1: number;
  y2: number;
  isArchway?: boolean;
}

export interface WallSegmentSpec {
  id: string;
  axis: 'z' | 'x';
  coord: number;
  start: number;
  end: number;
  thickness: number;
  negFinish: WallFinish;
  posFinish: WallFinish;
  isExterior?: boolean;
  openings?: WallOpeningCutout[];
}

export const FLAT_META = {
  units: 'feet' as const,
  ceilingHeight: 9.5,
  footprint: { xMin: S(-2.0), xMax: S(17.2), zMin: S(0.0), zMax: S(46.8) },
  netAreaSqFt: Math.round(729 * FLOOR_SCALE * FLOOR_SCALE),
  center: { x: S(7.6), z: S(23.4) },
};

export const ROOMS: RoomSpec[] = [
  {
    id: 'bedroom_a',
    label: 'Bedroom A (Master)',
    shortLabel: 'Bedroom A',
    dimensionsText: "15.0' × 13.6'",
    areaSqFt: 209,
    floor: 'cream_tile_2ft',
    floorElevation: 0.0,
    bounds: [
      { x1: S(0.0), z1: S(0.0), x2: S(12.5), z2: S(11.3) },
      { x1: S(12.5), z1: S(0.0), x2: S(13.2), z2: S(4.8) },
    ],
    focusCenter: [S(7.6), S(5.8)],
    orbitCamPos: [-4.5, 13.0, 15.5],
    walkYaw: Math.PI * 0.52,
  },
  {
    id: 'balcony_1',
    label: 'Balcony 1 (Master)',
    shortLabel: 'Balcony 1',
    dimensionsText: "4.8' × 5.8'",
    areaSqFt: 28,
    floor: 'matte_tile_1ft',
    floorElevation: -0.05,
    isBalcony: true,
    bounds: [{ x1: S(13.2), z1: S(0.0), x2: S(17.2), z2: S(4.8) }],
    focusCenter: [S(15.2), S(2.4)],
    orbitCamPos: [25.5, 10.0, -3.5],
    walkYaw: Math.PI * 0.75,
  },
  {
    id: 'attached_bath',
    label: 'Attached Bathroom',
    shortLabel: 'Att. Bath',
    dimensionsText: "5.6' × 7.8'",
    areaSqFt: 44,
    floor: 'matte_tile_1ft',
    walls: 'white_marble_tile',
    floorElevation: -0.04,
    isBath: true,
    bounds: [{ x1: S(12.5), z1: S(4.8), x2: S(17.2), z2: S(11.3) }],
    focusCenter: [S(15.4), S(7.5)],
    orbitCamPos: [25.0, 12.0, 15.0],
    walkYaw: Math.PI * 0.85,
  },
  {
    id: 'living_room',
    label: 'Living Room',
    shortLabel: 'Living',
    dimensionsText: "10.6' × 12.6'",
    areaSqFt: 133,
    floor: 'cream_tile_2ft',
    floorElevation: 0.0,
    bounds: [{ x1: S(0.0), z1: S(11.3), x2: S(8.8), z2: S(21.8) }],
    focusCenter: [S(4.4), S(16.6)],
    orbitCamPos: [-6.5, 13.0, 26.5],
    walkYaw: -Math.PI * 0.15,
  },
  {
    id: 'bedroom_b',
    label: 'Bedroom B (PC Room)',
    shortLabel: 'Bedroom B',
    dimensionsText: "10.1' × 12.6'",
    areaSqFt: 127,
    floor: 'cream_tile_2ft',
    floorElevation: 0.0,
    bounds: [{ x1: S(8.8), z1: S(11.3), x2: S(17.2), z2: S(21.8) }],
    focusCenter: [S(12.2), S(18.6)],
    orbitCamPos: [26.0, 13.0, 27.0],
    walkYaw: Math.PI * 0.32,
  },
  {
    id: 'dining_area',
    label: 'Dining Area & Basin',
    shortLabel: 'Dining',
    dimensionsText: "15.0' × 14.2'",
    areaSqFt: 212,
    floor: 'cream_tile_2ft',
    floorElevation: 0.0,
    bounds: [{ x1: S(-2.0), z1: S(21.8), x2: S(10.5), z2: S(33.6) }],
    focusCenter: [S(5.2), S(28.0)],
    orbitCamPos: [-9.0, 14.5, 40.5],
    walkYaw: 0.25,
  },
  {
    id: 'kitchen',
    label: 'Kitchen',
    shortLabel: 'Kitchen',
    dimensionsText: "8.0' × 8.6'",
    areaSqFt: 69,
    floor: 'cream_tile_2ft',
    walls: 'sunflower_border_tile',
    floorElevation: 0.0,
    bounds: [{ x1: S(10.5), z1: S(21.8), x2: S(17.2), z2: S(29.0) }],
    focusCenter: [S(13.8), S(25.6)],
    orbitCamPos: [25.5, 12.5, 34.5],
    walkYaw: -Math.PI * 0.25,
  },
  {
    id: 'common_bath',
    label: 'Common Bathroom',
    shortLabel: 'Com. Bath',
    dimensionsText: "8.0' × 5.5'",
    areaSqFt: 44,
    floor: 'matte_tile_1ft',
    walls: 'white_marble_tile',
    floorElevation: -0.04,
    isBath: true,
    bounds: [{ x1: S(10.5), z1: S(29.0), x2: S(17.2), z2: S(33.6) }],
    focusCenter: [S(13.2), S(31.2)],
    orbitCamPos: [25.0, 11.5, 42.0],
    walkYaw: -Math.PI * 0.5,
  },
  {
    id: 'bedroom_c',
    label: 'Bedroom C (7Up Room)',
    shortLabel: 'Bedroom C',
    dimensionsText: "13.7' × 12.0'",
    areaSqFt: 164,
    floor: 'cream_tile_2ft',
    floorElevation: 0.0,
    bounds: [{ x1: S(5.8), z1: S(33.6), x2: S(17.2), z2: S(43.6) }],
    focusCenter: [S(10.2), S(37.6)],
    orbitCamPos: [1.0, 13.5, 55.0],
    walkYaw: -Math.PI * 0.65,
  },
  {
    id: 'balcony_2',
    label: 'Balcony 2 (South)',
    shortLabel: 'Balcony 2',
    dimensionsText: "13.7' × 3.8'",
    areaSqFt: 52,
    floor: 'matte_tile_1ft',
    floorElevation: -0.05,
    isBalcony: true,
    bounds: [{ x1: S(5.8), z1: S(43.6), x2: S(17.2), z2: S(46.8) }],
    focusCenter: [S(11.5), S(45.2)],
    orbitCamPos: [23.0, 11.0, 62.5],
    walkYaw: -Math.PI * 0.5,
  },
];

export const STRUCTURAL_ELEMENTS: StructuralSpec[] = [
  {
    id: 'col_bed_a',
    type: 'column',
    label: 'Bedroom A NW Column',
    room: 'bedroom_a',
    x1: S(0.0),
    z1: S(0.0),
    x2: S(1.1),
    z2: S(1.1),
    y1: 0.0,
    y2: 9.5,
  },
  {
    id: 'col_bed_b',
    type: 'column',
    label: 'Bedroom B NE Column',
    room: 'bedroom_b',
    x1: S(15.9),
    z1: S(11.3),
    x2: S(17.2),
    z2: S(12.25),
    y1: 0.0,
    y2: 9.5,
  },
  {
    id: 'beam_living_dining',
    type: 'ceiling_beam',
    label: 'Living–Dining Beam',
    x1: S(0.0),
    z1: S(21.8) - 0.4,
    x2: S(8.8),
    z2: S(21.8) + 0.4,
    y1: 8.2,
    y2: 9.5,
  },
  {
    id: 'loft_att_bath',
    type: 'loft_cabinet',
    label: 'Attached Bath Loft Cabinet',
    room: 'bedroom_a',
    x1: S(12.5) - 0.35,
    z1: S(5.2),
    x2: S(12.5) + 0.35,
    z2: S(7.7),
    y1: 7.2,
    y2: 9.2,
  },
  {
    id: 'loft_com_bath',
    type: 'loft_cabinet',
    label: 'Common Bath Loft Cabinet',
    room: 'dining_area',
    x1: S(10.5) - 0.35,
    z1: S(31.0),
    x2: S(10.5) + 0.35,
    z2: S(33.5),
    y1: 7.2,
    y2: 9.2,
  },
];

export const DOORS: DoorSpec[] = [
  {
    id: 'main_entry',
    label: 'Main Entry Door',
    type: 'wood_door_carved',
    axis: 'z',
    wallCoord: S(33.6),
    start: S(0.3),
    end: S(3.7),
    height: 7.0,
    hinge: 'west',
    swingDir: 'north_inward',
    outwardOffset: 0.15,
  },
  {
    id: 'door_bed_a',
    label: 'Bedroom A Door',
    type: 'wood_door_curtain',
    axis: 'z',
    wallCoord: S(11.3),
    start: S(2.8),
    end: S(5.8),
    height: 7.0,
    hinge: 'west',
    swingDir: 'north_inward',
  },
  {
    id: 'door_balc_1',
    label: 'Balcony 1 Door',
    type: 'pvc_leaf_door',
    axis: 'x',
    wallCoord: S(13.2),
    start: S(2.0),
    end: S(4.5),
    height: 6.8,
    hinge: 'south',
    swingDir: 'east_outward',
    outwardOffset: 0.15,
  },
  {
    id: 'door_att_bath',
    label: 'Attached Bath Door',
    type: 'pvc_leaf_door',
    axis: 'x',
    wallCoord: S(12.5),
    start: S(5.2),
    end: S(7.7),
    height: 6.8,
    hinge: 'north',
    swingDir: 'east_inward',
  },
  {
    id: 'door_bed_b',
    label: 'Bedroom B Door',
    type: 'wood_door_curtain',
    axis: 'x',
    wallCoord: S(8.8),
    start: S(18.5),
    end: S(21.5),
    height: 7.0,
    hinge: 'south',
    swingDir: 'east_inward',
  },
  {
    id: 'door_com_bath',
    label: 'Common Bath Door',
    type: 'pvc_leaf_door',
    axis: 'x',
    wallCoord: S(10.5),
    start: S(31.0),
    end: S(33.5),
    height: 6.8,
    hinge: 'south',
    swingDir: 'east_inward',
  },
  {
    id: 'door_bed_c',
    label: 'Bedroom C Door',
    type: 'wood_door_curtain',
    axis: 'z',
    wallCoord: S(33.6),
    start: S(6.1),
    end: S(9.1),
    height: 7.0,
    hinge: 'west',
    swingDir: 'south_inward',
  },
  {
    id: 'door_balc_2',
    label: 'Balcony 2 Door',
    type: 'pvc_leaf_door',
    axis: 'z',
    wallCoord: S(43.6),
    start: S(6.3),
    end: S(8.8),
    height: 6.8,
    hinge: 'west',
    swingDir: 'south_outward',
    outwardOffset: 0.15,
  },
];

export const ARCHWAYS: ArchwaySpec[] = [
  {
    id: 'arch_kitchen',
    label: 'Kitchen Archway',
    axis: 'x',
    wallCoord: S(10.5),
    start: S(26.0),
    end: S(29.0),
    height: 7.2,
  },
];

export const WINDOWS: WindowSpec[] = [
  {
    id: 'win_bed_a_n',
    label: 'Bedroom A North Window',
    type: 'grilled_window',
    axis: 'z',
    wallCoord: S(0.0),
    start: S(3.5),
    end: S(7.5),
    y1: 2.5,
    y2: 7.0,
    outwardOffset: -0.15,
  },
  {
    id: 'win_bed_a_w',
    label: 'Bedroom A West Window',
    type: 'grilled_window',
    axis: 'x',
    wallCoord: S(0.0),
    start: S(4.5),
    end: S(8.5),
    y1: 2.5,
    y2: 7.0,
    outwardOffset: -0.15,
  },
  {
    id: 'win_bed_b_e',
    label: 'Bedroom B East Window',
    type: 'grilled_window',
    axis: 'x',
    wallCoord: S(17.2),
    start: S(14.0),
    end: S(18.5),
    y1: 2.5,
    y2: 7.0,
    outwardOffset: 0.15,
  },
  {
    id: 'win_dining_w',
    label: 'Dining West Window',
    type: 'grilled_window',
    axis: 'x',
    wallCoord: S(-2.0),
    start: S(22.8),
    end: S(27.2),
    y1: 2.5,
    y2: 7.0,
    outwardOffset: -0.15,
  },
  {
    id: 'win_kitchen_e',
    label: 'Kitchen East Window',
    type: 'grilled_window',
    axis: 'x',
    wallCoord: S(17.2),
    start: S(23.5),
    end: S(27.5),
    y1: 3.0,
    y2: 7.0,
    outwardOffset: 0.15,
  },
  {
    id: 'win_bed_c_e',
    label: 'Bedroom C East Window',
    type: 'grilled_window',
    axis: 'x',
    wallCoord: S(17.2),
    start: S(36.2),
    end: S(39.8),
    y1: 2.5,
    y2: 7.0,
    outwardOffset: 0.15,
  },
  {
    id: 'win_bed_c_s',
    label: 'Bedroom C South Window',
    type: 'grilled_window',
    axis: 'z',
    wallCoord: S(43.6),
    start: S(10.8),
    end: S(16.2),
    y1: 2.5,
    y2: 7.0,
    outwardOffset: 0.15,
  },
  {
    id: 'vent_att_bath',
    label: 'Attached Bath Exhaust Vent',
    type: 'exhaust_window',
    axis: 'x',
    wallCoord: S(17.2),
    start: S(5.5),
    end: S(7.5),
    y1: 6.8,
    y2: 8.4,
    outwardOffset: 0.15,
  },
  {
    id: 'vent_com_bath',
    label: 'Common Bath Exhaust Vent',
    type: 'exhaust_window',
    axis: 'x',
    wallCoord: S(17.2),
    start: S(31.2),
    end: S(32.8),
    y1: 6.8,
    y2: 8.3,
    outwardOffset: 0.15,
  },
];

export const BALCONY_GRILLES: BalconyGrilleSegment[] = [
  {
    id: 'balc1_north',
    balconyId: 'balcony_1',
    axis: 'z',
    wallCoord: S(0.0),
    start: S(13.2),
    end: S(17.2),
    parapetH: 3.0,
    outwardNormal: -1,
  },
  {
    id: 'balc1_east',
    balconyId: 'balcony_1',
    axis: 'x',
    wallCoord: S(17.2),
    start: S(0.0),
    end: S(4.8),
    parapetH: 3.0,
    outwardNormal: 1,
  },
  {
    id: 'balc2_south',
    balconyId: 'balcony_2',
    axis: 'z',
    wallCoord: S(46.8),
    start: S(5.8),
    end: S(17.2),
    parapetH: 3.0,
    outwardNormal: 1,
  },
  {
    id: 'balc2_east',
    balconyId: 'balcony_2',
    axis: 'x',
    wallCoord: S(17.2),
    start: S(43.6),
    end: S(46.8),
    parapetH: 3.0,
    outwardNormal: 1,
  },
  {
    id: 'balc2_west',
    balconyId: 'balcony_2',
    axis: 'x',
    wallCoord: S(5.8),
    start: S(43.6),
    end: S(46.8),
    parapetH: 3.0,
    outwardNormal: -1,
  },
];

const EXT_T = 0.3;
const INT_T = 0.2;

export const WALL_SEGMENTS: WallSegmentSpec[] = [
  // ---- HORIZONTAL WALLS (constant Z, spanning X) ----
  {
    id: 'w_z0_bed_a',
    axis: 'z',
    coord: S(0.0),
    start: S(0.0),
    end: S(13.2),
    thickness: EXT_T,
    negFinish: 'plaster_exterior',
    posFinish: 'plaster_interior',
    isExterior: true,
    openings: [{ start: S(3.5), end: S(7.5), y1: 2.5, y2: 7.0 }],
  },
  {
    id: 'w_z4_8_alcove_bath',
    axis: 'z',
    coord: S(4.8),
    start: S(12.5),
    end: S(13.2),
    thickness: INT_T,
    negFinish: 'plaster_interior',
    posFinish: 'white_marble_tile',
  },
  {
    id: 'w_z4_8_balc1_bath',
    axis: 'z',
    coord: S(4.8),
    start: S(13.2),
    end: S(17.2),
    thickness: EXT_T,
    negFinish: 'plaster_exterior',
    posFinish: 'white_marble_tile',
    isExterior: true,
  },
  {
    id: 'w_z11_3_beda_living',
    axis: 'z',
    coord: S(11.3),
    start: S(0.0),
    end: S(8.8),
    thickness: INT_T,
    negFinish: 'plaster_interior',
    posFinish: 'plaster_interior',
    openings: [{ start: S(2.8), end: S(5.8), y1: 0.0, y2: 7.0 }],
  },
  {
    id: 'w_z11_3_beda_bedb',
    axis: 'z',
    coord: S(11.3),
    start: S(8.8),
    end: S(12.5),
    thickness: INT_T,
    negFinish: 'plaster_interior',
    posFinish: 'plaster_interior',
  },
  {
    id: 'w_z11_3_bath_bedb',
    axis: 'z',
    coord: S(11.3),
    start: S(12.5),
    end: S(17.2),
    thickness: INT_T,
    negFinish: 'white_marble_tile',
    posFinish: 'plaster_interior',
  },
  {
    id: 'w_z21_8_dining_step',
    axis: 'z',
    coord: S(21.8),
    start: S(-2.0),
    end: S(0.0),
    thickness: EXT_T,
    negFinish: 'plaster_exterior',
    posFinish: 'plaster_interior',
    isExterior: true,
  },
  {
    id: 'w_z21_8_bedb_dining',
    axis: 'z',
    coord: S(21.8),
    start: S(8.8),
    end: S(10.5),
    thickness: INT_T,
    negFinish: 'plaster_interior',
    posFinish: 'plaster_interior',
  },
  {
    id: 'w_z21_8_bedb_kitchen',
    axis: 'z',
    coord: S(21.8),
    start: S(10.5),
    end: S(17.2),
    thickness: INT_T,
    negFinish: 'plaster_interior',
    posFinish: 'sunflower_border_tile',
  },
  {
    id: 'w_z29_kitchen_combath',
    axis: 'z',
    coord: S(29.0),
    start: S(10.5),
    end: S(17.2),
    thickness: INT_T,
    negFinish: 'sunflower_border_tile',
    posFinish: 'white_marble_tile',
  },
  {
    id: 'w_z33_6_main_entry',
    axis: 'z',
    coord: S(33.6),
    start: S(-2.0),
    end: S(5.8),
    thickness: EXT_T,
    negFinish: 'plaster_interior',
    posFinish: 'plaster_exterior',
    isExterior: true,
    openings: [{ start: S(0.3), end: S(3.7), y1: 0.0, y2: 7.0 }],
  },
  {
    id: 'w_z33_6_dining_bedc',
    axis: 'z',
    coord: S(33.6),
    start: S(5.8),
    end: S(10.5),
    thickness: INT_T,
    negFinish: 'plaster_interior',
    posFinish: 'plaster_interior',
    openings: [{ start: S(6.1), end: S(9.1), y1: 0.0, y2: 7.0 }],
  },
  {
    id: 'w_z33_6_combath_bedc',
    axis: 'z',
    coord: S(33.6),
    start: S(10.5),
    end: S(17.2),
    thickness: INT_T,
    negFinish: 'white_marble_tile',
    posFinish: 'plaster_interior',
  },
  {
    id: 'w_z43_6_bedc_balc2',
    axis: 'z',
    coord: S(43.6),
    start: S(5.8),
    end: S(17.2),
    thickness: EXT_T,
    negFinish: 'plaster_interior',
    posFinish: 'plaster_exterior',
    isExterior: true,
    openings: [
      { start: S(6.3), end: S(8.8), y1: 0.0, y2: 6.8 },
      { start: S(10.8), end: S(16.2), y1: 2.5, y2: 7.0 },
    ],
  },

  // ---- VERTICAL WALLS (constant X, spanning Z) ----
  {
    id: 'w_xm2_dining_w',
    axis: 'x',
    coord: S(-2.0),
    start: S(21.8),
    end: S(33.6),
    thickness: EXT_T,
    negFinish: 'plaster_exterior',
    posFinish: 'plaster_interior',
    isExterior: true,
    openings: [{ start: S(22.8), end: S(27.2), y1: 2.5, y2: 7.0 }],
  },
  {
    id: 'w_x0_beda_w',
    axis: 'x',
    coord: S(0.0),
    start: S(0.0),
    end: S(11.3),
    thickness: EXT_T,
    negFinish: 'plaster_exterior',
    posFinish: 'plaster_interior',
    isExterior: true,
    openings: [{ start: S(4.5), end: S(8.5), y1: 2.5, y2: 7.0 }],
  },
  {
    id: 'w_x0_living_w',
    axis: 'x',
    coord: S(0.0),
    start: S(11.3),
    end: S(21.8),
    thickness: EXT_T,
    negFinish: 'plaster_exterior',
    posFinish: 'plaster_interior',
    isExterior: true,
  },
  {
    id: 'w_x5_8_bedc_w',
    axis: 'x',
    coord: S(5.8),
    start: S(33.6),
    end: S(43.6),
    thickness: EXT_T,
    negFinish: 'plaster_exterior',
    posFinish: 'plaster_interior',
    isExterior: true,
  },
  {
    id: 'w_x8_8_living_bedb',
    axis: 'x',
    coord: S(8.8),
    start: S(11.3),
    end: S(21.8),
    thickness: INT_T,
    negFinish: 'plaster_interior',
    posFinish: 'plaster_interior',
    openings: [{ start: S(18.5), end: S(21.5), y1: 0.0, y2: 7.0 }],
  },
  {
    id: 'w_x10_5_dining_kitchen',
    axis: 'x',
    coord: S(10.5),
    start: S(21.8),
    end: S(29.0),
    thickness: INT_T,
    negFinish: 'sunflower_border_tile',
    posFinish: 'sunflower_border_tile',
    openings: [{ start: S(26.0), end: S(29.0), y1: 0.0, y2: 7.2, isArchway: true }],
  },
  {
    id: 'w_x10_5_dining_combath',
    axis: 'x',
    coord: S(10.5),
    start: S(29.0),
    end: S(33.6),
    thickness: INT_T,
    negFinish: 'sunflower_border_tile',
    posFinish: 'white_marble_tile',
    openings: [{ start: S(31.0), end: S(33.5), y1: 0.0, y2: 6.8 }],
  },
  {
    id: 'w_x12_5_beda_attbath',
    axis: 'x',
    coord: S(12.5),
    start: S(4.8),
    end: S(11.3),
    thickness: INT_T,
    negFinish: 'plaster_interior',
    posFinish: 'white_marble_tile',
    openings: [{ start: S(5.2), end: S(7.7), y1: 0.0, y2: 6.8 }],
  },
  {
    id: 'w_x13_2_beda_balc1',
    axis: 'x',
    coord: S(13.2),
    start: S(0.0),
    end: S(4.8),
    thickness: EXT_T,
    negFinish: 'plaster_interior',
    posFinish: 'plaster_exterior',
    isExterior: true,
    openings: [{ start: S(2.0), end: S(4.5), y1: 0.0, y2: 6.8 }],
  },
  {
    id: 'w_x17_2_attbath_e',
    axis: 'x',
    coord: S(17.2),
    start: S(4.8),
    end: S(11.3),
    thickness: EXT_T,
    negFinish: 'white_marble_tile',
    posFinish: 'plaster_exterior',
    isExterior: true,
    openings: [{ start: S(5.5), end: S(7.5), y1: 6.8, y2: 8.4 }],
  },
  {
    id: 'w_x17_2_bedb_e',
    axis: 'x',
    coord: S(17.2),
    start: S(11.3),
    end: S(21.8),
    thickness: EXT_T,
    negFinish: 'plaster_interior',
    posFinish: 'plaster_exterior',
    isExterior: true,
    openings: [{ start: S(14.0), end: S(18.5), y1: 2.5, y2: 7.0 }],
  },
  {
    id: 'w_x17_2_kitchen_e',
    axis: 'x',
    coord: S(17.2),
    start: S(21.8),
    end: S(29.0),
    thickness: EXT_T,
    negFinish: 'sunflower_border_tile',
    posFinish: 'plaster_exterior',
    isExterior: true,
    openings: [{ start: S(23.5), end: S(27.5), y1: 3.0, y2: 7.0 }],
  },
  {
    id: 'w_x17_2_combath_e',
    axis: 'x',
    coord: S(17.2),
    start: S(29.0),
    end: S(33.6),
    thickness: EXT_T,
    negFinish: 'white_marble_tile',
    posFinish: 'plaster_exterior',
    isExterior: true,
    openings: [{ start: S(31.2), end: S(32.8), y1: 6.8, y2: 8.3 }],
  },
  {
    id: 'w_x17_2_bedc_e',
    axis: 'x',
    coord: S(17.2),
    start: S(33.6),
    end: S(43.6),
    thickness: EXT_T,
    negFinish: 'plaster_interior',
    posFinish: 'plaster_exterior',
    isExterior: true,
    openings: [{ start: S(36.2), end: S(39.8), y1: 2.5, y2: 7.0 }],
  },
];

export const OVERVIEW_CAMERA = {
  position: [-27.5, 25.5, 31.5] as [number, number, number],
  target: [S(7.6), 2.0, S(23.2)] as [number, number, number],
};

export function findRoomAtPoint(x: number, z: number): RoomSpec | null {
  for (const room of ROOMS) {
    for (const b of room.bounds) {
      if (x >= b.x1 && x <= b.x2 && z >= b.z1 && z <= b.z2) {
        return room;
      }
    }
  }
  return null;
}
