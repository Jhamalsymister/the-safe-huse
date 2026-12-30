// Copyright (C) 2026 Jhamal Symister
// Licensed under the MIT License.

import * as THREE from 'three';

export type EnemyRole = 'rifleman' | 'breacher' | 'flanker';

export interface EnemyUnit {
  id: number;
  role: EnemyRole;
  group: THREE.Group;
  hitMeshes: THREE.Mesh[];
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  fireCooldown: number;
  telegraphTimer: number; // brief glint before firing
  staggerTimer: number;
  strafeDir: number;
  strafeTimer: number;
  targetPoint: THREE.Vector3;
  walkPhase: number;
  alive: boolean;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  weaponArm: THREE.Object3D;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
  visorGlow: THREE.Mesh;
  damageFlash: number;
}

const SHARED = {
  initialized: false,
  bootGeo: null as THREE.BoxGeometry | null,
  legGeo: null as THREE.BoxGeometry | null,
  torsoGeo: null as THREE.BoxGeometry | null,
  vestGeo: null as THREE.BoxGeometry | null,
  pouchGeo: null as THREE.BoxGeometry | null,
  packGeo: null as THREE.BoxGeometry | null,
  headGeo: null as THREE.BoxGeometry | null,
  helmetGeo: null as THREE.BoxGeometry | null,
  visorGeo: null as THREE.BoxGeometry | null,
  armGeo: null as THREE.BoxGeometry | null,
  gunGeo: null as THREE.BoxGeometry | null,
  flashGeo: null as THREE.OctahedronGeometry | null,
  bootMat: null as THREE.MeshStandardMaterial | null,
  pantsMat: null as THREE.MeshStandardMaterial | null,
  rifleMat: null as THREE.MeshStandardMaterial | null,
  helmetMat: null as THREE.MeshStandardMaterial | null,
  skinMat: null as THREE.MeshStandardMaterial | null,
};

function ensureShared() {
  if (SHARED.initialized) return;
  SHARED.initialized = true;
  SHARED.bootGeo = new THREE.BoxGeometry(0.24, 0.16, 0.3);
  SHARED.legGeo = new THREE.BoxGeometry(0.22, 0.68, 0.24);
  SHARED.torsoGeo = new THREE.BoxGeometry(0.56, 0.66, 0.32);
  SHARED.vestGeo = new THREE.BoxGeometry(0.62, 0.52, 0.39);
  SHARED.pouchGeo = new THREE.BoxGeometry(0.14, 0.16, 0.08);
  SHARED.packGeo = new THREE.BoxGeometry(0.4, 0.44, 0.2);
  SHARED.headGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
  SHARED.helmetGeo = new THREE.BoxGeometry(0.39, 0.22, 0.4);
  SHARED.visorGeo = new THREE.BoxGeometry(0.28, 0.075, 0.06);
  SHARED.armGeo = new THREE.BoxGeometry(0.18, 0.58, 0.18);
  SHARED.gunGeo = new THREE.BoxGeometry(0.085, 0.13, 0.68);
  SHARED.flashGeo = new THREE.OctahedronGeometry(0.14, 0);

  SHARED.bootMat = new THREE.MeshStandardMaterial({ color: 0x1d1e1d, roughness: 0.85, metalness: 0.08 });
  SHARED.pantsMat = new THREE.MeshStandardMaterial({ color: 0x383c39, roughness: 0.9, metalness: 0.02 });
  SHARED.rifleMat = new THREE.MeshStandardMaterial({ color: 0x1c2023, roughness: 0.32, metalness: 0.85 });
  SHARED.helmetMat = new THREE.MeshStandardMaterial({ color: 0x2a2e2c, roughness: 0.55, metalness: 0.28 });
  SHARED.skinMat = new THREE.MeshStandardMaterial({ color: 0x5c534a, roughness: 0.85, metalness: 0.0 });
}

export function spawnEnemyUnit(id: number, role: EnemyRole, pos: THREE.Vector3, wave: number): EnemyUnit {
  ensureShared();
  const group = new THREE.Group();
  group.position.copy(pos);

  const scale = role === 'breacher' ? 1.12 : role === 'flanker' ? 0.94 : 1.0;
  group.scale.setScalar(scale);

  const armorHex = role === 'breacher' ? 0x6b604b : role === 'flanker' ? 0x31363c : 0x4b5446;
  const visorHex = role === 'breacher' ? 0xff7b29 : role === 'flanker' ? 0xff3b3b : 0xff453a;

  const vestMat = new THREE.MeshStandardMaterial({ color: armorHex, roughness: 0.72, metalness: 0.15 });
  const visorMat = new THREE.MeshBasicMaterial({ color: visorHex });
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffd175, transparent: true, opacity: 0.95 });

  const hitMeshes: THREE.Mesh[] = [];
  const registerHit = (mesh: THREE.Mesh, zone: 'head' | 'torso' | 'limb') => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { enemyId: id, zone };
    hitMeshes.push(mesh);
  };

  // Left & Right articulated legs (pivoted at hip height 0.82)
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.15, 0.82, 0);
  const llMesh = new THREE.Mesh(SHARED.legGeo!, SHARED.pantsMat!);
  llMesh.position.y = -0.34;
  registerHit(llMesh, 'limb');
  leftLeg.add(llMesh);
  const lbMesh = new THREE.Mesh(SHARED.bootGeo!, SHARED.bootMat!);
  lbMesh.position.set(0, -0.74, -0.04);
  leftLeg.add(lbMesh);
  group.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.15, 0.82, 0);
  const rlMesh = new THREE.Mesh(SHARED.legGeo!, SHARED.pantsMat!);
  rlMesh.position.y = -0.34;
  registerHit(rlMesh, 'limb');
  rightLeg.add(rlMesh);
  const rbMesh = new THREE.Mesh(SHARED.bootGeo!, SHARED.bootMat!);
  rbMesh.position.set(0, -0.74, -0.04);
  rightLeg.add(rbMesh);
  group.add(rightLeg);

  // Torso & Tactical Plate Carrier
  const torso = new THREE.Mesh(SHARED.torsoGeo!, SHARED.pantsMat!);
  torso.position.y = 1.15;
  registerHit(torso, 'torso');
  group.add(torso);

  const vest = new THREE.Mesh(SHARED.vestGeo!, vestMat);
  vest.position.y = 1.19;
  registerHit(vest, 'torso');
  group.add(vest);

  // Chest magazine pouches (secondary accent silhouette)
  for (const px of [-0.17, 0, 0.17]) {
    const pouch = new THREE.Mesh(SHARED.pouchGeo!, SHARED.bootMat!);
    pouch.position.set(px, 1.08, -0.22);
    group.add(pouch);
  }
  // Tactical backpack
  const pack = new THREE.Mesh(SHARED.packGeo!, SHARED.helmetMat!);
  pack.position.set(0, 1.2, 0.24);
  pack.castShadow = true;
  group.add(pack);

  // Head + Helmet + Glowing Tactical Visor Strip
  const head = new THREE.Mesh(SHARED.headGeo!, SHARED.skinMat!);
  head.position.y = 1.66;
  registerHit(head, 'head');
  group.add(head);

  const helmet = new THREE.Mesh(SHARED.helmetGeo!, SHARED.helmetMat!);
  helmet.position.set(0, 1.78, 0.01);
  registerHit(helmet, 'head');
  group.add(helmet);

  const visorGlow = new THREE.Mesh(SHARED.visorGeo!, visorMat);
  visorGlow.position.set(0, 1.68, -0.17);
  visorGlow.userData = { enemyId: id, zone: 'head' };
  hitMeshes.push(visorGlow);
  group.add(visorGlow);

  // Left arm (bent slightly forward)
  const leftArm = new THREE.Mesh(SHARED.armGeo!, vestMat);
  leftArm.position.set(-0.37, 1.24, -0.14);
  leftArm.rotation.x = 0.78;
  leftArm.rotation.z = 0.22;
  registerHit(leftArm, 'limb');
  group.add(leftArm);

  // Right weapon arm + Rifle group
  const weaponArm = new THREE.Group();
  weaponArm.position.set(0.37, 1.36, -0.02);
  const raMesh = new THREE.Mesh(SHARED.armGeo!, vestMat);
  raMesh.position.set(0, -0.12, -0.16);
  raMesh.rotation.x = 1.35;
  registerHit(raMesh, 'limb');
  weaponArm.add(raMesh);

  const gun = new THREE.Mesh(SHARED.gunGeo!, SHARED.rifleMat!);
  gun.position.set(-0.08, -0.1, -0.44);
  gun.castShadow = true;
  weaponArm.add(gun);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(-0.08, -0.08, -0.82);
  weaponArm.add(muzzlePoint);

  const muzzleFlash = new THREE.Mesh(SHARED.flashGeo!, flashMat);
  muzzleFlash.position.copy(muzzlePoint.position);
  muzzleFlash.visible = false;
  weaponArm.add(muzzleFlash);

  group.add(weaponArm);

  const baseHp = role === 'breacher' ? 145 : role === 'flanker' ? 68 : 95;
  const maxHp = Math.round(baseHp * (1 + (wave - 1) * 0.14));
  const speed = role === 'breacher' ? 2.85 : role === 'flanker' ? 5.1 : 3.75;

  return {
    id,
    role,
    group,
    hitMeshes,
    position: pos.clone(),
    velocity: new THREE.Vector3(),
    yaw: 0,
    hp: maxHp,
    maxHp,
    speed,
    fireCooldown: 1.0 + Math.random() * 1.1,
    telegraphTimer: 0,
    staggerTimer: 0,
    strafeDir: Math.random() > 0.5 ? 1 : -1,
    strafeTimer: 1.5 + Math.random() * 2.0,
    targetPoint: pos.clone(),
    walkPhase: Math.random() * Math.PI * 2,
    alive: true,
    leftLeg,
    rightLeg,
    weaponArm,
    muzzlePoint,
    muzzleFlash,
    visorGlow,
    damageFlash: 0,
  };
}
