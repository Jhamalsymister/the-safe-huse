// Copyright (C) 2026 Jhamal Symister
// Licensed under the MIT License.

export type GamePhase = 'title' | 'playing' | 'paused' | 'wave_clear' | 'gameover';

export type WeaponId = 'carbine' | 'shotgun' | 'smg';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  caliber: string;
  damage: number;
  pellets: number;
  fireRate: number; // shots per second
  automatic: boolean;
  magSize: number;
  maxReserve: number;
  reloadTime: number; // seconds
  spreadHip: number; // radians
  spreadAds: number; // radians
  recoilPitch: number; // radians impulse
  recoilYaw: number; // radians random side impulse
  kickBack: number; // model Z kick
  muzzleFlashSize: number;
  range: number;
  soundPitch: number;
  fireMode: string;
}

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  carbine: {
    id: 'carbine',
    name: 'M4 Block',
    caliber: '5.56',
    damage: 34,
    pellets: 1,
    fireRate: 9.2,
    automatic: true,
    magSize: 30,
    maxReserve: 150,
    reloadTime: 1.55,
    spreadHip: 0.017,
    spreadAds: 0.004,
    recoilPitch: 0.022,
    recoilYaw: 0.011,
    kickBack: 0.095,
    muzzleFlashSize: 0.36,
    range: 95,
    soundPitch: 1.0,
    fireMode: 'AUTO',
  },
  shotgun: {
    id: 'shotgun',
    name: 'M870 Breach',
    caliber: '12G',
    damage: 19,
    pellets: 7,
    fireRate: 1.45,
    automatic: false,
    magSize: 8,
    maxReserve: 40,
    reloadTime: 1.9,
    spreadHip: 0.068,
    spreadAds: 0.044,
    recoilPitch: 0.068,
    recoilYaw: 0.024,
    kickBack: 0.16,
    muzzleFlashSize: 0.56,
    range: 42,
    soundPitch: 0.65,
    fireMode: 'PUMP',
  },
  smg: {
    id: 'smg',
    name: 'MP5K CQB',
    caliber: '9MM',
    damage: 22,
    pellets: 1,
    fireRate: 13.5,
    automatic: true,
    magSize: 35,
    maxReserve: 175,
    reloadTime: 1.25,
    spreadHip: 0.026,
    spreadAds: 0.01,
    recoilPitch: 0.015,
    recoilYaw: 0.014,
    kickBack: 0.068,
    muzzleFlashSize: 0.28,
    range: 62,
    soundPitch: 1.32,
    fireMode: 'AUTO',
  },
};

export const WEAPON_ORDER: WeaponId[] = ['carbine', 'shotgun', 'smg'];

export interface AABB {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  tag?: 'solid' | 'crate' | 'barrel' | 'ground';
  id?: string;
}

export interface GameSettings {
  sensitivity: number; // 0.4 - 2.0
  fisheyeStrength: number; // 0 - 1.0
  cameraShake: number; // 0 - 1.5
  muted: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  weaponId: WeaponId;
  weaponName: string;
  fireMode: string;
  caliber: string;
  ammo: number;
  reserve: number;
  reloading: boolean;
  reloadProgress: number;
  flashlightOn: boolean;
  crouching: boolean;
  sprinting: boolean;
  aiming: boolean;
  lean: number; // -1 to 1
  wave: number;
  enemiesRemaining: number;
  enemiesTotal: number;
  score: number;
  bestScore: number;
  bestWave: number;
  kills: number;
  headshots: number;
  shotsFired: number;
  shotsHit: number;
  hitMarker: 'none' | 'hit' | 'headshot' | 'kill';
  hitMarkerTime: number;
  damageFlash: number; // 0..1
  damageAngle: number; // radians relative to player look
  reticleX: number; // normalized -1..1 offset from screen center
  reticleY: number; // normalized -1..1 offset from screen center
  pointerLocked: boolean;
  bannerText: string;
  clockText: string;
  waveCountdown: number;
  ammoLow: boolean;
  pickupToast: string;
  isSoftwareGl: boolean;
  // Multiplayer state
  mode: 'solo' | 'multiplayer';
  netStatus: 'disconnected' | 'connecting' | 'connected';
  netError: string;
  roomCode: string;
  localPlayerId: string;
  latencyMs: number;
  scoreboard: Array<{
    id: string;
    name: string;
    kills: number;
    deaths: number;
    score: number;
    alive: boolean;
    colorIndex: number;
  }>;
  killFeed: Array<{
    id: number;
    killerName: string;
    victimName: string;
    headshot: boolean;
    at: number;
  }>;
  showScoreboard: boolean;
  respawning: boolean;
}

export interface PersistentStats {
  bestScore: number;
  bestWave: number;
}
