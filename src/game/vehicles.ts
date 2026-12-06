import * as THREE from 'three';

export interface VehicleObject {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Group[];
  frontLeftPivot: THREE.Group;
  frontRightPivot: THREE.Group;
  headlightMeshes: THREE.Mesh[];
  position: THREE.Vector3;
  yaw: number;
  speed: number;
  steerAngle: number;
  isDrivable: boolean;
}

export function createSportsSedan(
  paintColor: number,
  isSoftwareGl: boolean,
  isDrivable = true,
): VehicleObject {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.35, 4.7),
    new THREE.MeshBasicMaterial({
      color: 0x040507,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  const carPaintMat = new THREE.MeshPhysicalMaterial({
    color: paintColor,
    metalness: 0.85,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x15181f,
    roughness: 0.6,
    metalness: 0.35,
  });

  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    metalness: 0.96,
    roughness: 0.14,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    metalness: 0.1,
    roughness: 0.06,
    transparent: true,
    opacity: isSoftwareGl ? 0.65 : 0.55,
    clearcoat: 1.0,
  });

  // 1. Sculpted Lower Chassis
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.52, 4.35), carPaintMat);
  lowerHull.position.y = 0.56;
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  bodyGroup.add(lowerHull);

  // 2. Front Hood Slope & Splitter
  const frontSplitter = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.1, 0.35), trimMat);
  frontSplitter.position.set(0, 0.28, 2.08);
  bodyGroup.add(frontSplitter);

  // 3. Cabin Greenhouse
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.48, 2.15), glassMat);
  cabin.position.set(0, 1.02, -0.18);
  cabin.castShadow = true;
  bodyGroup.add(cabin);

  // Roof cap
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 1.55), carPaintMat);
  roof.position.set(0, 1.26, -0.22);
  roof.castShadow = true;
  bodyGroup.add(roof);

  // 4. Side Mirrors
  [-1, 1].forEach((side) => {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.14), carPaintMat);
    mirror.position.set(side * 1.03, 0.88, 0.56);
    bodyGroup.add(mirror);
  });

  // 5. Rear Spoiler
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.06, 0.24), trimMat);
  spoiler.position.set(0, 0.92, -2.02);
  bodyGroup.add(spoiler);

  // 6. LED Headlights & Taillights
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color('#e0f2fe'),
    emissiveIntensity: 1.8,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: new THREE.Color('#ef4444'),
    emissiveIntensity: 1.5,
  });

  const headlightMeshes: THREE.Mesh[] = [];
  [-0.68, 0.68].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.06), headMat);
    hl.position.set(x, 0.58, 2.18);
    bodyGroup.add(hl);
    headlightMeshes.push(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.06), tailMat);
    tl.position.set(x, 0.62, -2.18);
    bodyGroup.add(tl);
  });

  // Front grille
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.2, 0.05), trimMat);
  grille.position.set(0, 0.44, 2.18);
  bodyGroup.add(grille);

  // 7. 4 Wheel Assemblies (Tire + Alloy Rim)
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.85 });
  const buildWheel = (): THREE.Group => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 20), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    wg.add(tire);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.25, 12), chromeMat);
    rim.rotation.z = Math.PI / 2;
    wg.add(rim);
    return wg;
  };

  const flWheel = buildWheel();
  const frWheel = buildWheel();
  const rlWheel = buildWheel();
  const rrWheel = buildWheel();

  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(-0.92, 0.34, 1.34);
  frontLeftPivot.add(flWheel);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(0.92, 0.34, 1.34);
  frontRightPivot.add(frWheel);

  rlWheel.position.set(-0.92, 0.34, -1.34);
  rrWheel.position.set(0.92, 0.34, -1.34);

  root.add(frontLeftPivot, frontRightPivot, rlWheel, rrWheel);

  return {
    root,
    bodyGroup,
    wheels: [flWheel, frWheel, rlWheel, rrWheel],
    frontLeftPivot,
    frontRightPivot,
    headlightMeshes,
    position: new THREE.Vector3(),
    yaw: 0,
    speed: 0,
    steerAngle: 0,
    isDrivable,
  };
}
