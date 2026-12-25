import { FighterClass } from '../types';
import { FIGHTER_SOUNDS } from './fighterSounds';
import { CLIPS, ClipGroup } from './soundBank';

const BANK_URL = '/assets/audio/fight.wav';
/** Light attacks are only shouted now and then, at least this many seconds apart. */
const SHOUT_GAP = 1.6;

export class CombatAudio {
  private bank: AudioBuffer | null = null;
  private readonly lastClip = new Map<ClipGroup, number>();
  private readonly lastShout: [number, number] = [-9, -9];
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  public muted = false;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      // Keeps many sounds at once from clipping
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.ratio.value = 6;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.12;
      this.masterGain.connect(limiter).connect(this.ctx.destination);
      this.createNoiseBuffer();
      void this.loadBank(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private async loadBank(ctx: AudioContext): Promise<void> {
    try {
      const file = await fetch(BANK_URL);
      if (!file.ok) throw new Error(`${file.status}`);
      this.bank = await ctx.decodeAudioData(await file.arrayBuffer());
    } catch (e) {
      console.warn('Recorded sounds are missing, using the plain ones', e);
    }
  }

  /**
   * Plays one clip of a group, never the same twice running. With `peakIn` its loudest moment comes that many
   * seconds from now, whatever the clip.
   */
  private clip(group: ClipGroup, rate = 1, gain = 1, peakIn?: number): boolean {
    if (!this.ready() || !this.ctx || !this.masterGain || !this.bank) return false;
    const all = CLIPS[group];
    let i = Math.floor(Math.random() * all.length);
    if (all.length > 1 && i === this.lastClip.get(group)) i = (i + 1) % all.length;
    this.lastClip.set(group, i);
    const [start, length, peak] = all[i];
    const speed = rate * (0.96 + Math.random() * 0.08);
    const early = peakIn === undefined ? 0 : peakIn - peak / speed;
    const skip = Math.max(0, -early) * speed;
    const at = this.ctx.currentTime + Math.max(0, early);
    const src = this.ctx.createBufferSource();
    src.buffer = this.bank;
    src.playbackRate.value = speed;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(skip > 0 ? 0.0001 : gain, at);
    if (skip > 0) g.gain.linearRampToValueAtTime(gain, at + 0.015);
    src.connect(g).connect(this.masterGain);
    this.autoDisconnect(src, [g]);
    src.start(at, start + skip, Math.max(0.02, length - skip));
    return true;
  }

  /** The fighter's own weapon, element and voice; the weapon is at its loudest `peakIn` seconds from now. */
  public playSwing(slot: 0 | 1, cls: FighterClass, heavy: boolean, peakIn = 0, pitch = 1): void {
    if (!this.ready() || !this.ctx) return;
    if (!this.bank) {
      this.playWhoosh(heavy, pitch);
      return;
    }
    const s = FIGHTER_SOUNDS[cls];
    for (const [group, rate = 1, gain = 1] of heavy ? s.heavy : s.light) this.clip(group, rate * pitch, gain * (heavy ? 1.15 : 0.9), peakIn);
    if (s.element) this.clip(heavy ? `${s.element}Big` : s.element, 1, heavy ? 1.2 : 0.85, peakIn);
    const now = this.ctx.currentTime;
    if (heavy ? now - this.lastShout[slot] > 0.5 : now - this.lastShout[slot] > SHOUT_GAP && Math.random() < 0.45) {
      this.lastShout[slot] = now;
      this.clip(heavy ? `${s.voice}Big` : s.voice, s.pitch, heavy ? 0.85 : 0.6);
    }
  }

  /** What the attacker's weapon does to a body, over the thump of `playHit`. */
  public playStrike(cls: FighterClass, heavy: boolean): void {
    const s = FIGHTER_SOUNDS[cls];
    for (const [group, rate = 1, gain = 1] of s.hit) this.clip(group, rate * (heavy ? 0.9 : 1.05), gain * (heavy ? 1.3 : 0.95));
    if (s.element) this.clip(s.element === 'wind' ? 'wind' : `${s.element}Hit`, heavy ? 0.95 : 1.12, heavy ? 1.5 : 0.95);
  }

  /** The shout that opens an ultimate, and the element answering. */
  public playUltimateCry(slot: 0 | 1, cls: FighterClass): void {
    if (!this.ctx) return;
    const s = FIGHTER_SOUNDS[cls];
    this.lastShout[slot] = this.ctx.currentTime;
    if (cls === 'fujin') this.clip('windCall', 1, 1.1);
    else if (s.voice === 'f1' || s.voice === 'f2' || s.voice === 'f3') this.clip(`${s.voice}Big`, s.pitch * 0.92, 1.2);
    else this.clip(`${s.voice}Ult`, s.pitch, 1.1);
    if (s.element) this.clip(`${s.element}Ult`, 1, 1.3);
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.45, this.ctx.currentTime, 0.03);
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  private ready(): boolean {
    return !!this.ctx && !!this.masterGain && !this.muted && this.ctx.state === 'running';
  }

  private autoDisconnect(src: AudioScheduledSourceNode, nodes: AudioNode[]): void {
    src.onended = () => {
      src.disconnect();
      for (let i = 0; i < nodes.length; i++) nodes[i].disconnect();
    };
  }

  public playWhoosh(heavy = false, pitchMul = 1): void {
    if (!this.ready() || !this.ctx || !this.noiseBuffer || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = heavy ? 1.4 : 2.2;
    const startF = (heavy ? 520 : 1250) * pitchMul;
    const endF = (heavy ? 140 : 340) * pitchMul;
    filter.frequency.setValueAtTime(startF, now);
    filter.frequency.exponentialRampToValueAtTime(endF, now + (heavy ? 0.28 : 0.16));

    const gain = this.ctx.createGain();
    const peak = heavy ? 0.34 : 0.2;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.3 : 0.18));

    src.connect(filter).connect(gain).connect(this.masterGain);
    this.autoDisconnect(src, [filter, gain]);
    src.start(now);
    src.stop(now + (heavy ? 0.32 : 0.2));
  }

  public playHit(heavy = false, combo = 1): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Sub punch
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const baseFreq = heavy ? 128 : 185;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 36 : 58, now + (heavy ? 0.22 : 0.11));

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(heavy ? 0.65 : 0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.24 : 0.12));

    osc.connect(gain).connect(this.masterGain);
    this.autoDisconnect(osc, [gain]);
    osc.start(now);
    osc.stop(now + (heavy ? 0.26 : 0.14));

    // Crisp transient slap
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = heavy ? 900 : 1600;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(heavy ? 0.28 : 0.16, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      n.connect(f).connect(ng).connect(this.masterGain);
      this.autoDisconnect(n, [f, ng]);
      n.start(now);
      n.stop(now + 0.08);
    }

    // Combo harmonic accent
    if (combo >= 4) {
      const ping = this.ctx.createOscillator();
      ping.type = 'sine';
      const note = 420 * Math.pow(1.045, Math.min(combo, 16));
      ping.frequency.setValueAtTime(note, now);
      const pg = this.ctx.createGain();
      pg.gain.setValueAtTime(0.09, now);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      ping.connect(pg).connect(this.masterGain);
      this.autoDisconnect(ping, [pg]);
      ping.start(now);
      ping.stop(now + 0.16);
    }
  }

  public playParry(cls?: FighterClass): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const own = cls && FIGHTER_SOUNDS[cls].guard;
    this.clip('clash', 1.1, 1);
    if (own && own[0] !== 'clash') this.clip(own[0], (own[1] ?? 1) * 1.1, 1);
    const now = this.ctx.currentTime;
    // Iconic resonant steel ring (Sekiro-inspired triple partial)
    const freqs = [1180, 1790, 2660, 590];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx === 3 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.96, now + 0.52);

      const g = this.ctx.createGain();
      const vol = idx === 0 ? 0.34 : idx === 1 ? 0.22 : idx === 2 ? 0.12 : 0.24;
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + (idx === 3 ? 0.28 : 0.58));

      osc.connect(g).connect(this.masterGain);
      this.autoDisconnect(osc, [g]);
      osc.start(now);
      osc.stop(now + 0.6);
    });
  }

  public playBlock(cls?: FighterClass): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    if (cls) {
      const { guard, element } = FIGHTER_SOUNDS[cls];
      if (this.clip(guard[0], guard[1], 1.1)) {
        this.clip('thump', 0.9, 0.5);
        if (element) this.clip(element, 1.1, 0.7);
        return;
      }
    }
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.11);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1100;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(filter).connect(g).connect(this.masterGain);
    this.autoDisconnect(osc, [filter, g]);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playGuardBreak(): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [320, 145].forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.38);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 950;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(i === 0 ? 0.2 : 0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      osc.connect(filter).connect(g).connect(this.masterGain);
      this.autoDisconnect(osc, [filter, g]);
      osc.start(now);
      osc.stop(now + 0.42);
    });
  }

  /** Airy double swish of a blink step. */
  public playBlink(cls: FighterClass): void {
    const { element } = FIGHTER_SOUNDS[cls];
    if (element) this.clip(element, 0.9, 1.1);
    this.playWhoosh(false, 1.75);
    this.playDodge();
  }

  /** A foot on the water: a light tap when walking, a splash when running or landing. */
  public playWade(force: number): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (force < 1 && now - this.lastWade < 0.16) return;
    this.lastWade = now;
    this.clip('water', 1.7 - 0.6 * force, 0.16 + 0.5 * force);
  }

  /** Dull thud of boots landing on stone. */
  public playLand(): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.26, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g).connect(this.masterGain);
    this.autoDisconnect(osc, [g]);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  private lastWade = 0;

  public playDodge(): void {
    if (!this.ready() || !this.ctx || !this.noiseBuffer || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(360, now);
    filter.frequency.exponentialRampToValueAtTime(1150, now + 0.08);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(filter).connect(g).connect(this.masterGain);
    this.autoDisconnect(src, [filter, g]);
    src.start(now);
    src.stop(now + 0.25);
  }

  public playTelegraph(): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.12);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g).connect(this.masterGain);
    this.autoDisconnect(osc, [g]);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playExhausted(): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.linearRampToValueAtTime(118, now + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g).connect(this.masterGain);
    this.autoDisconnect(osc, [g]);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playUltimate(): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Deep cinematic sub drop
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(165, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.72);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.65, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    sub.connect(sg).connect(this.masterGain);
    this.autoDisconnect(sub, [sg]);
    sub.start(now);
    sub.stop(now + 0.9);

    // Golden rising brass chord
    [293.66, 440, 587.33, 880].forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const o = this.ctx.createOscillator();
      o.type = idx < 2 ? 'sawtooth' : 'triangle';
      o.frequency.setValueAtTime(f * 0.98, now);
      o.frequency.exponentialRampToValueAtTime(f, now + 0.12);
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(420, now);
      flt.frequency.exponentialRampToValueAtTime(2800, now + 0.25);
      flt.frequency.exponentialRampToValueAtTime(520, now + 1.0);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
      o.connect(flt).connect(g).connect(this.masterGain);
      this.autoDisconnect(o, [flt, g]);
      o.start(now);
      o.stop(now + 1.1);
    });
  }

  public playUltimateDraw(): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Razor metallic iajutsu unsheathe ring
    [1480, 2240, 3120].forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * 0.85, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.15, now + 0.22);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.16 / (idx + 1), now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(g).connect(this.masterGain);
      this.autoDisconnect(osc, [g]);
      osc.start(now);
      osc.stop(now + 0.38);
    });
  }

  public playUltimateSlam(): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const sub = this.ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(118, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.55);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.75, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    sub.connect(sg).connect(this.masterGain);
    this.autoDisconnect(sub, [sg]);
    sub.start(now);
    sub.stop(now + 0.64);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(1600, now);
      f.frequency.exponentialRampToValueAtTime(240, now + 0.45);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.36, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      n.connect(f).connect(ng).connect(this.masterGain);
      this.autoDisconnect(n, [f, ng]);
      n.start(now);
      n.stop(now + 0.5);
    }
  }

  /** Shared voice for the layered cues below. */
  private tone(type: OscillatorType, from: number, to: number, peak: number, attack: number, length: number, delay = 0): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0008, t + length);
    osc.connect(g).connect(this.masterGain);
    this.autoDisconnect(osc, [g]);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }

  private air(from: number, to: number, peak: number, attack: number, length: number, delay = 0): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + length);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0008, t + length);
    src.connect(f).connect(g).connect(this.masterGain);
    this.autoDisconnect(src, [f, g]);
    src.start(t);
    src.stop(t + length + 0.05);
  }

  /** The world drops away under the last blow, then a tail that belongs to the weapon. */
  public playFinisher(family: 'blade' | 'greatsword' | 'crusher' | 'polearm' | 'staff'): void {
    if (!this.ready()) return;
    this.tone('sine', 92, 30, 0.6, 0.01, 1.5);
    this.air(1800, 160, 0.16, 0.05, 1.6);
    if (family === 'blade') {
      [1720, 2590, 3480].forEach((f, i) => this.tone('sine', f, f * 0.985, 0.12 / (i + 1), 0.005, 1.5));
      this.air(5200, 900, 0.14, 0.02, 0.35);
      this.tone('sine', 74, 32, 0.5, 0.01, 0.9, 1.45);
    } else if (family === 'greatsword') {
      [640, 965, 1610].forEach((f, i) => this.tone('sine', f, f * 0.98, 0.16 / (i + 1), 0.006, 1.8));
      this.air(700, 220, 0.24, 0.12, 0.9);
      [196, 294, 392].forEach((f) => this.tone('triangle', f, f, 0.05, 0.6, 2.2, 0.5));
    } else if (family === 'crusher') {
      this.tone('triangle', 130, 24, 0.75, 0.005, 1.1);
      this.air(420, 90, 0.42, 0.01, 1.3);
      for (let i = 0; i < 5; i++) this.air(1900 - i * 210, 500, 0.09, 0.004, 0.12, 0.35 + i * 0.13);
    } else if (family === 'polearm') {
      this.air(900, 3800, 0.22, 0.09, 0.4);
      [1180, 1905].forEach((f, i) => this.tone('sine', f, f * 0.98, 0.13 / (i + 1), 0.004, 1.1));
      this.tone('sine', 82, 36, 0.42, 0.01, 0.8, 1.4);
    } else {
      this.tone('triangle', 330, 318, 0.2, 0.004, 0.35);
      [220, 331, 552].forEach((f, i) => this.tone('sine', f, f * 0.995, 0.15 / (i + 1), 0.05, 2.6, 0.12));
    }
  }

  /** Energy drawing in during the opening beat of an ultimate, on top of the chord. */
  public playUltimateCharge(): void {
    if (!this.ready()) return;
    this.air(180, 1500, 0.13, 0.4, 0.62);
    this.tone('sine', 48, 118, 0.26, 0.42, 0.6);
  }

  public playGong(victory = true): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const base = victory ? 146.83 : 98;
    const partials = [1, 1.5, 2.02, 2.71];
    partials.forEach((mul, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(base * mul, now);
      osc.frequency.exponentialRampToValueAtTime(base * mul * 0.985, now + 1.8);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.22 / (idx + 1), now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 1.9);
      osc.connect(g).connect(this.masterGain);
      this.autoDisconnect(osc, [g]);
      osc.start(now);
      osc.stop(now + 2.0);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
