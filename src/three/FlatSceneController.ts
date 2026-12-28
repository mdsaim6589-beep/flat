import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  DOORS,
  FLAT_META,
  FLOOR_SCALE,
  FocusTargetId,
  OVERVIEW_CAMERA,
  ROOMS,
  WINDOWS,
  findRoomAtPoint,
} from '../blueprint/flatData';
import { AmbientOcclusionBuildResult, buildAmbientOcclusion } from './buildAmbientOcclusion';
import { buildBedroomFurniture } from './buildFurnitureBedrooms';
import { buildLivingKitchenBathFurniture } from './buildFurnitureLivingKitchenBath';
import { buildAllOpenings, DOOR_RAYCAST_LAYER, InteractiveDoorRig } from './buildOpenings';
import { buildFlatShell, CollisionBox } from './buildShell';
import {
  createDroneTourTrack,
  DroneTourTrack,
  startCanvasDroneRecording,
  triggerBlobDownload,
  VideoRecorderHandle,
} from './droneTour';
import { createFurnitureMaterialLab, FurnitureMaterialLab } from './furnitureMaterials';
import { createMaterialLibrary, MaterialLibrary } from './materials';
import {
  batchStaticMeshesByMaterial,
  ensureUv2OnSubtree,
  SHARED_SSS_UNIFORMS,
} from './proceduralPbr';

export type NavMode = 'orbit' | 'walk' | 'drone';
export type CeilingMode = 'cutaway' | 'full' | 'low';
export type SunPreset = 'morning' | 'noon' | 'afternoon' | 'evening';
export type QualityMode = 'hd' | 'mobile';

declare global {
  interface Window {
    __FLAT_MOBILE_PRESET__?: boolean;
  }
}

export function detectRecommendedQuality(): QualityMode {
  if (typeof window === 'undefined') return 'hd';
  if (window.__FLAT_MOBILE_PRESET__) return 'mobile';
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('mobile') === '1' || params.get('quality') === 'mobile') return 'mobile';
    if (params.get('quality') === 'hd') return 'hd';
  } catch {
    // ignore malformed query string
  }
  const ua = navigator.userAgent || '';
  const isMobileUa = /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(ua);
  const isCoarseSmall =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches &&
    window.innerWidth < 1024;
  return isMobileUa || isCoarseSmall ? 'mobile' : 'hd';
}

export interface HoveredDoorInfo {
  id: string;
  label: string;
  isOpen: boolean;
}

export interface DroneStatus {
  active: boolean;
  recording: boolean;
  progress: number;
}

export interface ControllerCallbacks {
  onDoorsChange: (states: Record<string, boolean>) => void;
  onHoverDoor: (info: HoveredDoorInfo | null) => void;
  onActiveRoomChange: (target: FocusTargetId) => void;
  onCeilingModeChange: (mode: CeilingMode) => void;
  onNavModeChange: (mode: NavMode) => void;
  onDroneStatusChange: (status: DroneStatus) => void;
  onStatusMessage: (message: string | null) => void;
  onLightsChange: (on: boolean) => void;
  onContextLost: (lost: boolean) => void;
}

interface LightingRigPreset {
  pos: [number, number, number];
  color: number;
  intensity: number;
  sky: number;
  skyTop: number;
  skyHorizon: number;
  skyGround: number;
  sunGlowStrength: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  fillIntensity: number;
  envIntensity: number;
  shaftOpacity: number;
  shaftColor: number;
}

const SUN_CONFIGS: Record<SunPreset, LightingRigPreset> = {
  morning: {
    pos: [62, 42, 22],
    color: 0xfff3de,
    intensity: 2.35,
    sky: 0xdce9f6,
    skyTop: 0x76b0e6,
    skyHorizon: 0xeef5fc,
    skyGround: 0xd9d5cc,
    sunGlowStrength: 0.42,
    hemiSky: 0xdcedff,
    hemiGround: 0xdfd2be,
    hemiIntensity: 0.96,
    fillIntensity: 0.42,
    envIntensity: 0.92,
    shaftOpacity: 0.36,
    shaftColor: 0xfff4d6,
  },
  noon: {
    pos: [24, 70, 34],
    color: 0xfffbf2,
    intensity: 2.42,
    sky: 0xdde9f5,
    skyTop: 0x69a5e2,
    skyHorizon: 0xecf4fc,
    skyGround: 0xdad7cf,
    sunGlowStrength: 0.32,
    hemiSky: 0xe5f2ff,
    hemiGround: 0xe3d9c8,
    hemiIntensity: 1.02,
    fillIntensity: 0.45,
    envIntensity: 0.96,
    shaftOpacity: 0.28,
    shaftColor: 0xfffcf0,
  },
  afternoon: {
    pos: [-56, 32, 52],
    color: 0xffe2b5,
    intensity: 2.25,
    sky: 0xe6e4ec,
    skyTop: 0x7fa3d4,
    skyHorizon: 0xf5e2cc,
    skyGround: 0xd5c4b0,
    sunGlowStrength: 0.52,
    hemiSky: 0xdee5f4,
    hemiGround: 0xdbC6ae,
    hemiIntensity: 0.88,
    fillIntensity: 0.36,
    envIntensity: 0.86,
    shaftOpacity: 0.44,
    shaftColor: 0xffe0a8,
  },
  evening: {
    pos: [-34, 34, -24],
    color: 0x7a9ad6,
    intensity: 0.36,
    sky: 0x141d2e,
    skyTop: 0x0a1120,
    skyHorizon: 0x1d2c47,
    skyGround: 0x111722,
    sunGlowStrength: 0.0,
    hemiSky: 0x2a3b5c,
    hemiGround: 0x261d17,
    hemiIntensity: 0.32,
    fillIntensity: 0.1,
    envIntensity: 0.28,
    shaftOpacity: 0.0,
    shaftColor: 0x3b537a,
  },
};

const EYE_HEIGHT = 5.1;
const PLAYER_RADIUS = 0.44;
const SECTION_CLIP_Y = 4.55;

// Pre-allocated math helpers (zero GC inside animation loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _targetSunPos = new THREE.Vector3();
const _targetSunColor = new THREE.Color();
const _targetSkyColor = new THREE.Color();
const _targetSkyTop = new THREE.Color();
const _targetSkyHorizon = new THREE.Color();
const _targetSkyGround = new THREE.Color();
const _targetHemiSky = new THREE.Color();
const _targetHemiGround = new THREE.Color();
const _targetShaftColor = new THREE.Color();
const _sunDirNorm = new THREE.Vector3();
const _walkEuler = new THREE.Euler(0, 0, 0, 'YXZ');

interface SunShaftEntry {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  outwardNormal: THREE.Vector3;
}

function createWindowSunShaftTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  // Soft bright sunbeam gradient falling inward from window edge (y=0) into room (y=h)
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, 'rgba(255, 250, 232, 0.0)');
  grad.addColorStop(0.07, 'rgba(255, 250, 235, 0.92)');
  grad.addColorStop(0.38, 'rgba(255, 246, 222, 0.72)');
  grad.addColorStop(0.75, 'rgba(255, 240, 208, 0.26)');
  grad.addColorStop(1.0, 'rgba(255, 236, 198, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft lateral vignette at left/right window jamb edges
  ctx.globalCompositeOperation = 'destination-in';
  const sideGrad = ctx.createLinearGradient(0, 0, w, 0);
  sideGrad.addColorStop(0.0, 'rgba(0,0,0,0)');
  sideGrad.addColorStop(0.08, 'rgba(0,0,0,1)');
  sideGrad.addColorStop(0.92, 'rgba(0,0,0,1)');
  sideGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = sideGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle window mullion & security grille shadow strips across the sunbeam
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  // Central vertical sliding-sash mullion shadow
  ctx.fillRect(w * 0.485, 0, w * 0.03, h);
  // Subtle grille bar shadows (vertical & horizontal)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  for (let i = 1; i <= 5; i++) {
    ctx.fillRect((w * i) / 6 - 3, 0, 6, h);
  }
  for (let j = 1; j <= 4; j++) {
    ctx.fillRect(0, (h * j) / 5 - 3, w, 6);
  }
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSkyDomeMaterial(initial: LightingRigPreset): THREE.ShaderMaterial {
  const sunDir = new THREE.Vector3(...initial.pos).normalize();
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(initial.skyTop) },
      uHorizonColor: { value: new THREE.Color(initial.skyHorizon) },
      uGroundColor: { value: new THREE.Color(initial.skyGround) },
      uSunDir: { value: sunDir },
      uSunGlowColor: { value: new THREE.Color(initial.color) },
      uSunGlowStrength: { value: initial.sunGlowStrength },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunGlowColor;
      uniform float uSunGlowStrength;
      varying vec3 vWorldDir;
      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = dir.y;
        vec3 col;
        if (h >= 0.0) {
          float t = pow(clamp(h, 0.0, 1.0), 0.58);
          col = mix(uHorizonColor, uTopColor, t);
        } else {
          float g = pow(clamp(-h * 2.4, 0.0, 1.0), 0.75);
          col = mix(uHorizonColor, uGroundColor, g);
        }
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float halo = pow(sunDot, 10.0) * 0.45 + pow(sunDot, 72.0) * 0.55;
        col += uSunGlowColor * halo * uSunGlowStrength;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class FlatSceneController {
  private container: HTMLElement;
  private callbacks: ControllerCallbacks;
  private isSoftwareGl: boolean;
  private isMobileMode: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private materials: MaterialLibrary;
  private furnitureMaterials: FurnitureMaterialLab;
  private ceilingGroup: THREE.Group;
  private ceilingLampMat: THREE.MeshStandardMaterial;
  private ceilingFanRotors: THREE.Group[] = [];
  private doorRigs: Map<string, InteractiveDoorRig>;
  private doorHitMeshes: THREE.Mesh[];
  private colliders: CollisionBox[];
  private disposables: THREE.BufferGeometry[] = [];
  private disposableMaterials: THREE.Material[] = [];
  private envTexture: THREE.Texture;
  private skyDomeMat: THREE.ShaderMaterial;
  private sunShaftTex: THREE.CanvasTexture | null = null;
  private sunShafts: SunShaftEntry[] = [];
  private aoResult: AmbientOcclusionBuildResult;
  private shadowDirty = true;
  private lightingSettled = true;

  // Drone cinematic tour & video recorder state
  private droneTrack: DroneTourTrack = createDroneTourTrack();
  private droneElapsed = 0;
  private droneRecording = false;
  private droneLastEmit = 0;
  private dronePosBuf = new THREE.Vector3();
  private droneLookBuf = new THREE.Vector3();
  private droneSmoothedLook = new THREE.Vector3();
  private videoRecorder: VideoRecorderHandle | null = null;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fillLight: THREE.DirectionalLight;
  private roomPointLights: THREE.PointLight[] = [];
  private pcGlowLight: THREE.PointLight | null = null;
  private clipPlane: THREE.Plane;

  private navMode: NavMode = 'orbit';
  private ceilingMode: CeilingMode = 'cutaway';
  private sunPreset: SunPreset = 'morning';
  private lightsOn = false;
  private currentFocus: FocusTargetId = 'overview';

  // Smooth orbit camera transition state
  private camTransitionActive = false;
  private camGoalPos = new THREE.Vector3(...OVERVIEW_CAMERA.position);
  private camGoalTarget = new THREE.Vector3(...OVERVIEW_CAMERA.target);

  // First-person walkthrough state
  private walkPos = new THREE.Vector3(5.2 * FLOOR_SCALE, EYE_HEIGHT, 28.0 * FLOOR_SCALE);
  private walkYaw = 0;
  private walkPitch = -0.02;
  private walkVel = new THREE.Vector3();
  private keysPressed = new Set<string>();
  private virtualForward = 0;
  private virtualStrafe = 0;
  private isDraggingLook = false;
  private pointerDownPos = { x: 0, y: 0 };
  private lastPointerPos = { x: 0, y: 0 };
  private pointerMovedSq = 0;

  // Raycasting state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private lastHoverCheck = 0;
  private hoveredDoorId: string | null = null;

  // Coalesced render loop state
  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private lastTime = performance.now();
  private disposed = false;

  // Bound DOM listeners
  private boundResize: () => void;
  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerUp: (e: PointerEvent) => void;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;
  private boundVisibilityChange: () => void;

  constructor(
    container: HTMLElement,
    callbacks: ControllerCallbacks,
    qualityMode: QualityMode = 'hd',
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();
    this.isMobileMode = qualityMode === 'mobile';

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    // 1. Renderer setup (Mobile Lite disables MSAA, caps DPR to 1.0, and uses fast BasicShadowMap)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isMobileMode,
      powerPreference: this.isMobileMode ? 'default' : 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl || this.isMobileMode ? 1 : Math.min(window.devicePixelRatio, 1.5),
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = this.isMobileMode
      ? THREE.BasicShadowMap
      : THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = !this.isSoftwareGl;
    this.renderer.localClippingEnabled = true;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 2. Scene, horizon fog & Studio RoomEnvironment IBL
    this.scene = new THREE.Scene();
    const initialSun = SUN_CONFIGS[this.sunPreset];
    this.scene.background = new THREE.Color(initialSun.sky);
    this.scene.fog = new THREE.Fog(initialSun.sky, 105, 240);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = initialSun.envIntensity;
    pmremGenerator.dispose();

    // Soft atmospheric sky gradient dome (no exterior buildings, pure sunlit sky)
    const skyDomeGeo = new THREE.SphereGeometry(185, 24, 16);
    this.disposables.push(skyDomeGeo);
    this.skyDomeMat = createSkyDomeMaterial(initialSun);
    const skyDome = new THREE.Mesh(skyDomeGeo, this.skyDomeMat);
    skyDome.position.set(FLAT_META.center.x, 0, FLAT_META.center.z);
    skyDome.renderOrder = -10;
    this.scene.add(skyDome);

    // 3. Camera & OrbitControls
    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.2, 340);
    this.camera.position.set(...OVERVIEW_CAMERA.position);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...OVERVIEW_CAMERA.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minDistance = 2.0;
    this.controls.maxDistance = 105;
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.camTransitionActive = false;
    });
    this.controls.addEventListener('change', () => {
      this.requestRender();
    });

    // 4. Daylight & Evening Architectural Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(
      initialSun.hemiSky,
      initialSun.hemiGround,
      initialSun.hemiIntensity,
    );
    this.hemiLight.position.set(FLAT_META.center.x, 48, FLAT_META.center.z);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(initialSun.color, initialSun.intensity);
    this.sunLight.position.set(...initialSun.pos);
    this.sunLight.target.position.set(FLAT_META.center.x, 0, FLAT_META.center.z);
    this.sunLight.castShadow = !this.isSoftwareGl;
    if (this.isMobileMode) {
      this.sunLight.shadow.mapSize.set(512, 512);
    } else {
      this.sunLight.shadow.mapSize.set(1536, 1536);
      this.sunLight.shadow.radius = 3.5;
    }
    this.sunLight.shadow.camera.near = 8;
    this.sunLight.shadow.camera.far = 140;
    this.sunLight.shadow.camera.left = -28;
    this.sunLight.shadow.camera.right = 28;
    this.sunLight.shadow.camera.top = 36;
    this.sunLight.shadow.camera.bottom = -36;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = this.isMobileMode ? 0.06 : 0.035;
    this.scene.add(this.sunLight, this.sunLight.target);

    // Initialize shared Subsurface Scattering sun uniforms
    SHARED_SSS_UNIFORMS.uSunDir.value.set(...initialSun.pos).normalize();
    SHARED_SSS_UNIFORMS.uSunColor.value.setHex(initialSun.color);
    SHARED_SSS_UNIFORMS.uSunStrength.value = 1.0;

    this.fillLight = new THREE.DirectionalLight(0xd4e5ff, initialSun.fillIntensity);
    this.fillLight.position.set(-40, 28, -22);
    this.fillLight.target.position.set(FLAT_META.center.x, 2, FLAT_META.center.z);
    this.scene.add(this.fillLight, this.fillLight.target);

    // Warm indoor ceiling PointLights (2 wide lights in Mobile Lite, 4 in HD — compiled once, zero hitch)
    const S = (v: number) => v * FLOOR_SCALE;
    const lampAnchors: [number, number, number][] = this.isMobileMode
      ? [
          [S(7.8), 8.5, S(12.2)], // North half (Bed A, Living, Bed B)
          [S(8.4), 8.5, S(31.5)], // South half (Dining, Kitchen, Baths, Bed C)
        ]
      : [
          [S(6.4), 8.5, S(5.8)], // Bedroom A & North
          [S(8.4), 8.5, S(16.6)], // Living Room & Bedroom B
          [S(7.6), 8.5, S(27.6)], // Dining Area, Kitchen & Baths
          [S(11.6), 8.5, S(38.6)], // Bedroom C
        ];
    for (const [lx, ly, lz] of lampAnchors) {
      const pt = new THREE.PointLight(
        0xffdfb4,
        0,
        this.isMobileMode ? 44 : 32,
        this.isMobileMode ? 1.35 : 1.48,
      );
      pt.position.set(lx, ly, lz);
      this.scene.add(pt);
      this.roomPointLights.push(pt);
    }

    // 5. Materials + Local Section Clipping Plane
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.materials = createMaterialLibrary(maxAniso, this.isSoftwareGl, this.isMobileMode);
    this.furnitureMaterials = createFurnitureMaterialLab(
      maxAniso,
      this.isSoftwareGl,
      this.isMobileMode,
    );
    this.clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 100);
    this.attachClippingToBuildingMaterials();

    // 6. Build Expanded Shell, Openings & All 30 Ultra-Detailed Furniture Pieces
    const shell = buildFlatShell(this.materials);
    const openings = buildAllOpenings(this.materials);
    const bedroomFurn = buildBedroomFurniture(this.furnitureMaterials, this.disposables);
    const livingKitchenFurn = buildLivingKitchenBathFurniture(
      this.furnitureMaterials,
      this.disposables,
    );

    shell.furnitureGroup.add(bedroomFurn.group, livingKitchenFurn);

    // Subtle cool-cyan glow light emanating from Bedroom B PC monitor (HD only; emissive screen still glows on mobile)
    if (!this.isMobileMode) {
      this.pcGlowLight = new THREE.PointLight(0x4cc9f0, 1.35, 8.5, 1.8);
      this.pcGlowLight.position.copy(bedroomFurn.pcGlowPos);
      this.scene.add(this.pcGlowLight);
    }

    this.ceilingGroup = shell.ceilingGroup;
    this.ceilingLampMat = shell.ceilingLampMat;
    this.ceilingFanRotors = shell.ceilingFanRotors;
    this.ceilingLampMat.emissiveIntensity = 0.25;
    this.ceilingGroup.visible = false;
    this.doorRigs = openings.doorRigs;
    this.doorHitMeshes = openings.doorHitMeshes;
    this.colliders = [...shell.colliders, ...openings.colliders];
    this.disposables.push(...shell.disposables, ...openings.disposables);
    this.disposableMaterials.push(...openings.disposeMaterials);

    // Build zero-cost baked room perimeter, ceiling cove, and grounded furniture contact AO
    this.aoResult = buildAmbientOcclusion([bedroomFurn.group, livingKitchenFurn]);
    shell.root.add(this.aoResult.floorAoGroup);
    this.ceilingGroup.add(this.aoResult.ceilingAoGroup);
    this.disposables.push(...this.aoResult.disposables);

    // Spinning ceiling fans never need to trigger shadow map re-renders
    for (const rotor of this.ceilingFanRotors) {
      rotor.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.castShadow = false;
      });
    }

    this.scene.add(shell.root);
    this.scene.add(openings.group);

    // Populate uv2 for HD material aoMaps and batch static geometry by material to slash draw calls
    if (!this.isMobileMode) {
      ensureUv2OnSubtree(shell.root);
      ensureUv2OnSubtree(openings.group);
    }

    const shellSkip = new Set<THREE.Object3D>([this.ceilingGroup]);
    batchStaticMeshesByMaterial(shell.root, shellSkip, this.disposables);

    const ceilingSkip = new Set<THREE.Object3D>(this.ceilingFanRotors);
    batchStaticMeshesByMaterial(this.ceilingGroup, ceilingSkip, this.disposables);

    const openingsSkip = new Set<THREE.Object3D>(this.doorHitMeshes);
    for (const rig of this.doorRigs.values()) {
      openingsSkip.add(rig.pivot);
    }
    batchStaticMeshesByMaterial(openings.group, openingsSkip, this.disposables);

    // Subtle sunlit window floor reflection bands across glossy cream tiles (skipped in Mobile Lite to save blend fillrate)
    if (!this.isMobileMode) {
      this.sunShaftTex = createWindowSunShaftTexture();
      this.buildWindowSunShafts(initialSun);
    }

    this.raycaster.layers.set(DOOR_RAYCAST_LAYER);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 7. Bind Events
    this.boundResize = this.handleResize.bind(this);
    this.boundPointerDown = this.handlePointerDown.bind(this);
    this.boundPointerMove = this.handlePointerMove.bind(this);
    this.boundPointerUp = this.handlePointerUp.bind(this);
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundContextLost = (e: Event) => {
      e.preventDefault();
      this.callbacks.onContextLost(true);
    };
    this.boundContextRestored = () => {
      this.callbacks.onContextLost(false);
      this.requestRender();
    };
    this.boundVisibilityChange = () => {
      if (!document.hidden && !this.disposed) {
        this.lastTime = performance.now();
        this.requestRender();
      }
    };

    window.addEventListener('resize', this.boundResize);
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    document.addEventListener('visibilitychange', this.boundVisibilityChange);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.boundPointerDown);
    window.addEventListener('pointermove', this.boundPointerMove);
    window.addEventListener('pointerup', this.boundPointerUp);
    canvas.addEventListener('webglcontextlost', this.boundContextLost);
    canvas.addEventListener('webglcontextrestored', this.boundContextRestored);

    this.emitDoorStates();
    this.requestRender();
  }

  private attachClippingToBuildingMaterials() {
    const planes = [this.clipPlane];
    const apply = (mat: THREE.Material, doubleSide = false) => {
      mat.clippingPlanes = planes;
      if (doubleSide) {
        mat.side = THREE.DoubleSide;
      }
    };

    Object.values(this.materials.walls).forEach((m) => apply(m, true));
    apply(this.materials.wallCap, true);
    apply(this.materials.beamPlaster, true);
    apply(this.materials.columnPlaster, true);
    apply(this.materials.woodCarved);
    apply(this.materials.woodPanel);
    apply(this.materials.woodFrame);
    apply(this.materials.pvcDoor);
    apply(this.materials.pvcFrame);
    apply(this.materials.loftWood);
    apply(this.materials.loftTrim);
    apply(this.materials.brassHardware);
    apply(this.materials.chromeRod);
    apply(this.materials.aluminumFrame);
    apply(this.materials.grilleIron);
    apply(this.materials.windowSill);
    apply(this.materials.windowGlass);
    apply(this.materials.frostedGlass);
    apply(this.materials.curtainFabric, true);
    apply(this.materials.skirting);
    apply(this.materials.ceilingFanWhite);
    apply(this.materials.parapetCap);

    // Sync section clipping plane to all furniture materials so Section cut slices tall items cleanly
    for (const fMat of this.furnitureMaterials.allMaterials) {
      fMat.clippingPlanes = planes;
    }
  }

  private buildWindowSunShafts(initial: LightingRigPreset) {
    const shaftGroup = new THREE.Group();
    shaftGroup.name = 'WindowSunShafts';

    _sunDirNorm.set(...initial.pos).normalize();

    for (const win of WINDOWS) {
      if (win.type !== 'grilled_window' || win.id === 'win_kitchen_e') continue;

      const winWidth = Math.max(0.8, win.end - win.start - 0.25);
      const shaftDepth = 5.4;
      const midSpan = (win.start + win.end) / 2;
      const outwardSign = Math.sign(win.outwardOffset || 1);
      const inwardSign = -outwardSign;

      const geo = new THREE.PlaneGeometry(winWidth, shaftDepth);
      this.disposables.push(geo);

      const outwardNormal =
        win.axis === 'x'
          ? new THREE.Vector3(outwardSign, 0, 0)
          : new THREE.Vector3(0, 0, outwardSign);

      const alignment = Math.max(0, outwardNormal.dot(_sunDirNorm));
      const weight = 0.24 + 0.76 * alignment;

      const mat = new THREE.MeshBasicMaterial({
        map: this.sunShaftTex!,
        color: initial.shaftColor,
        transparent: true,
        opacity: initial.shaftOpacity * weight,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });

      const mesh = new THREE.Mesh(geo, mat);
      // Orient plane flat on floor (y = 0.018) with UV v=1 (window edge) against the window wall
      mesh.rotation.x = -Math.PI / 2;
      if (win.axis === 'x') {
        // Window lies along Z; inwardSign > 0 means extending toward +X, < 0 toward -X
        mesh.rotation.z = inwardSign > 0 ? Math.PI / 2 : -Math.PI / 2;
        mesh.position.set(
          win.wallCoord + inwardSign * (0.36 + shaftDepth / 2),
          0.018,
          midSpan,
        );
      } else {
        // Window lies along X; inwardSign > 0 means extending toward +Z, < 0 toward -Z
        mesh.rotation.z = inwardSign > 0 ? 0 : Math.PI;
        mesh.position.set(
          midSpan,
          0.018,
          win.wallCoord + inwardSign * (0.36 + shaftDepth / 2),
        );
      }
      mesh.renderOrder = 2;
      shaftGroup.add(mesh);
      this.sunShafts.push({ mesh, material: mat, outwardNormal });
    }

    this.scene.add(shaftGroup);
  }

  // ---- Public API called from React Studio HUD ----

  public setNavMode(mode: NavMode) {
    if (mode === 'drone') {
      this.startDroneTour(false);
      return;
    }

    if (this.navMode === 'drone') {
      this.stopDroneInternal(false);
    }

    if (this.navMode === mode) return;
    this.navMode = mode;
    this.callbacks.onNavModeChange(mode);
    this.keysPressed.clear();
    this.walkVel.set(0, 0, 0);
    this.isDraggingLook = false;

    if (mode === 'walk') {
      this.controls.enabled = false;
      this.camTransitionActive = false;
      this.camera.fov = 78;
      this.camera.updateProjectionMatrix();

      const spawnRoom =
        this.currentFocus === 'overview'
          ? ROOMS.find((r) => r.id === 'dining_area')!
          : ROOMS.find((r) => r.id === this.currentFocus) ?? ROOMS[0];

      this.walkPos.set(spawnRoom.focusCenter[0], EYE_HEIGHT, spawnRoom.focusCenter[1]);
      this.walkYaw = spawnRoom.walkYaw;
      this.walkPitch = -0.02;
      this.applyWalkCameraTransform();

      if (this.ceilingMode !== 'full') {
        this.setCeilingMode('full');
        this.callbacks.onCeilingModeChange('full');
      }
      this.callbacks.onActiveRoomChange(spawnRoom.id);
    } else {
      this.controls.enabled = true;
      this.camera.fov = 48;
      this.camera.updateProjectionMatrix();

      if (this.ceilingMode === 'full') {
        this.setCeilingMode('cutaway');
        this.callbacks.onCeilingModeChange('cutaway');
      }
      this.focusRoom(this.currentFocus);
    }

    this.requestRender();
  }

  public startDroneTour(recordVideo = false) {
    if (this.videoRecorder?.isRecording()) {
      this.stopDroneTour();
      return;
    }

    this.navMode = 'drone';
    this.controls.enabled = false;
    this.camTransitionActive = false;
    this.keysPressed.clear();
    this.walkVel.set(0, 0, 0);
    this.isDraggingLook = false;
    this.droneElapsed = 0;
    this.droneRecording = false;
    this.lastTime = performance.now();

    // Indoor FPV flight: enable full roof (ceiling, lamps & spinning fans) and open all doors
    if (this.ceilingMode !== 'full') {
      this.setCeilingMode('full');
      this.callbacks.onCeilingModeChange('full');
    }
    this.setAllDoorsOpen(true);

    // Position camera immediately at frame 0 (Exterior Lobby facing Main Entry Door)
    const sample = this.droneTrack.sample(0, this.dronePosBuf, this.droneLookBuf);
    this.droneSmoothedLook.copy(sample.lookAt);
    this.camera.fov = sample.fov;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(sample.position);
    this.camera.lookAt(this.droneSmoothedLook);
    if (this.shadowDirty && !this.isSoftwareGl) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowDirty = false;
    }
    this.renderer.render(this.scene, this.camera);

    if (recordVideo) {
      const handle = startCanvasDroneRecording(
        this.renderer.domElement,
        (blob, filename) => {
          if (this.disposed) return;
          triggerBlobDownload(blob, filename);
          this.callbacks.onStatusMessage(`Drone video downloaded (${filename})`);
        },
        (msg) => {
          if (this.disposed) return;
          this.callbacks.onStatusMessage(msg);
        },
        this.isMobileMode,
      );
      if (handle) {
        this.videoRecorder = handle;
        this.droneRecording = true;
        this.callbacks.onStatusMessage('Recording indoor through-door drone video…');
      }
    }

    this.callbacks.onNavModeChange('drone');
    this.callbacks.onDroneStatusChange({
      active: true,
      recording: this.droneRecording,
      progress: 0,
    });
    this.requestRender();
  }

  public stopDroneTour() {
    if (this.navMode !== 'drone' && !this.videoRecorder) return;
    this.stopDroneInternal(true);
    this.navMode = 'orbit';
    this.controls.enabled = true;
    this.camera.fov = 48;
    this.camera.updateProjectionMatrix();
    if (this.ceilingMode === 'full') {
      this.setCeilingMode('cutaway');
      this.callbacks.onCeilingModeChange('cutaway');
    }
    this.callbacks.onNavModeChange('orbit');
    this.focusRoom('overview');
  }

  private stopDroneInternal(saveRecording: boolean) {
    if (this.videoRecorder) {
      const rec = this.videoRecorder;
      this.videoRecorder = null;
      if (saveRecording) {
        rec.stop();
      } else {
        rec.cancel();
      }
    }
    this.droneRecording = false;
    this.callbacks.onDroneStatusChange({
      active: false,
      recording: false,
      progress: 0,
    });
  }

  public setCeilingMode(mode: CeilingMode) {
    this.ceilingMode = mode;
    this.ceilingGroup.visible = mode === 'full';
    if (this.isSoftwareGl) {
      this.clipPlane.constant = mode === 'low' ? SECTION_CLIP_Y : 100;
    }
    this.shadowDirty = true;
    this.requestRender();
  }

  public setSunPreset(preset: SunPreset) {
    this.sunPreset = preset;
    this.lightingSettled = false;
    // Automatically ignite warm indoor ceiling lights when switching to Evening
    if (preset === 'evening' && !this.lightsOn) {
      this.lightsOn = true;
      this.callbacks.onLightsChange(true);
    } else if (preset !== 'evening' && this.lightsOn) {
      this.lightsOn = false;
      this.callbacks.onLightsChange(false);
    }
    this.requestRender();
  }

  public setLightsOn(on: boolean) {
    this.lightsOn = on;
    this.lightingSettled = false;
    this.requestRender();
  }

  public focusRoom(target: FocusTargetId) {
    if (this.navMode === 'drone') {
      this.stopDroneInternal(this.droneRecording);
      this.navMode = 'orbit';
      this.controls.enabled = true;
      this.camera.fov = 48;
      this.camera.updateProjectionMatrix();
      if (this.ceilingMode === 'full') {
        this.setCeilingMode('cutaway');
        this.callbacks.onCeilingModeChange('cutaway');
      }
      this.callbacks.onNavModeChange('orbit');
    }

    this.currentFocus = target;
    this.callbacks.onActiveRoomChange(target);

    if (this.navMode === 'walk') {
      const room =
        target === 'overview'
          ? ROOMS.find((r) => r.id === 'dining_area')!
          : ROOMS.find((r) => r.id === target);
      if (room) {
        this.walkPos.set(room.focusCenter[0], EYE_HEIGHT, room.focusCenter[1]);
        this.walkYaw = room.walkYaw;
        this.walkPitch = -0.02;
        this.walkVel.set(0, 0, 0);
        this.applyWalkCameraTransform();
      }
      this.requestRender();
      return;
    }

    if (target === 'overview') {
      this.camGoalPos.set(...OVERVIEW_CAMERA.position);
      this.camGoalTarget.set(...OVERVIEW_CAMERA.target);
    } else {
      const room = ROOMS.find((r) => r.id === target);
      if (!room) return;
      this.camGoalPos.set(...room.orbitCamPos);
      this.camGoalTarget.set(room.focusCenter[0], 2.2, room.focusCenter[1]);
    }

    if (this.isSoftwareGl) {
      this.camera.position.copy(this.camGoalPos);
      this.controls.target.copy(this.camGoalTarget);
      this.controls.update();
      this.camTransitionActive = false;
    } else {
      this.camTransitionActive = true;
    }
    this.requestRender();
  }

  public toggleDoor(doorId: string) {
    const rig = this.doorRigs.get(doorId);
    if (!rig) return;
    rig.targetOpen = !rig.targetOpen;
    this.emitDoorStates();
    if (this.hoveredDoorId === doorId) {
      this.callbacks.onHoverDoor({
        id: rig.id,
        label: rig.label,
        isOpen: rig.targetOpen,
      });
    }
    this.requestRender();
  }

  public setAllDoorsOpen(open: boolean) {
    for (const rig of this.doorRigs.values()) {
      rig.targetOpen = open;
    }
    this.emitDoorStates();
    if (this.hoveredDoorId) {
      const rig = this.doorRigs.get(this.hoveredDoorId);
      if (rig) {
        this.callbacks.onHoverDoor({
          id: rig.id,
          label: rig.label,
          isOpen: rig.targetOpen,
        });
      }
    }
    this.requestRender();
  }

  /** Touch D-pad movement vector for mobile Walk mode (forward in [-1, 1], strafe in [-1, 1]) */
  public setVirtualMove(forward: number, strafe: number) {
    this.virtualForward = forward;
    this.virtualStrafe = strafe;
    if (forward !== 0 || strafe !== 0) {
      this.requestRender();
    }
  }

  private emitDoorStates() {
    const states: Record<string, boolean> = {};
    for (const d of DOORS) {
      states[d.id] = this.doorRigs.get(d.id)?.targetOpen ?? false;
    }
    this.callbacks.onDoorsChange(states);
  }

  // ---- Input & Raycasting Handlers ----

  private updatePointerNdc(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private pickDoorAtPointer(): InteractiveDoorRig | null {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.doorHitMeshes, false);
    if (hits.length === 0) return null;
    const doorId = hits[0].object.userData.doorId as string | undefined;
    if (!doorId) return null;
    return this.doorRigs.get(doorId) ?? null;
  }

  private handlePointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.lastPointerPos = { x: e.clientX, y: e.clientY };
    this.pointerMovedSq = 0;

    if (this.navMode === 'walk') {
      this.isDraggingLook = true;
    }
  }

  private handlePointerMove(e: PointerEvent) {
    const dxDown = e.clientX - this.pointerDownPos.x;
    const dyDown = e.clientY - this.pointerDownPos.y;
    this.pointerMovedSq = Math.max(this.pointerMovedSq, dxDown * dxDown + dyDown * dyDown);

    if (this.navMode === 'walk' && this.isDraggingLook) {
      const dx = e.clientX - this.lastPointerPos.x;
      const dy = e.clientY - this.lastPointerPos.y;
      this.lastPointerPos = { x: e.clientX, y: e.clientY };

      this.walkYaw -= dx * 0.0045;
      this.walkPitch = THREE.MathUtils.clamp(
        this.walkPitch - dy * 0.0038,
        -Math.PI * 0.36,
        Math.PI * 0.36,
      );
      this.applyWalkCameraTransform();
      this.requestRender();
      return;
    }

    const now = performance.now();
    if (now - this.lastHoverCheck < 40) return;
    this.lastHoverCheck = now;

    const rect = this.renderer.domElement.getBoundingClientRect();
    const insideCanvas =
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom;
    if (!insideCanvas) {
      if (this.hoveredDoorId) {
        this.hoveredDoorId = null;
        this.renderer.domElement.style.cursor = this.navMode === 'walk' ? 'grab' : 'default';
        this.callbacks.onHoverDoor(null);
      }
      return;
    }

    this.updatePointerNdc(e);
    const rig = this.pickDoorAtPointer();
    if (rig) {
      if (this.hoveredDoorId !== rig.id) {
        this.hoveredDoorId = rig.id;
        this.renderer.domElement.style.cursor = 'pointer';
        this.callbacks.onHoverDoor({
          id: rig.id,
          label: rig.label,
          isOpen: rig.targetOpen,
        });
      }
    } else if (this.hoveredDoorId !== null) {
      this.hoveredDoorId = null;
      this.renderer.domElement.style.cursor = this.navMode === 'walk' ? 'grab' : 'default';
      this.callbacks.onHoverDoor(null);
    }
  }

  private handlePointerUp(e: PointerEvent) {
    if (this.isDraggingLook) {
      this.isDraggingLook = false;
    }
    if (e.button !== 0) return;

    if (this.pointerMovedSq < 36) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      if (
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom
      ) {
        this.updatePointerNdc(e);
        const rig = this.pickDoorAtPointer();
        if (rig) {
          this.toggleDoor(rig.id);
        }
      }
    }
  }

  private handleKeyDown(e: KeyboardEvent) {
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement ||
      e.target instanceof HTMLSelectElement
    ) {
      return;
    }
    if (e.code === 'Escape' && this.navMode === 'drone') {
      this.stopDroneTour();
      return;
    }
    if (this.navMode !== 'walk') return;

    const walkKeys = [
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'KeyQ',
      'KeyE',
      'ShiftLeft',
      'ShiftRight',
    ];
    if (walkKeys.includes(e.code)) {
      if (e.code.startsWith('Arrow')) e.preventDefault();
      this.keysPressed.add(e.code);
      this.requestRender();
    }
  }

  private handleKeyUp(e: KeyboardEvent) {
    this.keysPressed.delete(e.code);
  }

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.requestRender();
  }

  // ---- First-Person Walkthrough Physics & Collision ----

  private applyWalkCameraTransform() {
    this.camera.position.copy(this.walkPos);
    _walkEuler.set(this.walkPitch, this.walkYaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(_walkEuler);
  }

  private collidesAt(x: number, z: number): boolean {
    const r = PLAYER_RADIUS;
    for (const box of this.colliders) {
      if (box.doorId) {
        const rig = this.doorRigs.get(box.doorId);
        if (rig && Math.abs(rig.currentAngle) > Math.abs(rig.openAngle) * 0.35) {
          continue;
        }
      }
      const closestX = THREE.MathUtils.clamp(x, box.x1, box.x2);
      const closestZ = THREE.MathUtils.clamp(z, box.z1, box.z2);
      const dx = x - closestX;
      const dz = z - closestZ;
      if (dx * dx + dz * dz < r * r) {
        return true;
      }
    }
    return false;
  }

  private stepWalkthrough(dt: number): boolean {
    let active = false;

    if (this.keysPressed.has('KeyQ')) {
      this.walkYaw += 1.65 * dt;
      active = true;
    }
    if (this.keysPressed.has('KeyE')) {
      this.walkYaw -= 1.65 * dt;
      active = true;
    }

    const fwdInput = THREE.MathUtils.clamp(
      (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp') ? 1 : 0) -
        (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown') ? 1 : 0) +
        this.virtualForward,
      -1,
      1,
    );
    const strafeInput = THREE.MathUtils.clamp(
      (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight') ? 1 : 0) -
        (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft') ? 1 : 0) +
        this.virtualStrafe,
      -1,
      1,
    );

    const speed =
      this.keysPressed.has('ShiftLeft') || this.keysPressed.has('ShiftRight') ? 12.5 : 8.2;

    _forward.set(-Math.sin(this.walkYaw), 0, -Math.cos(this.walkYaw));
    _right.crossVectors(_forward, _up).normalize();

    _vec3A.set(0, 0, 0);
    if (fwdInput !== 0) _vec3A.addScaledVector(_forward, fwdInput);
    if (strafeInput !== 0) _vec3A.addScaledVector(_right, strafeInput);
    if (_vec3A.lengthSq() > 0) {
      _vec3A.normalize().multiplyScalar(speed);
      active = true;
    }

    const dampFactor = 1 - Math.exp(-12 * dt);
    this.walkVel.lerp(_vec3A, dampFactor);

    if (this.walkVel.lengthSq() > 0.002) {
      active = true;
      const stepX = this.walkVel.x * dt;
      const stepZ = this.walkVel.z * dt;

      const nextX = this.walkPos.x + stepX;
      if (!this.collidesAt(nextX, this.walkPos.z)) {
        this.walkPos.x = nextX;
      } else {
        this.walkVel.x = 0;
      }

      const nextZ = this.walkPos.z + stepZ;
      if (!this.collidesAt(this.walkPos.x, nextZ)) {
        this.walkPos.z = nextZ;
      } else {
        this.walkVel.z = 0;
      }

      const fp = FLAT_META.footprint;
      this.walkPos.x = THREE.MathUtils.clamp(this.walkPos.x, fp.xMin - 3.0, fp.xMax + 3.0);
      this.walkPos.z = THREE.MathUtils.clamp(this.walkPos.z, fp.zMin - 3.0, fp.zMax + 3.0);

      const room = findRoomAtPoint(this.walkPos.x, this.walkPos.z);
      if (room && room.id !== this.currentFocus) {
        this.currentFocus = room.id;
        this.callbacks.onActiveRoomChange(room.id);
      }
    }

    if (active) {
      this.applyWalkCameraTransform();
    }
    return active;
  }

  // ---- Coalesced On-Demand & Software-WebGL Paced Render Loop ----

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public requestRender() {
    if (this.disposed || document.hidden) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;

      const now = performance.now();
      const dt = Math.min((now - this.lastTime) / 1000, 0.08);
      this.lastTime = now;

      let keepAnimating = false;

      // 1. Advance door hinge damping
      for (const rig of this.doorRigs.values()) {
        const goal = rig.targetOpen ? rig.openAngle : rig.closedAngle;
        if (Math.abs(rig.currentAngle - goal) > 0.002) {
          rig.currentAngle = this.isSoftwareGl
            ? goal
            : THREE.MathUtils.damp(rig.currentAngle, goal, 9.5, dt);
          rig.pivot.rotation.y = rig.currentAngle;
          this.shadowDirty = true;
          keepAnimating = true;
        } else if (rig.currentAngle !== goal) {
          rig.currentAngle = goal;
          rig.pivot.rotation.y = goal;
          this.shadowDirty = true;
        }
      }

      // 2. Smooth section-cut plane animation
      const clipGoal = this.ceilingMode === 'low' ? SECTION_CLIP_Y : 10.6;
      if (this.ceilingMode === 'low') {
        if (Math.abs(this.clipPlane.constant - SECTION_CLIP_Y) > 0.01) {
          this.clipPlane.constant = THREE.MathUtils.damp(
            this.clipPlane.constant > 15 ? 10.4 : this.clipPlane.constant,
            SECTION_CLIP_Y,
            9,
            dt,
          );
          this.shadowDirty = true;
          keepAnimating = true;
        }
      } else if (this.clipPlane.constant < 10.55) {
        this.clipPlane.constant = THREE.MathUtils.damp(this.clipPlane.constant, clipGoal, 9, dt);
        if (this.clipPlane.constant >= 10.45) {
          this.clipPlane.constant = 100;
        } else {
          keepAnimating = true;
        }
        this.shadowDirty = true;
      }

      // 3. Smooth Daylight / Evening atmosphere, sky dome, sunlit shafts & warm ceiling lights
      if (!this.lightingSettled) {
        const sunCfg = SUN_CONFIGS[this.sunPreset];
        _targetSunPos.set(...sunCfg.pos);
        _targetSunColor.setHex(sunCfg.color);
        _targetSkyColor.setHex(sunCfg.sky);
        _targetSkyTop.setHex(sunCfg.skyTop);
        _targetSkyHorizon.setHex(sunCfg.skyHorizon);
        _targetSkyGround.setHex(sunCfg.skyGround);
        _targetHemiSky.setHex(sunCfg.hemiSky);
        _targetHemiGround.setHex(sunCfg.hemiGround);
        _targetShaftColor.setHex(sunCfg.shaftColor);

        const targetRoomLight = this.lightsOn
          ? this.sunPreset === 'evening'
            ? 24.0
            : 12.0
          : 0.0;
        const targetLampEmissive = this.lightsOn ? 2.4 : 0.22;
        const targetBedsideShade = this.lightsOn ? 1.85 : 0.14;
        const targetPcGlow = this.sunPreset === 'evening' ? 3.4 : 1.35;
        const targetSssStrength = this.sunPreset === 'evening' ? 0.18 : 1.0;

        const lightAlpha = this.isSoftwareGl ? 1 : 1 - Math.exp(-6.5 * dt);
        const stillTransitioning =
          !this.isSoftwareGl &&
          (this.sunLight.position.distanceToSquared(_targetSunPos) > 0.015 ||
            Math.abs(this.sunLight.intensity - sunCfg.intensity) > 0.008 ||
            Math.abs(this.roomPointLights[0].intensity - targetRoomLight) > 0.04 ||
            (this.pcGlowLight !== null &&
              Math.abs(this.pcGlowLight.intensity - targetPcGlow) > 0.015) ||
            Math.abs(SHARED_SSS_UNIFORMS.uSunStrength.value - targetSssStrength) > 0.008 ||
            Math.abs(
              (this.skyDomeMat.uniforms.uSunGlowStrength.value as number) - sunCfg.sunGlowStrength,
            ) > 0.004);

        const alpha = stillTransitioning ? lightAlpha : 1;

        this.sunLight.position.lerp(_targetSunPos, alpha);
        this.sunLight.color.lerp(_targetSunColor, alpha);
        this.sunLight.intensity = THREE.MathUtils.lerp(
          this.sunLight.intensity,
          sunCfg.intensity,
          alpha,
        );
        this.hemiLight.color.lerp(_targetHemiSky, alpha);
        this.hemiLight.groundColor.lerp(_targetHemiGround, alpha);
        this.hemiLight.intensity = THREE.MathUtils.lerp(
          this.hemiLight.intensity,
          sunCfg.hemiIntensity,
          alpha,
        );
        this.fillLight.intensity = THREE.MathUtils.lerp(
          this.fillLight.intensity,
          sunCfg.fillIntensity,
          alpha,
        );
        this.scene.environmentIntensity = THREE.MathUtils.lerp(
          this.scene.environmentIntensity,
          sunCfg.envIntensity,
          alpha,
        );
        if (this.scene.background instanceof THREE.Color) {
          this.scene.background.lerp(_targetSkyColor, alpha);
        }
        if (this.scene.fog instanceof THREE.Fog) {
          this.scene.fog.color.lerp(_targetSkyColor, alpha);
        }

        // Interpolate soft atmospheric sky dome colors & sun glow
        (this.skyDomeMat.uniforms.uTopColor.value as THREE.Color).lerp(_targetSkyTop, alpha);
        (this.skyDomeMat.uniforms.uHorizonColor.value as THREE.Color).lerp(_targetSkyHorizon, alpha);
        (this.skyDomeMat.uniforms.uGroundColor.value as THREE.Color).lerp(_targetSkyGround, alpha);
        (this.skyDomeMat.uniforms.uSunGlowColor.value as THREE.Color).lerp(_targetSunColor, alpha);
        this.skyDomeMat.uniforms.uSunGlowStrength.value = THREE.MathUtils.lerp(
          this.skyDomeMat.uniforms.uSunGlowStrength.value as number,
          sunCfg.sunGlowStrength,
          alpha,
        );
        _sunDirNorm.copy(this.sunLight.position).normalize();
        (this.skyDomeMat.uniforms.uSunDir.value as THREE.Vector3).copy(_sunDirNorm);

        // Keep Subsurface Scattering uniforms synced with live sun direction & warmth
        SHARED_SSS_UNIFORMS.uSunDir.value.copy(_sunDirNorm);
        SHARED_SSS_UNIFORMS.uSunColor.value.copy(this.sunLight.color);
        SHARED_SSS_UNIFORMS.uSunStrength.value = THREE.MathUtils.lerp(
          SHARED_SSS_UNIFORMS.uSunStrength.value,
          targetSssStrength,
          alpha,
        );
        this.shadowDirty = true;

        // Update crisp sunlit window floor shafts based on sun orientation & daylight
        for (const shaft of this.sunShafts) {
          const alignment = Math.max(0, shaft.outwardNormal.dot(_sunDirNorm));
          const targetOpacity = sunCfg.shaftOpacity * (0.24 + 0.76 * alignment);
          shaft.material.opacity = THREE.MathUtils.lerp(
            shaft.material.opacity,
            targetOpacity,
            alpha,
          );
          shaft.material.color.lerp(_targetShaftColor, alpha);
          shaft.mesh.visible = shaft.material.opacity > 0.008;
        }

        for (const pt of this.roomPointLights) {
          pt.intensity = THREE.MathUtils.lerp(pt.intensity, targetRoomLight, alpha);
        }
        this.ceilingLampMat.emissiveIntensity = THREE.MathUtils.lerp(
          this.ceilingLampMat.emissiveIntensity,
          targetLampEmissive,
          alpha,
        );
        this.furnitureMaterials.lampShade.emissiveIntensity = THREE.MathUtils.lerp(
          this.furnitureMaterials.lampShade.emissiveIntensity,
          targetBedsideShade,
          alpha,
        );
        if (this.pcGlowLight) {
          this.pcGlowLight.intensity = THREE.MathUtils.lerp(
            this.pcGlowLight.intensity,
            targetPcGlow,
            alpha,
          );
        }

        if (stillTransitioning) {
          keepAnimating = true;
        } else {
          this.lightingSettled = true;
        }
      }

      // 3b. Gently rotate overhead ceiling fans (on Mobile Lite, only during Drone/Walk to save battery in idle Orbit)
      if (
        this.ceilingGroup.visible &&
        !this.isSoftwareGl &&
        this.ceilingFanRotors.length > 0 &&
        (!this.isMobileMode || this.navMode !== 'orbit')
      ) {
        const spinStep = dt * 3.1;
        for (const rotor of this.ceilingFanRotors) {
          rotor.rotation.y += spinStep;
        }
        keepAnimating = true;
      }

      // 4. Camera motion (Orbit preset glide, Drone flythrough, or Walkthrough movement)
      if (this.navMode === 'drone') {
        this.droneElapsed += dt;
        let progress = this.droneElapsed / this.droneTrack.durationSec;
        let finishedRecording = false;

        let looped = false;
        if (progress >= 1) {
          if (this.droneRecording) {
            progress = 1;
            finishedRecording = true;
          } else {
            this.droneElapsed %= this.droneTrack.durationSec;
            progress = this.droneElapsed / this.droneTrack.durationSec;
            looped = true;
          }
        }

        const sample = this.droneTrack.sample(progress, this.dronePosBuf, this.droneLookBuf);
        this.camera.position.copy(sample.position);
        if (looped || this.isSoftwareGl) {
          this.droneSmoothedLook.copy(sample.lookAt);
        } else {
          const gimbalAlpha = 1 - Math.exp(-5.4 * dt);
          this.droneSmoothedLook.lerp(sample.lookAt, gimbalAlpha);
        }
        this.camera.lookAt(this.droneSmoothedLook);
        if (Math.abs(this.camera.fov - sample.fov) > 0.05) {
          this.camera.fov = sample.fov;
          this.camera.updateProjectionMatrix();
        }

        if (sample.roomId !== this.currentFocus) {
          this.currentFocus = sample.roomId;
          this.callbacks.onActiveRoomChange(sample.roomId);
        }

        if (now - this.droneLastEmit > 90 || finishedRecording) {
          this.droneLastEmit = now;
          this.callbacks.onDroneStatusChange({
            active: true,
            recording: this.droneRecording,
            progress,
          });
        }

        if (finishedRecording) {
          // Render final frame first, then stop recorder & return smoothly to Orbit hero view
          this.renderer.render(this.scene, this.camera);
          this.stopDroneTour();
          const doneEarly = () => {
            this.renderBusy = false;
            if (this.disposed) return;
            if (this.renderDirty) this.requestRender();
          };
          if (this.isSoftwareGl) this.afterDraw(doneEarly);
          else doneEarly();
          return;
        }

        keepAnimating = true;
      } else if (this.navMode === 'orbit') {
        if (this.camTransitionActive) {
          const alpha = 1 - Math.exp(-7.5 * dt);
          this.camera.position.lerp(this.camGoalPos, alpha);
          this.controls.target.lerp(this.camGoalTarget, alpha);
          if (
            this.camera.position.distanceToSquared(this.camGoalPos) < 0.02 &&
            this.controls.target.distanceToSquared(this.camGoalTarget) < 0.02
          ) {
            this.camera.position.copy(this.camGoalPos);
            this.controls.target.copy(this.camGoalTarget);
            this.camTransitionActive = false;
          } else {
            keepAnimating = true;
          }
        }
        _vec3B.copy(this.camera.position);
        this.controls.update();
        if (!this.isSoftwareGl && this.camera.position.distanceToSquared(_vec3B) > 0.00001) {
          keepAnimating = true;
        }
      } else {
        if (this.stepWalkthrough(dt)) {
          keepAnimating = true;
        }
      }

      if (this.shadowDirty && !this.isSoftwareGl) {
        this.renderer.shadowMap.needsUpdate = true;
        this.shadowDirty = false;
      }

      this.renderer.render(this.scene, this.camera);

      const done = () => {
        this.renderBusy = false;
        if (this.disposed) return;
        if (this.renderDirty || keepAnimating) {
          this.requestRender();
        }
      };

      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  }

  public dispose() {
    this.disposed = true;
    if (this.videoRecorder) {
      this.videoRecorder.cancel();
      this.videoRecorder = null;
    }
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);
    document.removeEventListener('visibilitychange', this.boundVisibilityChange);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.boundPointerDown);
    canvas.removeEventListener('webglcontextlost', this.boundContextLost);
    canvas.removeEventListener('webglcontextrestored', this.boundContextRestored);

    this.controls.dispose();
    this.envTexture.dispose();
    this.skyDomeMat.dispose();
    this.sunShaftTex?.dispose();
    for (const shaft of this.sunShafts) {
      shaft.material.dispose();
    }
    this.materials.dispose();
    this.furnitureMaterials.dispose();
    this.aoResult.dispose();
    this.ceilingLampMat.dispose();
    for (const m of this.disposableMaterials) {
      m.dispose();
    }
    for (const g of this.disposables) {
      g.dispose();
    }
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
