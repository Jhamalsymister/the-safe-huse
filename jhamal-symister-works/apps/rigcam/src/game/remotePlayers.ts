// Copyright (C) 2026 Jhamal Symister
// Licensed under the MIT License.

import * as THREE from 'three';
import type { NetPlayer } from './netTypes';

export interface RemoteOperator {
  id: string;
  name: string;
  group: THREE.Group;
  hitMeshes: THREE.Mesh[];
  targetPos: THREE.Vector3;
  currentPos: THREE.Vector3;
  targetYaw: number;
  currentYaw: number;
  targetPitch: number;
  crouching: boolean;
  alive: boolean;
  walkPhase: number;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  weaponArm: THREE.Object3D;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
  flashTimer: number;
  labelSprite: THREE.Sprite;
  labelTexture: THREE.CanvasTexture;
}

const ACCENT_PALETTE = [0x3b82a6, 0xc98a2e, 0x4b8a60, 0x9b5a6b, 0x5c6bc0, 0xa8643a, 0x4c9a92, 0x7b7f87];

const SHARED = {
  init: false,
  bootGeo: null as THREE.BoxGeometry | null,
  legGeo: null as THREE.BoxGeometry | null,
  torsoGeo: null as THREE.BoxGeometry | null,
  vestGeo: null as THREE.BoxGeometry | null,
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
  if (SHARED.init) return;
  SHARED.init = true;
  SHARED.bootGeo = new THREE.BoxGeometry(0.24, 0.16, 0.3);
  SHARED.legGeo = new THREE.BoxGeometry(0.22, 0.68, 0.24);
  SHARED.torsoGeo = new THREE.BoxGeometry(0.56, 0.66, 0.32);
  SHARED.vestGeo = new THREE.BoxGeometry(0.62, 0.52, 0.39);
  SHARED.headGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
  SHARED.helmetGeo = new THREE.BoxGeometry(0.39, 0.22, 0.4);
  SHARED.visorGeo = new THREE.BoxGeometry(0.28, 0.08, 0.06);
  SHARED.armGeo = new THREE.BoxGeometry(0.18, 0.58, 0.18);
  SHARED.gunGeo = new THREE.BoxGeometry(0.085, 0.13, 0.72);
  SHARED.flashGeo = new THREE.OctahedronGeometry(0.15, 0);

  SHARED.bootMat = new THREE.MeshStandardMaterial({ color: 0x1e2022, roughness: 0.85, metalness: 0.08 });
  SHARED.pantsMat = new THREE.MeshStandardMaterial({ color: 0x2f353b, roughness: 0.9, metalness: 0.02 });
  SHARED.rifleMat = new THREE.MeshStandardMaterial({ color: 0x1b1e20, roughness: 0.3, metalness: 0.88 });
  SHARED.helmetMat = new THREE.MeshStandardMaterial({ color: 0x262a2e, roughness: 0.55, metalness: 0.3 });
  SHARED.skinMat = new THREE.MeshStandardMaterial({ color: 0x62574c, roughness: 0.85 });
}

function makeCallsignSprite(name: string, accentHex: number): { sprite: THREE.Sprite; tex: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);

  ctx.fillStyle = 'rgba(12, 15, 17, 0.72)';
  ctx.fillRect(16, 12, 224, 38);
  ctx.fillStyle = `#${accentHex.toString(16).padStart(6, '0')}`;
  ctx.fillRect(16, 46, 224, 4);

  ctx.font = '600 22px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f2f4f0';
  // Plain text rendered safely to 2D canvas
  ctx.fillText(name.slice(0, 14), 128, 30);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.35, 0.34, 1);
  sprite.position.set(0, 2.28, 0);
  sprite.renderOrder = 20;
  return { sprite, tex };
}

export function createRemoteOperator(data: NetPlayer): RemoteOperator {
  ensureShared();
  const group = new THREE.Group();
  const accentHex = ACCENT_PALETTE[data.colorIndex % ACCENT_PALETTE.length];
  const vestMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.62, metalness: 0.18 });
  const visorMat = new THREE.MeshBasicMaterial({ color: accentHex });
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95 });

  const hitMeshes: THREE.Mesh[] = [];
  const registerHit = (mesh: THREE.Mesh, zone: 'head' | 'torso' | 'limb') => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { remotePlayerId: data.id, zone };
    hitMeshes.push(mesh);
  };

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.15, 0.82, 0);
  const ll = new THREE.Mesh(SHARED.legGeo!, SHARED.pantsMat!);
  ll.position.y = -0.34;
  registerHit(ll, 'limb');
  leftLeg.add(ll);
  const lb = new THREE.Mesh(SHARED.bootGeo!, SHARED.bootMat!);
  lb.position.set(0, -0.74, -0.04);
  leftLeg.add(lb);
  group.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.15, 0.82, 0);
  const rl = new THREE.Mesh(SHARED.legGeo!, SHARED.pantsMat!);
  rl.position.y = -0.34;
  registerHit(rl, 'limb');
  rightLeg.add(rl);
  const rb = new THREE.Mesh(SHARED.bootGeo!, SHARED.bootMat!);
  rb.position.set(0, -0.74, -0.04);
  rightLeg.add(rb);
  group.add(rightLeg);

  const torso = new THREE.Mesh(SHARED.torsoGeo!, SHARED.pantsMat!);
  torso.position.y = 1.15;
  registerHit(torso, 'torso');
  group.add(torso);

  const vest = new THREE.Mesh(SHARED.vestGeo!, vestMat);
  vest.position.y = 1.19;
  registerHit(vest, 'torso');
  group.add(vest);

  const head = new THREE.Mesh(SHARED.headGeo!, SHARED.skinMat!);
  head.position.y = 1.66;
  registerHit(head, 'head');
  group.add(head);

  const helmet = new THREE.Mesh(SHARED.helmetGeo!, SHARED.helmetMat!);
  helmet.position.set(0, 1.78, 0.01);
  registerHit(helmet, 'head');
  group.add(helmet);

  const visor = new THREE.Mesh(SHARED.visorGeo!, visorMat);
  visor.position.set(0, 1.68, -0.17);
  visor.userData = { remotePlayerId: data.id, zone: 'head' };
  hitMeshes.push(visor);
  group.add(visor);

  const leftArm = new THREE.Mesh(SHARED.armGeo!, vestMat);
  leftArm.position.set(-0.37, 1.24, -0.14);
  leftArm.rotation.x = 0.78;
  leftArm.rotation.z = 0.22;
  registerHit(leftArm, 'limb');
  group.add(leftArm);

  const weaponArm = new THREE.Group();
  weaponArm.position.set(0.37, 1.36, -0.02);
  const ra = new THREE.Mesh(SHARED.armGeo!, vestMat);
  ra.position.set(0, -0.12, -0.16);
  ra.rotation.x = 1.35;
  registerHit(ra, 'limb');
  weaponArm.add(ra);

  const gun = new THREE.Mesh(SHARED.gunGeo!, SHARED.rifleMat!);
  gun.position.set(-0.08, -0.1, -0.45);
  gun.castShadow = true;
  weaponArm.add(gun);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(-0.08, -0.08, -0.84);
  weaponArm.add(muzzlePoint);

  const muzzleFlash = new THREE.Mesh(SHARED.flashGeo!, flashMat);
  muzzleFlash.position.copy(muzzlePoint.position);
  muzzleFlash.visible = false;
  weaponArm.add(muzzleFlash);

  group.add(weaponArm);

  const { sprite, tex } = makeCallsignSprite(data.name, accentHex);
  group.add(sprite);

  group.position.set(data.x, data.y, data.z);
  group.rotation.y = data.yaw;

  return {
    id: data.id,
    name: data.name,
    group,
    hitMeshes,
    targetPos: new THREE.Vector3(data.x, data.y, data.z),
    currentPos: new THREE.Vector3(data.x, data.y, data.z),
    targetYaw: data.yaw,
    currentYaw: data.yaw,
    targetPitch: data.pitch,
    crouching: data.crouching,
    alive: data.alive,
    walkPhase: 0,
    leftLeg,
    rightLeg,
    weaponArm,
    muzzlePoint,
    muzzleFlash,
    flashTimer: 0,
    labelSprite: sprite,
    labelTexture: tex,
  };
}
