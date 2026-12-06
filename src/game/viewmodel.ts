import * as THREE from 'three';
import { WeaponSlotId } from './types';

export interface FirstPersonViewmodel {
  root: THREE.Group;
  rifleGroup: THREE.Group;
  pistolGroup: THREE.Group;
  knifeGroup: THREE.Group;
  muzzleTip: THREE.Object3D;
  muzzleFlashMesh: THREE.Mesh;
  bobTime: number;
}

export function createFirstPersonViewmodel(): FirstPersonViewmodel {
  const root = new THREE.Group();

  const gunmetal = new THREE.MeshStandardMaterial({
    color: 0x1e2430,
    metalness: 0.82,
    roughness: 0.28,
  });
  const darkPolymer = new THREE.MeshStandardMaterial({
    color: 0x0e1118,
    metalness: 0.2,
    roughness: 0.65,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.92,
    roughness: 0.18,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x181c24,
    metalness: 0.08,
    roughness: 0.78,
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.06,
    roughness: 0.72,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd89f78,
    metalness: 0.03,
    roughness: 0.55,
  });
  const opticGlow = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    emissive: new THREE.Color('#4ade80'),
    emissiveIntensity: 1.8,
  });
  const cyanAccent = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: new THREE.Color('#38bdf8'),
    emissiveIntensity: 1.4,
  });

  // =========================================================================
  // 1. M4A4-PULSE CARBINE (RIFLE)
  // =========================================================================
  const rifleGroup = new THREE.Group();

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.072, 0.28), gunmetal);
  receiver.position.set(0, 0, -0.04);
  rifleGroup.add(receiver);

  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.014, 0.32), darkPolymer);
  rail.position.set(0, 0.043, -0.09);
  rifleGroup.add(rail);

  const holoHood = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.036, 0.065), darkPolymer);
  holoHood.position.set(0, 0.068, -0.05);
  rifleGroup.add(holoHood);

  const holoDot = new THREE.Mesh(new THREE.SphereGeometry(0.004, 8, 8), opticGlow);
  holoDot.position.set(0, 0.068, -0.05);
  rifleGroup.add(holoDot);

  const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.056, 0.22), darkPolymer);
  handguard.position.set(0, 0.005, -0.28);
  rifleGroup.add(handguard);

  const pulseStrip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.008, 0.14), cyanAccent);
  pulseStrip.position.set(0, 0.015, -0.26);
  rifleGroup.add(pulseStrip);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.24, 12), titaniumMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.01, -0.45);
  rifleGroup.add(barrel);

  const muzzleBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.055, 12), gunmetal);
  muzzleBrake.rotation.x = Math.PI / 2;
  muzzleBrake.position.set(0, 0.01, -0.57);
  rifleGroup.add(muzzleBrake);

  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.062), darkPolymer);
  mag.position.set(0, -0.095, -0.14);
  mag.rotation.x = 0.16;
  rifleGroup.add(mag);

  const pistolGrip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.1, 0.045), darkPolymer);
  pistolGrip.position.set(0, -0.075, 0.055);
  pistolGrip.rotation.x = 0.28;
  rifleGroup.add(pistolGrip);

  // Right tactical arm + glove gripping pistol grip
  const rArm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.28), sleeveMat);
  rArm.position.set(0.07, -0.11, 0.21);
  rArm.rotation.set(0.22, -0.22, 0);
  rifleGroup.add(rArm);

  const rGlove = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.065, 0.09), gloveMat);
  rGlove.position.set(0.01, -0.07, 0.06);
  rifleGroup.add(rGlove);

  // Left support arm + glove gripping handguard
  const lArm = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.076, 0.34), sleeveMat);
  lArm.position.set(-0.14, -0.12, -0.08);
  lArm.rotation.set(0.18, 0.44, -0.25);
  rifleGroup.add(lArm);

  const lGlove = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.058, 0.09), gloveMat);
  lGlove.position.set(-0.015, -0.035, -0.27);
  rifleGroup.add(lGlove);

  // =========================================================================
  // 2. USP-S TACTICAL SIDEARM (PISTOL)
  // =========================================================================
  const pistolGroup = new THREE.Group();

  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.04, 0.19), gunmetal);
  slide.position.set(0, 0.02, -0.1);
  pistolGroup.add(slide);

  const pFrame = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.026, 0.16), darkPolymer);
  pFrame.position.set(0, -0.008, -0.09);
  pistolGroup.add(pFrame);

  const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 14), darkPolymer);
  suppressor.rotation.x = Math.PI / 2;
  suppressor.position.set(0, 0.02, -0.27);
  pistolGroup.add(suppressor);

  const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.01, 0.008), opticGlow);
  frontSight.position.set(0, 0.044, -0.18);
  pistolGroup.add(frontSight);

  const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.1, 0.046), darkPolymer);
  pGrip.position.set(0, -0.065, -0.025);
  pGrip.rotation.x = 0.22;
  pistolGroup.add(pGrip);

  const pRightArm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.072, 0.28), sleeveMat);
  pRightArm.position.set(0.05, -0.11, 0.12);
  pRightArm.rotation.set(0.24, -0.15, 0);
  pistolGroup.add(pRightArm);

  const pLeftArm = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.07, 0.28), sleeveMat);
  pLeftArm.position.set(-0.085, -0.12, 0.09);
  pLeftArm.rotation.set(0.22, 0.3, 0.15);
  pistolGroup.add(pLeftArm);

  const pHands = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.068, 0.085), gloveMat);
  pHands.position.set(0, -0.055, -0.025);
  pistolGroup.add(pHands);

  // =========================================================================
  // 3. TACTICAL COMBAT KNIFE
  // =========================================================================
  const knifeGroup = new THREE.Group();

  const kHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.12, 10), darkPolymer);
  kHandle.rotation.set(Math.PI / 2 - 0.4, 0, -0.35);
  kHandle.position.set(-0.02, -0.03, -0.1);
  knifeGroup.add(kHandle);

  const kGuard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.014, 0.02), gunmetal);
  kGuard.rotation.set(-0.4, 0, -0.35);
  kGuard.position.set(-0.03, -0.005, -0.15);
  knifeGroup.add(kGuard);

  const kBlade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.038, 0.18), titaniumMat);
  kBlade.rotation.set(-0.4, -0.18, -0.35);
  kBlade.position.set(-0.05, 0.035, -0.24);
  knifeGroup.add(kBlade);

  const kEdge = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.008, 0.17), cyanAccent);
  kEdge.rotation.set(-0.4, -0.18, -0.35);
  kEdge.position.set(-0.048, 0.018, -0.24);
  knifeGroup.add(kEdge);

  const kHand = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.058, 0.085), gloveMat);
  kHand.position.set(-0.015, -0.035, -0.09);
  knifeGroup.add(kHand);

  const kWrist = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.05, 10), skinMat);
  kWrist.rotation.x = Math.PI / 2;
  kWrist.position.set(0.01, -0.06, -0.03);
  knifeGroup.add(kWrist);

  const kArm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.072, 0.25), sleeveMat);
  kArm.position.set(0.05, -0.1, 0.09);
  kArm.rotation.set(0.24, -0.22, 0);
  knifeGroup.add(kArm);

  // Shared muzzle flash + tip for FPS tracers
  const muzzleTip = new THREE.Object3D();
  muzzleTip.position.set(0.01, 0.015, -0.58);
  root.add(muzzleTip);

  const muzzleFlashMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.042, 0),
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.9,
    }),
  );
  muzzleFlashMesh.position.copy(muzzleTip.position);
  muzzleFlashMesh.visible = false;
  root.add(muzzleFlashMesh);

  root.add(rifleGroup, pistolGroup, knifeGroup);
  root.position.set(0.21, -0.19, -0.36);

  return {
    root,
    rifleGroup,
    pistolGroup,
    knifeGroup,
    muzzleTip,
    muzzleFlashMesh,
    bobTime: 0,
  };
}

export function updateFirstPersonViewmodel(
  vm: FirstPersonViewmodel,
  dt: number,
  params: {
    weapon: WeaponSlotId;
    isMoving: boolean;
    isSprinting: boolean;
    isCrouching: boolean;
    isAiming: boolean;
    isReloading: boolean;
    shootAnimTimer: number;
    meleeAnimTimer: number;
    switchTimer: number;
  },
): void {
  vm.rifleGroup.visible = params.weapon === 'rifle';
  vm.pistolGroup.visible = params.weapon === 'pistol';
  vm.knifeGroup.visible = params.weapon === 'knife';

  const bobFreq = params.isMoving ? (params.isSprinting ? 12.5 : 8.5) : 1.8;
  vm.bobTime += dt * bobFreq;

  const bobAmpX = params.isMoving ? (params.isAiming ? 0.004 : 0.012) : 0.002;
  const bobAmpY = params.isMoving ? (params.isAiming ? 0.003 : 0.01) : 0.0025;
  const swayX = Math.cos(vm.bobTime) * bobAmpX;
  const swayY = Math.abs(Math.sin(vm.bobTime)) * bobAmpY;

  const baseX = params.isAiming && params.weapon !== 'knife' ? 0.065 : 0.21;
  const baseY = params.isAiming && params.weapon !== 'knife' ? -0.145 : -0.19;
  const baseZ = params.isAiming && params.weapon !== 'knife' ? -0.32 : -0.36;

  // Recoil kickback + reload dip + switch draw raise
  const recoil = params.shootAnimTimer > 0 ? Math.min(1, params.shootAnimTimer / 0.14) : 0;
  const slash = params.meleeAnimTimer > 0 ? Math.sin((params.meleeAnimTimer / 0.3) * Math.PI) : 0;
  const reloadDip = params.isReloading ? -0.12 : 0;
  const switchDip = params.switchTimer > 0 ? -(params.switchTimer / 0.28) * 0.14 : 0;

  const targetX = baseX + swayX - slash * 0.16;
  const targetY = baseY - swayY + reloadDip + switchDip + recoil * 0.014;
  const targetZ = baseZ + recoil * 0.055 - slash * 0.14;

  const k = 1 - Math.exp(-18 * dt);
  vm.root.position.x += (targetX - vm.root.position.x) * k;
  vm.root.position.y += (targetY - vm.root.position.y) * k;
  vm.root.position.z += (targetZ - vm.root.position.z) * k;

  const targetRotX = recoil * 0.13 - (params.isReloading ? 0.42 : 0) - slash * 0.55;
  const targetRotY = slash * 0.65;
  const targetRotZ = params.isReloading ? 0.35 : -slash * 0.45;
  vm.root.rotation.x += (targetRotX - vm.root.rotation.x) * k;
  vm.root.rotation.y += (targetRotY - vm.root.rotation.y) * k;
  vm.root.rotation.z += (targetRotZ - vm.root.rotation.z) * k;

  vm.muzzleFlashMesh.visible = params.shootAnimTimer > 0.07 && params.weapon !== 'knife';
  if (vm.muzzleFlashMesh.visible) {
    vm.muzzleFlashMesh.rotation.z += dt * 45;
    vm.muzzleFlashMesh.scale.setScalar(params.weapon === 'rifle' ? 1.15 : 0.72);
  }
}
