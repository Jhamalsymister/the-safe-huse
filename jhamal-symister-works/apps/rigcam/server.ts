// Copyright (C) 2026 Jhamal Symister
// Licensed under the MIT License.

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';

// Self-contained, erasable-TS server (runs natively on Node 22+ and via tsx in dev)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const MAX_ROOMS = 64;
const MAX_PLAYERS_PER_ROOM = 8;
const ARENA_LIMIT = 27.6;
const MAX_Y = 9.0;
const RESPAWN_MS = 2600;
const TICK_RATE_MS = 50; // 20 Hz state broadcast
const HEARTBEAT_MS = 25000;

type WeaponId = 'carbine' | 'shotgun' | 'smg';

interface PlayerState {
  id: string;
  name: string;
  roomCode: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  crouching: boolean;
  weapon: WeaponId;
  hp: number;
  maxHp: number;
  armor: number;
  alive: boolean;
  respawnAt: number;
  kills: number;
  deaths: number;
  score: number;
  colorIndex: number;
  lastFireAt: number;
  lastStateAt: number;
  msgCount: number;
  msgWindowStart: number;
  ws: WebSocket;
}

interface RoomState {
  code: string;
  players: Map<string, PlayerState>;
  createdAt: number;
  lastActiveAt: number;
}

const SPAWN_POINTS: ReadonlyArray<[number, number, number]> = [
  [-18, 0, -11],
  [18, 0, -11],
  [0, 0, -18],
  [0, 0, 18],
  [-15, 0, 14],
  [15, 0, 14],
  [-21, 0, 2],
  [21, 0, 2],
];

const WEAPON_DAMAGE: Record<WeaponId, { base: number; minIntervalMs: number; maxRange: number }> = {
  carbine: { base: 30, minIntervalMs: 85, maxRange: 98 },
  shotgun: { base: 18, minIntervalMs: 560, maxRange: 44 },
  smg: { base: 20, minIntervalMs: 58, maxRange: 64 },
};

const VALID_WEAPONS = new Set<string>(['carbine', 'shotgun', 'smg']);
const rooms = new Map<string, RoomState>();

function sanitizeCallsign(raw: unknown): string {
  if (typeof raw !== 'string') return 'OPERATOR';
  const cleaned = raw.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 16);
  return cleaned.length > 0 ? cleaned.toUpperCase() : 'OPERATOR';
}

function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return 'SEC04';
  const cleaned = raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8);
  return cleaned.length >= 2 ? cleaned : 'SEC04';
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function pickSpawn(room: RoomState): [number, number, number] {
  let best = SPAWN_POINTS[0];
  let bestScore = -1;
  for (const pt of SPAWN_POINTS) {
    let minDistSq = Infinity;
    for (const p of room.players.values()) {
      if (!p.alive) continue;
      const dx = p.x - pt[0];
      const dz = p.z - pt[2];
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) minDistSq = dSq;
    }
    const score = minDistSq === Infinity ? 1000 : minDistSq + Math.random() * 25;
    if (score > bestScore) {
      bestScore = score;
      best = pt;
    }
  }
  return best;
}

function serializePlayer(p: PlayerState) {
  return {
    id: p.id,
    name: p.name,
    x: Number(p.x.toFixed(3)),
    y: Number(p.y.toFixed(3)),
    z: Number(p.z.toFixed(3)),
    yaw: Number(p.yaw.toFixed(3)),
    pitch: Number(p.pitch.toFixed(3)),
    crouching: p.crouching,
    weapon: p.weapon,
    hp: p.hp,
    armor: p.armor,
    alive: p.alive,
    kills: p.kills,
    deaths: p.deaths,
    score: p.score,
    colorIndex: p.colorIndex,
  };
}

function broadcast(room: RoomState, payload: unknown, excludeId?: string) {
  const json = JSON.stringify(payload);
  for (const p of room.players.values()) {
    if (excludeId && p.id === excludeId) continue;
    if (p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(json);
    }
  }
}

function getOrCreateRoom(code: string): RoomState | null {
  const existing = rooms.get(code);
  if (existing) return existing;
  if (rooms.size >= MAX_ROOMS) return null;
  const room: RoomState = {
    code,
    players: new Map(),
    createdAt: Date.now(),
    lastActiveAt: Date.now(),
  };
  rooms.set(code, room);
  return room;
}

function checkRateLimit(p: PlayerState, maxPerSec: number): boolean {
  const now = Date.now();
  if (now - p.msgWindowStart > 1000) {
    p.msgWindowStart = now;
    p.msgCount = 0;
  }
  p.msgCount += 1;
  return p.msgCount <= maxPerSec;
}

function removePlayerFromRoom(player: PlayerState | null) {
  if (!player) return;
  const room = rooms.get(player.roomCode);
  if (!room) return;
  if (room.players.delete(player.id)) {
    broadcast(room, { type: 'player:left', id: player.id });
    if (room.players.size === 0) {
      rooms.delete(room.code);
    }
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Basic security headers (no X-Frame-Options to remain compatible with preview iframe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '16kb' }));

  // Read-only health check & active room summary (zero sensitive data)
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values())
      .filter((r) => r.players.size > 0)
      .slice(0, 24)
      .map((r) => ({
        code: r.code,
        players: r.players.size,
        maxPlayers: MAX_PLAYERS_PER_ROOM,
      }));
    res.json({ rooms: list });
  });

  const server = http.createServer(app);

  // Attach authoritative WebSocket multiplayer server on same HTTP port (/ws)
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 2048,
  });

  const aliveSockets = new WeakMap<WebSocket, boolean>();

  wss.on('connection', (ws) => {
    aliveSockets.set(ws, true);
    let currentPlayer: PlayerState | null = null;

    ws.on('pong', () => {
      aliveSockets.set(ws, true);
    });

    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        const text = typeof rawBuf === 'string' ? rawBuf : rawBuf.toString('utf8');
        if (text.length > 2048) return;
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
        msg = parsed as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.type;
      if (typeof type !== 'string') return;

      if (type === 'join') {
        if (currentPlayer) {
          removePlayerFromRoom(currentPlayer);
          currentPlayer = null;
        }
        const roomCode = sanitizeRoomCode(msg.room);
        const name = sanitizeCallsign(msg.name);
        const room = getOrCreateRoom(roomCode);
        if (!room) {
          ws.send(JSON.stringify({ type: 'error', message: 'Server room limit reached.' }));
          return;
        }
        if (room.players.size >= MAX_PLAYERS_PER_ROOM) {
          ws.send(JSON.stringify({ type: 'error', message: `Room ${roomCode} is full.` }));
          return;
        }

        const id = crypto.randomBytes(6).toString('hex');
        const [sx, sy, sz] = pickSpawn(room);
        const usedColors = new Set(Array.from(room.players.values()).map((p) => p.colorIndex));
        let colorIndex = 0;
        while (usedColors.has(colorIndex) && colorIndex < 8) colorIndex++;

        const now = Date.now();
        const player: PlayerState = {
          id,
          name,
          roomCode,
          x: sx,
          y: sy,
          z: sz,
          yaw: 0,
          pitch: 0,
          crouching: false,
          weapon: 'carbine',
          hp: 100,
          maxHp: 100,
          armor: 50,
          alive: true,
          respawnAt: 0,
          kills: 0,
          deaths: 0,
          score: 0,
          colorIndex,
          lastFireAt: 0,
          lastStateAt: now,
          msgCount: 0,
          msgWindowStart: now,
          ws,
        };

        room.players.set(id, player);
        room.lastActiveAt = now;
        currentPlayer = player;

        // Initial authoritative room snapshot
        ws.send(
          JSON.stringify({
            type: 'welcome',
            id,
            room: roomCode,
            spawn: { x: sx, y: sy, z: sz },
            players: Array.from(room.players.values()).map(serializePlayer),
          }),
        );

        broadcast(
          room,
          { type: 'player:joined', player: serializePlayer(player) },
          id,
        );
        return;
      }

      if (!currentPlayer) return;
      if (!checkRateLimit(currentPlayer, 90)) return;
      const room = rooms.get(currentPlayer.roomCode);
      if (!room) return;
      room.lastActiveAt = Date.now();

      if (type === 'state') {
        if (!currentPlayer.alive) return;
        const { x, y, z, yaw, pitch, crouching, weapon } = msg;
        if (
          !isFiniteNum(x) ||
          !isFiniteNum(y) ||
          !isFiniteNum(z) ||
          !isFiniteNum(yaw) ||
          !isFiniteNum(pitch)
        ) {
          return;
        }
        // Clamp to valid arena space and cap teleport delta per update
        const nx = clamp(x, -ARENA_LIMIT, ARENA_LIMIT);
        const ny = clamp(y, 0, MAX_Y);
        const nz = clamp(z, -ARENA_LIMIT, ARENA_LIMIT);
        const stepDist = Math.hypot(nx - currentPlayer.x, nz - currentPlayer.z);
        if (stepDist < 6.5) {
          currentPlayer.x = nx;
          currentPlayer.y = ny;
          currentPlayer.z = nz;
        }
        currentPlayer.yaw = clamp(yaw, -1000, 1000);
        currentPlayer.pitch = clamp(pitch, -1.5, 1.5);
        currentPlayer.crouching = Boolean(crouching);
        if (typeof weapon === 'string' && VALID_WEAPONS.has(weapon)) {
          currentPlayer.weapon = weapon as WeaponId;
        }
        currentPlayer.lastStateAt = Date.now();
        return;
      }

      if (type === 'fire') {
        if (!currentPlayer.alive) return;
        const now = Date.now();
        const wSpec = WEAPON_DAMAGE[currentPlayer.weapon];
        if (now - currentPlayer.lastFireAt < wSpec.minIntervalMs * 0.75) return;
        currentPlayer.lastFireAt = now;

        const { ex, ey, ez } = msg;
        if (!isFiniteNum(ex) || !isFiniteNum(ey) || !isFiniteNum(ez)) return;
        broadcast(
          room,
          {
            type: 'player:fired',
            id: currentPlayer.id,
            weapon: currentPlayer.weapon,
            ex: clamp(ex, -120, 120),
            ey: clamp(ey, -20, 60),
            ez: clamp(ez, -120, 120),
          },
          currentPlayer.id,
        );
        return;
      }

      if (type === 'hit') {
        if (!currentPlayer.alive) return;
        const targetId = msg.targetId;
        const zone = msg.zone;
        if (typeof targetId !== 'string' || targetId === currentPlayer.id) return;
        if (zone !== 'head' && zone !== 'torso' && zone !== 'limb') return;

        const target = room.players.get(targetId);
        if (!target || !target.alive) return;

        // Server validates hit range against authoritative positions
        const wSpec = WEAPON_DAMAGE[currentPlayer.weapon];
        const dist = Math.hypot(target.x - currentPlayer.x, target.y - currentPlayer.y, target.z - currentPlayer.z);
        if (dist > wSpec.maxRange + 3.0) return;

        const mult = zone === 'head' ? 2.2 : zone === 'limb' ? 0.75 : 1.0;
        let dmg = Math.round(wSpec.base * mult);

        if (target.armor > 0) {
          const absorbed = Math.min(target.armor, Math.round(dmg * 0.55));
          target.armor -= absorbed;
          dmg -= absorbed;
        }
        target.hp = Math.max(0, target.hp - dmg);

        if (target.ws.readyState === WebSocket.OPEN) {
          target.ws.send(
            JSON.stringify({
              type: 'player:damaged',
              hp: target.hp,
              armor: target.armor,
              fromX: currentPlayer.x,
              fromZ: currentPlayer.z,
              attackerId: currentPlayer.id,
            }),
          );
        }

        if (target.hp <= 0) {
          target.alive = false;
          target.deaths += 1;
          target.respawnAt = Date.now() + RESPAWN_MS;
          currentPlayer.kills += 1;
          currentPlayer.score += zone === 'head' ? 175 : 100;

          broadcast(room, {
            type: 'player:killed',
            victimId: target.id,
            victimName: target.name,
            killerId: currentPlayer.id,
            killerName: currentPlayer.name,
            headshot: zone === 'head',
            killerKills: currentPlayer.kills,
            killerScore: currentPlayer.score,
            victimDeaths: target.deaths,
          });
        } else {
          if (currentPlayer.ws.readyState === WebSocket.OPEN) {
            currentPlayer.ws.send(
              JSON.stringify({
                type: 'hit:confirm',
                targetId: target.id,
                headshot: zone === 'head',
              }),
            );
          }
        }
        return;
      }

      if (type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', t: Date.now() }));
      }
    });

    ws.on('close', () => {
      removePlayerFromRoom(currentPlayer);
      currentPlayer = null;
    });

    ws.on('error', () => {
      removePlayerFromRoom(currentPlayer);
      currentPlayer = null;
    });
  });

  // Authoritative 20 Hz state sync & respawn ticker
  const tickInterval = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (room.players.size === 0) continue;

      // Handle respawns server-side
      for (const p of room.players.values()) {
        if (!p.alive && now >= p.respawnAt) {
          const [sx, sy, sz] = pickSpawn(room);
          p.x = sx;
          p.y = sy;
          p.z = sz;
          p.hp = p.maxHp;
          p.armor = 50;
          p.alive = true;
          broadcast(room, {
            type: 'player:respawn',
            id: p.id,
            x: sx,
            y: sy,
            z: sz,
            hp: p.hp,
            armor: p.armor,
          });
        }
      }

      broadcast(room, {
        type: 'snapshot',
        players: Array.from(room.players.values()).map(serializePlayer),
      });
    }
  }, TICK_RATE_MS);

  // Heartbeat prune for stale sockets
  const hbInterval = setInterval(() => {
    for (const ws of wss.clients) {
      if (aliveSockets.get(ws) === false) {
        ws.terminate();
        continue;
      }
      aliveSockets.set(ws, false);
      ws.ping();
    }
  }, HEARTBEAT_MS);

  server.on('close', () => {
    clearInterval(tickInterval);
    clearInterval(hbInterval);
  });

  // Mount Vite middleware in dev, or serve built dist/ in production
  const distDir = path.resolve(__dirname, 'dist');
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir, { index: false }));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`RIGCAM server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RIGCAM server:', err);
  process.exit(1);
});
