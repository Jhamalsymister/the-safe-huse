// Copyright (C) 2026 Jhamal Symister
// Licensed under the MIT License.

import type { WeaponId } from './types';

export type GameMode = 'solo' | 'multiplayer';

export interface NetPlayer {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  crouching: boolean;
  weapon: WeaponId;
  hp: number;
  armor: number;
  alive: boolean;
  kills: number;
  deaths: number;
  score: number;
  colorIndex: number;
}

export interface RoomSummary {
  code: string;
  players: number;
  maxPlayers: number;
}

export interface KillFeedEntry {
  id: number;
  killerName: string;
  victimName: string;
  headshot: boolean;
  at: number;
}

export type ServerMessage =
  | { type: 'welcome'; id: string; room: string; spawn: { x: number; y: number; z: number }; players: NetPlayer[] }
  | { type: 'player:joined'; player: NetPlayer }
  | { type: 'player:left'; id: string }
  | { type: 'snapshot'; players: NetPlayer[] }
  | { type: 'player:fired'; id: string; weapon: WeaponId; ex: number; ey: number; ez: number }
  | { type: 'player:damaged'; hp: number; armor: number; fromX: number; fromZ: number; attackerId: string }
  | { type: 'hit:confirm'; targetId: string; headshot: boolean }
  | {
      type: 'player:killed';
      victimId: string;
      victimName: string;
      killerId: string;
      killerName: string;
      headshot: boolean;
      killerKills: number;
      killerScore: number;
      victimDeaths: number;
    }
  | { type: 'player:respawn'; id: string; x: number; y: number; z: number; hp: number; armor: number }
  | { type: 'error'; message: string }
  | { type: 'pong'; t: number };
