import type { GamePhase, StageId } from '../types';

/** Kevin MacLeod, CC BY 4.0; the titles are in public/assets/CREDITS.md. */
const TRACKS: Record<'menu' | StageId, string> = {
  menu: '/assets/audio/music/menu.mp3',
  courtyard: '/assets/audio/music/courtyard.mp3',
  dusk: '/assets/audio/music/dusk.mp3',
  dawn: '/assets/audio/music/dawn.mp3',
  sky: '/assets/audio/music/sky.mp3',
  ocean: '/assets/audio/music/ocean.mp3',
};
type TrackId = keyof typeof TRACKS;

/** Loudness against the sound effects: they stay in front during a fight. */
const LEVEL = { menu: 0.42, fight: 0.3, paused: 0.1 } as const;
/** Seconds of the fade between two tracks. */
const FADE = 1.4;
/** Seconds before a start the browser refused is tried again. */
const RETRY = 2;

interface Deck {
  element: HTMLAudioElement;
  gain: GainNode;
  track: TrackId | null;
  /** When it may stop after fading out, in seconds of the audio clock; 0 = it is the one playing. */
  stopAt: number;
}

/** Background music: one looping track for the menu and one for each stage, streamed and faded into each other. */
export class Music {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  /** Two players take turns: one fades in while the other fades out. The first in the list is the one being heard. */
  private decks: Deck[] = [];
  private level = 0;
  private retryAt = 0;

  /** To be called while handling a click or a key press: that is what allows the players to make sound later on. */
  public attach(ctx: AudioContext, muted: boolean): void {
    if (this.ctx) return;
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = muted ? 0 : 1;
    this.out.connect(ctx.destination);
    this.decks = [0, 1].map(() => {
      const element = new Audio(TRACKS.menu);
      element.loop = true;
      element.load();
      const gain = ctx.createGain();
      gain.gain.value = 0;
      ctx.createMediaElementSource(element).connect(gain).connect(this.out!);
      return { element, gain, track: null, stopAt: 0 };
    });
  }

  public setMuted(mute: boolean): void {
    if (this.ctx && this.out) this.out.gain.setTargetAtTime(mute ? 0 : 1, this.ctx.currentTime, 0.05);
  }

  /** Called every frame; keeps the music in step with what is on screen. */
  public follow(phase: GamePhase, stage: StageId): void {
    const { ctx } = this;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const track: TrackId = phase === 'home' ? 'menu' : stage;
    const level = phase === 'home' ? LEVEL.menu : phase === 'paused' ? LEVEL.paused : LEVEL.fight;

    if (track !== this.decks[0].track) {
      const [old, next] = this.decks;
      this.decks = [next, old];
      this.fade(old, 0, FADE);
      old.stopAt = now + FADE + 0.2;
      if (next.track !== track) {
        next.track = track;
        next.element.src = TRACKS[track];
      }
      next.stopAt = 0;
      this.fade(next, level, FADE);
      this.level = level;
      this.retryAt = 0;
    } else if (level !== this.level) {
      this.level = level;
      this.fade(this.decks[0], level, 0.5);
    }

    const [{ element }, other] = this.decks;
    if (element.paused && now >= this.retryAt) {
      this.retryAt = now + RETRY;
      element.play().catch(() => {});
    }
    if (other.stopAt && now > other.stopAt && !other.element.paused) other.element.pause();
  }

  private fade({ gain: { gain } }: Deck, to: number, seconds: number): void {
    const now = this.ctx!.currentTime;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(to, now + seconds);
  }

  public dispose(): void {
    for (const { element } of this.decks) {
      element.pause();
      element.removeAttribute('src');
      element.load();
    }
    this.decks = [];
    this.ctx = null;
  }
}
