import * as THREE from 'three';
import { AiDifficulty, AttackDef, AttackKind, DummyBehaviour, TrainingHudState } from '../types';
import { FighterInput, emptyInput } from '../input';
import { Fighter } from '../entities/player';
import { computeEnemyAiInput } from '../entities/enemy';
import { PERFECT_PARRY_TIME } from '../combat/block';
import { FLASH } from '../combat/movement';
import { getTrait } from '../combat/traits';
import { getAttackDef } from '../weapons/attacks';

export const DUMMY_BEHAVIOURS: DummyBehaviour[] = ['stand', 'guard', 'attack', 'sweep', 'cpu'];

const REFILL_DELAY = 1.5;
const SWING_PERIOD = 2.2;
/** Lead time the warning over the dummy's head gives before a swing starts. */
const CUE_LEAD = 0.6;
/** Pause after the dummy or the player gets up, or after closing the distance. */
const REGROUP = 1.0;
const EARLY_LIMIT = 0.8;
const LATE_LIMIT = 0.45;

const _fwd = new THREE.Vector3();

type Button = 'light' | 'heavy';

/** Which combo step and button lead to each ground attack. */
const ROUTES: Partial<Record<AttackKind, { step: number; button: Button }>> = {
  light1: { step: 0, button: 'light' },
  heavy1: { step: 0, button: 'heavy' },
  light2: { step: 1, button: 'light' },
  rising_fang: { step: 1, button: 'heavy' },
  light3: { step: 2, button: 'light' },
  meteor_breaker: { step: 2, button: 'heavy' },
};

function findSweep(dummy: Fighter): AttackDef | null {
  for (const kind of Object.keys(ROUTES) as AttackKind[]) {
    const def = getAttackDef(dummy.fighterClass, kind);
    if (def.isLow) return def;
  }
  return null;
}

export interface SwingCue {
  label: string;
  color: number;
}

/** Practice partner, refills and read-outs for training mode. P1 is the student, P2 the dummy. */
export class TrainingSession {
  public behaviour: DummyBehaviour = 'stand';
  public fullUltimate = false;
  /** Set for one step when the dummy announces a swing; the engine shows it and clears it. */
  public cue: SwingCue | null = null;

  private swingTimer = SWING_PERIOD;
  private nextHeavy = false;
  private cued = false;

  private sinceHit = 0;
  private refillPending = false;
  private prevDamage: [number, number] = [0, 0];
  private prevHp: [number, number] = [0, 0];

  private lastDamage = 0;
  private lastMove = '';
  private comboHits = 0;
  private comboDamage = 0;
  private comboLive = false;

  private parry: TrainingHudState['parry'] = null;
  private prevParryPressed = false;
  private prevDidHit = false;
  private prevParries = 0;
  private pressAge = 99;
  private contactAge = 99;
  private parryWindow = 0.38;

  /** Call after the fighters are put back in their corners. */
  public reset(f0: Fighter, f1: Fighter): void {
    this.restartRhythm();
    this.cue = null;
    this.sinceHit = 0;
    this.refillPending = false;
    this.lastDamage = 0;
    this.lastMove = '';
    this.comboHits = 0;
    this.comboDamage = 0;
    this.comboLive = false;
    this.parry = null;
    this.prevParryPressed = false;
    this.prevDidHit = false;
    this.pressAge = 99;
    this.contactAge = 99;
    this.track(f0, f1);
  }

  public setBehaviour(b: DummyBehaviour): void {
    this.behaviour = b;
    this.parry = null;
    this.restartRhythm();
  }

  private restartRhythm(): void {
    this.swingTimer = SWING_PERIOD;
    this.nextHeavy = false;
    this.cued = false;
  }

  public dummyInput(
    dummy: Fighter,
    player: Fighter,
    camera: THREE.Camera,
    difficulty: AiDifficulty,
    dt: number
  ): FighterInput {
    if (this.behaviour === 'cpu') return computeEnemyAiInput(dummy, player, camera, difficulty, true, dt);

    const out = emptyInput();
    if (this.behaviour === 'guard') out.guardHeld = true;
    if (this.behaviour !== 'attack' && this.behaviour !== 'sweep') return out;

    // The drill must not stop because the dummy ran out of breath
    dummy.stamina = Math.max(dummy.stamina, 60);

    const next = this.nextSwing(dummy);
    const dx = player.x - dummy.x;
    const dz = player.z - dummy.z;
    const dist = Math.hypot(dx, dz) || 1;
    const inReach = dist < Math.max(2.1, next.def.range * 0.82);
    const busy =
      dummy.attack !== null ||
      dummy.staggerTimer > 0 ||
      dummy.recoverTimer > 0 ||
      dummy.ragdollTimer > 0 ||
      dummy.exhaustedTimer > 0 ||
      dummy.throwState !== null ||
      player.staggerTimer > 0 ||
      player.ragdollTimer > 0;

    if (!busy && dist > Math.max(1.8, next.def.range * 0.7)) {
      camera.getWorldDirection(_fwd);
      const len = Math.hypot(_fwd.x, _fwd.z) || 1;
      const fx = _fwd.x / len;
      const fz = _fwd.z / len;
      out.moveX = (-dx * fz + dz * fx) / dist;
      out.moveY = (dx * fx + dz * fz) / dist;
    }

    this.swingTimer -= dt;
    // Once announced, a swing comes on time even if the player steps back
    if (busy ? this.swingTimer < REGROUP : !this.cued && !inReach && this.swingTimer < CUE_LEAD) {
      this.swingTimer = busy ? REGROUP : CUE_LEAD;
      this.cued = false;
    }
    if (!busy && inReach && !this.cued && this.swingTimer <= CUE_LEAD) {
      this.cued = true;
      this.cue = { label: next.label, color: next.route.button === 'heavy' ? 0xf59e0b : 0x93c5fd };
    }
    if (this.cued && this.swingTimer <= 0) {
      dummy.comboStep = next.route.step;
      dummy.comboChainTimer = next.route.step > 0 ? 0.5 : 0;
      dummy.postDodgeWindow = 0;
      if (next.route.button === 'heavy') out.heavyPressed = true;
      else out.lightPressed = true;
      this.swingTimer = SWING_PERIOD;
      this.cued = false;
      this.nextHeavy = !this.nextHeavy;
    }
    return out;
  }

  private nextSwing(dummy: Fighter): { label: string; def: AttackDef; route: { step: number; button: Button } } {
    if (this.behaviour === 'sweep') {
      const low = findSweep(dummy);
      if (low) return { label: 'SWEEP', def: low, route: ROUTES[low.id]! };
    }
    const kind: AttackKind = this.nextHeavy ? 'heavy1' : 'light1';
    return {
      label: this.nextHeavy ? 'HEAVY' : 'LIGHT',
      def: getAttackDef(dummy.fighterClass, kind),
      route: ROUTES[kind]!,
    };
  }

  /** Runs after hits are resolved, on every step of a training fight. */
  public update(player: Fighter, dummy: Fighter, playerInput: FighterInput, dt: number): void {
    this.trackParry(player, dummy, playerInput, dt);

    const dealt = player.totalDamageDealt - this.prevDamage[0];
    if (dealt > 0) {
      if (!this.comboLive) {
        this.comboHits = 0;
        this.comboDamage = 0;
      }
      this.comboLive = true;
      this.comboHits++;
      this.comboDamage += dealt;
      this.lastDamage = dealt;
      this.lastMove = player.throwState ? 'Throw' : player.lastMoveName;
    }
    if (player.comboCount === 0) this.comboLive = false;

    this.sinceHit += dt;
    const taken = dummy.totalDamageDealt - this.prevDamage[1];
    if (dealt > 0 || taken > 0 || player.hp < this.prevHp[0] || dummy.hp < this.prevHp[1] || this.contactAge === 0) {
      this.sinceHit = 0;
      this.refillPending = true;
    }
    const settled = [player, dummy].every((f) => f.staggerTimer <= 0 && f.ragdollTimer <= 0 && !f.throwState);
    for (const f of [player, dummy]) {
      if (this.refillPending && this.sinceHit >= REFILL_DELAY && settled) {
        f.hp = f.maxHp;
        f.stamina = f.maxStamina;
        f.flashCharges = FLASH.charges;
        f.flashTimer = 0;
        f.posture = f.maxPosture;
        f.exhaustedTimer = 0;
      }
    }
    if (this.sinceHit >= REFILL_DELAY && settled) this.refillPending = false;

    if (this.fullUltimate) player.focus = player.maxFocus;
    if (this.behaviour !== 'cpu') dummy.focus = 0;
    this.track(player, dummy);
  }

  private track(player: Fighter, dummy: Fighter): void {
    this.prevDamage = [player.totalDamageDealt, dummy.totalDamageDealt];
    this.prevHp = [player.hp, dummy.hp];
    this.prevDidHit = dummy.didHitThisSwing;
    this.prevParries = player.totalParries;
  }

  private trackParry(player: Fighter, dummy: Fighter, inp: FighterInput, dt: number): void {
    this.pressAge += dt;
    this.contactAge += dt;
    const pressed = inp.parryPressed && !this.prevParryPressed;
    this.prevParryPressed = inp.parryPressed;
    if (pressed) this.pressAge = 0;
    if (player.parryAge < 0.03 && player.parryWindow > 0) this.parryWindow = player.parryWindow + player.parryAge;

    const contact = dummy.didHitThisSwing && !this.prevDidHit && !player.airborne;
    if (contact) {
      this.contactAge = 0;
      const landed = player.parryLandedThisWindow && player.parryAge < 0.6 && dummy.attack === null;
      if (landed) {
        const perfect = player.totalParries > this.prevParries;
        this.parry = { verdict: perfect ? 'perfect' : 'deflect', ms: -Math.round(player.parryAge * 1000) };
        this.contactAge = 99;
      } else if (this.pressAge < EARLY_LIMIT) {
        // A press that never started a parry stance was swallowed by the cooldown
        const triggered = Math.abs(player.parryAge - this.pressAge) < 0.05;
        this.parry = { verdict: triggered ? 'early' : 'not_ready', ms: -Math.round(this.pressAge * 1000) };
      }
    } else if (pressed && this.contactAge < LATE_LIMIT && this.pressAge === 0) {
      this.parry = { verdict: 'late', ms: Math.round(this.contactAge * 1000) };
      this.contactAge = 99;
    }
  }

  public hud(player: Fighter, dummy: Fighter): TrainingHudState {
    const swinging = this.behaviour === 'attack' || this.behaviour === 'sweep';
    return {
      dummy: this.behaviour,
      fullUltimate: this.fullUltimate,
      lastDamage: this.lastDamage,
      lastMove: this.lastMove,
      comboHits: this.comboHits,
      comboDamage: this.comboDamage,
      sweepMove: findSweep(dummy)?.name ?? null,
      nextSwing: swinging
        ? { label: this.nextSwing(dummy).label, ratio: THREE.MathUtils.clamp(1 - this.swingTimer / SWING_PERIOD, 0, 1) }
        : null,
      parry: this.parry,
      perfectMs: Math.round((PERFECT_PARRY_TIME + (getTrait(player.fighterClass).parryBonus ?? 0)) * 1000),
      parryWindowMs: Math.round(this.parryWindow * 1000),
    };
  }
}
