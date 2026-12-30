// Copyright (C) 2026 Jhamal Symister
// Licensed under the MIT License.

import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Pause, Play, RotateCcw, Monitor, X } from 'lucide-react';
import { RigcamEngine } from './game/engine';
import type { RoomSummary } from './game/netTypes';
import type { GameSettings, HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  health: 100,
  maxHealth: 100,
  armor: 60,
  maxArmor: 60,
  weaponId: 'carbine',
  weaponName: 'M4 Block',
  fireMode: 'AUTO',
  caliber: '5.56',
  ammo: 30,
  reserve: 150,
  reloading: false,
  reloadProgress: 0,
  flashlightOn: false,
  crouching: false,
  sprinting: false,
  aiming: false,
  lean: 0,
  wave: 1,
  enemiesRemaining: 5,
  enemiesTotal: 5,
  score: 0,
  bestScore: 0,
  bestWave: 0,
  kills: 0,
  headshots: 0,
  shotsFired: 0,
  shotsHit: 0,
  hitMarker: 'none',
  hitMarkerTime: 0,
  damageFlash: 0,
  damageAngle: 0,
  reticleX: 0,
  reticleY: 0,
  pointerLocked: false,
  bannerText: '',
  clockText: '19:42:00.00:00',
  waveCountdown: 0,
  ammoLow: false,
  pickupToast: '',
  isSoftwareGl: false,
  mode: 'solo',
  netStatus: 'disconnected',
  netError: '',
  roomCode: '',
  localPlayerId: '',
  latencyMs: 0,
  scoreboard: [],
  killFeed: [],
  showScoreboard: false,
  respawning: false,
};

const PLAYER_COLORS = ['#3b82a6', '#c98a2e', '#4b8a60', '#9b5a6b', '#5c6bc0', '#a8643a', '#4c9a92', '#7b7f87'];

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RigcamEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [menuMode, setMenuMode] = useState<'solo' | 'multiplayer'>('solo');
  const [callsign, setCallsign] = useState<string>(() => {
    try {
      return localStorage.getItem('rigcam_callsign') || 'OPERATOR';
    } catch {
      return 'OPERATOR';
    }
  });
  const [roomCode, setRoomCode] = useState('SEC04');
  const [serverUrl, setServerUrl] = useState('');
  const [activeRooms, setActiveRooms] = useState<RoomSummary[]>([]);
  const [showDesktopInfo, setShowDesktopInfo] = useState(false);

  const [settings, setSettings] = useState<GameSettings>({
    sensitivity: 1.0,
    fisheyeStrength: 0.72,
    cameraShake: 1.0,
    muted: false,
  });

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new RigcamEngine(el, (snap) => setHud(snap));
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Poll active public room summaries while viewing multiplayer tab on title screen
  useEffect(() => {
    if (hud.phase !== 'title' || menuMode !== 'multiplayer') return;
    let cancelled = false;
    const fetchRooms = async () => {
      try {
        const res = await fetch('/api/rooms');
        if (!res.ok) return;
        const data = (await res.json()) as { rooms?: RoomSummary[] };
        if (!cancelled && Array.isArray(data.rooms)) {
          setActiveRooms(data.rooms);
        }
      } catch {
        // Offline or standalone desktop without default server
      }
    };
    fetchRooms();
    const t = window.setInterval(fetchRooms, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(t);
    };
  }, [hud.phase, menuMode]);

  const updateSetting = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      engineRef.current?.updateSettings({ [key]: value });
      return next;
    });
  };

  const handleDeploy = () => {
    if (menuMode === 'solo') {
      engineRef.current?.startGame();
      return;
    }
    const cleanName = callsign.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 16) || 'OPERATOR';
    const cleanRoom = roomCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8) || 'SEC04';
    try {
      localStorage.setItem('rigcam_callsign', cleanName);
    } catch {
      // ignore storage errors
    }
    engineRef.current?.joinMultiplayer(cleanName, cleanRoom, serverUrl);
  };

  const accuracy = hud.shotsFired > 0 ? Math.round((hud.shotsHit / hud.shotsFired) * 100) : 0;
  const reticleLeftPct = 50 + hud.reticleX * 50;
  const reticleTopPct = 50 - hud.reticleY * 50;
  const showCombatHud = hud.phase === 'playing' || hud.phase === 'wave_clear';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0c0e0f] text-[#eef0ed]">
      {/* Isolated WebGL canvas host */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {/* Optical bodycam lens vignette & hit bleed (no backdrop-filter over WebGL) */}
      <div className="pointer-events-none fixed inset-0 bodycam-vignette" />
      {hud.damageFlash > 0.02 && (
        <div
          className="pointer-events-none fixed inset-0 bodycam-damage-vignette transition-opacity duration-75"
          style={{ opacity: Math.min(1, hud.damageFlash) }}
        />
      )}

      {/* Subtle corner lens brackets */}
      <div className="pointer-events-none fixed inset-4 sm:inset-6">
        <div className="absolute top-0 left-0 w-5 h-5 border-t border-l border-white/35" />
        <div className="absolute top-0 right-0 w-5 h-5 border-t border-r border-white/35" />
        <div className="absolute bottom-0 left-0 w-5 h-5 border-b border-l border-white/35" />
        <div className="absolute bottom-0 right-0 w-5 h-5 border-b border-r border-white/35" />
      </div>

      {/* TITLE / DEPLOY OVERLAY */}
      {hud.phase === 'title' && (
        <div className="fixed inset-0 z-20 flex flex-col justify-between p-8 sm:p-12 bg-gradient-to-t from-[#080a0b]/88 via-[#080a0b]/30 to-[#080a0b]/58">
          {/* Top metadata line */}
          <div className="flex items-center justify-between text-xs font-mono-hud tracking-wider text-white/75">
            <div className="flex items-center gap-2.5">
              <span className="inline-block w-2 h-2 bg-[#d43c32]" />
              <span>CAM 04</span>
              <span aria-hidden="true" className="text-white/35">·</span>
              <span>SECTOR COURTYARD</span>
            </div>
            <div className="flex items-center gap-4">
              {hud.bestScore > 0 && (
                <span className="text-white/70 hidden sm:inline">
                  BEST {hud.bestScore.toLocaleString()} · W{String(hud.bestWave).padStart(2, '0')}
                </span>
              )}
              <button
                onClick={() => setShowDesktopInfo(true)}
                className="flex items-center gap-1.5 text-white/75 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Windows x64</span>
              </button>
            </div>
          </div>

          {/* Center-left hero title & mode selector */}
          <div className="max-w-lg">
            <h1 className="font-display text-7xl sm:text-8xl font-bold tracking-tight leading-[0.88] text-[#f2f4f0]">
              RIGCAM
            </h1>
            <p className="mt-3 text-sm sm:text-base text-white/80 leading-relaxed max-w-md">
              Chest-mounted wide-angle block shooter with inertial free-aim recoil, lean peeks, destructible cover, and live multiplayer rooms.
            </p>

            {/* Clean segmented mode selector */}
            <div className="mt-6 inline-flex items-center gap-1 p-1 bg-[#101415]/90 border border-white/15 rounded-sm">
              <button
                onClick={() => setMenuMode('solo')}
                className={`px-4 py-1.5 text-xs font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  menuMode === 'solo'
                    ? 'bg-[#e8b04b] text-[#111312]'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                Solo Waves
              </button>
              <button
                onClick={() => setMenuMode('multiplayer')}
                className={`px-4 py-1.5 text-xs font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  menuMode === 'multiplayer'
                    ? 'bg-[#e8b04b] text-[#111312]'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                Multiplayer
              </button>
            </div>

            {menuMode === 'multiplayer' && (
              <div className="mt-4 max-w-sm space-y-2.5 bg-[#0e1213]/88 border border-white/12 p-4">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="mp-callsign" className="block text-[10px] font-mono-hud text-white/55 mb-1">
                      CALLSIGN
                    </label>
                    <input
                      id="mp-callsign"
                      type="text"
                      maxLength={16}
                      value={callsign}
                      onChange={(e) => setCallsign(e.target.value)}
                      placeholder="OPERATOR"
                      className="w-full px-2.5 py-1.5 text-xs font-mono-hud bg-[#171c1e] border border-white/15 text-white rounded-sm focus:outline-none focus:border-[#e8b04b]"
                    />
                  </div>
                  <div>
                    <label htmlFor="mp-room" className="block text-[10px] font-mono-hud text-white/55 mb-1">
                      ROOM CODE
                    </label>
                    <input
                      id="mp-room"
                      type="text"
                      maxLength={8}
                      value={roomCode}
                      onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                      placeholder="SEC04"
                      className="w-full px-2.5 py-1.5 text-xs font-mono-hud bg-[#171c1e] border border-white/15 text-white rounded-sm focus:outline-none focus:border-[#e8b04b]"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="mp-server" className="block text-[10px] font-mono-hud text-white/50 mb-1">
                    SERVER URL (optional for desktop .exe)
                  </label>
                  <input
                    id="mp-server"
                    type="text"
                    value={serverUrl}
                    onChange={(e) => setServerUrl(e.target.value)}
                    placeholder="Same server (default)"
                    className="w-full px-2.5 py-1.5 text-xs font-mono-hud bg-[#171c1e] border border-white/12 text-white/90 rounded-sm focus:outline-none focus:border-[#e8b04b]"
                  />
                </div>
                {activeRooms.length > 0 && (
                  <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-hud text-white/65">
                    <span className="text-white/45">Active:</span>
                    {activeRooms.slice(0, 4).map((r) => (
                      <button
                        key={r.code}
                        onClick={() => setRoomCode(r.code)}
                        className="text-[#e8b04b] hover:underline cursor-pointer"
                      >
                        {r.code} ({r.players}/{r.maxPlayers})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="mt-6 flex items-center gap-5">
              <button
                onClick={handleDeploy}
                className="px-7 py-3 bg-[#e8b04b] hover:bg-[#f0be63] active:bg-[#d79e3b] text-[#111312] font-semibold text-sm tracking-wide rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {menuMode === 'solo' ? 'Deploy' : 'Join Match'}
              </button>
              <button
                onClick={() => updateSetting('muted', !settings.muted)}
                className="flex items-center gap-2 px-3 py-2.5 text-xs font-mono-hud text-white/75 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                aria-label={settings.muted ? 'Unmute audio' : 'Mute audio'}
              >
                {settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                <span>{settings.muted ? 'Audio Off' : 'Audio On'}</span>
              </button>
            </div>
          </div>

          {/* Quiet keybind reference bar */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-mono-hud text-white/65 tracking-wide">
            <span>WASD Move</span>
            <span aria-hidden="true" className="text-white/25">·</span>
            <span>Mouse / Arrows Aim</span>
            <span aria-hidden="true" className="text-white/25">·</span>
            <span>LMB Fire</span>
            <span aria-hidden="true" className="text-white/25">·</span>
            <span>RMB Sight</span>
            <span aria-hidden="true" className="text-white/25">·</span>
            <span>Q/E Lean</span>
            <span aria-hidden="true" className="text-white/25">·</span>
            <span>C Crouch</span>
            <span aria-hidden="true" className="text-white/25">·</span>
            <span>F Light</span>
            <span aria-hidden="true" className="text-white/25">·</span>
            <span>R Reload</span>
            <span aria-hidden="true" className="text-white/25">·</span>
            <span>Tab Scoreboard</span>
          </div>
        </div>
      )}

      {/* WINDOWS x64 BUILD MODAL */}
      {showDesktopInfo && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#080a0b]/86 p-6">
          <div className="w-full max-w-lg bg-[#121516] border border-white/15 p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-3xl font-bold text-white">
                  Windows x64 (.exe) Build
                </h2>
                <p className="mt-1 text-xs font-mono-hud text-white/55">
                  MIT-licensed Electron packaging included in this repository
                </p>
              </div>
              <button
                onClick={() => setShowDesktopInfo(false)}
                className="p-1.5 text-white/60 hover:text-white cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-5 space-y-3 text-sm text-white/80 leading-relaxed">
              <p>
                This app includes clean Electron desktop configs (<span className="font-mono-hud text-xs text-white">electron/main.cjs</span>, <span className="font-mono-hud text-xs text-white">electron-builder.yml</span>) and an automated GitHub Actions workflow to generate a Windows x64 installer and portable <span className="font-mono-hud text-xs text-white">.exe</span>.
              </p>
              <div className="bg-[#0b0e0f] border border-white/10 p-3.5 font-mono-hud text-xs text-white/85 space-y-1">
                <div>1. Push this project to GitHub.</div>
                <div>2. Open Actions → “Build Windows x64” → Run workflow.</div>
                <div>3. Download RIGCAM-Windows-x64 artifacts (.exe).</div>
              </div>
              <p className="text-xs text-white/60">
                Or build locally on Windows/Node.js following <span className="font-mono-hud">BUILD_WINDOWS_EXE.md</span>. For multiplayer from the .exe, publish this app and paste your live URL into the Server URL field.
              </p>
            </div>
            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setShowDesktopInfo(false)}
                className="px-5 py-2 bg-[#e8b04b] hover:bg-[#f0be63] text-[#111312] font-semibold text-xs rounded-sm cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* IN-GAME BODYCAM HUD */}
      {showCombatHud && (
        <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-6 sm:p-9">
          {/* Top Row */}
          <div className="flex items-start justify-between">
            {/* Top-left: Solo Wave OR Multiplayer Room */}
            <div className="font-mono-hud text-xs tracking-wider text-white/90">
              {hud.mode === 'solo' ? (
                <div className="flex items-center gap-2.5 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                  <span className="text-[#e8b04b] font-semibold">
                    W{String(hud.wave).padStart(2, '0')}
                  </span>
                  <span aria-hidden="true" className="text-white/35">/</span>
                  <span>{String(hud.enemiesRemaining).padStart(2, '0')} HOSTILES</span>
                  <span aria-hidden="true" className="text-white/35">·</span>
                  <span>{hud.score.toLocaleString()} PTS</span>
                </div>
              ) : (
                <div className="flex items-center gap-2.5 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                  <span className="text-[#e8b04b] font-semibold">
                    {hud.roomCode || 'ROOM'}
                  </span>
                  <span aria-hidden="true" className="text-white/35">·</span>
                  <span>{hud.scoreboard.length} OPS</span>
                  {hud.latencyMs > 0 && (
                    <>
                      <span aria-hidden="true" className="text-white/35">·</span>
                      <span>{hud.latencyMs}ms</span>
                    </>
                  )}
                  <span aria-hidden="true" className="text-white/35">·</span>
                  <span>{hud.score.toLocaleString()} PTS</span>
                </div>
              )}
              {hud.pickupToast && (
                <div className="mt-1.5 text-[11px] text-[#e8b04b] font-medium drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                  {hud.pickupToast}
                </div>
              )}
              {hud.netError && hud.mode === 'multiplayer' && hud.netStatus !== 'connected' && (
                <div className="mt-1.5 text-[11px] text-[#ef5245] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                  {hud.netError}
                </div>
              )}
            </div>

            {/* Top-right: Bodycam REC stamp + kill feed + controls */}
            <div className="flex flex-col items-end gap-1.5 font-mono-hud text-[11px] tracking-wider text-white/88 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              <div className="flex items-center gap-2">
                <span className="inline-block w-2 h-2 bg-[#d43c32]" />
                <span className="font-semibold text-white">REC</span>
                <span aria-hidden="true" className="text-white/35">·</span>
                <span>CAM 04</span>
              </div>
              <div className="text-white/75">{hud.clockText}</div>
              <div className="pointer-events-auto mt-1 flex items-center gap-2">
                <button
                  onClick={() => updateSetting('muted', !settings.muted)}
                  className="p-1.5 bg-[#0e1112]/70 hover:bg-[#1a1f21]/85 border border-white/15 rounded-sm text-white/85 transition-colors cursor-pointer"
                  aria-label={settings.muted ? 'Unmute audio' : 'Mute audio'}
                >
                  {settings.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  onClick={() => engineRef.current?.pauseGame()}
                  className="p-1.5 bg-[#0e1112]/70 hover:bg-[#1a1f21]/85 border border-white/15 rounded-sm text-white/85 transition-colors cursor-pointer"
                  aria-label="Pause game"
                >
                  <Pause className="w-3.5 h-3.5" />
                </button>
              </div>
              {hud.mode === 'multiplayer' && hud.killFeed.length > 0 && (
                <div className="mt-2 space-y-1 text-right text-[11px]">
                  {hud.killFeed.map((kf) => (
                    <div key={kf.id} className="text-white/85">
                      <span className="text-[#e8b04b]">{kf.killerName}</span>
                      <span className="text-white/45 mx-1.5">{kf.headshot ? 'HS' : '→'}</span>
                      <span>{kf.victimName}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Center-top subtle tactical wave/room banner */}
          {hud.bannerText && (
            <div className="fixed top-20 left-1/2 -translate-x-1/2 text-center">
              <div className="font-display text-2xl sm:text-3xl font-semibold tracking-wider text-[#f4f5f2] drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
                {hud.bannerText}
              </div>
              {hud.phase === 'wave_clear' && hud.waveCountdown > 0 && (
                <div className="mt-1 font-mono-hud text-xs text-[#e8b04b]">
                  NEXT WAVE IN {hud.waveCountdown}s
                </div>
              )}
            </div>
          )}

          {/* Multiplayer Tab Scoreboard */}
          {hud.showScoreboard && (
            <div className="fixed inset-x-0 top-1/2 -translate-y-1/2 flex justify-center">
              <div className="w-full max-w-md bg-[#0e1112]/90 border border-white/15 p-5 font-mono-hud">
                <div className="flex items-center justify-between text-xs text-white/60 pb-2.5 border-b border-white/10">
                  <span>ROOM {hud.roomCode}</span>
                  <span>{hud.scoreboard.length} / 8 OPERATORS</span>
                </div>
                <table className="w-full mt-2 text-xs">
                  <thead>
                    <tr className="text-white/45 text-left">
                      <th className="py-1 font-normal">Operator</th>
                      <th className="py-1 font-normal text-right">K</th>
                      <th className="py-1 font-normal text-right">D</th>
                      <th className="py-1 font-normal text-right">Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hud.scoreboard.map((p) => (
                      <tr
                        key={p.id}
                        className={`border-t border-white/5 ${
                          p.id === hud.localPlayerId ? 'text-[#e8b04b]' : 'text-white/90'
                        }`}
                      >
                        <td className="py-1.5 flex items-center gap-2">
                          <span
                            className="inline-block w-2 h-2"
                            style={{ backgroundColor: PLAYER_COLORS[p.colorIndex % PLAYER_COLORS.length] }}
                          />
                          <span>{p.name}</span>
                        </td>
                        <td className="py-1.5 text-right">{p.kills}</td>
                        <td className="py-1.5 text-right">{p.deaths}</td>
                        <td className="py-1.5 text-right">{p.score}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Free-aim reticle tracking real weapon ray inside bodycam deadzone */}
          <div
            className="fixed w-0 h-0"
            style={{ left: `${reticleLeftPct}%`, top: `${reticleTopPct}%` }}
          >
            {!hud.aiming && !hud.sprinting && !hud.respawning && (
              <div className="relative -translate-x-1/2 -translate-y-1/2">
                <div className="w-1.5 h-1.5 rounded-full bg-white/80 shadow-[0_0_2px_rgba(0,0,0,0.95)]" />
              </div>
            )}

            {hud.hitMarker !== 'none' && (
              <div
                className="relative -translate-x-1/2 -translate-y-1/2"
                style={{
                  color:
                    hud.hitMarker === 'kill'
                      ? '#ef4444'
                      : hud.hitMarker === 'headshot'
                        ? '#e8b04b'
                        : '#ffffff',
                }}
              >
                <svg width="24" height="24" viewBox="0 0 24 24" className="overflow-visible">
                  <line x1="4" y1="4" x2="9" y2="9" stroke="currentColor" strokeWidth="2" />
                  <line x1="20" y1="4" x2="15" y2="9" stroke="currentColor" strokeWidth="2" />
                  <line x1="4" y1="20" x2="9" y2="15" stroke="currentColor" strokeWidth="2" />
                  <line x1="20" y1="20" x2="15" y2="15" stroke="currentColor" strokeWidth="2" />
                </svg>
              </div>
            )}
          </div>

          {hud.reloading && !hud.respawning && (
            <div className="fixed bottom-24 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1">
              <span className="font-mono-hud text-[10px] tracking-widest text-white/80">
                RELOADING
              </span>
              <div className="w-28 h-1 bg-white/20 overflow-hidden">
                <div
                  className="h-full bg-[#e8b04b]"
                  style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
                />
              </div>
            </div>
          )}

          {hud.damageFlash > 0.12 && (
            <div
              className="fixed left-1/2 top-1/2 w-36 h-36 -translate-x-1/2 -translate-y-1/2"
              style={{
                transform: `translate(-50%, -50%) rotate(${-hud.damageAngle}rad)`,
                opacity: Math.min(1, hud.damageFlash),
              }}
            >
              <div className="mx-auto w-10 h-1 bg-[#e04034] rounded-sm" />
            </div>
          )}

          {/* Bottom Row */}
          <div className="flex items-end justify-between gap-4">
            <div className="w-44 sm:w-52 font-mono-hud drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              <div className="flex items-baseline justify-between text-[11px] mb-1">
                <span className="text-white/75">
                  {hud.crouching ? 'CROUCH' : hud.sprinting ? 'SPRINT' : 'STAND'}
                  {hud.flashlightOn ? ' · LIGHT' : ''}
                </span>
                <span className={hud.health <= 30 ? 'text-[#ef5245] font-semibold' : 'text-white/95'}>
                  {hud.health} HP
                </span>
              </div>
              <div className="w-full h-1.5 bg-black/55 overflow-hidden">
                <div
                  className="h-full transition-all duration-100"
                  style={{
                    width: `${Math.max(0, (hud.health / hud.maxHealth) * 100)}%`,
                    backgroundColor: hud.health <= 30 ? '#df4338' : '#dde3dc',
                  }}
                />
              </div>
              <div className="mt-1.5 w-full h-1 bg-black/45 overflow-hidden">
                <div
                  className="h-full bg-[#6fa1b8] transition-all duration-100"
                  style={{ width: `${Math.max(0, (hud.armor / hud.maxArmor) * 100)}%` }}
                />
              </div>
            </div>

            {!hud.pointerLocked && (
              <div className="hidden md:block text-[11px] font-mono-hud text-white/65 tracking-wide drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                Click viewport to lock aim · Drag or use Arrow keys
              </div>
            )}

            <div className="text-right font-mono-hud drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              <div className="text-[11px] tracking-wider text-white/70">
                {hud.weaponName} · {hud.fireMode} · {hud.caliber}
              </div>
              <div className="flex items-baseline justify-end gap-1.5 leading-none mt-1">
                <span
                  className={`font-display text-4xl sm:text-5xl font-bold tracking-tight ${
                    hud.ammoLow ? 'text-[#ef5245]' : 'text-[#f2f4f0]'
                  }`}
                >
                  {String(hud.ammo).padStart(2, '0')}
                </span>
                <span className="text-sm text-white/55">
                  / {String(hud.reserve).padStart(3, '0')}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-end gap-2 text-[10px] tracking-wider text-white/45">
                <span className={hud.weaponId === 'carbine' ? 'text-[#e8b04b]' : ''}>1 M4</span>
                <span className={hud.weaponId === 'shotgun' ? 'text-[#e8b04b]' : ''}>2 M870</span>
                <span className={hud.weaponId === 'smg' ? 'text-[#e8b04b]' : ''}>3 MP5K</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE / SETTINGS OVERLAY */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#080a0b]/82 p-6">
          <div className="w-full max-w-sm bg-[#121516] border border-white/15 p-7">
            <h2 className="font-display text-4xl font-bold tracking-tight text-white">
              Paused
            </h2>
            <p className="mt-1 text-xs font-mono-hud text-white/55">
              {hud.mode === 'multiplayer'
                ? `ROOM ${hud.roomCode} · ${hud.score.toLocaleString()} PTS`
                : `WAVE ${String(hud.wave).padStart(2, '0')} · ${hud.score.toLocaleString()} PTS`}
            </p>

            <div className="mt-6 space-y-4">
              <div>
                <div className="flex justify-between text-xs font-mono-hud text-white/75 mb-1.5">
                  <label htmlFor="sens-slider">Mouse Sensitivity</label>
                  <span>{settings.sensitivity.toFixed(2)}×</span>
                </div>
                <input
                  id="sens-slider"
                  type="range"
                  min={0.4}
                  max={2.0}
                  step={0.05}
                  value={settings.sensitivity}
                  onChange={(e) => updateSetting('sensitivity', parseFloat(e.target.value))}
                  className="w-full tactical-slider"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-mono-hud text-white/75 mb-1.5">
                  <label htmlFor="fisheye-slider">Lens Fisheye</label>
                  <span>{Math.round(settings.fisheyeStrength * 100)}%</span>
                </div>
                <input
                  id="fisheye-slider"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.fisheyeStrength}
                  onChange={(e) => updateSetting('fisheyeStrength', parseFloat(e.target.value))}
                  className="w-full tactical-slider"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-mono-hud text-white/75 mb-1.5">
                  <label htmlFor="shake-slider">Bodycam Shake</label>
                  <span>{Math.round(settings.cameraShake * 100)}%</span>
                </div>
                <input
                  id="shake-slider"
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={settings.cameraShake}
                  onChange={(e) => updateSetting('cameraShake', parseFloat(e.target.value))}
                  className="w-full tactical-slider"
                />
              </div>
            </div>

            <div className="mt-7 flex items-center gap-2.5">
              <button
                onClick={() => engineRef.current?.resumeGame()}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-[#e8b04b] hover:bg-[#f0be63] text-[#111312] font-semibold text-sm rounded-sm transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>Resume</span>
              </button>
              <button
                onClick={() => engineRef.current?.leaveToMenu()}
                className="flex items-center justify-center gap-1.5 py-2.5 px-3.5 bg-white/10 hover:bg-white/18 text-white text-sm font-medium rounded-sm transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Menu</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER OVERLAY (Solo Waves) */}
      {hud.phase === 'gameover' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#080a0b]/86 p-6">
          <div className="w-full max-w-md bg-[#121516] border border-white/15 p-8">
            <div className="text-xs font-mono-hud text-[#df4b40] tracking-wider">
              SIGNAL LOST · CAM 04
            </div>
            <h2 className="mt-1 font-display text-5xl font-bold tracking-tight text-white">
              Downed
            </h2>

            <div className="mt-6 grid grid-cols-2 gap-y-4 gap-x-6 border-y border-white/10 py-5 font-mono-hud">
              <div>
                <div className="text-[11px] text-white/50">SCORE</div>
                <div className="text-2xl text-white font-semibold">{hud.score.toLocaleString()}</div>
              </div>
              <div>
                <div className="text-[11px] text-white/50">WAVE</div>
                <div className="text-2xl text-white font-semibold">{String(hud.wave).padStart(2, '0')}</div>
              </div>
              <div>
                <div className="text-[11px] text-white/50">KILLS / HEADSHOTS</div>
                <div className="text-lg text-white">
                  {hud.kills} <span className="text-white/40">/</span> {hud.headshots}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-white/50">ACCURACY</div>
                <div className="text-lg text-white">{accuracy}%</div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between text-xs font-mono-hud text-white/55">
              <span>BEST SCORE {hud.bestScore.toLocaleString()}</span>
              <span>BEST WAVE {String(hud.bestWave).padStart(2, '0')}</span>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <button
                onClick={() => engineRef.current?.startGame()}
                className="flex-1 py-3 px-4 bg-[#e8b04b] hover:bg-[#f0be63] text-[#111312] font-semibold text-sm rounded-sm transition-colors cursor-pointer"
              >
                Redeploy
              </button>
              <button
                onClick={() => engineRef.current?.leaveToMenu()}
                className="py-3 px-4 bg-white/10 hover:bg-white/18 text-white text-sm font-medium rounded-sm transition-colors cursor-pointer"
              >
                Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
