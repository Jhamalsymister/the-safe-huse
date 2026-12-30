// Copyright (C) 2026 Jhamal Symister
// Licensed under the MIT License.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import { spawnEnemyUnit, type EnemyRole, type EnemyUnit } from './enemies';
import { ARENA_HALF, buildArenaLevel, type BuiltLevel } from './level';
import { BodycamPostProcessor } from './postprocess';
import { createMaterialLibrary, type MaterialLibrary } from './textures';
import {
  WEAPON_ORDER,
  WEAPONS,
  type AABB,
  type GamePhase,
  type GameSettings,
  type HudSnapshot,
  type PersistentStats,
  type WeaponId,
} from './types';
import { createWeaponRig, type WeaponRig } from './weapons';
import { MultiplayerClient } from './net';
import type { GameMode, KillFeedEntry, NetPlayer, ServerMessage } from './netTypes';
import { createRemoteOperator, type RemoteOperator } from './remotePlayers';

const STORAGE_KEY = 'rigcam_stats_v1';

interface DebrisPiece {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  bounce: number;
}

interface TracerLine {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface PickupItem {
  mesh: THREE.Group;
  kind: 'health' | 'ammo';
  pos: THREE.Vector3;
  life: number;
}

// Reusable scratch math objects (zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _camEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _zAxis = new THREE.Vector3(0, 0, 1);
const _quat = new THREE.Quaternion();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function loadStats(): PersistentStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestScore: 0, bestWave: 0 };
    const parsed = JSON.parse(raw) as Partial<PersistentStats>;
    return {
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      bestWave: typeof parsed.bestWave === 'number' ? parsed.bestWave : 0,
    };
  } catch {
    return { bestScore: 0, bestWave: 0 };
  }
}

function saveStats(stats: PersistentStats) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage errors
  }
}

export class RigcamEngine {
  private container: HTMLElement;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private post: BodycamPostProcessor;
  private mats: MaterialLibrary;
  private level: BuiltLevel;
  private weaponRig: WeaponRig;
  private sound = new SoundEngine();

  private muzzleLight: THREE.PointLight;
  private flashlight: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;

  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private hudEmitAccum = 0;

  // Shared transient geometries/materials
  private shellGeo = new THREE.BoxGeometry(0.016, 0.016, 0.045);
  private shellMat = new THREE.MeshStandardMaterial({ color: 0xc9a046, roughness: 0.25, metalness: 0.92 });
  private woodChipGeo = new THREE.BoxGeometry(0.24, 0.14, 0.2);
  private woodChipMat = new THREE.MeshStandardMaterial({ color: 0x8f6b3e, roughness: 0.85, metalness: 0.04 });
  private sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
  private sparkMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
  private concreteChipGeo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
  private concreteChipMat = new THREE.MeshStandardMaterial({ color: 0x8f918b, roughness: 0.92 });
  private fireChunkGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
  private fireChunkMat = new THREE.MeshBasicMaterial({ color: 0xff7b29 });
  private smokeChunkGeo = new THREE.BoxGeometry(0.38, 0.38, 0.38);
  private smokeChunkMat = new THREE.MeshBasicMaterial({ color: 0x3b3e3d, transparent: true, opacity: 0.68 });
  private bloodChipMat = new THREE.MeshBasicMaterial({ color: 0x991e1b });
  private tracerGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 4);
  private tracerPlayerMat = new THREE.MeshBasicMaterial({ color: 0xffe09c, transparent: true, opacity: 0.86 });
  private tracerEnemyMat = new THREE.MeshBasicMaterial({ color: 0xff6247, transparent: true, opacity: 0.92 });
  private decalGeo = new THREE.PlaneGeometry(0.16, 0.16);
  private scorchGeo = new THREE.PlaneGeometry(2.8, 2.8);
  private ragdollBoxGeo = new THREE.BoxGeometry(0.32, 0.38, 0.24);
  private ragdollHeadGeo = new THREE.BoxGeometry(0.3, 0.28, 0.3);
  private ragdollMatDark = new THREE.MeshStandardMaterial({ color: 0x333834, roughness: 0.82 });
  private ragdollMatArmor = new THREE.MeshStandardMaterial({ color: 0x4f5949, roughness: 0.72 });

  // Game state
  private phase: GamePhase = 'title';
  private settings: GameSettings = {
    sensitivity: 1.0,
    fisheyeStrength: 0.72,
    cameraShake: 1.0,
    muted: false,
  };
  private stats: PersistentStats = loadStats();

  // Player physical state
  private playerPos = new THREE.Vector3(0, 0, 18.5);
  private playerVel = new THREE.Vector3();
  private grounded = true;
  private crouching = false;
  private sprinting = false;
  private aiming = false;
  private flashlightOn = false;
  private eyeHeight = 1.44;
  private leanTarget = 0;
  private leanCurrent = 0;

  // Dual-axis bodycam free-aim physics
  private aimYaw = 0;
  private aimPitch = 0;
  private camYaw = 0;
  private camPitch = 0;
  private camRoll = 0;
  private recoilPitch = 0;
  private recoilYaw = 0;
  private recoilPitchVel = 0;
  private recoilYawVel = 0;
  private weaponKickZ = 0;
  private weaponKickRot = 0;
  private shakeIntensity = 0;
  private muzzleFlashTimer = 0;
  private exposureFlash = 0;

  // Gait bob & footsteps
  private bobPhase = 0;
  private lastStepSin = 0;
  private landDip = 0;
  private landDipVel = 0;

  // Weapon & combat stats
  private weaponId: WeaponId = 'carbine';
  private magAmmo: Record<WeaponId, number> = { carbine: 30, shotgun: 8, smg: 35 };
  private reserveAmmo: Record<WeaponId, number> = { carbine: 150, shotgun: 40, smg: 175 };
  private fireCooldown = 0;
  private reloading = false;
  private reloadTimer = 0;
  private reloadStepFlags = { out: false, in: false, rack: false };
  private triggerDown = false;
  private triggerJustPressed = false;
  private pumpOffset = 0;

  // Player vitals & wave state
  private health = 100;
  private maxHealth = 100;
  private armor = 60;
  private maxArmor = 60;
  private wave = 1;
  private score = 0;
  private kills = 0;
  private headshots = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private enemiesTotalInWave = 0;
  private waveCountdown = 0;
  private bannerText = '';
  private bannerTimer = 0;
  private pickupToast = '';
  private pickupToastTimer = 0;
  private hitMarker: HudSnapshot['hitMarker'] = 'none';
  private hitMarkerTime = 0;
  private damageFlash = 0;
  private damageAngle = 0;
  private nextEnemyId = 1;
  private clockSeconds = 0;

  // World entities
  private enemies: EnemyUnit[] = [];
  private debris: DebrisPiece[] = [];
  private tracers: TracerLine[] = [];
  private decals: THREE.Mesh[] = [];
  private pickups: PickupItem[] = [];
  private raycaster = new THREE.Raycaster();

  // Input state
  private keys = new Set<string>();
  private pointerLocked = false;
  private isDraggingFallback = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Multiplayer state
  private mode: GameMode = 'solo';
  private net: MultiplayerClient | null = null;
  private netStatus: 'disconnected' | 'connecting' | 'connected' = 'disconnected';
  private netError = '';
  private roomCode = '';
  private localPlayerId = '';
  private remotePlayers = new Map<string, RemoteOperator>();
  private netRoster: NetPlayer[] = [];
  private killFeed: KillFeedEntry[] = [];
  private nextKillFeedId = 1;
  private respawning = false;

  constructor(container: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareGl();

    // Orient tracer cylinder along +Z for easy quaternion lookAt
    this.tracerGeo.rotateX(Math.PI * 0.5);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene + cool overcast industrial sky & matched exponential fog
    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0x90a0ac);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2(0x90a0ac, 0.0145);

    // Wide-angle bodycam lens (90° vertical-adjusted feel)
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(82, aspect, 0.05, 280);
    this.scene.add(this.camera);

    // Zero-dependency studio/overcast PBR reflection environment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Balanced warm/cool lighting rig (≤ 3 lights, 1 shadow caster)
    const hemi = new THREE.HemisphereLight(0xc8d9e6, 0x4b4a42, 0.92);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe8c6, 1.85);
    sun.position.set(28, 44, 20);
    if (!this.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.near = 5;
      sun.shadow.camera.far = 115;
      const d = 36;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.03;
    }
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x8db2cc, 0.55);
    rim.position.set(-24, 18, -26);
    this.scene.add(rim);

    // Dynamic muzzle flash point light
    this.muzzleLight = new THREE.PointLight(0xffbe63, 0, 14, 2);
    this.scene.add(this.muzzleLight);

    // Rail-mounted tactical flashlight
    this.flashlight = new THREE.SpotLight(0xfff4dd, 0, 34, Math.PI / 6.2, 0.55, 1.6);
    this.flashlight.castShadow = false;
    this.flashlightTarget = new THREE.Object3D();
    this.flashlightTarget.position.set(0, -0.1, -10);
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlightTarget);
    this.flashlight.position.set(0.16, -0.12, -0.2);
    this.flashlight.target = this.flashlightTarget;

    // Materials, arena, weapon rig, and bodycam post-processing
    this.mats = createMaterialLibrary(this.renderer);
    this.level = buildArenaLevel(this.mats);
    this.scene.add(this.level.group);

    this.weaponRig = createWeaponRig();
    this.camera.add(this.weaponRig.container);
    this.weaponRig.container.visible = false;

    this.post = new BodycamPostProcessor(this.renderer, this.scene, this.camera, this.isSoftwareGl);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.playerPos.copy(this.level.playerStart);
    this.emitHud();

    this.lastTime = performance.now();
    this.loop();
  }

  // --- PUBLIC API FOR REACT SHELL ---

  startGame() {
    this.mode = 'solo';
    this.net?.disconnect();
    this.clearRemotePlayers();
    this.netRoster = [];
    this.killFeed = [];
    this.respawning = false;
    this.sound.unlock();
    this.resetMatchState();
    this.phase = 'playing';
    this.weaponRig.container.visible = true;
    this.showBanner('WAVE 01 — CLEAR SECTOR');
    this.requestLock();
    this.emitHud();
  }

  joinMultiplayer(callsign: string, roomCode: string, serverUrl?: string) {
    this.sound.unlock();
    this.mode = 'multiplayer';
    this.netError = '';
    this.clearRemotePlayers();
    this.netRoster = [];
    this.killFeed = [];
    this.respawning = false;
    this.resetMatchState();
    this.phase = 'playing';
    this.weaponRig.container.visible = true;
    this.showBanner(`CONNECTING TO ${roomCode.toUpperCase() || 'SEC04'}`);
    this.requestLock();

    if (!this.net) {
      this.net = new MultiplayerClient(
        (msg) => this.handleServerMessage(msg),
        (status, detail) => {
          this.netStatus = status;
          if (detail) this.netError = detail;
          this.emitHud();
        },
      );
    }
    this.net.connect(callsign, roomCode || 'SEC04', serverUrl);
    this.emitHud();
  }

  leaveToMenu() {
    this.net?.disconnect();
    this.clearRemotePlayers();
    this.netRoster = [];
    this.killFeed = [];
    this.respawning = false;
    this.mode = 'solo';
    this.phase = 'title';
    this.weaponRig.container.visible = false;
    this.triggerDown = false;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
    this.emitHud();
  }

  resumeGame() {
    if (this.phase !== 'paused') return;
    this.sound.unlock();
    this.phase = 'playing';
    this.requestLock();
    this.emitHud();
  }

  pauseGame() {
    if (this.phase !== 'playing' && this.phase !== 'wave_clear') return;
    this.phase = 'paused';
    this.triggerDown = false;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
    this.emitHud();
  }

  restartGame() {
    if (this.mode === 'multiplayer') {
      this.leaveToMenu();
      return;
    }
    this.startGame();
  }

  private clearRemotePlayers() {
    for (const rp of this.remotePlayers.values()) {
      this.scene.remove(rp.group);
      rp.labelTexture.dispose();
    }
    this.remotePlayers.clear();
  }

  private upsertRemotePlayer(data: NetPlayer) {
    if (data.id === this.localPlayerId) {
      this.score = data.score;
      this.kills = data.kills;
      return;
    }
    let rp = this.remotePlayers.get(data.id);
    if (!rp) {
      rp = createRemoteOperator(data);
      this.remotePlayers.set(data.id, rp);
      this.scene.add(rp.group);
    }
    rp.targetPos.set(data.x, data.y, data.z);
    rp.targetYaw = data.yaw;
    rp.targetPitch = data.pitch;
    rp.crouching = data.crouching;
    rp.alive = data.alive;
    rp.group.visible = data.alive;
  }

  private handleServerMessage(msg: ServerMessage) {
    if (msg.type === 'error') {
      this.netError = msg.message;
      this.showBanner(msg.message.toUpperCase(), 3.0);
      this.emitHud();
      return;
    }
    if (msg.type === 'welcome') {
      this.localPlayerId = msg.id;
      this.roomCode = msg.room;
      this.playerPos.set(msg.spawn.x, msg.spawn.y, msg.spawn.z);
      this.playerVel.set(0, 0, 0);
      this.health = 100;
      this.armor = 50;
      this.respawning = false;
      this.netRoster = msg.players;
      for (const p of msg.players) this.upsertRemotePlayer(p);
      this.showBanner(`ROOM ${msg.room} — LIVE MATCH`, 2.4);
      this.sound.playWaveChirp();
      this.emitHud();
      return;
    }
    if (msg.type === 'player:joined') {
      this.upsertRemotePlayer(msg.player);
      this.showPickupToast(`${msg.player.name} JOINED`);
      return;
    }
    if (msg.type === 'player:left') {
      const rp = this.remotePlayers.get(msg.id);
      if (rp) {
        this.scene.remove(rp.group);
        rp.labelTexture.dispose();
        this.remotePlayers.delete(msg.id);
      }
      this.netRoster = this.netRoster.filter((p) => p.id !== msg.id);
      return;
    }
    if (msg.type === 'snapshot') {
      this.netRoster = msg.players;
      const seen = new Set<string>();
      for (const p of msg.players) {
        seen.add(p.id);
        this.upsertRemotePlayer(p);
      }
      for (const [id, rp] of this.remotePlayers.entries()) {
        if (!seen.has(id)) {
          this.scene.remove(rp.group);
          rp.labelTexture.dispose();
          this.remotePlayers.delete(id);
        }
      }
      return;
    }
    if (msg.type === 'player:fired') {
      const rp = this.remotePlayers.get(msg.id);
      if (rp && rp.alive) {
        rp.muzzleFlash.visible = true;
        rp.flashTimer = 0.055;
        const mPos = rp.muzzlePoint.getWorldPosition(new THREE.Vector3());
        this.spawnTracer(mPos, new THREE.Vector3(msg.ex, msg.ey, msg.ez), true);
        this.sound.playEnemyShot(rp.currentPos.distanceTo(this.playerPos));
      }
      return;
    }
    if (msg.type === 'player:damaged') {
      this.health = msg.hp;
      this.armor = msg.armor;
      this.damageFlash = Math.min(1, this.damageFlash + 0.72);
      this.shakeIntensity = Math.min(0.1, this.shakeIntensity + 0.036 * this.settings.cameraShake);
      const dx = msg.fromX - this.playerPos.x;
      const dz = msg.fromZ - this.playerPos.z;
      this.damageAngle = Math.atan2(-dx, -dz) - this.camYaw;
      this.sound.playPlayerHurt();
      return;
    }
    if (msg.type === 'hit:confirm') {
      this.shotsHit += 1;
      this.hitMarker = msg.headshot ? 'headshot' : 'hit';
      this.hitMarkerTime = 0.19;
      this.sound.playImpact(msg.headshot ? 'headshot' : 'hit');
      return;
    }
    if (msg.type === 'player:killed') {
      this.killFeed.unshift({
        id: this.nextKillFeedId++,
        killerName: msg.killerName,
        victimName: msg.victimName,
        headshot: msg.headshot,
        at: Date.now(),
      });
      if (this.killFeed.length > 5) this.killFeed.length = 5;

      if (msg.killerId === this.localPlayerId) {
        this.kills = msg.killerKills;
        this.score = msg.killerScore;
        if (msg.headshot) this.headshots += 1;
        this.hitMarker = 'kill';
        this.hitMarkerTime = 0.28;
        this.sound.playImpact('headshot');
      }
      if (msg.victimId === this.localPlayerId) {
        this.respawning = true;
        this.triggerDown = false;
        this.health = 0;
        this.showBanner('ELIMINATED — RESPAWNING', 2.4);
      } else {
        const rp = this.remotePlayers.get(msg.victimId);
        if (rp) {
          rp.alive = false;
          rp.group.visible = false;
          this.spawnVoxelBurst(rp.currentPos.clone().add(new THREE.Vector3(0, 1.2, 0)), this.ragdollMatArmor, 6, 5.2, 1.8);
        }
      }
      return;
    }
    if (msg.type === 'player:respawn') {
      if (msg.id === this.localPlayerId) {
        this.playerPos.set(msg.x, msg.y, msg.z);
        this.playerVel.set(0, 0, 0);
        this.health = msg.hp;
        this.armor = msg.armor;
        this.respawning = false;
        this.magAmmo = { carbine: 30, shotgun: 8, smg: 35 };
        this.reserveAmmo = { carbine: 150, shotgun: 40, smg: 175 };
        this.showBanner('REDEPLOYED', 1.2);
      } else {
        const rp = this.remotePlayers.get(msg.id);
        if (rp) {
          rp.alive = true;
          rp.targetPos.set(msg.x, msg.y, msg.z);
          rp.currentPos.set(msg.x, msg.y, msg.z);
          rp.group.position.set(msg.x, msg.y, msg.z);
          rp.group.visible = true;
        }
      }
    }
  }

  updateSettings(partial: Partial<GameSettings>) {
    this.settings = { ...this.settings, ...partial };
    if (partial.muted !== undefined) {
      this.sound.setMuted(partial.muted);
    }
    this.emitHud();
  }

  requestLock() {
    try {
      const p = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // Fallback drag/move aiming remains active
    }
  }

  // --- STATE RESET & WAVE SPAWNING ---

  private resetMatchState() {
    // Clear active enemies
    this.enemies.forEach((e) => this.scene.remove(e.group));
    this.enemies = [];
    // Clear transient debris, decals, tracers, pickups
    this.debris.forEach((d) => this.scene.remove(d.mesh));
    this.debris = [];
    this.tracers.forEach((t) => this.scene.remove(t.mesh));
    this.tracers = [];
    this.decals.forEach((d) => this.scene.remove(d));
    this.decals = [];
    this.pickups.forEach((p) => this.scene.remove(p.mesh));
    this.pickups = [];

    this.level.resetProps();

    this.playerPos.copy(this.level.playerStart);
    this.playerVel.set(0, 0, 0);
    this.grounded = true;
    this.crouching = false;
    this.sprinting = false;
    this.aiming = false;
    this.leanTarget = 0;
    this.leanCurrent = 0;

    this.aimYaw = 0;
    this.aimPitch = 0;
    this.camYaw = 0;
    this.camPitch = 0;
    this.camRoll = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.recoilPitchVel = 0;
    this.recoilYawVel = 0;
    this.weaponKickZ = 0;
    this.weaponKickRot = 0;
    this.shakeIntensity = 0;
    this.exposureFlash = 0;
    this.damageFlash = 0;
    this.hitMarker = 'none';
    this.hitMarkerTime = 0;

    this.weaponId = 'carbine';
    this.magAmmo = { carbine: 30, shotgun: 8, smg: 35 };
    this.reserveAmmo = { carbine: 150, shotgun: 40, smg: 175 };
    this.switchWeaponVisuals();
    this.reloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.triggerDown = false;
    this.triggerJustPressed = false;

    this.health = this.maxHealth;
    this.armor = this.maxArmor;
    this.wave = 1;
    this.score = 0;
    this.kills = 0;
    this.headshots = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.waveCountdown = 0;
    this.clockSeconds = 0;

    this.enemiesTotalInWave = 0;
    if (this.mode === 'solo') {
      this.spawnWave(1);
    }
  }

  private spawnWave(waveNum: number) {
    const count = Math.min(14, 3 + waveNum * 2);
    this.enemiesTotalInWave = count;

    // Pick shuffled spawn points farthest from player
    const sorted = [...this.level.spawnPoints].sort(
      (a, b) => b.distanceToSquared(this.playerPos) - a.distanceToSquared(this.playerPos),
    );

    for (let i = 0; i < count; i++) {
      const basePt = sorted[i % Math.max(4, sorted.length - 2)];
      const jitter = new THREE.Vector3((Math.random() - 0.5) * 1.8, 0, (Math.random() - 0.5) * 1.8);
      const sp = basePt.clone().add(jitter);

      let role: EnemyRole = 'rifleman';
      if (waveNum >= 2 && i % 4 === 1) role = 'flanker';
      if (waveNum >= 3 && i % 5 === 2) role = 'breacher';

      const unit = spawnEnemyUnit(this.nextEnemyId++, role, sp, waveNum);
      unit.targetPoint.copy(this.level.coverPoints[(i + waveNum) % this.level.coverPoints.length]);
      this.scene.add(unit.group);
      this.enemies.push(unit);
    }
  }

  private showBanner(text: string, duration = 2.6) {
    this.bannerText = text;
    this.bannerTimer = duration;
  }

  private showPickupToast(text: string) {
    this.pickupToast = text;
    this.pickupToastTimer = 1.9;
  }

  private switchWeapon(id: WeaponId) {
    if (this.weaponId === id) return;
    this.weaponId = id;
    this.reloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0.24;
    this.pumpOffset = 0;
    this.switchWeaponVisuals();
    this.sound.playReloadStep('rack');
    this.emitHud();
  }

  private switchWeaponVisuals() {
    WEAPON_ORDER.forEach((wid) => {
      this.weaponRig.models[wid].root.visible = wid === this.weaponId;
    });
  }

  private startReload() {
    const spec = WEAPONS[this.weaponId];
    if (this.reloading) return;
    if (this.magAmmo[this.weaponId] >= spec.magSize) return;
    if (this.reserveAmmo[this.weaponId] <= 0) {
      this.sound.playDryFire();
      return;
    }
    this.reloading = true;
    this.reloadTimer = spec.reloadTime;
    this.reloadStepFlags = { out: false, in: false, rack: false };
    this.sound.playReloadStep('out');
    this.emitHud();
  }

  // --- EVENTS ---

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.post.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys.add(e.code);

    if (e.code === 'Escape' && (this.phase === 'playing' || this.phase === 'wave_clear')) {
      this.pauseGame();
      return;
    }
    if (this.phase !== 'playing' && this.phase !== 'wave_clear') return;

    if (e.code === 'KeyR') this.startReload();
    if (e.code === 'Digit1') this.switchWeapon('carbine');
    if (e.code === 'Digit2') this.switchWeapon('shotgun');
    if (e.code === 'Digit3') this.switchWeapon('smg');
    if (e.code === 'KeyF') {
      this.flashlightOn = !this.flashlightOn;
      this.sound.playFlashlightClick();
    }
    if (e.code === 'KeyC' || e.code === 'ControlLeft') {
      this.crouching = !this.crouching;
    }
    if (e.code === 'Space' && this.grounded) {
      this.playerVel.y = 6.9;
      this.grounded = false;
      this.crouching = false;
      this.sound.playFootstep(true);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing' && this.phase !== 'wave_clear') return;
    const sens = 0.0022 * this.settings.sensitivity * (this.aiming ? 0.58 : 1.0);

    if (this.pointerLocked) {
      this.applyLookDelta(e.movementX * sens, e.movementY * sens);
    } else if (this.isDraggingFallback) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.applyLookDelta(dx * sens * 1.4, dy * sens * 1.4);
    }
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.phase !== 'playing' && this.phase !== 'wave_clear') return;
    // Ignore clicks on buttons
    if ((e.target as HTMLElement)?.closest('button')) return;
    this.sound.unlock();

    if (e.button === 0) {
      if (!this.pointerLocked) {
        this.requestLock();
        this.isDraggingFallback = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      }
      this.triggerDown = true;
      this.triggerJustPressed = true;
    } else if (e.button === 2) {
      this.aiming = true;
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.triggerDown = false;
      this.isDraggingFallback = false;
    } else if (e.button === 2) {
      this.aiming = false;
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.phase === 'playing' || this.phase === 'wave_clear') e.preventDefault();
  };

  private onPointerLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.pointerLocked = locked;
    this.emitHud();
  };

  private onWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing' && this.phase !== 'wave_clear') return;
    const idx = WEAPON_ORDER.indexOf(this.weaponId);
    const next = (idx + (e.deltaY > 0 ? 1 : -1) + WEAPON_ORDER.length) % WEAPON_ORDER.length;
    this.switchWeapon(WEAPON_ORDER[next]);
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
  }

  // --- BODYCAM FREE-AIM & MOVEMENT ---

  private applyLookDelta(dx: number, dy: number) {
    this.aimYaw -= dx;
    this.aimPitch = THREE.MathUtils.clamp(this.aimPitch - dy, -1.28, 1.28);

    // Subtle deadzone coupling: bodycam lags slightly behind weapon aim,
    // clamping max lag so weapon never leaves frame.
    const maxLagYaw = this.aiming ? 0.045 : 0.145;
    const maxLagPitch = this.aiming ? 0.032 : 0.095;
    const yawDiff = this.aimYaw - this.camYaw;
    if (yawDiff > maxLagYaw) this.camYaw = this.aimYaw - maxLagYaw;
    if (yawDiff < -maxLagYaw) this.camYaw = this.aimYaw + maxLagYaw;
    const pitchDiff = this.aimPitch - this.camPitch;
    if (pitchDiff > maxLagPitch) this.camPitch = this.aimPitch - maxLagPitch;
    if (pitchDiff < -maxLagPitch) this.camPitch = this.aimPitch + maxLagPitch;

    // Slight bodycam roll impulse when whipping horizontally
    this.camRoll = THREE.MathUtils.clamp(this.camRoll + dx * 0.28, -0.095, 0.095);
  }

  private resolveHorizontalCollisions(pos: THREE.Vector3, radius: number, height: number) {
    // Clamp inside perimeter arena
    const bound = ARENA_HALF - radius - 0.15;
    pos.x = THREE.MathUtils.clamp(pos.x, -bound, bound);
    pos.z = THREE.MathUtils.clamp(pos.z, -bound, bound);

    for (let i = 0; i < this.level.colliders.length; i++) {
      const c = this.level.colliders[i];
      if (c.tag === undefined) continue;
      // Ignore vertical overlap if we're standing on top or strictly under
      if (pos.y + height <= c.minY + 0.05 || pos.y >= c.maxY - 0.05) continue;
      // Auto step-up for stairs / low curbs (<= 0.56m)
      if (c.maxY - pos.y <= 0.56 && pos.y >= c.minY - 0.2) {
        if (pos.x + radius > c.minX && pos.x - radius < c.maxX && pos.z + radius > c.minZ && pos.z - radius < c.maxZ) {
          pos.y = c.maxY;
          continue;
        }
      }

      const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          // Inside AABB fallback: push along shallowest axis
          const penLeft = Math.abs(pos.x - c.minX);
          const penRight = Math.abs(c.maxX - pos.x);
          const penFront = Math.abs(pos.z - c.minZ);
          const penBack = Math.abs(c.maxZ - pos.z);
          const m = Math.min(penLeft, penRight, penFront, penBack);
          if (m === penLeft) pos.x = c.minX - radius;
          else if (m === penRight) pos.x = c.maxX + radius;
          else if (m === penFront) pos.z = c.minZ - radius;
          else pos.z = c.maxZ + radius;
        }
      }
    }
  }

  private getFloorHeightAt(x: number, z: number, currentY: number, radius: number): number {
    let bestY = 0;
    for (let i = 0; i < this.level.colliders.length; i++) {
      const c = this.level.colliders[i];
      if (c.tag === undefined) continue;
      if (x + radius * 0.6 > c.minX && x - radius * 0.6 < c.maxX && z + radius * 0.6 > c.minZ && z - radius * 0.6 < c.maxZ) {
        if (c.maxY <= currentY + 0.6 && c.maxY > bestY) {
          bestY = c.maxY;
        }
      }
    }
    return bestY;
  }

  // --- COMBAT, BALLISTICS & DESTRUCTION ---

  private fireWeapon() {
    if (this.respawning) return;
    const spec = WEAPONS[this.weaponId];
    if (this.reloading || this.fireCooldown > 0) return;

    if (this.magAmmo[this.weaponId] <= 0) {
      this.sound.playDryFire();
      this.fireCooldown = 0.25;
      this.startReload();
      return;
    }

    this.magAmmo[this.weaponId] -= 1;
    this.fireCooldown = 1 / spec.fireRate;
    this.shotsFired += 1;

    // Weapon audio & muzzle light bounce
    this.sound.playShot(spec.soundPitch, this.weaponId === 'shotgun');
    this.muzzleFlashTimer = 0.045;
    this.exposureFlash = Math.min(1.0, this.exposureFlash + (this.weaponId === 'shotgun' ? 0.85 : 0.42));

    const wm = this.weaponRig.models[this.weaponId];
    wm.flashMesh.visible = true;
    wm.flashMesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    wm.flashMesh.scale.setScalar(0.8 + Math.random() * 0.55);

    const muzzleWorld = wm.muzzlePoint.getWorldPosition(_v1);
    this.muzzleLight.position.copy(muzzleWorld);
    this.muzzleLight.intensity = this.weaponId === 'shotgun' ? 18 : 11;

    // Spawn physical brass shell casing
    this.spawnShellCasing(wm);

    // Bodycam spring recoil kick
    const mult = this.aiming ? 0.62 : this.crouching ? 0.78 : 1.0;
    const shakeScale = this.settings.cameraShake;
    this.recoilPitchVel += spec.recoilPitch * mult * 14 * (0.85 + Math.random() * 0.3);
    this.recoilYawVel += (Math.random() - 0.5) * 2 * spec.recoilYaw * mult * 14;
    this.weaponKickZ = Math.min(0.24, this.weaponKickZ + spec.kickBack);
    this.weaponKickRot = Math.min(0.26, this.weaponKickRot + spec.recoilPitch * 2.8);
    this.shakeIntensity = Math.min(0.06, this.shakeIntensity + (this.weaponId === 'shotgun' ? 0.032 : 0.012) * shakeScale);
    if (this.weaponId === 'shotgun') {
      this.pumpOffset = 0.16;
    }

    // Raycast from camera eye along real free-aim vector
    _euler.set(this.aimPitch + this.recoilPitch, this.aimYaw + this.recoilYaw, 0, 'YXZ');
    const baseDir = _rayDir.set(0, 0, -1).applyEuler(_euler).normalize();
    _rayOrigin.copy(this.camera.position);

    const spread = this.aiming ? spec.spreadAds : spec.spreadHip;

    // Gather active enemy & remote player hit meshes
    const enemyMeshes: THREE.Object3D[] = [];
    if (this.mode === 'solo') {
      for (const en of this.enemies) {
        if (en.alive) {
          for (const hm of en.hitMeshes) enemyMeshes.push(hm);
        }
      }
    } else {
      for (const rp of this.remotePlayers.values()) {
        if (rp.alive) {
          for (const hm of rp.hitMeshes) enemyMeshes.push(hm);
        }
      }
    }

    const targets = [...enemyMeshes, ...this.level.raycastMeshes];
    let hitAnyEnemy = false;
    let bestHitKind: HudSnapshot['hitMarker'] = 'none';
    let lastEndPt = _v2.copy(_rayOrigin).addScaledVector(baseDir, 45);

    for (let p = 0; p < spec.pellets; p++) {
      _dir.copy(baseDir);
      if (spread > 0) {
        _dir.x += (Math.random() - 0.5) * 2 * spread;
        _dir.y += (Math.random() - 0.5) * 2 * spread;
        _dir.z += (Math.random() - 0.5) * 2 * spread;
        _dir.normalize();
      }

      this.raycaster.set(_rayOrigin, _dir);
      this.raycaster.far = spec.range;
      const rawHits = this.raycaster.intersectObjects(targets, false);
      const hit = rawHits.find((h) => h.object.parent?.visible !== false);

      let endPt = _v2.copy(_rayOrigin).addScaledVector(_dir, Math.min(48, spec.range));
      if (hit) {
        endPt.copy(hit.point);
        const ud = hit.object.userData;

        if (ud.remotePlayerId !== undefined) {
          this.net?.sendHit(ud.remotePlayerId, ud.zone);
        } else if (ud.enemyId !== undefined) {
          hitAnyEnemy = true;
          const res = this.damageEnemy(ud.enemyId, spec.damage, ud.zone, _dir, hit.point);
          if (res === 'kill') bestHitKind = 'kill';
          else if (res === 'headshot' && bestHitKind !== 'kill') bestHitKind = 'headshot';
          else if (bestHitKind === 'none') bestHitKind = 'hit';
        } else if (ud.crateId) {
          this.damageCrate(ud.crateId, spec.damage, hit.point);
          this.sound.playImpact('wood');
        } else if (ud.barrelId) {
          this.damageBarrel(ud.barrelId, spec.damage, hit.point);
          this.sound.playImpact('metal');
        } else {
          const surface: 'concrete' | 'wood' | 'metal' = ud.surface || 'concrete';
          this.sound.playImpact(surface);
          this.spawnImpactFX(hit.point, hit.face?.normal, surface);
        }
      }

      lastEndPt.copy(endPt);
      this.spawnTracer(muzzleWorld, endPt, false);
    }

    if (this.mode === 'multiplayer') {
      this.net?.sendFire(lastEndPt.x, lastEndPt.y, lastEndPt.z);
    }

    if (hitAnyEnemy) {
      this.shotsHit += 1;
      this.hitMarker = bestHitKind;
      this.hitMarkerTime = 0.19;
    }

    if (this.magAmmo[this.weaponId] === 0 && this.reserveAmmo[this.weaponId] > 0) {
      setTimeout(() => {
        if (!this.disposed && this.phase === 'playing' && this.magAmmo[this.weaponId] === 0) {
          this.startReload();
        }
      }, 240);
    }
  }

  private damageEnemy(
    enemyId: number,
    baseDmg: number,
    zone: 'head' | 'torso' | 'limb',
    rayDir: THREE.Vector3,
    hitPoint: THREE.Vector3,
  ): 'hit' | 'headshot' | 'kill' {
    const en = this.enemies.find((e) => e.id === enemyId && e.alive);
    if (!en) return 'hit';

    const mult = zone === 'head' ? 2.5 : zone === 'limb' ? 0.78 : 1.0;
    const dmg = Math.round(baseDmg * mult);
    en.hp -= dmg;
    en.staggerTimer = 0.16;
    en.damageFlash = 1.0;

    // Micro knockback impulse
    en.position.addScaledVector(_v3.set(rayDir.x, 0, rayDir.z).normalize(), zone === 'head' ? 0.22 : 0.12);
    this.resolveHorizontalCollisions(en.position, 0.42, 1.85);

    this.sound.playImpact(zone === 'head' ? 'headshot' : 'hit');
    this.spawnVoxelBurst(hitPoint, zone === 'head' ? this.sparkMat : this.bloodChipMat, zone === 'head' ? 6 : 4, 4.5, 0.35);

    if (en.hp <= 0) {
      this.killEnemy(en, rayDir, zone === 'head');
      return 'kill';
    }
    return zone === 'head' ? 'headshot' : 'hit';
  }

  private killEnemy(en: EnemyUnit, pushDir: THREE.Vector3, isHeadshot: boolean) {
    en.alive = false;
    this.scene.remove(en.group);

    this.kills += 1;
    if (isHeadshot) this.headshots += 1;
    const basePts = en.role === 'breacher' ? 200 : en.role === 'flanker' ? 140 : 120;
    this.score += basePts + (isHeadshot ? 80 : 0);

    // Spawn articulated tumbling ragdoll block parts!
    const parts: { geo: THREE.BufferGeometry; mat: THREE.Material; offsetY: number; spread: number }[] = [
      { geo: this.ragdollBoxGeo, mat: this.ragdollMatArmor, offsetY: 1.2, spread: 1.4 },
      { geo: this.ragdollHeadGeo, mat: this.ragdollMatDark, offsetY: 1.72, spread: 2.2 },
      { geo: this.woodChipGeo, mat: this.ragdollMatDark, offsetY: 0.72, spread: 1.8 },
      { geo: this.woodChipGeo, mat: this.ragdollMatDark, offsetY: 0.72, spread: 1.8 },
      { geo: this.concreteChipGeo, mat: this.shellMat, offsetY: 1.25, spread: 2.6 },
    ];
    for (const p of parts) {
      const m = new THREE.Mesh(p.geo, p.mat);
      m.position.set(en.position.x + (Math.random() - 0.5) * 0.25, en.position.y + p.offsetY, en.position.z + (Math.random() - 0.5) * 0.25);
      m.castShadow = !this.isSoftwareGl;
      this.scene.add(m);
      this.debris.push({
        mesh: m,
        vel: new THREE.Vector3(
          pushDir.x * (3.2 + Math.random() * 2.5) + (Math.random() - 0.5) * p.spread,
          2.2 + Math.random() * 2.8,
          pushDir.z * (3.2 + Math.random() * 2.5) + (Math.random() - 0.5) * p.spread,
        ),
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10),
        life: 0,
        maxLife: 4.5,
        gravity: 16,
        bounce: 0.36,
      });
    }

    // Small chance to drop armor/health/ammo pickup block
    if (Math.random() < 0.42) {
      this.spawnPickup(en.position.clone(), Math.random() < 0.45 ? 'health' : 'ammo');
    }

    this.checkWaveClear();
  }

  private damageCrate(crateId: string, dmg: number, hitPt: THREE.Vector3) {
    const crate = this.level.crates.find((c) => c.id === crateId && !c.destroyed);
    if (!crate) return;
    crate.hp -= dmg;
    this.spawnVoxelBurst(hitPt, this.woodChipMat, 3, 3.8, 0.45);
    if (crate.hp <= 0) {
      crate.destroyed = true;
      crate.mesh.visible = false;
      crate.collider.tag = undefined;
      this.spawnVoxelBurst(crate.position, this.woodChipMat, 12, 6.2, 2.2);
      if (Math.random() < 0.55) {
        this.spawnPickup(new THREE.Vector3(crate.position.x, Math.max(0, crate.collider.minY), crate.position.z), Math.random() < 0.5 ? 'health' : 'ammo');
      }
    }
  }

  private damageBarrel(barrelId: string, dmg: number, hitPt: THREE.Vector3) {
    const barrel = this.level.barrels.find((b) => b.id === barrelId && !b.exploded);
    if (!barrel) return;
    barrel.hp -= dmg;
    this.spawnVoxelBurst(hitPt, this.sparkMat, 4, 5.5, 0.32);
    if (barrel.hp <= 0) {
      this.detonateBarrel(barrel);
    }
  }

  private detonateBarrel(barrel: { id: string; mesh: THREE.Group; collider: AABB; position: THREE.Vector3; exploded: boolean }) {
    if (barrel.exploded) return;
    barrel.exploded = true;
    barrel.mesh.visible = false;
    barrel.collider.tag = undefined;

    const center = barrel.position.clone();
    this.sound.playExplosion();

    // Strong concussive bodycam shake & flash
    const distToPlayer = center.distanceTo(this.playerPos);
    const falloff = Math.max(0, 1 - distToPlayer / 24);
    this.shakeIntensity = Math.min(0.14, this.shakeIntensity + 0.1 * falloff * this.settings.cameraShake);
    this.exposureFlash = Math.min(1.0, this.exposureFlash + 0.9 * falloff);

    // Fire + smoke voxel explosion burst
    this.spawnVoxelBurst(center, this.fireChunkMat, 16, 10.5, 0.72);
    this.spawnVoxelBurst(center, this.smokeChunkMat, 12, 6.5, 1.35);

    // Ground scorch decal
    const scorch = new THREE.Mesh(this.scorchGeo, this.mats.scorchDecal);
    scorch.rotation.x = -Math.PI / 2;
    scorch.position.set(center.x, Math.max(0.03, barrel.collider.minY + 0.03), center.z);
    this.scene.add(scorch);
    this.decals.push(scorch);
    if (this.decals.length > 48) {
      const old = this.decals.shift()!;
      this.scene.remove(old);
    }

    // Blast damage to enemies
    const radius = 7.2;
    for (const en of this.enemies) {
      if (!en.alive) continue;
      const d = en.position.distanceTo(center);
      if (d < radius) {
        const push = _v3.subVectors(en.position, center).normalize();
        const dmg = Math.round(180 * (1 - d / radius));
        en.hp -= dmg;
        if (en.hp <= 0) {
          this.killEnemy(en, push, false);
        } else {
          en.staggerTimer = 0.35;
        }
      }
    }

    // Blast damage to nearby crates & chain-reaction barrels
    for (const c of this.level.crates) {
      if (!c.destroyed && c.position.distanceTo(center) < radius) {
        this.damageCrate(c.id, 90, c.position);
      }
    }
    for (const other of this.level.barrels) {
      if (!other.exploded && other.id !== barrel.id && other.position.distanceTo(center) < radius) {
        setTimeout(() => {
          if (!this.disposed && !other.exploded) this.detonateBarrel(other);
        }, 120 + Math.random() * 140);
      }
    }

    // Mild blast damage if player stands right beside it
    if (distToPlayer < radius * 0.75) {
      this.applyPlayerDamage(Math.round(42 * (1 - distToPlayer / (radius * 0.75))), center);
    }
  }

  private spawnPickup(pos: THREE.Vector3, kind: 'health' | 'ammo') {
    const pg = new THREE.Group();
    const color = kind === 'health' ? 0x3ea66b : 0xd99b38;
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.3, 0.38),
      new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.25 }),
    );
    base.position.y = 0.22;
    base.castShadow = !this.isSoftwareGl;
    pg.add(base);
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.08, 0.14),
      new THREE.MeshBasicMaterial({ color: 0xf4f6f2 }),
    );
    band.position.y = 0.22;
    pg.add(band);

    pg.position.set(pos.x, pos.y, pos.z);
    this.scene.add(pg);
    this.pickups.push({ mesh: pg, kind, pos: pg.position.clone(), life: 24 });
  }

  private spawnShellCasing(wm: { ejectPoint: THREE.Object3D }) {
    const worldPt = wm.ejectPoint.getWorldPosition(_v3);
    const mesh = new THREE.Mesh(this.shellGeo, this.shellMat);
    mesh.position.copy(worldPt);
    this.scene.add(mesh);

    const rightWorld = _right.set(1, 0.55, 0.15).applyQuaternion(this.camera.quaternion).normalize();
    this.debris.push({
      mesh,
      vel: rightWorld.multiplyScalar(2.4 + Math.random() * 1.1).addScaledVector(this.playerVel, 0.4),
      rotVel: new THREE.Vector3(Math.random() * 22, Math.random() * 22, Math.random() * 18),
      life: 0,
      maxLife: 2.2,
      gravity: 14,
      bounce: 0.42,
    });
  }

  private spawnImpactFX(point: THREE.Vector3, normal: THREE.Vector3 | undefined, surface: 'concrete' | 'wood' | 'metal') {
    const mat = surface === 'metal' ? this.sparkMat : surface === 'wood' ? this.woodChipMat : this.concreteChipMat;
    this.spawnVoxelBurst(point, mat, surface === 'metal' ? 5 : 4, surface === 'metal' ? 5.8 : 3.6, 0.38);

    if (normal) {
      const decal = new THREE.Mesh(this.decalGeo, this.mats.bulletDecal);
      decal.position.copy(point).addScaledVector(normal, 0.014);
      decal.lookAt(point.x + normal.x, point.y + normal.y, point.z + normal.z);
      decal.rotation.z = Math.random() * Math.PI * 2;
      this.scene.add(decal);
      this.decals.push(decal);
      if (this.decals.length > 48) {
        const old = this.decals.shift()!;
        this.scene.remove(old);
      }
    }
  }

  private spawnVoxelBurst(origin: THREE.Vector3, mat: THREE.Material, count: number, speed: number, life: number) {
    const geo = mat === this.sparkMat ? this.sparkGeo : mat === this.fireChunkMat ? this.fireChunkGeo : mat === this.smokeChunkMat ? this.smokeChunkGeo : mat === this.woodChipMat ? this.woodChipGeo : this.concreteChipGeo;
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(origin);
      m.scale.setScalar(0.65 + Math.random() * 0.75);
      this.scene.add(m);
      this.debris.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * speed * 1.8,
          Math.random() * speed * 1.15 + 1.0,
          (Math.random() - 0.5) * speed * 1.8,
        ),
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14),
        life: 0,
        maxLife: life * (0.75 + Math.random() * 0.5),
        gravity: mat === this.smokeChunkMat ? -2.2 : mat === this.fireChunkMat ? 1.5 : 15,
        bounce: mat === this.smokeChunkMat || mat === this.fireChunkMat ? 0 : 0.35,
      });
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, isEnemy: boolean) {
    const dist = start.distanceTo(end);
    if (dist < 0.2) return;
    const len = Math.min(dist, isEnemy ? 4.2 : 5.6);
    const mesh = new THREE.Mesh(this.tracerGeo, isEnemy ? this.tracerEnemyMat : this.tracerPlayerMat);
    mesh.scale.set(1, 1, len);
    const t = isEnemy ? 0.35 : 0.45;
    mesh.position.lerpVectors(start, end, t);
    _quat.setFromUnitVectors(_zAxis, _v3.subVectors(end, start).normalize());
    mesh.quaternion.copy(_quat);
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: 0, maxLife: isEnemy ? 0.085 : 0.055 });
  }

  private applyPlayerDamage(amount: number, sourcePos: THREE.Vector3) {
    if (this.phase !== 'playing' && this.phase !== 'wave_clear') return;
    if (this.mode === 'multiplayer' || this.respawning) return;
    let rem = amount;
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, Math.round(rem * 0.65));
      this.armor -= absorbed;
      rem -= absorbed;
    }
    this.health = Math.max(0, this.health - rem);
    this.damageFlash = Math.min(1.0, this.damageFlash + 0.72);
    this.shakeIntensity = Math.min(0.11, this.shakeIntensity + 0.042 * this.settings.cameraShake);
    this.sound.playPlayerHurt();

    // Directional hit indicator relative to player facing
    const dx = sourcePos.x - this.playerPos.x;
    const dz = sourcePos.z - this.playerPos.z;
    const worldAngle = Math.atan2(-dx, -dz);
    this.damageAngle = worldAngle - this.camYaw;

    if (this.health <= 0) {
      this.phase = 'gameover';
      this.triggerDown = false;
      if (this.score > this.stats.bestScore || this.wave > this.stats.bestWave) {
        this.stats = {
          bestScore: Math.max(this.stats.bestScore, this.score),
          bestWave: Math.max(this.stats.bestWave, this.wave),
        };
        saveStats(this.stats);
      }
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
      this.emitHud();
    }
  }

  private checkWaveClear() {
    const alive = this.enemies.some((e) => e.alive);
    if (!alive && this.phase === 'playing') {
      this.phase = 'wave_clear';
      this.waveCountdown = 3.2;
      this.score += 250 * this.wave;
      this.sound.playWaveChirp();
      this.showBanner(`WAVE ${String(this.wave).padStart(2, '0')} CLEARED`, 3.0);
      // Small field recovery between waves
      this.health = Math.min(this.maxHealth, this.health + 25);
      this.armor = Math.min(this.maxArmor, this.armor + 25);
      WEAPON_ORDER.forEach((wid) => {
        this.reserveAmmo[wid] = Math.min(WEAPONS[wid].maxReserve, this.reserveAmmo[wid] + Math.round(WEAPONS[wid].magSize * 1.2));
      });
      this.emitHud();
    }
  }

  // --- ENEMY AI ---

  private hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3): boolean {
    _v1.subVectors(to, from);
    const dist = _v1.length();
    if (dist < 0.2) return true;
    _v1.divideScalar(dist);
    this.raycaster.set(from, _v1);
    this.raycaster.far = dist - 0.35;
    const hits = this.raycaster.intersectObjects(this.level.raycastMeshes, false);
    return !hits.some((h) => h.object.parent?.visible !== false);
  }

  private updateEnemies(dt: number) {
    const playerEye = _v2.set(this.playerPos.x, this.playerPos.y + this.eyeHeight * 0.9, this.playerPos.z);

    for (const en of this.enemies) {
      if (!en.alive) continue;

      en.muzzleFlash.visible = false;
      if (en.damageFlash > 0) {
        en.damageFlash = Math.max(0, en.damageFlash - dt * 5);
      }

      const enEye = new THREE.Vector3(en.position.x, en.position.y + 1.55, en.position.z);
      const toPlayer = new THREE.Vector3().subVectors(this.playerPos, en.position);
      const flatDist = Math.hypot(toPlayer.x, toPlayer.z);
      const canSee = flatDist < 38 && this.hasLineOfSight(enEye, playerEye);

      // Desired yaw towards player
      const targetYaw = Math.atan2(-toPlayer.x, -toPlayer.z);
      let dYaw = targetYaw - en.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      en.yaw += dYaw * Math.min(1, dt * 6.5);

      if (en.staggerTimer > 0) {
        en.staggerTimer -= dt;
      } else {
        // Movement: flank/approach/strafe
        en.strafeTimer -= dt;
        if (en.strafeTimer <= 0) {
          en.strafeDir = -en.strafeDir;
          en.strafeTimer = 1.4 + Math.random() * 2.2;
        }

        const moveDir = new THREE.Vector3();
        if (canSee) {
          const desiredDist = en.role === 'breacher' ? 7 : en.role === 'flanker' ? 9 : 13;
          if (flatDist > desiredDist + 1.5) {
            moveDir.set(toPlayer.x, 0, toPlayer.z).normalize();
          } else if (flatDist < desiredDist - 2.5) {
            moveDir.set(-toPlayer.x, 0, -toPlayer.z).normalize();
          }
          // Tactical side strafe
          moveDir.x += -toPlayer.z / Math.max(1, flatDist) * en.strafeDir * 0.72;
          moveDir.z += toPlayer.x / Math.max(1, flatDist) * en.strafeDir * 0.72;
        } else {
          // Advance toward player to close line of sight
          moveDir.set(toPlayer.x, 0, toPlayer.z).normalize();
        }

        if (moveDir.lengthSq() > 0.01) {
          moveDir.normalize();
          en.position.addScaledVector(moveDir, en.speed * dt);
          this.resolveHorizontalCollisions(en.position, 0.44, 1.85);
          en.walkPhase += dt * (en.speed * 2.8);
          const swing = Math.sin(en.walkPhase) * 0.52;
          en.leftLeg.rotation.x = swing;
          en.rightLeg.rotation.x = -swing;
        } else {
          en.leftLeg.rotation.x *= 0.85;
          en.rightLeg.rotation.x *= 0.85;
        }

        // Fire logic with crisp visual telegraph
        if (canSee) {
          en.fireCooldown -= dt;
          if (en.fireCooldown <= 0.32 && en.fireCooldown > 0) {
            // Telegraph glint on visor
            en.visorGlow.scale.setScalar(1.35);
          } else {
            en.visorGlow.scale.setScalar(1.0);
          }

          if (en.fireCooldown <= 0) {
            en.fireCooldown = en.role === 'flanker' ? 0.68 + Math.random() * 0.5 : en.role === 'breacher' ? 1.35 + Math.random() * 0.6 : 0.95 + Math.random() * 0.7;
            en.muzzleFlash.visible = true;
            this.sound.playEnemyShot(flatDist);

            const mPos = en.muzzlePoint.getWorldPosition(new THREE.Vector3());
            // Slight inaccuracy so strafing/cover genuinely matters!
            const accuracy = Math.max(0.28, 0.62 - flatDist * 0.011);
            const didHit = Math.random() < accuracy && !this.sprinting;
            const aimTarget = playerEye.clone().add(
              new THREE.Vector3((Math.random() - 0.5) * (didHit ? 0.25 : 1.9), (Math.random() - 0.5) * (didHit ? 0.25 : 1.4), (Math.random() - 0.5) * (didHit ? 0.25 : 1.9)),
            );
            this.spawnTracer(mPos, aimTarget, true);
            if (didHit) {
              const dmg = en.role === 'breacher' ? 14 : en.role === 'flanker' ? 8 : 10;
              this.applyPlayerDamage(dmg, en.position);
            }
          }
        } else {
          en.visorGlow.scale.setScalar(1.0);
          en.fireCooldown = Math.max(0.45, en.fireCooldown - dt * 0.5);
        }
      }

      // Grounding Y clamp
      const floorY = this.getFloorHeightAt(en.position.x, en.position.z, en.position.y, 0.4);
      en.position.y = THREE.MathUtils.damp(en.position.y, floorY, 12, dt);

      en.group.position.copy(en.position);
      en.group.rotation.y = en.yaw;
      en.weaponArm.rotation.x = THREE.MathUtils.damp(en.weaponArm.rotation.x, canSee ? 0.06 : -0.18, 10, dt);
    }
  }

  // --- MAIN FRAME UPDATE ---

  private updateFrame(dt: number) {
    this.elapsed += dt;

    if (this.phase === 'title') {
      // Smooth bodycam ambient patrol pan across the courtyard for dramatic live backdrop
      const t = this.elapsed * 0.14;
      const cx = Math.sin(t) * 16.5;
      const cz = Math.cos(t * 0.85) * 15.5 + 3.0;
      const cy = 2.6 + Math.sin(t * 2.1) * 0.22;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(0, 1.9, -4.0);
      this.camera.rotation.z = Math.sin(t * 1.3) * 0.028;
      this.post.update(this.elapsed, this.settings.fisheyeStrength, 0, 0);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'gameover') {
      this.post.update(this.elapsed, this.settings.fisheyeStrength, 0, this.damageFlash * 0.4);
      return;
    }

    // Active combat clock
    this.clockSeconds += dt;

    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    if (this.pickupToastTimer > 0) this.pickupToastTimer = Math.max(0, this.pickupToastTimer - dt);
    if (this.hitMarkerTime > 0) {
      this.hitMarkerTime = Math.max(0, this.hitMarkerTime - dt);
      if (this.hitMarkerTime === 0) this.hitMarker = 'none';
    }
    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.8);
    this.exposureFlash = Math.max(0, this.exposureFlash - dt * 4.2);

    // Wave clear countdown -> next wave
    if (this.phase === 'wave_clear') {
      this.waveCountdown -= dt;
      if (this.waveCountdown <= 0) {
        this.wave += 1;
        this.phase = 'playing';
        this.spawnWave(this.wave);
        this.showBanner(`WAVE ${String(this.wave).padStart(2, '0')} — INBOUND`);
      }
    }

    // Keyboard turning support (fallback alongside mouse)
    const turnSpeed = 2.1;
    if (this.keys.has('ArrowLeft')) this.applyLookDelta(-turnSpeed * dt, 0);
    if (this.keys.has('ArrowRight')) this.applyLookDelta(turnSpeed * dt, 0);
    if (this.keys.has('ArrowUp')) this.applyLookDelta(0, -turnSpeed * 0.7 * dt);
    if (this.keys.has('ArrowDown')) this.applyLookDelta(0, turnSpeed * 0.7 * dt);

    // Lean target
    this.leanTarget = (this.keys.has('KeyQ') ? -1 : 0) + (this.keys.has('KeyE') ? 1 : 0);
    this.leanCurrent = THREE.MathUtils.damp(this.leanCurrent, this.leanTarget, 11, dt);

    // Movement input
    const moveF = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const moveR = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const moving = moveF !== 0 || moveR !== 0;

    this.sprinting = this.keys.has('ShiftLeft') && moveF > 0 && !this.crouching && !this.aiming && !this.reloading;
    const baseSpeed = this.crouching ? 3.4 : this.aiming ? 3.9 : this.sprinting ? 8.1 : 5.7;

    _forward.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    _right.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));

    const wish = _v1.set(0, 0, 0).addScaledVector(_forward, moveF).addScaledVector(_right, moveR);
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(baseSpeed);

    const accel = this.grounded ? 14 : 4.5;
    this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, wish.x, accel, dt);
    this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, wish.z, accel, dt);

    // Gravity
    this.playerVel.y -= 18.5 * dt;
    this.playerPos.addScaledVector(this.playerVel, dt);
    this.resolveHorizontalCollisions(this.playerPos, 0.44, this.crouching ? 1.15 : 1.75);

    const floorY = this.getFloorHeightAt(this.playerPos.x, this.playerPos.z, this.playerPos.y, 0.44);
    if (this.playerPos.y <= floorY) {
      if (!this.grounded && this.playerVel.y < -3.5) {
        this.landDipVel = Math.max(-2.8, this.playerVel.y * 0.24);
        this.shakeIntensity = Math.min(0.06, this.shakeIntensity + 0.018 * this.settings.cameraShake);
        this.sound.playFootstep(true);
      }
      this.playerPos.y = floorY;
      this.playerVel.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    // Smooth landing dip spring
    this.landDipVel += (-this.landDip * 140 - this.landDipVel * 14) * dt;
    this.landDip += this.landDipVel * dt;

    // Eye height smooth crouch
    const targetEye = this.crouching ? 0.94 : 1.44;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 12, dt);

    // Bodycam asymmetric gait bob & footsteps
    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    let bobY = 0;
    let bobX = 0;
    if (this.grounded && moving && horizSpeed > 0.6) {
      const freq = this.sprinting ? 13.5 : this.crouching ? 6.8 : 9.6;
      this.bobPhase += dt * freq;
      const s = Math.sin(this.bobPhase);
      const heelStrike = Math.pow(Math.abs(s), 1.65);
      const amp = this.sprinting ? 0.075 : this.aiming ? 0.016 : this.crouching ? 0.025 : 0.044;
      bobY = -heelStrike * amp;
      bobX = Math.cos(this.bobPhase * 0.5) * amp * 0.72;
      // Trigger footstep at bottom of stride
      if (this.lastStepSin < 0 && s >= 0) {
        this.sound.playFootstep(this.sprinting);
      }
      this.lastStepSin = s;
    } else {
      // Subtle breathing drift when still
      bobY = Math.sin(this.elapsed * 1.9) * 0.009;
      bobX = Math.cos(this.elapsed * 0.95) * 0.005;
    }

    // Spring-damper recoil recovery
    this.recoilPitchVel += (-this.recoilPitch * 115 - this.recoilPitchVel * 16) * dt;
    this.recoilPitch += this.recoilPitchVel * dt;
    this.recoilYawVel += (-this.recoilYaw * 105 - this.recoilYawVel * 15) * dt;
    this.recoilYaw += this.recoilYawVel * dt;

    // Gentle bodycam follow toward weapon aim
    this.camYaw = THREE.MathUtils.damp(this.camYaw, this.aimYaw, this.aiming ? 18 : 9.5, dt);
    this.camPitch = THREE.MathUtils.damp(this.camPitch, this.aimPitch, this.aiming ? 18 : 9.5, dt);
    this.camRoll = THREE.MathUtils.damp(this.camRoll, 0, 10, dt);

    // Camera shake decay
    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 14, dt);
    const shakeX = (Math.random() - 0.5) * this.shakeIntensity;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity;

    // Dynamic FOV (widens slightly when sprinting, tightens when ADS)
    const targetFov = this.aiming ? 64 : this.sprinting ? 89 : 82;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 11, dt);
      this.camera.updateProjectionMatrix();
    }

    // Final bodycam chest position & rotation
    const leanOffset = this.leanCurrent * 0.42;
    this.camera.position.set(
      this.playerPos.x + _right.x * (leanOffset + bobX) + shakeX * 0.4,
      this.playerPos.y + this.eyeHeight + bobY + this.landDip + shakeY * 0.4,
      this.playerPos.z + _right.z * (leanOffset + bobX),
    );
    const totalRoll = this.camRoll - this.leanCurrent * 0.145 - moveR * 0.018;
    _camEuler.set(
      this.camPitch + this.recoilPitch * 0.65 + shakeY * 0.85,
      this.camYaw + this.recoilYaw * 0.45 + shakeX * 0.85,
      totalRoll,
      'YXZ',
    );
    this.camera.quaternion.setFromEuler(_camEuler);

    // Flashlight toggle intensity
    this.flashlight.intensity = this.flashlightOn ? 38 : 0;

    // Firing & reload updates
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.reloading) {
      const spec = WEAPONS[this.weaponId];
      this.reloadTimer -= dt;
      const pct = 1 - Math.max(0, this.reloadTimer / spec.reloadTime);
      if (pct > 0.48 && !this.reloadStepFlags.in) {
        this.reloadStepFlags.in = true;
        this.sound.playReloadStep('in');
      }
      if (pct > 0.82 && !this.reloadStepFlags.rack) {
        this.reloadStepFlags.rack = true;
        this.sound.playReloadStep('rack');
      }
      if (this.reloadTimer <= 0) {
        const needed = spec.magSize - this.magAmmo[this.weaponId];
        const take = Math.min(needed, this.reserveAmmo[this.weaponId]);
        this.magAmmo[this.weaponId] += take;
        this.reserveAmmo[this.weaponId] -= take;
        this.reloading = false;
      }
    } else {
      const spec = WEAPONS[this.weaponId];
      if ((spec.automatic && this.triggerDown) || (!spec.automatic && this.triggerJustPressed)) {
        this.fireWeapon();
      }
    }
    this.triggerJustPressed = false;

    // Muzzle flash decay
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        this.weaponRig.models[this.weaponId].flashMesh.visible = false;
      }
    }
    this.muzzleLight.intensity = THREE.MathUtils.damp(this.muzzleLight.intensity, 0, 26, dt);

    // Animate free-aim weapon model!
    this.updateWeaponViewModel(dt, bobX, bobY);

    // Update enemies (solo) or remote operators (multiplayer)
    if (this.mode === 'solo') {
      this.updateEnemies(dt);
    } else {
      this.net?.sendState(
        this.playerPos.x,
        this.playerPos.y,
        this.playerPos.z,
        this.camYaw,
        this.camPitch,
        this.crouching,
        this.weaponId,
      );
      for (const rp of this.remotePlayers.values()) {
        if (rp.flashTimer > 0) {
          rp.flashTimer -= dt;
          if (rp.flashTimer <= 0) rp.muzzleFlash.visible = false;
        }
        const prevX = rp.currentPos.x;
        const prevZ = rp.currentPos.z;
        rp.currentPos.lerp(rp.targetPos, Math.min(1, dt * 14));
        const moved = Math.hypot(rp.currentPos.x - prevX, rp.currentPos.z - prevZ);
        let dYaw = rp.targetYaw - rp.currentYaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        rp.currentYaw += dYaw * Math.min(1, dt * 14);
        rp.group.position.copy(rp.currentPos);
        rp.group.rotation.y = rp.currentYaw;
        rp.group.scale.y = THREE.MathUtils.damp(rp.group.scale.y, rp.crouching ? 0.72 : 1.0, 12, dt);
        rp.weaponArm.rotation.x = THREE.MathUtils.damp(rp.weaponArm.rotation.x, rp.targetPitch * 0.65, 12, dt);
        if (moved > 0.008) {
          rp.walkPhase += dt * 11;
          const swing = Math.sin(rp.walkPhase) * 0.52;
          rp.leftLeg.rotation.x = swing;
          rp.rightLeg.rotation.x = -swing;
        } else {
          rp.leftLeg.rotation.x *= 0.85;
          rp.rightLeg.rotation.x *= 0.85;
        }
      }
    }
    this.updatePickups(dt);
    this.updateDebris(dt);
    this.updateTracers(dt);

    // Update bodycam post-process shader
    this.post.update(this.elapsed, this.settings.fisheyeStrength, this.exposureFlash, this.damageFlash);
  }

  private updateWeaponViewModel(dt: number, bobX: number, bobY: number) {
    const wm = this.weaponRig.models[this.weaponId];
    this.weaponKickZ = THREE.MathUtils.damp(this.weaponKickZ, 0, 18, dt);
    this.weaponKickRot = THREE.MathUtils.damp(this.weaponKickRot, 0, 16, dt);
    this.pumpOffset = THREE.MathUtils.damp(this.pumpOffset, 0, 9, dt);

    // Calculate free-aim lag relative to camera
    const relYaw = this.aimYaw - this.camYaw;
    const relPitch = this.aimPitch - this.camPitch;

    const targetPos = this.sprinting ? wm.sprintPos : this.aiming ? wm.adsPos : wm.basePos;
    const reloadDip = this.reloading ? Math.sin(Math.min(1, 1 - this.reloadTimer / WEAPONS[this.weaponId].reloadTime) * Math.PI) * 0.16 : 0;

    wm.root.position.x = THREE.MathUtils.damp(wm.root.position.x, targetPos.x + bobX * 0.45 - relYaw * 0.24, 15, dt);
    wm.root.position.y = THREE.MathUtils.damp(wm.root.position.y, targetPos.y + bobY * 0.5 + relPitch * 0.16 - reloadDip, 15, dt);
    wm.root.position.z = THREE.MathUtils.damp(wm.root.position.z, targetPos.z + this.weaponKickZ, 22, dt);

    const sprintRx = this.sprinting ? wm.sprintRot.x : 0;
    const sprintRy = this.sprinting ? wm.sprintRot.y : 0;
    const sprintRz = this.sprinting ? wm.sprintRot.z : 0;
    const reloadRoll = this.reloading ? -0.45 : 0;
    // Slight tactical cant when leaning
    const cantRoll = this.aiming ? -this.leanCurrent * 0.22 : -this.leanCurrent * 0.12;

    wm.root.rotation.x = THREE.MathUtils.damp(wm.root.rotation.x, relPitch * 0.85 + this.weaponKickRot + sprintRx, 16, dt);
    wm.root.rotation.y = THREE.MathUtils.damp(wm.root.rotation.y, relYaw * 0.92 + sprintRy, 16, dt);
    wm.root.rotation.z = THREE.MathUtils.damp(wm.root.rotation.z, cantRoll + sprintRz + reloadRoll, 13, dt);

    // Animated mag drop during reload
    if (this.weaponId !== 'shotgun') {
      wm.magazine.position.y = this.reloading ? -0.115 - reloadDip * 0.9 : -0.115;
    }
    // Animated shotgun pump / rifle bolt reciprocation
    if (this.weaponId === 'shotgun') {
      wm.bolt.position.z = -0.29 + this.pumpOffset;
    } else {
      wm.bolt.position.z = (this.weaponId === 'smg' ? -0.13 : 0.02) + this.weaponKickZ * 0.45;
    }
  }

  private updatePickups(dt: number) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.life -= dt;
      p.mesh.rotation.y += dt * 1.8;
      p.mesh.position.y = p.pos.y + Math.sin(this.elapsed * 3.5 + i) * 0.06;

      if (p.pos.distanceTo(this.playerPos) < 1.65) {
        if (p.kind === 'health') {
          this.health = Math.min(this.maxHealth, this.health + 28);
          this.armor = Math.min(this.maxArmor, this.armor + 18);
          this.showPickupToast('+28 HEALTH · +18 ARMOR');
        } else {
          const w = WEAPONS[this.weaponId];
          this.reserveAmmo[this.weaponId] = Math.min(w.maxReserve, this.reserveAmmo[this.weaponId] + w.magSize);
          this.showPickupToast(`+${w.magSize} ${w.caliber} AMMO`);
        }
        this.sound.playReloadStep('in');
        this.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
      } else if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
      }
    }
  }

  private updateDebris(dt: number) {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life += dt;
      if (d.life >= d.maxLife) {
        this.scene.remove(d.mesh);
        this.debris.splice(i, 1);
        continue;
      }
      d.vel.y -= d.gravity * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += d.rotVel.x * dt;
      d.mesh.rotation.y += d.rotVel.y * dt;
      d.mesh.rotation.z += d.rotVel.z * dt;
      if (d.bounce > 0 && d.mesh.position.y < 0.05) {
        d.mesh.position.y = 0.05;
        d.vel.y *= -d.bounce;
        d.vel.x *= 0.72;
        d.vel.z *= 0.72;
        d.rotVel.multiplyScalar(0.7);
      }
      if (d.life > d.maxLife * 0.72) {
        const s = 1 - (d.life - d.maxLife * 0.72) / (d.maxLife * 0.28);
        d.mesh.scale.setScalar(Math.max(0.01, s));
      }
    }
  }

  private updateTracers(dt: number) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life += dt;
      if (t.life >= t.maxLife) {
        this.scene.remove(t.mesh);
        this.tracers.splice(i, 1);
      }
    }
  }

  // --- HUD SNAPSHOT ---

  private formatClock(): string {
    const total = Math.floor(this.clockSeconds);
    const m = Math.floor(total / 60);
    const s = total % 60;
    const f = Math.floor((this.clockSeconds % 1) * 30);
    return `19:42:${String(m).padStart(2, '0')}.${String(s).padStart(2, '0')}:${String(f).padStart(2, '0')}`;
  }

  private emitHud() {
    const spec = WEAPONS[this.weaponId];
    // Project real free-aim muzzle ray onto normalized screen coords
    _euler.set(this.aimPitch + this.recoilPitch, this.aimYaw + this.recoilYaw, 0, 'YXZ');
    const aimWorld = _v1.set(0, 0, -25).applyEuler(_euler).add(this.camera.position);
    aimWorld.project(this.camera);

    const enemiesRemaining = this.enemies.reduce((acc, e) => acc + (e.alive ? 1 : 0), 0);

    this.onHudUpdate({
      phase: this.phase,
      health: Math.round(this.health),
      maxHealth: this.maxHealth,
      armor: Math.round(this.armor),
      maxArmor: this.maxArmor,
      weaponId: this.weaponId,
      weaponName: spec.name,
      fireMode: spec.fireMode,
      caliber: spec.caliber,
      ammo: this.magAmmo[this.weaponId],
      reserve: this.reserveAmmo[this.weaponId],
      reloading: this.reloading,
      reloadProgress: this.reloading ? 1 - Math.max(0, this.reloadTimer / spec.reloadTime) : 0,
      flashlightOn: this.flashlightOn,
      crouching: this.crouching,
      sprinting: this.sprinting,
      aiming: this.aiming,
      lean: this.leanCurrent,
      wave: this.wave,
      enemiesRemaining,
      enemiesTotal: this.enemiesTotalInWave,
      score: this.score,
      bestScore: Math.max(this.stats.bestScore, this.score),
      bestWave: Math.max(this.stats.bestWave, this.wave),
      kills: this.kills,
      headshots: this.headshots,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      hitMarker: this.hitMarker,
      hitMarkerTime: this.hitMarkerTime,
      damageFlash: this.damageFlash,
      damageAngle: this.damageAngle,
      reticleX: THREE.MathUtils.clamp(aimWorld.x, -0.45, 0.45),
      reticleY: THREE.MathUtils.clamp(aimWorld.y, -0.45, 0.45),
      pointerLocked: this.pointerLocked,
      bannerText: this.bannerTimer > 0 ? this.bannerText : '',
      clockText: this.formatClock(),
      waveCountdown: Math.max(0, Math.ceil(this.waveCountdown)),
      ammoLow: this.magAmmo[this.weaponId] <= Math.ceil(spec.magSize * 0.25),
      pickupToast: this.pickupToastTimer > 0 ? this.pickupToast : '',
      isSoftwareGl: this.isSoftwareGl,
      mode: this.mode,
      netStatus: this.netStatus,
      netError: this.netError,
      roomCode: this.roomCode,
      localPlayerId: this.localPlayerId,
      latencyMs: this.net?.latencyMs ?? 0,
      scoreboard: [...this.netRoster]
        .sort((a, b) => b.score - a.score || b.kills - a.kills)
        .map((p) => ({
          id: p.id,
          name: p.name,
          kills: p.kills,
          deaths: p.deaths,
          score: p.score,
          alive: p.alive,
          colorIndex: p.colorIndex,
        })),
      killFeed: this.killFeed.filter((k) => Date.now() - k.at < 7500),
      showScoreboard: this.mode === 'multiplayer' && this.keys.has('Tab'),
      respawning: this.respawning,
    });
  }

  // --- LOOP & SOFTWARE-WEBGL PACING ---

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 90);
    }
  }

  private loop = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    this.updateFrame(dt);
    this.post.render(this.renderer, this.scene, this.camera);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.033) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('wheel', this.onWheel);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);

    this.net?.disconnect();
    this.clearRemotePlayers();
    this.sound.dispose();
    this.weaponRig.dispose();
    this.level.dispose();
    this.mats.dispose();
    this.post.dispose();

    this.shellGeo.dispose();
    this.shellMat.dispose();
    this.woodChipGeo.dispose();
    this.woodChipMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.concreteChipGeo.dispose();
    this.concreteChipMat.dispose();
    this.fireChunkGeo.dispose();
    this.fireChunkMat.dispose();
    this.smokeChunkGeo.dispose();
    this.smokeChunkMat.dispose();
    this.bloodChipMat.dispose();
    this.tracerGeo.dispose();
    this.tracerPlayerMat.dispose();
    this.tracerEnemyMat.dispose();
    this.decalGeo.dispose();
    this.scorchGeo.dispose();
    this.ragdollBoxGeo.dispose();
    this.ragdollHeadGeo.dispose();
    this.ragdollMatDark.dispose();
    this.ragdollMatArmor.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
