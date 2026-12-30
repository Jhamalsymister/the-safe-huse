// Copyright (C) 2026 Jhamal Symister
// Licensed under the MIT License.

import type { ServerMessage } from './netTypes';
import type { WeaponId } from './types';

function resolveWsUrl(customServer?: string): string {
  const trimmed = (customServer ?? '').trim();
  if (trimmed.length > 0) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'ws:' || parsed.protocol === 'wss:') {
        return parsed.pathname && parsed.pathname !== '/' ? parsed.toString() : `${parsed.origin}/ws`;
      }
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
        return `${wsProto}//${parsed.host}/ws`;
      }
    } catch {
      // Fallback to same-origin
    }
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private onMessage: (msg: ServerMessage) => void;
  private onStatus: (status: 'disconnected' | 'connecting' | 'connected', detail?: string) => void;
  private pingTimer = 0;
  private lastPingAt = 0;
  public latencyMs = 0;
  private lastSendAt = 0;
  private closedManually = false;

  constructor(
    onMessage: (msg: ServerMessage) => void,
    onStatus: (status: 'disconnected' | 'connecting' | 'connected', detail?: string) => void,
  ) {
    this.onMessage = onMessage;
    this.onStatus = onStatus;
  }

  connect(name: string, room: string, customServer?: string) {
    this.disconnect();
    this.closedManually = false;
    const url = resolveWsUrl(customServer);
    this.onStatus('connecting', 'Connecting to server...');

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        if (this.ws !== ws) return;
        this.onStatus('connected');
        ws.send(JSON.stringify({ type: 'join', name, room }));
        this.lastPingAt = performance.now();
        ws.send(JSON.stringify({ type: 'ping' }));
        this.pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            this.lastPingAt = performance.now();
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 4000);
      };

      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(String(evt.data)) as ServerMessage;
          if (!data || typeof data.type !== 'string') return;
          if (data.type === 'pong') {
            this.latencyMs = Math.max(1, Math.round(performance.now() - this.lastPingAt));
            return;
          }
          this.onMessage(data);
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        if (!this.closedManually) {
          this.onStatus('disconnected', 'Connection failed.');
        }
      };

      ws.onclose = () => {
        window.clearInterval(this.pingTimer);
        if (this.ws === ws) this.ws = null;
        if (!this.closedManually) {
          this.onStatus('disconnected', 'Disconnected from server.');
        }
      };
    } catch {
      this.onStatus('disconnected', 'Unable to open WebSocket.');
    }
  }

  sendState(
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitch: number,
    crouching: boolean,
    weapon: WeaponId,
  ) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    if (now - this.lastSendAt < 45) return; // ~22 Hz cap
    this.lastSendAt = now;
    this.ws.send(
      JSON.stringify({ type: 'state', x, y, z, yaw, pitch, crouching, weapon }),
    );
  }

  sendFire(ex: number, ey: number, ez: number) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'fire', ex, ey, ez }));
  }

  sendHit(targetId: string, zone: 'head' | 'torso' | 'limb') {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'hit', targetId, zone }));
  }

  disconnect() {
    this.closedManually = true;
    window.clearInterval(this.pingTimer);
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.onStatus('disconnected');
  }
}
