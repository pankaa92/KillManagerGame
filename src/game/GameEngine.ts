import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import {
  ActiveChallengeType,
  BossHudInfo,
  CutsceneLine,
  ElevatorRideHud,
  GameMode,
  GameSettings,
  GraphicsQuality,
  HUDState,
  KillFeedEntry,
  MISSIONS,
  MinimapBlip,
  PlayableCharacterId,
  RENDER_FEATURE_PRESETS,
  RenderFeatureFlags,
  StoryEndingId,
  TimeOfDay,
  ToastMessage,
  WeaponSlotId,
} from './types';
import { SoundEngine } from './audio';
import { MaterialLibrary, createMaterialLibrary } from './materials';
import { applySupritiRenderFeatures } from './supritiTextures';
import {
  CharacterAnimState,
  CharacterArchetype,
  CharacterRig,
  createCharacterRig,
  updateCharacterAnimation,
} from './characters';
import { AABB, BuiltWorld, FLOOR_HEIGHTS, buildGameWorld } from './world';
import { VehicleObject } from './vehicles';
import {
  FloorNavMesh,
  NavPoint,
  ValidatedSpawnCandidate,
  selectForwardSpawnPoint,
} from './spawnAndNav';
import {
  FirstPersonViewmodel,
  createFirstPersonViewmodel,
  updateFirstPersonViewmodel,
} from './viewmodel';

// Pre-allocated math helpers (zero GC inside tick loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _camPivot = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _aimOrigin = new THREE.Vector3();
const _aimDir = new THREE.Vector3();
const _muzzlePos = new THREE.Vector3();
const _zeroNdc = new THREE.Vector2(0, 0);
const _skyA = new THREE.Color();
const _skyB = new THREE.Color();

interface EnemyActor {
  id: string;
  name: string;
  title?: string;
  archetype: CharacterArchetype;
  rig: CharacterRig;
  position: THREE.Vector3;
  homePos: THREE.Vector3;
  yaw: number;
  floor: number;
  waypoints: THREE.Vector3[];
  wpIndex: number;
  speed: number;
  hp: number;
  maxHp: number;
  isBoss: boolean;
  bossPhase: number;
  alerted: boolean;
  fireCooldown: number;
  shockwaveCooldown: number;
  hitReactTimer: number;
  animState: CharacterAnimState;
  defeated: boolean;
  isDynamicWave?: boolean;
  enteredCombatArea: boolean;
  entryTarget?: THREE.Vector3;
  navPath: NavPoint[];
  navIndex: number;
  navTimer: number;
  coverPauseTimer: number;
  strafeDir: number;
}

interface TracerBeam {
  mesh: THREE.Mesh;
  life: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  floor: number;
  radius: number;
  maxRadius: number;
  active: boolean;
  hitPlayer: boolean;
}

interface ConfettiParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
}

export class GameEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HUDState) => void;
  private isSoftwareGl = false;
  private isLowPowerGpu = false;
  private onRecommendedQuality?: (quality: GraphicsQuality) => void;
  private adaptiveDownscale = false;
  private perfFrameSum = 0;
  private perfFrameCount = 0;
  private perfLowStreak = 0;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private cinematicPass: ShaderPass | null = null;
  private hdriEnvMap: THREE.Texture | null = null;
  private lastBlurYaw = 0;
  private lastBlurPitch = 0;

  private mats!: MaterialLibrary;
  private world!: BuiltWorld;
  private collidersByFloor = new Map<number, AABB[]>();
  private globalColliders: AABB[] = [];
  private lastLitFloor = -999;
  private sound = new SoundEngine();

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private muzzleLight!: THREE.PointLight;
  private heroFillLight!: THREE.PointLight;
  private baseSunIntensity = 0.72;
  private baseHemiIntensity = 0.45;

  // Player (Supriti)
  private playerRig!: CharacterRig;
  private playerCharacterId: PlayableCharacterId = 'supriti';
  private playerPos = new THREE.Vector3(0, FLOOR_HEIGHTS[0], 7.4);
  private playerVelY = 0;
  private playerYaw = Math.PI;
  private playerFloor = 0; // Start in B1 Underground Parking!
  private isGrounded = true;
  private isCrouching = false;
  private isInCover = false;
  private isAiming = false;
  private isSprintingNow = false;
  private isMovingNow = false;
  private footstepTimer = 0;

  // Combat & Action State (Counter-Strike 3-Slot Arsenal)
  private health = 100;
  private maxHealth = 100;
  private stamina = 100;
  private suspicion = 0;
  private activeWeapon: WeaponSlotId = 'rifle';
  private rifleAmmoInMag = 30;
  private rifleMaxMag = 30;
  private rifleAmmoReserve = 120;
  private pistolAmmoInMag = 12;
  private pistolMaxMag = 12;
  private pistolAmmoReserve = 60;
  private ammoInMag = 30;
  private magSize = 30;
  private ammoReserve = 120;
  private crosshairSpread = 0;
  private weaponSwitchTimer = 0;
  private isReloading = false;
  private reloadTimer = 0;
  private shootCooldown = 0;
  private shootAnimTimer = 0;
  private meleeCooldown = 0;
  private meleeAnimTimer = 0;
  private dodgeCooldown = 0;
  private dodgeTimer = 0;
  private dodgeDir = new THREE.Vector3(0, 0, -1);
  private hitmarkerTimer = 0;
  private damageFlash = 0;
  private keycardLevel = 0; // 0 = B1/F1, 1 = F1-9, 2 = F10-18, 3 = F19-20
  private enemiesDefeated = 0;
  private destructiblesBroken = 0;
  private evidenceCollected = 0;
  private killFeed: KillFeedEntry[] = [];
  private killFeedSeq = 1;
  private viewmodel!: FirstPersonViewmodel;

  private activeVehicle: VehicleObject | null = null;

  // Cinematic Elevator Travel State
  private elevatorTargetY: number | null = null;
  private elevatorRide: ElevatorRideHud | null = null;

  // Enemies, NavMesh, Wave Spawn Manager & Bosses
  private enemies: EnemyActor[] = [];
  private navMesh!: FloorNavMesh;
  private vikramBoss!: EnemyActor;
  private kamleshBoss!: EnemyActor;
  private tracers: TracerBeam[] = [];
  private shockwave!: ShockwaveRing;
  private waveState: {
    active: boolean;
    floor: number;
    count: number;
    warningTimer: number;
    waitingForValid: boolean;
    retryTimer: number;
    candidate: ValidatedSpawnCandidate | null;
    manualHintShown: boolean;
  } | null = null;
  private triggeredFloorWaves = new Set<number>();
  private lastWaveEntranceId: string | undefined = undefined;
  private dynamicWaveSeq = 1;

  // Over-the-Shoulder Raycast Spring-Arm Camera & Input
  private camYaw = 0;
  private camPitch = 0.2;
  private currentArmDist = 4.4;
  private currentCamPos = new THREE.Vector3(0, -1.5, 11.4);
  private currentCamLook = new THREE.Vector3(0, -3.2, 7.4);
  private cameraRaycaster = new THREE.Raycaster();
  private combatRaycaster = new THREE.Raycaster();
  private isPointerDown = false;
  private pointerLocked = false;
  private pointerDragMoved = false;
  private pointerDownPos = { x: 0, y: 0 };
  private lastPointerPos = { x: 0, y: 0 };
  private hasPointerPos = false;
  private pointerNdc = new THREE.Vector2(0, 0);
  private aimScreenX = 50;
  private aimScreenY = 50;
  private useCursorAim = false;
  private lastShotYaw: number | null = null;
  private manualCamDragCooldown = 0;
  private keys = new Set<string>();
  private gpMoveX = 0;
  private gpMoveZ = 0;
  private gpSprint = false;
  private prevGpButtons: boolean[] = [];

  // Particles, Waypoint Guides & Corridor Chevrons
  private rainPoints!: THREE.Points;
  private rainPositions!: Float32Array;
  private confettiPoints!: THREE.Points;
  private confettiParticles: ConfettiParticle[] = [];
  private confettiPositions!: Float32Array;
  private objectiveBeacon!: THREE.Group;
  private playerGuideArrow!: THREE.Group;
  private corridorChevrons: THREE.Mesh[] = [];
  private lastSpokenKey = '';
  private lastVoiceAt = 0;

  // Progression & Story Endings
  private mode: GameMode = 'menu';
  private missionIndex = 0;
  private stepIndex = 0;
  private score = 0;
  private timeHours = 22.5;
  private endingId: StoryEndingId | null = null;

  private activeCutscene: CutsceneLine[] | null = null;
  private cutsceneIndex = 0;
  private afterCutsceneCallback: (() => void) | null = null;
  private activeChallenge: ActiveChallengeType | null = null;
  private rooftopOrbitAngle = 0;

  private toasts: ToastMessage[] = [];
  private toastIdSeq = 1;

  // Final Mission (Mission 5) Floor 19 Hand-to-Hand Boss Brawl State
  private isLockedOn = true;
  private isBlocking = false;
  private blockJustPressedTimer = 0;
  private meleeComboStep = 0;
  private meleeComboCount = 0;
  private meleeComboResetTimer = 0;
  private playerAttackAnim: CharacterAnimState | null = null;
  private playerAttackAnimTimer = 0;
  private playerLungeVel = new THREE.Vector3();
  private playerLungeTimer = 0;
  private grabCooldown = 0;
  private evadeCounterBuffTimer = 0;
  private bossStamina = 100;
  private bossMaxStamina = 100;
  private bossPostureState: 'aggressive' | 'blocking' | 'dodging' | 'staggered' | 'enraged' | 'recovering' = 'aggressive';
  private bossStaggerTimer = 0;
  private bossBlockTimer = 0;
  private bossLightHitsBlocked = 0;
  private bossLightHitsTaken = 0;
  private bossAttackCooldown = 1.4;
  private bossAttackWindup = 0;
  private bossPendingAttackKind: 'jab' | 'combo' | 'heavy_unblockable' | 'rush_flurry' | null = null;
  private bossComboRemaining = 0;
  private bossTelegraphText: string | null = null;
  private bossKnockbackVel = new THREE.Vector3();
  private bossKnockbackTimer = 0;
  private bossAnimOverride: CharacterAnimState | null = null;
  private bossAnimTimer = 0;
  private slowMoTimer = 0;
  private slowMoScale = 1.0;
  private camShakeTrauma = 0;
  private brawlTime = 0;
  private envDamagePct = 0;
  private finisherCinematicTimer = 0;
  private finalTakedownTimer = 0;
  private postFightExhaustedMode = false;
  private lastTakedownBeat = 0;

  private settings: GameSettings = {
    viewMode: 'fps',
    cameraDistance: 4.4,
    graphicsQuality: 'high',
    renderFeatures: { ...RENDER_FEATURE_PRESETS.high },
    weather: 'rain',
    timeOfDay: 'night',
    autoCycleTime: false,
    masterVolume: 0.75,
    musicVolume: 0.45,
    sfxVolume: 0.8,
    mouseSensitivity: 1.0,
    navAssistance: true,
    largeMarkers: false,
    highContrastSigns: false,
    voiceNavigation: false,
  };

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private hudSyncTimer = 0;
  private menuOrbitAngle = 0.4;

  constructor(
    container: HTMLElement,
    onHudUpdate: (hud: HUDState) => void,
    onRecommendedQuality?: (quality: GraphicsQuality) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onRecommendedQuality = onRecommendedQuality;
    this.initScene();
    this.bindEvents();
    this.emitHud();
    this.tick();
  }

  private probeGpuCapabilities(): { isSoftware: boolean; isLowPower: boolean } {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return { isSoftware: true, isLowPower: true };
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      const isSoftware = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      const isLowPower =
        isSoftware ||
        /Intel.*(HD|UHD|Iris)|HD Graphics|UHD Graphics|Radeon\(TM\) (Graphics|Vega [368])|GeForce (920|930|940|MX1|MX2|GT 7)|Mali|Adreno/i.test(
          gpu,
        );
      return { isSoftware, isLowPower };
    } catch {
      return { isSoftware: false, isLowPower: true };
    }
  }

  private getTargetPixelRatio(quality: GraphicsQuality): number {
    if (this.isSoftwareGl) return 1;
    const dpr = window.devicePixelRatio || 1;
    if (this.adaptiveDownscale) return quality === 'ultra' ? Math.min(dpr, 1.0) : 0.85;
    if (quality === 'balanced') return 1;
    if (quality === 'high') return this.isLowPowerGpu ? 1 : Math.min(dpr, 1.25);
    return this.isLowPowerGpu ? Math.min(dpr, 1.15) : Math.min(dpr, 1.5);
  }

  private ensureComposer(): void {
    if (this.composer || this.isSoftwareGl) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2))),
      0.18,
      0.4,
      1.25,
    );
    this.composer.addPass(this.bloomPass);

    // Single combined post-pass: Ambient Occlusion + Velocity Motion Blur + Noir Color Grade
    const cinematicShader = {
      uniforms: {
        tDiffuse: { value: null },
        uAO: { value: 0.0 },
        uColorGrade: { value: 0.0 },
        uMotionBlur: { value: 0.0 },
        uBlurDir: { value: new THREE.Vector2(0, 0) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uAO;
        uniform float uColorGrade;
        uniform float uMotionBlur;
        uniform vec2 uBlurDir;
        varying vec2 vUv;

        void main() {
          vec3 col = texture2D(tDiffuse, vUv).rgb;

          if (uMotionBlur > 0.01) {
            vec2 dir = uBlurDir * uMotionBlur;
            vec3 acc = col * 0.36;
            acc += texture2D(tDiffuse, clamp(vUv + dir * 0.5, 0.001, 0.999)).rgb * 0.20;
            acc += texture2D(tDiffuse, clamp(vUv - dir * 0.5, 0.001, 0.999)).rgb * 0.20;
            acc += texture2D(tDiffuse, clamp(vUv + dir * 1.1, 0.001, 0.999)).rgb * 0.12;
            acc += texture2D(tDiffuse, clamp(vUv - dir * 1.1, 0.001, 0.999)).rgb * 0.12;
            col = acc;
          }

          if (uAO > 0.01) {
            vec2 centered = vUv - 0.5;
            float radial = dot(centered, centered);
            float lum = dot(col, vec3(0.299, 0.587, 0.114));
            float crevice = smoothstep(0.06, 0.45, 1.0 - lum) * 0.14;
            float ao = 1.0 - (radial * 0.55 + crevice) * uAO;
            col *= clamp(ao, 0.68, 1.0);
          }

          if (uColorGrade > 0.01) {
            float lum = dot(col, vec3(0.299, 0.587, 0.114));
            vec3 shadowTint = vec3(0.90, 0.96, 1.08);
            vec3 highTint = vec3(1.07, 1.01, 0.92);
            vec3 graded = col * mix(shadowTint, highTint, smoothstep(0.18, 0.82, lum));
            graded = mix(vec3(lum), graded, 1.12);
            graded = pow(max(graded, vec3(0.0)), vec3(0.97));
            col = mix(col, graded, uColorGrade);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    };
    this.cinematicPass = new ShaderPass(cinematicShader);
    this.composer.addPass(this.cinematicPass);
  }

  private applyRenderFeatures(rf: RenderFeatureFlags): void {
    // 1. Procedural Noise & 3. Roughness Map (Architectural)
    this.mats?.setProceduralNoiseEnabled(rf.proceduralNoise);
    this.mats?.setRoughnessMapsEnabled(rf.roughnessMap);

    // 2. Normal Maps, 3. Roughness Map & 8. Subsurface Scattering (Supriti Character)
    applySupritiRenderFeatures({
      normalMaps: rf.normalMaps,
      roughnessMap: rf.roughnessMap,
      subsurfaceScattering: rf.subsurfaceScattering,
    });

    // 5. HDRI (RoomEnvironment PMREM)
    if (this.scene && this.hdriEnvMap) {
      this.scene.environment = rf.hdri ? this.hdriEnvMap : null;
    }

    // 6. Soft Shadows
    if (this.renderer && this.sunLight) {
      const enableShadows = !this.isSoftwareGl && rf.softShadows;
      this.renderer.shadowMap.enabled = enableShadows;
      this.sunLight.castShadow = enableShadows;
    }

    // 7. Planar Reflection (Lazy Floor 1 & Floor 19 Reflectors)
    this.world?.setPlanarReflectionEnabled(rf.planarReflection, this.playerFloor, this.isLowPowerGpu);

    // 9. Particles (Rain, Confetti, Office Papers)
    if (this.rainPoints && !rf.particles) this.rainPoints.visible = false;
    if (this.confettiPoints) this.confettiPoints.visible = rf.particles;
    this.world?.setPaperFXVisible(rf.particles);

    // 10. Volumetric Light Shafts
    this.world?.setVolumetricLightEnabled(rf.volumetricLight);

    // 4. AO, 11. Motion Blur, 12. Color Grade uniforms
    if (this.cinematicPass) {
      this.cinematicPass.uniforms.uAO.value = rf.ambientOcclusion ? 1.0 : 0.0;
      this.cinematicPass.uniforms.uColorGrade.value = rf.colorGrade ? 1.0 : 0.0;
      this.cinematicPass.uniforms.uMotionBlur.value = rf.motionBlur ? 1.0 : 0.0;
    }
  }

  private initScene(): void {
    const gpuCaps = this.probeGpuCapabilities();
    this.isSoftwareGl = gpuCaps.isSoftware;
    this.isLowPowerGpu = gpuCaps.isLowPower;

    // Auto-select balanced rendering cost on Windows integrated/entry laptop GPUs (same scene & UI)
    const initialQuality: GraphicsQuality =
      this.isSoftwareGl || this.isLowPowerGpu ? 'balanced' : 'high';
    this.settings.graphicsQuality = initialQuality;
    this.settings.renderFeatures = { ...RENDER_FEATURE_PRESETS[initialQuality] };
    this.onRecommendedQuality?.(initialQuality);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isLowPowerGpu,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(this.getTargetPixelRatio(initialQuality));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && initialQuality !== 'balanced';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1220);
    this.scene.fog = new THREE.FogExp2(0x0b1220, 0.0085);

    this.camera = new THREE.PerspectiveCamera(74, w / h, 0.08, 340);
    this.scene.add(this.camera);
    this.viewmodel = createFirstPersonViewmodel();
    this.viewmodel.root.visible = false;
    this.camera.add(this.viewmodel.root);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.hdriEnvMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.hdriEnvMap;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.48);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0x9ec5e8, 0.85);
    this.sunLight.position.set(42, 115, 36);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const shadowSize = this.isLowPowerGpu ? 512 : 1024;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 220;
    const d = 52;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x60a5fa, 0.42);
    this.rimLight.position.set(-34, 80, -40);
    this.scene.add(this.rimLight);

    this.muzzleLight = new THREE.PointLight(0x38bdf8, 0, 8, 2);
    this.scene.add(this.muzzleLight);

    // Single pooled hero fill light (reuses directional rimLight instead of an extra scene-wide PointLight)
    this.heroFillLight = new THREE.PointLight(0xffe9d6, 0, 6.5, 2);
    this.scene.add(this.heroFillLight);

    this.mats = createMaterialLibrary(this.renderer, this.isSoftwareGl);
    this.world = buildGameWorld(this.scene, this.mats, this.isSoftwareGl);
    this.indexCollidersByFloor();
    this.world.setActiveFloorLight(this.playerFloor);
    this.lastLitFloor = this.playerFloor;
    this.navMesh = new FloorNavMesh(this.world.colliders);

    this.spawnPlayerRig();
    this.spawnEnemies();
    this.initParticlesAndVFX();

    // Only build multi-pass Bloom composer on capable GPUs (skipped on balanced/integrated laptops)
    if (!this.isSoftwareGl && initialQuality !== 'balanced') {
      this.ensureComposer();
      this.renderer.compile(this.scene, this.camera);
    }

    this.applyRenderFeatures(this.settings.renderFeatures);
    this.applyTimeAndWeatherVisuals();
  }

  private indexCollidersByFloor(): void {
    this.collidersByFloor.clear();
    this.globalColliders = [];
    for (const c of this.world.colliders) {
      if (c.floor === -1) {
        this.globalColliders.push(c);
      } else {
        let bucket = this.collidersByFloor.get(c.floor);
        if (!bucket) {
          bucket = [];
          this.collidersByFloor.set(c.floor, bucket);
        }
        bucket.push(c);
      }
    }
  }

  private spawnPlayerRig(): void {
    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
    }
    this.playerRig = createCharacterRig('supriti', { withWeapon: true });
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerYaw;
    this.scene.add(this.playerRig.root);
  }

  private spawnEnemies(): void {
    const addEnemy = (spec: {
      id: string;
      name: string;
      title?: string;
      arch: CharacterArchetype;
      floor: number;
      hp: number;
      speed: number;
      isBoss?: boolean;
      wps: Array<[number, number]>;
    }): EnemyActor => {
      const fy = FLOOR_HEIGHTS[spec.floor] ?? 0.06;
      const waypoints = spec.wps.map(([wx, wz]) => new THREE.Vector3(wx, fy, wz));
      const rig = createCharacterRig(spec.arch, {
        withVisionCone: !spec.isBoss,
        withWeapon: true,
      });
      rig.root.position.copy(waypoints[0]);
      this.scene.add(rig.root);

      const actor: EnemyActor = {
        id: spec.id,
        name: spec.name,
        title: spec.title,
        archetype: spec.arch,
        rig,
        position: waypoints[0].clone(),
        homePos: waypoints[0].clone(),
        yaw: 0,
        floor: spec.floor,
        waypoints,
        wpIndex: waypoints.length > 1 ? 1 : 0,
        speed: spec.speed,
        hp: spec.hp,
        maxHp: spec.hp,
        isBoss: Boolean(spec.isBoss),
        bossPhase: 1,
        alerted: Boolean(spec.isBoss),
        fireCooldown: 1.1 + Math.random() * 0.8,
        shockwaveCooldown: 4.5,
        hitReactTimer: 0,
        animState: 'walk',
        defeated: false,
        enteredCombatArea: true,
        navPath: [],
        navIndex: 0,
        navTimer: 0,
        coverPauseTimer: 0,
        strafeDir: Math.random() > 0.5 ? 1 : -1,
      };
      this.enemies.push(actor);
      return actor;
    };

    // B1 Underground Parking Sentries (Floor 0)
    addEnemy({
      id: 'b1_g1',
      name: 'B1 Gate Guard',
      arch: 'guard',
      floor: 0,
      hp: 60,
      speed: 2.1,
      wps: [[-3.5, 4.0], [-3.5, -3.5], [0.5, -3.5], [0.5, 4.0]],
    });
    addEnemy({
      id: 'b1_g2',
      name: 'B1 Vault Sentry',
      arch: 'guard',
      floor: 0,
      hp: 65,
      speed: 2.0,
      wps: [[-7.5, -5.0], [-3.0, -5.0]],
    });
    addEnemy({
      id: 'b1_g3',
      name: 'B1 East Patrol',
      arch: 'enforcer',
      floor: 0,
      hp: 75,
      speed: 2.2,
      wps: [[5.5, 3.0], [5.5, -6.5]],
    });

    // Floor 1 Grand Lobby Guards
    addEnemy({
      id: 'f1_g1',
      name: 'Lobby Tactical Guard',
      arch: 'guard',
      floor: 1,
      hp: 70,
      speed: 2.2,
      wps: [[-5.0, 0.5], [5.0, 0.5], [5.0, -5.5], [-5.0, -5.5]],
    });
    addEnemy({
      id: 'f1_g2',
      name: 'Reception Enforcer',
      arch: 'enforcer',
      floor: 1,
      hp: 80,
      speed: 2.3,
      wps: [[4.5, 6.0], [-4.5, 6.0]],
    });

    // Floor 5 Open Office Combat Squad
    addEnemy({
      id: 'f5_e1',
      name: 'Syndicate Enforcer',
      arch: 'enforcer',
      floor: 5,
      hp: 85,
      speed: 2.4,
      wps: [[-6.5, 5.5], [-6.5, -6.0]],
    });
    addEnemy({
      id: 'f5_e2',
      name: 'Floor 5 Rifleman',
      arch: 'enforcer',
      floor: 5,
      hp: 85,
      speed: 2.4,
      wps: [[4.2, 5.5], [4.2, -6.5]],
    });
    addEnemy({
      id: 'f5_e3',
      name: 'Office Sweep Guard',
      arch: 'guard',
      floor: 5,
      hp: 75,
      speed: 2.2,
      wps: [[-1.6, -7.5], [6.5, -7.5]],
    });

    // Floor 10 Meeting Wing Squad
    addEnemy({
      id: 'f10_e1',
      name: 'Security Heavy',
      arch: 'enforcer',
      floor: 10,
      hp: 95,
      speed: 2.5,
      wps: [[-3.5, 5.0], [3.5, 5.0]],
    });
    addEnemy({
      id: 'f10_e2',
      name: 'Boardroom Sentry',
      arch: 'enforcer',
      floor: 10,
      hp: 95,
      speed: 2.5,
      wps: [[1.5, -6.5], [8.5, -6.5]],
    });
    addEnemy({
      id: 'f10_e3',
      name: 'Wing Patrol',
      arch: 'guard',
      floor: 10,
      hp: 80,
      speed: 2.3,
      wps: [[-7.5, -6.0], [-7.5, 4.5]],
    });

    // Floor 15 Server Vault: Commander Vikram Miniboss + 2 Enforcers
    this.vikramBoss = addEnemy({
      id: 'f15_vikram',
      name: 'Commander Vikram',
      title: 'Chief of ApexCore Black-Ops Security',
      arch: 'vikram',
      floor: 15,
      hp: 260,
      speed: 2.8,
      isBoss: true,
      wps: [[-2.0, -5.5], [3.5, -5.5], [3.5, 1.0], [-2.0, 1.0]],
    });
    addEnemy({
      id: 'f15_e1',
      name: 'Vault Defender',
      arch: 'enforcer',
      floor: 15,
      hp: 95,
      speed: 2.4,
      wps: [[-6.5, 1.5], [-1.5, 1.5]],
    });
    addEnemy({
      id: 'f15_e2',
      name: 'Server Specialist',
      arch: 'enforcer',
      floor: 15,
      hp: 95,
      speed: 2.4,
      wps: [[6.5, 1.5], [6.5, -6.5]],
    });

    // Floor 19 Executive Suite Elite Guards
    addEnemy({
      id: 'f19_e1',
      name: 'Executive Bodyguard A',
      arch: 'enforcer',
      floor: 19,
      hp: 110,
      speed: 2.7,
      wps: [[-4.0, -3.5], [2.5, -3.5]],
    });
    addEnemy({
      id: 'f19_e2',
      name: 'Executive Bodyguard B',
      arch: 'enforcer',
      floor: 19,
      hp: 110,
      speed: 2.7,
      wps: [[3.5, 4.5], [-4.5, 4.5]],
    });
    addEnemy({
      id: 'f19_e3',
      name: 'Suite Sentinel',
      arch: 'vikram',
      floor: 19,
      hp: 140,
      speed: 2.6,
      wps: [[-6.0, 2.5], [-6.0, -4.5]],
    });

    // Floor 20 Rooftop Helipad: FINAL BOSS MR. KAMLESH + Escort
    this.kamleshBoss = addEnemy({
      id: 'f20_kamlesh',
      name: 'Mr. Kamlesh',
      title: 'Corrupt Syndicate Director · Armored Exosuit',
      arch: 'kamlesh',
      floor: 20,
      hp: 460,
      speed: 3.1,
      isBoss: true,
      wps: [[-5.0, -2.5], [4.5, -2.5], [4.5, 4.0], [-5.0, 4.0]],
    });
    addEnemy({
      id: 'f20_e1',
      name: 'Helipad Marksman',
      arch: 'enforcer',
      floor: 20,
      hp: 90,
      speed: 2.5,
      wps: [[-8.5, 6.0], [-8.5, -6.0]],
    });

    // Intermediate tower patrol squads (Floors 3, 7, 12, 17) for free-roam exploration
    [3, 7, 12, 17].forEach((fl) => {
      addEnemy({
        id: `roam_f${fl}`,
        name: `Floor ${fl} Patrol`,
        arch: 'guard',
        floor: fl,
        hp: 75,
        speed: 2.2,
        wps: [[-4.5, 5.5], [4.5, 5.5], [4.5, -6.5], [-4.5, -6.5]],
      });
    });
  }

  private initParticlesAndVFX(): void {
    // Rain (scaled particle density for smoother integrated laptop GPUs)
    const rainCount = this.isSoftwareGl || this.isLowPowerGpu ? 420 : 850;
    this.rainPositions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 65;
      this.rainPositions[i * 3 + 1] = Math.random() * 28;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 65;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainPoints = new THREE.Points(
      rainGeo,
      new THREE.PointsMaterial({ color: 0xcbd5e1, size: 0.14, transparent: true, opacity: 0.55 }),
    );
    this.scene.add(this.rainPoints);

    // Impact Sparks & Confetti Particle Pool
    const confCount = 240;
    this.confettiPositions = new Float32Array(confCount * 3);
    const colors = new Float32Array(confCount * 3);
    for (let i = 0; i < confCount; i++) {
      this.confettiParticles.push({
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        life: 0,
      });
      const c = new THREE.Color().setHSL(Math.random(), 0.9, 0.6);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    const confGeo = new THREE.BufferGeometry();
    confGeo.setAttribute('position', new THREE.BufferAttribute(this.confettiPositions, 3));
    confGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.confettiPoints = new THREE.Points(
      confGeo,
      new THREE.PointsMaterial({ size: 0.22, vertexColors: true, transparent: true, opacity: 0.95 }),
    );
    this.confettiPoints.frustumCulled = false;
    this.scene.add(this.confettiPoints);

    // Pre-allocated Tracer Beam Pool (Player Cyan / Enemy Red)
    const beamGeo = new THREE.CylinderGeometry(0.025, 0.025, 1, 6);
    beamGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.9,
      });
      const mesh = new THREE.Mesh(beamGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.tracers.push({ mesh, life: 0 });
    }

    // Boss Shockwave Ground Ring
    const swMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.15, 36),
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      }),
    );
    swMesh.rotation.x = -Math.PI / 2;
    swMesh.visible = false;
    this.scene.add(swMesh);
    this.shockwave = {
      mesh: swMesh,
      floor: 20,
      radius: 1,
      maxRadius: 14,
      active: false,
      hitPlayer: false,
    };

    // Objective Diamond Beacon
    this.objectiveBeacon = new THREE.Group();
    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: new THREE.Color('#f59e0b'),
        emissiveIntensity: 1.5,
      }),
    );
    diamond.scale.set(0.85, 1.35, 0.85);
    this.objectiveBeacon.add(diamond);
    this.objectiveBeacon.visible = false;
    this.scene.add(this.objectiveBeacon);

    // Ground Directional Arrow at Feet
    this.playerGuideArrow = new THREE.Group();
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 0.28);
    arrowShape.lineTo(0.2, -0.14);
    arrowShape.lineTo(0, -0.04);
    arrowShape.lineTo(-0.2, -0.14);
    arrowShape.closePath();
    const arrowMesh = new THREE.Mesh(
      new THREE.ShapeGeometry(arrowShape),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    arrowMesh.rotation.x = -Math.PI / 2;
    this.playerGuideArrow.add(arrowMesh);
    this.playerGuideArrow.visible = false;
    this.scene.add(this.playerGuideArrow);

    // Corridor Navigation Chevrons (12)
    const chevShape = new THREE.Shape();
    chevShape.moveTo(0, 0.34);
    chevShape.lineTo(0.32, -0.08);
    chevShape.lineTo(0.18, -0.18);
    chevShape.lineTo(0, 0.08);
    chevShape.lineTo(-0.18, -0.18);
    chevShape.lineTo(-0.32, -0.08);
    chevShape.closePath();
    const chevGeo = new THREE.ShapeGeometry(chevShape);
    chevGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 12; i++) {
      const chev = new THREE.Mesh(
        chevGeo,
        new THREE.MeshBasicMaterial({
          color: 0xfacc15,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      chev.visible = false;
      this.scene.add(chev);
      this.corridorChevrons.push(chev);
    }
  }

  public spawnBurst(origin: THREE.Vector3, count = 40, spread = 7): void {
    let spawned = 0;
    for (let i = 0; i < this.confettiParticles.length && spawned < count; i++) {
      const p = this.confettiParticles[i];
      if (p.life <= 0) {
        p.pos.copy(origin);
        p.vel.set(
          (Math.random() - 0.5) * spread,
          2.5 + Math.random() * 5,
          (Math.random() - 0.5) * spread,
        );
        p.life = 0.9 + Math.random() * 0.9;
        spawned++;
      }
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, isEnemy: boolean): void {
    const slot = this.tracers.find((t) => t.life <= 0) ?? this.tracers[0];
    const dist = Math.max(0.2, start.distanceTo(end));
    slot.mesh.position.copy(start).lerp(end, 0.5);
    slot.mesh.lookAt(end);
    slot.mesh.scale.set(isEnemy ? 1.3 : 1.0, isEnemy ? 1.3 : 1.0, dist);
    const mat = slot.mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(isEnemy ? 0xef4444 : 0x38bdf8);
    mat.opacity = 0.95;
    slot.mesh.visible = true;
    slot.life = 0.09;
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('wheel', this.handleWheel, { passive: true });
    dom.addEventListener('webglcontextlost', (e) => e.preventDefault());
  }

  private handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (this.pointerLocked) {
      this.useCursorAim = false;
      this.pointerDragMoved = false;
      this.pointerNdc.set(0, 0);
      this.aimScreenX = 50;
      this.aimScreenY = 50;
    }
    this.emitHud();
  };

  private requestCanvasPointerLock(): void {
    try {
      const maybePromise = this.renderer.domElement.requestPointerLock?.() as unknown;
      if (maybePromise && typeof (maybePromise as Promise<void>).catch === 'function') {
        (maybePromise as Promise<void>).catch(() => {});
      }
    } catch {
      // Fallback drag-aim works automatically if iframe blocks pointer lock
    }
  }

  private exitCanvasPointerLock(): void {
    try {
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // ignore
    }
  }

  private handleWindowBlur = (): void => {
    this.keys.clear();
    this.isPointerDown = false;
    this.pointerDragMoved = false;
    this.isAiming = false;
    this.hasPointerPos = false;
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    this.keys.add(code);

    if (code === 'Escape') {
      if (this.pointerLocked) {
        this.exitCanvasPointerLock();
        return;
      }
      if (this.mode === 'playing' && !this.elevatorRide) {
        this.setMode('paused');
      } else if (this.mode === 'paused' || this.mode === 'elevator') {
        this.setMode('playing');
      }
      return;
    }

    if (this.mode === 'cutscene' && (code === 'Space' || code === 'Enter' || code === 'KeyE')) {
      this.advanceCutscene();
      return;
    }

    if (this.mode !== 'playing' || this.elevatorRide) return;

    // Final Mission (Floor 19 Hand-to-Hand Brawl) Responsive Controls
    if (this.isFinalBossBrawlActive()) {
      if (this.finalTakedownTimer > 0 || this.finisherCinematicTimer > 0) return;
      if (code === 'KeyE') {
        if (this.canExecuteBossFinisher()) {
          this.triggerContextualFinisher();
        } else {
          this.triggerInteract();
        }
      } else if (code === 'KeyQ') {
        this.triggerLightPunch();
      } else if (code === 'KeyF') {
        this.triggerHeavyPunch();
      } else if (code === 'KeyG') {
        this.triggerGrabSlam();
      } else if (code === 'KeyR') {
        this.toggleTargetLock();
      } else if (code === 'KeyC') {
        this.setBlocking(!this.isBlocking);
      } else if (code === 'Space') {
        e.preventDefault();
        this.triggerDodgeRoll();
      }
      return;
    }

    if (code === 'Digit1') {
      this.switchWeapon('rifle');
    } else if (code === 'Digit2') {
      this.switchWeapon('pistol');
    } else if (code === 'Digit3') {
      this.switchWeapon('knife');
    } else if (code === 'KeyP') {
      this.toggleViewMode();
    } else if (code === 'KeyE') {
      this.triggerInteract();
    } else if (code === 'KeyC') {
      if (!this.activeVehicle) {
        this.isCrouching = !this.isCrouching;
        this.emitHud();
      }
    } else if (code === 'KeyV') {
      this.isAiming = !this.isAiming;
      if (this.isAiming) {
        this.useCursorAim = false;
        this.pointerNdc.set(0, 0);
        this.aimScreenX = 50;
        this.aimScreenY = 50;
      }
      this.emitHud();
    } else if (code === 'KeyR') {
      this.triggerReload();
    } else if (code === 'KeyQ') {
      this.triggerMeleeStrike();
    } else if (code === 'KeyF') {
      this.firePlayerWeapon(true);
    } else if (code === 'KeyG') {
      this.requestForwardWave(this.playerFloor, 2, true);
    } else if (code === 'Space') {
      e.preventDefault();
      this.triggerDodgeRoll();
    } else if (code === 'KeyH' && this.activeVehicle) {
      this.sound.playCarHorn();
      this.addToast('Apex GT Horn!', 'info');
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private updatePointerNdcFromEvent(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const nx = THREE.MathUtils.clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      const ny = THREE.MathUtils.clamp(-((e.clientY - rect.top) / rect.height) * 2 + 1, -1, 1);
      this.pointerNdc.set(nx, ny);
      this.aimScreenX = THREE.MathUtils.clamp(((e.clientX - rect.left) / rect.width) * 100, 3, 97);
      this.aimScreenY = THREE.MathUtils.clamp(((e.clientY - rect.top) / rect.height) * 100, 3, 97);
    }
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.sound.init();
    if (this.mode !== 'playing' || this.elevatorRide) return;
    if (e.target !== this.renderer.domElement) return;
    if (this.isFinalBossBrawlActive()) {
      if (this.finalTakedownTimer > 0 || this.finisherCinematicTimer > 0) return;
      if (e.button === 2) {
        this.setBlocking(true);
        return;
      }
      if (e.button === 0) {
        this.isPointerDown = true;
        this.pointerDragMoved = false;
        this.pointerDownPos = { x: e.clientX, y: e.clientY };
        if (e.shiftKey) {
          this.triggerHeavyPunch();
        } else {
          this.triggerLightPunch();
        }
        return;
      }
    }

    if (this.settings.viewMode === 'fps' && !this.pointerLocked && !this.activeVehicle) {
      this.requestCanvasPointerLock();
    }
    if (!this.pointerLocked) {
      this.updatePointerNdcFromEvent(e);
    }
    this.lastPointerPos = { x: e.clientX, y: e.clientY };
    this.hasPointerPos = true;

    if (e.button === 2) {
      this.isAiming = true;
      this.useCursorAim = false;
      this.manualCamDragCooldown = 1.6;
      this.pointerNdc.set(0, 0);
      this.aimScreenX = 50;
      this.aimScreenY = 50;
      this.emitHud();
      return;
    }
    if (e.button === 0) {
      this.isPointerDown = true;
      this.pointerDragMoved = false;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      if (!this.activeVehicle) {
        const forceCenter = this.settings.viewMode === 'fps' || this.pointerLocked;
        this.useCursorAim = !forceCenter && !this.isAiming;
        this.firePlayerWeapon(forceCenter);
      }
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.mode !== 'playing' || this.elevatorRide) return;

    if (this.pointerLocked) {
      const dx = e.movementX || 0;
      const dy = e.movementY || 0;
      const sensMul = this.isAiming ? 0.58 : 1.0;
      const sens = 0.0028 * this.settings.mouseSensitivity * sensMul;
      this.camYaw -= dx * sens;
      const minPitch = this.settings.viewMode === 'fps' ? -1.15 : -0.25;
      const maxPitch = this.settings.viewMode === 'fps' ? 1.15 : 0.95;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * sens, minPitch, maxPitch);
      this.manualCamDragCooldown = 1.2;
      this.pointerDragMoved = false;
      this.useCursorAim = false;
      this.pointerNdc.set(0, 0);
      this.aimScreenX = 50;
      this.aimScreenY = 50;
      return;
    }

    const dx = this.hasPointerPos ? e.clientX - this.lastPointerPos.x : e.movementX || 0;
    const dy = this.hasPointerPos ? e.clientY - this.lastPointerPos.y : e.movementY || 0;
    this.lastPointerPos = { x: e.clientX, y: e.clientY };
    this.hasPointerPos = true;

    // Ignore cursor motion over React overlays unless actively dragging camera
    if (!this.isPointerDown && !this.isAiming && e.target !== this.renderer.domElement) {
      return;
    }

    this.updatePointerNdcFromEvent(e);

    if (this.isPointerDown || this.isAiming) {
      const distMoved = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y,
      );
      if (distMoved > 5) {
        this.pointerDragMoved = true;
        this.manualCamDragCooldown = 1.6;
      }
      const sensMul = this.isAiming ? 0.65 : 1.0;
      const sens = 0.0055 * this.settings.mouseSensitivity * sensMul;
      this.camYaw -= dx * sens;
      const minPitch = this.settings.viewMode === 'fps' ? -1.15 : -0.25;
      const maxPitch = this.settings.viewMode === 'fps' ? 1.15 : 0.95;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * sens, minPitch, maxPitch);
      if (this.isAiming || this.settings.viewMode === 'fps') {
        this.pointerNdc.set(0, 0);
        this.aimScreenX = 50;
        this.aimScreenY = 50;
        this.useCursorAim = false;
      }
    } else if (!this.activeVehicle && this.settings.viewMode === 'tps') {
      this.useCursorAim = true;
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.button === 2) {
      if (this.isFinalBossBrawlActive()) {
        this.setBlocking(false);
      }
      this.isAiming = false;
      this.emitHud();
    }
    this.isPointerDown = false;
    this.pointerDragMoved = false;
  };

  private handleWheel = (e: WheelEvent): void => {
    if (this.mode !== 'playing') return;
    if (!this.isFinalBossBrawlActive() && this.settings.viewMode === 'fps' && !this.activeVehicle) {
      const order: WeaponSlotId[] = ['rifle', 'pistol', 'knife'];
      const idx = order.indexOf(this.activeWeapon);
      const nextIdx = (idx + (e.deltaY > 0 ? 1 : -1) + order.length) % order.length;
      this.switchWeapon(order[nextIdx]);
      return;
    }
    this.settings.cameraDistance = THREE.MathUtils.clamp(
      this.settings.cameraDistance + e.deltaY * 0.004,
      2.6,
      9.0,
    );
    this.emitHud();
  };

  // =========================================================================
  // PUBLIC API FOR REACT UI
  // =========================================================================

  public startNewGame(_characterId: PlayableCharacterId, startMissionIdx = 0): void {
    this.sound.init();
    this.spawnPlayerRig();
    this.missionIndex = THREE.MathUtils.clamp(startMissionIdx, 0, MISSIONS.length - 1);
    this.stepIndex = 0;
    this.health = 100;
    this.stamina = 100;
    this.suspicion = 0;
    this.activeWeapon = 'rifle';
    this.rifleAmmoInMag = this.rifleMaxMag;
    this.rifleAmmoReserve = 120;
    this.pistolAmmoInMag = this.pistolMaxMag;
    this.pistolAmmoReserve = 60;
    this.syncActiveWeaponAmmo();
    this.crosshairSpread = 0;
    this.weaponSwitchTimer = 0.25;
    this.killFeed = [];
    this.isReloading = false;
    this.isAiming = false;
    this.isCrouching = false;
    this.score = startMissionIdx * 800;
    this.enemiesDefeated = 0;
    this.destructiblesBroken = 0;
    this.evidenceCollected = 0;
    this.endingId = null;
    this.activeVehicle = null;
    this.activeChallenge = null;
    this.elevatorRide = null;
    this.elevatorTargetY = null;
    this.world.safeDoor.rotation.y = 0;
    this.world.resetExecOfficeProps();
    this.postFightExhaustedMode = false;
    this.finalTakedownTimer = 0;
    this.finisherCinematicTimer = 0;
    this.slowMoTimer = 0;
    this.slowMoScale = 1.0;
    this.camShakeTrauma = 0;

    // Reset Destructibles & Pickups
    this.world.destructibles.forEach((d) => {
      d.broken = false;
      d.hp = d.maxHp;
      d.mesh.visible = true;
      if (d.colliderRef) d.colliderRef.disabled = false;
    });
    this.world.pickups.forEach((p) => {
      p.collected = false;
      p.mesh.visible = true;
    });

    // Reset Entrance Beacons & Wave State
    this.waveState = null;
    this.triggeredFloorWaves.clear();
    this.lastWaveEntranceId = undefined;
    this.world.combatEntrances.forEach((ent) => {
      ent.beaconMesh.material = this.world.idleBeaconMat;
    });

    // Remove dynamic wave enemies & reset static Enemies
    this.enemies = this.enemies.filter((en) => {
      if (en.isDynamicWave) {
        this.scene.remove(en.rig.root);
        return false;
      }
      return true;
    });
    this.enemies.forEach((en) => {
      en.defeated = false;
      if (en.id === 'f20_kamlesh') {
        en.floor = 20;
        en.hp = 460;
        en.maxHp = 460;
        en.homePos.set(-5.0, FLOOR_HEIGHTS[20], -2.5);
      } else {
        en.hp = en.maxHp;
      }
      en.bossPhase = 1;
      en.alerted = en.isBoss;
      en.enteredCombatArea = true;
      en.entryTarget = undefined;
      en.navPath = [];
      en.navIndex = 0;
      en.navTimer = 0;
      en.coverPauseTimer = 0;
      en.position.copy(en.homePos);
      en.rig.root.position.copy(en.homePos);
      en.rig.root.visible = true;
      if (en.rig.weaponGroup) en.rig.weaponGroup.visible = true;
      en.animState = 'walk';
      en.hitReactTimer = 0;
    });
    if (this.playerRig.weaponGroup) this.playerRig.weaponGroup.visible = true;

    this.setupMissionStartState(this.missionIndex);
  }

  private setupMissionStartState(missionIdx: number): void {
    this.camPitch = this.settings.viewMode === 'fps' ? 0.04 : 0.2;
    this.useCursorAim = false;
    this.pointerNdc.set(0, 0);
    this.aimScreenX = 50;
    this.aimScreenY = 50;
    this.lastShotYaw = null;

    if (missionIdx === 0) {
      this.keycardLevel = 0;
      this.updateSettings({ timeOfDay: 'night', weather: 'rain' });
      this.playerFloor = 0;
      this.playerPos.set(0, FLOOR_HEIGHTS[0], 7.4);
      this.camYaw = 0;
      this.playerYaw = Math.PI;
      this.world.elevatorCab.position.y = FLOOR_HEIGHTS[0];
      this.snapCameraImmediate();

      this.startCutscene(
        [
          {
            speaker: 'Supriti',
            role: 'Former Analyst · B1 Underground Parking',
            text: 'Twenty stories above me sits Mr. Kamlesh—protected by hired mercenaries and forged audits. Tonight, ApexCore’s empire falls.',
            cameraPreset: 'parking_infil',
            mood: 'determined',
          },
          {
            speaker: 'Supriti',
            role: 'Tactical Briefing',
            text: 'First step: grab the Level-1 Keycard from the B1 security post, use concrete pillars for cover [C], and ascend to the Grand Lobby.',
            cameraPreset: 'hero',
            mood: 'alert',
          },
        ],
        () => {
          this.setMode('playing');
          this.snapCameraImmediate();
          this.addToast('Mission 01: Take cover [C], aim & fire [Click/F], dodge [Space], grab L1 Card [E]!', 'combat');
        },
      );
    } else if (missionIdx === 1) {
      this.keycardLevel = 1;
      this.updateSettings({ timeOfDay: 'night', weather: 'rain' });
      this.playerFloor = 5;
      this.playerPos.set(9.2, FLOOR_HEIGHTS[5], -6.2);
      this.camYaw = 2.25;
      this.playerYaw = 2.25 + Math.PI;
      this.world.elevatorCab.position.y = FLOOR_HEIGHTS[5];
      this.snapCameraImmediate();
      this.setMode('playing');
      this.addToast('Mission 02: Clear Floor 5 patrols and breach Floor 10 for the L2 Keycard!', 'combat');
    } else if (missionIdx === 2) {
      this.keycardLevel = 2;
      this.updateSettings({ timeOfDay: 'night', weather: 'rain' });
      this.playerFloor = 15;
      this.playerPos.set(9.2, FLOOR_HEIGHTS[15], -6.2);
      this.camYaw = 2.25;
      this.playerYaw = 2.25 + Math.PI;
      this.world.elevatorCab.position.y = FLOOR_HEIGHTS[15];
      this.snapCameraImmediate();
      this.startCutscene(
        [
          {
            speaker: 'Commander Vikram',
            role: 'Floor 15 Security Chief',
            text: 'Lock down the Server Vault! Stop Supriti before she touches the encrypted criminal ledgers!',
            cameraPreset: 'vikram',
            mood: 'angry',
          },
          {
            speaker: 'Supriti',
            role: 'Infiltrator',
            text: 'Let’s see how well your armor holds up against a Pulse Disruptor, Vikram.',
            cameraPreset: 'hero',
            mood: 'determined',
          },
        ],
        () => {
          this.setMode('playing');
          this.snapCameraImmediate();
        },
      );
    } else if (missionIdx === 3) {
      this.keycardLevel = 3;
      this.updateSettings({ timeOfDay: 'night', weather: 'drizzle' });
      this.playerFloor = 19;
      this.playerPos.set(9.2, FLOOR_HEIGHTS[19], -6.2);
      this.camYaw = 2.25;
      this.playerYaw = 2.25 + Math.PI;
      this.world.elevatorCab.position.y = FLOOR_HEIGHTS[19];
      this.snapCameraImmediate();
      this.setMode('playing');
      this.addToast('Mission 04: Defeat Floor 19 Executive Guards and crack Kamlesh’s Safe!', 'combat');
    } else {
      this.prepareFinalBossBattle();
      this.startKamleshBossCutscene();
    }
  }

  private isFinalBossBrawlActive(): boolean {
    return (
      this.missionIndex === 4 &&
      this.playerFloor === 19 &&
      !this.postFightExhaustedMode &&
      this.endingId === null
    );
  }

  private prepareFinalBossBattle(): void {
    const f19Y = FLOOR_HEIGHTS[19];
    this.keycardLevel = 3;
    this.updateSettings({ timeOfDay: 'night', weather: 'rain' });
    this.timeHours = 23.6;
    this.applyTimeAndWeatherVisuals();
    this.world.resetExecOfficeProps();

    // Ensure zero side guards spawn or stand behind Supriti — strict 1v1 showdown!
    this.waveState = null;
    this.triggeredFloorWaves.add(19);
    this.enemies.forEach((en) => {
      if (en.id !== 'f20_kamlesh' && (en.floor === 19 || en.floor === 20)) {
        en.defeated = true;
        en.rig.root.visible = false;
      }
    });

    // Stage Supriti and Mr. Kamlesh cleanly facing each other inside Floor 19 Executive Office
    this.playerFloor = 19;
    this.playerPos.set(-1.6, f19Y, 4.6);
    this.world.elevatorCab.position.y = f19Y;
    this.activeVehicle = null;
    this.isCrouching = false;
    this.isInCover = false;
    this.isAiming = false;
    this.useCursorAim = false;
    this.exitCanvasPointerLock();

    const kb = this.kamleshBoss;
    kb.floor = 19;
    kb.hp = 1200;
    kb.maxHp = 1200;
    kb.bossPhase = 1;
    kb.defeated = false;
    kb.alerted = true;
    kb.speed = 3.2;
    kb.position.set(-2.4, f19Y, -3.2);
    kb.yaw = Math.atan2(this.playerPos.x - kb.position.x, this.playerPos.z - kb.position.z);
    kb.rig.root.position.copy(kb.position);
    kb.rig.root.rotation.y = kb.yaw;
    kb.rig.root.visible = true;
    if (kb.rig.weaponGroup) kb.rig.weaponGroup.visible = false;
    if (this.playerRig.weaponGroup) this.playerRig.weaponGroup.visible = false;

    const dx = kb.position.x - this.playerPos.x;
    const dz = kb.position.z - this.playerPos.z;
    this.playerYaw = Math.atan2(dx, dz);
    this.camYaw = this.playerYaw - Math.PI;
    this.camPitch = 0.24;
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerYaw;
    this.playerRig.root.visible = true;

    // Reset melee & boss combat variables
    this.health = 100;
    this.stamina = 100;
    this.isLockedOn = true;
    this.isBlocking = false;
    this.blockJustPressedTimer = 0;
    this.meleeComboStep = 0;
    this.meleeComboCount = 0;
    this.meleeComboResetTimer = 0;
    this.playerAttackAnim = null;
    this.playerAttackAnimTimer = 0;
    this.playerLungeTimer = 0;
    this.grabCooldown = 0;
    this.evadeCounterBuffTimer = 0;
    this.bossStamina = 100;
    this.bossMaxStamina = 100;
    this.bossPostureState = 'aggressive';
    this.bossStaggerTimer = 0;
    this.bossBlockTimer = 0;
    this.bossLightHitsBlocked = 0;
    this.bossLightHitsTaken = 0;
    this.bossAttackCooldown = 1.3;
    this.bossAttackWindup = 0;
    this.bossPendingAttackKind = null;
    this.bossComboRemaining = 0;
    this.bossTelegraphText = null;
    this.bossKnockbackTimer = 0;
    this.bossAnimOverride = null;
    this.bossAnimTimer = 0;
    this.slowMoTimer = 0;
    this.slowMoScale = 1.0;
    this.camShakeTrauma = 0;
    this.envDamagePct = 0;
    this.finisherCinematicTimer = 0;
    this.finalTakedownTimer = 0;
    this.postFightExhaustedMode = false;
    this.world.setExecBossLight(1, 0, false);
    this.snapCameraImmediate();
  }

  private startKamleshBossCutscene(): void {
    this.startCutscene(
      [
        {
          speaker: 'Mr. Kamlesh',
          role: 'Syndicate Director · Floor 19 Executive Office',
          text: 'Twenty floors, my security team, even Vikram—and you march right into my office empty-handed? Security is locked out, Supriti. No guns, no backup—just you and me.',
          cameraPreset: 'exec_confrontation',
          mood: 'angry',
        },
        {
          speaker: 'Supriti',
          role: 'Final Confrontation',
          text: 'Every unpaid night, every threat, every life you crushed inside these glass walls ends right here on this floor, Kamlesh.',
          cameraPreset: 'hero',
          mood: 'determined',
        },
        {
          speaker: 'Mr. Kamlesh',
          role: 'Syndicate Director',
          text: 'Come on then! Let’s see how long that defiance lasts when I break your spirit across my own desk!',
          cameraPreset: 'kamlesh',
          mood: 'angry',
        },
      ],
      () => {
        this.sound.playBossRoar();
        this.setMode('playing');
        this.addToast(
          'FINAL SHOWDOWN: [LMB] Combo · [F] Heavy · [RMB/C] Block & Parry · [Space] Dodge · [G] Grab · [R] Lock-On · [E] Finisher',
          'warning',
        );
      },
    );
  }

  public setMode(newMode: GameMode): void {
    this.mode = newMode;
    this.keys.clear();
    this.isPointerDown = false;
    this.isAiming = false;
    this.hasPointerPos = false;
    if (newMode === 'playing') {
      this.useCursorAim = false;
      this.pointerNdc.set(0, 0);
      this.aimScreenX = 50;
      this.aimScreenY = 50;
    } else {
      this.exitCanvasPointerLock();
      this.viewmodel.root.visible = false;
      this.sound.updateCarEngine(false, 0);
    }
    this.emitHud();
  }

  public advanceCutscene(): void {
    if (!this.activeCutscene) return;
    if (this.cutsceneIndex < this.activeCutscene.length - 1) {
      this.cutsceneIndex++;
      this.sound.playHackSuccess();
      this.emitHud();
    } else {
      const cb = this.afterCutsceneCallback;
      this.activeCutscene = null;
      this.afterCutsceneCallback = null;
      this.cutsceneIndex = 0;
      if (cb) cb();
      else this.setMode('playing');
    }
  }

  public skipCutscene(): void {
    const cb = this.afterCutsceneCallback;
    this.activeCutscene = null;
    this.afterCutsceneCallback = null;
    this.cutsceneIndex = 0;
    if (cb) cb();
    else this.setMode('playing');
  }

  public completeChallenge(bonusScore: number, chosenEnding?: StoryEndingId): void {
    const ch = this.activeChallenge;
    this.activeChallenge = null;

    if (ch === 'm3_vault_decrypt') {
      this.keycardLevel = Math.max(this.keycardLevel, 3);
      this.evidenceCollected += 2;
      this.sound.playHackSuccess();
      this.addToast('Master Executive Keycard Acquired! Floors 19 & 20 Unlocked!', 'success');
      this.completeCurrentStep(bonusScore);
    } else if (ch === 'm4_syndicate_choice') {
      this.world.safeDoor.rotation.y = -1.6;
      this.evidenceCollected += 2;
      this.sound.playHackSuccess();
      this.completeCurrentStep(bonusScore);
      // Transition cleanly into the Final Mission Executive Office showdown on Floor 19!
      this.prepareFinalBossBattle();
      this.startKamleshBossCutscene();
    } else if (ch === 'm5_ending_choice') {
      const finalEnding: StoryEndingId = chosenEnding ?? 'justice';
      this.endingId = finalEnding;
      this.score += bonusScore;
      const onExecFloor = this.playerFloor === 19;
      this.spawnBurst(
        onExecFloor ? this.world.confettiOrigin : this.world.rooftopConfettiOrigin,
        120,
        11,
      );
      this.sound.playPrankHorn();

      const lines: CutsceneLine[] =
        finalEnding === 'justice'
          ? [
              {
                speaker: 'Supriti',
                role: 'Whistleblower Justice Ending',
                text: 'Transmission complete. Every forged invoice, shell wire, and blackmail tape is live with Police & Regulators. Look at the skyline, Kamlesh—your reign is over.',
                cameraPreset: onExecFloor ? 'wide_office' : 'rooftop_orbit',
                mood: 'triumph',
              },
            ]
          : finalEnding === 'takeover'
            ? [
                {
                  speaker: 'Supriti',
                  role: 'Corruption Shattered Ending',
                  text: 'The board has frozen Kamlesh’s shares and handed emergency oversight to the employees he crushed. ApexCore rebuilds under honest leadership today.',
                  cameraPreset: onExecFloor ? 'wide_office' : 'rooftop_orbit',
                  mood: 'triumph',
                },
              ]
            : [
                {
                  speaker: 'Supriti',
                  role: 'Ghost of ApexCore Ending',
                  text: 'Sirens echo twenty stories below while the encrypted ledger rests safely in my drive. Nobody will ever trace who dismantled Kamlesh’s syndicate tonight.',
                  cameraPreset: onExecFloor ? 'exec_exhausted' : 'rooftop_orbit',
                  mood: 'exhausted',
                },
              ];

      this.startCutscene(lines, () => {
        this.setMode('victory');
      });
    } else {
      this.setMode('playing');
    }
  }

  public cancelChallenge(): void {
    this.activeChallenge = null;
    this.setMode('playing');
  }

  public selectElevatorFloor(targetFloor: number, directToMission = false): void {
    const requiredLevel = targetFloor >= 19 ? 3 : targetFloor >= 11 ? 2 : targetFloor >= 2 ? 1 : 0;
    if (!directToMission && this.keycardLevel < requiredLevel) {
      this.sound.playAlertWhistle();
      this.addToast(
        `Access Denied! Floor ${targetFloor} requires Level-${requiredLevel} Keycard.`,
        'warning',
      );
      return;
    }

    this.sound.playElevatorChime();
    const fromFloor = this.playerFloor;
    this.elevatorRide = {
      fromFloor,
      toFloor: targetFloor,
      currentDisplayFloor: fromFloor,
    };
    this.elevatorTargetY = FLOOR_HEIGHTS[targetFloor];
    this.playerFloor = targetFloor;
    this.playerPos.set(11.3, this.playerPos.y, -9.2);
    this.setMode('playing');
    const lbl = targetFloor === 0 ? 'B1 Parking' : targetFloor === 20 ? 'Floor 20 Rooftop' : `Floor ${targetFloor}`;
    this.addToast(`Express Elevator moving directly to ${lbl}...`, 'info');
  }

  public retryFromBusted(): void {
    this.health = 100;
    this.stamina = 100;
    this.rifleAmmoInMag = this.rifleMaxMag;
    this.rifleAmmoReserve = Math.max(this.rifleAmmoReserve, 90);
    this.pistolAmmoInMag = this.pistolMaxMag;
    this.pistolAmmoReserve = Math.max(this.pistolAmmoReserve, 48);
    this.syncActiveWeaponAmmo();
    this.crosshairSpread = 0;
    this.damageFlash = 0;
    this.activeVehicle = null;
    const respawnFloor = this.missionIndex === 0 ? 0 : this.missionIndex === 1 ? 5 : this.missionIndex === 2 ? 15 : 19;
    this.playerFloor = respawnFloor;
    if (this.missionIndex === 4) {
      this.prepareFinalBossBattle();
      this.setMode('playing');
      this.addToast('Rematch in Executive Office! Time Block [RMB/C] for Counters and break guard with Heavy [F]!', 'info');
      return;
    }
    if (respawnFloor === 0) {
      this.playerPos.set(0, FLOOR_HEIGHTS[0], 7.4);
      this.camYaw = 0;
      this.playerYaw = Math.PI;
    } else {
      this.playerPos.set(9.2, FLOOR_HEIGHTS[respawnFloor], -6.2);
      this.camYaw = 2.25;
      this.playerYaw = 2.25 + Math.PI;
    }
    this.camPitch = this.settings.viewMode === 'fps' ? 0.04 : 0.2;
    this.world.elevatorCab.position.y = FLOOR_HEIGHTS[respawnFloor];
    this.snapCameraImmediate();
    // Revive floor enemies slightly if boss fight retry
    this.enemies.forEach((e) => {
      if (e.floor === respawnFloor && e.isBoss) {
        e.hp = e.maxHp;
        e.defeated = false;
        e.rig.root.visible = true;
      }
    });
    this.setMode('playing');
    this.addToast('Respawned at sector checkpoint. Use Cover [C] and Dodge Roll [Space]!', 'info');
  }

  public continueFreeRoam(): void {
    this.keycardLevel = 3;
    this.setMode('playing');
    this.addToast('All 20 Skyscraper Floors + B1 Parking unlocked in Open-World Free Roam!', 'success');
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...partial };
    this.sound.setVolumes(
      this.settings.masterVolume,
      this.settings.musicVolume,
      this.settings.sfxVolume,
    );
    if (partial.highContrastSigns !== undefined) {
      this.world.setHighContrastSigns(partial.highContrastSigns);
    }
    if (partial.voiceNavigation === false && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (partial.timeOfDay) {
      const mapHours: Record<TimeOfDay, number> = {
        morning: 8.5,
        noon: 13.0,
        sunset: 18.2,
        night: 22.5,
      };
      this.timeHours = mapHours[partial.timeOfDay];
    }
    if (partial.graphicsQuality && !this.isSoftwareGl) {
      // Reset adaptive governor when player explicitly chooses a quality preset
      this.adaptiveDownscale = false;
      this.perfFrameSum = 0;
      this.perfFrameCount = 0;
      this.perfLowStreak = 0;

      if (!partial.renderFeatures) {
        this.settings.renderFeatures = { ...RENDER_FEATURE_PRESETS[partial.graphicsQuality] };
      }

      const ratio = this.getTargetPixelRatio(partial.graphicsQuality);
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(w, h);
    }
    if (partial.renderFeatures) {
      // Player explicitly customized effects — respect their choice instead of auto-downscaling
      this.adaptiveDownscale = false;
      this.perfLowStreak = 0;
      this.settings.renderFeatures = { ...partial.renderFeatures };
    }

    const rf = this.settings.renderFeatures;
    const needsComposer =
      !this.isSoftwareGl &&
      (this.settings.graphicsQuality !== 'balanced' ||
        rf.ambientOcclusion ||
        rf.motionBlur ||
        rf.colorGrade);
    if (needsComposer) {
      this.ensureComposer();
      const ratio = this.getTargetPixelRatio(this.settings.graphicsQuality);
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.composer?.setPixelRatio(ratio);
      this.composer?.setSize(w, h);
      this.bloomPass?.setSize(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
    }
    if (this.bloomPass) {
      this.bloomPass.enabled = this.settings.graphicsQuality !== 'balanced';
    }

    this.applyRenderFeatures(rf);
    this.applyTimeAndWeatherVisuals();
    this.emitHud();
  }

  // =========================================================================
  // COMBAT ACTIONS: WEAPONS (M4A4-PULSE / USP-S / KNIFE), RELOAD, MELEE, DODGE
  // =========================================================================

  private syncActiveWeaponAmmo(): void {
    if (this.activeWeapon === 'rifle') {
      this.ammoInMag = this.rifleAmmoInMag;
      this.magSize = this.rifleMaxMag;
      this.ammoReserve = this.rifleAmmoReserve;
    } else if (this.activeWeapon === 'pistol') {
      this.ammoInMag = this.pistolAmmoInMag;
      this.magSize = this.pistolMaxMag;
      this.ammoReserve = this.pistolAmmoReserve;
    } else {
      this.ammoInMag = 0;
      this.magSize = 0;
      this.ammoReserve = 0;
    }
  }

  public switchWeapon(slot: WeaponSlotId): void {
    if (this.activeWeapon === slot) return;
    this.activeWeapon = slot;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.weaponSwitchTimer = 0.28;
    this.crosshairSpread = 0.15;
    this.syncActiveWeaponAmmo();
    this.sound.playWeaponSwitch();
    this.emitHud();
  }

  public toggleViewMode(): void {
    if (this.isFinalBossBrawlActive()) {
      this.addToast('Final Hand-to-Hand Boss Fight stays in Third-Person Action Camera!', 'info');
      return;
    }
    const nextMode = this.settings.viewMode === 'fps' ? 'tps' : 'fps';
    this.settings = { ...this.settings, viewMode: nextMode };
    if (nextMode === 'tps') {
      this.exitCanvasPointerLock();
      this.camPitch = THREE.MathUtils.clamp(this.camPitch, -0.25, 0.95);
    } else {
      this.camPitch = THREE.MathUtils.clamp(this.camPitch, -0.8, 0.8);
      this.useCursorAim = false;
      this.pointerNdc.set(0, 0);
      this.aimScreenX = 50;
      this.aimScreenY = 50;
    }
    this.snapCameraImmediate();
    this.addToast(
      nextMode === 'fps'
        ? 'View: Counter-Strike FPS Mode (Click screen to lock aim)'
        : 'View: Third-Person Action Camera',
      'info',
    );
    this.emitHud();
  }

  private getActiveWeaponName(): string {
    if (this.activeWeapon === 'rifle') return 'M4A4-Pulse';
    if (this.activeWeapon === 'pistol') return 'USP-S Tactical';
    return 'Combat Knife';
  }

  public firePlayerWeapon(fromCenter = false): void {
    if (this.mode !== 'playing' || this.activeVehicle || this.elevatorRide) return;
    this.sound.init();
    if (this.activeWeapon === 'knife') {
      this.triggerMeleeStrike();
      return;
    }
    if (this.isReloading || this.shootCooldown > 0) return;

    const currentMag = this.activeWeapon === 'rifle' ? this.rifleAmmoInMag : this.pistolAmmoInMag;
    if (currentMag <= 0) {
      this.triggerReload();
      return;
    }

    if (this.activeWeapon === 'rifle') {
      this.rifleAmmoInMag--;
      this.shootCooldown = 0.11;
      this.shootAnimTimer = 0.14;
      this.sound.playRifleShot();
    } else {
      this.pistolAmmoInMag--;
      this.shootCooldown = 0.21;
      this.shootAnimTimer = 0.18;
      this.sound.playGunshot();
    }
    this.syncActiveWeaponAmmo();

    const recoilFactor = this.isCrouching ? 0.55 : this.isAiming ? 0.65 : 1.0;
    const prevSpread = this.crosshairSpread;
    if (this.settings.viewMode === 'fps') {
      this.camPitch = THREE.MathUtils.clamp(
        this.camPitch - (this.activeWeapon === 'rifle' ? 0.011 : 0.015) * recoilFactor,
        -1.15,
        1.15,
      );
    }
    this.crosshairSpread = Math.min(
      1.6,
      this.crosshairSpread + (this.activeWeapon === 'rifle' ? 0.32 : 0.22) * recoilFactor,
    );

    if (fromCenter || this.settings.viewMode === 'fps' || this.pointerLocked) {
      this.useCursorAim = false;
      this.pointerNdc.set(0, 0);
      this.aimScreenX = 50;
      this.aimScreenY = 50;
    }

    // Compute exact ray from camera through active crosshair with CS spray spread
    const baseNdc =
      fromCenter || !this.useCursorAim || this.isAiming || this.settings.viewMode === 'fps'
        ? _zeroNdc
        : this.pointerNdc;
    const spreadAmp = prevSpread * 0.014 * recoilFactor;
    const jitterNdc = new THREE.Vector2(
      THREE.MathUtils.clamp(baseNdc.x + (Math.random() - 0.5) * spreadAmp, -1, 1),
      THREE.MathUtils.clamp(baseNdc.y + (Math.random() - 0.5) * spreadAmp, -1, 1),
    );

    this.camera.updateMatrixWorld(true);
    this.combatRaycaster.setFromCamera(jitterNdc, this.camera);
    _aimOrigin.copy(this.combatRaycaster.ray.origin);
    _aimDir.copy(this.combatRaycaster.ray.direction).normalize();

    let bestHitDist = 80;
    const hitPoint = _aimOrigin.clone().addScaledVector(_aimDir, bestHitDist);

    // 1. Check wall/world occlusion first
    this.combatRaycaster.near = 0.35;
    this.combatRaycaster.far = 80;
    const wallHits = this.combatRaycaster.intersectObjects(this.world.cameraCollisionMeshes, false);
    if (wallHits.length > 0 && wallHits[0].distance < bestHitDist) {
      bestHitDist = wallHits[0].distance;
      hitPoint.copy(wallHits[0].point);
    }

    // 2. Check enemy hitbox intersection along aim ray
    let hitEnemy: EnemyActor | null = null;
    let isCrit = false;
    const pFootY = FLOOR_HEIGHTS[this.playerFloor] ?? 0;
    const hitRadiusBonus = this.settings.viewMode === 'fps' ? 0.14 : fromCenter ? 0.22 : 0.08;
    for (const en of this.enemies) {
      if (en.defeated || en.floor !== this.playerFloor) continue;
      _v1.set(en.position.x, pFootY + 1.1, en.position.z);
      const tProj = _v1.clone().sub(_aimOrigin).dot(_aimDir);
      if (tProj < 0.35 || tProj > bestHitDist) continue;
      const closestPt = _aimOrigin.clone().addScaledVector(_aimDir, tProj);
      const radialDist = Math.hypot(closestPt.x - en.position.x, closestPt.z - en.position.z);
      if (
        radialDist < (en.isBoss ? 0.78 : 0.62) + hitRadiusBonus &&
        closestPt.y >= pFootY - 0.1 &&
        closestPt.y <= pFootY + 2.05
      ) {
        bestHitDist = tProj;
        hitPoint.copy(closestPt);
        hitEnemy = en;
        isCrit = closestPt.y > pFootY + 1.38;
      }
    }

    // 3. Check destructible objects if closer than enemy/wall
    let hitDestructible: (typeof this.world.destructibles)[number] | null = null;
    for (const prop of this.world.destructibles) {
      if (prop.broken || prop.floor !== this.playerFloor) continue;
      const tProj = prop.position.clone().sub(_aimOrigin).dot(_aimDir);
      if (tProj < 0.35 || tProj > bestHitDist) continue;
      const closestPt = _aimOrigin.clone().addScaledVector(_aimDir, tProj);
      if (closestPt.distanceTo(prop.position) <= prop.hitRadius + 0.35) {
        bestHitDist = tProj;
        hitPoint.copy(closestPt);
        hitEnemy = null;
        hitDestructible = prop;
      }
    }

    // Rotate Supriti directly toward the target she is firing at & refresh matrices for accurate muzzle tracer!
    const aimDx = hitPoint.x - this.playerPos.x;
    const aimDz = hitPoint.z - this.playerPos.z;
    if (aimDx * aimDx + aimDz * aimDz > 0.05) {
      this.playerYaw = Math.atan2(aimDx, aimDz);
    } else {
      this.playerYaw = this.camYaw + Math.PI;
    }
    this.lastShotYaw = this.playerYaw;
    this.playerRig.root.rotation.y = this.playerYaw;
    this.playerRig.root.updateMatrixWorld(true);

    // Subtle camera follow when shooting off-center in TPS so player keeps fighting in front of camera
    if (this.settings.viewMode === 'tps' && !fromCenter && this.useCursorAim && Math.abs(baseNdc.x) > 0.18) {
      this.camYaw -= baseNdc.x * 0.18;
    }

    // Spawn Tracer from FPS Viewmodel Muzzle or 3P Weapon Muzzle
    if (this.settings.viewMode === 'fps' && this.viewmodel) {
      this.viewmodel.muzzleTip.getWorldPosition(_muzzlePos);
    } else if (this.playerRig.muzzlePoint) {
      this.playerRig.muzzlePoint.getWorldPosition(_muzzlePos);
    } else {
      _muzzlePos.set(this.playerPos.x, this.playerPos.y + 1.35, this.playerPos.z);
    }
    this.muzzleLight.position.copy(_muzzlePos);
    this.muzzleLight.intensity = 3.2;
    this.spawnTracer(_muzzlePos, hitPoint, false);

    if (hitEnemy) {
      const dmg =
        this.activeWeapon === 'pistol' ? (isCrit ? 78 : 28) : isCrit ? 54 : 26;
      this.damageEnemy(hitEnemy, dmg, isCrit, this.getActiveWeaponName());
    } else if (hitDestructible) {
      this.damageDestructible(hitDestructible, 30);
    } else {
      this.spawnBurst(hitPoint, 8, 3);
    }

    // Alert enemies on same floor to gunshot (USP-S silenced pistol has tighter alert radius!)
    const noiseRange = this.activeWeapon === 'pistol' ? 11 : 20;
    this.enemies.forEach((en) => {
      if (!en.defeated && en.floor === this.playerFloor && en.position.distanceTo(this.playerPos) < noiseRange) {
        en.alerted = true;
      }
    });

    if (this.ammoInMag === 0 && this.ammoReserve > 0) {
      this.triggerReload();
    }
    this.emitHud();
  }

  private damageEnemy(
    en: EnemyActor,
    dmg: number,
    isCrit = false,
    weaponLabel = 'M4A4-Pulse',
  ): void {
    if (en.defeated) return;
    en.hp = Math.max(0, en.hp - dmg);
    en.alerted = true;
    en.hitReactTimer = 0.22;
    this.hitmarkerTimer = 0.16;
    this.sound.playHitmarker(isCrit);
    this.spawnBurst(en.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 14, 4);

    if (en.isBoss && en.id === 'f20_kamlesh' && en.hp <= en.maxHp * 0.5 && en.bossPhase === 1) {
      en.bossPhase = 2;
      en.speed = 3.7;
      this.addToast('Mr. Kamlesh Phase 2: "ENOUGH! SECURITY PROTOCOL OMEGA!"', 'warning');
    }

    if (en.hp <= 0) {
      if (en.id === 'f20_kamlesh' && this.missionIndex === 4 && !en.defeated) {
        this.startFinalBossTakedownSequence();
        return;
      }
      en.defeated = true;
      en.animState = 'downed';
      this.enemiesDefeated++;
      const pts = en.id === 'f20_kamlesh' ? 1500 : en.isBoss ? 600 : 150;
      this.score += pts;
      this.pushKillFeed('Supriti', weaponLabel, en.name, isCrit);
      this.spawnBurst(en.position.clone().add(new THREE.Vector3(0, 1.0, 0)), 25, 5);
      this.addToast(
        en.isBoss ? `DEFEATED ${en.name.toUpperCase()}! (+${pts} pts)` : `Neutralized ${en.name} (+${pts} pts)`,
        'success',
      );
      if (!en.isBoss) {
        this.world.spawnDynamicPickup(
          en.position.x,
          en.floor,
          en.position.z,
          Math.random() > 0.45 ? 'ammo' : 'health',
        );
      }
      this.checkFloorClearObjective();
    }
  }

  private pushKillFeed(killer: string, weapon: string, victim: string, headshot: boolean): void {
    const id = this.killFeedSeq++;
    this.killFeed = [{ id, killer, weapon, victim, headshot }, ...this.killFeed].slice(0, 4);
    window.setTimeout(() => {
      this.killFeed = this.killFeed.filter((k) => k.id !== id);
      this.emitHud();
    }, 5200);
  }

  private damageDestructible(prop: (typeof this.world.destructibles)[number], dmg: number): void {
    prop.hp -= dmg;
    this.spawnBurst(prop.position, 10, 4);
    if (prop.hp <= 0 && !prop.broken) {
      prop.broken = true;
      prop.mesh.visible = false;
      if (prop.colliderRef) {
        prop.colliderRef.disabled = true;
        this.navMesh.invalidateFloor(prop.floor);
      }
      this.destructiblesBroken++;
      this.score += 50;

      if (prop.kind === 'glass') {
        this.sound.playGlassShatter();
        this.spawnBurst(prop.position, 32, 7);
        this.addToast('Glass Partition Shattered!', 'info');
      } else if (prop.kind === 'crate') {
        this.sound.playMeleeStrike();
        this.spawnBurst(prop.position, 22, 6);
        this.world.spawnDynamicPickup(
          prop.position.x,
          prop.floor,
          prop.position.z,
          prop.dropKind ?? 'ammo',
        );
      } else if (prop.kind === 'explosive' || prop.kind === 'server_node') {
        this.sound.playExplosion();
        this.spawnBurst(prop.position, 65, 11);
        this.addToast(
          prop.kind === 'server_node' ? 'Server Node Detonated! Shockwave!' : 'Canister Exploded!',
          'combat',
        );
        this.enemies.forEach((en) => {
          if (!en.defeated && en.floor === prop.floor && en.position.distanceTo(prop.position) < 4.8) {
            this.damageEnemy(en, 68, true, 'HE Detonation');
          }
        });
      }
    }
  }

  public triggerReload(): void {
    if (this.activeWeapon === 'knife') return;
    if (this.isReloading || this.ammoInMag >= this.magSize || this.ammoReserve <= 0) return;
    this.isReloading = true;
    this.reloadTimer = this.activeWeapon === 'rifle' ? 1.15 : 0.9;
    this.sound.playReload();
    this.emitHud();
  }

  public triggerMeleeStrike(): void {
    if (this.mode !== 'playing' || this.activeVehicle) return;
    if (this.isFinalBossBrawlActive()) {
      this.triggerLightPunch();
      return;
    }
    if (this.meleeCooldown > 0) return;
    this.sound.init();
    this.meleeCooldown = this.activeWeapon === 'knife' ? 0.42 : 0.65;
    this.meleeAnimTimer = 0.3;
    this.sound.playMeleeStrike();

    let hitAny = false;
    for (const en of this.enemies) {
      if (en.defeated || en.floor !== this.playerFloor) continue;
      if (en.position.distanceTo(this.playerPos) <= 2.9) {
        const dmg = en.alerted ? (this.activeWeapon === 'knife' ? 75 : 55) : 130;
        this.damageEnemy(en, dmg, !en.alerted, 'Combat Knife');
        hitAny = true;
        break;
      }
    }
    if (!hitAny) {
      for (const prop of this.world.destructibles) {
        if (!prop.broken && prop.floor === this.playerFloor && prop.position.distanceTo(this.playerPos) <= 2.8) {
          this.damageDestructible(prop, 45);
          break;
        }
      }
    }
    this.emitHud();
  }

  public triggerDodgeRoll(): void {
    if (this.mode !== 'playing' || this.activeVehicle || this.dodgeCooldown > 0 || this.dodgeTimer > 0) return;
    if (this.stamina < 18) return;
    this.sound.init();
    this.stamina -= 18;
    this.isBlocking = false;
    this.dodgeTimer = 0.42;
    this.dodgeCooldown = 0.68;
    this.isCrouching = false;

    const fwdX = -Math.sin(this.camYaw);
    const fwdZ = -Math.cos(this.camYaw);
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);
    let mx = this.gpMoveX;
    let mz = this.gpMoveZ;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;

    if (Math.abs(mx) > 0.1 || Math.abs(mz) > 0.1) {
      this.dodgeDir.set(fwdX * mz + rightX * mx, 0, fwdZ * mz + rightZ * mx).normalize();
    } else if (this.isFinalBossBrawlActive()) {
      // Quick lateral sidestep when dodging neutral during boss brawl
      this.dodgeDir.set(rightX, 0, rightZ).normalize();
    } else {
      this.dodgeDir.set(fwdX, 0, fwdZ).normalize();
    }
    this.playerYaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
    this.sound.playDodgeWhoosh();
    this.spawnBurst(this.playerPos.clone().add(new THREE.Vector3(0, 0.3, 0)), 10, 3);

    // Reward close-range evasion right before Kamlesh swings!
    if (this.isFinalBossBrawlActive() && this.bossAttackWindup > 0 && this.kamleshBoss.position.distanceTo(this.playerPos) < 3.8) {
      this.evadeCounterBuffTimer = 1.6;
      this.stamina = Math.min(100, this.stamina + 12);
      this.slowMoTimer = 0.25;
      this.slowMoScale = 0.42;
      this.addToast('Clean Evade! Next strike empowers!', 'info');
    }
    this.emitHud();
  }

  // =========================================================================
  // FINAL MISSION HAND-TO-HAND COMBAT SYSTEM (FLOOR 19 EXECUTIVE OFFICE)
  // =========================================================================

  private faceTargetDuringAttack(): void {
    const kb = this.kamleshBoss;
    const dx = kb.position.x - this.playerPos.x;
    const dz = kb.position.z - this.playerPos.z;
    const dist = Math.hypot(dx, dz);
    if (this.isLockedOn || dist < 4.5) {
      this.playerYaw = Math.atan2(dx, dz);
    }
  }

  private isBossInFrontAttackCone(maxRange: number): boolean {
    const kb = this.kamleshBoss;
    const dx = kb.position.x - this.playerPos.x;
    const dz = kb.position.z - this.playerPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > maxRange || dist < 0.05) return dist <= maxRange;
    const fwdX = Math.sin(this.playerYaw);
    const fwdZ = Math.cos(this.playerYaw);
    const dot = (dx / dist) * fwdX + (dz / dist) * fwdZ;
    return dot >= 0.32;
  }

  private canExecuteBossFinisher(): boolean {
    if (!this.isFinalBossBrawlActive() || this.kamleshBoss.defeated) return false;
    const dist = this.kamleshBoss.position.distanceTo(this.playerPos);
    return this.bossPostureState === 'staggered' && dist <= 3.4;
  }

  public toggleTargetLock(): void {
    if (!this.isFinalBossBrawlActive()) return;
    this.isLockedOn = !this.isLockedOn;
    this.addToast(this.isLockedOn ? 'Target Locked: Mr. Kamlesh' : 'Target Lock Released', 'info');
    this.emitHud();
  }

  public setBlocking(active: boolean): void {
    if (!this.isFinalBossBrawlActive()) return;
    if (active && !this.isBlocking) {
      this.blockJustPressedTimer = 0.34;
    }
    this.isBlocking = active;
    this.emitHud();
  }

  public triggerLightPunch(): void {
    if (!this.isFinalBossBrawlActive() || this.meleeCooldown > 0 || this.dodgeTimer > 0) return;
    if (this.stamina < 8) return;
    this.sound.init();
    this.isBlocking = false;
    this.stamina = Math.max(0, this.stamina - 8);
    this.faceTargetDuringAttack();

    this.meleeComboStep = (this.meleeComboStep % 3) + 1;
    this.meleeComboResetTimer = 0.95;
    this.meleeCooldown = this.meleeComboStep === 3 ? 0.38 : 0.25;
    this.playerAttackAnim =
      this.meleeComboStep === 1 ? 'punch_left' : this.meleeComboStep === 2 ? 'punch_right' : 'punch_heavy';
    this.playerAttackAnimTimer = 0.26;
    this.playerLungeVel.set(Math.sin(this.playerYaw) * 5.2, 0, Math.cos(this.playerYaw) * 5.2);
    this.playerLungeTimer = 0.12;
    this.sound.playPunchLight(this.meleeComboStep);

    const kb = this.kamleshBoss;
    if (this.isBossInFrontAttackCone(2.85)) {
      const evadeBonus = this.evadeCounterBuffTimer > 0 ? 1.45 : 1.0;
      this.evadeCounterBuffTimer = 0;

      if (this.bossPostureState === 'dodging') {
        this.addToast('Kamlesh weaved past your punch!', 'info');
      } else if (this.bossPostureState === 'blocking') {
        this.sound.playBlockClank();
        this.bossStamina = Math.max(0, this.bossStamina - 12);
        this.bossLightHitsBlocked++;
        kb.hp = Math.max(1, kb.hp - 6);
        this.spawnBurst(kb.position.clone().add(new THREE.Vector3(0, 1.3, 0)), 8, 3);
        if (kb.bossPhase >= 2 && this.bossLightHitsBlocked >= 3) {
          this.bossLightHitsBlocked = 0;
          this.bossBlockTimer = 0;
          this.bossPostureState = 'aggressive';
          this.bossAttackWindup = 0.22;
          this.bossPendingAttackKind = 'jab';
          this.bossTelegraphText = 'BOSS COUNTER!';
        } else {
          this.addToast('Blocked! Shatter Kamlesh’s guard with Heavy [F] or Grab [G]!', 'info');
        }
      } else {
        const baseDmg = this.meleeComboStep === 3 ? 42 : this.meleeComboStep === 2 ? 28 : 24;
        const dmg = Math.round(baseDmg * evadeBonus);
        this.meleeComboCount++;
        this.hitmarkerTimer = 0.16;
        this.camShakeTrauma = Math.min(1, this.camShakeTrauma + (this.meleeComboStep === 3 ? 0.35 : 0.18));
        this.bossStamina = Math.max(0, this.bossStamina - (this.meleeComboStep === 3 ? 26 : 16));
        this.bossLightHitsTaken++;

        // Knockback & environmental reaction
        const pushForce = this.meleeComboStep === 3 ? 5.2 : 2.2;
        this.bossKnockbackVel.set(Math.sin(this.playerYaw) * pushForce, 0, Math.cos(this.playerYaw) * pushForce);
        this.bossKnockbackTimer = 0.16;
        kb.hitReactTimer = 0.22;
        this.world.scatterExecPapers(kb.position, this.meleeComboStep === 3 ? 12 : 5, 4.2);
        if (this.meleeComboStep === 3) {
          const hitProps = this.world.impactExecPropsNear(kb.position, 1.4, this.bossKnockbackVel);
          if (hitProps > 0) this.sound.playFurnitureCrash();
        }

        // Phase 1/2 smart defensive AI trigger after sustained light hits
        if (this.bossLightHitsTaken >= 3 && kb.bossPhase >= 1 && this.bossPostureState !== 'staggered') {
          this.bossLightHitsTaken = 0;
          if (kb.bossPhase >= 2 && Math.random() < 0.45 && this.bossStamina > 25) {
            this.bossPostureState = 'dodging';
            this.bossStamina -= 18;
            this.bossBlockTimer = 0.42;
            const sideSign = Math.random() > 0.5 ? 1 : -1;
            this.bossKnockbackVel.set(
              Math.cos(this.playerYaw) * sideSign * 6.8,
              0,
              -Math.sin(this.playerYaw) * sideSign * 6.8,
            );
            this.bossKnockbackTimer = 0.24;
          } else {
            this.bossPostureState = 'blocking';
            this.bossBlockTimer = 1.65;
            this.bossLightHitsBlocked = 0;
          }
        }

        this.applyBossMeleeDamage(dmg, this.meleeComboStep === 3, `Combo Strike ${this.meleeComboStep}`);
      }
    }
    this.emitHud();
  }

  public triggerHeavyPunch(): void {
    if (!this.isFinalBossBrawlActive() || this.meleeCooldown > 0 || this.dodgeTimer > 0) return;
    if (this.stamina < 20) {
      this.addToast('Low Stamina!', 'warning');
      return;
    }
    this.sound.init();
    this.isBlocking = false;
    this.stamina = Math.max(0, this.stamina - 20);
    this.faceTargetDuringAttack();
    this.meleeCooldown = 0.56;
    this.meleeComboResetTimer = 1.05;
    this.playerAttackAnim = 'punch_heavy';
    this.playerAttackAnimTimer = 0.36;
    this.playerLungeVel.set(Math.sin(this.playerYaw) * 7.2, 0, Math.cos(this.playerYaw) * 7.2);
    this.playerLungeTimer = 0.16;
    this.sound.playPunchHeavy();

    const kb = this.kamleshBoss;
    if (this.isBossInFrontAttackCone(3.1)) {
      // In Phase 2+, Kamlesh may actively dodge a frontal heavy if he has plenty of stamina and isn't staggered
      if (
        kb.bossPhase >= 2 &&
        this.bossPostureState === 'aggressive' &&
        this.bossStamina > 55 &&
        this.bossAttackWindup <= 0 &&
        Math.random() < 0.35
      ) {
        this.bossPostureState = 'dodging';
        this.bossStamina -= 24;
        this.bossBlockTimer = 0.45;
        const sideSign = Math.random() > 0.5 ? 1 : -1;
        this.bossKnockbackVel.set(
          Math.cos(this.playerYaw) * sideSign * 7.5,
          0,
          -Math.sin(this.playerYaw) * sideSign * 7.5,
        );
        this.bossKnockbackTimer = 0.24;
        this.addToast('Kamlesh sidestepped your Heavy Strike!', 'warning');
        this.emitHud();
        return;
      }

      const wasBlocking = this.bossPostureState === 'blocking';
      const evadeBonus = this.evadeCounterBuffTimer > 0 ? 1.45 : 1.0;
      this.evadeCounterBuffTimer = 0;
      const dmg = Math.round((wasBlocking ? 78 : 66) * evadeBonus);
      this.meleeComboCount++;
      this.hitmarkerTimer = 0.22;
      this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.55);
      this.bossStamina = Math.max(0, this.bossStamina - (wasBlocking ? 60 : 42));
      this.bossKnockbackVel.set(Math.sin(this.playerYaw) * 8.2, 0, Math.cos(this.playerYaw) * 8.2);
      this.bossKnockbackTimer = 0.24;
      kb.hitReactTimer = 0.36;

      this.world.scatterExecPapers(kb.position, 18, 5.4);
      const propsHit = this.world.impactExecPropsNear(kb.position, 1.9, this.bossKnockbackVel);
      if (propsHit > 0) {
        this.sound.playFurnitureCrash();
        this.envDamagePct = Math.min(100, this.envDamagePct + propsHit * 10);
      }

      if (wasBlocking || this.bossStamina <= 0) {
        this.bossPostureState = 'staggered';
        this.bossStaggerTimer = 2.6;
        this.bossBlockTimer = 0;
        this.bossAttackWindup = 0;
        this.bossPendingAttackKind = null;
        this.bossTelegraphText = null;
        this.slowMoTimer = 0.42;
        this.slowMoScale = 0.32;
        this.sound.playSlowMoEnter();
        this.addToast('GUARD SHATTERED! Press [E] Finisher or [G] Grab Slam!', 'success');
      }

      this.applyBossMeleeDamage(dmg, true, 'Heavy Haymaker');
    }
    this.emitHud();
  }

  public triggerGrabSlam(): void {
    if (!this.isFinalBossBrawlActive() || this.grabCooldown > 0 || this.dodgeTimer > 0) return;
    if (this.stamina < 24) {
      this.addToast('Not enough Stamina to Grab!', 'warning');
      return;
    }
    this.sound.init();
    this.faceTargetDuringAttack();
    this.grabCooldown = 1.9;
    this.meleeCooldown = 0.52;
    this.stamina = Math.max(0, this.stamina - 24);
    this.isBlocking = false;
    this.playerAttackAnim = 'grab_slam';
    this.playerAttackAnimTimer = 0.48;

    const kb = this.kamleshBoss;
    if (!this.isBossInFrontAttackCone(2.9)) {
      this.sound.playMeleeStrike();
      this.addToast('Grab Missed — get closer!', 'info');
      this.emitHud();
      return;
    }

    // Cannot grab through Phase 3 crimson rush
    if (this.bossPendingAttackKind === 'rush_flurry' || this.bossPendingAttackKind === 'heavy_unblockable') {
      this.sound.playBlockClank();
      this.addToast('Cannot grab during Kamlesh’s Unblockable Charge — Dodge [Space]!', 'warning');
      this.emitHud();
      return;
    }

    this.sound.playGrabSlam();
    this.sound.playFurnitureCrash();
    this.slowMoTimer = 0.45;
    this.slowMoScale = 0.34;
    this.camShakeTrauma = 0.78;
    this.meleeComboCount += 2;
    this.hitmarkerTimer = 0.26;
    this.bossStamina = Math.max(0, this.bossStamina - 48);
    this.bossBlockTimer = 0;
    this.bossAttackWindup = 0;
    this.bossPendingAttackKind = null;
    this.bossTelegraphText = null;
    kb.hitReactTimer = 0.48;

    const throwDirX = Math.sin(this.playerYaw);
    const throwDirZ = Math.cos(this.playerYaw);
    this.bossKnockbackVel.set(throwDirX * 10.5, 0, throwDirZ * 10.5);
    this.bossKnockbackTimer = 0.32;
    this.world.scatterExecPapers(kb.position, 26, 6.4);
    const hitProps = this.world.impactExecPropsNear(
      kb.position.clone().add(new THREE.Vector3(throwDirX * 1.4, 0, throwDirZ * 1.4)),
      2.4,
      this.bossKnockbackVel,
    );
    this.envDamagePct = Math.min(100, this.envDamagePct + 12 + hitProps * 10);

    // Damage nearby Floor 19 destructible glass/crates if thrown near them!
    for (const prop of this.world.destructibles) {
      if (!prop.broken && prop.floor === 19 && prop.position.distanceTo(kb.position) < 3.4) {
        this.damageDestructible(prop, 60);
      }
    }

    this.addToast('EXECUTIVE SLAM! Kamlesh crashed into office furniture!', 'combat');
    this.applyBossMeleeDamage(88, true, 'Executive Slam');
    this.emitHud();
  }

  public triggerContextualFinisher(): void {
    if (!this.canExecuteBossFinisher()) return;
    this.sound.init();
    this.faceTargetDuringAttack();
    this.finisherCinematicTimer = 0.92;
    this.slowMoTimer = 0.92;
    this.slowMoScale = 0.28;
    this.camShakeTrauma = 0.85;
    this.isBlocking = false;
    this.meleeCooldown = 1.0;
    this.playerAttackAnim = 'finisher_execute';
    this.playerAttackAnimTimer = 0.9;
    this.bossAnimOverride = 'finisher_receive';
    this.bossAnimTimer = 0.85;
    this.bossPostureState = 'aggressive';
    this.bossStaggerTimer = 0;
    this.bossStamina = 65;

    this.sound.playSlowMoEnter();
    this.sound.playPunchHeavy();
    this.world.scatterExecPapers(this.kamleshBoss.position, 30, 6.8);
    this.world.impactExecPropsNear(this.kamleshBoss.position, 2.5, new THREE.Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw)));
    this.envDamagePct = Math.min(100, this.envDamagePct + 16);
    this.meleeComboCount += 3;
    this.addToast('CINEMATIC FINISHER!', 'success');
    this.applyBossMeleeDamage(145, true, 'Finisher Takedown');
    this.emitHud();
  }

  private applyBossMeleeDamage(dmg: number, heavy: boolean, moveLabel: string): void {
    const kb = this.kamleshBoss;
    if (kb.defeated) return;
    kb.hp = Math.max(0, kb.hp - dmg);
    this.sound.playHitmarker(heavy);
    this.spawnBurst(kb.position.clone().add(new THREE.Vector3(0, 1.35, 0)), heavy ? 22 : 12, heavy ? 5 : 3);

    // Phase Transitions: Phase 2 at 65% HP (780 HP), Phase 3 at 30% HP (360 HP)
    if (kb.hp > 0 && kb.hp <= kb.maxHp * 0.65 && kb.bossPhase === 1) {
      kb.bossPhase = 2;
      kb.speed = 3.9;
      this.bossStamina = 100;
      this.bossPostureState = 'aggressive';
      this.slowMoTimer = 0.55;
      this.slowMoScale = 0.34;
      this.camShakeTrauma = 0.72;
      this.sound.playBossRoar();
      this.world.scatterExecPapers(kb.position, 28, 6.5);
      this.envDamagePct = Math.max(this.envDamagePct, 45);
      this.addToast('PHASE 2: Kamlesh adapts! Faster combos, weaving dodges & counter-strikes!', 'warning');
    } else if (kb.hp > 0 && kb.hp <= kb.maxHp * 0.3 && kb.bossPhase === 2) {
      kb.bossPhase = 3;
      kb.speed = 4.65;
      this.bossStamina = 100;
      this.bossPostureState = 'enraged';
      this.slowMoTimer = 0.65;
      this.slowMoScale = 0.3;
      this.camShakeTrauma = 0.88;
      this.sound.playBossRoar();
      this.world.scatterExecPapers(kb.position, 36, 7.2);
      this.world.impactExecPropsNear(kb.position, 3.2, new THREE.Vector3(1, 0, -1));
      this.envDamagePct = Math.max(this.envDamagePct, 78);
      this.addToast('FINAL PHASE 3: Kamlesh is desperate! Watch for CRIMSON RUSH & Unblockable Slams!', 'warning');
    }

    if (kb.hp <= 0) {
      this.pushKillFeed('Supriti', moveLabel, kb.name, true);
      this.startFinalBossTakedownSequence();
    }
  }

  private startFinalBossTakedownSequence(): void {
    const kb = this.kamleshBoss;
    kb.hp = 0;
    kb.defeated = true;
    this.enemiesDefeated++;
    this.score += 2000;
    this.envDamagePct = 100;
    this.isBlocking = false;
    this.bossAttackWindup = 0;
    this.bossPendingAttackKind = null;
    this.bossTelegraphText = null;
    this.finalTakedownTimer = 2.6;
    this.lastTakedownBeat = 0;
    this.slowMoTimer = 1.65;
    this.slowMoScale = 0.3;
    this.camShakeTrauma = 0.95;

    this.sound.playSlowMoEnter();
    this.sound.playPunchHeavy();
    this.world.scatterExecPapers(kb.position, 48, 7.8);
    this.world.impactExecPropsNear(kb.position, 4.5, new THREE.Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw)));
    this.addToast('FINAL TAKEDOWN!', 'success');
    this.emitHud();
  }

  public triggerInteract(): void {
    if (this.mode !== 'playing' || this.elevatorRide) return;
    this.sound.init();

    if (this.activeVehicle) {
      const v = this.activeVehicle;
      v.speed = 0;
      this.sound.updateCarEngine(false, 0);
      this.playerPos.set(
        v.position.x + Math.cos(v.yaw) * 2.2,
        0.04,
        v.position.z - Math.sin(v.yaw) * 2.2,
      );
      this.playerFloor = 1;
      this.playerRig.root.visible = true;
      this.activeVehicle = null;
      this.emitHud();
      return;
    }

    const nearest = this.findNearestInteractable();
    if (nearest) {
      if (nearest.id.startsWith('elevator_')) {
        const nav = this.resolveNavigationTarget();
        if (nav.needsFloorChange) {
          this.selectElevatorFloor(nav.targetFloor, true);
        } else if (this.endingId !== null) {
          this.sound.playElevatorChime();
          this.setMode('elevator');
        }
        return;
      }
      this.handleMissionInteraction(nearest.id);
      return;
    }

    if (this.playerFloor === 1 && !this.isInsideBuilding(this.playerPos.x, this.playerPos.z)) {
      for (const v of this.world.vehicles) {
        if (v.isDrivable && v.position.distanceTo(this.playerPos) < 3.6) {
          this.activeVehicle = v;
          this.isCrouching = false;
          this.playerRig.root.visible = false;
          this.sound.playCarHorn();
          this.addToast('Driving Tactical GT EV! WASD Drive, H Horn, E Exit.', 'info');
          this.emitHud();
          return;
        }
      }
    }
  }

  private handleMissionInteraction(interactId: string): void {
    const mission = MISSIONS[this.missionIndex];
    const step = mission?.steps[this.stepIndex];
    if (!step) return;

    if (step.targetInteractId !== interactId) {
      this.addToast('Follow the yellow navigation path to your active objective!', 'info');
      return;
    }

    if (step.id === 'm1_keycard') {
      this.keycardLevel = Math.max(this.keycardLevel, 1);
      this.sound.playHackSuccess();
      this.addToast('Level-1 Keycard Acquired! Ride East Elevator to Floor 1 Grand Lobby!', 'success');
      this.completeCurrentStep(250);
    } else if (step.id === 'm1_lobby') {
      this.sound.playHackSuccess();
      this.startCutscene(
        [
          {
            speaker: 'Supriti',
            role: 'Floor 1 Reception Terminal',
            text: 'Security lockdown bypassed. Floors 5 through 9 are open—Mr. Kamlesh’s mercenaries are waiting upstairs.',
            cameraPreset: 'city_hero',
            mood: 'determined',
          },
        ],
        () => this.completeCurrentStep(350),
      );
    } else if (step.id === 'm2_f10_card') {
      this.keycardLevel = Math.max(this.keycardLevel, 2);
      this.sound.playHackSuccess();
      this.addToast('Level-2 Security Card Acquired! Floors 10–18 Unlocked!', 'success');
      this.completeCurrentStep(450);
    } else if (step.id === 'm3_vault') {
      this.activeChallenge = 'm3_vault_decrypt';
      this.setMode('challenge');
    } else if (step.id === 'm4_safe') {
      this.activeChallenge = 'm4_syndicate_choice';
      this.setMode('challenge');
    } else if (step.id === 'm5_ending') {
      this.activeChallenge = 'm5_ending_choice';
      this.setMode('challenge');
    }
  }

  private checkFloorClearObjective(): void {
    const mission = MISSIONS[this.missionIndex];
    const step = mission?.steps[this.stepIndex];
    if (!step?.requiresClearFloor) return;

    const fl = step.requiresClearFloor;
    if (this.waveState?.active && this.waveState.floor === fl) {
      this.addToast('Inbound hostile wave detected ahead — hold your ground!', 'warning');
      return;
    }
    const remaining = this.enemies.filter((e) => !e.defeated && e.floor === fl).length;
    if (remaining === 0) {
      this.completeCurrentStep(fl === 20 ? 1200 : 400);
    } else {
      this.addToast(`${remaining} hostile${remaining > 1 ? 's' : ''} remaining on Floor ${fl}!`, 'combat');
    }
  }

  private completeCurrentStep(bonusScore: number): void {
    this.score += bonusScore;
    const mission = MISSIONS[this.missionIndex];
    const completedStep = mission?.steps[this.stepIndex];
    if (completedStep) {
      this.addToast(`Objective Reached: ${completedStep.title} (+${bonusScore} pts)`, 'success');
      if (this.settings.voiceNavigation && 'speechSynthesis' in window) {
        this.speakGuidance(`Objective reached. ${completedStep.title}.`);
      }
    }

    if (this.stepIndex < mission.steps.length - 1) {
      this.stepIndex++;
      this.setMode('playing');
    } else if (this.missionIndex < MISSIONS.length - 1) {
      this.missionIndex++;
      this.stepIndex = 0;
      const nextM = MISSIONS[this.missionIndex];
      this.addToast(`MISSION 0${nextM.number}: ${nextM.title}!`, 'success');
      if (this.missionIndex === 2) {
        this.keycardLevel = Math.max(this.keycardLevel, 2);
      } else if (this.missionIndex === 4) {
        this.keycardLevel = 3;
      }
      this.setMode('playing');
    } else {
      this.setMode('victory');
    }
  }

  private startCutscene(lines: CutsceneLine[], onDone?: () => void): void {
    this.activeCutscene = lines;
    this.cutsceneIndex = 0;
    this.afterCutsceneCallback = onDone ?? null;
    this.setMode('cutscene');
  }

  private addToast(text: string, tone: ToastMessage['tone']): void {
    const id = this.toastIdSeq++;
    this.toasts = [...this.toasts.slice(-2), { id, text, tone }];
    window.setTimeout(() => {
      this.toasts = this.toasts.filter((t) => t.id !== id);
      this.emitHud();
    }, 4500);
    this.emitHud();
  }

  // =========================================================================
  // MAIN SIMULATION LOOP
  // =========================================================================

  private tick = (): void => {
    if (this.disposed) return;
    const rawDt = Math.min(this.clock.getDelta(), 0.05);
    const timeScale = this.slowMoTimer > 0 ? this.slowMoScale : 1.0;
    const dt = rawDt * timeScale;

    if (this.mode === 'menu') {
      this.updateMenuCamera(rawDt);
      this.updateParticlesAndTracers(rawDt);
    } else if (this.mode === 'playing') {
      if (this.settings.autoCycleTime) {
        this.timeHours = (this.timeHours + dt * 0.18) % 24;
        this.applyTimeAndWeatherVisuals();
      }
      this.pollGamepad(dt);
      this.updateTimers(rawDt, dt);
      if (this.finalTakedownTimer > 0) {
        this.updateFinalBossTakedownSequence(dt, rawDt);
        this.world.updateExecOfficeFX(dt);
        this.updateParticlesAndTracers(dt);
      } else {
        if (
          this.isPointerDown &&
          !this.activeVehicle &&
          !this.elevatorRide &&
          !this.isFinalBossBrawlActive() &&
          this.activeWeapon === 'rifle' &&
          !this.pointerDragMoved
        ) {
          this.firePlayerWeapon(this.settings.viewMode === 'fps' || this.pointerLocked);
        }
        this.updateCinematicElevator(dt);
        if (this.activeVehicle) {
          this.updateDriving(dt);
        } else if (!this.elevatorRide) {
          this.updatePlayerMovement(dt);
        }
        this.updateSlidingDoors(dt);
        this.updateWaveManager(dt);
        this.updateEnemiesAI(dt);
        this.updateShockwave(dt);
        this.updatePickups(dt);
        this.updateObjectiveBeacons(dt);
        this.updateOverShoulderCamera(rawDt);
        this.updateParticlesAndTracers(dt);
        if (this.playerFloor === 19) {
          this.world.updateExecOfficeFX(dt);
          if (this.isFinalBossBrawlActive()) {
            this.brawlTime += rawDt;
            this.world.setExecBossLight(this.kamleshBoss.bossPhase, this.brawlTime, false);
          }
        }
        this.checkZoneObjectives();
      }
    } else if (this.mode === 'cutscene') {
      this.pollGamepad(rawDt);
      this.updateCutsceneCamera(rawDt);
      this.updateCutsceneActors(rawDt);
      this.updateParticlesAndTracers(rawDt);
      if (this.playerFloor === 19) {
        this.world.updateExecOfficeFX(rawDt);
        if (this.postFightExhaustedMode) {
          this.brawlTime += rawDt;
          this.world.setExecBossLight(1, this.brawlTime, true);
        }
      }
    } else {
      this.corridorChevrons.forEach((c) => {
        c.visible = false;
      });
    }

    this.updateHeroCharacterLights();

    if (this.playerFloor !== this.lastLitFloor) {
      this.lastLitFloor = this.playerFloor;
      this.world.setActiveFloorLight(this.playerFloor);
      this.world.setPlanarReflectionEnabled(
        this.settings.renderFeatures.planarReflection,
        this.playerFloor,
        this.isLowPowerGpu,
      );
    }

    const rf = this.settings.renderFeatures;
    const anyPostEffect =
      this.settings.graphicsQuality !== 'balanced' ||
      rf.ambientOcclusion ||
      rf.motionBlur ||
      rf.colorGrade;
    if (this.cinematicPass) {
      let yawDelta = this.camYaw - this.lastBlurYaw;
      while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
      while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
      const pitchDelta = this.camPitch - this.lastBlurPitch;
      this.lastBlurYaw = this.camYaw;
      this.lastBlurPitch = this.camPitch;
      const speedBoost = this.dodgeTimer > 0 ? 0.012 : this.isSprintingNow ? 0.004 : 0;
      const blurX = THREE.MathUtils.clamp(-yawDelta * 0.45, -0.024, 0.024);
      const blurY = THREE.MathUtils.clamp(pitchDelta * 0.45 + speedBoost, -0.018, 0.018);
      this.cinematicPass.uniforms.uBlurDir.value.set(blurX, blurY);
      this.cinematicPass.uniforms.uMotionBlur.value = rf.motionBlur ? 1.0 : 0.0;
    }

    const useComposer =
      this.composer && !this.isSoftwareGl && !this.adaptiveDownscale && anyPostEffect;
    if (useComposer) {
      this.composer!.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // Automatic FPS governor: smoothly lowers resolution & bloom on struggling Windows laptops
    if (!this.isSoftwareGl && !this.adaptiveDownscale && this.mode === 'playing') {
      this.perfFrameSum += rawDt;
      this.perfFrameCount++;
      if (this.perfFrameCount >= 45) {
        const avgDt = this.perfFrameSum / this.perfFrameCount;
        this.perfFrameSum = 0;
        this.perfFrameCount = 0;
        if (avgDt > 0.032) {
          this.perfLowStreak++;
          if (this.perfLowStreak >= 2) {
            this.adaptiveDownscale = true;
            const w = this.container.clientWidth || window.innerWidth;
            const h = this.container.clientHeight || window.innerHeight;
            this.renderer.setPixelRatio(this.getTargetPixelRatio(this.settings.graphicsQuality));
            this.renderer.setSize(w, h);
          }
        } else {
          this.perfLowStreak = 0;
        }
      }
    }

    // Only emit continuous React HUD updates during active gameplay (prevents idle CPU churn on menus)
    if (this.mode === 'playing') {
      const hudInterval = this.isLowPowerGpu || this.adaptiveDownscale ? 0.05 : 0.033;
      this.hudSyncTimer += rawDt;
      if (this.hudSyncTimer >= hudInterval) {
        this.hudSyncTimer = 0;
        this.emitHud();
      }
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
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

  private updateTimers(rawDt: number, dt: number): void {
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
      if (this.slowMoTimer <= 0) this.slowMoScale = 1.0;
    }
    if (this.camShakeTrauma > 0) {
      this.camShakeTrauma = Math.max(0, this.camShakeTrauma - rawDt * 2.4);
    }
    if (this.blockJustPressedTimer > 0) {
      this.blockJustPressedTimer = Math.max(0, this.blockJustPressedTimer - rawDt);
    }
    if (this.evadeCounterBuffTimer > 0) {
      this.evadeCounterBuffTimer = Math.max(0, this.evadeCounterBuffTimer - dt);
    }
    if (this.grabCooldown > 0) {
      this.grabCooldown = Math.max(0, this.grabCooldown - dt);
    }
    if (this.finisherCinematicTimer > 0) {
      this.finisherCinematicTimer = Math.max(0, this.finisherCinematicTimer - rawDt);
    }
    if (this.playerAttackAnimTimer > 0) {
      this.playerAttackAnimTimer = Math.max(0, this.playerAttackAnimTimer - dt);
      if (this.playerAttackAnimTimer <= 0) this.playerAttackAnim = null;
    }
    if (this.meleeComboResetTimer > 0) {
      this.meleeComboResetTimer = Math.max(0, this.meleeComboResetTimer - dt);
      if (this.meleeComboResetTimer <= 0) {
        this.meleeComboStep = 0;
        this.meleeComboCount = 0;
      }
    }
    if (this.bossAnimTimer > 0) {
      this.bossAnimTimer = Math.max(0, this.bossAnimTimer - dt);
      if (this.bossAnimTimer <= 0) this.bossAnimOverride = null;
    }
    if (this.shootCooldown > 0) this.shootCooldown = Math.max(0, this.shootCooldown - dt);
    if (this.shootAnimTimer > 0) this.shootAnimTimer = Math.max(0, this.shootAnimTimer - dt);
    if (this.meleeCooldown > 0) this.meleeCooldown = Math.max(0, this.meleeCooldown - dt);
    if (this.meleeAnimTimer > 0) this.meleeAnimTimer = Math.max(0, this.meleeAnimTimer - dt);
    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (this.hitmarkerTimer > 0) this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - rawDt);
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - rawDt * 2.8);
    if (this.crosshairSpread > 0) this.crosshairSpread = Math.max(0, this.crosshairSpread - dt * 2.6);
    if (this.weaponSwitchTimer > 0) this.weaponSwitchTimer = Math.max(0, this.weaponSwitchTimer - dt);
    if (this.manualCamDragCooldown > 0) {
      this.manualCamDragCooldown = Math.max(0, this.manualCamDragCooldown - rawDt);
    }
    if (this.muzzleLight.intensity > 0) {
      this.muzzleLight.intensity = Math.max(0, this.muzzleLight.intensity - dt * 32);
    }
    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        if (this.activeWeapon === 'rifle') {
          const needed = this.rifleMaxMag - this.rifleAmmoInMag;
          const load = Math.min(needed, this.rifleAmmoReserve);
          this.rifleAmmoInMag += load;
          this.rifleAmmoReserve -= load;
        } else if (this.activeWeapon === 'pistol') {
          const needed = this.pistolMaxMag - this.pistolAmmoInMag;
          const load = Math.min(needed, this.pistolAmmoReserve);
          this.pistolAmmoInMag += load;
          this.pistolAmmoReserve -= load;
        }
        this.syncActiveWeaponAmmo();
      }
    }
  }

  private updateCinematicElevator(dt: number): void {
    if (this.elevatorTargetY === null || !this.elevatorRide) return;
    const diff = this.elevatorTargetY - this.playerPos.y;
    const totalFloors = Math.max(1, Math.abs(this.elevatorRide.toFloor - this.elevatorRide.fromFloor));
    const travelSpeed = Math.max(7.5, totalFloors * 4.5);

    if (Math.abs(diff) < 0.08) {
      this.playerPos.y = this.elevatorTargetY;
      this.world.elevatorCab.position.y = this.elevatorTargetY;
      this.elevatorTargetY = null;
      const arrivedFloor = this.elevatorRide.toFloor;
      this.elevatorRide = null;
      this.sound.playElevatorChime();
      // Step forward from the East Elevator bay and face directly toward the active mission route
      this.playerPos.x = 9.2;
      this.playerPos.z = -6.2;
      const nav = this.resolveNavigationTarget();
      const route = this.computeCorridorPath(this.playerPos.x, this.playerPos.z, nav.x, nav.z);
      const steerPt = route[1] ?? { x: nav.x, z: nav.z };
      const dx = steerPt.x - this.playerPos.x;
      const dz = steerPt.z - this.playerPos.z;
      const arrivalYaw = Math.hypot(dx, dz) > 0.5 ? Math.atan2(-dx, -dz) : 2.25;
      this.camYaw = arrivalYaw;
      this.playerYaw = arrivalYaw + Math.PI;
      this.snapCameraImmediate();

      if (arrivedFloor === 20 && this.missionIndex === 4 && !this.kamleshBoss.defeated) {
        this.startKamleshBossCutscene();
      } else {
        const lbl =
          arrivedFloor === 0
            ? 'B1 Underground Parking'
            : arrivedFloor === 20
              ? 'Floor 20 Rooftop Helipad'
              : `Floor ${arrivedFloor}`;
        this.addToast(`Arrived at ${lbl}.`, 'info');
      }
    } else {
      this.playerPos.y += Math.sign(diff) * Math.min(Math.abs(diff), dt * travelSpeed);
      this.world.elevatorCab.position.y = this.playerPos.y;
      // Update real-time floor counter
      if (this.playerPos.y < -1.5) {
        this.elevatorRide.currentDisplayFloor = 0;
      } else {
        this.elevatorRide.currentDisplayFloor = THREE.MathUtils.clamp(
          Math.round(this.playerPos.y / 5.0) + 1,
          1,
          20,
        );
      }
    }
    this.playerRig.root.position.copy(this.playerPos);
    updateCharacterAnimation(this.playerRig, 'idle', dt);
  }

  private pollGamepad(dt: number): void {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    const gp = pads?.[0];
    if (!gp) {
      this.gpMoveX = 0;
      this.gpMoveZ = 0;
      this.gpSprint = false;
      return;
    }
    const dz = (v: number) => (Math.abs(v) < 0.24 ? 0 : v);
    this.gpMoveX = dz(gp.axes[0] ?? 0);
    this.gpMoveZ = -dz(gp.axes[1] ?? 0);
    const camStickX = dz(gp.axes[2] ?? 0);
    const camStickY = dz(gp.axes[3] ?? 0);
    if (this.mode === 'playing' && (camStickX !== 0 || camStickY !== 0)) {
      this.manualCamDragCooldown = 1.6;
      const sens = 2.4 * this.settings.mouseSensitivity;
      this.camYaw -= camStickX * sens * dt;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + camStickY * sens * 0.7 * dt, -0.25, 0.95);
    }
    this.gpSprint = Boolean(gp.buttons[10]?.pressed || gp.buttons[5]?.pressed);
    this.isAiming = Boolean(gp.buttons[6]?.pressed) || this.isAiming;

    const isFresh = (idx: number) => Boolean(gp.buttons[idx]?.pressed && !this.prevGpButtons[idx]);
    if (this.mode === 'cutscene') {
      if (isFresh(0) || isFresh(2)) this.advanceCutscene();
    } else if (this.mode === 'playing' && !this.elevatorRide) {
      if (gp.buttons[7]?.pressed) this.firePlayerWeapon(true);
      if (isFresh(0)) this.triggerDodgeRoll();
      if (isFresh(2)) this.triggerInteract();
      if (isFresh(1) && !this.activeVehicle) {
        this.isCrouching = !this.isCrouching;
        this.emitHud();
      }
      if (isFresh(3)) this.triggerMeleeStrike();
      if (isFresh(4)) this.triggerReload();
      if (isFresh(9)) this.setMode('paused');
    }
    this.prevGpButtons = gp.buttons.map((b) => b.pressed);
  }

  private speakGuidance(text: string): void {
    if (!this.settings.voiceNavigation || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.08;
      u.volume = Math.min(1, this.settings.masterVolume);
      window.speechSynthesis.speak(u);
    } catch {
      // ignore speech synthesis restrictions
    }
  }

  private updateFinalBossTakedownSequence(dt: number, rawDt: number): void {
    this.finalTakedownTimer = Math.max(0, this.finalTakedownTimer - rawDt);
    const elapsed = 2.6 - this.finalTakedownTimer;
    const kb = this.kamleshBoss;
    const f19Y = FLOOR_HEIGHTS[19];

    if (elapsed > 0.7 && this.lastTakedownBeat < 1) {
      this.lastTakedownBeat = 1;
      this.sound.playGrabSlam();
      this.sound.playFurnitureCrash();
      this.camShakeTrauma = 0.85;
      this.world.scatterExecPapers(kb.position, 28, 6.2);
    }

    // Keep Supriti right in front of Kamlesh delivering decisive finisher
    const dirX = Math.sin(this.playerYaw);
    const dirZ = Math.cos(this.playerYaw);
    if (elapsed < 1.2) {
      kb.position.x = THREE.MathUtils.clamp(kb.position.x + dirX * 2.1 * dt, -12.4, 12.4);
      kb.position.z = THREE.MathUtils.clamp(kb.position.z + dirZ * 2.1 * dt, -12.4, 10.4);
      kb.rig.root.position.copy(kb.position);
      updateCharacterAnimation(this.playerRig, 'finisher_execute', dt, 'angry');
      updateCharacterAnimation(kb.rig, 'finisher_receive', dt, 'nervous');
    } else {
      updateCharacterAnimation(this.playerRig, 'exhausted', rawDt, 'exhausted');
      updateCharacterAnimation(kb.rig, 'downed', rawDt);
    }

    // Orbit cinematic close-up camera clamped safely inside Floor 19 walls
    const angle = this.playerYaw + 1.1 + elapsed * 0.45;
    const lookX = THREE.MathUtils.clamp((this.playerPos.x + kb.position.x) * 0.5, -11.5, 11.5);
    const lookZ = THREE.MathUtils.clamp((this.playerPos.z + kb.position.z) * 0.5, -11.5, 9.5);
    _v1.set(lookX, f19Y + 1.15, lookZ);
    _v2.set(
      THREE.MathUtils.clamp(lookX + Math.sin(angle) * 3.8, -13.2, 13.2),
      f19Y + 1.85,
      THREE.MathUtils.clamp(lookZ + Math.cos(angle) * 3.8, -13.2, 11.2),
    );
    this.currentCamPos.lerp(_v2, 1 - Math.exp(-8 * rawDt));
    this.currentCamLook.lerp(_v1, 1 - Math.exp(-10 * rawDt));
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentCamLook);

    if (this.finalTakedownTimer <= 0) {
      this.postFightExhaustedMode = true;
      this.sound.playExhaustedBreath();
      this.world.setExecBossLight(1, this.brawlTime, true);
      this.startCutscene(
        [
          {
            speaker: 'Supriti',
            role: 'Standing Exhausted · Executive Office',
            text: 'It’s over... Every impossible deadline, every threat, every locked door... finished.',
            cameraPreset: 'exec_exhausted',
            mood: 'exhausted',
          },
          {
            speaker: 'Supriti',
            role: 'Executive Suite Ruins',
            text: 'Look around this room, Kamlesh. Your empire of fear didn’t break me—it broke itself.',
            cameraPreset: 'wide_office',
            mood: 'determined',
          },
          {
            speaker: 'Supriti',
            role: 'Final Reckoning',
            text: 'Now I take the truth out into the storm and walk away free.',
            cameraPreset: 'exec_exhausted',
            mood: 'triumph',
          },
        ],
        () => {
          this.activeChallenge = 'm5_ending_choice';
          this.setMode('challenge');
        },
      );
    }
  }

  private updatePlayerMovement(dt: number): void {
    const brawlActive = this.isFinalBossBrawlActive();

    // Root-motion attack lunge impulse during hand-to-hand brawl
    if (this.playerLungeTimer > 0) {
      this.playerLungeTimer = Math.max(0, this.playerLungeTimer - dt);
      const lx = this.playerPos.x + this.playerLungeVel.x * dt;
      const lz = this.playerPos.z + this.playerLungeVel.z * dt;
      if (!this.collidesAt(lx, this.playerPos.z, this.playerFloor, 0.42)) this.playerPos.x = lx;
      if (!this.collidesAt(this.playerPos.x, lz, this.playerFloor, 0.42)) this.playerPos.z = lz;
    }

    // Dodge Roll / Evade Dash Burst
    if (this.dodgeTimer > 0) {
      this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
      const rollSpeed = brawlActive ? 11.4 : 10.2;
      const nx = this.playerPos.x + this.dodgeDir.x * rollSpeed * dt;
      const nz = this.playerPos.z + this.dodgeDir.z * rollSpeed * dt;
      if (!this.collidesAt(nx, this.playerPos.z, this.playerFloor, 0.42)) this.playerPos.x = nx;
      if (!this.collidesAt(this.playerPos.x, nz, this.playerFloor, 0.42)) this.playerPos.z = nz;
      this.playerRig.root.position.copy(this.playerPos);
      this.playerRig.root.rotation.y = this.playerYaw;
      updateCharacterAnimation(this.playerRig, 'dodge_roll', dt, 'determined');
      return;
    }

    let moveX = this.gpMoveX;
    let moveZ = this.gpMoveZ;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;

    const arrowSteer =
      (this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0);
    const isCsStrafeMode =
      brawlActive || this.settings.viewMode === 'fps' || this.pointerLocked || this.isAiming;
    const isSteerTurn = isCsStrafeMode ? arrowSteer !== 0 : Math.abs(moveX) > 0.08;
    const isMoving = Math.abs(moveX) > 0.05 || Math.abs(moveZ) > 0.05;
    this.isMovingNow = isMoving;
    const wantsSprint =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.gpSprint) &&
      !this.isCrouching &&
      !this.isAiming &&
      !this.isBlocking &&
      this.stamina > 5;
    this.isSprintingNow = wantsSprint && isMoving;

    if (this.isSprintingNow) {
      this.stamina = Math.max(0, this.stamina - dt * 20);
    } else if (!this.isBlocking) {
      this.stamina = Math.min(100, this.stamina + dt * (brawlActive ? 24 : 18));
    } else {
      this.stamina = Math.min(100, this.stamina + dt * 6);
    }

    const baseSpeed = this.isBlocking
      ? 2.8
      : this.isCrouching
        ? 2.9
        : this.isAiming
          ? 3.5
          : wantsSprint
            ? 7.8
            : brawlActive
              ? 5.6
              : 5.2;
    const speed = baseSpeed * (!brawlActive && this.activeWeapon === 'knife' ? 1.16 : 1.0);

    // Soft Target Lock-On camera assist in Final Mission brawl
    if (brawlActive && this.isLockedOn && this.manualCamDragCooldown <= 0) {
      const kb = this.kamleshBoss;
      const dx = kb.position.x - this.playerPos.x;
      const dz = kb.position.z - this.playerPos.z;
      if (Math.hypot(dx, dz) > 0.4) {
        const desiredCamYaw = Math.atan2(-dx, -dz);
        let diff = desiredCamYaw - this.camYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.camYaw += diff * Math.min(1, dt * 6.5);
      }
    }

    if (isMoving) {
      // Front-direction camera & turn alignment (with authentic CS WASD strafe in FPS / PointerLock / Brawl)
      if (isSteerTurn && !this.isAiming && !this.isPointerDown) {
        const turnInput = isCsStrafeMode ? arrowSteer : moveX;
        this.camYaw -= turnInput * 2.35 * dt;
        this.useCursorAim = false;
        this.pointerNdc.set(0, 0);
        this.aimScreenX = 50;
        this.aimScreenY = 50;
      } else if (
        !brawlActive &&
        moveZ > 0.1 &&
        !isSteerTurn &&
        Math.abs(moveX) < 0.08 &&
        !this.pointerLocked &&
        !this.isAiming &&
        !this.isPointerDown &&
        this.manualCamDragCooldown <= 0 &&
        this.shootAnimTimer <= 0
      ) {
        const nav = this.resolveNavigationTarget();
        const route = this.computeCorridorPath(this.playerPos.x, this.playerPos.z, nav.x, nav.z);
        const steerPt = route[1] ?? { x: nav.x, z: nav.z };
        const sdx = steerPt.x - this.playerPos.x;
        const sdz = steerPt.z - this.playerPos.z;
        const sDist = Math.hypot(sdx, sdz);

        const curFwdX = -Math.sin(this.camYaw);
        const curFwdZ = -Math.cos(this.camYaw);
        const curRightX = Math.cos(this.camYaw);
        const curRightZ = -Math.sin(this.camYaw);

        const enemyInFront = this.enemies.some((en) => {
          if (en.defeated || en.floor !== this.playerFloor || !en.alerted) return false;
          const edx = en.position.x - this.playerPos.x;
          const edz = en.position.z - this.playerPos.z;
          const elen = Math.hypot(edx, edz) || 1;
          return (edx / elen) * curFwdX + (edz / elen) * curFwdZ > 0.4;
        });

        if (!enemyInFront && sDist > 1.0) {
          const fDot = (sdx / sDist) * curFwdX + (sdz / sDist) * curFwdZ;
          const rDot = (sdx / sDist) * curRightX + (sdz / sDist) * curRightZ;
          const angleToTurn = Math.atan2(rDot, fDot);
          if (Math.abs(angleToTurn) > 0.14 && Math.abs(angleToTurn) < 2.55) {
            const turnStep = Math.sign(angleToTurn) * Math.min(Math.abs(angleToTurn), 2.15 * dt);
            this.camYaw -= turnStep;
          }
        }
      }

      const fwdX = -Math.sin(this.camYaw);
      const fwdZ = -Math.cos(this.camYaw);
      const rightX = Math.cos(this.camYaw);
      const rightZ = -Math.sin(this.camYaw);

      let dirX: number;
      let dirZ: number;
      if (isCsStrafeMode) {
        const strafeX = arrowSteer !== 0 && !this.keys.has('KeyA') && !this.keys.has('KeyD') ? 0 : moveX;
        dirX = fwdX * moveZ + rightX * strafeX;
        dirZ = fwdZ * moveZ + rightZ * strafeX;
      } else {
        const forwardDrive = Math.abs(moveZ) > 0.05 ? (moveZ < 0 ? moveZ * 0.72 : moveZ) : 0.88;
        dirX = fwdX * forwardDrive;
        dirZ = fwdZ * forwardDrive;
      }

      const len = Math.hypot(dirX, dirZ) || 1;
      const nx = dirX / len;
      const nz = dirZ / len;

      const nextX = THREE.MathUtils.clamp(this.playerPos.x + nx * speed * dt, -62, 62);
      const nextZ = THREE.MathUtils.clamp(this.playerPos.z + nz * speed * dt, -62, 62);

      if (!this.collidesAt(nextX, this.playerPos.z, this.playerFloor, 0.42)) {
        this.playerPos.x = nextX;
      }
      if (!this.collidesAt(this.playerPos.x, nextZ, this.playerFloor, 0.42)) {
        this.playerPos.z = nextZ;
      }

      this.footstepTimer -= dt * (wantsSprint ? 1.5 : 1.0);
      if (this.footstepTimer <= 0 && this.isGrounded) {
        this.footstepTimer = 0.36;
        this.sound.playFootstep(
          this.isInsideBuilding(this.playerPos.x, this.playerPos.z),
          this.isCrouching,
        );
      }
    }

    if (brawlActive && this.isLockedOn) {
      const targetYaw = Math.atan2(
        this.kamleshBoss.position.x - this.playerPos.x,
        this.kamleshBoss.position.z - this.playerPos.z,
      );
      let yawDiff = targetYaw - this.playerYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      this.playerYaw += yawDiff * Math.min(1, dt * 16);
    } else if (this.shootAnimTimer > 0 && this.lastShotYaw !== null && !this.isAiming) {
      this.playerYaw = this.lastShotYaw;
    } else if (this.playerAttackAnimTimer <= 0) {
      const targetYaw = this.camYaw + Math.PI;
      let yawDiff = targetYaw - this.playerYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      this.playerYaw += yawDiff * Math.min(1, dt * 18);
    }

    this.playerPos.y = FLOOR_HEIGHTS[this.playerFloor] ?? 0.06;
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerYaw;

    // Cover Spot Check
    this.isInCover = false;
    if (this.isCrouching && !brawlActive) {
      for (const cs of this.world.coverSpots) {
        if (cs.floor === this.playerFloor && Math.hypot(cs.x - this.playerPos.x, cs.z - this.playerPos.z) <= cs.radius) {
          this.isInCover = true;
          break;
        }
      }
    }

    let anim: CharacterAnimState = brawlActive ? 'combat_stance' : 'idle';
    if (this.playerAttackAnim) anim = this.playerAttackAnim;
    else if (this.isBlocking) anim = 'block';
    else if (this.meleeAnimTimer > 0) anim = 'melee';
    else if (this.shootAnimTimer > 0) anim = 'shoot';
    else if (this.isAiming) anim = isMoving ? 'aim_walk' : 'aim_idle';
    else if (this.isInCover && !isMoving) anim = 'cover_crouch';
    else if (isMoving) anim = this.isCrouching ? 'crouch_walk' : wantsSprint ? 'run' : 'walk';
    else if (this.isCrouching) anim = 'crouch_idle';

    updateCharacterAnimation(this.playerRig, anim, dt, brawlActive ? 'determined' : undefined);
  }

  private isInsideBuilding(x: number, z: number): boolean {
    return x >= -14 && x <= 14 && z >= -14 && z <= 12;
  }

  private collidesAt(x: number, z: number, floor: number, radius: number): boolean {
    for (const c of this.globalColliders) {
      if (c.disabled) continue;
      if (
        x + radius > c.minX &&
        x - radius < c.maxX &&
        z + radius > c.minZ &&
        z - radius < c.maxZ
      ) {
        return true;
      }
    }
    const floorBucket = this.collidersByFloor.get(floor);
    if (floorBucket) {
      for (const c of floorBucket) {
        if (c.disabled) continue;
        if (
          x + radius > c.minX &&
          x - radius < c.maxX &&
          z + radius > c.minZ &&
          z - radius < c.maxZ
        ) {
          return true;
        }
      }
    }
    return false;
  }

  private updateDriving(dt: number): void {
    const v = this.activeVehicle!;
    let throttle = this.gpMoveZ;
    let steer = -this.gpMoveX;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;

    if (throttle > 0) v.speed = Math.min(26, v.speed + 16 * dt);
    else if (throttle < 0) v.speed = Math.max(-10, v.speed - 18 * dt);
    else {
      v.speed *= Math.exp(-2.4 * dt);
      if (Math.abs(v.speed) < 0.08) v.speed = 0;
    }

    v.steerAngle = THREE.MathUtils.damp(v.steerAngle, steer * 0.45, 10, dt);
    if (Math.abs(v.speed) > 0.25) {
      v.yaw += v.steerAngle * (v.speed / 12) * (v.speed >= 0 ? 1 : -1) * dt * 2.1;
    }
    const nx = Math.sin(v.yaw) * v.speed * dt;
    const nz = Math.cos(v.yaw) * v.speed * dt;
    const nextX = THREE.MathUtils.clamp(v.position.x + nx, -62, 62);
    const nextZ = THREE.MathUtils.clamp(v.position.z + nz, -62, 62);
    const hitsBuilding = nextX > -15.5 && nextX < 15.5 && nextZ > -15.5 && nextZ < 13.5;
    if (!hitsBuilding && !this.collidesAt(nextX, nextZ, -1, 1.45)) {
      v.position.x = nextX;
      v.position.z = nextZ;
    } else {
      v.speed *= -0.35;
    }
    v.frontLeftPivot.rotation.y = v.steerAngle;
    v.frontRightPivot.rotation.y = v.steerAngle;
    const wd = (v.speed * dt) / 0.34;
    v.wheels.forEach((w) => {
      w.rotation.x += wd;
    });
    v.root.position.copy(v.position);
    v.root.rotation.y = v.yaw;
    this.playerPos.copy(v.position);
    this.playerYaw = v.yaw;
    this.sound.updateCarEngine(true, Math.abs(v.speed));
  }

  private updateSlidingDoors(dt: number): void {
    const dist = Math.hypot(this.playerPos.x, this.playerPos.z - 12);
    const open = dist < 5.2 && this.playerFloor === 1 ? 1.9 : 0;
    this.world.slidingDoors.left.position.x = THREE.MathUtils.damp(
      this.world.slidingDoors.left.position.x,
      -1.25 - open,
      8,
      dt,
    );
    this.world.slidingDoors.right.position.x = THREE.MathUtils.damp(
      this.world.slidingDoors.right.position.x,
      1.25 + open,
      8,
      dt,
    );
  }

  // =========================================================================
  // FORWARD-FACING ENEMY WAVE SPAWN MANAGER & NAVMESH AI
  // =========================================================================

  public requestForwardWave(floor: number, count = 2, manualTest = false): void {
    if (this.mode !== 'playing' || this.activeVehicle || this.elevatorRide) return;
    if (this.waveState?.active) return;

    this.waveState = {
      active: true,
      floor,
      count,
      warningTimer: 0,
      waitingForValid: true,
      retryTimer: 0,
      candidate: null,
      manualHintShown: false,
    };
    this.tryLockForwardWaveCandidate(manualTest);
  }

  private tryLockForwardWaveCandidate(manualTest = false): void {
    if (!this.waveState || !this.waveState.active) return;
    const candidate = selectForwardSpawnPoint({
      floor: this.waveState.floor,
      playerPos: this.playerPos,
      playerYaw: this.playerYaw,
      camYaw: this.camYaw,
      camera: this.camera,
      entrances: this.world.combatEntrances,
      navMesh: this.navMesh,
      collidesAt: (x, z, fl, r) => this.collidesAt(x, z, fl, r),
      cameraCollisionMeshes: this.world.cameraCollisionMeshes,
      raycaster: this.combatRaycaster,
      excludeEntranceId: this.lastWaveEntranceId,
    });

    if (!candidate) {
      this.waveState.waitingForValid = true;
      this.waveState.retryTimer = 0.25;
      if (manualTest && !this.waveState.manualHintShown) {
        this.waveState.manualHintShown = true;
        this.addToast(
          'Wave delayed — turn toward an open corridor or doorway ahead so hostiles can enter!',
          'warning',
        );
      }
      return;
    }

    this.waveState.waitingForValid = false;
    this.waveState.candidate = candidate;
    this.waveState.warningTimer = 1.2;
    this.sound.playWaveWarning();
    const label = candidate.entrance?.label ?? 'Forward Corridor';
    this.addToast(
      `WARNING: Hostile squad breaching ${label} (${Math.round(candidate.distance)}m ahead)!`,
      'warning',
    );
    this.spawnBurst(candidate.entryPos.clone().add(new THREE.Vector3(0, 1.4, 0)), 18, 4);
  }

  private updateWaveManager(dt: number): void {
    if (this.activeVehicle || this.elevatorRide || this.missionIndex === 4) return;

    // Trigger automatic story reinforcement wave on tactical combat floors once patrols drop
    if (
      !this.waveState?.active &&
      !this.triggeredFloorWaves.has(this.playerFloor) &&
      [5, 10, 15, 19].includes(this.playerFloor)
    ) {
      const onFloor = this.enemies.filter((e) => e.floor === this.playerFloor && !e.isDynamicWave);
      const alive = onFloor.filter((e) => !e.defeated).length;
      const defeated = onFloor.filter((e) => e.defeated).length;
      if (defeated >= 1 && alive <= 1) {
        this.triggeredFloorWaves.add(this.playerFloor);
        this.requestForwardWave(this.playerFloor, 2, false);
      }
    }

    if (!this.waveState || !this.waveState.active) return;

    if (this.waveState.floor !== this.playerFloor) {
      // Cancel pending wave if player switched floors via elevator
      this.waveState = null;
      return;
    }

    if (this.waveState.waitingForValid) {
      this.waveState.retryTimer -= dt;
      if (this.waveState.retryTimer <= 0) {
        this.tryLockForwardWaveCandidate(false);
      }
      return;
    }

    const cand = this.waveState.candidate;
    if (!cand) {
      this.waveState.waitingForValid = true;
      return;
    }

    // Pulse warning doorway beacon during 1.2s warning cue
    this.waveState.warningTimer -= dt;
    if (cand.entrance) {
      cand.entrance.beaconMesh.material = this.world.activeBeaconMat;
      this.world.activeBeaconMat.emissiveIntensity =
        1.6 + Math.sin(this.waveState.warningTimer * 24) * 1.1;
    }

    if (this.waveState.warningTimer <= 0) {
      // Final safety check before spawning: ensure player hasn't moved right onto doorway or turned away
      const dist = Math.hypot(cand.entryPos.x - this.playerPos.x, cand.entryPos.z - this.playerPos.z);
      const camFwdX = -Math.sin(this.camYaw);
      const camFwdZ = -Math.cos(this.camYaw);
      const dot =
        ((cand.entryPos.x - this.playerPos.x) / (dist || 1)) * camFwdX +
        ((cand.entryPos.z - this.playerPos.z) / (dist || 1)) * camFwdZ;

      if (cand.entrance) {
        cand.entrance.beaconMesh.material = this.world.idleBeaconMat;
      }

      if (dist < 6.0 || dot < 0.2) {
        // Re-validate for a clean forward entrance rather than spawning behind player!
        this.waveState.waitingForValid = true;
        this.waveState.retryTimer = 0.2;
        this.waveState.candidate = null;
        return;
      }

      const count = this.waveState.count;
      const fl = this.waveState.floor;
      this.lastWaveEntranceId = cand.entrance?.id;
      this.waveState = null;

      for (let i = 0; i < count; i++) {
        const offsetSign = i % 2 === 0 ? -0.65 : 0.65;
        const perpX = -camFwdZ * offsetSign * (i > 0 ? 1 : 0);
        const perpZ = camFwdX * offsetSign * (i > 0 ? 1 : 0);
        let sx = cand.spawnPos.x + perpX;
        let sz = cand.spawnPos.z + perpZ;
        if (this.collidesAt(sx, sz, fl, 0.45)) {
          sx = cand.spawnPos.x;
          sz = cand.spawnPos.z;
        }
        const arch: CharacterArchetype = i === 0 && fl >= 5 ? 'enforcer' : 'guard';
        const rig = createCharacterRig(arch, { withVisionCone: false, withWeapon: true });
        const spawnVec = new THREE.Vector3(sx, FLOOR_HEIGHTS[fl] ?? 0.06, sz);
        rig.root.position.copy(spawnVec);
        const entryYaw = Math.atan2(cand.entryPos.x - sx, cand.entryPos.z - sz);
        rig.root.rotation.y = entryYaw;
        this.scene.add(rig.root);

        this.enemies.push({
          id: `wave_${this.dynamicWaveSeq++}`,
          name: arch === 'enforcer' ? 'Strike Enforcer' : 'Tactical Responder',
          archetype: arch,
          rig,
          position: spawnVec.clone(),
          homePos: cand.entryPos.clone(),
          yaw: entryYaw,
          floor: fl,
          waypoints: [cand.entryPos.clone()],
          wpIndex: 0,
          speed: arch === 'enforcer' ? 2.75 : 2.5,
          hp: arch === 'enforcer' ? 95 : 75,
          maxHp: arch === 'enforcer' ? 95 : 75,
          isBoss: false,
          bossPhase: 1,
          alerted: true,
          fireCooldown: 1.0 + i * 0.35,
          shockwaveCooldown: 5,
          hitReactTimer: 0,
          animState: 'run',
          defeated: false,
          isDynamicWave: true,
          enteredCombatArea: false,
          entryTarget: cand.entryPos.clone(),
          navPath: [],
          navIndex: 0,
          navTimer: 0,
          coverPauseTimer: 0,
          strafeDir: i % 2 === 0 ? 1 : -1,
        });
      }
      this.sound.playAlertWhistle();
    }
  }

  private hasEnemyLineOfSight(en: EnemyActor): boolean {
    const fy = FLOOR_HEIGHTS[en.floor] ?? 0.06;
    _aimOrigin.set(en.position.x, fy + 1.4, en.position.z);
    _rayDir.set(this.playerPos.x - en.position.x, 0.0, this.playerPos.z - en.position.z);
    const dist = _rayDir.length();
    if (dist < 0.5) return true;
    _rayDir.divideScalar(dist);
    this.combatRaycaster.set(_aimOrigin, _rayDir);
    this.combatRaycaster.near = 0.4;
    this.combatRaycaster.far = dist - 0.5;
    const hits = this.combatRaycaster.intersectObjects(this.world.cameraCollisionMeshes, false);
    return hits.length === 0;
  }

  private updateEnemiesAI(dt: number): void {
    let anyAlerted = false;
    const camFwdX = -Math.sin(this.camYaw);
    const camFwdZ = -Math.cos(this.camYaw);

    for (const en of this.enemies) {
      if (en.defeated) {
        updateCharacterAnimation(en.rig, 'downed', dt);
        continue;
      }

      if (en.floor !== this.playerFloor || this.elevatorRide) {
        en.rig.root.visible = Boolean(this.elevatorRide) && Math.abs(en.floor - this.playerFloor) <= 2;
        continue;
      }
      en.rig.root.visible = true;

      // Dedicated 3-Phase Hand-to-Hand Boss AI for Mr. Kamlesh in Mission 5
      if (en.id === 'f20_kamlesh' && this.missionIndex === 4) {
        anyAlerted = true;
        this.updateKamleshMeleeBossAI(dt);
        continue;
      }

      if (en.hitReactTimer > 0) {
        en.hitReactTimer -= dt;
        updateCharacterAnimation(en.rig, 'hit_react', dt);
        continue;
      }

      // Phase 0: Entrance Traversal — enemies sprint through the visible doorway BEFORE attacking!
      if (!en.enteredCombatArea && en.entryTarget) {
        const edx = en.entryTarget.x - en.position.x;
        const edz = en.entryTarget.z - en.position.z;
        const eDist = Math.hypot(edx, edz);
        if (eDist <= 0.75) {
          en.enteredCombatArea = true;
          en.entryTarget = undefined;
        } else {
          const step = Math.min(eDist, en.speed * 1.35 * dt);
          en.position.x += (edx / eDist) * step;
          en.position.z += (edz / eDist) * step;
          en.yaw = Math.atan2(edx, edz);
          en.rig.root.position.copy(en.position);
          en.rig.root.rotation.y = en.yaw;
          updateCharacterAnimation(en.rig, 'run', dt);
          anyAlerted = true;
          continue;
        }
      }

      const dx = this.playerPos.x - en.position.x;
      const dz = this.playerPos.z - en.position.z;
      const distToPlayer = Math.hypot(dx, dz);

      // Sight & Alert Detection
      if (!en.alerted && !this.activeVehicle) {
        const detectRange = this.isInCover ? 5.0 : this.isCrouching ? 7.0 : 12.5;
        if (distToPlayer < detectRange) {
          const fwdX = Math.sin(en.yaw);
          const fwdZ = Math.cos(en.yaw);
          const dot = (dx / (distToPlayer || 1)) * fwdX + (dz / (distToPlayer || 1)) * fwdZ;
          if (dot > 0.25 || distToPlayer < 3.0 || this.isSprintingNow) {
            en.alerted = true;
            this.sound.playAlertWhistle();
          }
        }
      }

      if (en.alerted && !this.activeVehicle) {
        anyAlerted = true;
        // Face player
        const targetYaw = Math.atan2(dx, dz);
        let yd = targetYaw - en.yaw;
        while (yd > Math.PI) yd -= Math.PI * 2;
        while (yd < -Math.PI) yd += Math.PI * 2;
        en.yaw += yd * Math.min(1, dt * 10);

        const idealRange = en.isBoss ? 7.0 : 8.5;
        let moving = false;

        if (en.coverPauseTimer > 0) {
          en.coverPauseTimer -= dt;
        } else if (distToPlayer > idealRange + 1.5) {
          // NavMesh A* pathfinding toward Supriti's front combat hemisphere
          en.navTimer -= dt;
          if (en.navTimer <= 0 || en.navPath.length === 0) {
            en.navTimer = 0.45;
            // Target a combat spot 7m in front of Supriti whenever practical
            const frontGoalX = THREE.MathUtils.clamp(
              this.playerPos.x + camFwdX * 6.5 + en.strafeDir * 1.8,
              -12.0,
              12.0,
            );
            const frontGoalZ = THREE.MathUtils.clamp(
              this.playerPos.z + camFwdZ * 6.5,
              -12.0,
              10.2,
            );
            const frontNode = this.navMesh.findNearestWalkable(frontGoalX, frontGoalZ, en.floor);
            const gx = frontNode ? frontNode.x : this.playerPos.x;
            const gz = frontNode ? frontNode.z : this.playerPos.z;
            en.navPath = this.navMesh.findPath(en.floor, en.position.x, en.position.z, gx, gz, {
              px: this.playerPos.x,
              pz: this.playerPos.z,
              fwdX: camFwdX,
              fwdZ: camFwdZ,
            });
            en.navIndex = 0;
          }

          if (en.navPath.length > 0 && en.navIndex < en.navPath.length) {
            const node = en.navPath[en.navIndex];
            const ndx = node.x - en.position.x;
            const ndz = node.z - en.position.z;
            const nDist = Math.hypot(ndx, ndz);
            if (nDist < 0.45) {
              en.navIndex++;
            } else {
              const stepX = (ndx / nDist) * en.speed * dt;
              const stepZ = (ndz / nDist) * en.speed * dt;
              if (!this.collidesAt(en.position.x + stepX, en.position.z, en.floor, 0.42)) {
                en.position.x += stepX;
                moving = true;
              }
              if (!this.collidesAt(en.position.x, en.position.z + stepZ, en.floor, 0.42)) {
                en.position.z += stepZ;
                moving = true;
              }
            }
          }
        } else if (distToPlayer < 4.5) {
          // Maintain reasonable combat distance (step back smoothly out of personal space)
          const backX = (-dx / (distToPlayer || 1)) * en.speed * 0.75 * dt;
          const backZ = (-dz / (distToPlayer || 1)) * en.speed * 0.75 * dt;
          if (!this.collidesAt(en.position.x + backX, en.position.z, en.floor, 0.45)) {
            en.position.x += backX;
            moving = true;
          }
          if (!this.collidesAt(en.position.x, en.position.z + backZ, en.floor, 0.45)) {
            en.position.z += backZ;
            moving = true;
          }
        } else {
          // Tactical lateral strafe & periodic cover crouch in combat range
          const perpX = (-dz / (distToPlayer || 1)) * en.strafeDir * en.speed * 0.45 * dt;
          const perpZ = (dx / (distToPlayer || 1)) * en.strafeDir * en.speed * 0.45 * dt;
          if (
            !this.collidesAt(en.position.x + perpX, en.position.z + perpZ, en.floor, 0.45) &&
            this.navMesh.isWalkable(en.position.x + perpX, en.position.z + perpZ, en.floor)
          ) {
            en.position.x += perpX;
            en.position.z += perpZ;
            moving = true;
          } else {
            en.strafeDir *= -1;
          }
        }

        en.rig.root.position.copy(en.position);
        en.rig.root.rotation.y = en.yaw;

        // Weapon Fire Loop (only when enteredCombatArea & line of sight)
        en.fireCooldown -= dt;
        if (en.coverPauseTimer > 0) {
          updateCharacterAnimation(en.rig, 'cover_crouch', dt);
        } else if (
          en.fireCooldown <= 0 &&
          distToPlayer < 21 &&
          en.enteredCombatArea &&
          this.hasEnemyLineOfSight(en)
        ) {
          en.fireCooldown = en.isBoss
            ? en.bossPhase === 2
              ? 0.72
              : 1.05
            : 1.45 + Math.random() * 0.75;
          this.fireEnemyWeapon(en);
          updateCharacterAnimation(en.rig, 'shoot', dt);
          // Briefly duck behind nearby cover if standing near a cover spot
          if (!en.isBoss && Math.random() < 0.38) {
            const nearCover = this.world.coverSpots.some(
              (cs) => cs.floor === en.floor && Math.hypot(cs.x - en.position.x, cs.z - en.position.z) <= cs.radius + 0.6,
            );
            if (nearCover) en.coverPauseTimer = 0.85;
          }
        } else {
          updateCharacterAnimation(en.rig, moving ? 'aim_walk' : 'aim_idle', dt);
        }

        // Boss Shockwave Special Attack (Kamlesh Floor 20 or Vikram Floor 15)
        if (en.isBoss && !this.shockwave.active) {
          en.shockwaveCooldown -= dt;
          if (en.shockwaveCooldown <= 0) {
            en.shockwaveCooldown = en.bossPhase === 2 ? 4.5 : 6.5;
            this.triggerBossShockwave(en);
          }
        }
      } else {
        // Patrol waypoints
        const wp = en.waypoints[en.wpIndex];
        const wdx = wp.x - en.position.x;
        const wdz = wp.z - en.position.z;
        const wDist = Math.hypot(wdx, wdz);
        if (wDist < 0.4) {
          en.wpIndex = (en.wpIndex + 1) % en.waypoints.length;
        } else {
          en.position.x += (wdx / wDist) * en.speed * 0.7 * dt;
          en.position.z += (wdz / wDist) * en.speed * 0.7 * dt;
          en.yaw = Math.atan2(wdx, wdz);
          en.rig.root.position.copy(en.position);
          en.rig.root.rotation.y = en.yaw;
        }
        updateCharacterAnimation(en.rig, 'walk', dt);
      }

      if (en.rig.visionCone) {
        en.rig.visionCone.visible = !en.alerted;
      }
      if (en.rig.alertRing) {
        en.rig.alertRing.visible = en.alerted;
      }
    }

    this.suspicion = anyAlerted ? Math.min(100, this.suspicion + dt * 45) : Math.max(0, this.suspicion - dt * 25);
  }

  private fireEnemyWeapon(en: EnemyActor): void {
    this.sound.playEnemyShot();
    if (en.rig.muzzlePoint) {
      en.rig.muzzlePoint.getWorldPosition(_muzzlePos);
    } else {
      _muzzlePos.set(en.position.x, en.position.y + 1.35, en.position.z);
    }

    const aimTarget = this.playerPos.clone().add(
      new THREE.Vector3(
        (Math.random() - 0.5) * (this.isInCover ? 1.8 : 0.7),
        this.isCrouching ? 0.8 : 1.25,
        (Math.random() - 0.5) * (this.isInCover ? 1.8 : 0.7),
      ),
    );
    this.spawnTracer(_muzzlePos, aimTarget, true);

    // Dodge roll grants full invulnerability frames; cover reduces hit chance by 72%
    if (this.dodgeTimer > 0) return;
    const hitChance = this.isInCover ? 0.22 : this.isCrouching ? 0.55 : 0.78;
    if (Math.random() < hitChance) {
      const dmg = en.isBoss ? (en.bossPhase === 2 ? 15 : 11) : 8;
      this.applyPlayerDamage(dmg);
    }
  }

  private triggerBossShockwave(boss: EnemyActor): void {
    this.sound.playExplosion();
    this.shockwave.active = true;
    this.shockwave.hitPlayer = false;
    this.shockwave.floor = boss.floor;
    this.shockwave.radius = 1.0;
    this.shockwave.mesh.position.set(boss.position.x, FLOOR_HEIGHTS[boss.floor] + 0.12, boss.position.z);
    this.shockwave.mesh.scale.setScalar(1);
    this.shockwave.mesh.visible = true;
    this.addToast(`${boss.name} unleashed a Pulse Shockwave! Dodge [Space] or take cover!`, 'warning');
  }

  private updateShockwave(dt: number): void {
    if (!this.shockwave.active) return;
    this.shockwave.radius += dt * 11.5;
    this.shockwave.mesh.scale.setScalar(this.shockwave.radius);
    const mat = this.shockwave.mesh.material as THREE.MeshBasicMaterial;
    mat.opacity = Math.max(0, 0.9 - this.shockwave.radius / this.shockwave.maxRadius);

    if (!this.shockwave.hitPlayer && this.playerFloor === this.shockwave.floor && this.dodgeTimer <= 0 && !this.isInCover) {
      const d = Math.hypot(
        this.playerPos.x - this.shockwave.mesh.position.x,
        this.playerPos.z - this.shockwave.mesh.position.z,
      );
      if (Math.abs(d - this.shockwave.radius) < 1.0) {
        this.shockwave.hitPlayer = true;
        this.applyPlayerDamage(16);
      }
    }

    if (this.shockwave.radius >= this.shockwave.maxRadius) {
      this.shockwave.active = false;
      this.shockwave.mesh.visible = false;
    }
  }

  private updateKamleshMeleeBossAI(dt: number): void {
    const kb = this.kamleshBoss;
    const dx = this.playerPos.x - kb.position.x;
    const dz = this.playerPos.z - kb.position.z;
    const dist = Math.hypot(dx, dz) || 0.01;
    const targetYaw = Math.atan2(dx, dz);

    // Apply knockback / dodge displacement safely within Floor 19 office colliders
    if (this.bossKnockbackTimer > 0) {
      this.bossKnockbackTimer = Math.max(0, this.bossKnockbackTimer - dt);
      const kx = THREE.MathUtils.clamp(kb.position.x + this.bossKnockbackVel.x * dt, -12.6, 12.6);
      const kz = THREE.MathUtils.clamp(kb.position.z + this.bossKnockbackVel.z * dt, -12.6, 10.6);
      if (!this.collidesAt(kx, kb.position.z, 19, 0.48)) kb.position.x = kx;
      if (!this.collidesAt(kb.position.x, kz, 19, 0.48)) kb.position.z = kz;
      this.bossKnockbackVel.multiplyScalar(Math.exp(-6 * dt));
    }

    // Rotate smoothly toward Supriti unless staggered or mid-dodge
    if (this.bossPostureState !== 'staggered') {
      let yd = targetYaw - kb.yaw;
      while (yd > Math.PI) yd -= Math.PI * 2;
      while (yd < -Math.PI) yd += Math.PI * 2;
      kb.yaw += yd * Math.min(1, dt * 11);
    }

    if (this.bossAnimOverride) {
      kb.rig.root.position.copy(kb.position);
      kb.rig.root.rotation.y = kb.yaw;
      updateCharacterAnimation(kb.rig, this.bossAnimOverride, dt, 'nervous');
      return;
    }

    if (kb.hitReactTimer > 0) {
      kb.hitReactTimer = Math.max(0, kb.hitReactTimer - dt);
      kb.rig.root.position.copy(kb.position);
      kb.rig.root.rotation.y = kb.yaw;
      updateCharacterAnimation(kb.rig, 'hit_react', dt, 'angry');
      return;
    }

    // Staggered State (vulnerable to Finisher [E] / Grab [G])
    if (this.bossPostureState === 'staggered') {
      this.bossStaggerTimer -= dt;
      this.bossTelegraphText = 'STAGGERED — [E] FINISHER';
      if (this.bossStaggerTimer <= 0) {
        this.bossPostureState = kb.bossPhase === 3 ? 'enraged' : 'aggressive';
        this.bossStamina = 70;
        this.bossTelegraphText = null;
      }
      kb.rig.root.position.copy(kb.position);
      kb.rig.root.rotation.y = kb.yaw;
      updateCharacterAnimation(kb.rig, 'staggered', dt, 'nervous');
      return;
    }

    // Blocking / Dodging Timers
    if (this.bossBlockTimer > 0) {
      this.bossBlockTimer -= dt;
      if (this.bossBlockTimer <= 0) {
        this.bossPostureState = kb.bossPhase === 3 ? 'enraged' : 'aggressive';
      }
      kb.rig.root.position.copy(kb.position);
      kb.rig.root.rotation.y = kb.yaw;
      updateCharacterAnimation(
        kb.rig,
        this.bossPostureState === 'blocking' ? 'block' : 'dodge_roll',
        dt,
        'angry',
      );
      return;
    }

    // Boss Stamina Regeneration
    const staminaRegen = kb.bossPhase === 3 ? 22 : kb.bossPhase === 2 ? 15 : 10;
    this.bossStamina = Math.min(this.bossMaxStamina, this.bossStamina + dt * staminaRegen);

    // Telegraph & Execute Pending Attack
    if (this.bossAttackWindup > 0 && this.bossPendingAttackKind) {
      this.bossAttackWindup -= dt;
      // Rush forward during crimson rush or heavy attack
      if (this.bossPendingAttackKind === 'rush_flurry' || this.bossPendingAttackKind === 'heavy_unblockable') {
        const rushSpd = kb.bossPhase === 3 ? 7.2 : 5.4;
        const rx = THREE.MathUtils.clamp(kb.position.x + (dx / dist) * rushSpd * dt, -12.6, 12.6);
        const rz = THREE.MathUtils.clamp(kb.position.z + (dz / dist) * rushSpd * dt, -12.6, 10.6);
        if (!this.collidesAt(rx, kb.position.z, 19, 0.48)) kb.position.x = rx;
        if (!this.collidesAt(kb.position.x, rz, 19, 0.48)) kb.position.z = rz;
      }
      kb.rig.root.position.copy(kb.position);
      kb.rig.root.rotation.y = kb.yaw;
      updateCharacterAnimation(
        kb.rig,
        this.bossPendingAttackKind === 'rush_flurry' ? 'boss_rush' : 'punch_heavy',
        dt,
        'angry',
      );

      if (this.bossAttackWindup <= 0) {
        this.executeBossMeleeAttackHit();
      }
      return;
    }

    // Attack Cooldown & Approach Movement
    this.bossAttackCooldown = Math.max(0, this.bossAttackCooldown - dt);
    const desiredCloseRange = 2.15;
    let bossAnim: CharacterAnimState = 'idle';

    if (dist > desiredCloseRange) {
      const chaseSpeed = kb.speed * (kb.bossPhase === 3 ? 1.25 : 1.0);
      const sx = THREE.MathUtils.clamp(kb.position.x + (dx / dist) * chaseSpeed * dt, -12.6, 12.6);
      const sz = THREE.MathUtils.clamp(kb.position.z + (dz / dist) * chaseSpeed * dt, -12.6, 10.6);
      if (!this.collidesAt(sx, kb.position.z, 19, 0.48)) kb.position.x = sx;
      if (!this.collidesAt(kb.position.x, sz, 19, 0.48)) kb.position.z = sz;
      bossAnim = kb.bossPhase === 3 ? 'boss_rush' : 'run';
    } else {
      // Circle strafe slightly in close quarters
      const px = (-dz / dist) * kb.strafeDir * 1.9 * dt;
      const pz = (dx / dist) * kb.strafeDir * 1.9 * dt;
      if (!this.collidesAt(kb.position.x + px, kb.position.z + pz, 19, 0.48)) {
        kb.position.x += px;
        kb.position.z += pz;
        bossAnim = 'walk';
      } else {
        kb.strafeDir *= -1;
      }
    }

    // Decide next Boss Attack when close & off cooldown
    if (this.bossAttackCooldown <= 0 && dist <= (kb.bossPhase === 3 ? 4.8 : 3.2)) {
      if (this.bossStamina < 18) {
        this.bossPostureState = 'recovering';
        this.bossAttackCooldown = 1.25;
        this.bossTelegraphText = 'Boss Recovering Stamina';
      } else {
        this.bossPostureState = kb.bossPhase === 3 ? 'enraged' : 'aggressive';
        if (kb.bossPhase === 1) {
          if (Math.random() < 0.35 && this.bossStamina >= 28) {
            this.bossPendingAttackKind = 'heavy_unblockable';
            this.bossAttackWindup = 0.62;
            this.bossTelegraphText = 'INCOMING HEAVY HOOK!';
            this.bossStamina -= 26;
          } else {
            this.bossPendingAttackKind = 'jab';
            this.bossAttackWindup = 0.42;
            this.bossComboRemaining = Math.random() < 0.45 ? 1 : 0;
            this.bossTelegraphText = 'INCOMING PUNCH';
            this.bossStamina -= 16;
          }
        } else if (kb.bossPhase === 2) {
          const r = Math.random();
          if (r < 0.45) {
            this.bossPendingAttackKind = 'combo';
            this.bossAttackWindup = 0.36;
            this.bossComboRemaining = 2;
            this.bossTelegraphText = 'FAST 3-HIT COMBO!';
            this.bossStamina -= 24;
          } else {
            this.bossPendingAttackKind = 'heavy_unblockable';
            this.bossAttackWindup = 0.56;
            this.bossTelegraphText = 'UNBLOCKABLE OVERHAND!';
            this.bossStamina -= 30;
          }
        } else {
          // Phase 3: Desperate fierce overdrive attacks
          if (Math.random() < 0.52) {
            this.bossPendingAttackKind = 'rush_flurry';
            this.bossAttackWindup = 0.52;
            this.bossComboRemaining = 2;
            this.bossTelegraphText = 'CRIMSON RUSH — DODGE [SPACE]!';
            this.bossStamina -= 30;
          } else {
            this.bossPendingAttackKind = 'combo';
            this.bossAttackWindup = 0.3;
            this.bossComboRemaining = 2;
            this.bossTelegraphText = 'DESPERATE FLURRY!';
            this.bossStamina -= 22;
          }
        }
      }
    }

    kb.rig.root.position.copy(kb.position);
    kb.rig.root.rotation.y = kb.yaw;
    updateCharacterAnimation(kb.rig, bossAnim, dt, 'angry');
  }

  private executeBossMeleeAttackHit(): void {
    const kb = this.kamleshBoss;
    const kind = this.bossPendingAttackKind;
    const dist = kb.position.distanceTo(this.playerPos);
    const isUnblockable = kind === 'heavy_unblockable' || kind === 'rush_flurry';

    this.sound.playPunchHeavy();
    this.bossAnimOverride = kind === 'heavy_unblockable' ? 'punch_heavy' : this.bossComboRemaining % 2 === 0 ? 'punch_right' : 'punch_left';
    this.bossAnimTimer = 0.25;

    if (dist <= 2.95) {
      if (this.dodgeTimer > 0) {
        // Clean dodge i-frame!
        this.evadeCounterBuffTimer = 1.6;
        this.world.scatterExecPapers(this.playerPos, 6, 3.8);
      } else if (this.isBlocking && !isUnblockable) {
        if (this.blockJustPressedTimer > 0) {
          // PERFECT TIMED PARRY COUNTER!
          this.sound.playParryCounter();
          this.slowMoTimer = 0.48;
          this.slowMoScale = 0.28;
          this.camShakeTrauma = 0.72;
          this.playerAttackAnim = 'parry_counter';
          this.playerAttackAnimTimer = 0.38;
          this.bossComboRemaining = 0;
          this.bossPendingAttackKind = null;
          this.bossTelegraphText = null;
          this.bossPostureState = 'staggered';
          this.bossStaggerTimer = 2.5;
          this.bossStamina = 0;
          this.world.scatterExecPapers(kb.position, 22, 5.8);
          this.addToast('PERFECT PARRY COUNTER! Press [E] Finisher!', 'success');
          this.applyBossMeleeDamage(75, true, 'Parry Counter');
          return;
        } else {
          // Standard Guard Block
          this.sound.playBlockClank();
          this.stamina = Math.max(0, this.stamina - 14);
          const chipDmg = kb.bossPhase === 3 ? 5 : 3;
          this.applyPlayerDamage(chipDmg);
          this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.25);
        }
      } else {
        // Direct Hit on Supriti!
        const rawDmg =
          kind === 'heavy_unblockable'
            ? kb.bossPhase === 3
              ? 24
              : 18
            : kind === 'rush_flurry'
              ? 16
              : kb.bossPhase === 2
                ? 13
                : 11;
        this.applyPlayerDamage(rawDmg);
        this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.52);
        this.world.scatterExecPapers(this.playerPos, 10, 4.5);
        const hitProp = this.world.impactExecPropsNear(
          this.playerPos,
          1.4,
          new THREE.Vector3(Math.sin(kb.yaw), 0, Math.cos(kb.yaw)),
        );
        if (hitProp > 0) {
          this.sound.playFurnitureCrash();
          this.envDamagePct = Math.min(100, this.envDamagePct + hitProp * 8);
        }
      }
    }

    // Chain multi-hit boss combos in Phase 1/2/3!
    if (this.bossComboRemaining > 0) {
      this.bossComboRemaining--;
      this.bossAttackWindup = kb.bossPhase === 3 ? 0.24 : 0.3;
      this.bossTelegraphText = kb.bossPhase === 3 ? 'CHAIN FLURRY!' : 'FOLLOW-UP STRIKE!';
    } else {
      this.bossPendingAttackKind = null;
      this.bossTelegraphText = null;
      this.bossAttackCooldown = kb.bossPhase === 3 ? 0.72 : kb.bossPhase === 2 ? 1.05 : 1.45;
      // Occasional Phase 3 shockwave pulse after heavy slam
      if (kb.bossPhase === 3 && kind === 'heavy_unblockable' && !this.shockwave.active) {
        this.triggerBossShockwave(kb);
      }
    }
  }

  private applyPlayerDamage(dmg: number): void {
    this.health = Math.max(0, this.health - dmg);
    this.damageFlash = 1.0;
    this.sound.playAlertWhistle();
    if (this.health <= 0) {
      this.setMode('busted');
    }
  }

  private updatePickups(dt: number): void {
    const t = performance.now() * 0.003;
    for (let i = 0; i < this.world.pickups.length; i++) {
      const pk = this.world.pickups[i];
      if (pk.collected) continue;
      pk.mesh.rotation.y += dt * 2.2;
      pk.mesh.position.y = (FLOOR_HEIGHTS[pk.floor] ?? 0.06) + 0.6 + Math.sin(t + i) * 0.12;
      if (pk.floor === this.playerFloor && !this.activeVehicle) {
        const dist = Math.hypot(pk.mesh.position.x - this.playerPos.x, pk.mesh.position.z - this.playerPos.z);
        if (dist < 1.85) {
          pk.collected = true;
          pk.mesh.visible = false;
          this.sound.playHackSuccess();
          if (pk.kind === 'health') {
            this.health = Math.min(this.maxHealth, this.health + 35);
          } else if (pk.kind === 'ammo') {
            this.rifleAmmoReserve += 30;
            this.pistolAmmoReserve += 12;
            this.syncActiveWeaponAmmo();
          } else {
            this.evidenceCollected++;
            this.score += 250;
          }
          this.addToast(pk.note, 'success');
          this.emitHud();
        }
      }
    }
  }

  private resolveNavigationTarget() {
    const mission = MISSIONS[this.missionIndex];
    const step = mission?.steps[this.stepIndex];

    let finalX = 0;
    let finalY = FLOOR_HEIGHTS[0];
    let finalZ = 0;
    let targetFloor = 0;
    let hint = 'B1 Parking';

    if (step?.targetZone) {
      finalX = step.targetZone.x;
      finalZ = step.targetZone.z;
      targetFloor = step.targetZone.floor;
      finalY = FLOOR_HEIGHTS[targetFloor] ?? 0.06;
      hint =
        targetFloor === 20
          ? 'Floor 20 Rooftop Boss Arena'
          : targetFloor === 19
            ? 'Floor 19 Executive Wing'
            : targetFloor === 15
              ? 'Floor 15 Blue Server Vault'
              : `Floor ${targetFloor} Combat Sector`;
    } else if (step?.targetInteractId) {
      const obj = this.world.interactables.find((i) => i.id === step.targetInteractId);
      if (obj) {
        finalX = obj.position.x;
        finalY = obj.position.y;
        finalZ = obj.position.z;
        targetFloor = obj.floor;
        hint = obj.label;
      }
    }

    if (targetFloor !== this.playerFloor) {
      const floorStr = targetFloor === 0 ? 'B1 Parking' : targetFloor === 20 ? 'F20 Rooftop' : `Floor ${targetFloor}`;
      return {
        x: 11.3,
        y: FLOOR_HEIGHTS[this.playerFloor] ?? 0.06,
        z: -9.0,
        finalX,
        finalY,
        finalZ,
        hint: `East Elevator -> ${floorStr}`,
        needsFloorChange: true,
        targetFloor,
      };
    }

    return {
      x: finalX,
      y: finalY,
      z: finalZ,
      finalX,
      finalY,
      finalZ,
      hint,
      needsFloorChange: false,
      targetFloor,
    };
  }

  private computeCorridorPath(sx: number, sz: number, tx: number, tz: number) {
    if (!this.isInsideBuilding(sx, sz) || !this.isInsideBuilding(tx, tz) || this.playerFloor === 20) {
      return [
        { x: sx, z: sz },
        { x: tx, z: tz },
      ];
    }
    if (Math.hypot(tx - sx, tz - sz) < 4.5) {
      return [
        { x: sx, z: sz },
        { x: tx, z: tz },
      ];
    }
    const pickZ = (z: number) => (z < -1.5 ? -8.8 : 6.2);
    const pickX = (x: number) => (x < 1.2 ? -1.6 : 4.2);
    const sZ = pickZ(sz);
    const tZ = pickZ(tz);
    const pts = [{ x: sx, z: sz }];
    if (Math.abs(sz - sZ) > 1.2) pts.push({ x: sx, z: sZ });
    if (sZ !== tZ) {
      const bx = tx > 7.5 || sx > 7.5 ? 4.2 : pickX(sx);
      pts.push({ x: bx, z: sZ }, { x: bx, z: tZ });
    } else if (Math.abs(sx - tx) > 2.0) {
      pts.push({ x: pickX(tx), z: tZ });
    }
    pts.push({ x: tx, z: tZ }, { x: tx, z: tz });
    return pts;
  }

  private updateObjectiveBeacons(dt: number): void {
    const mission = MISSIONS[this.missionIndex];
    const step = mission?.steps[this.stepIndex];
    const now = performance.now() * 0.004;
    const markerScale = this.settings.largeMarkers ? 1.6 : 1.0;

    this.world.interactables.forEach((item) => {
      if (!item.markerMesh) return;
      const isTarget = step?.targetInteractId === item.id;
      item.markerMesh.visible = isTarget;
      if (isTarget) {
        item.markerMesh.scale.setScalar((1 + Math.sin(now) * 0.14) * markerScale);
      }
    });

    if (this.mode === 'playing' && !this.elevatorRide) {
      const nav = this.resolveNavigationTarget();
      this.objectiveBeacon.visible = true;
      this.objectiveBeacon.scale.setScalar(markerScale);
      this.objectiveBeacon.position.set(nav.x, nav.y + 2.55 + Math.sin(now * 1.2) * 0.18, nav.z);
      this.objectiveBeacon.rotation.y += dt * 2.2;

      const path = this.computeCorridorPath(this.playerPos.x, this.playerPos.z, nav.x, nav.z);
      const nextPt = path[1] ?? { x: nav.x, z: nav.z };
      const dx = nextPt.x - this.playerPos.x;
      const dz = nextPt.z - this.playerPos.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 1.2 && !this.activeVehicle) {
        this.playerGuideArrow.visible = true;
        this.playerGuideArrow.scale.setScalar(markerScale);
        this.playerGuideArrow.position.set(
          this.playerPos.x + (dx / dist) * 1.25,
          this.playerPos.y + 0.09,
          this.playerPos.z + (dz / dist) * 1.25,
        );
        this.playerGuideArrow.rotation.y = Math.atan2(dx, dz) + Math.PI;
      } else {
        this.playerGuideArrow.visible = false;
      }

      if (this.settings.navAssistance && !this.activeVehicle) {
        const chevronY = (FLOOR_HEIGHTS[this.playerFloor] ?? 0.06) + 0.05;
        let chevIdx = 0;
        let cursor = 1.6;
        for (let s = 0; s < path.length - 1 && chevIdx < this.corridorChevrons.length; s++) {
          const a = path[s];
          const b = path[s + 1];
          const segLen = Math.hypot(b.x - a.x, b.z - a.z);
          if (segLen < 0.4) continue;
          const ux = (b.x - a.x) / segLen;
          const uz = (b.z - a.z) / segLen;
          const yaw = Math.atan2(ux, uz);
          while (cursor < segLen - 0.5 && chevIdx < this.corridorChevrons.length) {
            const chev = this.corridorChevrons[chevIdx];
            chev.visible = true;
            chev.position.set(a.x + ux * cursor, chevronY, a.z + uz * cursor);
            chev.rotation.y = yaw;
            chev.scale.setScalar(this.settings.largeMarkers ? 1.38 : 1.0);
            (chev.material as THREE.MeshBasicMaterial).opacity =
              0.45 + 0.45 * Math.max(0, Math.sin(now * 2.4 - chevIdx * 0.65));
            chevIdx++;
            cursor += 1.85;
          }
          cursor = Math.max(0.4, cursor - segLen);
        }
        for (let k = chevIdx; k < this.corridorChevrons.length; k++) {
          this.corridorChevrons[k].visible = false;
        }
      } else {
        this.corridorChevrons.forEach((c) => (c.visible = false));
      }
    } else {
      this.objectiveBeacon.visible = false;
      this.playerGuideArrow.visible = false;
      this.corridorChevrons.forEach((c) => (c.visible = false));
    }
  }

  private checkZoneObjectives(): void {
    const mission = MISSIONS[this.missionIndex];
    const step = mission?.steps[this.stepIndex];
    if (!step?.targetZone) return;
    if (step.requiresClearFloor !== undefined) {
      if (this.waveState?.active && this.waveState.floor === step.requiresClearFloor) return;
      const rem = this.enemies.filter((e) => !e.defeated && e.floor === step.requiresClearFloor).length;
      if (rem > 0) return;
    }
    const tz = step.targetZone;
    if (this.playerFloor !== tz.floor) return;
    if (Math.hypot(this.playerPos.x - tz.x, this.playerPos.z - tz.z) <= tz.radius) {
      this.completeCurrentStep(250);
    }
  }

  private snapCameraImmediate(): void {
    if (this.settings.viewMode === 'fps' && !this.activeVehicle && !this.elevatorRide) {
      const eyeY = this.playerPos.y + (this.isCrouching ? 1.08 : 1.56);
      const cosP = Math.cos(this.camPitch);
      this.currentCamPos.set(this.playerPos.x, eyeY, this.playerPos.z);
      this.currentCamLook.set(
        this.playerPos.x - Math.sin(this.camYaw) * cosP * 10,
        eyeY - Math.sin(this.camPitch) * 10,
        this.playerPos.z - Math.cos(this.camYaw) * cosP * 10,
      );
      this.camera.position.copy(this.currentCamPos);
      this.camera.lookAt(this.currentCamLook);
      this.camera.updateMatrixWorld(true);
      return;
    }

    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);
    const cosP = Math.cos(this.camPitch);
    const armDist = this.settings.cameraDistance;
    this.currentArmDist = armDist;
    this.currentCamLook.set(
      this.playerPos.x + rightX * 0.44,
      this.playerPos.y + 1.48,
      this.playerPos.z + rightZ * 0.44,
    );
    const inside =
      this.playerFloor !== 20 &&
      !this.activeVehicle &&
      this.isInsideBuilding(this.playerPos.x, this.playerPos.z);
    let cx = this.currentCamLook.x + Math.sin(this.camYaw) * cosP * armDist;
    let cy = this.currentCamLook.y + Math.sin(this.camPitch) * armDist;
    let cz = this.currentCamLook.z + Math.cos(this.camYaw) * cosP * armDist;
    if (inside) {
      const fy = FLOOR_HEIGHTS[this.playerFloor] ?? 0.06;
      cy = THREE.MathUtils.clamp(cy, fy + 0.48, fy + 4.35);
      cx = THREE.MathUtils.clamp(cx, -13.5, 13.5);
      cz = THREE.MathUtils.clamp(cz, -13.5, 11.55);
    }
    this.currentCamPos.set(cx, cy, cz);
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentCamLook);
    this.camera.updateMatrixWorld(true);
  }

  /**
   * Counter-Strike FPS Eye Camera + Over-the-Shoulder Third-Person Spring-Arm Camera
   */
  private updateOverShoulderCamera(dt: number): void {
    // Cinematic Elevator Glass-Shaft Exterior Ride Camera!
    if (this.elevatorRide) {
      this.viewmodel.root.visible = false;
      this.playerRig.root.visible = true;
      _camPivot.set(11.3, this.playerPos.y + 1.5, -9.5);
      _v2.set(18.5, this.playerPos.y + 2.4, -3.0);
      this.currentCamPos.lerp(_v2, 1 - Math.exp(-6 * dt));
      this.currentCamLook.lerp(_camPivot, 1 - Math.exp(-8 * dt));
      this.camera.position.copy(this.currentCamPos);
      this.camera.lookAt(this.currentCamLook);
      return;
    }

    const brawlActive = this.isFinalBossBrawlActive();
    const isRooftop = this.playerFloor === 20;
    const inside =
      !isRooftop && !this.activeVehicle && this.isInsideBuilding(this.playerPos.x, this.playerPos.z);

    // First-Person Counter-Strike Mode (Disabled during Final Boss Melee Brawl)
    if (this.settings.viewMode === 'fps' && !this.activeVehicle && !brawlActive) {
      this.playerRig.root.visible = false;
      this.viewmodel.root.visible = true;
      updateFirstPersonViewmodel(this.viewmodel, dt, {
        weapon: this.activeWeapon,
        isMoving: this.isMovingNow,
        isSprinting: this.isSprintingNow,
        isCrouching: this.isCrouching,
        isAiming: this.isAiming,
        isReloading: this.isReloading,
        shootAnimTimer: this.shootAnimTimer,
        meleeAnimTimer: this.meleeAnimTimer,
        switchTimer: this.weaponSwitchTimer,
      });

      const eyeY = this.playerPos.y + (this.isCrouching ? 1.08 : 1.56);
      const cosP = Math.cos(this.camPitch);
      this.currentCamPos.set(this.playerPos.x, eyeY, this.playerPos.z);
      this.currentCamLook.set(
        this.playerPos.x - Math.sin(this.camYaw) * cosP * 10,
        eyeY - Math.sin(this.camPitch) * 10,
        this.playerPos.z - Math.cos(this.camYaw) * cosP * 10,
      );
      this.camera.position.copy(this.currentCamPos);
      this.camera.lookAt(this.currentCamLook);

      const targetFov = this.isAiming ? 56 : 74;
      if (Math.abs(this.camera.fov - targetFov) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 12, dt);
        this.camera.updateProjectionMatrix();
      }
      const sunTarget = inside ? this.baseSunIntensity * 0.38 : this.baseSunIntensity;
      this.sunLight.intensity = THREE.MathUtils.damp(this.sunLight.intensity, sunTarget, 6, dt);
      return;
    }

    this.viewmodel.root.visible = false;
    if (!this.activeVehicle) this.playerRig.root.visible = true;

    const baseDist = this.activeVehicle
      ? Math.max(6.8, this.settings.cameraDistance + 1.8)
      : this.finisherCinematicTimer > 0
        ? 3.1
        : brawlActive
          ? Math.min(4.2, Math.max(3.4, this.settings.cameraDistance))
          : this.isAiming
            ? 2.65
            : this.settings.cameraDistance;

    // Right-shoulder offset puts Supriti neatly left-of-reticle for clear aiming!
    const shoulderOffset = this.activeVehicle ? 0 : this.isAiming ? 0.62 : 0.44;
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);

    const lookY = this.activeVehicle ? 1.25 : this.isCrouching ? 1.05 : 1.48;
    _camPivot.set(
      this.playerPos.x + rightX * shoulderOffset,
      this.playerPos.y + lookY,
      this.playerPos.z + rightZ * shoulderOffset,
    );

    const cosP = Math.cos(this.camPitch);
    _rayDir
      .set(Math.sin(this.camYaw) * cosP, Math.sin(this.camPitch), Math.cos(this.camYaw) * cosP)
      .normalize();

    let targetArmDist = baseDist;
    let obstructed = false;
    this.cameraRaycaster.set(_camPivot, _rayDir);
    this.cameraRaycaster.near = 0.15;
    this.cameraRaycaster.far = baseDist + 0.4;
    const hits = this.cameraRaycaster.intersectObjects(this.world.cameraCollisionMeshes, false);
    if (hits.length > 0 && hits[0].distance < baseDist + 0.35) {
      targetArmDist = Math.max(0.95, hits[0].distance - 0.38);
      obstructed = true;
    }

    const armSpeed = obstructed || targetArmDist < this.currentArmDist ? 22 : 6.0;
    this.currentArmDist = THREE.MathUtils.damp(this.currentArmDist, targetArmDist, armSpeed, dt);

    let desiredX = _camPivot.x + _rayDir.x * this.currentArmDist;
    let desiredY = _camPivot.y + _rayDir.y * this.currentArmDist;
    let desiredZ = _camPivot.z + _rayDir.z * this.currentArmDist;

    if (inside) {
      const fy = FLOOR_HEIGHTS[this.playerFloor] ?? 0.06;
      desiredY = THREE.MathUtils.clamp(desiredY, fy + 0.48, fy + 4.35);
      desiredX = THREE.MathUtils.clamp(desiredX, -13.5, 13.5);
      desiredZ = THREE.MathUtils.clamp(desiredZ, -13.5, 11.55);
    } else if (isRooftop) {
      desiredY = Math.max(FLOOR_HEIGHTS[20] + 0.72, desiredY);
    } else {
      desiredY = Math.max(0.55, desiredY);
    }

    _v2.set(desiredX, desiredY, desiredZ);
    const posLambda = obstructed ? 22 : 14;
    this.currentCamPos.lerp(_v2, 1 - Math.exp(-posLambda * dt));
    this.currentCamLook.lerp(_camPivot, 1 - Math.exp(-16 * dt));

    // Apply decaying camera shake inside clamped Floor bounds so walls are never clipped
    if (this.camShakeTrauma > 0.01) {
      const shakeAmt = this.camShakeTrauma * this.camShakeTrauma * 0.16;
      this.camera.position.set(
        this.currentCamPos.x + (Math.random() - 0.5) * shakeAmt,
        this.currentCamPos.y + (Math.random() - 0.5) * shakeAmt,
        this.currentCamPos.z + (Math.random() - 0.5) * shakeAmt,
      );
      if (inside) {
        const fy = FLOOR_HEIGHTS[this.playerFloor] ?? 0.06;
        this.camera.position.y = THREE.MathUtils.clamp(this.camera.position.y, fy + 0.48, fy + 4.35);
        this.camera.position.x = THREE.MathUtils.clamp(this.camera.position.x, -13.5, 13.5);
        this.camera.position.z = THREE.MathUtils.clamp(this.camera.position.z, -13.5, 11.55);
      }
    } else {
      this.camera.position.copy(this.currentCamPos);
    }
    this.camera.lookAt(this.currentCamLook);

    const targetFov = this.activeVehicle
      ? 58 + Math.abs(this.activeVehicle.speed) * 0.45
      : this.finisherCinematicTimer > 0
        ? 44
        : this.isAiming
          ? 46
          : 58;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 10, dt);
      this.camera.updateProjectionMatrix();
    }

    const sunTarget = inside ? this.baseSunIntensity * 0.38 : this.baseSunIntensity;
    this.sunLight.intensity = THREE.MathUtils.damp(this.sunLight.intensity, sunTarget, 6, dt);
  }

  private updateMenuCamera(dt: number): void {
    this.menuOrbitAngle += dt * 0.14;
    const r = 46;
    this.camera.position.set(
      Math.sin(this.menuOrbitAngle) * r,
      62 + Math.sin(this.menuOrbitAngle * 0.5) * 8,
      Math.cos(this.menuOrbitAngle) * r + 8,
    );
    this.camera.lookAt(0, 48, 0);
  }

  private updateCutsceneCamera(dt: number): void {
    const line = this.activeCutscene?.[this.cutsceneIndex];
    if (!line) return;

    if (line.cameraPreset === 'exec_confrontation') {
      const midX = (this.playerPos.x + this.kamleshBoss.position.x) * 0.5;
      const midZ = (this.playerPos.z + this.kamleshBoss.position.z) * 0.5;
      const fy = FLOOR_HEIGHTS[19];
      _v1.set(midX, fy + 1.4, midZ);
      _v2.set(
        THREE.MathUtils.clamp(midX + 4.4, -13.0, 13.0),
        fy + 2.1,
        THREE.MathUtils.clamp(midZ + 2.2, -13.0, 11.0),
      );
    } else if (line.cameraPreset === 'exec_exhausted') {
      const fy = FLOOR_HEIGHTS[19];
      _v1.copy(this.playerPos).add(new THREE.Vector3(0, 1.35, 0));
      _v2.set(
        THREE.MathUtils.clamp(this.playerPos.x + 2.1, -13.0, 13.0),
        fy + 1.55,
        THREE.MathUtils.clamp(this.playerPos.z + 2.3, -13.0, 11.0),
      );
    } else if (line.cameraPreset === 'wide_office' && this.playerFloor === 19) {
      const fy = FLOOR_HEIGHTS[19];
      _v1.set(-2.0, fy + 1.1, -1.5);
      _v2.set(5.5, fy + 3.4, 7.2);
    } else if (line.cameraPreset === 'rooftop_orbit') {
      this.rooftopOrbitAngle += dt * 0.25;
      const r = 6.2;
      _v1.set(0, FLOOR_HEIGHTS[20] + 1.5, 0);
      _v2.set(Math.sin(this.rooftopOrbitAngle) * r, FLOOR_HEIGHTS[20] + 2.8, Math.cos(this.rooftopOrbitAngle) * r);
    } else if (line.cameraPreset === 'kamlesh') {
      const fy = FLOOR_HEIGHTS[this.playerFloor] ?? FLOOR_HEIGHTS[19];
      _v1.copy(this.kamleshBoss.position).add(new THREE.Vector3(0, 1.5, 0));
      _v2.set(
        THREE.MathUtils.clamp(this.kamleshBoss.position.x + 1.8, -13.0, 13.0),
        fy + 1.85,
        THREE.MathUtils.clamp(this.kamleshBoss.position.z + 2.2, -13.0, 11.0),
      );
    } else if (line.cameraPreset === 'vikram') {
      _v1.copy(this.vikramBoss.position).add(new THREE.Vector3(0, 1.5, 0));
      _v2.copy(this.vikramBoss.position).add(new THREE.Vector3(1.9, 1.85, 2.3));
    } else {
      const fy = FLOOR_HEIGHTS[this.playerFloor] ?? 0.06;
      const fwdX = Math.sin(this.playerYaw);
      const fwdZ = Math.cos(this.playerYaw);
      const rightX = Math.cos(this.playerYaw);
      const rightZ = -Math.sin(this.playerYaw);
      _v1.set(this.playerPos.x, this.playerPos.y + 1.52, this.playerPos.z);
      _v2.set(
        THREE.MathUtils.clamp(this.playerPos.x + fwdX * 1.75 + rightX * 0.95, -13.0, 13.0),
        fy + 1.72,
        THREE.MathUtils.clamp(this.playerPos.z + fwdZ * 1.75 + rightZ * 0.95, -13.0, 11.0),
      );
    }

    this.currentCamPos.lerp(_v2, 1 - Math.exp(-4.5 * dt));
    this.currentCamLook.lerp(_v1, 1 - Math.exp(-5.0 * dt));
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentCamLook);
  }

  private updateCutsceneActors(dt: number): void {
    const line = this.activeCutscene?.[this.cutsceneIndex];
    const mood = line?.mood;
    if (this.postFightExhaustedMode) {
      updateCharacterAnimation(this.playerRig, 'exhausted', dt, mood ?? 'exhausted');
      updateCharacterAnimation(this.kamleshBoss.rig, 'downed', dt);
      return;
    }
    const supritiSpeaking = line?.speaker === 'Supriti';
    const preBossStance = this.missionIndex === 4 && this.playerFloor === 19 && !this.kamleshBoss.defeated;
    const supritiAnim: CharacterAnimState = supritiSpeaking
      ? 'talk'
      : preBossStance
        ? 'combat_stance'
        : 'idle';
    updateCharacterAnimation(this.playerRig, supritiAnim, dt, mood ?? 'determined');
    updateCharacterAnimation(
      this.kamleshBoss.rig,
      this.kamleshBoss.defeated ? 'downed' : 'angry',
      dt,
      'angry',
    );
    updateCharacterAnimation(this.vikramBoss.rig, 'angry', dt, 'angry');
  }

  private updateHeroCharacterLights(): void {
    if (!this.heroFillLight) return;
    const activeHeroVisible =
      this.playerRig?.root.visible &&
      (this.mode === 'cutscene' || (this.mode === 'playing' && (this.settings.viewMode === 'tps' || this.isFinalBossBrawlActive() || this.finalTakedownTimer > 0)));
    if (!activeHeroVisible) {
      this.heroFillLight.intensity = 0;
      this.rimLight.intensity = 0.42;
      return;
    }

    const fwdX = Math.sin(this.playerYaw);
    const fwdZ = Math.cos(this.playerYaw);
    const rightX = Math.cos(this.playerYaw);
    const rightZ = -Math.sin(this.playerYaw);

    this.heroFillLight.position.set(
      this.playerPos.x + fwdX * 1.15 + rightX * 0.65,
      this.playerPos.y + 1.82,
      this.playerPos.z + fwdZ * 1.15 + rightZ * 0.65,
    );

    const isCutscene = this.mode === 'cutscene' || this.finalTakedownTimer > 0;
    this.heroFillLight.intensity = isCutscene ? 1.55 : 0.75;
    this.rimLight.intensity = isCutscene ? 0.78 : 0.52;
  }

  private updateParticlesAndTracers(dt: number): void {
    const showRain =
      this.settings.renderFeatures.particles &&
      this.settings.weather !== 'clear' &&
      (this.playerFloor === 20 || !this.isInsideBuilding(this.playerPos.x, this.playerPos.z) || this.mode === 'menu');
    this.rainPoints.visible = showRain;
    if (showRain) {
      const fallSpeed = this.settings.weather === 'rain' ? 28 : 16;
      const count = this.rainPositions.length / 3;
      const cx = this.camera.position.x;
      const cy = this.camera.position.y;
      const cz = this.camera.position.z;
      for (let i = 0; i < count; i++) {
        let y = this.rainPositions[i * 3 + 1] - fallSpeed * dt;
        if (y < cy - 12 || y > cy + 16) {
          y = cy + 10 + Math.random() * 6;
          this.rainPositions[i * 3] = cx + (Math.random() - 0.5) * 45;
          this.rainPositions[i * 3 + 2] = cz + (Math.random() - 0.5) * 45;
        }
        this.rainPositions[i * 3 + 1] = y;
      }
      this.rainPoints.geometry.attributes.position.needsUpdate = true;
    }

    for (const t of this.tracers) {
      if (t.life > 0) {
        t.life -= dt;
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, t.life / 0.09);
        if (t.life <= 0) t.mesh.visible = false;
      }
    }

    let activeConf = false;
    for (let i = 0; i < this.confettiParticles.length; i++) {
      const p = this.confettiParticles[i];
      if (p.life > 0) {
        activeConf = true;
        p.life -= dt;
        p.vel.y -= 9.8 * dt;
        p.pos.addScaledVector(p.vel, dt);
        this.confettiPositions[i * 3] = p.pos.x;
        this.confettiPositions[i * 3 + 1] = p.pos.y;
        this.confettiPositions[i * 3 + 2] = p.pos.z;
      } else {
        this.confettiPositions[i * 3 + 1] = -200;
      }
    }
    if (activeConf) {
      this.confettiPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  private applyTimeAndWeatherVisuals(): void {
    const h = this.timeHours;
    const isNight = h < 6 || h >= 20;
    const isSunset = h >= 17 && h < 20;
    const isMorning = h >= 6 && h < 10.5;

    if (isNight) {
      _skyA.setHex(0x0b1220);
      this.sunLight.color.setHex(0x8ab4f8);
      this.sunLight.intensity = 0.65;
      this.hemiLight.color.setHex(0x1e3a5f);
      this.hemiLight.groundColor.setHex(0x090d16);
      this.hemiLight.intensity = 0.42;
    } else if (isSunset) {
      _skyA.setHex(0xc2410c);
      this.sunLight.color.setHex(0xff9e64);
      this.sunLight.intensity = 1.1;
      this.hemiLight.color.setHex(0xfdba74);
      this.hemiLight.groundColor.setHex(0x312e42);
      this.hemiLight.intensity = 0.48;
    } else if (isMorning) {
      _skyA.setHex(0x7fb8eb);
      this.sunLight.color.setHex(0xfff1d6);
      this.sunLight.intensity = 1.2;
      this.hemiLight.color.setHex(0xdbeafe);
      this.hemiLight.groundColor.setHex(0x334155);
      this.hemiLight.intensity = 0.5;
    } else {
      _skyA.setHex(0x7fb8eb);
      this.sunLight.color.setHex(0xffffff);
      this.sunLight.intensity = 1.28;
      this.hemiLight.color.setHex(0xe0f2fe);
      this.hemiLight.groundColor.setHex(0x3f495a);
      this.hemiLight.intensity = 0.54;
    }

    const weather = this.settings.weather;
    if (weather === 'rain') {
      _skyB.setHex(0x1e293b);
      _skyA.lerp(_skyB, 0.5);
      this.sunLight.intensity *= 0.6;
      this.mats.setRainWetness(0.95);
      this.sound.setRainLevel(1.0);
    } else if (weather === 'drizzle') {
      _skyB.setHex(0x334155);
      _skyA.lerp(_skyB, 0.35);
      this.sunLight.intensity *= 0.8;
      this.mats.setRainWetness(0.5);
      this.sound.setRainLevel(0.45);
    } else {
      this.mats.setRainWetness(0.0);
      this.sound.setRainLevel(0.0);
    }

    this.baseSunIntensity = this.sunLight.intensity;
    this.baseHemiIntensity = this.hemiLight.intensity;
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(_skyA);
    } else {
      this.scene.background = _skyA.clone();
    }
    (this.scene.fog as THREE.FogExp2).color.copy(_skyA);
    (this.scene.fog as THREE.FogExp2).density = weather === 'rain' ? 0.01 : 0.0065;
  }

  private findNearestInteractable() {
    const mission = MISSIONS[this.missionIndex];
    const step = mission?.steps[this.stepIndex];
    const nav = this.resolveNavigationTarget();
    let best: (typeof this.world.interactables)[number] | null = null;
    let bestDist = Infinity;
    for (const item of this.world.interactables) {
      if (item.floor !== this.playerFloor) continue;
      if (item.id.startsWith('elevator_')) {
        // Only show elevator prompt during active campaign when the next objective is on another floor
        if (this.endingId === null && !nav.needsFloorChange) continue;
      } else if (this.endingId === null && step?.targetInteractId !== item.id) {
        // Hide unrelated mission interactable prompts so only the active objective shows
        continue;
      }
      const d = Math.hypot(item.position.x - this.playerPos.x, item.position.z - this.playerPos.z);
      if (d <= item.radius && d < bestDist) {
        bestDist = d;
        best = item;
      }
    }
    return best;
  }

  private emitHud(): void {
    const mission = MISSIONS[this.missionIndex];
    const step = mission.steps[this.stepIndex];

    let nearbyPrompt: string | null = null;
    let nearbySubPrompt: string | null = null;
    if (this.activeVehicle) {
      nearbyPrompt = '[E] Exit Tactical GT EV';
      nearbySubPrompt = '[WASD] Drive · [H] Horn';
    } else {
      const nearest = this.findNearestInteractable();
      if (nearest) {
        if (nearest.id.startsWith('elevator_')) {
          const nav = this.resolveNavigationTarget();
          if (nav.needsFloorChange) {
            const destLabel =
              nav.targetFloor === 0
                ? 'B1 Parking'
                : nav.targetFloor === 20
                  ? 'Floor 20 Rooftop'
                  : `Floor ${nav.targetFloor}`;
            nearbyPrompt = `[E] Go to ${destLabel}`;
            nearbySubPrompt = `Direct Express Lift -> ${step.title}`;
          } else {
            nearbyPrompt = `[E] ${nearest.label}`;
            nearbySubPrompt = nearest.subLabel ?? null;
          }
        } else {
          nearbyPrompt = `[E] ${nearest.label}`;
          nearbySubPrompt = nearest.subLabel ?? null;
        }
      } else if (this.playerFloor === 1 && !this.isInsideBuilding(this.playerPos.x, this.playerPos.z)) {
        for (const v of this.world.vehicles) {
          if (v.isDrivable && v.position.distanceTo(this.playerPos) < 3.6) {
            nearbyPrompt = '[E] Drive Tactical GT EV';
            break;
          }
        }
      }
    }

    // Active Boss HUD (Commander Vikram on Floor 15, Mr. Kamlesh on Floor 20)
    let boss: BossHudInfo | null = null;
    const activeBoss = this.enemies.find(
      (e) => e.isBoss && !e.defeated && e.floor === this.playerFloor,
    );
    const brawlActive = this.isFinalBossBrawlActive();
    if (activeBoss) {
      boss = {
        name: activeBoss.name,
        title: activeBoss.title ?? 'Boss Encounter',
        hp: Math.round(activeBoss.hp),
        maxHp: activeBoss.maxHp,
        phase: activeBoss.bossPhase,
        stamina: brawlActive ? Math.round(this.bossStamina) : undefined,
        maxStamina: brawlActive ? this.bossMaxStamina : undefined,
        postureState: brawlActive ? this.bossPostureState : undefined,
        telegraphText: brawlActive ? this.bossTelegraphText : null,
        envDamagePct: brawlActive ? Math.round(this.envDamagePct) : undefined,
      };
    }

    // Project Mr. Kamlesh lock-on reticle position onto screen
    let bossTargetScreen: { x: number; y: number; visible: boolean } | null = null;
    if (brawlActive && this.isLockedOn && !this.kamleshBoss.defeated) {
      _v3.copy(this.kamleshBoss.position).add(new THREE.Vector3(0, 1.35, 0));
      _v3.project(this.camera);
      if (_v3.z < 1) {
        bossTargetScreen = {
          x: THREE.MathUtils.clamp((_v3.x * 0.5 + 0.5) * 100, 6, 94),
          y: THREE.MathUtils.clamp((-_v3.y * 0.5 + 0.5) * 100, 8, 92),
          visible: true,
        };
      }
    }

    const blips: MinimapBlip[] = [
      { x: this.playerPos.x, z: this.playerPos.z, kind: 'player' },
      { x: 11.3, z: -9.0, kind: 'elevator' },
      { x: -11.5, z: -0.9, kind: 'stairs' },
    ];
    if (this.playerFloor === 1) blips.push({ x: 0, z: 2.6, kind: 'reception' });

    this.enemies.forEach((en) => {
      if (!en.defeated && en.floor === this.playerFloor) {
        blips.push({ x: en.position.x, z: en.position.z, kind: en.isBoss ? 'boss' : 'enemy' });
      }
    });
    this.world.pickups.forEach((p) => {
      if (!p.collected && p.floor === this.playerFloor) {
        blips.push({ x: p.position.x, z: p.position.z, kind: 'pickup' });
      }
    });

    const nav = this.resolveNavigationTarget();
    blips.push({ x: nav.x, z: nav.z, kind: 'objective' });

    const route = this.computeCorridorPath(this.playerPos.x, this.playerPos.z, nav.x, nav.z);
    let routeLen = 0;
    for (let i = 0; i < route.length - 1; i++) {
      routeLen += Math.hypot(route[i + 1].x - route[i].x, route[i + 1].z - route[i].z);
    }
    const navDistanceMeters = Math.max(0, Math.round(routeLen));
    const steerPt = route[1] ?? { x: nav.x, z: nav.z };
    const dx = steerPt.x - this.playerPos.x;
    const dz = steerPt.z - this.playerPos.z;

    const camFwdX = -Math.sin(this.camYaw);
    const camFwdZ = -Math.cos(this.camYaw);
    const camRightX = Math.cos(this.camYaw);
    const camRightZ = -Math.sin(this.camYaw);
    const len = Math.hypot(dx, dz) || 1;
    const fwdDot = (dx / len) * camFwdX + (dz / len) * camFwdZ;
    const rightDot = (dx / len) * camRightX + (dz / len) * camRightZ;
    const navAngleDeg = Math.round((Math.atan2(rightDot, fwdDot) * 180) / Math.PI);

    let navDirectionText = 'Go Straight Ahead';
    if (navDistanceMeters <= 2) navDirectionText = 'Objective Here';
    else if (Math.abs(navAngleDeg) <= 22) navDirectionText = 'Go Straight Ahead';
    else if (navAngleDeg > 22 && navAngleDeg <= 65) navDirectionText = 'Bear Right';
    else if (navAngleDeg < -22 && navAngleDeg >= -65) navDirectionText = 'Bear Left';
    else if (navAngleDeg > 65 && navAngleDeg <= 135) navDirectionText = 'Turn Right';
    else if (navAngleDeg < -65 && navAngleDeg >= -135) navDirectionText = 'Turn Left';
    else navDirectionText = 'Behind You';

    if (this.settings.voiceNavigation && this.mode === 'playing' && !this.elevatorRide) {
      const voiceKey = `${this.missionIndex}:${this.stepIndex}:${this.playerFloor}:${navDirectionText}`;
      const nowMs = performance.now();
      if (voiceKey !== this.lastSpokenKey && nowMs - this.lastVoiceAt > 4800) {
        this.lastSpokenKey = voiceKey;
        this.lastVoiceAt = nowMs;
        this.speakGuidance(`${navDirectionText}, ${navDistanceMeters} meters to ${nav.hint}`);
      }
    }

    const hrs = Math.floor(this.timeHours);
    const mins = Math.floor((this.timeHours % 1) * 60);
    const floorHostilesRemaining = this.enemies.filter(
      (e) => !e.defeated && e.floor === this.playerFloor,
    ).length;

    const finisherReady = this.canExecuteBossFinisher();
    const grabReady =
      brawlActive &&
      this.grabCooldown <= 0 &&
      this.kamleshBoss.position.distanceTo(this.playerPos) <= 2.9;

    this.onHudUpdate({
      mode: this.mode,
      characterId: this.playerCharacterId,
      missionNumber: mission.number,
      missionTitle: mission.title,
      missionSubtitle: mission.subtitle,
      stepIndex: this.stepIndex,
      totalSteps: mission.steps.length,
      objectiveTitle: step.title,
      objectiveDescription: step.description,
      health: Math.round(this.health),
      maxHealth: this.maxHealth,
      stamina: Math.round(this.stamina),
      suspicion: Math.round(this.suspicion),
      ammoInMag: this.ammoInMag,
      magSize: this.magSize,
      ammoReserve: this.ammoReserve,
      isReloading: this.isReloading,
      isAiming: this.isAiming,
      isInCover: this.isInCover,
      isDodging: this.dodgeTimer > 0,
      isCrouching: this.isCrouching,
      isDetected: this.suspicion > 45,
      hitmarkerActive: this.hitmarkerTimer > 0,
      damageFlash: this.damageFlash,
      aimScreenX: this.aimScreenX,
      aimScreenY: this.aimScreenY,
      keycardLevel: this.keycardLevel,
      currentFloor: this.playerFloor,
      inVehicle: Boolean(this.activeVehicle),
      vehicleSpeedKmh: this.activeVehicle ? Math.round(Math.abs(this.activeVehicle.speed) * 4.2) : 0,
      nearbyPrompt,
      nearbySubPrompt,
      meleeCooldown: Number(this.meleeCooldown.toFixed(1)),
      dodgeCooldown: Number(this.dodgeCooldown.toFixed(1)),
      enemiesDefeated: this.enemiesDefeated,
      destructiblesBroken: this.destructiblesBroken,
      evidenceCollected: this.evidenceCollected,
      totalEvidence: 4,
      boss,
      elevatorRide: this.elevatorRide ? { ...this.elevatorRide } : null,
      endingId: this.endingId,
      timeOfDay: this.settings.timeOfDay,
      clockLabel: `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`,
      weather: this.settings.weather,
      playerX: this.playerPos.x,
      playerZ: this.playerPos.z,
      playerYaw: this.playerYaw,
      camYaw: this.camYaw,
      navDirectionText,
      navDistanceMeters,
      navAngleDeg,
      navLandmarkHint: nav.hint,
      minimapBlips: blips,
      activeCutscene: this.activeCutscene,
      cutsceneIndex: this.cutsceneIndex,
      activeChallenge: this.activeChallenge,
      toasts: this.toasts,
      score: this.score,
      isSoftwareRenderer: this.isSoftwareGl,
      viewMode: brawlActive ? 'tps' : this.settings.viewMode,
      activeWeapon: this.activeWeapon,
      weaponName: this.getActiveWeaponName(),
      rifleAmmoInMag: this.rifleAmmoInMag,
      rifleAmmoReserve: this.rifleAmmoReserve,
      pistolAmmoInMag: this.pistolAmmoInMag,
      pistolAmmoReserve: this.pistolAmmoReserve,
      crosshairSpread: Number(this.crosshairSpread.toFixed(2)),
      pointerLocked: this.pointerLocked,
      floorHostilesRemaining,
      killFeed: this.killFeed,
      meleeBrawlMode: brawlActive,
      meleeComboCount: this.meleeComboCount,
      meleeComboStep: this.meleeComboStep,
      isBlocking: this.isBlocking,
      counterWindowActive: this.evadeCounterBuffTimer > 0,
      isLockedOn: this.isLockedOn,
      finisherReady,
      grabReady,
      bossTargetScreen,
    });
  }

  public dispose(): void {
    this.disposed = true;
    this.exitCanvasPointerLock();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.sound.dispose();
    this.mats.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
