import * as THREE from 'three';

export interface SupritiMaterialSet {
  skinMat: THREE.MeshPhysicalMaterial;
  lipMat: THREE.MeshPhysicalMaterial;
  eyeScleraIrisMat: THREE.MeshPhysicalMaterial;
  eyeCorneaMat: THREE.MeshPhysicalMaterial;
  hairMat: THREE.MeshPhysicalMaterial;
  hairStrandMat: THREE.MeshPhysicalMaterial;
  browMat: THREE.MeshStandardMaterial;
  jacketLeatherMat: THREE.MeshPhysicalMaterial;
  jacketStitchMat: THREE.MeshStandardMaterial;
  innerTopMat: THREE.MeshStandardMaterial;
  jeansMat: THREE.MeshStandardMaterial;
  bootLeatherMat: THREE.MeshPhysicalMaterial;
  bootSoleMat: THREE.MeshStandardMaterial;
  metalHardwareMat: THREE.MeshStandardMaterial;
  gunMat: THREE.MeshStandardMaterial;
  glowMat: THREE.MeshStandardMaterial;
}

let cachedSupritiMaterials: SupritiMaterialSet | null = null;

function createOffscreenCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function heightMapToNormalCanvas(
  height: Float32Array,
  size: number,
  strength: number,
): HTMLCanvasElement {
  const [canvas, ctx] = createOffscreenCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const wrap = (v: number) => (v + size) % size;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = height[y * size + wrap(x - 1)];
      const hR = height[y * size + wrap(x + 1)];
      const hD = height[wrap(y + 1) * size + x];
      const hU = height[wrap(y - 1) * size + x];
      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function finalizeMap(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  rx = 1,
  ry = 1,
  anisotropy = 2,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

// Deterministic pseudo-random helper so Supriti's subtle freckles & grain never flicker or randomize between spawns
function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function buildSkinMaps() {
  const size = 256;
  const [albedoC, albedoCtx] = createOffscreenCanvas(size, size);
  const [roughC, roughCtx] = createOffscreenCanvas(size, size);
  const albedoImg = albedoCtx.createImageData(size, size);
  const roughImg = roughCtx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      const idx = y * size + x;
      const p = idx * 4;

      // Multi-octave organic skin pores & micro-variation
      const pore = hash2(x * 0.9, y * 0.9) * 0.55 + hash2(x * 0.35, y * 0.35) * 0.45;
      const macro =
        Math.sin(nx * Math.PI * 4) * Math.cos(ny * Math.PI * 3) * 0.5 +
        Math.sin((nx + ny) * Math.PI * 6) * 0.25;

      // Subtle cheekbone & bridge warmth (fast polynomial falloff for quick startup)
      const dc1 = (ny - 0.56) * 5.0;
      const dc2 = (ny - 0.48) * 4.08;
      const cheekWarmth =
        Math.max(0, 1 - dc1 * dc1) * 0.65 +
        Math.max(0, 1 - dc2 * dc2) * 0.25;
      const freckle = hash2(x * 1.7 + 11, y * 1.7 + 5) > 0.991 ? 1 : 0;

      const r = THREE.MathUtils.clamp(
        220 + cheekWarmth * 14 + macro * 5 - pore * 7 - freckle * 18,
        175,
        246,
      );
      const g = THREE.MathUtils.clamp(
        173 - cheekWarmth * 6 + macro * 4 - pore * 8 - freckle * 22,
        125,
        208,
      );
      const b = THREE.MathUtils.clamp(
        149 - cheekWarmth * 10 + macro * 3 - pore * 8 - freckle * 20,
        104,
        186,
      );

      albedoImg.data[p] = r;
      albedoImg.data[p + 1] = g;
      albedoImg.data[p + 2] = b;
      albedoImg.data[p + 3] = 255;

      // Subtle T-zone natural sheen vs matte cheek/neck roughness
      const roughVal = THREE.MathUtils.clamp(124 + pore * 26 - cheekWarmth * 18, 92, 165);
      roughImg.data[p] = roughVal;
      roughImg.data[p + 1] = roughVal;
      roughImg.data[p + 2] = roughVal;
      roughImg.data[p + 3] = 255;

      height[idx] = pore * 0.65 + macro * 0.15;
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  const normalC = heightMapToNormalCanvas(height, size, 1.35);

  return {
    map: finalizeMap(albedoC, true, 1, 1),
    roughnessMap: finalizeMap(roughC, false, 1, 1),
    normalMap: finalizeMap(normalC, false, 1, 1),
  };
}

function buildEyeTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = createOffscreenCanvas(size, size);

  // Sclera base with subtle soft orbital shading near edges
  const scleraGrad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.08,
    size * 0.5,
    size * 0.5,
    size * 0.48,
  );
  scleraGrad.addColorStop(0, '#f7f7f6');
  scleraGrad.addColorStop(0.65, '#ece9e6');
  scleraGrad.addColorStop(1, '#cfc3be');
  ctx.fillStyle = scleraGrad;
  ctx.fillRect(0, 0, size, size);

  // Faint sclera micro-vessels at outer corners
  ctx.strokeStyle = 'rgba(185, 85, 85, 0.22)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 10; i++) {
    const angle = (i < 5 ? 0 : Math.PI) + (hash2(i, 3) - 0.5) * 0.6;
    ctx.beginPath();
    ctx.moveTo(size * 0.5 + Math.cos(angle) * size * 0.45, size * 0.5 + Math.sin(angle) * size * 0.45);
    ctx.lineTo(size * 0.5 + Math.cos(angle) * size * 0.27, size * 0.5 + Math.sin(angle) * size * 0.28);
    ctx.stroke();
  }

  // Steel-blue / cool slate iris matching reference portrait
  const cx = size * 0.5;
  const cy = size * 0.5;
  const irisR = size * 0.22;

  const irisGrad = ctx.createRadialGradient(cx, cy, irisR * 0.2, cx, cy, irisR);
  irisGrad.addColorStop(0, '#6a828f');
  irisGrad.addColorStop(0.55, '#4b6b7d');
  irisGrad.addColorStop(0.86, '#2d4554');
  irisGrad.addColorStop(1, '#18242e');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fill();

  // Radial iris fibers
  for (let a = 0; a < 72; a++) {
    const theta = (a / 72) * Math.PI * 2;
    const bright = hash2(a, 19) > 0.5;
    ctx.strokeStyle = bright ? 'rgba(165, 200, 218, 0.38)' : 'rgba(20, 35, 45, 0.35)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(theta) * irisR * 0.38, cy + Math.sin(theta) * irisR * 0.38);
    ctx.lineTo(cx + Math.cos(theta) * irisR * 0.92, cy + Math.sin(theta) * irisR * 0.92);
    ctx.stroke();
  }

  // Crisp deep pupil
  ctx.fillStyle = '#090b0f';
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 0.42, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  tex.needsUpdate = true;
  return tex;
}

function buildAuburnHairMaps() {
  const size = 256;
  const [albedoC, albedoCtx] = createOffscreenCanvas(size, size);
  const [roughC, roughCtx] = createOffscreenCanvas(size, size);
  const albedoImg = albedoCtx.createImageData(size, size);
  const roughImg = roughCtx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const p = idx * 4;

      // Combed vertical hair strand striations + subtle auburn highlights
      const strand = Math.sin(x * 0.95 + Math.sin(ny * 8) * 1.4) * 0.5 + 0.5;
      const fineStrand = hash2(x * 0.85, Math.floor(y * 0.12));
      const band = Math.sin(ny * Math.PI) * 0.25 + strand * 0.45 + fineStrand * 0.3;

      // Dark auburn-red palette matching reference (#4f140c shadow -> #9b2a14 mid -> #ca4a24 gleam)
      albedoImg.data[p] = THREE.MathUtils.clamp(82 + band * 112, 54, 212);
      albedoImg.data[p + 1] = THREE.MathUtils.clamp(22 + band * 48, 14, 88);
      albedoImg.data[p + 2] = THREE.MathUtils.clamp(12 + band * 26, 8, 50);
      albedoImg.data[p + 3] = 255;

      const rVal = THREE.MathUtils.clamp(112 - band * 34, 68, 150);
      roughImg.data[p] = rVal;
      roughImg.data[p + 1] = rVal;
      roughImg.data[p + 2] = rVal;
      roughImg.data[p + 3] = 255;

      height[idx] = strand * 0.7 + fineStrand * 0.3;
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  const normalC = heightMapToNormalCanvas(height, size, 2.2);

  return {
    map: finalizeMap(albedoC, true, 2, 1),
    roughnessMap: finalizeMap(roughC, false, 2, 1),
    normalMap: finalizeMap(normalC, false, 2, 1),
  };
}

function buildLeatherMaps(baseShade: number, grainScale: number, withStitching: boolean) {
  const size = 256;
  const [albedoC, albedoCtx] = createOffscreenCanvas(size, size);
  const [roughC, roughCtx] = createOffscreenCanvas(size, size);
  const albedoImg = albedoCtx.createImageData(size, size);
  const roughImg = roughCtx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const p = idx * 4;

      // Full-grain pebbled leather + diagonal crease modulation
      const pebble =
        Math.sin(x * grainScale) * Math.cos(y * grainScale) * 0.4 +
        hash2(Math.floor(x * 0.5), Math.floor(y * 0.5)) * 0.6;
      const fold = Math.sin((x * 0.06 + y * 0.09)) * 0.25 + 0.5;
      const v = baseShade + pebble * 11 + fold * 8;

      albedoImg.data[p] = THREE.MathUtils.clamp(v, 10, 56);
      albedoImg.data[p + 1] = THREE.MathUtils.clamp(v + 2, 12, 60);
      albedoImg.data[p + 2] = THREE.MathUtils.clamp(v + 6, 15, 68);
      albedoImg.data[p + 3] = 255;

      const rVal = THREE.MathUtils.clamp(82 + pebble * 52 - fold * 16, 58, 152);
      roughImg.data[p] = rVal;
      roughImg.data[p + 1] = rVal;
      roughImg.data[p + 2] = rVal;
      roughImg.data[p + 3] = 255;

      height[idx] = pebble * 0.65 + fold * 0.35;
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  if (withStitching) {
    // Crisp dark-silver jacket seam lines & dash stitches
    albedoCtx.strokeStyle = 'rgba(130, 142, 160, 0.48)';
    albedoCtx.lineWidth = 1.4;
    albedoCtx.setLineDash([5, 4]);
    [28, 128, 228].forEach((sx) => {
      albedoCtx.beginPath();
      albedoCtx.moveTo(sx, 0);
      albedoCtx.lineTo(sx, size);
      albedoCtx.stroke();
    });
    albedoCtx.setLineDash([]);
  }

  const normalC = heightMapToNormalCanvas(height, size, 1.9);
  return {
    map: finalizeMap(albedoC, true, 2, 2),
    roughnessMap: finalizeMap(roughC, false, 2, 2),
    normalMap: finalizeMap(normalC, false, 2, 2),
  };
}

function buildFabricMaps(rBase: number, gBase: number, bBase: number, weaveScale: number) {
  const size = 128;
  const [albedoC, albedoCtx] = createOffscreenCanvas(size, size);
  const albedoImg = albedoCtx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const p = idx * 4;
      const twill = ((x + y) % weaveScale) / weaveScale;
      const noise = (hash2(x, y) - 0.5) * 10;
      const delta = (twill - 0.5) * 10 + noise;
      albedoImg.data[p] = THREE.MathUtils.clamp(rBase + delta, 8, 240);
      albedoImg.data[p + 1] = THREE.MathUtils.clamp(gBase + delta, 8, 240);
      albedoImg.data[p + 2] = THREE.MathUtils.clamp(bBase + delta, 8, 240);
      albedoImg.data[p + 3] = 255;
      height[idx] = twill * 0.7 + hash2(x, y) * 0.3;
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  const normalC = heightMapToNormalCanvas(height, size, 1.4);
  return {
    map: finalizeMap(albedoC, true, 3, 3),
    normalMap: finalizeMap(normalC, false, 3, 3),
  };
}

export function getSupritiMaterials(): SupritiMaterialSet {
  if (cachedSupritiMaterials) return cachedSupritiMaterials;

  const skin = buildSkinMaps();
  const eyeTex = buildEyeTexture();
  const hair = buildAuburnHairMaps();
  const jacket = buildLeatherMaps(20, 0.65, true);
  const boots = buildLeatherMaps(16, 0.8, false);
  const innerTop = buildFabricMaps(92, 110, 126, 4); // Grey-blue fitted inner top
  const jeans = buildFabricMaps(20, 24, 32, 6); // Black slim-fit denim/tactical trousers

  cachedSupritiMaterials = {
    skinMat: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: skin.map,
      normalMap: skin.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: skin.roughnessMap,
      roughness: 0.72,
      metalness: 0.01,
      // Subsurface-scattering dermal wrap (avoid stacked clearcoat+sheen HLSL stall on laptops)
      sheen: 0.42,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(0xff8e73),
    }),
    lipMat: new THREE.MeshPhysicalMaterial({
      color: 0xb97166,
      roughness: 0.34,
      metalness: 0.02,
      clearcoat: 0.26,
      clearcoatRoughness: 0.3,
    }),
    eyeScleraIrisMat: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: eyeTex,
      roughness: 0.16,
      metalness: 0.02,
      clearcoat: 0.45,
      clearcoatRoughness: 0.08,
    }),
    eyeCorneaMat: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.03,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      transparent: true,
      opacity: 0.22,
      ior: 1.4,
      envMapIntensity: 1.4,
      depthWrite: false,
    }),
    hairMat: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: hair.map,
      normalMap: hair.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: hair.roughnessMap,
      roughness: 0.54,
      metalness: 0.08,
      sheen: 0.55,
      sheenRoughness: 0.44,
      sheenColor: new THREE.Color(0xd9683f),
    }),
    hairStrandMat: new THREE.MeshPhysicalMaterial({
      color: 0xf4ece8,
      map: hair.map,
      normalMap: hair.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.44,
      metalness: 0.08,
      sheen: 0.62,
      sheenRoughness: 0.4,
      sheenColor: new THREE.Color(0xe67a4e),
    }),
    browMat: new THREE.MeshStandardMaterial({
      color: 0x5c1a0e,
      roughness: 0.72,
      metalness: 0.04,
    }),
    jacketLeatherMat: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: jacket.map,
      normalMap: jacket.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: jacket.roughnessMap,
      roughness: 0.46,
      metalness: 0.08,
      clearcoat: 0.24,
      clearcoatRoughness: 0.42,
      envMapIntensity: 1.15,
    }),
    jacketStitchMat: new THREE.MeshStandardMaterial({
      color: 0x242934,
      roughness: 0.6,
      metalness: 0.15,
    }),
    innerTopMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: innerTop.map,
      normalMap: innerTop.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.84,
      metalness: 0.02,
    }),
    jeansMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: jeans.map,
      normalMap: jeans.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.78,
      metalness: 0.04,
    }),
    bootLeatherMat: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: boots.map,
      normalMap: boots.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: boots.roughnessMap,
      roughness: 0.36,
      metalness: 0.12,
      clearcoat: 0.3,
      clearcoatRoughness: 0.35,
    }),
    bootSoleMat: new THREE.MeshStandardMaterial({
      color: 0x101218,
      roughness: 0.9,
      metalness: 0.04,
    }),
    metalHardwareMat: new THREE.MeshStandardMaterial({
      color: 0xb8c0cc,
      roughness: 0.24,
      metalness: 0.92,
    }),
    gunMat: new THREE.MeshStandardMaterial({
      color: 0x111827,
      metalness: 0.88,
      roughness: 0.24,
    }),
    glowMat: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: new THREE.Color('#38bdf8'),
      emissiveIntensity: 1.4,
    }),
  };

  return cachedSupritiMaterials;
}

let lastSupritiFlags = { normalMaps: true, roughnessMap: true, subsurfaceScattering: true };
let savedRoughnessMaps: {
  skin: THREE.Texture | null;
  hair: THREE.Texture | null;
  jacket: THREE.Texture | null;
  boots: THREE.Texture | null;
} | null = null;

export function applySupritiRenderFeatures(opts: {
  normalMaps: boolean;
  roughnessMap: boolean;
  subsurfaceScattering: boolean;
}): void {
  if (!cachedSupritiMaterials) return;
  const m = cachedSupritiMaterials;

  if (!savedRoughnessMaps) {
    savedRoughnessMaps = {
      skin: m.skinMat.roughnessMap,
      hair: m.hairMat.roughnessMap,
      jacket: m.jacketLeatherMat.roughnessMap,
      boots: m.bootLeatherMat.roughnessMap,
    };
  }

  if (opts.normalMaps !== lastSupritiFlags.normalMaps) {
    const s = opts.normalMaps ? 1 : 0;
    m.skinMat.normalScale.set(0.45 * s, 0.45 * s);
    m.hairMat.normalScale.set(0.7 * s, 0.7 * s);
    m.hairStrandMat.normalScale.set(0.65 * s, 0.65 * s);
    m.jacketLeatherMat.normalScale.set(0.85 * s, 0.85 * s);
    m.innerTopMat.normalScale.set(0.45 * s, 0.45 * s);
    m.jeansMat.normalScale.set(0.6 * s, 0.6 * s);
    m.bootLeatherMat.normalScale.set(0.75 * s, 0.75 * s);
  }

  if (opts.roughnessMap !== lastSupritiFlags.roughnessMap && savedRoughnessMaps) {
    m.skinMat.roughnessMap = opts.roughnessMap ? savedRoughnessMaps.skin : null;
    m.hairMat.roughnessMap = opts.roughnessMap ? savedRoughnessMaps.hair : null;
    m.jacketLeatherMat.roughnessMap = opts.roughnessMap ? savedRoughnessMaps.jacket : null;
    m.bootLeatherMat.roughnessMap = opts.roughnessMap ? savedRoughnessMaps.boots : null;
    m.skinMat.needsUpdate = true;
    m.hairMat.needsUpdate = true;
    m.jacketLeatherMat.needsUpdate = true;
    m.bootLeatherMat.needsUpdate = true;
  }

  if (opts.subsurfaceScattering !== lastSupritiFlags.subsurfaceScattering) {
    m.skinMat.sheen = opts.subsurfaceScattering ? 0.42 : 0;
    m.hairMat.sheen = opts.subsurfaceScattering ? 0.55 : 0;
    m.hairStrandMat.sheen = opts.subsurfaceScattering ? 0.62 : 0;
  }

  lastSupritiFlags = { ...opts };
}
