import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { MaterialLibrary } from './materials';
import { VehicleObject, createSportsSedan } from './vehicles';

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floor: number; // -1 = all outdoor/outer perimeter, 0 = B1, 1..20 = specific floor
  disabled?: boolean;
}

export interface InteractablePoint {
  id: string;
  label: string;
  subLabel?: string;
  position: THREE.Vector3;
  floor: number;
  radius: number;
  markerMesh?: THREE.Mesh;
}

export interface RampZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  startZ: number;
  endZ: number;
  startY: number;
  endY: number;
}

export interface DestructibleProp {
  id: string;
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  floor: number;
  hp: number;
  maxHp: number;
  kind: 'glass' | 'crate' | 'explosive' | 'server_node';
  broken: boolean;
  hitRadius: number;
  colliderRef?: AABB;
  dropKind?: 'health' | 'ammo';
}

export interface PickupItem {
  id: string;
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  floor: number;
  kind: 'health' | 'ammo' | 'evidence';
  collected: boolean;
  note: string;
}

export interface CoverSpot {
  x: number;
  z: number;
  floor: number;
  radius: number;
}

export interface CombatEntrance {
  id: string;
  label: string;
  floor: number;
  spawnPos: THREE.Vector3;
  entryPos: THREE.Vector3;
  beaconMesh: THREE.Mesh;
}

export interface ExecOfficeProp {
  id: string;
  mesh: THREE.Group;
  homePos: THREE.Vector3;
  homeRotY: number;
  knocked: boolean;
  vel: THREE.Vector3;
  rotVelX: number;
  rotVelZ: number;
  targetTiltX: number;
  targetTiltZ: number;
  radius: number;
}

export interface BuiltWorld {
  colliders: AABB[];
  cameraCollisionMeshes: THREE.Object3D[];
  interactables: InteractablePoint[];
  destructibles: DestructibleProp[];
  pickups: PickupItem[];
  coverSpots: CoverSpot[];
  combatEntrances: CombatEntrance[];
  ramps: RampZone[];
  vehicles: VehicleObject[];
  slidingDoors: { left: THREE.Mesh; right: THREE.Mesh };
  elevatorCab: THREE.Group;
  streetLights: THREE.PointLight[];
  lampBulbs: THREE.Mesh[];
  interiorLights: THREE.PointLight[];
  idleBeaconMat: THREE.MeshStandardMaterial;
  activeBeaconMat: THREE.MeshStandardMaterial;
  setActiveFloorLight: (floor: number) => void;
  setExecBossLight: (phase: number, time: number, postFightExhausted?: boolean) => void;
  execProps: ExecOfficeProp[];
  scatterExecPapers: (origin: THREE.Vector3, count?: number, force?: number) => void;
  impactExecPropsNear: (origin: THREE.Vector3, radius: number, impulseDir: THREE.Vector3) => number;
  updateExecOfficeFX: (dt: number) => void;
  resetExecOfficeProps: () => void;
  confettiOrigin: THREE.Vector3;
  rooftopConfettiOrigin: THREE.Vector3;
  safeDoor: THREE.Mesh;
  setHighContrastSigns: (enabled: boolean) => void;
  setVolumetricLightEnabled: (enabled: boolean) => void;
  setPlanarReflectionEnabled: (enabled: boolean, floor: number, isLowPower: boolean) => void;
  setPaperFXVisible: (enabled: boolean) => void;
  spawnDynamicPickup: (x: number, floor: number, z: number, kind: 'health' | 'ammo') => void;
}

export const FLOOR_HEIGHTS: Record<number, number> = {
  0: -4.8,
};
for (let f = 1; f <= 20; f++) {
  FLOOR_HEIGHTS[f] = Number(((f - 1) * 5.0 + 0.06).toFixed(2));
}

export const HERO_FLOORS = [0, 1, 5, 10, 15, 19, 20];

export function buildGameWorld(
  scene: THREE.Scene,
  mats: MaterialLibrary,
  isSoftwareGl: boolean,
): BuiltWorld {
  const colliders: AABB[] = [];
  const cameraCollisionMeshes: THREE.Object3D[] = [];
  const interactables: InteractablePoint[] = [];
  const destructibles: DestructibleProp[] = [];
  const pickups: PickupItem[] = [];
  const coverSpots: CoverSpot[] = [];
  const combatEntrances: CombatEntrance[] = [];
  const ramps: RampZone[] = [];
  const vehicles: VehicleObject[] = [];
  const streetLights: THREE.PointLight[] = [];
  const lampBulbs: THREE.Mesh[] = [];
  const interiorLights: THREE.PointLight[] = [];
  const signUpdaters: Array<(hc: boolean) => void> = [];
  const signMatCache = new Map<string, THREE.MeshStandardMaterial>();
  const signGeoCache = new Map<string, THREE.BoxGeometry>();

  const createSignMesh = (opts: {
    w: number;
    h: number;
    d?: number;
    text: string;
    subtext?: string;
    bg?: string;
    fg?: string;
    border?: string;
    cw?: number;
    ch?: number;
    fontPx?: number;
  }) => {
    const cw = opts.cw ?? 512;
    const ch = opts.ch ?? 128;
    const d = opts.d ?? 0.1;
    const geoKey = `${opts.w}_${opts.h}_${d}`;
    let geo = signGeoCache.get(geoKey);
    if (!geo) {
      geo = new THREE.BoxGeometry(opts.w, opts.h, d);
      signGeoCache.set(geoKey, geo);
    }

    const matKey = `${opts.text}|${opts.subtext ?? ''}|${opts.bg ?? ''}|${opts.fg ?? ''}|${opts.border ?? ''}|${cw}|${ch}|${opts.fontPx ?? ''}`;
    let mat = signMatCache.get(matKey);
    if (!mat) {
      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d')!;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      mat = new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.7,
        roughness: 0.35,
      });

      const redraw = (hc: boolean) => {
        ctx.fillStyle = hc ? '#000000' : (opts.bg ?? '#0b1120');
        ctx.fillRect(0, 0, cw, ch);
        ctx.strokeStyle = hc ? '#fde047' : (opts.border ?? '#38bdf8');
        ctx.lineWidth = hc ? 10 : 6;
        ctx.strokeRect(4, 4, cw - 8, ch - 8);

        ctx.fillStyle = hc ? '#fde047' : (opts.fg ?? '#f8fafc');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const px = opts.fontPx ?? Math.round(ch * 0.4);
        ctx.font = `bold ${px}px sans-serif`;
        if (opts.subtext) {
          ctx.fillText(opts.text, cw / 2, ch * 0.38);
          ctx.fillStyle = hc ? '#ffffff' : '#cbd5e1';
          ctx.font = `bold ${Math.round(px * 0.54)}px sans-serif`;
          ctx.fillText(opts.subtext, cw / 2, ch * 0.74);
        } else {
          ctx.fillText(opts.text, cw / 2, ch / 2 + 2);
        }
        tex.needsUpdate = true;
        mat!.emissiveIntensity = hc ? 0.98 : 0.7;
      };

      redraw(false);
      signUpdaters.push(redraw);
      signMatCache.set(matKey, mat);
    }

    return new THREE.Mesh(geo, mat);
  };

  // =========================================================================
  // 1. CITY ASPHALT, SIDEWALK PLAZA & SURROUNDING INDIAN CORPORATE SKYLINE
  // =========================================================================
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), mats.asphalt);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const plaza = new THREE.Mesh(new THREE.BoxGeometry(44, 0.08, 44), mats.sidewalk);
  plaza.position.set(0, 0.01, 2);
  plaza.receiveShadow = true;
  scene.add(plaza);

  const cityTowers: Array<[number, number, number, number, number]> = [
    [54, 0, 20, 78, 24],
    [56, -54, 24, 96, 22],
    [54, 54, 22, 68, 22],
    [-54, 0, 20, 84, 24],
    [-56, -54, 24, 72, 24],
    [-54, 54, 22, 88, 22],
    [0, -56, 28, 108, 20],
    [0, 56, 26, 74, 20],
    [-98, -42, 26, 118, 26],
    [98, -36, 26, 98, 26],
    [94, 52, 24, 82, 24],
    [-94, 52, 24, 92, 24],
  ];
  cityTowers.forEach(([x, z, w, h, d]) => {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.skyScraperFacade);
    tower.position.set(x, h / 2, z);
    tower.castShadow = false;
    tower.receiveShadow = false;
    tower.matrixAutoUpdate = false;
    tower.updateMatrix();
    scene.add(tower);
    cameraCollisionMeshes.push(tower);
    colliders.push({
      minX: x - w / 2 - 0.4,
      maxX: x + w / 2 + 0.4,
      minZ: z - d / 2 - 0.4,
      maxZ: z + d / 2 + 0.4,
      floor: -1,
    });
  });

  // Outdoor Plaza Drivable Interceptor Vehicle
  const playerCar = createSportsSedan(0xdc2626, isSoftwareGl, true);
  playerCar.position.set(9.5, 0.02, 20.5);
  playerCar.yaw = -Math.PI / 2;
  playerCar.root.position.copy(playerCar.position);
  playerCar.root.rotation.y = playerCar.yaw;
  scene.add(playerCar.root);
  vehicles.push(playerCar);

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.8, roughness: 0.3 });
  const lampCoords: Array<[number, number]> = [
    [-16, 21.2],
    [16, 21.2],
  ];
  lampCoords.forEach(([lx, lz]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.2, 8), poleMat);
    pole.position.set(lx, 2.6, lz);
    scene.add(pole);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 10),
      new THREE.MeshStandardMaterial({
        color: 0xfffbeb,
        emissive: new THREE.Color('#fde68a'),
        emissiveIntensity: 1.8,
      }),
    );
    bulb.position.set(lx, 5.25, lz);
    scene.add(bulb);
    lampBulbs.push(bulb);
    const pt = new THREE.PointLight(0xfde68a, 1.8, 26, 1.5);
    pt.position.set(lx, 5.0, lz);
    scene.add(pt);
    streetLights.push(pt);
  });

  // =========================================================================
  // 2. APEXCORE 20-FLOOR SKYSCRAPER SHELL (B1 -4.8m -> Floor 20 Rooftop +95m)
  // =========================================================================
  const bldgGroup = new THREE.Group();
  scene.add(bldgGroup);

  const totalHeight = 100.2;
  const centerY = 45.1;

  // Concrete Back Wall & Outer Glass Curtain Walls across all 20 stories
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(28, totalHeight, 0.35), mats.concreteWall);
  backWall.position.set(0, centerY, -14);
  bldgGroup.add(backWall);

  const leftGlass = new THREE.Mesh(new THREE.BoxGeometry(0.18, 95.0, 26), mats.curtainGlass);
  leftGlass.position.set(-14, 47.5, -1);
  bldgGroup.add(leftGlass);

  const rightGlass = new THREE.Mesh(new THREE.BoxGeometry(0.18, 95.0, 26), mats.curtainGlass);
  rightGlass.position.set(14, 47.5, -1);
  bldgGroup.add(rightGlass);

  const frontUpperGlass = new THREE.Mesh(new THREE.BoxGeometry(28, 91.0, 0.18), mats.curtainGlass);
  frontUpperGlass.position.set(0, 49.5, 12);
  bldgGroup.add(frontUpperGlass);

  const frontLeftGlass = new THREE.Mesh(new THREE.BoxGeometry(11.5, 4.0, 0.18), mats.curtainGlass);
  frontLeftGlass.position.set(-8.25, 2.0, 12);
  bldgGroup.add(frontLeftGlass);

  const frontRightGlass = new THREE.Mesh(new THREE.BoxGeometry(11.5, 4.0, 0.18), mats.curtainGlass);
  frontRightGlass.position.set(8.25, 2.0, 12);
  bldgGroup.add(frontRightGlass);

  cameraCollisionMeshes.push(
    backWall,
    leftGlass,
    rightGlass,
    frontUpperGlass,
    frontLeftGlass,
    frontRightGlass,
  );

  // Structural Corner & Mid Steel Columns running full height (-5m to +95m)
  const pillarPositions: Array<[number, number]> = [
    [-13.8, 11.8],
    [-5, 11.8],
    [5, 11.8],
    [13.8, 11.8],
    [-13.8, -13.8],
    [-5, -13.8],
    [5, -13.8],
    [13.8, -13.8],
    [-13.8, 0],
    [13.8, 0],
  ];
  pillarPositions.forEach(([px, pz]) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.62, totalHeight, 0.62), mats.brushedSteel);
    col.position.set(px, centerY, pz);
    bldgGroup.add(col);
    cameraCollisionMeshes.push(col);
  });

  // Outer perimeter AABB colliders per floor range
  for (let fl = 0; fl <= 20; fl++) {
    colliders.push({ minX: -14.2, maxX: 14.2, minZ: -14.3, maxZ: -13.6, floor: fl });
    colliders.push({ minX: -14.3, maxX: -13.6, minZ: -14, maxZ: 12, floor: fl });
    colliders.push({ minX: 13.6, maxX: 14.3, minZ: -14, maxZ: 12, floor: fl });
    if (fl === 1) {
      colliders.push({ minX: -14, maxX: -2.6, minZ: 11.6, maxZ: 12.3, floor: 1 });
      colliders.push({ minX: 2.6, maxX: 14, minZ: 11.6, maxZ: 12.3, floor: 1 });
    } else {
      colliders.push({ minX: -14, maxX: 14, minZ: 11.6, maxZ: 12.3, floor: fl });
    }
  }

  // Sliding Glass Doors at Floor 1 Reception Entrance
  const slidingDoorLeft = new THREE.Mesh(new THREE.BoxGeometry(2.45, 3.8, 0.14), mats.curtainGlass);
  slidingDoorLeft.position.set(-1.25, 1.95, 12);
  const slidingDoorRight = new THREE.Mesh(new THREE.BoxGeometry(2.45, 3.8, 0.14), mats.curtainGlass);
  slidingDoorRight.position.set(1.25, 1.95, 12);
  bldgGroup.add(slidingDoorLeft, slidingDoorRight);

  // Crown Signboard at 20th-Floor Rooftop Rim
  const signMesh = createSignMesh({
    w: 16,
    h: 2.1,
    d: 0.35,
    text: 'APEXCORE INDIA HQ',
    bg: '#090d16',
    fg: '#f59e0b',
    border: '#f59e0b',
    cw: 1024,
    ch: 192,
    fontPx: 86,
  });
  signMesh.position.set(0, 93.8, 12.2);
  bldgGroup.add(signMesh);

  // =========================================================================
  // 3. FLOOR SLABS ACROSS ALL 21 LEVELS (B1 + F1..F20) & CEILING LEDS
  // =========================================================================
  const addHeroSlab = (y: number, mat: THREE.Material) => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(28, 0.24, 26), mat);
    slab.position.set(0, y - 0.12, -1);
    slab.receiveShadow = true;
    bldgGroup.add(slab);
    cameraCollisionMeshes.push(slab);
  };

  addHeroSlab(FLOOR_HEIGHTS[0], mats.asphalt); // B1 Underground Parking
  addHeroSlab(FLOOR_HEIGHTS[1], mats.marbleLobby); // F1 Grand Lobby
  addHeroSlab(FLOOR_HEIGHTS[5], mats.officeCarpet); // F5 Open Office
  addHeroSlab(FLOOR_HEIGHTS[10], mats.officeCarpet); // F10 Meeting Wing
  addHeroSlab(FLOOR_HEIGHTS[15], mats.officeCarpet); // F15 Server Vault
  addHeroSlab(FLOOR_HEIGHTS[19], mats.executiveWalnut); // F19 Executive Suite
  addHeroSlab(FLOOR_HEIGHTS[20], mats.sidewalk); // F20 Rooftop Helipad

  // Instanced Floor Slabs for remaining intermediate floors (2-4, 6-9, 11-14, 16-18)
  const stdFloors: number[] = [];
  for (let f = 1; f <= 20; f++) {
    if (!HERO_FLOORS.includes(f)) stdFloors.push(f);
  }
  const stdSlabInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(28, 0.24, 26),
    mats.officeCarpet,
    stdFloors.length,
  );
  const stdDeskInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.4, 0.8, 1.1),
    mats.darkWoodDesk,
    stdFloors.length * 4,
  );
  const ledPanelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color('#e2e8f0'),
    emissiveIntensity: 0.95,
  });
  const totalInteriorFloors = 20; // B1 + F1..F19
  const ceilingLedInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.6, 0.06, 0.95),
    ledPanelMat,
    totalInteriorFloors * 4,
  );

  const dummy = new THREE.Object3D();
  stdFloors.forEach((f, idx) => {
    const fy = FLOOR_HEIGHTS[f];
    dummy.position.set(0, fy - 0.12, -1);
    dummy.updateMatrix();
    stdSlabInst.setMatrixAt(idx, dummy.matrix);

    // 4 standard workstation cover blocks per intermediate floor
    const deskCoords: Array<[number, number]> = [
      [-4.5, 3.0],
      [1.2, 3.0],
      [-4.5, -4.0],
      [1.2, -4.0],
    ];
    deskCoords.forEach(([dx, dz], di) => {
      dummy.position.set(dx, fy + 0.4, dz);
      dummy.updateMatrix();
      stdDeskInst.setMatrixAt(idx * 4 + di, dummy.matrix);
      colliders.push({ minX: dx - 1.25, maxX: dx + 1.25, minZ: dz - 0.6, maxZ: dz + 0.6, floor: f });
      coverSpots.push({ x: dx, z: dz + 1.1, floor: f, radius: 1.8 });
    });
  });
  stdSlabInst.instanceMatrix.needsUpdate = true;
  stdDeskInst.instanceMatrix.needsUpdate = true;
  stdSlabInst.computeBoundingSphere();
  stdDeskInst.computeBoundingSphere();
  bldgGroup.add(stdSlabInst, stdDeskInst);
  cameraCollisionMeshes.push(stdSlabInst);

  for (let fl = 0; fl <= 19; fl++) {
    const fy = FLOOR_HEIGHTS[fl];
    const leds: Array<[number, number]> = [
      [-1.6, 6.2],
      [4.2, 6.2],
      [-1.6, -8.8],
      [8.5, -8.8],
    ];
    leds.forEach(([lx, lz], li) => {
      dummy.position.set(lx, fy + 4.72, lz);
      dummy.updateMatrix();
      ceilingLedInst.setMatrixAt(fl * 4 + li, dummy.matrix);
    });
  }
  ceilingLedInst.instanceMatrix.needsUpdate = true;
  ceilingLedInst.computeBoundingSphere();
  bldgGroup.add(ceilingLedInst);

  // =========================================================================
  // 4. FULL-HEIGHT EAST ELEVATOR SHAFT, GREEN LED PORTALS & ALL 21 LEVELS
  // =========================================================================
  const shaftFrame = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, totalHeight, 0.2),
    mats.brushedSteel,
  );
  shaftFrame.position.set(11.3, centerY, -11.6);
  bldgGroup.add(shaftFrame);
  cameraCollisionMeshes.push(shaftFrame);

  const elevatorCab = new THREE.Group();
  elevatorCab.position.set(11.3, FLOOR_HEIGHTS[0], -9.8);
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.12, 3.0), mats.goldTrim);
  elevatorCab.add(cabFloor);
  const cabBack = new THREE.Mesh(new THREE.BoxGeometry(3.0, 3.2, 0.12), mats.brushedSteel);
  cabBack.position.set(0, 1.6, -1.45);
  elevatorCab.add(cabBack);
  bldgGroup.add(elevatorCab);

  const elevGreenGlowMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: new THREE.Color('#22c55e'),
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });

  // Instanced green LED portal lintels across all 21 floors
  const elevTopLedInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(3.32, 0.14, 0.16),
    elevGreenGlowMat,
    21,
  );
  const elevFloorLedInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.9, 0.03, 0.28),
    elevGreenGlowMat,
    21,
  );

  for (let fl = 0; fl <= 20; fl++) {
    const fy = FLOOR_HEIGHTS[fl];
    dummy.position.set(11.3, fy + 3.2, -11.32);
    dummy.updateMatrix();
    elevTopLedInst.setMatrixAt(fl, dummy.matrix);

    dummy.position.set(11.3, fy + 0.02, -8.35);
    dummy.updateMatrix();
    elevFloorLedInst.setMatrixAt(fl, dummy.matrix);

    const floorStr = fl === 0 ? 'B1 Underground Parking' : fl === 20 ? 'F20 Rooftop Helipad' : `Floor ${fl}`;
    interactables.push({
      id: `elevator_f${fl}`,
      label: 'Use ApexCore Elevator',
      subLabel: `Current: ${floorStr} · Express Lift [E]`,
      position: new THREE.Vector3(11.3, fy, -9.0),
      floor: fl,
      radius: 2.7,
    });
    interactables.push({
      id: `elevator_btn_f${fl}`,
      label: 'Take Express Elevator',
      subLabel: `${floorStr} · Direct Lift [E]`,
      position: new THREE.Vector3(9.35, fy, -9.8),
      floor: fl,
      radius: 2.2,
    });
  }
  elevTopLedInst.instanceMatrix.needsUpdate = true;
  elevFloorLedInst.instanceMatrix.needsUpdate = true;
  bldgGroup.add(elevTopLedInst, elevFloorLedInst);

  // Detailed Illuminated Signs & Corridor Arrows on Hero Floors
  HERO_FLOORS.forEach((fl) => {
    const fy = FLOOR_HEIGHTS[fl];
    const fLabel = fl === 0 ? 'B1' : `F${fl}`;
    const fSub = fl === 0 ? 'PARKING' : fl === 20 ? 'ROOFTOP' : `FLOOR ${fl}`;

    const floorBadge = createSignMesh({
      w: 1.4,
      h: 0.54,
      d: 0.12,
      text: fLabel,
      subtext: fSub,
      bg: '#052e16',
      fg: '#4ade80',
      border: '#22c55e',
      cw: 256,
      ch: 112,
      fontPx: 44,
    });
    floorBadge.position.set(11.3, fy + 2.75, -11.35);
    bldgGroup.add(floorBadge);

    const elevSign = createSignMesh({
      w: 3.1,
      h: 0.72,
      d: 0.14,
      text: 'LIFT / ELEVATOR',
      bg: '#064e3b',
      fg: '#86efac',
      border: '#22c55e',
      cw: 512,
      ch: 128,
      fontPx: 48,
    });
    elevSign.position.set(11.3, fy + 3.58, -11.35);
    bldgGroup.add(elevSign);

    if (fl < 20) {
      const northInter = createSignMesh({
        w: 3.4,
        h: 0.56,
        d: 0.14,
        text: '← COVER   |   LIFT / ELEVATOR →',
        bg: '#0f172a',
        fg: '#4ade80',
        border: '#22c55e',
        cw: 640,
        ch: 112,
        fontPx: 34,
      });
      northInter.position.set(-1.6, fy + 3.85, -8.8);
      bldgGroup.add(northInter);
    }
  });

  // =========================================================================
  // 5. DESTRUCTIBLE & PICKUP FACTORY HELPERS
  // =========================================================================
  let destSeq = 1;
  let pickSeq = 1;

  const crateMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85, metalness: 0.05 });
  const crateGeo = new THREE.BoxGeometry(1.1, 1.0, 1.1);
  const explosiveMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: new THREE.Color('#991b1b'),
    emissiveIntensity: 0.45,
    roughness: 0.4,
    metalness: 0.4,
  });
  const canisterGeo = new THREE.CylinderGeometry(0.38, 0.42, 1.25, 12);
  const serverNodeMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: new THREE.Color('#0ea5e9'),
    emissiveIntensity: 1.2,
    metalness: 0.7,
    roughness: 0.3,
  });
  const serverNodeGeo = new THREE.BoxGeometry(0.9, 1.6, 0.9);
  const healthPickupMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: new THREE.Color('#10b981'),
    emissiveIntensity: 1.0,
    roughness: 0.25,
  });
  const ammoPickupMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: new THREE.Color('#38bdf8'),
    emissiveIntensity: 1.0,
    roughness: 0.25,
  });
  const pickupGeo = new THREE.BoxGeometry(0.45, 0.35, 0.35);

  const addDestructibleCrate = (
    x: number,
    floor: number,
    z: number,
    dropKind: 'health' | 'ammo' = 'ammo',
  ) => {
    const fy = FLOOR_HEIGHTS[floor];
    const mesh = new THREE.Mesh(crateGeo, crateMat);
    mesh.position.set(x, fy + 0.5, z);
    mesh.castShadow = false;
    bldgGroup.add(mesh);
    const col: AABB = { minX: x - 0.6, maxX: x + 0.6, minZ: z - 0.6, maxZ: z + 0.6, floor };
    colliders.push(col);
    coverSpots.push({ x, z: z + 1.1, floor, radius: 1.7 });
    destructibles.push({
      id: `crate_${destSeq++}`,
      mesh,
      position: mesh.position.clone(),
      floor,
      hp: 35,
      maxHp: 35,
      kind: 'crate',
      broken: false,
      hitRadius: 0.85,
      colliderRef: col,
      dropKind,
    });
  };

  const addExplosiveCanister = (x: number, floor: number, z: number) => {
    const fy = FLOOR_HEIGHTS[floor];
    const mesh = new THREE.Mesh(canisterGeo, explosiveMat);
    mesh.position.set(x, fy + 0.625, z);
    bldgGroup.add(mesh);
    const col: AABB = { minX: x - 0.45, maxX: x + 0.45, minZ: z - 0.45, maxZ: z + 0.45, floor };
    colliders.push(col);
    destructibles.push({
      id: `exp_${destSeq++}`,
      mesh,
      position: mesh.position.clone(),
      floor,
      hp: 25,
      maxHp: 25,
      kind: 'explosive',
      broken: false,
      hitRadius: 0.75,
      colliderRef: col,
    });
  };

  const addDestructibleGlassWall = (
    x: number,
    floor: number,
    z: number,
    w: number,
    d: number,
  ) => {
    const fy = FLOOR_HEIGHTS[floor];
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 3.4, d), mats.curtainGlass);
    mesh.position.set(x, fy + 1.7, z);
    bldgGroup.add(mesh);
    cameraCollisionMeshes.push(mesh);
    const col: AABB = {
      minX: x - w / 2 - 0.1,
      maxX: x + w / 2 + 0.1,
      minZ: z - d / 2 - 0.1,
      maxZ: z + d / 2 + 0.1,
      floor,
    };
    colliders.push(col);
    destructibles.push({
      id: `glass_${destSeq++}`,
      mesh,
      position: mesh.position.clone(),
      floor,
      hp: 20,
      maxHp: 20,
      kind: 'glass',
      broken: false,
      hitRadius: Math.max(w, d) * 0.55,
      colliderRef: col,
    });
  };

  const spawnDynamicPickup = (x: number, floor: number, z: number, kind: 'health' | 'ammo') => {
    const fy = FLOOR_HEIGHTS[floor] ?? 0.06;
    const mat = kind === 'health' ? healthPickupMat : ammoPickupMat;
    const mesh = new THREE.Mesh(pickupGeo, mat);
    mesh.position.set(x, fy + 0.55, z);
    scene.add(mesh);
    pickups.push({
      id: `pick_${pickSeq++}`,
      mesh,
      position: mesh.position.clone(),
      floor,
      kind,
      collected: false,
      note: kind === 'health' ? '+35 HP Trauma Medkit' : '+30 Pulse Reserve Ammo',
    });
  };

  // =========================================================================
  // 6. B1 UNDERGROUND PARKING GARAGE (floor = 0, y = -4.8)
  // =========================================================================
  const b1Y = FLOOR_HEIGHTS[0];
  // Concrete parking pillars (tactical cover)
  const b1Pillars: Array<[number, number]> = [
    [-6.0, 4.5],
    [2.5, 4.5],
    [-6.0, -3.5],
    [2.5, -3.5],
  ];
  b1Pillars.forEach(([px, pz]) => {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.8, 1.1), mats.concreteWall);
    pil.position.set(px, b1Y + 2.4, pz);
    bldgGroup.add(pil);
    cameraCollisionMeshes.push(pil);
    colliders.push({ minX: px - 0.65, maxX: px + 0.65, minZ: pz - 0.65, maxZ: pz + 0.65, floor: 0 });
    coverSpots.push({ x: px, z: pz + 1.2, floor: 0, radius: 1.9 });
    coverSpots.push({ x: px, z: pz - 1.2, floor: 0, radius: 1.9 });
  });

  // Concrete Jersey cover barriers in B1
  [
    [-1.5, 2.0],
    [6.5, -1.5],
  ].forEach(([bx, bz]) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.15, 0.65), mats.concreteWall);
    bar.position.set(bx, b1Y + 0.575, bz);
    bldgGroup.add(bar);
    colliders.push({ minX: bx - 1.5, maxX: bx + 1.5, minZ: bz - 0.4, maxZ: bz + 0.4, floor: 0 });
    coverSpots.push({ x: bx, z: bz + 1.0, floor: 0, radius: 2.0 });
  });

  // Security guard checkpoint desk & Level-1 Keycard in B1
  const b1Desk = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.95, 1.1), mats.darkWoodDesk);
  b1Desk.position.set(-6.0, b1Y + 0.475, -8.0);
  bldgGroup.add(b1Desk);
  colliders.push({ minX: -7.3, maxX: -4.7, minZ: -8.6, maxZ: -7.4, floor: 0 });
  interactables.push({
    id: 'keycard_l1',
    label: 'Take Level-1 Access Card',
    subLabel: 'Unlocks Grand Lobby & Floors 1–5 Elevator Access',
    position: new THREE.Vector3(-6.0, b1Y, -6.8),
    floor: 0,
    radius: 2.6,
  });

  addDestructibleCrate(-2.5, 0, -5.5, 'ammo');
  addDestructibleCrate(6.5, 0, 5.5, 'health');
  addExplosiveCanister(0.8, 0, -1.5);

  // =========================================================================
  // 7. FLOOR 1: GRAND CORPORATE LOBBY & RECEPTION (floor = 1)
  // =========================================================================
  const f1Y = FLOOR_HEIGHTS[1];
  const recDesk = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.1, 1.4), mats.darkWoodDesk);
  recDesk.position.set(0, f1Y + 0.55, 2.6);
  bldgGroup.add(recDesk);
  colliders.push({ minX: -3.4, maxX: 3.4, minZ: 1.8, maxZ: 3.4, floor: 1 });
  coverSpots.push({ x: 0, z: 4.1, floor: 1, radius: 3.2 });

  const recSign = createSignMesh({
    w: 3.4,
    h: 0.65,
    d: 0.12,
    text: 'APEXCORE RECEPTION · F1',
    bg: '#0f172a',
    fg: '#38bdf8',
    border: '#38bdf8',
  });
  recSign.position.set(0, f1Y + 3.4, 2.6);
  bldgGroup.add(recSign);

  interactables.push({
    id: 'lobby_terminal',
    label: 'Breach Lobby Security Terminal',
    subLabel: 'Override Floor 5 Elevator Lockdown [E]',
    position: new THREE.Vector3(0, f1Y, 4.0),
    floor: 1,
    radius: 2.6,
  });

  addDestructibleGlassWall(-6.5, 1, 0, 0.16, 5.0);
  addDestructibleCrate(6.8, 1, 5.5, 'ammo');
  addExplosiveCanister(6.5, 1, -2.5);

  // =========================================================================
  // 8. FLOOR 5: OPEN-PLAN CORPORATE COMBAT FLOOR (floor = 5)
  // =========================================================================
  const f5Y = FLOOR_HEIGHTS[5];
  [
    [-4.5, 3.0],
    [1.2, 3.0],
    [-4.5, -1.0],
    [1.2, -1.0],
    [-4.5, -5.0],
    [1.2, -5.0],
  ].forEach(([dx, dz]) => {
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.92, 1.15), mats.darkWoodDesk);
    desk.position.set(dx, f5Y + 0.46, dz);
    bldgGroup.add(desk);
    const mon = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.52, 0.05), mats.screenGlow);
    mon.position.set(dx, f5Y + 1.18, dz - 0.25);
    bldgGroup.add(mon);
    colliders.push({ minX: dx - 1.35, maxX: dx + 1.35, minZ: dz - 0.65, maxZ: dz + 0.65, floor: 5 });
    coverSpots.push({ x: dx, z: dz + 1.1, floor: 5, radius: 1.9 });
  });
  addDestructibleGlassWall(-1.6, 5, 0.8, 0.16, 4.8);
  addDestructibleCrate(7.5, 5, 4.0, 'health');
  addDestructibleCrate(-8.5, 5, -2.0, 'ammo');
  addExplosiveCanister(4.8, 5, -3.0);

  // =========================================================================
  // 9. FLOOR 10: MEETING & SECURITY COMMAND WING (floor = 10)
  // =========================================================================
  const f10Y = FLOOR_HEIGHTS[10];
  const f10Conf = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.95, 7.6), mats.darkWoodDesk);
  f10Conf.position.set(4.5, f10Y + 0.475, 0.5);
  bldgGroup.add(f10Conf);
  colliders.push({ minX: 2.6, maxX: 6.4, minZ: -3.4, maxZ: 4.4, floor: 10 });
  coverSpots.push({ x: 2.0, z: 0.5, floor: 10, radius: 2.4 });
  coverSpots.push({ x: 7.0, z: 0.5, floor: 10, radius: 2.4 });

  [-5.5, -5.5].forEach((bx, idx) => {
    const bz = idx === 0 ? 3.5 : -4.0;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.1, 0.6), mats.concreteWall);
    bar.position.set(bx, f10Y + 0.55, bz);
    bldgGroup.add(bar);
    colliders.push({ minX: bx - 1.6, maxX: bx + 1.6, minZ: bz - 0.4, maxZ: bz + 0.4, floor: 10 });
    coverSpots.push({ x: bx, z: bz + 1.0, floor: 10, radius: 2.0 });
  });

  interactables.push({
    id: 'keycard_l2',
    label: 'Claim Level-2 Security Card',
    subLabel: 'Unlocks Floor 15 Server Vault & Floors 10–18',
    position: new THREE.Vector3(5.5, f10Y, -4.5),
    floor: 10,
    radius: 2.7,
  });

  addDestructibleGlassWall(-1.2, 10, -2.5, 0.16, 6.0);
  addDestructibleCrate(-8.5, 10, 5.5, 'health');
  addDestructibleCrate(8.0, 10, 5.5, 'ammo');
  addExplosiveCanister(0.5, 10, -4.5);

  // =========================================================================
  // 10. FLOOR 15: HIGH-SECURITY BLUE SERVER VAULT (floor = 15)
  // =========================================================================
  const f15Y = FLOOR_HEIGHTS[15];
  const rackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.3 });
  const rackCoords: Array<[number, number]> = [
    [-7.5, -10.5],
    [-4.5, -10.5],
    [-7.5, -3.0],
    [-4.5, -3.0],
    [1.8, -3.0],
    [4.8, -3.0],
    [-7.5, 3.8],
    [1.8, 3.8],
  ];
  rackCoords.forEach(([rx, rz], idx) => {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.8, 1.2), rackMat);
    rack.position.set(rx, f15Y + 1.4, rz);
    bldgGroup.add(rack);
    const led = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.18, 0.05), serverNodeMat);
    led.position.set(rx, f15Y + 2.1, rz + 0.62);
    bldgGroup.add(led);
    colliders.push({ minX: rx - 0.85, maxX: rx + 0.85, minZ: rz - 0.7, maxZ: rz + 0.7, floor: 15 });
    coverSpots.push({ x: rx, z: rz + 1.25, floor: 15, radius: 1.9 });

    if (idx % 2 === 1) {
      const node = new THREE.Mesh(serverNodeGeo, serverNodeMat);
      node.position.set(rx + 1.4, f15Y + 0.8, rz);
      bldgGroup.add(node);
      destructibles.push({
        id: `srvnode_${destSeq++}`,
        mesh: node,
        position: node.position.clone(),
        floor: 15,
        hp: 30,
        maxHp: 30,
        kind: 'server_node',
        broken: false,
        hitRadius: 0.9,
      });
    }
  });

  const serverSign = createSignMesh({
    w: 3.4,
    h: 0.62,
    d: 0.12,
    text: 'FLOOR 15 · SERVER VAULT',
    bg: '#082f49',
    fg: '#38bdf8',
    border: '#38bdf8',
  });
  serverSign.position.set(-6.0, f15Y + 3.4, -13.6);
  bldgGroup.add(serverSign);

  interactables.push({
    id: 'f15_server_core',
    label: 'Decrypt Server Vault & Claim Master Keycard',
    subLabel: 'Extract criminal ledger & unlock Executive Floors 19–20',
    position: new THREE.Vector3(-6.0, f15Y, -8.5),
    floor: 15,
    radius: 2.8,
  });

  addDestructibleCrate(7.5, 15, 5.0, 'health');
  addDestructibleCrate(-2.0, 15, 6.5, 'ammo');
  addExplosiveCanister(0.2, 15, -0.5);

  // =========================================================================
  // 11. FLOOR 19: MR. KAMLESH'S EXECUTIVE SUITE (floor = 19)
  // =========================================================================
  const f19Y = FLOOR_HEIGHTS[19];
  const execPartition = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.6, 12.0), mats.curtainGlass);
  execPartition.position.set(-0.8, f19Y + 2.3, -7.2);
  bldgGroup.add(execPartition);
  cameraCollisionMeshes.push(execPartition);
  colliders.push({ minX: -1.0, maxX: -0.6, minZ: -13.4, maxZ: -1.0, floor: 19 });

  const kamleshDesk = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.95, 1.5), mats.darkWoodDesk);
  kamleshDesk.position.set(-5.8, f19Y + 0.475, -7.5);
  bldgGroup.add(kamleshDesk);
  cameraCollisionMeshes.push(kamleshDesk);
  colliders.push({ minX: -7.7, maxX: -3.9, minZ: -8.3, maxZ: -6.7, floor: 19 });
  coverSpots.push({ x: -5.8, z: -5.9, floor: 19, radius: 2.5 });

  const safeBody = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.6, 1.0), mats.brushedSteel);
  safeBody.position.set(-9.2, f19Y + 0.8, -12.8);
  bldgGroup.add(safeBody);
  const safeDoor = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.4, 0.1), mats.goldTrim);
  safeDoor.position.set(-9.2, f19Y + 0.8, -12.26);
  bldgGroup.add(safeDoor);
  colliders.push({ minX: -9.8, maxX: -8.6, minZ: -13.4, maxZ: -12.2, floor: 19 });

  const f19Board = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, 7.2), mats.darkWoodDesk);
  f19Board.position.set(5.2, f19Y + 0.45, 1.8);
  bldgGroup.add(f19Board);
  cameraCollisionMeshes.push(f19Board);
  colliders.push({ minX: 3.4, maxX: 7.0, minZ: -1.9, maxZ: 5.5, floor: 19 });
  coverSpots.push({ x: 2.8, z: 1.8, floor: 19, radius: 2.6 });

  const execSign = createSignMesh({
    w: 3.6,
    h: 0.65,
    d: 0.12,
    text: 'MR. KAMLESH EXECUTIVE SUITE · F19',
    bg: '#1e1b4b',
    fg: '#fbbf24',
    border: '#f59e0b',
  });
  execSign.position.set(-5.8, f19Y + 3.4, -13.6);
  bldgGroup.add(execSign);

  interactables.push({
    id: 'kamlesh_vault_terminal',
    label: 'Crack Kamlesh’s Syndicate Vault',
    subLabel: 'Inspect criminal files & choose how to expose him [E]',
    position: new THREE.Vector3(-5.8, f19Y, -6.0),
    floor: 19,
    radius: 2.8,
  });

  addDestructibleGlassWall(1.6, 19, -4.5, 4.0, 0.16);
  addDestructibleCrate(-8.0, 19, 5.5, 'health');
  addDestructibleCrate(8.0, 19, 6.0, 'ammo');
  addExplosiveCanister(1.5, 19, 1.5);

  // Interactive & Overturnable Executive Office Props (Chairs, Side Tables, Trophy Stands, Monitor)
  const execProps: ExecOfficeProp[] = [];
  const execLeatherMat = new THREE.MeshStandardMaterial({ color: 0x1e1b24, roughness: 0.45, metalness: 0.12 });
  const execChromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.85 });
  const execLampMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: new THREE.Color('#f59e0b'),
    emissiveIntensity: 1.2,
    roughness: 0.25,
  });
  const execPaperStackMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.8 });

  const addExecChair = (id: string, x: number, z: number, rotY: number) => {
    const grp = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.08, 10), execChromeMat);
    base.position.y = 0.04;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.4, 8), execChromeMat);
    stem.position.y = 0.24;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.11, 0.56), execLeatherMat);
    seat.position.y = 0.48;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.11), execLeatherMat);
    back.position.set(0, 0.84, -0.23);
    grp.add(base, stem, seat, back);
    grp.position.set(x, f19Y, z);
    grp.rotation.y = rotY;
    bldgGroup.add(grp);
    execProps.push({
      id,
      mesh: grp,
      homePos: new THREE.Vector3(x, f19Y, z),
      homeRotY: rotY,
      knocked: false,
      vel: new THREE.Vector3(),
      rotVelX: 0,
      rotVelZ: 0,
      targetTiltX: 0,
      targetTiltZ: 0,
      radius: 0.75,
    });
  };

  addExecChair('exec_boss_chair', -5.8, -8.8, 0);
  addExecChair('exec_guest_chair_1', -4.7, -5.8, Math.PI * 0.9);
  addExecChair('exec_guest_chair_2', -6.9, -5.8, -Math.PI * 0.9);
  addExecChair('exec_board_chair_1', 2.8, 0.5, Math.PI / 2);
  addExecChair('exec_board_chair_2', 2.8, 3.2, Math.PI / 2);

  const addExecLampStand = (id: string, x: number, z: number) => {
    const grp = new THREE.Group();
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.9, 0.55), mats.darkWoodDesk);
    plinth.position.y = 0.45;
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.34, 10), execLampMat);
    shade.position.y = 1.15;
    const stack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.24), execPaperStackMat);
    stack.position.set(0.08, 0.94, 0.08);
    grp.add(plinth, shade, stack);
    grp.position.set(x, f19Y, z);
    bldgGroup.add(grp);
    execProps.push({
      id,
      mesh: grp,
      homePos: new THREE.Vector3(x, f19Y, z),
      homeRotY: 0,
      knocked: false,
      vel: new THREE.Vector3(),
      rotVelX: 0,
      rotVelZ: 0,
      targetTiltX: 0,
      targetTiltZ: 0,
      radius: 0.85,
    });
  };
  addExecLampStand('exec_stand_1', -2.5, -1.8);
  addExecLampStand('exec_stand_2', 0.4, 4.8);

  // Executive Desk Monitor + Document Stack Prop
  const deskPropGrp = new THREE.Group();
  const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.48, 0.06), mats.brushedSteel);
  monitor.position.set(0, 0.28, 0);
  const stackOnDesk = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.09, 0.28), execPaperStackMat);
  stackOnDesk.position.set(0.95, 0.05, 0.1);
  deskPropGrp.add(monitor, stackOnDesk);
  deskPropGrp.position.set(-5.8, f19Y + 0.95, -7.5);
  bldgGroup.add(deskPropGrp);
  execProps.push({
    id: 'exec_desk_monitor',
    mesh: deskPropGrp,
    homePos: new THREE.Vector3(-5.8, f19Y + 0.95, -7.5),
    homeRotY: 0,
    knocked: false,
    vel: new THREE.Vector3(),
    rotVelX: 0,
    rotVelZ: 0,
    targetTiltX: 0,
    targetTiltZ: 0,
    radius: 1.5,
  });

  // Instanced Scattered & Fluttering Executive Papers (96 crisp sheets on Floor 19)
  const PAPER_COUNT = 96;
  const paperGeo = new THREE.PlaneGeometry(0.24, 0.32);
  const paperMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const paperMesh = new THREE.InstancedMesh(paperGeo, paperMat, PAPER_COUNT);
  paperMesh.frustumCulled = false;
  scene.add(paperMesh);

  interface PaperParticle {
    active: boolean;
    settled: boolean;
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    rot: THREE.Euler;
    rotVel: THREE.Vector3;
  }
  const papers: PaperParticle[] = [];
  const _paperDummy = new THREE.Object3D();
  for (let i = 0; i < PAPER_COUNT; i++) {
    papers.push({
      active: false,
      settled: false,
      pos: new THREE.Vector3(0, -100, 0),
      vel: new THREE.Vector3(),
      rot: new THREE.Euler(-Math.PI / 2, 0, 0),
      rotVel: new THREE.Vector3(),
    });
    _paperDummy.position.set(0, -100, 0);
    _paperDummy.updateMatrix();
    paperMesh.setMatrixAt(i, _paperDummy.matrix);
  }
  paperMesh.instanceMatrix.needsUpdate = true;

  let paperCursor = 0;
  const scatterExecPapers = (origin: THREE.Vector3, count = 14, force = 4.6) => {
    for (let i = 0; i < count; i++) {
      const p = papers[paperCursor];
      paperCursor = (paperCursor + 1) % PAPER_COUNT;
      p.active = true;
      p.settled = false;
      p.pos.set(
        origin.x + (Math.random() - 0.5) * 1.1,
        Math.max(f19Y + 0.4, origin.y + 0.6 + Math.random() * 0.6),
        origin.z + (Math.random() - 0.5) * 1.1,
      );
      const ang = Math.random() * Math.PI * 2;
      const spd = force * (0.4 + Math.random() * 0.85);
      p.vel.set(Math.cos(ang) * spd, 2.2 + Math.random() * 3.2, Math.sin(ang) * spd);
      p.rot.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      p.rotVel.set((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
    }
  };

  const impactExecPropsNear = (
    origin: THREE.Vector3,
    radius: number,
    impulseDir: THREE.Vector3,
  ): number => {
    let hitCount = 0;
    const dirLen = Math.hypot(impulseDir.x, impulseDir.z) || 1;
    const ux = impulseDir.x / dirLen;
    const uz = impulseDir.z / dirLen;
    for (const ep of execProps) {
      if (ep.knocked) continue;
      const dist = Math.hypot(ep.mesh.position.x - origin.x, ep.mesh.position.z - origin.z);
      if (dist <= radius + ep.radius) {
        ep.knocked = true;
        ep.vel.set(ux * 3.8 + (Math.random() - 0.5) * 1.5, 0, uz * 3.8 + (Math.random() - 0.5) * 1.5);
        ep.targetTiltX = (Math.random() > 0.5 ? 1 : -1) * 1.38;
        ep.targetTiltZ = (Math.random() - 0.5) * 0.65;
        hitCount++;
      }
    }
    if (hitCount > 0) {
      scatterExecPapers(origin, 18, 5.2);
    }
    return hitCount;
  };

  const updateExecOfficeFX = (dt: number) => {
    for (const ep of execProps) {
      if (!ep.knocked) continue;
      ep.mesh.position.x = THREE.MathUtils.clamp(ep.mesh.position.x + ep.vel.x * dt, -12.6, 12.6);
      ep.mesh.position.z = THREE.MathUtils.clamp(ep.mesh.position.z + ep.vel.z * dt, -12.6, 10.6);
      ep.vel.multiplyScalar(Math.exp(-5.5 * dt));
      ep.mesh.rotation.x = THREE.MathUtils.damp(ep.mesh.rotation.x, ep.targetTiltX, 9, dt);
      ep.mesh.rotation.z = THREE.MathUtils.damp(ep.mesh.rotation.z, ep.targetTiltZ, 9, dt);
    }

    let dirty = false;
    for (let i = 0; i < PAPER_COUNT; i++) {
      const p = papers[i];
      if (!p.active || p.settled) continue;
      dirty = true;
      p.vel.y -= 5.8 * dt;
      p.vel.x *= Math.exp(-1.9 * dt);
      p.vel.z *= Math.exp(-1.9 * dt);
      p.pos.x = THREE.MathUtils.clamp(p.pos.x + p.vel.x * dt, -13.0, 13.0);
      p.pos.z = THREE.MathUtils.clamp(p.pos.z + p.vel.z * dt, -13.0, 11.2);
      p.pos.y += p.vel.y * dt;
      // Gentle aerodynamic flutter as paper falls
      p.pos.x += Math.sin(p.pos.y * 6 + i) * 0.45 * dt;
      p.rot.x += p.rotVel.x * dt;
      p.rot.y += p.rotVel.y * dt;
      p.rot.z += p.rotVel.z * dt;

      const settleY = f19Y + 0.03 + (i % 7) * 0.004;
      if (p.pos.y <= settleY) {
        p.pos.y = settleY;
        p.rot.set(-Math.PI / 2 + (Math.random() - 0.5) * 0.08, 0, Math.random() * Math.PI * 2);
        p.settled = true;
      }

      _paperDummy.position.copy(p.pos);
      _paperDummy.rotation.copy(p.rot);
      _paperDummy.updateMatrix();
      paperMesh.setMatrixAt(i, _paperDummy.matrix);
    }
    if (dirty) {
      paperMesh.instanceMatrix.needsUpdate = true;
    }
  };

  const resetExecOfficeProps = () => {
    for (const ep of execProps) {
      ep.knocked = false;
      ep.mesh.position.copy(ep.homePos);
      ep.mesh.rotation.set(0, ep.homeRotY, 0);
      ep.vel.set(0, 0, 0);
      ep.targetTiltX = 0;
      ep.targetTiltZ = 0;
    }
    for (let i = 0; i < PAPER_COUNT; i++) {
      const p = papers[i];
      p.active = false;
      p.settled = false;
      p.pos.set(0, -100, 0);
      _paperDummy.position.set(0, -100, 0);
      _paperDummy.updateMatrix();
      paperMesh.setMatrixAt(i, _paperDummy.matrix);
    }
    paperMesh.instanceMatrix.needsUpdate = true;
  };

  // Single pooled interior floor light (replaces 6 static PointLights to cut shader cost)
  const pooledInteriorLight = new THREE.PointLight(0x93c5fd, 1.0, 34, 1.3);
  pooledInteriorLight.position.set(0, FLOOR_HEIGHTS[0] + 4.2, -1);
  scene.add(pooledInteriorLight);
  interiorLights.push(pooledInteriorLight);

  const setActiveFloorLight = (floor: number) => {
    const fy = FLOOR_HEIGHTS[floor] ?? 0.06;
    if (floor >= 20) {
      pooledInteriorLight.intensity = 0;
      return;
    }
    if (floor === 0) {
      pooledInteriorLight.color.setHex(0x93c5fd);
      pooledInteriorLight.intensity = 1.0;
      pooledInteriorLight.position.set(0, fy + 4.2, -1);
    } else if (floor === 1) {
      pooledInteriorLight.color.setHex(0xfef3c7);
      pooledInteriorLight.intensity = 1.0;
      pooledInteriorLight.position.set(0, fy + 4.3, 1.5);
    } else if (floor === 15) {
      pooledInteriorLight.color.setHex(0x38bdf8);
      pooledInteriorLight.intensity = 1.2;
      pooledInteriorLight.position.set(-2, fy + 4.2, -3);
    } else if (floor === 19 || floor === 10) {
      pooledInteriorLight.color.setHex(0xfef3c7);
      pooledInteriorLight.intensity = 1.0;
      pooledInteriorLight.position.set(0, fy + 4.3, -1.5);
    } else {
      pooledInteriorLight.color.setHex(0xe0f2fe);
      pooledInteriorLight.intensity = 0.95;
      pooledInteriorLight.position.set(0, fy + 4.3, -1);
    }
  };

  const setExecBossLight = (phase: number, time: number, postFightExhausted = false) => {
    pooledInteriorLight.position.set(-1.5, f19Y + 4.3, -2.0);
    if (postFightExhausted) {
      pooledInteriorLight.color.setHex(0x93c5fd);
      pooledInteriorLight.intensity = 0.58 + Math.sin(time * 2.2) * 0.06;
      return;
    }
    if (phase >= 3) {
      // Phase 3: frantic storm-crimson emergency flicker
      const pulse = 0.72 + Math.abs(Math.sin(time * 13.0)) * 0.65;
      pooledInteriorLight.color.setHex(Math.sin(time * 19.0) > 0.4 ? 0xef4444 : 0xf97316);
      pooledInteriorLight.intensity = pulse;
    } else if (phase === 2) {
      // Phase 2: volatile warm amber & occasional electrical dip
      const dip = Math.sin(time * 17.0) > 0.88 ? 0.45 : 1.08;
      pooledInteriorLight.color.setHex(0xfb923c);
      pooledInteriorLight.intensity = dip;
    } else {
      // Phase 1: tense warm executive tungsten
      pooledInteriorLight.color.setHex(0xfef3c7);
      pooledInteriorLight.intensity = 1.05;
    }
  };

  // =========================================================================
  // 12. FLOOR 20: SKYSCRAPER ROOFTOP & HELIPAD BOSS ARENA (floor = 20, y = 95.06)
  // =========================================================================
  const f20Y = FLOOR_HEIGHTS[20];
  const railFront = new THREE.Mesh(new THREE.BoxGeometry(28, 1.2, 0.14), mats.curtainGlass);
  railFront.position.set(0, f20Y + 0.6, 11.8);
  const railBack = new THREE.Mesh(new THREE.BoxGeometry(28, 1.2, 0.14), mats.curtainGlass);
  railBack.position.set(0, f20Y + 0.6, -13.8);
  const railLeft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.2, 25.8), mats.curtainGlass);
  railLeft.position.set(-13.8, f20Y + 0.6, -1);
  const railRight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.2, 25.8), mats.curtainGlass);
  railRight.position.set(13.8, f20Y + 0.6, -1);
  bldgGroup.add(railFront, railBack, railLeft, railRight);
  cameraCollisionMeshes.push(railFront, railBack, railLeft, railRight);

  // Glowing Helipad Landing Ring & "H" Mark at Center
  const heliRing = new THREE.Mesh(
    new THREE.RingGeometry(4.8, 5.2, 32),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide }),
  );
  heliRing.rotation.x = -Math.PI / 2;
  heliRing.position.set(-1.0, f20Y + 0.04, 0.5);
  bldgGroup.add(heliRing);

  const heliBarMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const hLeft = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 4.2), heliBarMat);
  hLeft.position.set(-2.3, f20Y + 0.04, 0.5);
  const hRight = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 4.2), heliBarMat);
  hRight.position.set(0.3, f20Y + 0.04, 0.5);
  const hMid = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.04, 0.55), heliBarMat);
  hMid.position.set(-1.0, f20Y + 0.04, 0.5);
  bldgGroup.add(hLeft, hRight, hMid);

  // Tactical Rooftop Concrete Cover & HVAC Cover Units around Boss Arena
  const roofCoverCoords: Array<[number, number, number, number]> = [
    [-7.5, 4.5, 2.8, 1.2],
    [5.5, 4.5, 2.8, 1.2],
    [-7.5, -5.5, 2.8, 1.2],
    [5.5, -5.5, 2.8, 1.2],
  ];
  roofCoverCoords.forEach(([cx, cz, cw, cd]) => {
    const blk = new THREE.Mesh(new THREE.BoxGeometry(cw, 1.25, cd), mats.concreteWall);
    blk.position.set(cx, f20Y + 0.625, cz);
    bldgGroup.add(blk);
    cameraCollisionMeshes.push(blk);
    colliders.push({
      minX: cx - cw / 2 - 0.1,
      maxX: cx + cw / 2 + 0.1,
      minZ: cz - cd / 2 - 0.1,
      maxZ: cz + cd / 2 + 0.1,
      floor: 20,
    });
    coverSpots.push({ x: cx, z: cz + 1.2, floor: 20, radius: 2.2 });
    coverSpots.push({ x: cx, z: cz - 1.2, floor: 20, radius: 2.2 });
  });

  addDestructibleCrate(-10.5, 20, 0, 'health');
  addDestructibleCrate(8.5, 20, 0, 'ammo');
  addExplosiveCanister(-4.0, 20, -4.5);
  addExplosiveCanister(3.0, 20, -4.5);

  interactables.push({
    id: 'rooftop_finale_console',
    label: 'Access Rooftop Command Uplink',
    subLabel: 'Decide ApexCore’s fate & trigger Story Ending [E]',
    position: new THREE.Vector3(0, f20Y, 9.2),
    floor: 20,
    radius: 3.2,
  });

  // Bonus Encrypted Evidence Drives across skyscraper floors
  const evMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: new THREE.Color('#f59e0b'),
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const evCoords: Array<[number, number, number, string]> = [
    [6.5, 0, -9.5, 'Recovered Encrypted Syndicate Drive #1 (+250 pts)'],
    [-8.5, 1, -7.5, 'Recovered Encrypted Syndicate Drive #2 (+250 pts)'],
    [7.8, 5, -7.5, 'Recovered Encrypted Syndicate Drive #3 (+250 pts)'],
    [-8.5, 15, 6.5, 'Recovered Encrypted Syndicate Drive #4 (+250 pts)'],
  ];
  evCoords.forEach(([ex, efl, ez, note], idx) => {
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), evMat);
    mesh.position.set(ex, FLOOR_HEIGHTS[efl] + 0.75, ez);
    scene.add(mesh);
    pickups.push({
      id: `evidence_${idx}`,
      mesh,
      position: mesh.position.clone(),
      floor: efl,
      kind: 'evidence',
      collected: false,
      note,
    });
  });

  // Objective Ground Ring Markers on non-elevator interactables
  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });
  const beaconRingGeo = new THREE.RingGeometry(0.45, 0.62, 24);
  interactables.forEach((item) => {
    if (!item.id.startsWith('elevator_')) {
      const ring = new THREE.Mesh(beaconRingGeo, beaconMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(item.position.x, item.position.y + 0.05, item.position.z);
      ring.visible = false;
      scene.add(ring);
      item.markerMesh = ring;
    }
  });

  // =========================================================================
  // 13. DESIGNATED COMBAT ENTRANCES & DOORWAYS (Visible Wave Spawners)
  // =========================================================================
  const doorFrameMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.72,
    roughness: 0.35,
  });
  const idleBeaconMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    emissive: new THREE.Color('#f59e0b'),
    emissiveIntensity: 0.12,
    roughness: 0.3,
  });
  const activeBeaconMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    emissive: new THREE.Color('#ef4444'),
    emissiveIntensity: 1.6,
    roughness: 0.3,
  });
  const doorBeaconGeo = new THREE.BoxGeometry(2.0, 0.14, 0.18);
  const doorPostGeo = new THREE.BoxGeometry(0.16, 2.9, 0.24);

  const entranceSpecs: Array<{
    id: string;
    label: string;
    sx: number;
    sz: number;
    ex: number;
    ez: number;
    rotY: number;
  }> = [
    { id: 'nw_door', label: 'NW Security Doorway', sx: -11.4, sz: -11.4, ex: -8.6, ez: -8.6, rotY: Math.PI / 4 },
    { id: 'north_corridor', label: 'North Corridor Access', sx: -0.8, sz: -12.1, ex: -0.8, ez: -8.6, rotY: 0 },
    { id: 'ne_door', label: 'NE Service Door', sx: 6.2, sz: -12.0, ex: 5.2, ez: -8.4, rotY: 0 },
    { id: 'west_stair_door', label: 'West Stairwell Entry', sx: -12.0, sz: 0.5, ex: -8.6, ez: 0.5, rotY: Math.PI / 2 },
    { id: 'east_hall', label: 'East Corridor Entry', sx: 11.6, sz: 1.0, ex: 8.4, ez: 1.0, rotY: Math.PI / 2 },
    { id: 'sw_door', label: 'SW Fire Exit Door', sx: -11.2, sz: 9.8, ex: -8.2, ez: 7.4, rotY: -Math.PI / 4 },
    { id: 'se_door', label: 'SE Atrium Doorway', sx: 11.0, sz: 9.8, ex: 8.0, ez: 7.4, rotY: Math.PI / 4 },
  ];

  const combatFloorList = Array.from({ length: 21 }, (_, idx) => idx);
  combatFloorList.forEach((fl) => {
    const fy = FLOOR_HEIGHTS[fl];
    const isHero = HERO_FLOORS.includes(fl);
    entranceSpecs.forEach((spec) => {
      const beaconMesh = new THREE.Mesh(doorBeaconGeo, idleBeaconMat);
      beaconMesh.position.set(spec.sx, fy + 2.85, spec.sz);
      beaconMesh.rotation.y = spec.rotY;
      bldgGroup.add(beaconMesh);

      if (isHero && fl < 20) {
        const frameGroup = new THREE.Group();
        frameGroup.position.set(spec.sx, fy, spec.sz);
        frameGroup.rotation.y = spec.rotY;
        const leftPost = new THREE.Mesh(doorPostGeo, doorFrameMat);
        leftPost.position.set(-1.05, 1.45, 0);
        const rightPost = new THREE.Mesh(doorPostGeo, doorFrameMat);
        rightPost.position.set(1.05, 1.45, 0);
        frameGroup.add(leftPost, rightPost);
        bldgGroup.add(frameGroup);
      }

      combatEntrances.push({
        id: `${spec.id}_f${fl}`,
        label: spec.label,
        floor: fl,
        spawnPos: new THREE.Vector3(spec.sx, fy, spec.sz),
        entryPos: new THREE.Vector3(spec.ex, fy, spec.ez),
        beaconMesh,
      });
    });
  });

  // =========================================================================
  // 14. VOLUMETRIC LIGHT SHAFTS & LAZY PLANAR FLOOR REFLECTIONS
  // =========================================================================
  const volumetricGroup = new THREE.Group();
  const makeVolBeamMat = (colorHex: number, opacity: number) =>
    new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float vert = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.08, vUv.y);
          float horiz = sin(vUv.x * 3.14159265);
          float alpha = vert * horiz * horiz * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

  // Grand Lobby (Floor 1) front entrance shafts
  const lobbyRayMat = makeVolBeamMat(0xffdca8, 0.12);
  const f1RayY = FLOOR_HEIGHTS[1];
  [-3.8, 0, 3.8].forEach((rx) => {
    const shaft = new THREE.Mesh(new THREE.ConeGeometry(2.6, 8.5, 16, 1, true), lobbyRayMat);
    shaft.position.set(rx, f1RayY + 2.8, 7.2);
    shaft.rotation.x = -0.68;
    volumetricGroup.add(shaft);
  });

  // Executive Office (Floor 19) panoramic amber-slate beams
  const execRayMat = makeVolBeamMat(0xf5b971, 0.14);
  [-5.2, 2.2].forEach((rx) => {
    const shaft = new THREE.Mesh(new THREE.ConeGeometry(2.8, 9.2, 16, 1, true), execRayMat);
    shaft.position.set(rx, f19Y + 2.9, 6.2);
    shaft.rotation.x = -0.78;
    shaft.rotation.z = rx < 0 ? 0.18 : -0.18;
    volumetricGroup.add(shaft);
  });

  // Rooftop (Floor 20) angled sky searchlights
  const roofRayMat = makeVolBeamMat(0x7dd3fc, 0.16);
  [[-10.5, -10.5, 0.25], [10.5, -10.5, -0.25]].forEach(([sx, sz, tilt]) => {
    const beam = new THREE.Mesh(new THREE.ConeGeometry(2.4, 24, 16, 1, true), roofRayMat);
    beam.position.set(sx, f20Y + 11.5, sz);
    beam.rotation.z = tilt;
    beam.rotation.x = 0.18;
    volumetricGroup.add(beam);
  });
  volumetricGroup.visible = false;
  scene.add(volumetricGroup);

  // Lazy Planar Floor Reflectors (only instantiated if user enables Planar Reflection)
  let lobbyReflector: Reflector | null = null;
  let execReflector: Reflector | null = null;
  const setPlanarReflectionEnabled = (enabled: boolean, floor: number, isLowPower: boolean) => {
    if (!enabled) {
      if (lobbyReflector) lobbyReflector.visible = false;
      if (execReflector) execReflector.visible = false;
      return;
    }
    const res = isLowPower ? 256 : 512;
    if (floor === 1) {
      if (!lobbyReflector) {
        lobbyReflector = new Reflector(new THREE.PlaneGeometry(24, 20), {
          clipBias: 0.004,
          textureWidth: res,
          textureHeight: res,
          color: 0x334155,
        });
        lobbyReflector.rotation.x = -Math.PI / 2;
        lobbyReflector.position.set(0, FLOOR_HEIGHTS[1] + 0.015, 0);
        const rMat = lobbyReflector.material as THREE.ShaderMaterial;
        rMat.transparent = true;
        rMat.opacity = 0.32;
        scene.add(lobbyReflector);
      }
      lobbyReflector.visible = true;
      if (execReflector) execReflector.visible = false;
    } else if (floor === 19) {
      if (!execReflector) {
        execReflector = new Reflector(new THREE.PlaneGeometry(24, 21), {
          clipBias: 0.004,
          textureWidth: res,
          textureHeight: res,
          color: 0x473527,
        });
        execReflector.rotation.x = -Math.PI / 2;
        execReflector.position.set(0, f19Y + 0.015, -1);
        const rMat = execReflector.material as THREE.ShaderMaterial;
        rMat.transparent = true;
        rMat.opacity = 0.28;
        scene.add(execReflector);
      }
      execReflector.visible = true;
      if (lobbyReflector) lobbyReflector.visible = false;
    } else {
      if (lobbyReflector) lobbyReflector.visible = false;
      if (execReflector) execReflector.visible = false;
    }
  };

  // Freeze static architectural matrices so the CPU skips multiplying hundreds of stationary meshes per frame
  const dynamicBldgObjects = new Set<THREE.Object3D>([
    slidingDoorLeft,
    slidingDoorRight,
    elevatorCab,
    safeDoor,
    ...execProps.map((ep) => ep.mesh),
    ...destructibles.map((dp) => dp.mesh),
    ...pickups.map((pk) => pk.mesh),
  ]);
  for (const child of bldgGroup.children) {
    if (dynamicBldgObjects.has(child)) continue;
    child.traverse((obj) => {
      if (dynamicBldgObjects.has(obj)) return;
      obj.matrixAutoUpdate = false;
      obj.updateMatrix();
    });
  }

  return {
    colliders,
    cameraCollisionMeshes,
    interactables,
    destructibles,
    pickups,
    coverSpots,
    combatEntrances,
    ramps,
    vehicles,
    slidingDoors: { left: slidingDoorLeft, right: slidingDoorRight },
    elevatorCab,
    streetLights,
    lampBulbs,
    interiorLights,
    idleBeaconMat,
    activeBeaconMat,
    setActiveFloorLight,
    setExecBossLight,
    execProps,
    scatterExecPapers,
    impactExecPropsNear,
    updateExecOfficeFX,
    resetExecOfficeProps,
    confettiOrigin: new THREE.Vector3(5.2, f19Y + 3.2, -1.5),
    rooftopConfettiOrigin: new THREE.Vector3(0, f20Y + 3.2, 6.0),
    safeDoor,
    setHighContrastSigns: (enabled: boolean) => {
      signUpdaters.forEach((fn) => fn(enabled));
    },
    setVolumetricLightEnabled: (enabled: boolean) => {
      volumetricGroup.visible = enabled;
    },
    setPlanarReflectionEnabled,
    setPaperFXVisible: (enabled: boolean) => {
      paperMesh.visible = enabled;
    },
    spawnDynamicPickup,
  };
}
