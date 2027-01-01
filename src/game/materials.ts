import * as THREE from 'three';
import { ProjectorSlideMode } from './types';

export interface MaterialLibrary {
  asphalt: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  marbleLobby: THREE.MeshStandardMaterial;
  officeCarpet: THREE.MeshStandardMaterial;
  executiveWalnut: THREE.MeshStandardMaterial;
  concreteWall: THREE.MeshStandardMaterial;
  interiorWall: THREE.MeshStandardMaterial;
  curtainGlass: THREE.MeshStandardMaterial;
  skyScraperFacade: THREE.MeshStandardMaterial;
  brushedSteel: THREE.MeshStandardMaterial;
  goldTrim: THREE.MeshStandardMaterial;
  darkWoodDesk: THREE.MeshStandardMaterial;
  leatherChair: THREE.MeshStandardMaterial;
  screenGlow: THREE.MeshStandardMaterial;
  projectorScreenMat: THREE.MeshStandardMaterial;
  updateProjectorSlide: (mode: ProjectorSlideMode) => void;
  setRainWetness: (wetness: number) => void;
  setProceduralNoiseEnabled: (enabled: boolean) => void;
  setRoughnessMapsEnabled: (enabled: boolean) => void;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeAlbedo(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  rx = 1,
  ry = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createMaterialLibrary(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
): MaterialLibrary {
  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), isSoftwareGl ? 1 : 4);
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Asphalt Road Texture (fast ImageData aggregate noise + subtle tire sheen)
  const [asphaltC, asphaltCtx] = makeCanvas(256, 256);
  const asphaltImg = asphaltCtx.createImageData(256, 256);
  const aData = asphaltImg.data;
  for (let i = 0; i < aData.length; i += 4) {
    const v = 24 + ((Math.random() * 24) | 0);
    aData[i] = v;
    aData[i + 1] = v + 2;
    aData[i + 2] = v + 5;
    aData[i + 3] = 255;
  }
  asphaltCtx.putImageData(asphaltImg, 0, 0);
  const asphaltTex = finalizeAlbedo(asphaltC, maxAniso, 16, 16);
  disposables.push(asphaltTex);

  const asphalt = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.84,
    metalness: 0.08,
  });

  // 2. Sidewalk Paver Texture
  const [paverC, paverCtx] = makeCanvas(256, 256);
  paverCtx.fillStyle = '#9aa0a8';
  paverCtx.fillRect(0, 0, 256, 256);
  const tile = 32;
  for (let y = 0; y < 256; y += tile) {
    for (let x = 0; x < 256; x += tile) {
      const shade = 142 + ((Math.random() * 18) | 0);
      paverCtx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
      paverCtx.fillRect(x + 1, y + 1, tile - 2, tile - 2);
    }
  }
  const paverTex = finalizeAlbedo(paverC, maxAniso, 12, 12);
  disposables.push(paverTex);
  const sidewalk = new THREE.MeshStandardMaterial({
    map: paverTex,
    roughness: 0.78,
    metalness: 0.05,
  });

  // 3. Lobby Charcoal-Slate Architectural Terrazzo Floor (high contrast, zero glare)
  const [marbleC, marbleCtx] = makeCanvas(256, 256);
  marbleCtx.fillStyle = '#3d4452';
  marbleCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 16; i++) {
    marbleCtx.strokeStyle =
      i % 3 === 0
        ? `rgba(212, 168, 83, ${0.14 + Math.random() * 0.12})`
        : `rgba(148, 163, 184, ${0.1 + Math.random() * 0.12})`;
    marbleCtx.lineWidth = 1 + Math.random() * 1.5;
    marbleCtx.beginPath();
    let mx = Math.random() * 256;
    let my = Math.random() * 256;
    marbleCtx.moveTo(mx, my);
    for (let s = 0; s < 5; s++) {
      mx += (Math.random() - 0.3) * 52;
      my += (Math.random() - 0.5) * 46;
      marbleCtx.lineTo(mx, my);
    }
    marbleCtx.stroke();
  }
  marbleCtx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  marbleCtx.lineWidth = 1.5;
  for (let g = 0; g <= 256; g += 64) {
    marbleCtx.beginPath();
    marbleCtx.moveTo(g, 0);
    marbleCtx.lineTo(g, 256);
    marbleCtx.stroke();
    marbleCtx.beginPath();
    marbleCtx.moveTo(0, g);
    marbleCtx.lineTo(256, g);
    marbleCtx.stroke();
  }
  const marbleTex = finalizeAlbedo(marbleC, maxAniso, 4, 4);
  disposables.push(marbleTex);
  const marbleLobby = new THREE.MeshStandardMaterial({
    map: marbleTex,
    roughness: 0.52,
    metalness: 0.08,
  });

  // 4. Woven Office Carpet Tiles (fast ImageData weave)
  const [carpetC, carpetCtx] = makeCanvas(256, 256);
  const carpetImg = carpetCtx.createImageData(256, 256);
  const cData = carpetImg.data;
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const alt = (((x >> 5) + (y >> 5)) & 1) === 0;
      const border = (x & 31) === 0 || (y & 31) === 0;
      const noise = ((Math.random() * 8) | 0) - 4;
      const idx = (y * 256 + x) * 4;
      const baseR = border ? 32 : alt ? 42 : 34;
      const baseG = border ? 40 : alt ? 53 : 43;
      const baseB = border ? 54 : alt ? 71 : 59;
      cData[idx] = baseR + noise;
      cData[idx + 1] = baseG + noise;
      cData[idx + 2] = baseB + noise;
      cData[idx + 3] = 255;
    }
  }
  carpetCtx.putImageData(carpetImg, 0, 0);
  const carpetTex = finalizeAlbedo(carpetC, maxAniso, 6, 6);
  disposables.push(carpetTex);
  const officeCarpet = new THREE.MeshStandardMaterial({
    map: carpetTex,
    roughness: 0.92,
    metalness: 0.02,
  });

  // 5. Executive Walnut Parquet
  const [walnutC, walnutCtx] = makeCanvas(256, 256);
  walnutCtx.fillStyle = '#3b2416';
  walnutCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const shade = (Math.random() * 14) | 0;
    walnutCtx.fillStyle = `rgb(${56 + shade}, ${34 + ((shade * 0.6) | 0)}, ${20 + ((shade * 0.4) | 0)})`;
    walnutCtx.fillRect(0, y + 1, 256, 14);
    walnutCtx.fillStyle = 'rgba(15, 8, 4, 0.35)';
    walnutCtx.fillRect(0, y, 256, 1);
  }
  const walnutTex = finalizeAlbedo(walnutC, maxAniso, 5, 5);
  disposables.push(walnutTex);
  const executiveWalnut = new THREE.MeshStandardMaterial({
    map: walnutTex,
    roughness: 0.38,
    metalness: 0.05,
  });

  // 6. Skyscraper Architectural Facade Texture
  const [facadeC, facadeCtx] = makeCanvas(256, 256);
  facadeCtx.fillStyle = '#182436';
  facadeCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    for (let x = 0; x < 256; x += 16) {
      const lit = Math.random() > 0.42;
      facadeCtx.fillStyle = lit ? '#466789' : '#1b2b40';
      facadeCtx.fillRect(x + 2, y + 2, 12, 12);
      if (lit && Math.random() > 0.6) {
        facadeCtx.fillStyle = 'rgba(253, 224, 150, 0.35)';
        facadeCtx.fillRect(x + 3, y + 4, 10, 8);
      }
    }
  }
  const facadeTex = finalizeAlbedo(facadeC, maxAniso, 2, 4);
  disposables.push(facadeTex);
  const skyScraperFacade = new THREE.MeshStandardMaterial({
    map: facadeTex,
    roughness: 0.28,
    metalness: 0.6,
    emissive: new THREE.Color('#132238'),
    emissiveMap: facadeTex,
    emissiveIntensity: 0.35,
  });

  // 7. Architectural Curtain Glass (fast PBR reflection without clearcoat/transmission multi-pass cost)
  const curtainGlass = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#6fb2db'),
    metalness: 0.22,
    roughness: 0.08,
    envMapIntensity: 1.35,
    transparent: true,
    opacity: isSoftwareGl ? 0.28 : 0.24,
    depthWrite: false,
  });

  const concreteWall = new THREE.MeshStandardMaterial({
    color: 0x7b8494,
    roughness: 0.88,
    metalness: 0.04,
  });

  const interiorWall = new THREE.MeshStandardMaterial({
    color: 0x949eae,
    roughness: 0.82,
    metalness: 0.04,
  });

  const brushedSteel = new THREE.MeshStandardMaterial({
    color: 0xc2c8d1,
    metalness: 0.9,
    roughness: 0.22,
  });

  const goldTrim = new THREE.MeshStandardMaterial({
    color: 0xd9a441,
    metalness: 0.94,
    roughness: 0.16,
  });

  const darkWoodDesk = new THREE.MeshStandardMaterial({
    color: 0x4b3121,
    roughness: 0.4,
    metalness: 0.06,
  });

  const leatherChair = new THREE.MeshStandardMaterial({
    color: 0x1a1c22,
    roughness: 0.45,
    metalness: 0.08,
  });

  const screenGlow = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: new THREE.Color('#38bdf8'),
    emissiveIntensity: 0.7,
    roughness: 0.15,
  });

  // 8. Dynamic Boardroom Projector Screen
  const [projC, projCtx] = makeCanvas(1024, 512);
  const projTex = new THREE.CanvasTexture(projC);
  projTex.colorSpace = THREE.SRGBColorSpace;
  projTex.anisotropy = maxAniso;
  disposables.push(projTex);

  const drawProjectorSlide = (mode: ProjectorSlideMode) => {
    if (mode === 'corporate') {
      projCtx.fillStyle = '#0f172a';
      projCtx.fillRect(0, 0, 1024, 512);
      projCtx.fillStyle = '#38bdf8';
      projCtx.font = 'bold 40px sans-serif';
      projCtx.fillText('APEXCORE INDIA — Q4 SYNERGY & KPI REVIEW', 64, 105);
      projCtx.fillStyle = '#94a3b8';
      projCtx.font = '26px sans-serif';
      projCtx.fillText('Presented by Mr. Kamlesh · Senior Operations Manager', 64, 165);
      projCtx.fillStyle = '#22c55e';
      projCtx.fillRect(80, 230, 175, 190);
      projCtx.fillStyle = '#3b82f6';
      projCtx.fillRect(295, 285, 175, 135);
      projCtx.fillStyle = '#f59e0b';
      projCtx.fillRect(510, 215, 175, 205);
      projCtx.fillStyle = '#e2e8f0';
      projCtx.font = 'bold 26px sans-serif';
      projCtx.fillText('"Zero Raises. Maximum Overtime!"', 715, 315);
    } else if (mode === 'memes') {
      projCtx.fillStyle = '#1e1b4b';
      projCtx.fillRect(0, 0, 1024, 512);
      projCtx.fillStyle = '#f59e0b';
      projCtx.fillRect(0, 0, 1024, 78);
      projCtx.fillStyle = '#111827';
      projCtx.font = 'bold 38px sans-serif';
      projCtx.fillText('KAMLESH MOTIVATIONAL SPEECH (REMIXED BY BUNTY)', 46, 52);
      projCtx.fillStyle = '#fef08a';
      projCtx.font = 'bold 34px sans-serif';
      projCtx.fillText('1. "Quick 5-min Friday 7:55 PM call" = 2 Hours', 60, 165);
      projCtx.fillText('2. Salary Hike Budget: 1 Free Samosa & Clapping', 60, 235);
      projCtx.fillStyle = '#38bdf8';
      projCtx.font = 'bold 36px sans-serif';
      projCtx.fillText('3. Manager Status: 100% CHILLI-ESPRESSO POWERED!', 60, 315);
      projCtx.fillStyle = '#f43f5e';
      projCtx.font = 'bold 46px sans-serif';
      projCtx.fillText('HAPPY WEEKEND EVERYONE!! (NOT YOU, SIR)', 65, 425);
    } else {
      projCtx.fillStyle = '#450a0a';
      projCtx.fillRect(0, 0, 1024, 512);
      projCtx.fillStyle = '#fbbf24';
      projCtx.fillRect(0, 0, 1024, 74);
      projCtx.fillStyle = '#111827';
      projCtx.font = 'bold 36px sans-serif';
      projCtx.fillText('EXPOSED: MR. KAMLESH SECRET FINANCIAL RECORDS', 52, 50);
      projCtx.fillStyle = '#fef2f2';
      projCtx.font = 'bold 31px sans-serif';
      projCtx.fillText('1. "Printer Paper" -> Rs. 85 Lakhs Luxury Farmhouse Lease', 60, 165);
      projCtx.fillText('2. "Team Offsite" -> Rs. 28 Lakhs Gold Karaoke Lounge', 60, 235);
      projCtx.fillText('3. "Staff Bonus Pool" -> Diverted to Kamlesh Offshore Account', 60, 305);
      projCtx.fillStyle = '#ef4444';
      projCtx.font = 'bold 48px sans-serif';
      projCtx.fillText('VERDICT: SUSPENDED PENDING INVESTIGATION!', 60, 425);
    }
    projTex.needsUpdate = true;
  };
  drawProjectorSlide('corporate');

  const projectorScreenMat = new THREE.MeshStandardMaterial({
    map: projTex,
    emissiveMap: projTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.75,
    roughness: 0.3,
  });

  disposables.push(
    asphalt,
    sidewalk,
    marbleLobby,
    officeCarpet,
    executiveWalnut,
    concreteWall,
    interiorWall,
    curtainGlass,
    skyScraperFacade,
    brushedSteel,
    goldTrim,
    darkWoodDesk,
    leatherChair,
    screenGlow,
    projectorScreenMat,
  );

  return {
    asphalt,
    sidewalk,
    marbleLobby,
    officeCarpet,
    executiveWalnut,
    concreteWall,
    interiorWall,
    curtainGlass,
    skyScraperFacade,
    brushedSteel,
    goldTrim,
    darkWoodDesk,
    leatherChair,
    screenGlow,
    projectorScreenMat,
    updateProjectorSlide: drawProjectorSlide,
    setRainWetness: (wetness: number) => {
      asphalt.roughness = THREE.MathUtils.lerp(0.84, 0.16, wetness);
      asphalt.metalness = THREE.MathUtils.lerp(0.08, 0.35, wetness);
      sidewalk.roughness = THREE.MathUtils.lerp(0.78, 0.25, wetness);
    },
    setProceduralNoiseEnabled: (() => {
      let current = true;
      return (enabled: boolean) => {
        if (enabled === current) return;
        current = enabled;
        asphalt.map = enabled ? asphaltTex : null;
        sidewalk.map = enabled ? paverTex : null;
        marbleLobby.map = enabled ? marbleTex : null;
        officeCarpet.map = enabled ? carpetTex : null;
        executiveWalnut.map = enabled ? walnutTex : null;
        skyScraperFacade.map = enabled ? facadeTex : null;
        skyScraperFacade.emissiveMap = enabled ? facadeTex : null;
        asphalt.needsUpdate = true;
        sidewalk.needsUpdate = true;
        marbleLobby.needsUpdate = true;
        officeCarpet.needsUpdate = true;
        executiveWalnut.needsUpdate = true;
        skyScraperFacade.needsUpdate = true;
      };
    })(),
    setRoughnessMapsEnabled: (() => {
      let current = true;
      return (enabled: boolean) => {
        if (enabled === current) return;
        current = enabled;
        marbleLobby.roughness = enabled ? 0.52 : 0.72;
        executiveWalnut.roughness = enabled ? 0.38 : 0.68;
        darkWoodDesk.roughness = enabled ? 0.4 : 0.72;
        leatherChair.roughness = enabled ? 0.45 : 0.78;
        brushedSteel.roughness = enabled ? 0.22 : 0.48;
      };
    })(),
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
