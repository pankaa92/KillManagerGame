export type GameMode =
  | 'menu'
  | 'playing'
  | 'cutscene'
  | 'challenge'
  | 'paused'
  | 'elevator'
  | 'victory'
  | 'busted';

export type PlayableCharacterId = 'supriti';

export type TimeOfDay = 'morning' | 'noon' | 'sunset' | 'night';

export type WeatherType = 'clear' | 'drizzle' | 'rain';

export type GraphicsQuality = 'ultra' | 'high' | 'balanced';

export interface RenderFeatureFlags {
  proceduralNoise: boolean;
  normalMaps: boolean;
  roughnessMap: boolean;
  ambientOcclusion: boolean;
  hdri: boolean;
  softShadows: boolean;
  planarReflection: boolean;
  subsurfaceScattering: boolean;
  particles: boolean;
  volumetricLight: boolean;
  motionBlur: boolean;
  colorGrade: boolean;
}

export const RENDER_FEATURE_PRESETS: Record<GraphicsQuality, RenderFeatureFlags> = {
  balanced: {
    proceduralNoise: true,
    normalMaps: true,
    roughnessMap: true,
    ambientOcclusion: false,
    hdri: true,
    softShadows: false,
    planarReflection: false,
    subsurfaceScattering: false,
    particles: true,
    volumetricLight: false,
    motionBlur: false,
    colorGrade: false,
  },
  high: {
    proceduralNoise: true,
    normalMaps: true,
    roughnessMap: true,
    ambientOcclusion: true,
    hdri: true,
    softShadows: true,
    planarReflection: false,
    subsurfaceScattering: true,
    particles: true,
    volumetricLight: true,
    motionBlur: false,
    colorGrade: true,
  },
  ultra: {
    proceduralNoise: true,
    normalMaps: true,
    roughnessMap: true,
    ambientOcclusion: true,
    hdri: true,
    softShadows: true,
    planarReflection: true,
    subsurfaceScattering: true,
    particles: true,
    volumetricLight: true,
    motionBlur: true,
    colorGrade: true,
  },
};

export type ProjectorSlideMode = 'corporate' | 'memes' | 'exposed';

export type ActiveChallengeType = 'm3_vault_decrypt' | 'm4_syndicate_choice' | 'm5_ending_choice';

export type StoryEndingId = 'justice' | 'takeover' | 'ghost';

export type WeaponSlotId = 'rifle' | 'pistol' | 'knife';

export type CameraViewMode = 'fps' | 'tps';

export interface KillFeedEntry {
  id: number;
  killer: string;
  weapon: string;
  victim: string;
  headshot: boolean;
}

export interface GameSettings {
  viewMode: CameraViewMode;
  cameraDistance: number;
  graphicsQuality: GraphicsQuality;
  renderFeatures: RenderFeatureFlags;
  weather: WeatherType;
  timeOfDay: TimeOfDay;
  autoCycleTime: boolean;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  mouseSensitivity: number;
  navAssistance: boolean;
  largeMarkers: boolean;
  highContrastSigns: boolean;
  voiceNavigation: boolean;
}

export interface CutsceneLine {
  speaker: string;
  role: string;
  text: string;
  cameraPreset:
    | 'hero'
    | 'kamlesh'
    | 'vikram'
    | 'bunty'
    | 'ceo'
    | 'guard'
    | 'wide_office'
    | 'boardroom'
    | 'rooftop_orbit'
    | 'city_hero'
    | 'parking_infil'
    | 'exec_confrontation'
    | 'exec_takedown'
    | 'exec_exhausted';
  mood?: 'determined' | 'angry' | 'excited' | 'alert' | 'triumph' | 'nervous' | 'exhausted';
}

export interface MissionStep {
  id: string;
  title: string;
  description: string;
  targetInteractId?: string;
  targetFloor?: number;
  targetZone?: { x: number; z: number; floor: number; radius: number };
  requiresClearFloor?: number;
}

export interface MissionDefinition {
  number: number;
  title: string;
  subtitle: string;
  environmentLabel: string;
  steps: MissionStep[];
}

export interface MinimapBlip {
  x: number;
  z: number;
  kind:
    | 'player'
    | 'objective'
    | 'enemy'
    | 'boss'
    | 'pickup'
    | 'vehicle'
    | 'elevator'
    | 'stairs'
    | 'reception';
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'combat' | 'warning' | 'success';
}

export interface BossHudInfo {
  name: string;
  title: string;
  hp: number;
  maxHp: number;
  phase: number;
  stamina?: number;
  maxStamina?: number;
  postureState?: 'aggressive' | 'blocking' | 'dodging' | 'staggered' | 'enraged' | 'recovering';
  telegraphText?: string | null;
  envDamagePct?: number;
}

export interface ElevatorRideHud {
  fromFloor: number;
  toFloor: number;
  currentDisplayFloor: number;
}

export interface HUDState {
  mode: GameMode;
  characterId: PlayableCharacterId;
  missionNumber: number;
  missionTitle: string;
  missionSubtitle: string;
  stepIndex: number;
  totalSteps: number;
  objectiveTitle: string;
  objectiveDescription: string;
  health: number;
  maxHealth: number;
  stamina: number;
  suspicion: number;
  ammoInMag: number;
  magSize: number;
  ammoReserve: number;
  isReloading: boolean;
  isAiming: boolean;
  isInCover: boolean;
  isDodging: boolean;
  isCrouching: boolean;
  isDetected: boolean;
  hitmarkerActive: boolean;
  damageFlash: number;
  aimScreenX: number;
  aimScreenY: number;
  keycardLevel: number;
  currentFloor: number;
  inVehicle: boolean;
  vehicleSpeedKmh: number;
  nearbyPrompt: string | null;
  nearbySubPrompt: string | null;
  meleeCooldown: number;
  dodgeCooldown: number;
  enemiesDefeated: number;
  destructiblesBroken: number;
  evidenceCollected: number;
  totalEvidence: number;
  boss: BossHudInfo | null;
  elevatorRide: ElevatorRideHud | null;
  endingId: StoryEndingId | null;
  timeOfDay: TimeOfDay;
  clockLabel: string;
  weather: WeatherType;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  camYaw: number;
  navDirectionText: string;
  navDistanceMeters: number;
  navAngleDeg: number;
  navLandmarkHint: string;
  minimapBlips: MinimapBlip[];
  activeCutscene: CutsceneLine[] | null;
  cutsceneIndex: number;
  activeChallenge: ActiveChallengeType | null;
  toasts: ToastMessage[];
  score: number;
  isSoftwareRenderer: boolean;
  viewMode: CameraViewMode;
  activeWeapon: WeaponSlotId;
  weaponName: string;
  rifleAmmoInMag: number;
  rifleAmmoReserve: number;
  pistolAmmoInMag: number;
  pistolAmmoReserve: number;
  crosshairSpread: number;
  pointerLocked: boolean;
  floorHostilesRemaining: number;
  killFeed: KillFeedEntry[];
  meleeBrawlMode?: boolean;
  meleeComboCount?: number;
  meleeComboStep?: number;
  isBlocking?: boolean;
  counterWindowActive?: boolean;
  isLockedOn?: boolean;
  finisherReady?: boolean;
  grabReady?: boolean;
  bossTargetScreen?: { x: number; y: number; visible: boolean } | null;
}

export const MISSIONS: MissionDefinition[] = [
  {
    number: 1,
    title: 'SHADOW INFILTRATION',
    subtitle: 'Breach ApexCore from B1 Underground Parking and secure Level-1 Elevator Clearance.',
    environmentLabel: 'Night · B1 Parking & Grand Atrium (Floor 1)',
    steps: [
      {
        id: 'm1_keycard',
        title: 'Acquire Level-1 Access Card in B1 Parking',
        description:
          'Take cover [C] behind concrete pillars, neutralize or evade B1 sentries, and grab the Level-1 Keycard [E].',
        targetInteractId: 'keycard_l1',
        targetFloor: 0,
      },
      {
        id: 'm1_lobby',
        title: 'Ascend to Floor 1 Grand Reception',
        description:
          'Ride the B1 East Elevator or climb the West Ramp to Floor 1 Grand Lobby and breach the Security Terminal [E].',
        targetInteractId: 'lobby_terminal',
        targetFloor: 1,
      },
    ],
  },
  {
    number: 2,
    title: 'HOSTILE TAKEOVER',
    subtitle: 'Fight through Open Office Floor 5 and seize Level-2 Security Clearance on Floor 10.',
    environmentLabel: 'Night · Floors 5 & 10 Corporate Combat Zones',
    steps: [
      {
        id: 'm2_f5_clear',
        title: 'Clear Floor 5 Tactical Patrols',
        description:
          'Take the Elevator to Floor 5. Use cover [C], dodge [Space], and shatter glass/crates to neutralize hostile mercenaries.',
        targetZone: { x: -1.5, z: -2.0, floor: 5, radius: 5.0 },
        targetFloor: 5,
        requiresClearFloor: 5,
      },
      {
        id: 'm2_f10_card',
        title: 'Claim Level-2 Keycard on Floor 10',
        description:
          'Ascend to Floor 10 Meeting Wing, defeat Kamlesh’s Enforcers, and grab the Level-2 Security Card [E].',
        targetInteractId: 'keycard_l2',
        targetFloor: 10,
      },
    ],
  },
  {
    number: 3,
    title: 'DATA BREACH',
    subtitle: 'Infiltrate the 15th-Floor High-Security Server Vault and defeat Commander Vikram.',
    environmentLabel: 'Midnight Storm · Floor 15 Blue Server Vault',
    steps: [
      {
        id: 'm3_vikram',
        title: 'Defeat Security Commander Vikram',
        description:
          'Take the Elevator to Floor 15. Use server pillars for cover and defeat Commander Vikram’s armored squad.',
        targetZone: { x: -2.0, z: -4.0, floor: 15, radius: 5.5 },
        targetFloor: 15,
        requiresClearFloor: 15,
      },
      {
        id: 'm3_vault',
        title: 'Decrypt Server Vault & Claim Master Keycard',
        description:
          'Interact with the glowing Blue Server Core [E] to extract Kamlesh’s criminal ledger and unlock Floor 19–20.',
        targetInteractId: 'f15_server_core',
        targetFloor: 15,
      },
    ],
  },
  {
    number: 4,
    title: 'THE INNER SANCTUM',
    subtitle: 'Storm Mr. Kamlesh’s 19th-Floor Executive Suite and crack his Syndicate Vault.',
    environmentLabel: 'Pre-Dawn · Floor 19 Executive Floor',
    steps: [
      {
        id: 'm4_breach',
        title: 'Eliminate Executive Guards on Floor 19',
        description:
          'Ride the Elevator to Floor 19 and defeat Mr. Kamlesh’s elite bodyguards protecting the Executive Suite.',
        targetZone: { x: -4.0, z: -5.5, floor: 19, radius: 5.0 },
        targetFloor: 19,
        requiresClearFloor: 19,
      },
      {
        id: 'm4_safe',
        title: 'Crack Kamlesh’s Vault & Decide the Evidence Fate',
        description:
          'Access Mr. Kamlesh’s Executive Terminal [E] to expose the syndicate and choose your tactical path.',
        targetInteractId: 'kamlesh_vault_terminal',
        targetFloor: 19,
      },
    ],
  },
  {
    number: 5,
    title: 'KILL YOUR MANAGER',
    subtitle: 'Face Mr. Kamlesh inside his Floor 19 Executive Office in a brutal hand-to-hand showdown.',
    environmentLabel: 'Storm Night · Floor 19 Executive Office',
    steps: [
      {
        id: 'm5_kamlesh_boss',
        title: 'Defeat Mr. Kamlesh in the Executive Office',
        description:
          'Hand-to-hand duel on Floor 19! Chain punches [LMB], Heavy strikes [F], Block & Counter [RMB/C], Dodge [Space], Grab/Slam [G], Lock-On [R], Finisher [E]!',
        targetZone: { x: -1.5, z: -2.0, floor: 19, radius: 11.5 },
        targetFloor: 19,
        requiresClearFloor: 19,
      },
      {
        id: 'm5_ending',
        title: 'Decide ApexCore’s Final Fate',
        description:
          'Mr. Kamlesh is defeated inside his shattered office. Seal ApexCore’s fate and witness the ending.',
        targetInteractId: 'kamlesh_vault_terminal',
        targetFloor: 19,
      },
    ],
  },
];
