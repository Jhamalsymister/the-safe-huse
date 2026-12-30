// Copyright (C) 2026 Jhamal Symister
// Licensed under the MIT License.

import * as THREE from 'three';
import type { AABB } from './types';
import type { MaterialLibrary } from './textures';

export interface DestructibleCrate {
  id: string;
  mesh: THREE.Group;
  collider: AABB;
  hp: number;
  maxHp: number;
  position: THREE.Vector3;
  destroyed: boolean;
}

export interface ExplosiveBarrel {
  id: string;
  mesh: THREE.Group;
  collider: AABB;
  hp: number;
  position: THREE.Vector3;
  exploded: boolean;
}

export interface BuiltLevel {
  group: THREE.Group;
  colliders: AABB[];
  crates: DestructibleCrate[];
  barrels: ExplosiveBarrel[];
  raycastMeshes: THREE.Object3D[];
  spawnPoints: THREE.Vector3[];
  coverPoints: THREE.Vector3[];
  playerStart: THREE.Vector3;
  resetProps: () => void;
  dispose: () => void;
}

export const ARENA_HALF = 28; // 56m x 56m playable block courtyard

function makeBoxCollider(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, tag: AABB['tag'] = 'solid', id?: string): AABB {
  return {
    minX: cx - sx * 0.5,
    maxX: cx + sx * 0.5,
    minY: cy - sy * 0.5,
    maxY: cy + sy * 0.5,
    minZ: cz - sz * 0.5,
    maxZ: cz + sz * 0.5,
    tag,
    id,
  };
}

function makeTiledBoxGeometry(sx: number, sy: number, sz: number, tileScale = 2): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(sx, sy, sz);
  const uv = geo.attributes.uv;
  // Face ordering in Three.js BoxGeometry: +x, -x, +y, -y, +z, -z
  const dims: [number, number][] = [
    [sz / tileScale, sy / tileScale],
    [sz / tileScale, sy / tileScale],
    [sx / tileScale, sz / tileScale],
    [sx / tileScale, sz / tileScale],
    [sx / tileScale, sy / tileScale],
    [sx / tileScale, sy / tileScale],
  ];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = dims[f];
    for (let v = 0; v < 4; v++) {
      const idx = f * 4 + v;
      uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

export function buildArenaLevel(mats: MaterialLibrary): BuiltLevel {
  const group = new THREE.Group();
  const colliders: AABB[] = [];
  const crates: DestructibleCrate[] = [];
  const barrels: ExplosiveBarrel[] = [];
  const raycastMeshes: THREE.Object3D[] = [];
  const geometries: THREE.BufferGeometry[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  const addBlock = (
    cx: number,
    baseY: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    mat: THREE.Material,
    opts?: { collide?: boolean; castShadow?: boolean; tileScale?: number; tag?: AABB['tag'] },
  ) => {
    const collide = opts?.collide ?? true;
    const castShadow = opts?.castShadow ?? true;
    const tileScale = opts?.tileScale ?? 2;
    const geo = trackGeo(makeTiledBoxGeometry(sx, sy, sz, tileScale));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, baseY + sy * 0.5, cz);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.userData = { surface: mat === mats.containerOlive || mat === mats.containerBlue || mat === mats.containerRust || mat === mats.steelTrim || mat === mats.metalGrate ? 'metal' : mat === mats.woodCrate ? 'wood' : 'concrete' };
    group.add(mesh);
    if (collide) {
      colliders.push(makeBoxCollider(cx, baseY + sy * 0.5, cz, sx, sy, sz, opts?.tag ?? 'solid'));
      raycastMeshes.push(mesh);
    }
    return mesh;
  };

  // Multi-part shipping container
  const addContainer = (cx: number, baseY: number, cz: number, rotY: number, mat: THREE.Material) => {
    const isZ = Math.abs(Math.sin(rotY)) > 0.7;
    const w = 2.6;
    const h = 2.8;
    const l = 6.2;
    const cont = new THREE.Group();
    cont.position.set(cx, baseY, cz);
    cont.rotation.y = rotY;

    const bodyGeo = trackGeo(makeTiledBoxGeometry(w, h, l, 2.6));
    const body = new THREE.Mesh(bodyGeo, mat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData = { surface: 'metal' };
    cont.add(body);
    raycastMeshes.push(body);

    // Corner vertical steel posts (accent read)
    const postGeo = trackGeo(new THREE.BoxGeometry(0.18, h + 0.04, 0.18));
    for (const px of [-w * 0.5, w * 0.5]) {
      for (const pz of [-l * 0.5, l * 0.5]) {
        const post = new THREE.Mesh(postGeo, mats.steelTrim);
        post.position.set(px, h * 0.5, pz);
        post.castShadow = true;
        cont.add(post);
      }
    }

    // Roof rails
    const railGeo = trackGeo(new THREE.BoxGeometry(w + 0.06, 0.12, l + 0.06));
    const roof = new THREE.Mesh(railGeo, mats.steelTrim);
    roof.position.y = h + 0.04;
    roof.receiveShadow = true;
    cont.add(roof);

    // End locking bars on front face
    const barGeo = trackGeo(new THREE.BoxGeometry(0.06, h * 0.88, 0.08));
    for (const bx of [-0.55, -0.25, 0.25, 0.55]) {
      const bar = new THREE.Mesh(barGeo, mats.steelTrim);
      bar.position.set(bx, h * 0.5, l * 0.5 + 0.03);
      cont.add(bar);
    }

    group.add(cont);
    colliders.push(makeBoxCollider(cx, baseY + h * 0.5, cz, isZ ? l : w, h, isZ ? w : l, 'solid'));
  };

  // Multi-part jersey barrier
  const addBarrier = (cx: number, cz: number, horizontal: boolean) => {
    const sx = horizontal ? 3.2 : 0.75;
    const sz = horizontal ? 0.75 : 3.2;
    // Stepped concrete base + hazard waist + narrower top cap
    addBlock(cx, 0, cz, sx, 0.34, sz, mats.hazardBlock, { collide: false, tileScale: 1.6 });
    addBlock(cx, 0.34, cz, horizontal ? 3.1 : 0.52, 0.62, horizontal ? 0.52 : 3.1, mats.concrete, { collide: false, tileScale: 1.6 });
    addBlock(cx, 0.96, cz, horizontal ? 3.05 : 0.36, 0.26, horizontal ? 0.36 : 3.05, mats.concreteDark, { collide: false, tileScale: 1.6 });

    // Invisible collision proxy
    const proxyGeo = trackGeo(new THREE.BoxGeometry(sx, 1.22, sz));
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
    const proxy = new THREE.Mesh(proxyGeo, proxyMat);
    proxy.position.set(cx, 0.61, cz);
    proxy.userData = { surface: 'concrete' };
    group.add(proxy);
    raycastMeshes.push(proxy);
    colliders.push(makeBoxCollider(cx, 0.61, cz, sx, 1.22, sz, 'solid'));
  };

  // Destructible composite wooden crate
  const crateGeo = trackGeo(new THREE.BoxGeometry(1.18, 1.18, 1.18));
  const crateTrimGeo = trackGeo(new THREE.BoxGeometry(1.24, 0.14, 1.24));
  const createCrate = (id: string, x: number, baseY: number, z: number) => {
    const cg = new THREE.Group();
    cg.position.set(x, baseY, z);

    const core = new THREE.Mesh(crateGeo, mats.woodCrate);
    core.position.y = 0.59;
    core.castShadow = true;
    core.receiveShadow = true;
    core.userData = { surface: 'wood', crateId: id };
    cg.add(core);
    raycastMeshes.push(core);

    const topTrim = new THREE.Mesh(crateTrimGeo, mats.steelTrim);
    topTrim.position.y = 1.11;
    cg.add(topTrim);
    const botTrim = new THREE.Mesh(crateTrimGeo, mats.steelTrim);
    botTrim.position.y = 0.08;
    cg.add(botTrim);

    group.add(cg);
    const col = makeBoxCollider(x, baseY + 0.59, z, 1.22, 1.18, 1.22, 'crate', id);
    colliders.push(col);
    crates.push({
      id,
      mesh: cg,
      collider: col,
      hp: 46,
      maxHp: 46,
      position: new THREE.Vector3(x, baseY + 0.59, z),
      destroyed: false,
    });
  };

  // Composite explosive fuel barrel (octagonal blocky style)
  const barrelBodyGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 1.18, 10));
  const barrelRingGeo = trackGeo(new THREE.CylinderGeometry(0.45, 0.45, 0.09, 10));
  const barrelCapGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 6));
  const createBarrel = (id: string, x: number, baseY: number, z: number) => {
    const bg = new THREE.Group();
    bg.position.set(x, baseY, z);

    const body = new THREE.Mesh(barrelBodyGeo, mats.barrelRed);
    body.position.y = 0.59;
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData = { surface: 'metal', barrelId: id };
    bg.add(body);
    raycastMeshes.push(body);

    for (const ry of [0.16, 0.59, 1.02]) {
      const ring = new THREE.Mesh(barrelRingGeo, mats.steelTrim);
      ring.position.y = ry;
      bg.add(ring);
    }
    // Hazard band around middle
    const bandGeo = trackGeo(new THREE.CylinderGeometry(0.435, 0.435, 0.2, 10));
    const band = new THREE.Mesh(bandGeo, mats.hazardBlock);
    band.position.y = 0.6;
    bg.add(band);

    const cap = new THREE.Mesh(barrelCapGeo, mats.steelTrim);
    cap.position.set(0.18, 1.2, 0.08);
    bg.add(cap);

    group.add(bg);
    const col = makeBoxCollider(x, baseY + 0.59, z, 0.9, 1.2, 0.9, 'barrel', id);
    colliders.push(col);
    barrels.push({
      id,
      mesh: bg,
      collider: col,
      hp: 34,
      position: new THREE.Vector3(x, baseY + 0.59, z),
      exploded: false,
    });
  };

  // --- 1. EXTENDED GROUND & HORIZON PERIMETER (No floating box void) ---
  const outerGroundGeo = trackGeo(new THREE.PlaneGeometry(340, 340));
  const outerGround = new THREE.Mesh(outerGroundGeo, mats.asphaltOuter);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.02;
  outerGround.receiveShadow = true;
  group.add(outerGround);

  // Playable courtyard asphalt floor slab (slightly raised to avoid Z-fighting)
  const courtGeo = trackGeo(new THREE.BoxGeometry(ARENA_HALF * 2, 0.08, ARENA_HALF * 2));
  const uvCourt = courtGeo.attributes.uv;
  for (let i = 0; i < uvCourt.count; i++) {
    uvCourt.setXY(i, uvCourt.getX(i) * 14, uvCourt.getY(i) * 14);
  }
  const court = new THREE.Mesh(courtGeo, mats.asphalt);
  court.position.y = -0.04;
  court.receiveShadow = true;
  court.userData = { surface: 'concrete' };
  group.add(court);
  raycastMeshes.push(court);

  // Subtle painted lane markings / courtyard cross
  const stripeMat = new THREE.MeshBasicMaterial({
    color: 0xc9a145,
    transparent: true,
    opacity: 0.5,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const laneGeo = trackGeo(new THREE.PlaneGeometry(0.22, 42));
  for (const lx of [-10.5, 10.5]) {
    const lane = new THREE.Mesh(laneGeo, stripeMat);
    lane.rotation.x = -Math.PI / 2;
    lane.position.set(lx, 0.015, 0);
    group.add(lane);
  }
  const centerPadGeo = trackGeo(new THREE.PlaneGeometry(11, 11));
  const centerPad = new THREE.Mesh(centerPadGeo, mats.concreteDark);
  centerPad.rotation.x = -Math.PI / 2;
  centerPad.position.set(0, 0.012, 0);
  centerPad.receiveShadow = true;
  group.add(centerPad);

  // --- 2. ARENA PERIMETER WALLS (Stepped concrete compound + distant skyline blocks) ---
  const wallH = 5.5;
  const wallT = 1.6;
  addBlock(0, 0, -ARENA_HALF - 0.8, ARENA_HALF * 2 + 3.2, wallH, wallT, mats.concreteDark, { tileScale: 3 });
  addBlock(0, 0, ARENA_HALF + 0.8, ARENA_HALF * 2 + 3.2, wallH, wallT, mats.concreteDark, { tileScale: 3 });
  addBlock(-ARENA_HALF - 0.8, 0, 0, wallT, wallH, ARENA_HALF * 2, mats.concreteDark, { tileScale: 3 });
  addBlock(ARENA_HALF + 0.8, 0, 0, wallT, wallH, ARENA_HALF * 2, mats.concreteDark, { tileScale: 3 });

  // Perimeter parapet cap trim & guard posts
  for (let i = -24; i <= 24; i += 8) {
    addBlock(i, wallH, -ARENA_HALF - 0.8, 1.2, 0.85, 1.85, mats.hazardBlock, { collide: false });
    addBlock(i, wallH, ARENA_HALF + 0.8, 1.2, 0.85, 1.85, mats.hazardBlock, { collide: false });
    addBlock(-ARENA_HALF - 0.8, wallH, i, 1.85, 0.85, 1.2, mats.hazardBlock, { collide: false });
    addBlock(ARENA_HALF + 0.8, wallH, i, 1.85, 0.85, 1.2, mats.hazardBlock, { collide: false });
  }

  // Distant industrial skyline block silhouettes (extended background depth beyond arena walls)
  const skylineSpecs: [number, number, number, number, number][] = [
    [-46, -42, 18, 22, 16],
    [-20, -52, 24, 30, 14],
    [14, -48, 20, 18, 15],
    [44, -44, 22, 26, 18],
    [-50, -8, 16, 16, 28],
    [-48, 28, 18, 24, 22],
    [48, -10, 16, 20, 26],
    [50, 26, 20, 28, 20],
    [-22, 50, 26, 22, 16],
    [18, 52, 24, 32, 18],
    [0, -76, 40, 44, 20],
    [-70, -68, 26, 36, 26],
    [72, -66, 28, 38, 24],
    [-74, 58, 28, 30, 24],
    [74, 62, 24, 34, 24],
  ];
  for (const [bx, bz, sx, sy, sz] of skylineSpecs) {
    const geo = trackGeo(new THREE.BoxGeometry(sx, sy, sz));
    const m = new THREE.Mesh(geo, mats.horizonBuilding);
    m.position.set(bx, sy * 0.5, bz);
    m.receiveShadow = false;
    m.castShadow = false;
    group.add(m);
    // Rooftop block accent
    const capGeo = trackGeo(new THREE.BoxGeometry(sx * 0.48, 3.2, sz * 0.48));
    const cap = new THREE.Mesh(capGeo, mats.concreteDark);
    cap.position.set(bx - sx * 0.12, sy + 1.6, bz);
    group.add(cap);
  }

  // Tall steel yard floodlight masts outside corners for tactical skyline readability
  const mastGeo = trackGeo(new THREE.BoxGeometry(0.45, 16, 0.45));
  const lampHeadGeo = trackGeo(new THREE.BoxGeometry(2.4, 0.85, 0.9));
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xeaf2f6 });
  const lampGlowGeo = trackGeo(new THREE.BoxGeometry(2.1, 0.45, 0.12));
  for (const [mx, mz] of [
    [-29.5, -29.5],
    [29.5, -29.5],
    [-29.5, 29.5],
    [29.5, 29.5],
  ]) {
    const mast = new THREE.Mesh(mastGeo, mats.steelTrim);
    mast.position.set(mx, 8, mz);
    group.add(mast);
    const head = new THREE.Mesh(lampHeadGeo, mats.steelTrim);
    head.position.set(mx, 16.1, mz);
    head.lookAt(0, 0, 0);
    group.add(head);
    const glow = new THREE.Mesh(lampGlowGeo, lampGlowMat);
    glow.position.set(0, 0, 0.46);
    head.add(glow);
  }

  // --- 3. CENTRAL COURTYARD STRUCTURES ---
  // Center raised concrete kill-box island with low walls
  addBlock(0, 0, 0, 4.2, 1.35, 4.2, mats.concrete, { tileScale: 2 });
  addBlock(0, 1.35, 0, 4.4, 0.2, 4.4, mats.hazardBlock, { collide: false, tileScale: 2 });
  // Vertical pillar rising from center for strong CQB angles
  addBlock(0, 1.55, 0, 1.8, 3.4, 1.8, mats.concreteDark, { tileScale: 1.8 });
  addBlock(0, 4.95, 0, 2.0, 0.35, 2.0, mats.steelTrim, { collide: false });

  // Courtyard shipping containers
  addContainer(-10, 0, -9, Math.PI * 0.5, mats.containerOlive);
  addContainer(10, 0, -8.5, Math.PI * 0.5, mats.containerBlue);
  addContainer(11, 0, 9.5, 0, mats.containerRust);
  addContainer(-12, 0, 10, 0, mats.containerOlive);
  // Double-stacked container on north flank
  addContainer(-10, 2.8, -9, Math.PI * 0.5, mats.containerRust);

  // Jersey barriers for tactical peeking
  addBarrier(0, -10.5, true);
  addBarrier(0, 10.5, true);
  addBarrier(-7.2, 0.5, false);
  addBarrier(7.2, -0.5, false);
  addBarrier(-18.5, -1.5, true);
  addBarrier(18.5, 1.5, true);

  // --- 4. WEST BRICK KILLHOUSE / BUNKER (Enterable with doorways & windows) ---
  // Outer walls x = -23..-16, z = -16..-6
  addBlock(-22.5, 0, -11, 1.0, 4.4, 10, mats.brick, { tileScale: 2 }); // back west
  addBlock(-19.5, 0, -16, 7.0, 4.4, 1.0, mats.brick, { tileScale: 2 }); // north wall
  // South wall with doorway
  addBlock(-21.2, 0, -6, 3.4, 4.4, 1.0, mats.brick, { tileScale: 2 });
  addBlock(-17.0, 0, -6, 2.0, 4.4, 1.0, mats.brick, { tileScale: 2 });
  addBlock(-18.8, 3.0, -6, 2.2, 1.4, 1.0, mats.concreteDark, { tileScale: 1.8 }); // lintel
  // East facing wall with window cutout & doorway
  addBlock(-16.0, 0, -13.5, 1.0, 4.4, 4.0, mats.brick, { tileScale: 2 });
  addBlock(-16.0, 0, -9.8, 1.0, 1.25, 3.4, mats.brick, { tileScale: 2 }); // window sill
  addBlock(-16.0, 2.9, -9.8, 1.0, 1.5, 3.4, mats.concreteDark, { tileScale: 2 }); // window header
  // Glass pane inside window
  const wPane = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 1.65, 3.4)), mats.glassWindow);
  wPane.position.set(-16.0, 2.08, -9.8);
  group.add(wPane);
  // Roof deck (playable upper flank?) + parapet
  addBlock(-19.5, 4.4, -11, 7.6, 0.4, 10.8, mats.concreteDark, { tileScale: 2.5 });
  addBlock(-16.0, 4.8, -11, 0.5, 0.7, 10.8, mats.hazardBlock, { tileScale: 2 });

  // --- 5. EAST ELEVATED CATWALK & STAIRS ---
  // Catwalk platform x = 16..24, z = -15..-4 at height 3.0m
  addBlock(20, 2.8, -10, 7.6, 0.35, 11, mats.metalGrate, { tileScale: 2 });
  // Support steel columns
  for (const px of [16.6, 23.4]) {
    for (const pz of [-15, -10, -5]) {
      addBlock(px, 0, pz, 0.45, 2.8, 0.45, mats.steelTrim, { tileScale: 1 });
    }
  }
  // Low tactical railing along west edge
  addBlock(16.3, 3.15, -10, 0.25, 0.95, 10.6, mats.hazardBlock, { tileScale: 2 });
  // Climbable block staircase leading from z = +3 up to catwalk at z = -4.5
  const steps = 6;
  for (let i = 0; i < steps; i++) {
    const sh = ((i + 1) / steps) * 2.8;
    const sz = -4.5 + (steps - i) * 1.15;
    addBlock(21.2, 0, sz, 3.4, sh, 1.25, mats.concrete, { tileScale: 1.5 });
  }

  // --- 6. NORTH OVERPASS BRIDGE & CHECKPOINT ---
  addBlock(0, 0, -21, 14, 1.2, 4.5, mats.concreteDark, { tileScale: 2 });
  addBlock(-8.5, 0, -21, 3.0, 4.8, 4.5, mats.brick, { tileScale: 2 });
  addBlock(8.5, 0, -21, 3.0, 4.8, 4.5, mats.brick, { tileScale: 2 });
  addBlock(0, 4.4, -21, 15.0, 0.65, 4.8, mats.concreteDark, { tileScale: 2.5 });
  addBlock(0, 5.05, -18.8, 15.0, 0.55, 0.4, mats.hazardBlock, { collide: false, tileScale: 2 });
  // Access steps to raised north deck
  addBlock(-7.6, 0, -18.2, 3.2, 0.6, 1.4, mats.concrete, { tileScale: 1.5 });
  addBlock(7.6, 0, -18.2, 3.2, 0.6, 1.4, mats.concrete, { tileScale: 1.5 });

  // --- 7. SOUTH SPAWN GUARDHOUSE ---
  addBlock(-6.5, 0, 21.5, 3.8, 3.2, 2.2, mats.concrete, { tileScale: 2 });
  addBlock(6.5, 0, 21.5, 3.8, 3.2, 2.2, mats.concrete, { tileScale: 2 });
  addBlock(0, 0, 24.5, 8.2, 2.6, 1.6, mats.hazardBlock, { tileScale: 2 });

  // --- 8. DESTRUCTIBLE WOOD CRATES ---
  const crateSpecs: [number, number, number][] = [
    [-4.2, 0, -4.5],
    [-4.2, 1.18, -4.5],
    [-2.9, 0, -4.5],
    [4.4, 0, 3.8],
    [5.65, 0, 3.8],
    [4.4, 1.18, 3.8],
    [-13.5, 0, -1.8],
    [13.5, 0, -1.5],
    [18.2, 3.15, -11.5],
    [0, 1.2, -20.5],
    [-18.8, 0, -12.5],
    [6.5, 0, 14.5],
    [-6.5, 0, 15.2],
  ];
  crateSpecs.forEach(([x, y, z], i) => createCrate(`crate_${i}`, x, y, z));

  // --- 9. EXPLOSIVE FUEL BARRELS ---
  const barrelSpecs: [number, number, number][] = [
    [-5.8, 0, -9.2],
    [6.0, 0, -8.8],
    [0.0, 0, -13.5],
    [14.2, 0, 6.2],
    [-14.6, 0, 6.4],
    [19.2, 3.15, -7.8],
    [-17.2, 0, -8.2],
    [3.8, 0, 8.5],
  ];
  barrelSpecs.forEach(([x, y, z], i) => createBarrel(`barrel_${i}`, x, y, z));

  // Spawn & tactical cover points for enemies
  const spawnPoints = [
    new THREE.Vector3(-19.5, 0, -12),
    new THREE.Vector3(0, 1.2, -21),
    new THREE.Vector3(20, 3.15, -12.5),
    new THREE.Vector3(-22, 0, 2),
    new THREE.Vector3(22, 0, 4),
    new THREE.Vector3(-14, 0, -22),
    new THREE.Vector3(14, 0, -22),
    new THREE.Vector3(-21, 0, 16),
    new THREE.Vector3(21, 0, 16),
    new THREE.Vector3(0, 0, -15),
    new THREE.Vector3(-9, 0, 4),
    new THREE.Vector3(9, 0, 3),
  ];

  const coverPoints = [
    new THREE.Vector3(-7.5, 0, -5),
    new THREE.Vector3(7.5, 0, -5),
    new THREE.Vector3(0, 0, -8.5),
    new THREE.Vector3(-5.5, 0, 2),
    new THREE.Vector3(5.5, 0, 2),
    new THREE.Vector3(-14, 0, -8),
    new THREE.Vector3(14, 0, -8),
    new THREE.Vector3(19, 3.15, -9),
    new THREE.Vector3(-19, 0, -10),
    new THREE.Vector3(0, 1.2, -19.5),
    new THREE.Vector3(-10, 0, 14),
    new THREE.Vector3(10, 0, 14),
  ];

  const resetProps = () => {
    crates.forEach((c) => {
      c.hp = c.maxHp;
      c.destroyed = false;
      c.mesh.visible = true;
      c.collider.tag = 'crate';
    });
    barrels.forEach((b) => {
      b.hp = 34;
      b.exploded = false;
      b.mesh.visible = true;
      b.collider.tag = 'barrel';
    });
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    stripeMat.dispose();
    lampGlowMat.dispose();
  };

  return {
    group,
    colliders,
    crates,
    barrels,
    raycastMeshes,
    spawnPoints,
    coverPoints,
    playerStart: new THREE.Vector3(0, 0, 18.5),
    resetProps,
    dispose,
  };
}
