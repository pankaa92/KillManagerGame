import * as THREE from 'three';
import { buildSupritiRig } from './supritiRig';

export type CharacterArchetype =
  | 'supriti'
  | 'kamlesh'
  | 'vikram'
  | 'enforcer'
  | 'guard'
  | 'ceo'
  | 'bunty'
  | 'employee_a'
  | 'employee_b';

export type CharacterAnimState =
  | 'idle'
  | 'combat_stance'
  | 'walk'
  | 'run'
  | 'crouch_idle'
  | 'crouch_walk'
  | 'cover_crouch'
  | 'aim_idle'
  | 'aim_walk'
  | 'shoot'
  | 'dodge_roll'
  | 'melee'
  | 'punch_left'
  | 'punch_right'
  | 'punch_heavy'
  | 'block'
  | 'parry_counter'
  | 'grab_slam'
  | 'staggered'
  | 'finisher_execute'
  | 'finisher_receive'
  | 'exhausted'
  | 'boss_rush'
  | 'hit_react'
  | 'downed'
  | 'talk'
  | 'angry'
  | 'cheer'
  | 'sit';

export interface CharacterRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  jaw: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  // Optional articulated sub-joints & expressive parts (used by Supriti AAA rig)
  leftForearm?: THREE.Group;
  rightForearm?: THREE.Group;
  leftHand?: THREE.Group;
  rightHand?: THREE.Group;
  leftFingers?: THREE.Group;
  rightFingers?: THREE.Group;
  leftShin?: THREE.Group;
  rightShin?: THREE.Group;
  leftFoot?: THREE.Group;
  rightFoot?: THREE.Group;
  leftLid?: THREE.Mesh;
  rightLid?: THREE.Mesh;
  ponytailGroup?: THREE.Group;
  blinkTimer?: number;
  muzzlePoint?: THREE.Object3D;
  weaponGroup?: THREE.Object3D;
  visionCone?: THREE.Mesh;
  alertRing?: THREE.Mesh;
  animTime: number;
}

const SKIN_TONES: Record<CharacterArchetype, number> = {
  supriti: 0xd89f78,
  kamlesh: 0xd29770,
  vikram: 0xb97c56,
  enforcer: 0xc2855f,
  guard: 0xb77d58,
  ceo: 0xd8a37c,
  bunty: 0xd59b74,
  employee_a: 0xe2b696,
  employee_b: 0xc88f6a,
};

interface ArchetypeMaterialSet {
  skinMat: THREE.MeshStandardMaterial;
  hairMat: THREE.MeshStandardMaterial;
  topMat: THREE.MeshStandardMaterial;
  innerShirtMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
  shoeMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshPhysicalMaterial;
  browMat: THREE.MeshStandardMaterial;
  glowMat: THREE.MeshStandardMaterial;
  visorMat?: THREE.MeshStandardMaterial;
}

const archetypeMatCache = new Map<CharacterArchetype, ArchetypeMaterialSet>();
let sharedCharacterCommon:
  | {
      shadowDiscMat: THREE.MeshBasicMaterial;
      eyeWhiteMat: THREE.MeshStandardMaterial;
      pupilMat: THREE.MeshStandardMaterial;
      jawMat: THREE.MeshStandardMaterial;
      gunMat: THREE.MeshStandardMaterial;
      coneMat: THREE.MeshBasicMaterial;
      alertRingMat: THREE.MeshBasicMaterial;
      shadowGeoStd: THREE.CircleGeometry;
      shadowGeoBoss: THREE.CircleGeometry;
      coneGeo: THREE.CircleGeometry;
      ringGeo: THREE.RingGeometry;
      handGeo: THREE.SphereGeometry;
      neckGeo: THREE.CylinderGeometry;
      craniumGeo: THREE.SphereGeometry;
      eyeGeo: THREE.SphereGeometry;
      pupilGeo: THREE.SphereGeometry;
      browGeo: THREE.BoxGeometry;
      jawGeo: THREE.BoxGeometry;
      shoeGeo: THREE.BoxGeometry;
    }
  | null = null;

function getSharedCharacterCommon() {
  if (sharedCharacterCommon) return sharedCharacterCommon;
  sharedCharacterCommon = {
    shadowDiscMat: new THREE.MeshBasicMaterial({
      color: 0x05070a,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }),
    eyeWhiteMat: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2 }),
    pupilMat: new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.1 }),
    jawMat: new THREE.MeshStandardMaterial({ color: 0x7f3a36, roughness: 0.6 }),
    gunMat: new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.25 }),
    coneMat: new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    alertRingMat: new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    shadowGeoStd: new THREE.CircleGeometry(0.42, 16),
    shadowGeoBoss: new THREE.CircleGeometry(0.52, 16),
    coneGeo: new THREE.CircleGeometry(7.8, 20, -Math.PI / 4, Math.PI / 2),
    ringGeo: new THREE.RingGeometry(0.55, 0.7, 20),
    handGeo: new THREE.SphereGeometry(0.048, 8, 8),
    neckGeo: new THREE.CylinderGeometry(0.058, 0.068, 0.11, 8),
    craniumGeo: new THREE.SphereGeometry(0.138, 14, 12),
    eyeGeo: new THREE.SphereGeometry(0.022, 6, 6),
    pupilGeo: new THREE.SphereGeometry(0.012, 6, 6),
    browGeo: new THREE.BoxGeometry(0.046, 0.013, 0.015),
    jawGeo: new THREE.BoxGeometry(0.055, 0.016, 0.02),
    shoeGeo: new THREE.BoxGeometry(0.115, 0.085, 0.23),
  };
  return sharedCharacterCommon;
}

function getArchetypeMaterials(archetype: CharacterArchetype): ArchetypeMaterialSet {
  const existing = archetypeMatCache.get(archetype);
  if (existing) return existing;

  const hairColor =
    archetype === 'kamlesh'
      ? 0x3b3f47
      : archetype === 'ceo'
        ? 0x9ca3af
        : archetype === 'vikram'
          ? 0x111827
          : 0x171412;

  const palette = getOutfitPalette(archetype);
  const isHostile =
    archetype === 'kamlesh' ||
    archetype === 'vikram' ||
    archetype === 'guard' ||
    archetype === 'enforcer';

  const set: ArchetypeMaterialSet = {
    skinMat: new THREE.MeshStandardMaterial({
      color: SKIN_TONES[archetype],
      roughness: 0.52,
      metalness: 0.03,
    }),
    hairMat: new THREE.MeshStandardMaterial({
      color: hairColor,
      roughness: 0.68,
      metalness: 0.05,
    }),
    topMat: new THREE.MeshStandardMaterial({
      color: palette.top,
      roughness: 0.68,
      metalness: archetype === 'enforcer' || archetype === 'vikram' ? 0.25 : 0.08,
    }),
    innerShirtMat: new THREE.MeshStandardMaterial({
      color: palette.shirt,
      roughness: 0.7,
      metalness: 0.03,
    }),
    pantsMat: new THREE.MeshStandardMaterial({
      color: palette.pants,
      roughness: 0.82,
      metalness: 0.04,
    }),
    shoeMat: new THREE.MeshStandardMaterial({
      color: palette.shoes,
      roughness: 0.32,
      metalness: 0.16,
    }),
    accentMat: new THREE.MeshPhysicalMaterial({
      color: palette.accent,
      roughness: 0.26,
      metalness: 0.72,
    }),
    browMat: new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.8 }),
    glowMat: new THREE.MeshStandardMaterial({
      color: isHostile ? 0xef4444 : 0x38bdf8,
      emissive: new THREE.Color(isHostile ? '#ef4444' : '#38bdf8'),
      emissiveIntensity: 1.5,
    }),
    visorMat:
      archetype === 'guard' || archetype === 'enforcer'
        ? new THREE.MeshStandardMaterial({
            color: archetype === 'enforcer' ? 0xef4444 : 0x38bdf8,
            emissive: new THREE.Color(archetype === 'enforcer' ? '#ef4444' : '#38bdf8'),
            emissiveIntensity: 0.7,
          })
        : undefined,
  };

  archetypeMatCache.set(archetype, set);
  return set;
}

export function createCharacterRig(
  archetype: CharacterArchetype,
  options?: { withVisionCone?: boolean; withWeapon?: boolean },
): CharacterRig {
  if (archetype === 'supriti') {
    return buildSupritiRig(options);
  }

  const root = new THREE.Group();
  const common = getSharedCharacterCommon();
  const mats = getArchetypeMaterials(archetype);

  // Ground contact shadow disc
  const shadowDisc = new THREE.Mesh(
    archetype === 'kamlesh' || archetype === 'vikram' ? common.shadowGeoBoss : common.shadowGeoStd,
    common.shadowDiscMat,
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  const { skinMat, hairMat, topMat, innerShirtMat, pantsMat, shoeMat, accentMat, browMat, glowMat } = mats;

  const isKamlesh = archetype === 'kamlesh';
  const isVikram = archetype === 'vikram';
  const isCeo = archetype === 'ceo';
  const isGuard = archetype === 'guard' || archetype === 'enforcer';
  const isFemale = archetype === 'employee_a';

  const bodyScaleW = isKamlesh ? 1.16 : isVikram ? 1.2 : isGuard ? 1.08 : isFemale ? 0.92 : 1.0;
  const heightScale = isKamlesh || isVikram || isCeo ? 1.05 : isGuard ? 1.03 : isFemale ? 0.98 : 1.0;

  const hips = new THREE.Group();
  hips.position.y = 0.9 * heightScale;
  root.add(hips);

  const pelvisMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.32 * bodyScaleW, 0.16, 0.21),
    pantsMat,
  );
  pelvisMesh.castShadow = true;
  hips.add(pelvisMesh);

  const beltMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.34 * bodyScaleW, 0.05, 0.225),
    shoeMat,
  );
  beltMesh.position.y = 0.06;
  hips.add(beltMesh);

  const buckleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, 0.022), accentMat);
  buckleMesh.position.set(0, 0.06, 0.114);
  hips.add(buckleMesh);

  const thighGeo = new THREE.CapsuleGeometry(0.072 * bodyScaleW, 0.3, 4, 8);
  const shinGeo = new THREE.CapsuleGeometry(0.058 * bodyScaleW, 0.3, 4, 8);
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.1 * bodyScaleW, -0.04, 0);

    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    legGroup.add(thigh);

    const shin = new THREE.Mesh(shinGeo, pantsMat);
    shin.position.y = -0.55;
    shin.castShadow = true;
    legGroup.add(shin);

    const shoe = new THREE.Mesh(common.shoeGeo, shoeMat);
    shoe.position.set(0, -0.82, 0.04);
    shoe.castShadow = true;
    legGroup.add(shoe);

    return legGroup;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  hips.add(leftLeg, rightLeg);

  const torso = new THREE.Group();
  torso.position.y = 0.08;
  hips.add(torso);

  const chestW = (isFemale ? 0.33 : 0.38) * bodyScaleW;
  const chest = new THREE.Mesh(new THREE.BoxGeometry(chestW, 0.48 * heightScale, 0.23), topMat);
  chest.position.y = 0.24 * heightScale;
  chest.castShadow = true;
  torso.add(chest);

  const shirtFront = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.34 * heightScale, 0.025),
    innerShirtMat,
  );
  shirtFront.position.set(0, 0.28 * heightScale, 0.112);
  torso.add(shirtFront);

  // Tactical armor plates for Enforcers, Vikram & Boss Kamlesh
  if (archetype === 'enforcer' || isVikram || isKamlesh) {
    const chestPlate = new THREE.Mesh(
      new THREE.BoxGeometry(chestW * 0.86, 0.32 * heightScale, 0.255),
      accentMat,
    );
    chestPlate.position.set(0, 0.26 * heightScale, 0);
    torso.add(chestPlate);
  }

  let muzzlePoint: THREE.Object3D | undefined;
  let weaponGroupRef: THREE.Object3D | undefined;
  const sleeveGeo = new THREE.CapsuleGeometry(0.056, 0.24, 4, 8);
  const forearmGeo = new THREE.CapsuleGeometry(0.045, 0.22, 4, 8);

  const buildArm = (side: -1 | 1): THREE.Group => {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * (chestW * 0.5 + 0.06), 0.44 * heightScale, 0);

    const sleeve = new THREE.Mesh(sleeveGeo, topMat);
    sleeve.position.y = -0.14;
    sleeve.castShadow = true;
    armGroup.add(sleeve);

    const forearm = new THREE.Mesh(forearmGeo, topMat);
    forearm.position.y = -0.37;
    forearm.castShadow = true;
    armGroup.add(forearm);

    const hand = new THREE.Mesh(common.handGeo, skinMat);
    hand.position.y = -0.52;
    armGroup.add(hand);

    // Tactical Pulse Sidearm / Rifle mounted cleanly on right hand when armed
    if (options?.withWeapon && side === 1) {
      const weaponGroup = new THREE.Group();
      weaponGroup.position.set(0, -0.53, 0.08);
      weaponGroup.rotation.x = Math.PI / 2;

      const barrelLen = isVikram || isKamlesh ? 0.42 : 0.28;
      const slide = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.065, barrelLen), common.gunMat);
      slide.position.z = barrelLen * 0.45;
      weaponGroup.add(slide);

      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.11, 0.055), common.gunMat);
      grip.position.set(0, -0.06, 0.02);
      grip.rotation.x = 0.2;
      weaponGroup.add(grip);

      const glowStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.056, 0.014, barrelLen * 0.6),
        glowMat,
      );
      glowStrip.position.set(0, 0.02, barrelLen * 0.45);
      weaponGroup.add(glowStrip);

      const tip = new THREE.Object3D();
      tip.position.set(0, 0.01, barrelLen + 0.04);
      weaponGroup.add(tip);
      muzzlePoint = tip;
      weaponGroupRef = weaponGroup;

      armGroup.add(weaponGroup);
    }

    return armGroup;
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  torso.add(leftArm, rightArm);

  const neck = new THREE.Mesh(common.neckGeo, skinMat);
  neck.position.y = 0.51 * heightScale;
  torso.add(neck);

  const head = new THREE.Group();
  head.position.y = 0.65 * heightScale;
  torso.add(head);

  const cranium = new THREE.Mesh(common.craniumGeo, skinMat);
  cranium.scale.set(0.94, 1.08, 0.98);
  cranium.castShadow = true;
  head.add(cranium);

  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(common.eyeGeo, common.eyeWhiteMat);
    eye.position.set(side * 0.048, 0.02, 0.122);
    head.add(eye);
    const pupil = new THREE.Mesh(common.pupilGeo, common.pupilMat);
    pupil.position.set(side * 0.048, 0.02, 0.138);
    head.add(pupil);
  });

  const leftBrow = new THREE.Mesh(common.browGeo, browMat);
  leftBrow.position.set(-0.048, 0.05, 0.132);
  const rightBrow = new THREE.Mesh(common.browGeo, browMat);
  rightBrow.position.set(0.048, 0.05, 0.132);
  if (isKamlesh || isVikram) {
    leftBrow.rotation.z = -0.34;
    rightBrow.rotation.z = 0.34;
  }
  head.add(leftBrow, rightBrow);

  const jaw = new THREE.Mesh(common.jawGeo, common.jawMat);
  jaw.position.set(0, -0.052, 0.126);
  head.add(jaw);

  if (isGuard) {
    const capCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.144, 0.09, 12), topMat);
    capCrown.position.y = 0.09;
    head.add(capCrown);
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.19, 0.045, 0.05),
      mats.visorMat!,
    );
    visor.position.set(0, 0.02, 0.14);
    head.add(visor);
  } else if (archetype === 'employee_a') {
    const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.146, 12, 10), hairMat);
    hairTop.position.set(0, 0.03, -0.015);
    head.add(hairTop);
    // Sleek tied ponytail for action protagonist silhouette
    const ponytail = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.22, 4, 8), hairMat);
    ponytail.position.set(0, -0.04, -0.15);
    ponytail.rotation.x = 0.38;
    head.add(ponytail);
  } else if (isKamlesh || isCeo || isVikram) {
    const hairSlick = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.24), hairMat);
    hairSlick.position.set(0, 0.11, -0.01);
    head.add(hairSlick);
    const stache = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.017, 0.022), hairMat);
    stache.position.set(0, -0.026, 0.132);
    head.add(stache);
  } else {
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.142, 10, 8), hairMat);
    hairCap.position.set(0, 0.045, -0.01);
    hairCap.scale.set(1, 0.85, 1.02);
    head.add(hairCap);
  }

  let visionCone: THREE.Mesh | undefined;
  let alertRing: THREE.Mesh | undefined;
  if (options?.withVisionCone) {
    visionCone = new THREE.Mesh(common.coneGeo, common.coneMat);
    visionCone.rotation.x = -Math.PI / 2;
    visionCone.rotation.z = Math.PI / 2;
    visionCone.position.y = 0.04;
    root.add(visionCone);

    alertRing = new THREE.Mesh(common.ringGeo, common.alertRingMat);
    alertRing.rotation.x = -Math.PI / 2;
    alertRing.position.y = 0.05;
    alertRing.visible = false;
    root.add(alertRing);
  }

  return {
    root,
    hips,
    torso,
    head,
    jaw,
    leftBrow,
    rightBrow,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    muzzlePoint,
    weaponGroup: weaponGroupRef,
    visionCone,
    alertRing,
    animTime: Math.random() * 6,
  };
}

function getOutfitPalette(archetype: CharacterArchetype) {
  switch (archetype) {
    case 'supriti':
      // Action-thriller tailored obsidian jacket, crimson top & tactical belt
      return { top: 0x181c24, shirt: 0xdc2626, pants: 0x0f172a, shoes: 0x09090b, accent: 0x38bdf8 };
    case 'kamlesh':
      // Corrupt Boss: Armored tailored charcoal-gold executive suit & crimson tie
      return { top: 0x0b0d14, shirt: 0xf8fafc, pants: 0x07090e, shoes: 0x050507, accent: 0xd97706 };
    case 'vikram':
      // Floor 15 Security Commander: Heavy tactical navy armor & crimson visor
      return { top: 0x1e293b, shirt: 0x0f172a, pants: 0x0f172a, shoes: 0x09090b, accent: 0xef4444 };
    case 'enforcer':
      return { top: 0x27272a, shirt: 0x18181b, pants: 0x111827, shoes: 0x09090b, accent: 0xdc2626 };
    case 'guard':
      return { top: 0x172554, shirt: 0x60a5fa, pants: 0x0f172a, shoes: 0x09090b, accent: 0x38bdf8 };
    case 'ceo':
      return { top: 0x1e293b, shirt: 0xffffff, pants: 0x0f172a, shoes: 0x09090b, accent: 0xf59e0b };
    case 'bunty':
      return { top: 0xd97706, shirt: 0xfef3c7, pants: 0x1e3a5f, shoes: 0x27272a, accent: 0xf43f5e };
    case 'employee_a':
      return { top: 0x6d28d9, shirt: 0xf5f3ff, pants: 0x1e293b, shoes: 0x27272a, accent: 0xa78bfa };
    case 'employee_b':
    default:
      return { top: 0x475569, shirt: 0xe2e8f0, pants: 0x0f172a, shoes: 0x18181b, accent: 0x38bdf8 };
  }
}

export function updateCharacterAnimation(
  rig: CharacterRig,
  state: CharacterAnimState,
  dt: number,
  mood?: 'determined' | 'angry' | 'excited' | 'alert' | 'triumph' | 'nervous' | 'exhausted',
): void {
  const speedMul =
    state === 'run' || state === 'dodge_roll' || state === 'boss_rush'
      ? 12
      : state === 'walk' || state === 'crouch_walk' || state === 'aim_walk'
        ? 7.0
        : state === 'shoot' ||
            state === 'melee' ||
            state === 'punch_left' ||
            state === 'punch_right' ||
            state === 'punch_heavy' ||
            state === 'parry_counter' ||
            state === 'grab_slam' ||
            state === 'finisher_execute'
          ? 15
          : state === 'exhausted'
            ? 3.2
            : 2.4;
  rig.animTime += dt * speedMul;
  const t = rig.animTime;

  const damp = (cur: number, target: number, lambda = 14) =>
    THREE.MathUtils.damp(cur, target, lambda, dt);

  // Expressive brow, eyelid & blinking driving
  const browTarget =
    mood === 'angry' || state === 'angry' || state === 'boss_rush' || state === 'punch_heavy'
      ? -0.36
      : mood === 'exhausted' || state === 'exhausted' || state === 'staggered'
        ? 0.22
        : mood === 'nervous'
          ? 0.28
          : mood === 'determined' || mood === 'alert' || state === 'combat_stance'
            ? -0.2
            : -0.08;
  rig.leftBrow.rotation.z = damp(rig.leftBrow.rotation.z, browTarget, 10);
  rig.rightBrow.rotation.z = damp(rig.rightBrow.rotation.z, -browTarget, 10);

  // Natural periodic eye blinking + emotional eyelid aperture (for Supriti AAA rig)
  if (rig.leftLid && rig.rightLid) {
    rig.blinkTimer = (rig.blinkTimer ?? 2.5) - dt;
    let isBlinking = false;
    if (rig.blinkTimer <= 0) {
      if (rig.blinkTimer > -0.12) {
        isBlinking = true;
      } else {
        rig.blinkTimer = 2.6 + ((rig.animTime * 1.37) % 2.4);
      }
    }
    const baseLid =
      state === 'downed' || state === 'finisher_receive'
        ? 0.06
        : isBlinking
          ? 0.06
          : mood === 'exhausted' || state === 'exhausted' || state === 'staggered'
            ? -0.30
            : mood === 'angry' ||
                mood === 'determined' ||
                state === 'punch_heavy' ||
                state === 'combat_stance'
              ? -0.46
              : mood === 'nervous' || mood === 'alert'
                ? -0.68
                : -0.58;
    const lidLambda = isBlinking ? 36 : 12;
    rig.leftLid.rotation.x = damp(rig.leftLid.rotation.x, baseLid, lidLambda);
    rig.rightLid.rotation.x = damp(rig.rightLid.rotation.x, baseLid, lidLambda);
  }

  // Secondary ponytail hair swing & finger curl targets
  const setArticulated = (
    lf: number,
    rf: number,
    ls: number,
    rs: number,
    lFoot = 0,
    rFoot = 0,
    fistCurl = -0.12,
    tailX = 0.08,
    tailZ = 0,
    lambda = 14,
  ) => {
    if (rig.leftForearm) rig.leftForearm.rotation.x = damp(rig.leftForearm.rotation.x, lf, lambda);
    if (rig.rightForearm) rig.rightForearm.rotation.x = damp(rig.rightForearm.rotation.x, rf, lambda);
    if (rig.leftShin) rig.leftShin.rotation.x = damp(rig.leftShin.rotation.x, ls, lambda);
    if (rig.rightShin) rig.rightShin.rotation.x = damp(rig.rightShin.rotation.x, rs, lambda);
    if (rig.leftFoot) rig.leftFoot.rotation.x = damp(rig.leftFoot.rotation.x, lFoot, lambda);
    if (rig.rightFoot) rig.rightFoot.rotation.x = damp(rig.rightFoot.rotation.x, rFoot, lambda);
    if (rig.leftFingers) rig.leftFingers.rotation.x = damp(rig.leftFingers.rotation.x, fistCurl, lambda);
    if (rig.rightFingers) rig.rightFingers.rotation.x = damp(rig.rightFingers.rotation.x, fistCurl, lambda);
    if (rig.ponytailGroup) {
      rig.ponytailGroup.rotation.x = damp(rig.ponytailGroup.rotation.x, tailX, 10);
      rig.ponytailGroup.rotation.z = damp(rig.ponytailGroup.rotation.z, tailZ, 10);
    }
  };

  if (state !== 'dodge_roll' && state !== 'downed' && state !== 'finisher_receive') {
    rig.hips.rotation.x = damp(rig.hips.rotation.x, 0, 16);
    rig.hips.rotation.z = damp(rig.hips.rotation.z, 0, 16);
  }

  if (state === 'downed') {
    rig.hips.position.y = damp(rig.hips.position.y, 0.22, 10);
    rig.hips.rotation.x = damp(rig.hips.rotation.x, -Math.PI / 2, 10);
    rig.leftArm.rotation.z = damp(rig.leftArm.rotation.z, -0.5);
    rig.rightArm.rotation.z = damp(rig.rightArm.rotation.z, 0.5);
    rig.jaw.scale.y = damp(rig.jaw.scale.y, 1.0);
    setArticulated(-0.2, -0.2, 0.15, 0.15, 0.3, 0.3, -0.05, -0.35, 0, 10);
    return;
  }

  if (state === 'dodge_roll') {
    rig.hips.position.y = damp(rig.hips.position.y, 0.52, 16);
    rig.hips.rotation.x += dt * 13.5;
    rig.torso.rotation.x = damp(rig.torso.rotation.x, 0.65, 16);
    rig.leftLeg.rotation.x = damp(rig.leftLeg.rotation.x, -0.9, 16);
    rig.rightLeg.rotation.x = damp(rig.rightLeg.rotation.x, -0.9, 16);
    rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, -1.1, 16);
    rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, -1.1, 16);
    setArticulated(-1.35, -1.35, 1.4, 1.4, 0.2, 0.2, -0.9, 0.55, 0, 16);
    return;
  }

  if (state === 'punch_left') {
    rig.hips.position.y = damp(rig.hips.position.y, 0.85, 18);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, 0.24, 18);
    rig.torso.rotation.y = damp(rig.torso.rotation.y, -0.58, 22);
    rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, -1.68, 26);
    rig.leftArm.rotation.z = damp(rig.leftArm.rotation.z, 0.14, 18);
    rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, -0.82, 20);
    rig.rightArm.rotation.z = damp(rig.rightArm.rotation.z, -0.24, 18);
    rig.leftLeg.rotation.x = damp(rig.leftLeg.rotation.x, -0.36, 16);
    rig.rightLeg.rotation.x = damp(rig.rightLeg.rotation.x, 0.34, 16);
    setArticulated(-0.14, -1.55, 0.28, 0.18, 0.08, -0.18, -1.15, 0.28, 0.26, 22);
    return;
  }

  if (state === 'punch_right') {
    rig.hips.position.y = damp(rig.hips.position.y, 0.84, 18);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, 0.28, 18);
    rig.torso.rotation.y = damp(rig.torso.rotation.y, 0.68, 22);
    rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, -1.75, 26);
    rig.rightArm.rotation.z = damp(rig.rightArm.rotation.z, -0.16, 18);
    rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, -0.82, 20);
    rig.leftArm.rotation.z = damp(rig.leftArm.rotation.z, 0.24, 18);
    rig.leftLeg.rotation.x = damp(rig.leftLeg.rotation.x, 0.38, 16);
    rig.rightLeg.rotation.x = damp(rig.rightLeg.rotation.x, -0.38, 16);
    setArticulated(-1.55, -0.14, 0.18, 0.30, -0.18, 0.08, -1.15, 0.32, -0.28, 22);
    return;
  }

  if (state === 'punch_heavy') {
    const swing = Math.sin(t * 1.4);
    rig.hips.position.y = damp(rig.hips.position.y, 0.8, 18);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, 0.38, 18);
    rig.torso.rotation.y = damp(rig.torso.rotation.y, 0.85 + swing * 0.2, 20);
    rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, -1.95, 24);
    rig.rightArm.rotation.z = damp(rig.rightArm.rotation.z, -0.45, 18);
    rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, -0.65, 18);
    rig.leftLeg.rotation.x = damp(rig.leftLeg.rotation.x, 0.48, 16);
    rig.rightLeg.rotation.x = damp(rig.rightLeg.rotation.x, -0.48, 16);
    rig.jaw.scale.y = 1.45;
    setArticulated(-1.4, -0.18, 0.22, 0.42, -0.22, 0.1, -1.25, 0.45, -0.35, 22);
    return;
  }

  if (state === 'block') {
    rig.hips.position.y = damp(rig.hips.position.y, 0.82, 16);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, 0.16, 16);
    rig.torso.rotation.y = damp(rig.torso.rotation.y, -0.22, 16);
    rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, -0.95, 22);
    rig.leftArm.rotation.z = damp(rig.leftArm.rotation.z, 0.36, 20);
    rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, -0.98, 22);
    rig.rightArm.rotation.z = damp(rig.rightArm.rotation.z, -0.34, 20);
    rig.leftLeg.rotation.x = damp(rig.leftLeg.rotation.x, -0.28, 14);
    rig.rightLeg.rotation.x = damp(rig.rightLeg.rotation.x, 0.24, 14);
    setArticulated(-1.62, -1.62, 0.34, 0.22, -0.05, -0.15, -1.15, 0.12, 0.08, 20);
    return;
  }

  if (state === 'combat_stance') {
    const bob = Math.sin(t * 1.45);
    rig.hips.position.y = damp(rig.hips.position.y, 0.84 + bob * 0.015, 14);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, 0.12, 14);
    rig.torso.rotation.y = damp(rig.torso.rotation.y, -0.28, 14);
    rig.head.rotation.y = damp(rig.head.rotation.y, 0.22, 12);
    rig.head.rotation.x = damp(rig.head.rotation.x, -0.06, 12);
    rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, -0.78 + bob * 0.04, 16);
    rig.leftArm.rotation.z = damp(rig.leftArm.rotation.z, 0.18, 16);
    rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, -0.64 - bob * 0.04, 16);
    rig.rightArm.rotation.z = damp(rig.rightArm.rotation.z, -0.22, 16);
    rig.leftLeg.rotation.x = damp(rig.leftLeg.rotation.x, -0.30, 14);
    rig.rightLeg.rotation.x = damp(rig.rightLeg.rotation.x, 0.28, 14);
    setArticulated(-1.38, -1.52, 0.30, 0.24, 0.02, -0.14, -1.10, 0.14 + bob * 0.04, 0.05, 16);
    return;
  }

  if (state === 'parry_counter') {
    rig.hips.position.y = damp(rig.hips.position.y, 0.86, 20);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, 0.28, 22);
    rig.torso.rotation.y = damp(rig.torso.rotation.y, 0.92, 24);
    rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, -1.2, 22);
    rig.leftArm.rotation.z = damp(rig.leftArm.rotation.z, -0.65, 22);
    rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, -1.85, 26);
    rig.rightArm.rotation.z = damp(rig.rightArm.rotation.z, 0.15, 22);
    setArticulated(-1.25, -0.15, 0.26, 0.28, 0, -0.12, -1.2, 0.36, -0.3, 22);
    return;
  }

  if (state === 'grab_slam' || state === 'finisher_execute') {
    rig.hips.position.y = damp(rig.hips.position.y, 0.78, 18);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, 0.45, 20);
    rig.torso.rotation.y = Math.sin(t * 1.1) * 0.55;
    rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, -1.45, 22);
    rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, -1.45, 22);
    rig.leftArm.rotation.z = damp(rig.leftArm.rotation.z, 0.35, 18);
    rig.rightArm.rotation.z = damp(rig.rightArm.rotation.z, -0.35, 18);
    rig.leftLeg.rotation.x = damp(rig.leftLeg.rotation.x, -0.45, 16);
    rig.rightLeg.rotation.x = damp(rig.rightLeg.rotation.x, 0.45, 16);
    setArticulated(-0.75, -0.75, 0.48, 0.28, 0.05, -0.2, -1.15, 0.42, Math.sin(t) * 0.25, 20);
    return;
  }

  if (state === 'staggered') {
    rig.hips.position.y = damp(rig.hips.position.y, 0.74 + Math.sin(t * 2) * 0.03, 12);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, 0.34, 12);
    rig.torso.rotation.y = Math.sin(t * 1.6) * 0.18;
    rig.head.rotation.x = damp(rig.head.rotation.x, 0.25, 12);
    rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, -0.35, 12);
    rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, -0.28, 12);
    rig.leftArm.rotation.z = damp(rig.leftArm.rotation.z, -0.35, 12);
    rig.rightArm.rotation.z = damp(rig.rightArm.rotation.z, 0.35, 12);
    rig.jaw.scale.y = 1.5;
    setArticulated(-0.45, -0.45, 0.42, 0.35, 0.05, 0.05, -0.25, 0.22, Math.sin(t * 2) * 0.18, 12);
    return;
  }

  if (state === 'finisher_receive') {
    rig.hips.position.y = damp(rig.hips.position.y, 0.42, 12);
    rig.hips.rotation.x = damp(rig.hips.rotation.x, -1.05, 12);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, -0.4, 12);
    rig.leftArm.rotation.x = -1.1;
    rig.rightArm.rotation.x = -1.1;
    setArticulated(-0.3, -0.3, 0.5, 0.5, 0.2, 0.2, -0.1, -0.2, 0, 12);
    return;
  }

  if (state === 'exhausted') {
    const breath = Math.sin(t);
    rig.hips.position.y = damp(rig.hips.position.y, 0.83 + breath * 0.015, 10);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, 0.18 + breath * 0.035, 10);
    rig.head.rotation.x = damp(rig.head.rotation.x, 0.10 + breath * 0.03, 10);
    rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, -0.14, 10);
    rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, -0.14, 10);
    rig.leftArm.rotation.z = damp(rig.leftArm.rotation.z, -0.10, 10);
    rig.rightArm.rotation.z = damp(rig.rightArm.rotation.z, 0.10, 10);
    rig.leftLeg.rotation.x = damp(rig.leftLeg.rotation.x, -0.16, 10);
    rig.rightLeg.rotation.x = damp(rig.rightLeg.rotation.x, 0.16, 10);
    rig.jaw.scale.y = 1.08 + Math.abs(breath) * 0.28;
    setArticulated(-0.42, -0.42, 0.22, 0.14, 0, -0.1, -0.22, 0.06 + breath * 0.03, 0, 10);
    return;
  }

  if (state === 'boss_rush') {
    const stride = 0.92;
    rig.hips.position.y = damp(rig.hips.position.y, 0.84 + Math.abs(Math.sin(t)) * 0.05);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, 0.32, 16);
    rig.leftLeg.rotation.x = Math.sin(t) * stride;
    rig.rightLeg.rotation.x = -Math.sin(t) * stride;
    rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, -1.45, 16);
    rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, -1.45, 16);
    rig.jaw.scale.y = 1.6;
    return;
  }

  if (state === 'melee') {
    rig.hips.position.y = damp(rig.hips.position.y, 0.88);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, 0.35, 18);
    rig.torso.rotation.y = Math.sin(t * 1.4) * 0.65;
    rig.rightArm.rotation.x = -1.6 + Math.sin(t * 2) * 0.7;
    rig.leftArm.rotation.x = -0.7;
    rig.leftLeg.rotation.x = -0.35;
    rig.rightLeg.rotation.x = 0.35;
    setArticulated(-1.1, -0.35, 0.24, 0.22, 0, -0.14, -1.15, 0.28, -0.22, 18);
    return;
  }

  rig.head.rotation.x = damp(rig.head.rotation.x, 0, 12);
  rig.torso.rotation.y = damp(rig.torso.rotation.y, 0, 14);

  if (state === 'aim_idle' || state === 'aim_walk' || state === 'shoot') {
    const walking = state === 'aim_walk';
    const stride = walking ? 0.45 : 0;
    rig.hips.position.y = damp(
      rig.hips.position.y,
      0.86 + (walking ? Math.abs(Math.sin(t)) * 0.03 : Math.sin(t) * 0.01),
    );
    rig.torso.rotation.x = damp(rig.torso.rotation.x, state === 'shoot' ? -0.08 : 0.05);
    rig.leftLeg.rotation.x = walking ? Math.sin(t) * stride : damp(rig.leftLeg.rotation.x, 0.14);
    rig.rightLeg.rotation.x = walking ? -Math.sin(t) * stride : damp(rig.rightLeg.rotation.x, -0.18);
    const recoil = state === 'shoot' ? Math.abs(Math.sin(t * 2.5)) * 0.22 : 0;
    rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, -1.15 - recoil, 22);
    rig.rightArm.rotation.z = damp(rig.rightArm.rotation.z, 0.08, 16);
    rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, -1.02 - recoil * 0.7, 18);
    rig.leftArm.rotation.z = damp(rig.leftArm.rotation.z, -0.28, 16);
    rig.head.rotation.y = damp(rig.head.rotation.y, 0);
    const ls = walking ? Math.max(0.05, Math.sin(t) * 0.55) : 0.16;
    const rs = walking ? Math.max(0.05, -Math.sin(t) * 0.55) : 0.14;
    setArticulated(-0.55, -0.38 - recoil * 0.35, ls, rs, 0, 0, -0.95, 0.1, 0, 18);
    return;
  }

  if (state === 'cover_crouch') {
    rig.hips.position.y = damp(rig.hips.position.y, 0.58 + Math.sin(t) * 0.01);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, 0.38);
    rig.leftLeg.rotation.x = damp(rig.leftLeg.rotation.x, -0.85);
    rig.rightLeg.rotation.x = damp(rig.rightLeg.rotation.x, 0.35);
    rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, -0.6);
    rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, -0.95);
    setArticulated(-0.8, -0.6, 1.35, 0.9, 0.15, -0.25, -0.9, 0.15, 0, 14);
    return;
  }

  if (state === 'hit_react') {
    rig.hips.position.y = damp(rig.hips.position.y, 0.85);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, -0.35, 18);
    rig.leftArm.rotation.x = -0.6;
    rig.rightArm.rotation.x = -0.6;
    setArticulated(-0.65, -0.65, 0.25, 0.25, 0, 0, -0.4, -0.25, 0.2, 18);
    return;
  }

  if (state === 'walk' || state === 'run' || state === 'crouch_walk') {
    const isRun = state === 'run';
    const isCrouch = state === 'crouch_walk';
    const stride = isRun ? 0.82 : isCrouch ? 0.45 : 0.52;
    rig.hips.position.y = damp(
      rig.hips.position.y,
      (isCrouch ? 0.68 : 0.89) + Math.abs(Math.sin(t)) * (isRun ? 0.045 : 0.025),
    );
    rig.torso.rotation.x = damp(rig.torso.rotation.x, isCrouch ? 0.35 : isRun ? 0.18 : 0.05);
    rig.leftLeg.rotation.x = Math.sin(t) * stride;
    rig.rightLeg.rotation.x = -Math.sin(t) * stride;
    rig.leftArm.rotation.x = -Math.sin(t) * stride * 0.78;
    rig.rightArm.rotation.x = Math.sin(t) * stride * 0.78;
    rig.leftArm.rotation.z = damp(rig.leftArm.rotation.z, -0.06);
    rig.rightArm.rotation.z = damp(rig.rightArm.rotation.z, 0.06);
    rig.jaw.scale.y = damp(rig.jaw.scale.y, 1);

    // Realistic knee flexion on recovery leg + athletic elbow bend + trailing ponytail motion
    const leftKnee = isCrouch ? 0.8 : Math.max(0.06, Math.sin(t - 0.55) * (isRun ? 0.95 : 0.52));
    const rightKnee = isCrouch ? 0.8 : Math.max(0.06, -Math.sin(t - 0.55) * (isRun ? 0.95 : 0.52));
    const lElbow = isRun ? -0.95 - Math.max(0, Math.sin(t)) * 0.35 : -0.36;
    const rElbow = isRun ? -0.95 - Math.max(0, -Math.sin(t)) * 0.35 : -0.36;
    const tailBounceX = (isRun ? 0.38 : 0.16) + Math.abs(Math.sin(t)) * (isRun ? 0.22 : 0.08);
    const tailSwayZ = Math.cos(t) * (isRun ? 0.16 : 0.06);
    setArticulated(
      lElbow,
      rElbow,
      leftKnee,
      rightKnee,
      -Math.sin(t) * 0.18,
      Math.sin(t) * 0.18,
      isRun ? -0.75 : -0.22,
      tailBounceX,
      tailSwayZ,
      16,
    );
  } else if (state === 'crouch_idle') {
    rig.hips.position.y = damp(rig.hips.position.y, 0.68 + Math.sin(t) * 0.01);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, 0.32);
    rig.leftLeg.rotation.x = damp(rig.leftLeg.rotation.x, -0.45);
    rig.rightLeg.rotation.x = damp(rig.rightLeg.rotation.x, 0.25);
    rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, -0.2);
    rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, -0.2);
    setArticulated(-0.6, -0.6, 1.0, 0.65, 0.1, -0.2, -0.45, 0.12, 0, 14);
  } else if (state === 'angry') {
    rig.hips.position.y = damp(rig.hips.position.y, 0.92 + Math.abs(Math.sin(t * 2.5)) * 0.04);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, 0.12);
    rig.leftArm.rotation.x = -0.8 + Math.sin(t * 3.5) * 0.55;
    rig.rightArm.rotation.x = -1.2 + Math.cos(t * 3.5) * 0.65;
    rig.leftLeg.rotation.x = damp(rig.leftLeg.rotation.x, 0);
    rig.rightLeg.rotation.x = damp(rig.rightLeg.rotation.x, 0);
    rig.head.rotation.y = Math.sin(t * 2) * 0.18;
    rig.jaw.scale.y = 1.3 + Math.abs(Math.sin(t * 4)) * 1.4;
    setArticulated(-0.7, -0.7, 0.06, 0.06, 0, 0, -0.95, 0.18, Math.sin(t * 2) * 0.14, 14);
  } else if (state === 'cheer') {
    rig.hips.position.y = damp(rig.hips.position.y, 0.9 + Math.abs(Math.sin(t * 2.8)) * 0.09);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, -0.05);
    rig.leftArm.rotation.x = -2.4 + Math.sin(t * 3) * 0.25;
    rig.rightArm.rotation.x = -2.4 - Math.sin(t * 3) * 0.25;
    rig.leftArm.rotation.z = -0.25;
    rig.rightArm.rotation.z = 0.25;
    rig.leftLeg.rotation.x = damp(rig.leftLeg.rotation.x, 0);
    rig.rightLeg.rotation.x = damp(rig.rightLeg.rotation.x, 0);
    rig.jaw.scale.y = 1.6;
    setArticulated(-0.35, -0.35, 0.08, 0.08, 0, 0, -0.7, 0.25, 0, 14);
  } else if (state === 'talk') {
    rig.hips.position.y = damp(rig.hips.position.y, 0.9);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, 0.02);
    rig.leftArm.rotation.x = -0.28 + Math.sin(t * 1.8) * 0.14;
    rig.rightArm.rotation.x = -0.36 + Math.cos(t * 1.5) * 0.16;
    rig.head.rotation.y = Math.sin(t * 0.9) * 0.14;
    rig.head.rotation.x = Math.sin(t * 1.2) * 0.05;
    rig.jaw.scale.y = 1 + Math.abs(Math.sin(t * 5)) * 1.1;
    setArticulated(-0.62, -0.72, 0.04, 0.04, 0, 0, -0.25, 0.08, Math.sin(t * 0.9) * 0.05, 12);
  } else if (state === 'sit') {
    rig.hips.position.y = damp(rig.hips.position.y, 0.56);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, 0.08);
    rig.leftLeg.rotation.x = damp(rig.leftLeg.rotation.x, -1.45);
    rig.rightLeg.rotation.x = damp(rig.rightLeg.rotation.x, -1.45);
    rig.leftArm.rotation.x = -0.65 + Math.sin(t * 3) * 0.08;
    rig.rightArm.rotation.x = -0.65 + Math.cos(t * 3) * 0.08;
    setArticulated(-0.8, -0.8, 1.45, 1.45, 0, 0, -0.3, 0.06, 0, 14);
  } else {
    // Natural standing idle + subtle looking around + breathing
    const breath = Math.sin(t * 0.85);
    const lookSweep = Math.sin(t * 0.38) * 0.16 + Math.sin(t * 0.17) * 0.08;
    rig.hips.position.y = damp(rig.hips.position.y, 0.9 + breath * 0.01);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, breath * 0.02);
    rig.head.rotation.y = damp(rig.head.rotation.y, lookSweep, 8);
    rig.head.rotation.x = damp(rig.head.rotation.x, Math.sin(t * 0.5) * 0.04, 8);
    rig.leftLeg.rotation.x = damp(rig.leftLeg.rotation.x, 0.04);
    rig.rightLeg.rotation.x = damp(rig.rightLeg.rotation.x, -0.04);
    rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, breath * 0.025);
    rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, -breath * 0.025);
    rig.leftArm.rotation.z = damp(rig.leftArm.rotation.z, -0.05);
    rig.rightArm.rotation.z = damp(rig.rightArm.rotation.z, 0.05);
    rig.jaw.scale.y = damp(rig.jaw.scale.y, 1);
    setArticulated(-0.22, -0.22, 0.04, 0.04, 0, 0, -0.18, 0.06 + breath * 0.02, lookSweep * 0.18, 10);
  }
}
