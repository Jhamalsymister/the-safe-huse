// Copyright (C) 2026 Jhamal Symister
// Licensed under the MIT License.

import * as THREE from 'three';

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface MaterialLibrary {
  concrete: THREE.MeshStandardMaterial;
  concreteDark: THREE.MeshStandardMaterial;
  brick: THREE.MeshStandardMaterial;
  asphalt: THREE.MeshStandardMaterial;
  asphaltOuter: THREE.MeshStandardMaterial;
  containerOlive: THREE.MeshStandardMaterial;
  containerBlue: THREE.MeshStandardMaterial;
  containerRust: THREE.MeshStandardMaterial;
  woodCrate: THREE.MeshStandardMaterial;
  hazardBlock: THREE.MeshStandardMaterial;
  metalGrate: THREE.MeshStandardMaterial;
  steelTrim: THREE.MeshStandardMaterial;
  barrelRed: THREE.MeshStandardMaterial;
  glassWindow: THREE.MeshStandardMaterial;
  horizonBuilding: THREE.MeshStandardMaterial;
  bulletDecal: THREE.MeshBasicMaterial;
  scorchDecal: THREE.MeshBasicMaterial;
  dispose: () => void;
}

function buildConcretePair(
  baseHex: string,
  seamHex: string,
  speckleLight: string,
  speckleDark: string,
  seed: number,
  aniso: number,
): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const rand = mulberry32(seed);
  const [c, ctx] = makeCanvas(size);
  const [rc, rctx] = makeCanvas(size);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#cfcfcf';
  rctx.fillRect(0, 0, size, size);

  // Subtle poured-concrete blotches
  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 14 + rand() * 38;
    const shade = rand() > 0.5 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.045)';
    ctx.fillStyle = shade;
    ctx.fillRect(x - rad * 0.5, y - rad * 0.5, rad, rad * (0.6 + rand() * 0.8));
    rctx.fillStyle = rand() > 0.5 ? 'rgba(235,235,235,0.12)' : 'rgba(165,165,165,0.12)';
    rctx.fillRect(x - rad * 0.5, y - rad * 0.5, rad, rad);
  }

  // Fine mineral grain
  for (let i = 0; i < 2400; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const s = rand() > 0.85 ? 2 : 1;
    ctx.fillStyle = rand() > 0.5 ? speckleLight : speckleDark;
    ctx.fillRect(x, y, s, s);
  }

  // Subtle voxel panel seams (2x2 block grid feel)
  ctx.strokeStyle = seamHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, size - 3, size - 3);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.stroke();

  // Edge bevel highlight for crisp block-world readability
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  ctx.strokeRect(4, 4, size / 2 - 6, size / 2 - 6);
  ctx.strokeRect(size / 2 + 2, 4, size / 2 - 6, size / 2 - 6);
  ctx.strokeRect(4, size / 2 + 2, size / 2 - 6, size / 2 - 6);
  ctx.strokeRect(size / 2 + 2, size / 2 + 2, size / 2 - 6, size / 2 - 6);

  // Formwork tie holes
  const holes = [
    [32, 32],
    [size - 32, 32],
    [32, size - 32],
    [size - 32, size - 32],
    [96, 32],
    [160, 32],
    [96, size - 32],
    [160, size - 32],
  ];
  for (const [hx, hy] of holes) {
    ctx.fillStyle = 'rgba(22,24,22,0.48)';
    ctx.beginPath();
    ctx.arc(hx, hy, 3.2, 0, Math.PI * 2);
    ctx.fill();
    rctx.fillStyle = '#efefef';
    rctx.beginPath();
    rctx.arc(hx, hy, 4, 0, Math.PI * 2);
    rctx.fill();
  }

  // Slight water streaking from top
  for (let i = 0; i < 14; i++) {
    const x = rand() * size;
    const h = 24 + rand() * 88;
    const grad = ctx.createLinearGradient(x, 0, x, h);
    grad.addColorStop(0, 'rgba(25,28,24,0.16)');
    grad.addColorStop(1, 'rgba(25,28,24,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, 2 + rand() * 5, h);
  }

  return {
    map: finalizeTexture(c, true, aniso),
    roughnessMap: finalizeTexture(rc, false, aniso),
  };
}

function buildBrickTexture(aniso: number): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const rand = mulberry32(411);
  const [c, ctx] = makeCanvas(size);
  const [rc, rctx] = makeCanvas(size);

  ctx.fillStyle = '#5e5b54';
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#e5e5e5';
  rctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 4;
  const bh = size / rows;
  const bw = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * bw + offset;
      const y = r * bh;
      const tone = 0.8 + rand() * 0.32;
      const red = Math.round(138 * tone);
      const grn = Math.round(78 * tone);
      const blu = Math.round(62 * tone);
      ctx.fillStyle = `rgb(${red},${grn},${blu})`;
      ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      const rv = Math.round(190 + rand() * 45);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      // Slight chip noise
      for (let k = 0; k < 14; k++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,235,220,0.08)' : 'rgba(20,10,8,0.12)';
        ctx.fillRect(x + 3 + rand() * (bw - 8), y + 3 + rand() * (bh - 8), 3, 2);
      }
    }
  }

  return {
    map: finalizeTexture(c, true, aniso),
    roughnessMap: finalizeTexture(rc, false, aniso),
  };
}

function buildAsphaltPair(aniso: number, repeat = 1): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const rand = mulberry32(808);
  const [c, ctx] = makeCanvas(size);
  const [rc, rctx] = makeCanvas(size);

  ctx.fillStyle = '#3b3f40';
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#c8c8c8';
  rctx.fillRect(0, 0, size, size);

  // Aggregate speckles
  for (let i = 0; i < 4800; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const bright = rand() > 0.5;
    ctx.fillStyle = bright ? 'rgba(210,214,208,0.08)' : 'rgba(10,12,14,0.14)';
    ctx.fillRect(x, y, 2, 2);
    if (i % 4 === 0) {
      rctx.fillStyle = bright ? 'rgba(180,180,180,0.22)' : 'rgba(235,235,235,0.22)';
      rctx.fillRect(x, y, 3, 3);
    }
  }

  // Slight damp patch variation for realistic specular glints
  for (let i = 0; i < 12; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 24 + rand() * 52;
    const grad = rctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, 'rgba(95,95,95,0.55)');
    grad.addColorStop(1, 'rgba(200,200,200,0)');
    rctx.fillStyle = grad;
    rctx.beginPath();
    rctx.arc(x, y, r, 0, Math.PI * 2);
    rctx.fill();

    const cgrad = ctx.createRadialGradient(x, y, 2, x, y, r);
    cgrad.addColorStop(0, 'rgba(16,18,18,0.18)');
    cgrad.addColorStop(1, 'rgba(16,18,18,0)');
    ctx.fillStyle = cgrad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle voxel expansion grid lines
  ctx.strokeStyle = 'rgba(16,18,19,0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.03)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.stroke();

  return {
    map: finalizeTexture(c, true, aniso, repeat, repeat),
    roughnessMap: finalizeTexture(rc, false, aniso, repeat, repeat),
  };
}

function buildContainerTexture(baseHex: string, darkHex: string, lightHex: string, seed: number, aniso: number) {
  const size = 256;
  const rand = mulberry32(seed);
  const [c, ctx] = makeCanvas(size);
  const [rc, rctx] = makeCanvas(size);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#9b9b9b';
  rctx.fillRect(0, 0, size, size);

  const stripes = 12;
  const sw = size / stripes;
  for (let i = 0; i < stripes; i++) {
    const x = i * sw;
    ctx.fillStyle = darkHex;
    ctx.fillRect(x, 0, sw * 0.28, size);
    ctx.fillStyle = lightHex;
    ctx.fillRect(x + sw * 0.28, 0, sw * 0.18, size);
    rctx.fillStyle = '#b4b4b4';
    rctx.fillRect(x, 0, sw * 0.28, size);
    rctx.fillStyle = '#7c7c7c';
    rctx.fillRect(x + sw * 0.28, 0, sw * 0.18, size);
  }

  // Heavy top/bottom steel beam rails
  ctx.fillStyle = 'rgba(18,20,20,0.42)';
  ctx.fillRect(0, 0, size, 18);
  ctx.fillRect(0, size - 18, size, 18);
  ctx.fillRect(0, 0, 14, size);
  ctx.fillRect(size - 14, 0, 14, size);

  // Scratches and weathering
  for (let i = 0; i < 45; i++) {
    ctx.fillStyle = rand() > 0.45 ? 'rgba(95,62,42,0.22)' : 'rgba(215,215,210,0.12)';
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillRect(x, y, 2 + rand() * 8, 6 + rand() * 24);
  }

  return {
    map: finalizeTexture(c, true, aniso),
    roughnessMap: finalizeTexture(rc, false, aniso),
  };
}

function buildWoodCrateTexture(aniso: number) {
  const size = 256;
  const rand = mulberry32(999);
  const [c, ctx] = makeCanvas(size);

  ctx.fillStyle = '#9c7849';
  ctx.fillRect(0, 0, size, size);

  // Horizontal planks
  const planks = 6;
  const ph = size / planks;
  for (let i = 0; i < planks; i++) {
    const tone = 0.88 + rand() * 0.24;
    ctx.fillStyle = `rgb(${Math.round(156 * tone)},${Math.round(118 * tone)},${Math.round(72 * tone)})`;
    ctx.fillRect(0, i * ph, size, ph - 2);
    for (let g = 0; g < 18; g++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(70,45,20,0.14)' : 'rgba(235,205,155,0.09)';
      ctx.fillRect(0, i * ph + rand() * ph, size, 1.5);
    }
    ctx.fillStyle = 'rgba(42,28,14,0.65)';
    ctx.fillRect(0, (i + 1) * ph - 2, size, 2);
  }

  // Outer frame + diagonal brace
  ctx.strokeStyle = '#75542e';
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, size - 22, size - 22);

  ctx.beginPath();
  ctx.moveTo(18, 18);
  ctx.lineTo(size - 18, size - 18);
  ctx.lineWidth = 18;
  ctx.strokeStyle = '#7d5a32';
  ctx.stroke();

  // Inner dark shadow around frame
  ctx.strokeStyle = 'rgba(30,20,10,0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(22, 22, size - 44, size - 44);

  // Nails
  const nailPts = [
    [12, 12],
    [size - 12, 12],
    [12, size - 12],
    [size - 12, size - 12],
    [size / 2, 12],
    [size / 2, size - 12],
  ];
  ctx.fillStyle = '#2c2926';
  for (const [nx, ny] of nailPts) {
    ctx.beginPath();
    ctx.arc(nx, ny, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(c, true, aniso);
}

function buildHazardTexture(aniso: number) {
  const size = 256;
  const [c, ctx] = makeCanvas(size);

  ctx.fillStyle = '#7a7d79';
  ctx.fillRect(0, 0, size, size);

  // Hazard stripe band across bottom half
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, size * 0.56, size, size * 0.44);
  ctx.clip();
  ctx.fillStyle = '#c89b32';
  ctx.fillRect(0, size * 0.56, size, size * 0.44);
  ctx.fillStyle = '#222426';
  for (let x = -size; x < size * 2; x += 44) {
    ctx.beginPath();
    ctx.moveTo(x, size);
    ctx.lineTo(x + 22, size);
    ctx.lineTo(x + 68, size * 0.56);
    ctx.lineTo(x + 46, size * 0.56);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Grime
  const rand = mulberry32(314);
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(20,20,18,0.12)' : 'rgba(240,240,235,0.08)';
    ctx.fillRect(rand() * size, rand() * size, 3, 2);
  }
  ctx.strokeStyle = 'rgba(20,22,20,0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, size - 4, size - 4);

  return finalizeTexture(c, true, aniso);
}

function buildMetalGrateTexture(aniso: number) {
  const size = 256;
  const [c, ctx] = makeCanvas(size);
  ctx.fillStyle = '#484d50';
  ctx.fillRect(0, 0, size, size);

  const step = 32;
  ctx.fillStyle = '#26292c';
  for (let y = 6; y < size; y += step) {
    for (let x = 6; x < size; x += step) {
      ctx.fillRect(x, y, step - 10, step - 10);
    }
  }
  ctx.strokeStyle = 'rgba(210,220,225,0.18)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
  }
  ctx.strokeRect(2, 2, size - 4, size - 4);

  return finalizeTexture(c, true, aniso);
}

function buildBulletDecalTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64);
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 28);
  g.addColorStop(0, 'rgba(8,8,8,0.95)');
  g.addColorStop(0.28, 'rgba(24,22,20,0.78)');
  g.addColorStop(0.55, 'rgba(92,88,82,0.34)');
  g.addColorStop(1, 'rgba(92,88,82,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildScorchDecalTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128);
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(10,10,10,0.92)');
  g.addColorStop(0.45, 'rgba(26,20,16,0.68)');
  g.addColorStop(0.75, 'rgba(42,36,30,0.22)');
  g.addColorStop(1, 'rgba(42,36,30,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMaterialLibrary(renderer: THREE.WebGLRenderer): MaterialLibrary {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const track = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };
  const trackM = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const conc = buildConcretePair('#8e918a', 'rgba(32,34,30,0.36)', 'rgba(240,242,235,0.09)', 'rgba(24,26,22,0.12)', 101, aniso);
  track(conc.map);
  track(conc.roughnessMap);

  const concDark = buildConcretePair('#585d5a', 'rgba(18,20,18,0.48)', 'rgba(195,200,192,0.07)', 'rgba(10,12,10,0.18)', 202, aniso);
  track(concDark.map);
  track(concDark.roughnessMap);

  const brickPair = buildBrickTexture(aniso);
  track(brickPair.map);
  track(brickPair.roughnessMap);

  const asphaltPair = buildAsphaltPair(aniso, 1);
  track(asphaltPair.map);
  track(asphaltPair.roughnessMap);

  const asphaltOuterPair = buildAsphaltPair(aniso, 22);
  track(asphaltOuterPair.map);
  track(asphaltOuterPair.roughnessMap);

  const oliveC = buildContainerTexture('#4a5442', '#374030', '#5a6650', 501, aniso);
  const blueC = buildContainerTexture('#3e5163', '#2e3e4d', '#4c6378', 502, aniso);
  const rustC = buildContainerTexture('#7a4d3b', '#5d392a', '#8d5b47', 503, aniso);
  track(oliveC.map);
  track(oliveC.roughnessMap);
  track(blueC.map);
  track(blueC.roughnessMap);
  track(rustC.map);
  track(rustC.roughnessMap);

  const woodTex = track(buildWoodCrateTexture(aniso));
  const hazardTex = track(buildHazardTexture(aniso));
  const grateTex = track(buildMetalGrateTexture(aniso));
  const bulletTex = track(buildBulletDecalTexture());
  const scorchTex = track(buildScorchDecalTexture());

  const lib: MaterialLibrary = {
    concrete: trackM(
      new THREE.MeshStandardMaterial({
        map: conc.map,
        roughnessMap: conc.roughnessMap,
        roughness: 0.88,
        metalness: 0.04,
      }),
    ),
    concreteDark: trackM(
      new THREE.MeshStandardMaterial({
        map: concDark.map,
        roughnessMap: concDark.roughnessMap,
        roughness: 0.84,
        metalness: 0.08,
      }),
    ),
    brick: trackM(
      new THREE.MeshStandardMaterial({
        map: brickPair.map,
        roughnessMap: brickPair.roughnessMap,
        roughness: 0.92,
        metalness: 0.02,
      }),
    ),
    asphalt: trackM(
      new THREE.MeshStandardMaterial({
        map: asphaltPair.map,
        roughnessMap: asphaltPair.roughnessMap,
        roughness: 0.86,
        metalness: 0.05,
      }),
    ),
    asphaltOuter: trackM(
      new THREE.MeshStandardMaterial({
        map: asphaltOuterPair.map,
        roughnessMap: asphaltOuterPair.roughnessMap,
        roughness: 0.9,
        metalness: 0.03,
        color: 0xaab0ae,
      }),
    ),
    containerOlive: trackM(
      new THREE.MeshStandardMaterial({
        map: oliveC.map,
        roughnessMap: oliveC.roughnessMap,
        roughness: 0.54,
        metalness: 0.58,
      }),
    ),
    containerBlue: trackM(
      new THREE.MeshStandardMaterial({
        map: blueC.map,
        roughnessMap: blueC.roughnessMap,
        roughness: 0.52,
        metalness: 0.6,
      }),
    ),
    containerRust: trackM(
      new THREE.MeshStandardMaterial({
        map: rustC.map,
        roughnessMap: rustC.roughnessMap,
        roughness: 0.64,
        metalness: 0.48,
      }),
    ),
    woodCrate: trackM(
      new THREE.MeshStandardMaterial({
        map: woodTex,
        roughness: 0.84,
        metalness: 0.04,
      }),
    ),
    hazardBlock: trackM(
      new THREE.MeshStandardMaterial({
        map: hazardTex,
        roughness: 0.78,
        metalness: 0.08,
      }),
    ),
    metalGrate: trackM(
      new THREE.MeshStandardMaterial({
        map: grateTex,
        roughness: 0.42,
        metalness: 0.82,
      }),
    ),
    steelTrim: trackM(
      new THREE.MeshStandardMaterial({
        color: 0x3a4044,
        roughness: 0.34,
        metalness: 0.86,
      }),
    ),
    barrelRed: trackM(
      new THREE.MeshStandardMaterial({
        color: 0xa83228,
        roughness: 0.42,
        metalness: 0.45,
      }),
    ),
    glassWindow: trackM(
      new THREE.MeshStandardMaterial({
        color: 0x6f8591,
        roughness: 0.14,
        metalness: 0.2,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      }),
    ),
    horizonBuilding: trackM(
      new THREE.MeshStandardMaterial({
        color: 0x6e757a,
        roughness: 0.92,
        metalness: 0.05,
      }),
    ),
    bulletDecal: trackM(
      new THREE.MeshBasicMaterial({
        map: bulletTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    ),
    scorchDecal: trackM(
      new THREE.MeshBasicMaterial({
        map: scorchTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    ),
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };

  return lib;
}
