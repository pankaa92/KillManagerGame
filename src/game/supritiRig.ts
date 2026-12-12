import * as THREE from 'three';
import type { CharacterRig } from './characters';
import { getSupritiMaterials, SupritiMaterialSet } from './supritiTextures';

function createSculptedHeadGeometry(radialSegs: number, heightSegs: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.118, radialSegs, heightSegs, -Math.PI / 2, Math.PI * 2);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Proportions: slightly oval cranium
    x *= 0.90;
    y *= 1.12;
    z *= 0.98;

    // Taper lower jawline & chin gracefully (avoid boxy jaw)
    if (y < -0.015) {
      const t = Math.min(1, (-0.015 - y) / 0.11);
      x *= 1.0 - t * 0.30;
      if (z > 0) {
        // Subtle chin projection + tapered lower face
        z *= 1.0 - t * 0.14;
      } else {
        z *= 1.0 - t * 0.25;
      }
    }

    // Subtle cheekbone contour on upper-mid front face
    if (z > 0.045) {
      const cheekMask =
        Math.exp(-Math.pow((y + 0.012) / 0.032, 2)) *
        Math.exp(-Math.pow((Math.abs(x) - 0.056) / 0.032, 2));
      z += cheekMask * 0.012;
      x += Math.sign(x) * cheekMask * 0.005;

      // Recessed orbital eye sockets for natural depth
      const eyeMask =
        Math.exp(-Math.pow((y - 0.016) / 0.022, 2)) *
        Math.exp(-Math.pow((Math.abs(x) - 0.034) / 0.020, 2));
      z -= eyeMask * 0.015;

      // Sculpted nose bridge & refined nasal tip
      const noseX = Math.exp(-Math.pow(x / 0.014, 2));
      const noseY = Math.exp(-Math.pow((y - 0.004) / 0.028, 2));
      const tipBoost = Math.exp(-Math.pow((y + 0.014) / 0.012, 2)) * 0.009;
      z += noseX * noseY * 0.022 + noseX * tipBoost;

      // Subtle brow ridge above sockets
      const browMask =
        Math.exp(-Math.pow((y - 0.042) / 0.014, 2)) *
        Math.exp(-Math.pow((Math.abs(x) - 0.032) / 0.028, 2));
      z += browMask * 0.007;

      // Refined chin tip
      const chinMask =
        Math.exp(-Math.pow(x / 0.026, 2)) *
        Math.exp(-Math.pow((y + 0.095) / 0.020, 2));
      z += chinMask * 0.012;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  geo.computeTangents();
  return geo;
}

function makeHairStrand(
  pts: Array<[number, number, number]>,
  radius: number,
  mat: THREE.Material,
  tubularSegs = 12,
  radialSegs = 6,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const geo = new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
  // Gently taper tip of hair lock
  const pos = geo.attributes.position;
  const ringVerts = radialSegs + 1;
  for (let s = 0; s <= tubularSegs; s++) {
    const t = s / tubularSegs;
    const taper = t < 0.25 ? 0.9 + t * 0.4 : Math.max(0.14, 1.0 - Math.pow((t - 0.25) / 0.75, 1.4) * 0.86);
    const center = curve.getPointAt(t);
    for (let r = 0; r < ringVerts; r++) {
      const idx = s * ringVerts + r;
      if (idx >= pos.count) break;
      const vx = center.x + (pos.getX(idx) - center.x) * taper;
      const vy = center.y + (pos.getY(idx) - center.y) * taper;
      const vz = center.z + (pos.getZ(idx) - center.z) * taper;
      pos.setXYZ(idx, vx, vy, vz);
    }
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

function buildDetailedHand(
  side: -1 | 1,
  mats: SupritiMaterialSet,
): { handGroup: THREE.Group; fingersGroup: THREE.Group } {
  const handGroup = new THREE.Group();

  // Sculpted palm
  const palmGeo = new THREE.BoxGeometry(0.052, 0.068, 0.022, 2, 2, 2);
  const palm = new THREE.Mesh(palmGeo, mats.skinMat);
  palm.position.set(0, -0.034, 0.004);
  palm.castShadow = true;
  handGroup.add(palm);

  // Thumb (2 segments angled naturally inward)
  const thumbBase = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.022, 4, 6), mats.skinMat);
  thumbBase.position.set(-side * 0.027, -0.032, 0.016);
  thumbBase.rotation.set(0.35, 0, side * 0.55);
  handGroup.add(thumbBase);

  const thumbTip = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.018, 4, 6), mats.skinMat);
  thumbTip.position.set(-side * 0.032, -0.052, 0.026);
  thumbTip.rotation.set(0.75, 0, side * 0.35);
  handGroup.add(thumbTip);

  // Articulated fingers group (pivots at knuckles so hand curls into a fist in combat!)
  const fingersGroup = new THREE.Group();
  fingersGroup.position.set(0, -0.065, 0.005);
  handGroup.add(fingersGroup);

  const fingerLod = new THREE.LOD();
  const highDetail = new THREE.Group();
  const fingerSpecs = [
    { x: -side * 0.018, len: 0.044, r: 0.0068 }, // Index
    { x: -side * 0.006, len: 0.049, r: 0.0070 }, // Middle
    { x: side * 0.006, len: 0.045, r: 0.0066 }, // Ring
    { x: side * 0.018, len: 0.036, r: 0.0058 }, // Pinky
  ];
  fingerSpecs.forEach((f) => {
    const prox = new THREE.Mesh(
      new THREE.CapsuleGeometry(f.r, f.len * 0.52, 3, 6),
      mats.skinMat,
    );
    prox.position.set(f.x, -f.len * 0.28, 0.004);
    prox.rotation.x = -0.25;
    highDetail.add(prox);

    const dist = new THREE.Mesh(
      new THREE.CapsuleGeometry(f.r * 0.88, f.len * 0.44, 3, 6),
      mats.skinMat,
    );
    dist.position.set(f.x, -f.len * 0.68, 0.014);
    dist.rotation.x = -0.65;
    highDetail.add(dist);
  });

  const lowDetail = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.022, 0.036, 4, 6),
    mats.skinMat,
  );
  lowDetail.position.set(0, -0.022, 0.006);
  lowDetail.rotation.x = 0.4;

  fingerLod.addLevel(highDetail, 0);
  fingerLod.addLevel(lowDetail, 7.5);
  fingersGroup.add(fingerLod);

  return { handGroup, fingersGroup };
}

function buildCombatBoot(mats: SupritiMaterialSet): THREE.Group {
  const footGroup = new THREE.Group();
  const bootLod = new THREE.LOD();

  // LOD 0: High-detail tactical leather combat boot (ankle height = 0 down to -0.09)
  const high = new THREE.Group();

  // Leather shaft wrapping ankle
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.046, 0.13, 12),
    mats.bootLeatherMat,
  );
  shaft.position.set(0, 0.005, -0.005);
  shaft.castShadow = true;
  high.add(shaft);

  // Padded ankle collar
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.043, 0.009, 6, 12),
    mats.bootLeatherMat,
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.068, -0.005);
  high.add(collar);

  // Foot vamp & sculpted rounded toe cap
  const vamp = new THREE.Mesh(
    new THREE.BoxGeometry(0.088, 0.056, 0.175),
    mats.bootLeatherMat,
  );
  vamp.position.set(0, -0.048, 0.048);
  vamp.castShadow = true;
  high.add(vamp);

  const toeCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.044, 12, 10),
    mats.bootLeatherMat,
  );
  toeCap.scale.set(1.0, 0.66, 1.25);
  toeCap.position.set(0, -0.054, 0.128);
  toeCap.castShadow = true;
  high.add(toeCap);

  // Lugged rubber sole + distinct combat heel block (bottom at y = -0.090)
  const sole = new THREE.Mesh(
    new THREE.BoxGeometry(0.094, 0.022, 0.242),
    mats.bootSoleMat,
  );
  sole.position.set(0, -0.079, 0.055);
  high.add(sole);

  const heelBlock = new THREE.Mesh(
    new THREE.BoxGeometry(0.090, 0.026, 0.078),
    mats.bootSoleMat,
  );
  heelBlock.position.set(0, -0.077, -0.025);
  high.add(heelBlock);

  // Crossed boot laces & metallic eyelets
  for (let i = 0; i < 4; i++) {
    const ly = -0.015 + i * 0.022;
    const lz = 0.048 - i * 0.004;
    const lace = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0032, 0.0032, 0.036, 5),
      mats.bootSoleMat,
    );
    lace.rotation.z = Math.PI / 2;
    lace.position.set(0, ly, lz);
    high.add(lace);

    [-1, 1].forEach((side) => {
      const eyelet = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0035, 0.0035, 0.004, 6),
        mats.metalHardwareMat,
      );
      eyelet.rotation.x = Math.PI / 2;
      eyelet.position.set(side * 0.018, ly, lz);
      high.add(eyelet);
    });
  }

  // LOD 1: Mid/far streamlined boot silhouette
  const mid = new THREE.Group();
  const midBoot = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.145, 0.235),
    mats.bootLeatherMat,
  );
  midBoot.position.set(0, -0.012, 0.048);
  midBoot.castShadow = true;
  mid.add(midBoot);

  const midSole = new THREE.Mesh(
    new THREE.BoxGeometry(0.094, 0.022, 0.242),
    mats.bootSoleMat,
  );
  midSole.position.set(0, -0.079, 0.055);
  mid.add(midSole);

  bootLod.addLevel(high, 0);
  bootLod.addLevel(mid, 9.0);
  footGroup.add(bootLod);

  return footGroup;
}

export function buildSupritiRig(options?: {
  withVisionCone?: boolean;
  withWeapon?: boolean;
}): CharacterRig {
  const mats = getSupritiMaterials();
  const root = new THREE.Group();

  // Ground contact shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 20),
    new THREE.MeshBasicMaterial({
      color: 0x05070a,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  // Hips / Pelvis (at y = 0.90m, athletic adult female proportions ~1.70m total)
  const hips = new THREE.Group();
  hips.position.y = 0.90;
  root.add(hips);

  const pelvisPts = [
    new THREE.Vector2(0.0, -0.08),
    new THREE.Vector2(0.135, -0.06),
    new THREE.Vector2(0.146, 0.0),
    new THREE.Vector2(0.132, 0.075),
    new THREE.Vector2(0.0, 0.08),
  ];
  const pelvisGeo = new THREE.LatheGeometry(pelvisPts, 18);
  pelvisGeo.scale(1.12, 1.0, 0.72);
  const pelvisMesh = new THREE.Mesh(pelvisGeo, mats.jeansMat);
  pelvisMesh.castShadow = true;
  hips.add(pelvisMesh);

  // Leather belt & brushed steel buckle
  const beltGeo = new THREE.CylinderGeometry(0.136, 0.142, 0.038, 18);
  beltGeo.scale(1.13, 1.0, 0.74);
  const beltMesh = new THREE.Mesh(beltGeo, mats.bootLeatherMat);
  beltMesh.position.y = 0.058;
  hips.add(beltMesh);

  const buckleMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.052, 0.04, 0.016),
    mats.metalHardwareMat,
  );
  buckleMesh.position.set(0, 0.058, 0.104);
  hips.add(buckleMesh);

  // Articulated Legs: Hip -> Thigh -> Knee(Shin) -> Ankle(Combat Boot)
  const thighPts = [
    new THREE.Vector2(0.051, -0.40),
    new THREE.Vector2(0.056, -0.28),
    new THREE.Vector2(0.068, -0.14),
    new THREE.Vector2(0.074, -0.02),
    new THREE.Vector2(0.064, 0.03),
  ];
  const thighGeo = new THREE.LatheGeometry(thighPts, 14);
  thighGeo.scale(0.96, 1.0, 1.04);

  const shinPts = [
    new THREE.Vector2(0.039, -0.37),
    new THREE.Vector2(0.043, -0.26),
    new THREE.Vector2(0.054, -0.13),
    new THREE.Vector2(0.051, -0.03),
    new THREE.Vector2(0.048, 0.02),
  ];
  const shinGeo = new THREE.LatheGeometry(shinPts, 14);

  const buildLeg = (side: -1 | 1) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.095, -0.04, 0);

    const thigh = new THREE.Mesh(thighGeo, mats.jeansMat);
    thigh.castShadow = true;
    legGroup.add(thigh);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.050, 10, 8), mats.jeansMat);
    kneeCap.position.set(0, -0.40, 0.005);
    legGroup.add(kneeCap);

    const shinGroup = new THREE.Group();
    shinGroup.position.y = -0.40;
    legGroup.add(shinGroup);

    const shin = new THREE.Mesh(shinGeo, mats.jeansMat);
    shin.castShadow = true;
    shinGroup.add(shin);

    const footGroup = buildCombatBoot(mats);
    footGroup.position.y = -0.37;
    shinGroup.add(footGroup);

    return { legGroup, shinGroup, footGroup };
  };

  const leftLegBuilt = buildLeg(-1);
  const rightLegBuilt = buildLeg(1);
  hips.add(leftLegBuilt.legGroup, rightLegBuilt.legGroup);

  // Torso (waist-to-shoulders, natural athletic silhouette)
  const torso = new THREE.Group();
  torso.position.y = 0.08;
  hips.add(torso);

  // Grey-blue fitted inner top (anatomically contoured torso core)
  const innerTopPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.114, 0.02),
    new THREE.Vector2(0.106, 0.12),
    new THREE.Vector2(0.128, 0.24),
    new THREE.Vector2(0.134, 0.34),
    new THREE.Vector2(0.115, 0.42),
    new THREE.Vector2(0.0, 0.43),
  ];
  const innerTopGeo = new THREE.LatheGeometry(innerTopPts, 20);
  innerTopGeo.scale(1.24, 1.0, 0.78);
  const innerTopMesh = new THREE.Mesh(innerTopGeo, mats.innerTopMat);
  innerTopMesh.castShadow = true;
  torso.add(innerTopMesh);

  // Upper chest / collarbone skin reveal above inner top scoop neckline
  const chestSkinGeo = new THREE.CylinderGeometry(0.086, 0.112, 0.095, 16);
  chestSkinGeo.scale(1.26, 1.0, 0.78);
  const chestSkin = new THREE.Mesh(chestSkinGeo, mats.skinMat);
  chestSkin.position.set(0, 0.415, 0.004);
  torso.add(chestSkin);

  // Black fitted leather jacket (open-front shell leaving center strip of grey-blue inner top clearly visible!)
  const jacketBackGeo = new THREE.CylinderGeometry(
    0.136,
    0.120,
    0.435,
    20,
    1,
    true,
    Math.PI * 0.24,
    Math.PI * 1.52,
  );
  jacketBackGeo.scale(1.30, 1.0, 0.85);
  const jacketShellMat = mats.jacketLeatherMat.clone();
  jacketShellMat.side = THREE.DoubleSide;
  const jacketShell = new THREE.Mesh(jacketBackGeo, jacketShellMat);
  jacketShell.position.set(0, 0.218, -0.005);
  jacketShell.castShadow = true;
  torso.add(jacketShell);

  // Structured jacket shoulders
  [-1, 1].forEach((side) => {
    const shoulder = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 12, 10),
      mats.jacketLeatherMat,
    );
    shoulder.scale.set(1.05, 0.85, 0.96);
    shoulder.position.set(side * 0.158, 0.402, -0.006);
    shoulder.castShadow = true;
    torso.add(shoulder);
  });

  // Jacket Trim LOD (lapels, collar stand, metallic front zippers, angled pockets, hem trim)
  const jacketTrimLod = new THREE.LOD();
  const trimHigh = new THREE.Group();

  // Jacket standing collar around back & sides of neck
  const collarGeo = new THREE.CylinderGeometry(0.098, 0.106, 0.062, 16, 1, true, Math.PI * 0.28, Math.PI * 1.44);
  collarGeo.scale(1.18, 1.0, 0.92);
  const collarMat = mats.jacketLeatherMat.clone();
  collarMat.side = THREE.DoubleSide;
  const jacketCollar = new THREE.Mesh(collarGeo, collarMat);
  jacketCollar.position.set(0, 0.455, -0.01);
  trimHigh.add(jacketCollar);

  // Left & Right Folded Moto Lapels + Metallic Zipper Tracks + Snap Studs
  [-1, 1].forEach((side) => {
    const lapel = new THREE.Mesh(
      new THREE.BoxGeometry(0.056, 0.16, 0.016),
      mats.jacketLeatherMat,
    );
    lapel.position.set(side * 0.088, 0.34, 0.098);
    lapel.rotation.set(-0.12, side * 0.35, -side * 0.26);
    lapel.castShadow = true;
    trimHigh.add(lapel);

    const zipTrack = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.41, 0.012),
      mats.metalHardwareMat,
    );
    zipTrack.position.set(side * 0.072, 0.21, 0.102);
    zipTrack.rotation.y = side * 0.25;
    trimHigh.add(zipTrack);

    const pocketZip = new THREE.Mesh(
      new THREE.BoxGeometry(0.010, 0.12, 0.010),
      mats.metalHardwareMat,
    );
    pocketZip.position.set(side * 0.118, 0.12, 0.088);
    pocketZip.rotation.set(0, side * 0.45, -side * 0.34);
    trimHigh.add(pocketZip);

    const snapStud = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.008, 8),
      mats.metalHardwareMat,
    );
    snapStud.rotation.x = Math.PI / 2;
    snapStud.position.set(side * 0.095, 0.41, 0.095);
    trimHigh.add(snapStud);
  });

  // Lower jacket fitted waistband
  const jacketHemGeo = new THREE.CylinderGeometry(0.122, 0.126, 0.045, 18, 1, true, Math.PI * 0.22, Math.PI * 1.56);
  jacketHemGeo.scale(1.31, 1.0, 0.87);
  const jacketHem = new THREE.Mesh(jacketHemGeo, collarMat);
  jacketHem.position.set(0, 0.024, -0.005);
  trimHigh.add(jacketHem);

  const trimMid = new THREE.Group();
  [-1, 1].forEach((side) => {
    const lapelMid = new THREE.Mesh(
      new THREE.BoxGeometry(0.052, 0.15, 0.015),
      mats.jacketLeatherMat,
    );
    lapelMid.position.set(side * 0.086, 0.34, 0.096);
    lapelMid.rotation.set(-0.12, side * 0.35, -side * 0.26);
    trimMid.add(lapelMid);
  });

  jacketTrimLod.addLevel(trimHigh, 0);
  jacketTrimLod.addLevel(trimMid, 8.5);
  torso.add(jacketTrimLod);

  // Articulated Arms: Shoulder -> Upper Arm -> Elbow(Forearm) -> Wrist(Detailed Hand)
  let muzzlePoint: THREE.Object3D | undefined;
  let weaponGroupRef: THREE.Object3D | undefined;

  const upperArmPts = [
    new THREE.Vector2(0.043, -0.26),
    new THREE.Vector2(0.046, -0.15),
    new THREE.Vector2(0.052, -0.04),
    new THREE.Vector2(0.048, 0.02),
  ];
  const upperArmGeo = new THREE.LatheGeometry(upperArmPts, 12);

  const forearmPts = [
    new THREE.Vector2(0.034, -0.23),
    new THREE.Vector2(0.037, -0.15),
    new THREE.Vector2(0.044, -0.04),
    new THREE.Vector2(0.042, 0.01),
  ];
  const forearmGeo = new THREE.LatheGeometry(forearmPts, 12);

  const buildArm = (side: -1 | 1) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.188, 0.40, -0.006);

    const upperSleeve = new THREE.Mesh(upperArmGeo, mats.jacketLeatherMat);
    upperSleeve.castShadow = true;
    armGroup.add(upperSleeve);

    const elbowJoint = new THREE.Mesh(
      new THREE.SphereGeometry(0.043, 10, 8),
      mats.jacketLeatherMat,
    );
    elbowJoint.position.y = -0.26;
    armGroup.add(elbowJoint);

    const forearmGroup = new THREE.Group();
    forearmGroup.position.y = -0.26;
    armGroup.add(forearmGroup);

    const forearmSleeve = new THREE.Mesh(forearmGeo, mats.jacketLeatherMat);
    forearmSleeve.castShadow = true;
    forearmGroup.add(forearmSleeve);

    // Leather wrist cuff + small metal zipper snap
    const cuff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.038, 0.042, 12),
      mats.jacketLeatherMat,
    );
    cuff.position.y = -0.21;
    forearmGroup.add(cuff);

    const cuffZip = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.034, 0.008),
      mats.metalHardwareMat,
    );
    cuffZip.position.set(side * 0.034, -0.21, -0.012);
    forearmGroup.add(cuffZip);

    // Wrist & Hand
    const { handGroup, fingersGroup } = buildDetailedHand(side, mats);
    handGroup.position.y = -0.238;
    forearmGroup.add(handGroup);

    // Tactical Weapon attached neatly inside right hand grip (shown during gunplay, hidden in M5 brawl)
    if (options?.withWeapon && side === 1) {
      const weaponGroup = new THREE.Group();
      weaponGroup.position.set(0, -0.056, 0.052);
      weaponGroup.rotation.x = Math.PI / 2;

      const barrelLen = 0.28;
      const slide = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.056, barrelLen), mats.gunMat);
      slide.position.z = barrelLen * 0.44;
      weaponGroup.add(slide);

      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.095, 0.048), mats.gunMat);
      grip.position.set(0, -0.052, 0.02);
      grip.rotation.x = 0.2;
      weaponGroup.add(grip);

      const glowStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.048, 0.012, barrelLen * 0.56),
        mats.glowMat,
      );
      glowStrip.position.set(0, 0.018, barrelLen * 0.45);
      weaponGroup.add(glowStrip);

      const tip = new THREE.Object3D();
      tip.position.set(0, 0.01, barrelLen + 0.04);
      weaponGroup.add(tip);
      muzzlePoint = tip;
      weaponGroupRef = weaponGroup;

      handGroup.add(weaponGroup);
    }

    return { armGroup, forearmGroup, handGroup, fingersGroup };
  };

  const leftArmBuilt = buildArm(-1);
  const rightArmBuilt = buildArm(1);
  torso.add(leftArmBuilt.armGroup, rightArmBuilt.armGroup);

  // Sculpted Neck
  const neckGeo = new THREE.CylinderGeometry(0.044, 0.054, 0.125, 14);
  const neck = new THREE.Mesh(neckGeo, mats.skinMat);
  neck.position.set(0, 0.505, -0.004);
  neck.castShadow = true;
  torso.add(neck);

  // Head Group (pivots cleanly at top of neck)
  const head = new THREE.Group();
  head.position.set(0, 0.635, 0.005);
  torso.add(head);

  // Sculpted Cranium & Face LOD
  const headLod = new THREE.LOD();
  const headHighMesh = new THREE.Mesh(createSculptedHeadGeometry(28, 22), mats.skinMat);
  headHighMesh.castShadow = true;
  const headMidMesh = new THREE.Mesh(createSculptedHeadGeometry(14, 12), mats.skinMat);
  headMidMesh.castShadow = true;
  const headLowMesh = new THREE.Mesh(createSculptedHeadGeometry(10, 8), mats.skinMat);

  headLod.addLevel(headHighMesh, 0);
  headLod.addLevel(headMidMesh, 7.5);
  headLod.addLevel(headLowMesh, 18.0);
  head.add(headLod);

  // Realistic Ears (LOD 0/1)
  const earGeo = new THREE.SphereGeometry(0.020, 8, 8);
  earGeo.scale(0.45, 1.15, 0.72);
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(earGeo, mats.skinMat);
    ear.position.set(side * 0.104, 0.002, -0.008);
    ear.rotation.y = side * -0.25;
    head.add(ear);
  });

  // Detailed Eyes (Sclera + Steel-Blue Iris + Glossy Cornea Dome + Animated Eyelids)
  const eyeGeo = new THREE.SphereGeometry(0.0155, 16, 14, -Math.PI / 2, Math.PI * 2);
  const corneaGeo = new THREE.SphereGeometry(0.0163, 14, 12);
  const lidGeo = new THREE.SphereGeometry(0.0172, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);

  const buildEye = (side: -1 | 1) => {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(side * 0.034, 0.016, 0.091);

    const eyeball = new THREE.Mesh(eyeGeo, mats.eyeScleraIrisMat);
    eyeSocket.add(eyeball);

    const cornea = new THREE.Mesh(corneaGeo, mats.eyeCorneaMat);
    eyeSocket.add(cornea);

    const lid = new THREE.Mesh(lidGeo, mats.skinMat);
    // Rest pose: slightly angled open (~ -0.58 rad pulls upper lid cleanly over top iris arc)
    lid.rotation.x = -0.58;
    eyeSocket.add(lid);

    // Subtle lash-line shadow rim for realistic close-up eye framing
    const lash = new THREE.Mesh(
      new THREE.TorusGeometry(0.0158, 0.0022, 5, 12, Math.PI * 0.85),
      mats.browMat,
    );
    lash.rotation.set(-0.2, 0, Math.PI * 0.08);
    lash.position.set(0, 0.004, 0.004);
    eyeSocket.add(lash);

    head.add(eyeSocket);
    return lid;
  };

  const leftLid = buildEye(-1);
  const rightLid = buildEye(1);

  // Expressive Auburn Eyebrows (curved slightly for natural human brow arch)
  const leftBrowGeo = new THREE.CapsuleGeometry(0.0038, 0.036, 4, 8);
  leftBrowGeo.rotateZ(Math.PI / 2);
  const leftBrow = new THREE.Mesh(leftBrowGeo, mats.browMat);
  leftBrow.position.set(-0.035, 0.043, 0.098);
  leftBrow.rotation.set(0.1, -0.18, -0.1);

  const rightBrow = new THREE.Mesh(leftBrowGeo, mats.browMat);
  rightBrow.position.set(0.035, 0.043, 0.098);
  rightBrow.rotation.set(0.1, 0.18, 0.1);
  head.add(leftBrow, rightBrow);

  // Realistic Upper & Lower Lips + Animated Jaw Mesh (integrated organically into lower face)
  const upperLipGeo = new THREE.CapsuleGeometry(0.0048, 0.030, 4, 8);
  upperLipGeo.rotateZ(Math.PI / 2);
  const upperLip = new THREE.Mesh(upperLipGeo, mats.lipMat);
  upperLip.scale.set(1.0, 0.85, 0.9);
  upperLip.position.set(0, -0.046, 0.098);
  head.add(upperLip);

  const jawGeo = new THREE.CapsuleGeometry(0.0052, 0.026, 4, 8);
  jawGeo.rotateZ(Math.PI / 2);
  const jaw = new THREE.Mesh(jawGeo, mats.lipMat);
  jaw.scale.set(1.0, 0.9, 0.9);
  jaw.position.set(0, -0.055, 0.097);
  head.add(jaw);

  // Dark Auburn/Red Hair: Scalp Crown + Swept Parted Bangs + Loose Face-Framing Strands + Messy Ponytail
  const hairCrownGeo = new THREE.SphereGeometry(0.123, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.66);
  hairCrownGeo.scale(0.95, 1.12, 1.04);
  const hairCrown = new THREE.Mesh(hairCrownGeo, mats.hairMat);
  hairCrown.position.set(0, 0.015, -0.014);
  hairCrown.rotation.x = -0.22;
  hairCrown.castShadow = true;
  head.add(hairCrown);

  // Back hair wrap covering nape smoothly into the ponytail
  const hairBackGeo = new THREE.SphereGeometry(0.121, 16, 12, Math.PI * 0.55, Math.PI * 0.9, Math.PI * 0.2, Math.PI * 0.68);
  hairBackGeo.scale(0.94, 1.1, 1.04);
  const hairBack = new THREE.Mesh(hairBackGeo, mats.hairMat);
  hairBack.position.set(0, 0.006, -0.018);
  head.add(hairBack);

  // Front hair bangs + natural loose hair strands around the face (LOD 0 detailed vs LOD 1 simplified)
  const fringeLod = new THREE.LOD();
  const fringeHigh = new THREE.Group();

  // Left & Right swept side-parted bangs framing forehead
  fringeHigh.add(
    makeHairStrand(
      [
        [-0.015, 0.128, 0.032],
        [-0.058, 0.105, 0.078],
        [-0.088, 0.052, 0.094],
        [-0.098, -0.022, 0.072],
        [-0.085, -0.085, 0.045],
      ],
      0.016,
      mats.hairStrandMat,
      14,
    ),
    makeHairStrand(
      [
        [-0.008, 0.132, 0.042],
        [0.045, 0.112, 0.086],
        [0.086, 0.062, 0.096],
        [0.099, -0.018, 0.076],
        [0.088, -0.092, 0.052],
      ],
      0.018,
      mats.hairStrandMat,
      14,
    ),
    // Loose natural wispy face-framing strands around cheekbones & jaw (matches reference!)
    makeHairStrand(
      [
        [-0.076, 0.072, 0.072],
        [-0.089, 0.018, 0.088],
        [-0.082, -0.048, 0.082],
        [-0.068, -0.108, 0.065],
      ],
      0.0072,
      mats.hairStrandMat,
      12,
    ),
    makeHairStrand(
      [
        [0.074, 0.078, 0.076],
        [0.089, 0.022, 0.091],
        [0.084, -0.045, 0.085],
        [0.070, -0.112, 0.068],
      ],
      0.0075,
      mats.hairStrandMat,
      12,
    ),
    makeHairStrand(
      [
        [-0.042, 0.115, 0.082],
        [-0.066, 0.065, 0.098],
        [-0.072, 0.012, 0.095],
      ],
      0.006,
      mats.hairStrandMat,
      10,
    ),
    makeHairStrand(
      [
        [0.032, 0.118, 0.084],
        [0.065, 0.072, 0.098],
        [0.075, 0.020, 0.094],
      ],
      0.0062,
      mats.hairStrandMat,
      10,
    ),
  );

  const fringeMid = new THREE.Group();
  fringeMid.add(
    makeHairStrand(
      [
        [-0.02, 0.125, 0.04],
        [-0.08, 0.06, 0.088],
        [-0.09, -0.06, 0.055],
      ],
      0.016,
      mats.hairMat,
      8,
    ),
    makeHairStrand(
      [
        [0.01, 0.125, 0.045],
        [0.08, 0.06, 0.09],
        [0.09, -0.06, 0.055],
      ],
      0.017,
      mats.hairMat,
      8,
    ),
  );

  fringeLod.addLevel(fringeHigh, 0);
  fringeLod.addLevel(fringeMid, 8.5);
  head.add(fringeLod);

  // Messy High-Back Ponytail Pivot (animates smoothly with movement & wind!)
  const ponytailGroup = new THREE.Group();
  ponytailGroup.position.set(0, 0.055, -0.106);
  head.add(ponytailGroup);

  const hairTie = new THREE.Mesh(
    new THREE.TorusGeometry(0.028, 0.007, 6, 12),
    mats.bootSoleMat,
  );
  hairTie.rotation.x = 0.35;
  ponytailGroup.add(hairTie);

  const ponytailLod = new THREE.LOD();
  const tailHigh = new THREE.Group();
  // 10 layered tousled locks fanning out cleanly into a slightly messy ponytail (like reference image 1!)
  const tailLocks: Array<{ pts: Array<[number, number, number]>; r: number }> = [
    {
      pts: [
        [0, 0, 0],
        [0, 0.04, -0.06],
        [0.01, 0.01, -0.14],
        [0.02, -0.11, -0.19],
        [0.01, -0.24, -0.17],
      ],
      r: 0.024,
    },
    {
      pts: [
        [-0.01, 0.01, -0.01],
        [-0.04, 0.05, -0.08],
        [-0.07, -0.01, -0.16],
        [-0.06, -0.14, -0.21],
        [-0.08, -0.25, -0.18],
      ],
      r: 0.019,
    },
    {
      pts: [
        [0.01, 0.01, -0.01],
        [0.05, 0.05, -0.08],
        [0.08, 0.0, -0.15],
        [0.07, -0.13, -0.20],
        [0.09, -0.24, -0.16],
      ],
      r: 0.019,
    },
    {
      pts: [
        [0, 0.01, 0],
        [0.01, 0.075, -0.07],
        [0.02, 0.05, -0.16],
        [-0.01, -0.06, -0.23],
        [-0.02, -0.19, -0.22],
      ],
      r: 0.017,
    },
    {
      pts: [
        [0, -0.01, 0],
        [-0.02, -0.02, -0.07],
        [-0.03, -0.11, -0.13],
        [-0.01, -0.23, -0.14],
      ],
      r: 0.018,
    },
    // Tousled flyaway side locks
    {
      pts: [
        [-0.01, 0.02, 0],
        [-0.06, 0.06, -0.06],
        [-0.10, 0.01, -0.12],
        [-0.11, -0.09, -0.14],
      ],
      r: 0.011,
    },
    {
      pts: [
        [0.01, 0.02, 0],
        [0.06, 0.06, -0.06],
        [0.10, 0.02, -0.12],
        [0.12, -0.08, -0.13],
      ],
      r: 0.011,
    },
    {
      pts: [
        [0, 0.02, -0.01],
        [-0.03, 0.09, -0.09],
        [-0.05, 0.07, -0.19],
        [-0.04, -0.02, -0.25],
      ],
      r: 0.009,
    },
    {
      pts: [
        [0, -0.01, -0.01],
        [0.03, -0.03, -0.09],
        [0.05, -0.14, -0.15],
        [0.06, -0.26, -0.13],
      ],
      r: 0.012,
    },
  ];
  tailLocks.forEach((lk) => tailHigh.add(makeHairStrand(lk.pts, lk.r, mats.hairStrandMat, 12)));

  const tailMid = new THREE.Group();
  tailLocks.slice(0, 3).forEach((lk) => tailMid.add(makeHairStrand(lk.pts, lk.r * 1.15, mats.hairMat, 8)));

  const tailLow = makeHairStrand(
    [
      [0, 0, 0],
      [0, 0.03, -0.08],
      [0, -0.12, -0.18],
      [0, -0.24, -0.16],
    ],
    0.042,
    mats.hairMat,
    6,
  );

  ponytailLod.addLevel(tailHigh, 0);
  ponytailLod.addLevel(tailMid, 8.5);
  ponytailLod.addLevel(tailLow, 18.5);
  ponytailGroup.add(ponytailLod);

  return {
    root,
    hips,
    torso,
    head,
    jaw,
    leftBrow,
    rightBrow,
    leftArm: leftArmBuilt.armGroup,
    rightArm: rightArmBuilt.armGroup,
    leftLeg: leftLegBuilt.legGroup,
    rightLeg: rightLegBuilt.legGroup,
    leftForearm: leftArmBuilt.forearmGroup,
    rightForearm: rightArmBuilt.forearmGroup,
    leftHand: leftArmBuilt.handGroup,
    rightHand: rightArmBuilt.handGroup,
    leftFingers: leftArmBuilt.fingersGroup,
    rightFingers: rightArmBuilt.fingersGroup,
    leftShin: leftLegBuilt.shinGroup,
    rightShin: rightLegBuilt.shinGroup,
    leftFoot: leftLegBuilt.footGroup,
    rightFoot: rightLegBuilt.footGroup,
    leftLid,
    rightLid,
    ponytailGroup,
    blinkTimer: 1.5 + Math.random() * 2.5,
    muzzlePoint,
    weaponGroup: weaponGroupRef,
    animTime: Math.random() * 6,
  };
}
