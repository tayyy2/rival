export class CombatAudio {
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
      this.masterGain.connect(this.ctx.destination);
      this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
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

  public playParry(): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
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

  public playBlock(): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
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
