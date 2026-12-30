// Copyright (C) 2026 Jhamal Symister
// Licensed under the MIT License.

import * as THREE from 'three';
import type { WeaponId } from './types';

export interface WeaponViewModel {
  id: WeaponId;
  root: THREE.Group;
  muzzlePoint: THREE.Object3D;
  ejectPoint: THREE.Object3D;
  flashMesh: THREE.Mesh;
  magazine: THREE.Mesh;
  bolt: THREE.Mesh;
  basePos: THREE.Vector3;
  adsPos: THREE.Vector3;
  sprintPos: THREE.Vector3;
  sprintRot: THREE.Euler;
}

export interface WeaponRig {
  container: THREE.Group;
  models: Record<WeaponId, WeaponViewModel>;
  dispose: () => void;
}

export function createWeaponRig(): WeaponRig {
  const container = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Distinct PBR material finishes (varied roughness >= 0.25 & metalness)
  const gunSteel = trackMat(new THREE.MeshStandardMaterial({ color: 0x202427, roughness: 0.3, metalness: 0.88 }));
  const gunPolymer = trackMat(new THREE.MeshStandardMaterial({ color: 0x2a2e2b, roughness: 0.78, metalness: 0.08 }));
  const gunTan = trackMat(new THREE.MeshStandardMaterial({ color: 0x6f644d, roughness: 0.74, metalness: 0.1 }));
  const gloveMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b3d38, roughness: 0.88, metalness: 0.04 }));
  const sleeveMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x454e41, roughness: 0.92, metalness: 0.02 }));
  const opticGlass = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x89c4d6, transparent: true, opacity: 0.22, depthWrite: false }),
  );
  const redDotMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff3b2f }));
  const flashMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, depthWrite: false }),
  );
  const barrelTipMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.25, metalness: 0.95 }));
  const shotgunWood = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.72, metalness: 0.05 }));

  const addPart = (
    parent: THREE.Group,
    sx: number,
    sy: number,
    sz: number,
    px: number,
    py: number,
    pz: number,
    mat: THREE.Material,
  ) => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(sx, sy, sz)), mat);
    mesh.position.set(px, py, pz);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    parent.add(mesh);
    return mesh;
  };

  const buildFlash = (parent: THREE.Group, z: number, y: number, scale: number) => {
    const fg = trackGeo(new THREE.OctahedronGeometry(0.11 * scale, 0));
    const fm = new THREE.Mesh(fg, flashMat.clone());
    trackMat(fm.material as THREE.Material);
    fm.position.set(0, y, z);
    fm.visible = false;
    parent.add(fm);
    return fm;
  };

  const buildForearms = (parent: THREE.Group, rightZ: number, leftZ: number, leftY: number) => {
    // Right trigger hand + sleeve
    addPart(parent, 0.075, 0.085, 0.09, 0.015, -0.095, rightZ, gloveMat);
    addPart(parent, 0.092, 0.09, 0.28, 0.04, -0.145, rightZ + 0.16, sleeveMat);
    // Left support hand + angled sleeve
    addPart(parent, 0.08, 0.075, 0.095, -0.025, leftY, leftZ, gloveMat);
    const leftArm = addPart(parent, 0.09, 0.088, 0.34, -0.13, leftY - 0.08, leftZ + 0.16, sleeveMat);
    leftArm.rotation.y = -0.34;
    leftArm.rotation.x = -0.18;
  };

  // --- 1. M4 BLOCK CARBINE ---
  const buildCarbine = (): WeaponViewModel => {
    const root = new THREE.Group();
    // Upper + lower receiver
    addPart(root, 0.068, 0.088, 0.29, 0, 0, 0, gunSteel);
    addPart(root, 0.056, 0.045, 0.16, 0, -0.055, 0.02, gunPolymer);
    // Picatinny top rail
    addPart(root, 0.044, 0.018, 0.32, 0, 0.05, -0.04, gunSteel);
    // Tan tactical quad-rail handguard
    addPart(root, 0.074, 0.076, 0.28, 0, 0.004, -0.26, gunTan);
    // Barrel + flash hider
    addPart(root, 0.028, 0.028, 0.26, 0, 0.008, -0.46, barrelTipMat);
    addPart(root, 0.038, 0.038, 0.058, 0, 0.008, -0.61, gunSteel);
    // Tactical flashlight mounted right rail
    addPart(root, 0.032, 0.032, 0.11, 0.052, -0.005, -0.32, gunSteel);
    // Collapsible stock
    addPart(root, 0.042, 0.042, 0.18, 0, 0.005, 0.22, gunSteel);
    addPart(root, 0.05, 0.12, 0.07, 0, -0.018, 0.3, gunPolymer);
    // Pistol grip
    const grip = addPart(root, 0.042, 0.11, 0.055, 0, -0.1, 0.095, gunPolymer);
    grip.rotation.x = 0.26;
    // Magazine (animated during reload)
    const magazine = addPart(root, 0.04, 0.165, 0.075, 0, -0.115, -0.06, gunPolymer);
    magazine.rotation.x = -0.12;
    // Bolt carrier (animated recoil kick)
    const bolt = addPart(root, 0.02, 0.022, 0.075, 0.036, 0.015, 0.02, barrelTipMat);
    // Holographic sight housing + glass + glowing red dot
    addPart(root, 0.062, 0.014, 0.088, 0, 0.066, 0.02, gunPolymer);
    addPart(root, 0.009, 0.056, 0.072, -0.028, 0.098, 0.02, gunPolymer);
    addPart(root, 0.009, 0.056, 0.072, 0.028, 0.098, 0.02, gunPolymer);
    addPart(root, 0.064, 0.009, 0.072, 0, 0.124, 0.02, gunPolymer);
    addPart(root, 0.048, 0.048, 0.006, 0, 0.096, 0.005, opticGlass);
    addPart(root, 0.007, 0.007, 0.004, 0, 0.096, 0.004, redDotMat);
    // Forearms
    buildForearms(root, 0.1, -0.26, -0.048);

    const muzzlePoint = new THREE.Object3D();
    muzzlePoint.position.set(0, 0.01, -0.66);
    root.add(muzzlePoint);
    const ejectPoint = new THREE.Object3D();
    ejectPoint.position.set(0.055, 0.025, 0.02);
    root.add(ejectPoint);

    const flashMesh = buildFlash(root, -0.68, 0.01, 1.0);

    return {
      id: 'carbine',
      root,
      muzzlePoint,
      ejectPoint,
      flashMesh,
      magazine,
      bolt,
      basePos: new THREE.Vector3(0.24, -0.22, -0.44),
      adsPos: new THREE.Vector3(0.0, -0.1, -0.34),
      sprintPos: new THREE.Vector3(0.14, -0.3, -0.38),
      sprintRot: new THREE.Euler(-0.36, 0.42, 0.24),
    };
  };

  // --- 2. M870 BREACH SHOTGUN ---
  const buildShotgun = (): WeaponViewModel => {
    const root = new THREE.Group();
    // Receiver
    addPart(root, 0.076, 0.096, 0.29, 0, 0, 0, gunSteel);
    // Heavy barrel + lower magazine tube
    addPart(root, 0.042, 0.042, 0.54, 0, 0.024, -0.41, barrelTipMat);
    addPart(root, 0.036, 0.036, 0.44, 0, -0.026, -0.35, gunSteel);
    // Wood/polymer pump forend (bolt reference slides back on pump!)
    const bolt = addPart(root, 0.078, 0.076, 0.2, 0, -0.032, -0.29, shotgunWood);
    // Stock & grip
    const grip = addPart(root, 0.046, 0.11, 0.06, 0, -0.1, 0.11, shotgunWood);
    grip.rotation.x = 0.28;
    addPart(root, 0.056, 0.115, 0.2, 0, -0.028, 0.24, shotgunWood);
    // Ghost-ring rear sight & brass bead front
    addPart(root, 0.046, 0.032, 0.024, 0, 0.06, 0.06, gunPolymer);
    addPart(root, 0.012, 0.018, 0.012, 0, 0.054, -0.65, redDotMat);
    // Side shell saddle (cosmetic magazine ref)
    const magazine = addPart(root, 0.02, 0.05, 0.13, -0.044, -0.005, -0.02, new THREE.MeshStandardMaterial({ color: 0xa12e24, roughness: 0.5 }));
    trackMat(magazine.material as THREE.Material);
    // Forearms
    buildForearms(root, 0.11, -0.29, -0.065);

    const muzzlePoint = new THREE.Object3D();
    muzzlePoint.position.set(0, 0.024, -0.71);
    root.add(muzzlePoint);
    const ejectPoint = new THREE.Object3D();
    ejectPoint.position.set(0.06, 0.02, 0.01);
    root.add(ejectPoint);

    const flashMesh = buildFlash(root, -0.74, 0.024, 1.55);

    return {
      id: 'shotgun',
      root,
      muzzlePoint,
      ejectPoint,
      flashMesh,
      magazine,
      bolt,
      basePos: new THREE.Vector3(0.24, -0.21, -0.44),
      adsPos: new THREE.Vector3(0.0, -0.088, -0.35),
      sprintPos: new THREE.Vector3(0.15, -0.3, -0.39),
      sprintRot: new THREE.Euler(-0.34, 0.44, 0.2),
    };
  };

  // --- 3. MP5K CQB SMG ---
  const buildSmg = (): WeaponViewModel => {
    const root = new THREE.Group();
    // Compact receiver
    addPart(root, 0.064, 0.084, 0.26, 0, 0, 0, gunSteel);
    addPart(root, 0.056, 0.042, 0.18, 0, -0.05, 0.01, gunPolymer);
    // Stubby foregrip + suppressor
    addPart(root, 0.044, 0.095, 0.044, 0, -0.09, -0.2, gunPolymer);
    addPart(root, 0.042, 0.042, 0.18, 0, 0.006, -0.26, barrelTipMat);
    // Curved compact mag
    const magazine = addPart(root, 0.032, 0.16, 0.056, 0, -0.11, -0.085, gunSteel);
    magazine.rotation.x = 0.22;
    // Charging handle / bolt
    const bolt = addPart(root, 0.018, 0.02, 0.06, -0.038, 0.03, -0.13, barrelTipMat);
    // Wire folding stock
    addPart(root, 0.038, 0.032, 0.16, 0, 0.002, 0.19, gunSteel);
    // Pistol grip
    const grip = addPart(root, 0.04, 0.105, 0.05, 0, -0.098, 0.095, gunPolymer);
    grip.rotation.x = 0.24;
    // Compact micro red dot
    addPart(root, 0.046, 0.012, 0.06, 0, 0.05, 0.01, gunPolymer);
    addPart(root, 0.008, 0.044, 0.048, -0.02, 0.076, 0.01, gunPolymer);
    addPart(root, 0.008, 0.044, 0.048, 0.02, 0.076, 0.01, gunPolymer);
    addPart(root, 0.048, 0.008, 0.048, 0, 0.098, 0.01, gunPolymer);
    addPart(root, 0.036, 0.036, 0.005, 0, 0.075, 0.0, opticGlass);
    addPart(root, 0.006, 0.006, 0.004, 0, 0.075, -0.002, redDotMat);
    // Forearms
    buildForearms(root, 0.095, -0.2, -0.07);

    const muzzlePoint = new THREE.Object3D();
    muzzlePoint.position.set(0, 0.006, -0.37);
    root.add(muzzlePoint);
    const ejectPoint = new THREE.Object3D();
    ejectPoint.position.set(0.05, 0.02, 0.01);
    root.add(ejectPoint);

    const flashMesh = buildFlash(root, -0.39, 0.006, 0.78);

    return {
      id: 'smg',
      root,
      muzzlePoint,
      ejectPoint,
      flashMesh,
      magazine,
      bolt,
      basePos: new THREE.Vector3(0.22, -0.21, -0.4),
      adsPos: new THREE.Vector3(0.0, -0.076, -0.3),
      sprintPos: new THREE.Vector3(0.14, -0.28, -0.35),
      sprintRot: new THREE.Euler(-0.34, 0.48, 0.28),
    };
  };

  const models: Record<WeaponId, WeaponViewModel> = {
    carbine: buildCarbine(),
    shotgun: buildShotgun(),
    smg: buildSmg(),
  };

  Object.values(models).forEach((m) => {
    m.root.visible = m.id === 'carbine';
    m.root.position.copy(m.basePos);
    container.add(m.root);
  });

  return {
    container,
    models,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
