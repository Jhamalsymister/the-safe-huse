// Copyright (C) 2026 Jhamal Symister
// Licensed under the MIT License.

// Procedural Web Audio API synthesizer for authentic bodycam gunfire, foley, impacts & explosions

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private muted = false;
  private unlocked = false;

  unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);

      // Generate 2 seconds of white noise buffer for transient bursts & tails
      const sr = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, sr * 2, sr);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.startAmbientBed();
      this.unlocked = true;
    } catch {
      // Audio unavailable
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.02);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  private startAmbientBed() {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 185;
    filter.Q.value = 0.7;

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.055;

    src.connect(filter);
    filter.connect(this.ambientGain);
    this.ambientGain.connect(this.masterGain);
    src.start();
  }

  playShot(pitch = 1.0, heavy = false) {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. Sharp bodycam mic-clipped supersonic crack
    const crack = this.ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime((heavy ? 950 : 1950) * pitch, now);
    hp.frequency.exponentialRampToValueAtTime(320 * pitch, now + (heavy ? 0.14 : 0.075));
    hp.Q.value = heavy ? 0.9 : 1.1;

    const cGain = this.ctx.createGain();
    cGain.gain.setValueAtTime(heavy ? 0.95 : 0.65, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.22 : 0.11));

    crack.connect(hp);
    hp.connect(cGain);
    cGain.connect(this.masterGain);
    crack.start(now);
    crack.stop(now + (heavy ? 0.24 : 0.12));

    // 2. Chest-punch low body thump
    const osc = this.ctx.createOscillator();
    osc.type = heavy ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime((heavy ? 140 : 185) * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + (heavy ? 0.18 : 0.095));

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = heavy ? 420 : 520;

    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(heavy ? 0.72 : 0.48, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.19 : 0.1));

    osc.connect(lp);
    lp.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (heavy ? 0.2 : 0.11));

    // 3. Courtyard slapback echo tail
    const echoDelay = 0.095 + Math.random() * 0.025;
    const tail = this.ctx.createBufferSource();
    tail.buffer = this.noiseBuffer;
    const tFilter = this.ctx.createBiquadFilter();
    tFilter.type = 'bandpass';
    tFilter.frequency.setValueAtTime(620 * pitch, now + echoDelay);
    tFilter.Q.value = 0.65;
    const tGain = this.ctx.createGain();
    tGain.gain.setValueAtTime(0.001, now);
    tGain.gain.setValueAtTime(heavy ? 0.22 : 0.13, now + echoDelay);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + echoDelay + 0.36);
    tail.connect(tFilter);
    tFilter.connect(tGain);
    tGain.connect(this.masterGain);
    tail.start(now + echoDelay);
    tail.stop(now + echoDelay + 0.38);

    // 4. Delayed brass shell casing clink
    if (!heavy || Math.random() > 0.3) {
      const clinkAt = now + 0.34 + Math.random() * 0.22;
      const clink = this.ctx.createOscillator();
      clink.type = 'sine';
      clink.frequency.setValueAtTime(heavy ? 1800 : 3900 + Math.random() * 800, clinkAt);
      const clGain = this.ctx.createGain();
      clGain.gain.setValueAtTime(0.035, clinkAt);
      clGain.gain.exponentialRampToValueAtTime(0.0005, clinkAt + 0.045);
      clink.connect(clGain);
      clGain.connect(this.masterGain);
      clink.start(clinkAt);
      clink.stop(clinkAt + 0.05);
    }
  }

  playEnemyShot(distance: number) {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const atten = Math.max(0.06, Math.min(0.42, 6.5 / Math.max(6, distance)));
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1250 + Math.random() * 350, now);
    bp.Q.value = 1.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.15);
  }

  playImpact(kind: 'concrete' | 'wood' | 'metal' | 'hit' | 'headshot') {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    if (kind === 'headshot') {
      // Crisp tactical helmet crack + metallic ping
      const ping = this.ctx.createOscillator();
      ping.type = 'triangle';
      ping.frequency.setValueAtTime(1680, now);
      ping.frequency.exponentialRampToValueAtTime(840, now + 0.08);
      const pg = this.ctx.createGain();
      pg.gain.setValueAtTime(0.28, now);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      ping.connect(pg);
      pg.connect(this.masterGain);
      ping.start(now);
      ping.stop(now + 0.1);
    }

    if (kind === 'hit' || kind === 'headshot') {
      const thump = this.ctx.createOscillator();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(kind === 'headshot' ? 220 : 160, now);
      thump.frequency.exponentialRampToValueAtTime(55, now + 0.06);
      const tg = this.ctx.createGain();
      tg.gain.setValueAtTime(0.24, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      thump.connect(tg);
      tg.connect(this.masterGain);
      thump.start(now);
      thump.stop(now + 0.075);
      return;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = kind === 'wood' ? 540 : kind === 'metal' ? 2400 : 1400;
    bp.Q.value = kind === 'metal' ? 4 : 1.5;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(kind === 'metal' ? 0.14 : 0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (kind === 'wood' ? 0.11 : 0.06));
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.12);
  }

  playFootstep(sprinting: boolean) {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = (sprinting ? 380 : 280) + Math.random() * 60;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(sprinting ? 0.14 : 0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.08);
  }

  playReloadStep(step: 'out' | 'in' | 'rack') {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freq = step === 'out' ? 620 : step === 'in' ? 920 : 1850;

    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.48, now + 0.045);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.value = freq;
    lp.Q.value = 1.8;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(step === 'rack' ? 0.18 : 0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (step === 'rack' ? 0.08 : 0.05));

    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playDryFire() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2200, now);
    osc.frequency.exponentialRampToValueAtTime(900, now + 0.025);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  playExplosion() {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const boom = this.ctx.createBufferSource();
    boom.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(680, now);
    lp.frequency.exponentialRampToValueAtTime(75, now + 0.85);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(1.0, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    boom.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    boom.start(now);
    boom.stop(now + 1.0);

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(92, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.52);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.8, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    sub.connect(sg);
    sg.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.58);
  }

  playWaveChirp() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [880, 1175].forEach((freq, i) => {
      const t = now + i * 0.095;
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  playPlayerHurt() {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.16);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.36, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playFlashlightClick() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1900, now);
    osc.frequency.exponentialRampToValueAtTime(600, now + 0.02);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.024);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
