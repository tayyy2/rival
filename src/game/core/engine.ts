import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AiDifficulty,
  AttackKind,
  CameraStyle,
  ComboRank,
  DummyBehaviour,
  FIGHTER_PROFILES,
  FighterClass,
  FighterHudState,
  FloatingCallout,
  GameMode,
  GamePhase,
  HudSnapshot,
  InputBinding,
  MatchStats,
  StageId,
} from '../types';
import { BLOCK_HIT_TIME, react, reactToStrike, reactionProgress, tryGetUp } from '../combat/reaction';
import { ArenaTextures, createArenaTextures } from '../rendering/textures';
import { ArenaBuild, buildArena } from '../maps/arena';
import { drawUnseen, unless, uploadTextures } from '../rendering/warmUp';
import { CinematicPipeline } from '../rendering/cinematicPipeline';
import { StageEnvironment } from '../rendering/stageEnvironment';
import { BONE } from '../physics/ragdoll';
import { strikingNode } from '../physics/weaponContact';
import {
  checkSimultaneousClash,
  checkWeaponHitArc,
  isHeightReachable,
  resolveArenaObstacles,
  separateFighters,
} from '../physics/collision';
import { writeMartialPose } from '../animation/poses';
import { CombatAudio } from '../audio/combatAudio';
import { CombatEffects } from '../rendering/effects';
import { UltimateVfxSystem } from '../rendering/ultimateVfx';
import { onWater, Wading } from '../rendering/waterSurface';
import { FistFire } from '../rendering/fistFire';
import { showBlink } from '../rendering/blinkShow';
import { blinkTravel } from '../animation/blinks';
import { CinematicDirector, FINISHER_CAPTIONS, SlowMotionSmoother } from '../rendering/finisher';
import { FighterInput, LocalInputRouter } from '../input';
import { Fighter, createFighter, resetFighterForRound } from '../entities/player';
import { computeEnemyAiInput } from '../entities/enemy';
import { StaminaCallbacks, spendStamina, tickStaminaAndPosture } from '../combat/stamina';
import {
  CHARGE, TRACKING, canFeintCancel, comboHitstun, contactTime, executeFeint, heavyFor, initiateAttack, releaseCharge, startCharge, updateWhiffState,
} from '../combat/attack';
import {
  PERFECT_PARRY_TIME,
  applyDeflection,
  applySuccessfulParry,
  isParryCommitted,
  resolveGuardBlock,
  tickParryState,
  tryTriggerParry,
} from '../combat/block';
import {
  SPRINT,
  tickSprint,
  BLINK,
  JUMP,
  groundFighter,
  isFacing,
  FLASH,
  canFlash,
  startBlink,
  startFlash,
  tickFlashCharges,
  startJump,
  canJump,
  tickAirborne,
  tickBlinkCharges,
  wantsBlink,
} from '../combat/movement';
import { ULTIMATE_MOTIONS, checkUltimateHit, followRise, markUltimate, runSpeed, trackUltimate, ultimateDrag, wheelRound } from '../combat/ultimates';
import { DAMAGE_SCALE, applyBladeClash, calculateHitDamage } from '../combat/damage';
import { AWAKEN, FORMS, FORM_BLURB, buffOf, canAwaken, formGlow, isAwake, startAwaken, tickAwaken } from '../combat/awaken';
import { addFocus } from '../combat/focus';
import { setAblaze, tickAblaze } from '../combat/fire';
import { THROW, clearGrapple, startThrow, tickThrow } from '../combat/grapple';
import { comboTempo, getTrait } from '../combat/traits';
import { getWeaponSpec } from '../weapons/definitions';
import { GameLoop } from './gameLoop';
import { DUMMY_BEHAVIOURS, TrainingSession } from './training';

/** A clean hit ends a jump: from here the ragdoll falls on its own. */
function groundFighterBody(f: Fighter): void {
  f.vy = Math.min(f.vy, 0);
  f.airAttackUsed = true;
}

const _proj = new THREE.Vector3();
const _move = new THREE.Vector2();
/** Metres between weapon and body that still look like a touch. */
const CONTACT_GAP = 0.1;
/** Character select: camera distance, half the gap between the fighters, and how far they turn to each other. */
const MENU = { distance: 6.2, apart: 1.45, turn: 0.45 } as const;
/** Seconds a wound keeps bleeding. */
const BLEED_TIME = 3;
/** Chips of hot metal, for every hit, block and parry. */
const STEEL_SPARK = 0xffc583;
const BLOOD = 0x5a0a0c;
/** Speed left with a hurt leg. */
const HOBBLED = 0.67;
/** Broken ground left by the heavy swings of the smith. */
const GROUND_MARK = 0xd8c4a0;
const RUBBLE = { life: 2.6, radius: 1.25, max: 4 } as const;
const _camDesired = new THREE.Vector3();
const _camLook = new THREE.Vector3();

function shortestAngle(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function getComboRank(hits: number): ComboRank {
  if (hits >= 18) return 'SSS';
  if (hits >= 13) return 'SS';
  if (hits >= 9) return 'S';
  if (hits >= 6) return 'A';
  if (hits >= 4) return 'B';
  if (hits >= 2) return 'C';
  return 'D';
}

interface InternalCallout {
  id: number;
  text: string;
  sub?: string;
  wx: number;
  wy: number;
  wz: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  scale: number;
}

/** Longer lens than a typical game camera: fighters fill more of the frame and look less distorted. */
const BASE_FOV = 42;
// Radians per second; faster turns make people motion sick
const DUEL_TURN_MAX = 0.55;
const CHASE_TURN_MAX = 1.1;
const HITSTOP_RATE = 1.1;
const SHAKE_SCALE = 0.05;
const FOV_PUNCH_SCALE = 0.22;

/** Seconds before contact at which the sound of a swing is started. */
const SWING_LEAD = 0.16;

export class StrikeboundEngine {
  private container: HTMLElement;
  private onHud: (snap: HudSnapshot) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private environment: StageEnvironment;
  private pipeline: CinematicPipeline | null = null; // Null on software WebGL, which renders directly
  private textures: ArenaTextures;
  private arena: ArenaBuild;
  private effects: CombatEffects;
  private readonly fistFire = new FistFire();
  private ultimateVfx: UltimateVfxSystem;
  private director: CinematicDirector;
  private readonly smoother = new SlowMotionSmoother();
  private audio = new CombatAudio();
  /** Whether the current swing of each fighter has been heard. */
  private readonly wading = new Wading();
  private readonly swingHeard: [boolean, boolean] = [true, true];
  private readonly stamped: [boolean, boolean] = [true, true];
  private input = new LocalInputRouter();
  private loop: GameLoop;

  private simTime = 0;
  private physicsAcc = 0;
  private hudTimer = 0;
  private nextCalloutId = 1;

  // Match Config
  private phase: GamePhase = 'home';
  private mode: GameMode = 'local';
  private difficulty: AiDifficulty = 'master';
  private cameraStyle: CameraStyle = 'duel';
  private stage: StageId = 'courtyard';
  private p1Class: FighterClass = 'ronin';
  private p2Class: FighterClass = 'vanguard';
  private p1Binding: InputBinding = 'kbm';
  private p2Binding: InputBinding = 'arrows';
  private roundsToWin = 2;
  private training = new TrainingSession();
  /** Pads connected when the bindings were last handed out. */
  private assignedPads = 0;
  private lastDevice: 'kbm' | 'pad0' | 'pad1' = 'kbm';

  // Round State
  private roundNumber = 1;
  private phaseTimer = 0;
  private timeScale = 1.0;
  private hitstopTimer = 0;
  private shakeMag = 0;
  private readonly rubble: { owner: number; x: number; z: number; life: number; damage: number }[] = [];
  private fovPunch = 0;
  private currentFov = BASE_FOV;
  private bannerText = '';
  private bannerSub = '';
  private bannerTimer = 0;
  private bannerDuration = 2.0;
  private matchWinner: 0 | 1 | 'draw' = 'draw';

  // Camera state
  private duelCamSide = 0;
  private duelCamTurn = 0;
  private duelCamDist = 8;
  private readonly camFocus = new THREE.Vector3(0, 1.3, 0);
  private chaseYaw = Math.PI * 0.5;
  private chasePitch = 0.24;

  // Fighters & VFX
  private fighters: [Fighter, Fighter];
  private callouts: InternalCallout[] = [];
  private readonly staminaCallbacks: StaminaCallbacks;

  private onResizeBound: () => void;
  private readonly wakeAudio = () => this.audio.unlock();
  private onContextLostBound: (e: Event) => void;

  private readonly COMBO_WINDOW = 3.5;

  constructor(container: HTMLElement, onHud: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHud = onHud;

    this.staminaCallbacks = {
      onExhausted: (f) => {
        if (f.binding !== 'cpu') this.audio.playExhausted();
      },
      onLowStaminaCallout: (f) => {
        this.addCallout(f.x, 2.25 * f.scale, f.z, 'LOW STAMINA', '#f59e0b', 0.82);
      },
    };

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: false, // The cinematic pipeline multisamples its own HDR target
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );

    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8fa3b5);
    this.scene.fog = new THREE.FogExp2(0x8fa3b5, 0.003);

    // As small as the light of the stages, so that both fit the same shaders
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04, 0.1, 100, { size: 64 }).texture;
    this.scene.environmentIntensity = 0.9;
    pmrem.dispose();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(BASE_FOV, w / Math.max(1, h), 0.15, 340);
    this.camera.position.set(0, 1.75, MENU.distance); // Start on the menu view instead of flying out of the arena centre

    this.hemiLight = new THREE.HemisphereLight(0xdfeaf5, 0x8a8070, 0.6);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0dc, 4);
    this.sunLight.position.set(19, 29, 15);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 62;
    this.sunLight.shadow.camera.left = -15.5;
    this.sunLight.shadow.camera.right = 15.5;
    this.sunLight.shadow.camera.top = 15.5;
    this.sunLight.shadow.camera.bottom = -15.5;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.02;
    this.sunLight.shadow.radius = 2;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0xdcebff, 0.5);
    this.rimLight.position.set(-18, 12, 20);
    this.scene.add(this.rimLight);

    this.environment = new StageEnvironment(this.renderer, this.scene, {
      sun: this.sunLight,
      hemi: this.hemiLight,
      rim: this.rimLight,
    });
    void this.environment.setStage(this.stage);
    if (!this.isSoftwareGl) this.pipeline = new CinematicPipeline(this.renderer, w, h);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createArenaTextures(maxAniso);
    this.arena = buildArena(this.textures, this.stage);
    this.scene.add(this.arena.group);

    this.effects = new CombatEffects();
    this.scene.add(this.effects.group, this.fistFire.mesh);
    this.ultimateVfx = new UltimateVfxSystem(this.effects);
    this.scene.add(this.ultimateVfx.group);
    this.director = new CinematicDirector(this.effects, this.ultimateVfx, this.audio, this.arena.pillars);

    this.fighters = [
      this.spawnFighter(0, this.p1Class, this.p1Binding),
      this.spawnFighter(1, this.p2Class, this.p2Binding),
    ];
    this.positionFightersForRound();
    this.environment.onReady = () => void this.prepareAhead(() => this.warmEffects());

    this.input.attach(this.renderer.domElement);
    this.input.onPadCountChange = () => this.refreshPadAssignment();
    this.autoAssignBindings();

    this.pipeline?.compile(this.scene, this.camera);

    this.onResizeBound = this.handleResize.bind(this);
    this.onContextLostBound = (e: Event) => e.preventDefault();
    window.addEventListener('resize', this.onResizeBound);
    // Browsers only allow sound after a touch, so the menu music starts with the first one
    for (const e of ['pointerdown', 'keydown']) window.addEventListener(e, this.wakeAudio);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);

    this.loop = new GameLoop(
      this.isSoftwareGl,
      {
        onFrame: (rawDt) => this.onFrame(rawDt),
        getGlContext: () => this.renderer.getContext() as WebGL2RenderingContext,
      },
      0.033
    );

    this.pushHud();
    this.loop.start();
  }

  /** Models still on show while the newly chosen fighter gets ready. */
  private readonly outgoing: [Fighter['rig'] | null, Fighter['rig'] | null] = [null, null];
  private isDisposed = false;

  private spawnFighter(slot: 0 | 1, cls: FighterClass, binding: InputBinding): Fighter {
    const f = createFighter(slot, cls, binding, this.mode, this.textures);
    this.scene.add(f.rig.group);
    this.scene.add(f.rig.trailGroup);
    if (f.rig.scarfMesh) this.scene.add(f.rig.scarfMesh);
    f.rig.group.visible = false;
    void this.prepareAhead(() => this.revealFighter(f));
    return f;
  }

  /** Work that must reach the graphics card before a fight; the round intro waits for it, but never longer than this. */
  private preparing = 0;
  private static readonly LONGEST_WAIT = 6;

  private async prepareAhead(work: () => Promise<void>): Promise<void> {
    this.preparing++;
    try {
      await work();
    } finally {
      this.preparing--;
    }
  }

  /** Shows a new fighter once everything about it is on the graphics card; until then the one before it stays in view. */
  private async revealFighter(f: Fighter): Promise<void> {
    const { rig, id } = f;
    const gone = () => this.isDisposed || this.fighters[id] !== f;
    let show = () => {};
    try {
      await rig.ready;
      if (gone()) return;
      const stop = () => gone() || this.phase === 'fighting';
      if (this.pipeline && !stop()) {
        await uploadTextures(this.renderer, rig.modelParts, stop);
        if (!stop()) await unless(stop, this.pipeline.prepare(rig.modelParts, this.scene, this.camera));
        if (!stop()) show = await drawUnseen(f.fighterClass, rig.group, rig.modelParts, stop);
      }
    } catch (e) {
      console.warn('Fighter could not be prepared ahead of time', e);
    }
    show();
    if (gone()) return;
    this.dropOutgoing(id);
    rig.group.visible = rig.shown = true;
  }

  private removeRig(rig: Fighter['rig']): void {
    this.scene.remove(rig.group);
    this.scene.remove(rig.trailGroup);
    if (rig.scarfMesh) this.scene.remove(rig.scarfMesh);
    rig.dispose();
  }

  private dropOutgoing(slot: 0 | 1): void {
    const rig = this.outgoing[slot];
    this.outgoing[slot] = null;
    if (rig) this.removeRig(rig);
  }

  private rebuildFighterRig(slot: 0 | 1, newClass: FighterClass): void {
    const old = this.fighters[slot];
    const { roundsWon, binding, x, z, yaw } = old;

    if (old.rig.shown) this.outgoing[slot] = old.rig;
    else this.removeRig(old.rig); // Passed over before it was ever shown

    const fresh = this.spawnFighter(slot, newClass, binding);
    fresh.roundsWon = roundsWon;
    fresh.x = x;
    fresh.z = z;
    fresh.yaw = yaw;
    fresh.ragdoll.resetAt(x, 0, z);
    this.fighters[slot] = fresh;
  }

  /** With keepChoice, devices the players picked themselves stay as long as they are still connected. */
  private autoAssignBindings(keepChoice = false): void {
    const pads = this.input.refreshGamepadCount();
    this.assignedPads = pads;
    const connected = (b: InputBinding) => b === 'kbm' || b === 'arrows' || (b === 'pad0' ? pads >= 1 : b === 'pad1' && pads >= 2);
    if (this.mode !== 'local') {
      if (this.p1Binding === 'arrows' || !connected(this.p1Binding)) {
        this.p1Binding = pads >= 1 ? 'pad0' : 'kbm';
      }
      this.p2Binding = 'cpu';
    } else if (keepChoice && connected(this.p1Binding) && connected(this.p2Binding) && this.p1Binding !== this.p2Binding) {
      // Nothing to repair
    } else if (pads >= 2) {
      this.p1Binding = 'pad0';
      this.p2Binding = 'pad1';
    } else if (pads === 1) {
      this.p1Binding = 'kbm';
      this.p2Binding = 'pad0';
    } else {
      this.p1Binding = 'kbm';
      this.p2Binding = 'arrows';
    }
    this.fighters[0].binding = this.p1Binding;
    this.fighters[1].binding = this.p2Binding;
    this.fighters[1].label = this.mode === 'cpu' ? 'CPU' : this.mode === 'training' ? 'DUMMY' : 'P2';
  }

  private refreshPadAssignment(): void {
    if (this.phase !== 'home' || this.input.gamepadCount === this.assignedPads) return;
    this.autoAssignBindings();
    this.pushHud();
  }

  /** Someone used this device on the home screen: when only P1 is a person, P1 plays with it. */
  public useDevice(device: 'kbm' | 'pad0' | 'pad1'): void {
    this.lastDevice = device;
    if (this.phase !== 'home' || this.mode === 'local' || this.p1Binding === device) return;
    this.p1Binding = device;
    this.fighters[0].binding = device;
    this.pushHud();
  }

  // Public Configuration Methods for Home Page
  public setMode(mode: GameMode): void {
    this.mode = mode;
    if (mode === 'local') this.cameraStyle = 'duel';
    else this.p1Binding = this.lastDevice;
    this.autoAssignBindings();
    this.pushHud();
  }

  public setDifficulty(diff: AiDifficulty): void {
    this.difficulty = diff;
    this.pushHud();
  }

  public setCameraStyle(style: CameraStyle): void {
    this.cameraStyle = this.mode === 'local' ? 'duel' : style;
    this.pushHud();
  }

  public setFighterClass(slot: 0 | 1, cls: FighterClass): void {
    this.audio.unlock();
    if (slot === 0) this.p1Class = cls;
    else this.p2Class = cls;
    this.rebuildFighterRig(slot, cls);
    this.audio.playWhoosh(false, slot === 0 ? 1.0 : 1.15);
    this.effects.spawnRing(
      this.fighters[slot].x,
      0.08,
      this.fighters[slot].z,
      slot === 0 ? 0x2de1c2 : 0xf05d4f,
      0.3,
      1.8,
      0.4
    );
    this.pushHud();
  }

  public cycleBinding(slot: 0 | 1): void {
    const pads = this.input.refreshGamepadCount();
    const options: InputBinding[] = ['kbm'];
    if (this.mode === 'local') options.push('arrows');
    if (pads >= 1) options.push('pad0');
    if (pads >= 2) options.push('pad1');

    if (this.mode !== 'local' && slot === 1) return;
    const cur = slot === 0 ? this.p1Binding : this.p2Binding;
    const next = options[(options.indexOf(cur) + 1) % options.length];
    if (slot === 0) {
      this.p1Binding = next;
      this.fighters[0].binding = next;
      if (this.mode === 'local' && this.p2Binding === next) {
        const other = options.find((o) => o !== next) || 'arrows';
        this.p2Binding = other;
        this.fighters[1].binding = other;
      }
    } else {
      this.p2Binding = next;
      this.fighters[1].binding = next;
      if (this.p1Binding === next) {
        const other = options.find((o) => o !== next) || 'kbm';
        this.p1Binding = other;
        this.fighters[0].binding = other;
      }
    }
    this.pushHud();
  }

  public setStage(stageId: StageId): void {
    this.stage = stageId;
    void this.environment.setStage(stageId);
    this.pushHud();
  }

  private positionFightersForRound(): void {
    this.stopCinematics();
    resetFighterForRound(this.fighters[0], -3.6, Math.PI * 0.5);
    resetFighterForRound(this.fighters[1], 3.6, -Math.PI * 0.5);
    this.duelCamSide = 0;
    this.duelCamTurn = 0;
    this.chaseYaw = -Math.PI * 0.5;
    this.callouts = [];
  }

  public startMatch(): void {
    this.audio.unlock();
    this.autoAssignBindings(true);
    this.roundNumber = 1;
    for (const f of this.fighters) {
      f.roundsWon = 0;
      f.focus = 0;
      f.totalDamageDealt = 0;
      f.totalParries = 0;
      f.maxCombo = 0;
    }
    this.matchWinner = 'draw';
    this.startRound();
  }

  private startRound(): void {
    this.dropOutgoing(0);
    this.dropOutgoing(1);
    this.rubble.length = 0;
    this.positionFightersForRound();
    this.timeScale = 1.0;
    this.hitstopTimer = 0;
    this.phase = 'round_intro';
    this.phaseTimer = 1.65;
    this.input.clearAll();
    this.input.setMode(true, this.mode === 'local', this.cameraStyle === 'chase');

    const title =
      this.fighters[0].roundsWon === 1 && this.fighters[1].roundsWon === 1
        ? 'Final Round'
        : `Round ${this.roundNumber}`;
    if (this.mode === 'training') {
      this.phaseTimer = 0.8;
      this.training.reset(this.fighters[0], this.fighters[1]);
      this.showBanner('Training', '', 0.8);
    } else {
      this.showBanner(title, 'Ready', 1.55);
    }
    this.audio.playGong(true);
    this.pushHud();
  }

  public returnHome(): void {
    this.phase = 'home';
    this.timeScale = 1.0;
    this.hitstopTimer = 0;
    this.fighters[0].roundsWon = 0;
    this.fighters[1].roundsWon = 0;
    this.positionFightersForRound();
    this.input.setMode(false, false, false);
    this.refreshPadAssignment();
    this.pushHud();
  }

  public setDummy(behaviour: DummyBehaviour): void {
    this.training.setBehaviour(behaviour);
    this.pushHud();
  }

  public cycleDummy(): void {
    const i = DUMMY_BEHAVIOURS.indexOf(this.training.behaviour);
    this.setDummy(DUMMY_BEHAVIOURS[(i + 1) % DUMMY_BEHAVIOURS.length]);
  }

  public toggleFullUltimate(): void {
    this.training.fullUltimate = !this.training.fullUltimate;
    this.pushHud();
  }

  public resetTraining(): void {
    if (this.mode !== 'training' || (this.phase !== 'fighting' && this.phase !== 'paused')) return;
    this.positionFightersForRound();
    this.training.reset(this.fighters[0], this.fighters[1]);
    this.input.clearAll();
    this.pushHud();
  }

  private updateTraining(playerInput: FighterInput, dt: number): void {
    const [player, dummy] = this.fighters;
    this.training.update(player, dummy, playerInput, dt);
    const cue = this.training.cue;
    if (!cue) return;
    this.training.cue = null;
    const y = 2.45 * dummy.scale;
    this.addCallout(dummy.x, y, dummy.z, cue.label, `#${cue.color.toString(16)}`, 1.15);
    this.effects.spawnRing(dummy.x, 0.12, dummy.z, cue.color, 0.4, 2.0, 0.5);
  }

  public togglePause(): void {
    if (this.phase === 'fighting') {
      this.phase = 'paused';
      this.input.setMode(false, false, false);
      this.pushHud();
    } else if (this.phase === 'paused') {
      this.phase = 'fighting';
      this.input.swallowHeld();
      this.input.setMode(true, this.mode === 'local', this.cameraStyle === 'chase');
      this.pushHud();
    }
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.muted);
    this.pushHud();
  }

  public requestPointerLock(): void {
    this.audio.unlock();
    this.input.requestPointerLockSafe();
  }

  private showBanner(text: string, sub: string, duration: number): void {
    this.bannerText = text;
    this.bannerSub = sub;
    this.bannerDuration = duration;
    this.bannerTimer = duration;
  }

  private addCallout(
    wx: number,
    wy: number,
    wz: number,
    text: string,
    color: string,
    scale = 1,
    sub?: string
  ): void {
    this.callouts.push({
      id: this.nextCalloutId++,
      text,
      sub,
      wx,
      wy,
      wz,
      vy: 1.75,
      life: 0.9,
      maxLife: 0.9,
      color,
      scale,
    });
    if (this.callouts.length > 18) this.callouts.shift();
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    if (this.pipeline) this.pipeline.setSize(w, h);
    else this.renderer.setSize(w, h);
  }

  private startAttack(f: Fighter, opp: Fighter, kind: AttackKind): void {
    const res = initiateAttack(f, opp, kind, this.staminaCallbacks);
    if (!res.started) return;
    f.weaponTrace.reset();

    if (res.isUltimate && f.attack) {
      markUltimate(f, opp);
      this.director.startUltimate(f);
      this.audio.playUltimate();
      this.audio.playUltimateCharge();
      if (f.fighterClass === 'blaze') this.audio.playIgnition();
      const prof = FIGHTER_PROFILES[f.fighterClass];
      if (ULTIMATE_MOTIONS[f.fighterClass].beats[0] === 'cut') this.audio.playUltimateDraw();
      this.input.rumble(f.binding, 0.85, 1.0, 420);
      this.effects.spawnRing(f.x, 0.06, f.z, f.attack.trailColor, 0.6, 4, 0.5, false, 0.1);
      this.addCallout(
        f.x,
        2.65 * f.scale,
        f.z,
        f.attack.name.toUpperCase(),
        prof.accentHex,
        1.3,
        prof.ultimateSubtitle
      );
    }
    this.swingHeard[f.id] = this.stamped[f.id] = !f.attack || f.attack.id === 'ultimate';
  }

  /** The swing is loudest as the weapon arrives, however long the wind-up was held. */
  private soundSwing(f: Fighter): void {
    const atk = f.attack!;
    if (!this.stamped[f.id] && f.attackTime >= contactTime(atk) - 0.02) {
      this.stamped[f.id] = true;
      // The front foot comes down with the blow
      if (atk.isHeavy && !f.airborne) this.effects.spawnDust(f.x + Math.sin(f.yaw) * 0.5 * f.scale, f.z + Math.cos(f.yaw) * 0.5 * f.scale, 5, 1.5);
    }
    if (this.swingHeard[f.id] || f.charging || f.attackTime < contactTime(atk) - SWING_LEAD) return;
    this.swingHeard[f.id] = true;
    this.audio.playSwing(f.fighterClass, atk.isHeavy, Math.max(0, contactTime(atk) - f.attackTime), atk.id === 'light2' ? 1.08 : atk.id === 'light3' ? 0.94 : 1);
  }

  /** Time stands still for a heavy attack while its button is held. */
  private tickAttackClock(f: Fighter, inp: FighterInput, dt: number): void {
    const atk = f.attack!;
    if (!f.charging) {
      const before = f.attackTime / atk.windup;
      f.attackTime += dt * comboTempo(f);
      if (atk.id === 'heavy1' && inp.heavyHeld && before < CHARGE.holdAt && f.attackTime / atk.windup >= CHARGE.holdAt) startCharge(f);
      this.soundSwing(f);
      return;
    }
    const wasFull = f.charge >= CHARGE.full;
    f.charge += dt;
    f.stamina = Math.max(0, f.stamina - CHARGE.staminaDrain * dt);
    f.staminaDelay = Math.max(f.staminaDelay, 0.4);
    if (!wasFull && f.charge >= CHARGE.full) {
      const tip = f.rig.weaponTipWorld;
      this.effects.spawnRing(tip.x, tip.y, tip.z, 0xffe2a0, 0.1, 1.1, 0.25, true);
      this.addCallout(f.x, 2.5 * f.scale, f.z, 'FULL CHARGE', '#ffd166', 1.0);
      this.audio.playWhoosh(false, 1.6);
      this.input.rumble(f.binding, 0.5, 0.7, 120);
    }
    if (!inp.heavyHeld || f.charge >= CHARGE.limit || f.stamina <= 0 || this.phase !== 'fighting') {
      releaseCharge(f);
    }
  }

  private triggerBladeClash(a: Fighter, b: Fighter): void {
    const { nx, nz } = applyBladeClash(a, b);
    react(a, 'recoil', a.recoverTimer, 0.8);
    react(b, 'recoil', b.recoverTimer, 0.8);
    const mx = (a.x + b.x) * 0.5;
    const my = 1.25 * Math.max(a.scale, b.scale);
    const mz = (a.z + b.z) * 0.5;

    a.ragdoll.applyImpulse(-nx * 6.5, 1.0, -nz * 6.5, BONE.CHEST, 0.016);
    b.ragdoll.applyImpulse(nx * 6.5, 1.0, nz * 6.5, BONE.CHEST, 0.016);

    this.hitstopTimer = 0.075;
    this.shakeMag = Math.max(this.shakeMag, 0.42);
    this.fovPunch = Math.max(this.fovPunch, 5.0);
    this.audio.playParry();
    this.input.rumble(a.binding, 0.6, 0.9, 160);
    this.input.rumble(b.binding, 0.6, 0.9, 160);
    this.effects.spawnBurst(mx, my, mz, 16, STEEL_SPARK, 9.5, -14, 0.26, 1);
    this.effects.spawnImpact(mx, my, mz, STEEL_SPARK, 0.26, false);
    this.addCallout(mx, my + 1.15, mz, 'CLASH!', '#ffd166', 1.28, 'Neutral Reset');
  }

  private soundUltimate(f: Fighter, beat: 'cut' | 'slam' | 'strike', blow: number): void {
    this.audio.playStrike(f.fighterClass, true);
    if (beat === 'strike') {
      this.audio.playHit(true, 3);
      this.audio.playWhoosh(true, 1.1 + blow * 0.08);
      return;
    }
    if (beat === 'slam') {
      this.audio.playUltimateSlam();
      this.shakeMag = Math.max(this.shakeMag, 0.5);
    } else {
      this.audio.playUltimateDraw();
      if (blow > 0) this.audio.playParry();
      else this.audio.playWhoosh(true, 1.28);
    }
  }

  private resolveAttackHit(att: Fighter, def: Fighter): void {
    const atk = att.attack;
    if (!atk || def.dead) return;
    if (atk.id !== 'ultimate' && !att.didHitThisSwing && att.attackTime > atk.windup * 0.8) att.weaponTrace.follow(att, def);

    let currentHitIdx = 0;
    if (atk.multiHit) {
      if (att.multiHitIdx < atk.multiHit.length && att.attackTime >= atk.multiHit[att.multiHitIdx]) {
        currentHitIdx = att.multiHitIdx++;
        if (atk.id === 'ultimate') {
          this.soundUltimate(att, ULTIMATE_MOTIONS[att.fighterClass].beats[currentHitIdx], currentHitIdx);
        } else {
          this.audio.playSwing(att.fighterClass, true, 0, 1 + currentHitIdx * 0.08);
        }
        att.didHitThisSwing = false;
      } else {
        return;
      }
    } else if (att.didHitThisSwing || att.attackTime < contactTime(atk) || att.attackTime > atk.activeEnd) {
      return;
    }

    let hit = false;
    let nx = Math.sin(att.yaw);
    let nz = Math.cos(att.yaw);
    let reachUsed = 0;
    const spot = atk.id === 'ultimate' ? checkUltimateHit(att, def, atk, currentHitIdx) : null;
    if (spot) {
      ({ hit, nx, nz } = spot);
    } else {
      const arc = checkWeaponHitArc(att, def, atk);
      hit = arc.hit;
      reachUsed = arc.reach;
      nx = arc.nx;
      nz = arc.nz;
    }
    if (!hit) return;
    const downed = def.ragdollTimer > 0;
    if (downed && def.juggled && atk.id !== 'ultimate') return;
    if (!isHeightReachable(att, def, atk)) {
      // The swing passes under (or over) them; it stays live in case they come down into it
      if (def.y > 0.35 && !att.airborne && !att.didHitThisSwing) {
        att.didHitThisSwing = true;
        def.leaptTimer = 1;
        addFocus(def, 10);
        this.addCallout(def.x, 2.3 * def.scale + def.y, def.z, 'LEAPT', '#38d6c4', 0.92);
      }
      return;
    }

    // The weapon itself has to get there; a guard or a parry meets it further out
    const meetsEarly = def.guardFactor > 0.45 || def.parryWindow > 0;
    if (atk.id !== 'ultimate' && def.iframes <= 0 && att.weaponTrace.gap > (meetsEarly ? 0.4 : CONTACT_GAP)) return;

    att.didHitThisSwing = true;
    att.whiffRecovering = false;

    const isFinalUlt = atk.id === 'ultimate' && att.multiHitIdx >= (atk.multiHit?.length ?? 1);
    const facing = isFacing(def, att.x, att.z);
    // Sparks fly where the weapon meets them
    const touch = att.weaponTrace.point;
    const byHand = atk.id !== 'ultimate' && att.weaponTrace.gap < 1;
    const mx = byHand ? touch.x : att.x + (def.x - att.x) * 0.68;
    const my = byHand ? touch.y : 1.18 * def.scale + (att.y + def.y) * 0.5;
    const mz = byHand ? touch.z : att.z + (def.z - att.z) * 0.68;

    // 1. Dodge I-Frames
    if (def.iframes > 0) {
      addFocus(def, 10);
      this.addCallout(def.x, 2.3 * def.scale, def.z, 'EVADED', '#38d6c4', 0.92);
      return;
    }

    // 2a. Late parry: steel is turned aside, both fighters stay in the exchange
    if (def.parryWindow > 0 && facing && atk.id !== 'ultimate' && def.parryAge > PERFECT_PARRY_TIME + (getTrait(def.fighterClass).parryBonus ?? 0)) {
      applyDeflection(att, def, atk);
      react(att, 'recoil', att.recoverTimer, atk.isHeavy ? 0.8 : 0.5);
      att.vx = -nx * 4.2;
      att.vz = -nz * 4.2;
      def.vx += nx * (atk.isHeavy ? 3.4 : 1.8);
      def.vz += nz * (atk.isHeavy ? 3.4 : 1.8);
      att.ragdoll.applyImpulse(-nx * 5.5, 0.8, -nz * 5.5, strikingNode(att), 0.016);
      this.hitstopTimer = 0.045;
      this.shakeMag = Math.max(this.shakeMag, 0.26);
      this.audio.playParry(def.fighterClass);
      this.input.rumble(def.binding, 0.45, 0.7, 130);
      this.effects.spawnBurst(mx, my, mz, 10, STEEL_SPARK, 8.5, -14, 0.22, 0.9);
      this.addCallout(def.x, 2.35 * def.scale, def.z, 'DEFLECT', '#f8e3b0', 1.0);
      return;
    }

    // 2b. Perfect Parry (timing reward!)
    if (def.parryWindow > 0 && facing && atk.id !== 'ultimate') {
      applySuccessfulParry(att, def, this.COMBO_WINDOW);
      react(att, 'stagger', att.staggerTimer, 1);
      att.ragdoll.poseBlend = 0.55;
      att.ragdoll.applyImpulse(-nx * 10.5, 2.0, -nz * 10.5, BONE.CHEST, 0.018);

      this.hitstopTimer = 0.078;
      this.shakeMag = Math.max(this.shakeMag, 0.48);
      this.fovPunch = Math.max(this.fovPunch, 6.2);
      this.audio.playParry(def.fighterClass);
      this.input.rumble(def.binding, 0.75, 1.0, 220);
      this.input.rumble(att.binding, 0.65, 0.9, 200);
      this.effects.spawnBurst(mx, my, mz, 18, STEEL_SPARK, 10, -14, 0.3, 1.05);
      this.effects.spawnImpact(mx, my, mz, STEEL_SPARK, 0.3, false);
      this.effects.spawnRing(def.x, 0.14, def.z, atk.trailColor, 0.4, 3.2, 0.4);
      this.addCallout(att.x, 2.55 * att.scale, att.z, 'PERFECT PARRY!', '#ffd166', 1.34, 'Riposte Open');
      return;
    }

    // 3. Guard Block
    // An ultimate may come from behind its target, so a raised guard counts all round
    if (def.guardFactor > 0.45 && (facing || atk.id === 'ultimate')) {
      const outcome = resolveGuardBlock(att, def, atk);
      if (outcome.guardBroken) react(def, 'stagger', def.staggerTimer, 0.9);
      else reactToStrike(def, att, atk, 'block_hit', BLOCK_HIT_TIME, atk.damage * 0.8);
      def.vx += nx * 4.8;
      def.vz += nz * 4.8;
      def.ragdoll.applyImpulse(nx * 5.2, 0.5, nz * 5.2, BONE.HA_L, 0.016);
      this.hitstopTimer = 0.036;
      this.shakeMag = Math.max(this.shakeMag, 0.22);
      this.input.rumble(def.binding, 0.35, 0.6, 110);
      this.effects.spawnBurst(mx, my, mz, atk.isHeavy ? 10 : 7, STEEL_SPARK, 7, -14, 0.18, 0.8);
      this.effects.spawnImpact(mx, my, mz, STEEL_SPARK, 0.18, false);

      if (outcome.guardBroken) {
        this.audio.playGuardBreak();
        this.addCallout(def.x, 2.4 * def.scale, def.z, 'GUARD BREAK', '#ef4444', 1.2);
      } else {
        this.audio.playBlock(def.fighterClass);
        this.addCallout(def.x, 2.2 * def.scale, def.z, 'GUARDED', '#93c5fd', 0.85);
      }
      return;
    }

    // 4. Clean Hit / Counter / Whiff Punish!
    att.comboCount++;
    att.comboTimer = this.COMBO_WINDOW;
    if (att.comboCount > att.maxCombo) att.maxCombo = att.comboCount;

    const baseHitDmg = atk.multiHitDamage ? atk.multiHitDamage[currentHitIdx] : undefined;
    const calc = calculateHitDamage(att, def, atk, baseHitDmg, reachUsed);
    const { damage: dmg, poiseDamage, tag } = calc;
    const wasAirborne = def.airborne;

    // A braced heavy swing goes on through light hits, and stone hardly notices them
    const { armoredHeavies, steady } = getTrait(def.fighterClass);
    if (
      ((armoredHeavies && def.attack?.isHeavy) || (steady && !downed && !wasAirborne && def.posture > def.maxPosture * steady)) &&
      !atk.isHeavy &&
      atk.id !== 'ultimate' &&
      def.hp > dmg &&
      def.posture > poiseDamage
    ) {
      def.hp -= dmg;
      def.posture -= poiseDamage;
      def.hitFlash = 0.7;
      att.totalDamageDealt += dmg;
      addFocus(att, atk.focusGain);
      this.hitstopTimer = Math.max(this.hitstopTimer, atk.hitstop);
      this.audio.playBlock();
      this.effects.spawnBurst(mx, my, mz, 7, STEEL_SPARK, 7, -14, 0.2, 0.85);
      this.addCallout(def.x, 2.25 * def.scale, def.z, `${dmg}`, '#f8e3b0', 0.96, 'ARMORED');
      return;
    }

    groundFighterBody(def);
    if (downed) def.juggled = true;
    clearGrapple(def);
    if (att.throwState === 'held') clearGrapple(att);
    def.sprinting = false;
    if (tag === 'LEAP STRIKE') att.leaptTimer = 0;

    def.hp = Math.max(this.minHp, def.hp - dmg);
    def.posture = Math.max(0, def.posture - poiseDamage);
    def.hitFlash = 1.0;
    def.attack = null;
    def.whiffRecovering = false;
    def.staggerTimer = 0;
    def.comboCount = 0;
    def.comboTimer = 0;

    att.totalDamageDealt += dmg;
    if (atk.focusGain > 0) {
      addFocus(att, atk.focusGain + (att.comboCount >= 4 ? 2 : 0));
    }
    addFocus(def, dmg * 0.4);
    const { bleed, lifesteal, staminaDrain, pushback, shock, plunder, hobble } = getTrait(att.fighterClass);
    const shocked = !!shock && att.comboCount % 3 === 0 && atk.id !== 'ultimate';
    if (lifesteal && !att.dead) att.hp = Math.min(att.maxHp, att.hp + Math.round(dmg * lifesteal));
    if (plunder) {
      const taken = Math.min(plunder, def.focus);
      def.focus -= taken;
      att.focus = Math.min(att.maxFocus, att.focus + taken);
    }
    if (staminaDrain) def.stamina = Math.max(0, def.stamina - staminaDrain);
    if (hobble && atk.isLow) def.hobbleTimer = hobble;
    if (bleed && atk.isHeavy && atk.id !== 'ultimate' && !downed && def.hp > 0) this.wound(def, bleed);

    const { fire } = getTrait(att.fighterClass);
    if (fire && atk.isHeavy && atk.id !== 'ultimate' && !downed && def.hp > 0) {
      setAblaze(def, fire);
      this.addCallout(def.x, 2.7 * def.scale, def.z, 'ABLAZE', '#ff9a4a', 0.95);
    }

    const isRead = tag !== 'NORMAL' && tag !== 'RIPOSTE' && tag !== 'BREAK';
    const extraReadStop = isRead ? 0.02 : 0;
    this.hitstopTimer = Math.max(this.hitstopTimer, atk.hitstop + extraReadStop);
    this.shakeMag = Math.max(this.shakeMag, atk.shake);
    if (atk.isHeavy || tag === 'PUNISH') this.fovPunch = Math.max(this.fovPunch, 5.8);
    this.audio.playHit(atk.isHeavy || isFinalUlt, att.comboCount);
    if (atk.id !== 'ultimate') this.audio.playStrike(att.fighterClass, atk.isHeavy);
    this.input.rumble(att.binding, 0.3, atk.isHeavy ? 0.85 : 0.45, atk.isHeavy ? 170 : 80);
    this.input.rumble(def.binding, 0.65, atk.isHeavy ? 1.0 : 0.65, atk.isHeavy ? 220 : 120);

    this.effects.spawnBurst(mx, my, mz, atk.isHeavy ? 12 : 7, fire ? 0xff8a2a : STEEL_SPARK, atk.isHeavy ? 9 : 7, -17, 0.24, atk.isHeavy ? 1.05 : 0.8);
    if (fire) this.fistFire.hit(att, mx, my, mz, nx, nz, atk.isHeavy && (atk.id !== 'ultimate' || isFinalUlt));
    else this.effects.spawnImpact(mx, my, mz, STEEL_SPARK, atk.isHeavy ? 0.3 : 0.2);
    if (atk.isHeavy || atk.id === 'light3' || isFinalUlt || tag === 'PUNISH') {
      this.effects.spawnRing(def.x, 0.14, def.z, atk.trailColor, 0.35, 3.2, 0.35);
    }

    const juggle = atk.id === 'ultimate' && !isFinalUlt;
    const fScale = juggle ? 0.2 : 1.0;
    const kb = atk.knockback * fScale * (atk.id === 'ultimate' ? 1 : (pushback ?? 1));
    const ly = atk.launchY * fScale;

    const standing = juggle && !wasAirborne && !downed && ULTIMATE_MOTIONS[att.fighterClass].lift === 0;
    if (def.hp <= 0) {
      this.knockOut(att, def, nx, nz, kb, ly);
    } else if (!standing && (atk.ragdollTime > 0 || def.posture <= 0 || isFinalUlt || wasAirborne || downed)) {
      const postureBroken = def.posture <= 0;
      def.ragdollTimer = Math.max(atk.ragdollTime, postureBroken ? 1.4 : 1.15);
      react(def, 'down');
      def.ragdoll.poseBlend = 0;
      // The first blows of an ultimate hold them up for the last
      const { lift = 2.4, topple = 3.4 } = juggle ? ULTIMATE_MOTIONS[att.fighterClass] : {};
      const away = juggle ? 0.7 : THREE.MathUtils.clamp(kb * 0.42, 1.8, 4.6);
      def.ragdoll.launch(nx * away, juggle ? lift : THREE.MathUtils.clamp(ly * 0.6, 2.2, 4.2), nz * away);
      def.ragdoll.topple(nx, nz, topple + Math.random() * 0.8);
      def.vx = nx * kb * 0.55;
      def.vz = nz * kb * 0.55;
      def.posture = def.maxPosture;
      const sub =
        atk.id === 'riposte'
          ? 'RIPOSTE'
          : postureBroken
            ? 'BREAK'
            : tag !== 'NORMAL'
              ? tag
              : undefined;
      this.addCallout(
        def.x,
        2.35 * def.scale,
        def.z,
        `${dmg}`,
        atk.id === 'riposte' || tag === 'PUNISH' ? '#ffd166' : '#fb923c',
        atk.isHeavy ? 1.26 : 1.05,
        sub
      );
    } else {
      def.ragdoll.poseBlend = 0.34;
      def.ragdoll.applyImpulse(nx * kb * 0.72, ly * 0.35, nz * kb * 0.72, BONE.HEAD, 0.016);
      def.vx = nx * kb * 0.38;
      def.vz = nz * kb * 0.38;
      def.recoverTimer = standing ? 0.42 : comboHitstun(att, atk) + (shocked ? shock : 0);
      reactToStrike(def, att, atk, 'hit', def.recoverTimer, dmg);
      this.addCallout(
        def.x,
        2.2 * def.scale,
        def.z,
        `${dmg}`,
        isRead ? '#ffd166' : '#f8fafc',
        tag !== 'NORMAL' ? 1.12 : 0.96,
        tag !== 'NORMAL' ? tag : shocked ? 'STUNNED' : hobble && atk.isLow ? 'HOBBLED' : undefined
      );
    }
  }

  private wound(f: Fighter, damage: number): void {
    f.bleedTimer = BLEED_TIME;
    f.bleedRate = (damage * DAMAGE_SCALE) / BLEED_TIME;
    this.addCallout(f.x, 2.7 * f.scale, f.z, 'BLEEDING', '#c9574f', 0.95);
    this.effects.spawnBurst(f.x, 1.1 * f.scale, f.z, 8, BLOOD, 2.2, -14, 0.5, 1.3);
  }

  /** A heavy swing breaks the ground where it lands; the ring shows how far it hurts. */
  private breakGround(f: Fighter): void {
    const harm = getTrait(f.fighterClass).brokenGround;
    const atk = f.attack;
    if (!harm || !atk?.isHeavy || atk.id === 'ultimate' || f.airborne) return;
    const t = contactTime(atk);
    if (f.attackTime < t || f.brokeGround === atk) return;
    f.brokeGround = atk;
    const reach = Math.min(1.7, atk.range * 0.6);
    const patch = { owner: f.id, x: f.x + Math.sin(f.yaw) * reach, z: f.z + Math.cos(f.yaw) * reach, life: RUBBLE.life, damage: harm };
    if (this.rubble.length >= RUBBLE.max) this.rubble.shift();
    this.rubble.push(patch);
    this.ultimateVfx.crack(patch.x, patch.z, f.yaw, RUBBLE.radius, 0, GROUND_MARK, 0.2, true, 0.12);
    this.effects.spawnRing(patch.x, 0.05, patch.z, GROUND_MARK, RUBBLE.radius * 1.1, RUBBLE.radius * 1.1, RUBBLE.life, false, 0.55);
  }

  /** Standing on broken ground hurts; jumping over it does not. */
  private tickScorches(dt: number): void {
    for (let i = this.rubble.length - 1; i >= 0; i--) {
      const s = this.rubble[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.rubble.splice(i, 1);
        continue;
      }
      const rival = this.fighters[1 - s.owner];
      if (this.phase !== 'fighting' || rival.dead || rival.iframes > 0 || rival.y > 0.3) continue;
      if (Math.hypot(rival.x - s.x, rival.z - s.z) > RUBBLE.radius + 0.2) continue;
      rival.hurtDebt += ((s.damage * DAMAGE_SCALE) / RUBBLE.life) * dt;
      if (rival.hurtDebt < 1) continue;
      rival.hurtDebt -= 1;
      rival.hp = Math.max(1, rival.hp - 1);
      rival.hitFlash = Math.max(rival.hitFlash, 0.25);
    }
  }

  /** A wound hurts in whole points and never takes the last one. */
  private tickBleed(f: Fighter, dt: number): void {
    if (f.bleedTimer <= 0 || f.dead || this.phase !== 'fighting') return;
    f.bleedTimer -= dt;
    f.hurtDebt += f.bleedRate * dt;
    if (f.hurtDebt < 1) return;
    f.hurtDebt -= 1;
    f.hp = Math.max(1, f.hp - 1);
    const chest = f.ragdoll.pos[BONE.CHEST];
    this.effects.spawnBurst(chest.x, chest.y - 0.2, chest.z, 3, BLOOD, 0.8, -14, 0.5, 1.2);
  }

  /** Nobody dies in training. */
  private get minHp(): number {
    return this.mode === 'training' ? 1 : 0;
  }

  private knockOut(att: Fighter, def: Fighter, nx: number, nz: number, kb: number, ly: number): void {
    def.dead = true;
    def.ragdoll.poseBlend = 0.0;
    const away = THREE.MathUtils.clamp(kb * 0.5, 4.2, 6.5);
    def.ragdoll.launch(nx * away, THREE.MathUtils.clamp(ly * 0.7, 3.2, 4.8), nz * away);
    def.ragdoll.topple(nx, nz, 3.8);
    def.vx = nx * kb * 0.72;
    def.vz = nz * kb * 0.72;
    this.effects.spawnBurst(def.x, 1.2, def.z, 20, STEEL_SPARK, 11, -16, 0.36, 1.15);
    this.effects.spawnRing(def.x, 0.18, def.z, 0xd9d2c6, 0.4, 5, 0.6);
    this.endRound(att.id, 'K.O.!');
  }

  private endRound(winner: 0 | 1, reason: string): void {
    if (this.phase !== 'fighting') return;
    this.phase = 'round_end';
    this.phaseTimer = 2.8;
    this.audio.playGong(true);

    const w = this.fighters[winner];
    const loser = this.fighters[winner === 0 ? 1 : 0];
    w.roundsWon++;
    this.matchWinner = winner;
    this.showBanner(reason, `${w.label} Wins Round ${this.roundNumber}`, 2.6);
    this.hitstopTimer = 0.095;
    this.shakeMag = Math.max(this.shakeMag, 0.3);
    if (w.roundsWon >= this.roundsToWin) {
      loser.hitFlash = 0.2; // A full flash would glow for the whole slow motion
      this.phaseTimer = this.director.startFinisher(w, loser, this.camera);
      this.bannerTimer = 0;
    } else {
      this.timeScale = 0.4;
    }
    this.pushHud();
  }

  /** Stick direction on the ground plane (x, z), relative to the camera. */
  private worldMove(inp: FighterInput): THREE.Vector2 {
    let fwdX = (this.fighters[0].x + this.fighters[1].x) * 0.5 - this.camera.position.x;
    let fwdZ = (this.fighters[0].z + this.fighters[1].z) * 0.5 - this.camera.position.z;
    if (this.cameraStyle === 'chase' && this.mode !== 'local') {
      fwdX = -Math.sin(this.chaseYaw);
      fwdZ = -Math.cos(this.chaseYaw);
    }
    const len = Math.hypot(fwdX, fwdZ) || 1;
    fwdX /= len;
    fwdZ /= len;
    return _move.set(fwdX * inp.moveY - fwdZ * inp.moveX, fwdZ * inp.moveY + fwdX * inp.moveX);
  }

  private flashAway(f: Fighter, opp: Fighter, inp: FighterInput): void {
    const dir = this.worldMove(inp);
    if (dir.length() <= 0.15) dir.set(f.x - opp.x, f.z - opp.z);
    startFlash(f, dir.x, dir.y);
    this.effects.spawnDust(f.x, f.z, 9, 2.8);
    this.audio.playBlink();
    this.input.rumble(f.binding, 0.25, 0.45, 90);
    this.addCallout(f.x, 2.3 * f.scale, f.z, 'FLASH', '#a5e8ff', 1.0);
  }

  private updateFighter(f: Fighter, opp: Fighter, inp: FighterInput, dt: number): void {
    const prof = FIGHTER_PROFILES[f.fighterClass];
    const weapon = getWeaponSpec(f.fighterClass);

    f.hitFlash = Math.max(0, f.hitFlash - dt * 4.0);
    f.iframes = Math.max(0, f.iframes - dt);
    f.reaction.time += dt;
    f.postDodgeWindow = Math.max(0, f.postDodgeWindow - dt);
    f.leaptTimer = Math.max(0, f.leaptTimer - dt);
    f.blockedTimer = Math.max(0, f.blockedTimer - dt);
    tickBlinkCharges(f, dt);
    tickFlashCharges(f, dt);
    if (this.phase === 'fighting') tickAblaze(f, dt);
    this.tickBleed(f, dt);
    f.hobbleTimer = Math.max(0, f.hobbleTimer - dt);
    if (f.id === 0) this.tickScorches(dt);
    if (f.attack) this.breakGround(f);
    else f.brokeGround = null;
    const blinkInput = wantsBlink(f, inp.guardHeld, Math.hypot(inp.moveX, inp.moveY));
    f.comboChainTimer = Math.max(0, f.comboChainTimer - dt);
    if (f.comboChainTimer <= 0 && !f.attack) f.comboStep = 0;

    if (f.comboCount > 0) {
      f.comboTimer -= dt;
      if (f.comboTimer <= 0) {
        f.comboCount = 0;
        f.comboTimer = 0;
      }
    }

    if (this.phase === 'fighting' && tickAwaken(f, dt)) {
      this.effects.spawnRing(f.x, 0.06, f.z, FORMS[f.fighterClass].color, 2.4, 0.4, 0.4);
    }
    tickParryState(f, dt);
    tickStaminaAndPosture(f, inp.guardHeld, dt);

    if (f.dead) {
      groundFighter(f);
      f.ragdoll.poseBlend = 0;
      f.rig.setHitFlash(f.hitFlash, 0xffffff);
      f.rig.setTrail(false, 0xffffff);
      return;
    }

    if (f.victory) {
      f.ragdoll.poseBlend = 0.94;
      f.vx = THREE.MathUtils.damp(f.vx, 0, 10, dt);
      f.vz = THREE.MathUtils.damp(f.vz, 0, 10, dt);
      writeMartialPose(f.ragdoll.target, f.x, f.y, f.z, f.yaw, f.scale, {
        anim: 'victory',
        t: 0,
        speedRatio: 0,
        time: this.simTime + f.id * 0.45,
        twoHanded: weapon.twoHanded,
        fighterClass: f.fighterClass,
        ragdollOut: f.ragdoll,
        weaponDirOut: f.ragdoll.weaponDir,
        weaponEdgeOut: f.ragdoll.weaponEdge,
      });
      f.rig.setTrail(false, 0xffd166);
      f.rig.setHitFlash(0);
      return;
    }

    if (f.formRise > 0 && f.ragdollTimer <= 0 && !f.throwState) {
      this.poseAwakening(f, opp, dt);
      return;
    }

    if (inp.dodgePressed && this.phase === 'fighting' && canFlash(f, opp)) {
      this.input.consume(f.binding, 'dodge');
      this.flashAway(f, opp, inp);
    }

    if (tickAirborne(f, dt)) this.landFighter(f);

    if (f.ragdollTimer > 0) {
      groundFighter(f);
      f.ragdollTimer -= dt;
      if (f.ragdollTimer <= 0) {
        // Getting up is safe, otherwise one knockdown leads straight into the next
        f.juggled = false;
        f.iframes = Math.max(f.iframes, 0.45);
      }
      if (tryGetUp(f)) {
        const t = reactionProgress(f.reaction);
        f.ragdoll.poseBlend = 0.35 + 0.55 * Math.min(1, t * 1.6);
        if (t > 0.5) {
          f.yaw += shortestAngle(f.yaw, Math.atan2(opp.x - f.x, opp.z - f.z)) * Math.min(1, dt * 7.8);
        }
        this.poseReaction(f, 'getup', t);
      } else {
        const pelv = f.ragdoll.pos[BONE.PELVIS];
        f.x = THREE.MathUtils.lerp(f.x, pelv.x, 0.28);
        f.z = THREE.MathUtils.lerp(f.z, pelv.z, 0.28);
        f.ragdoll.poseBlend = 0; // The last standing pose would pull the body back upright
      }
      resolveArenaObstacles(f, this.arena.pillars);
      f.rig.setHitFlash(f.hitFlash, 0xffffff);
      f.rig.setTrail(false, 0xffffff);
      return;
    }

    if (f.throwState) {
      this.updateGrapple(f, opp, inp, dt);
      return;
    }

    if (f.staggerTimer > 0) {
      f.staggerTimer -= dt;
      f.ragdoll.poseBlend = 0.72;
      f.vx *= Math.pow(0.05, dt);
      f.vz *= Math.pow(0.05, dt);
      f.x += f.vx * dt;
      f.z += f.vz * dt;
      resolveArenaObstacles(f, this.arena.pillars);
      this.poseReaction(f, 'stagger', reactionProgress(f.reaction));
      f.rig.setHitFlash(f.hitFlash, 0xffd166);
      f.rig.setTrail(false, 0xffd166);
      return;
    }

    if (f.stunParry && !isParryCommitted(f)) f.stunParry = false;
    // The next blow of a combo can still be parried by whoever reads its timing
    if (f.recoverTimer > 0 && inp.parryPressed && f.reaction.kind === 'hit' && f.parryCooldown > 0) {
      this.input.consume(f.binding, 'parry');
      tryTriggerParry(f); // Too soon: only makes the wait longer
    } else if (f.recoverTimer > 0 && inp.parryPressed && f.reaction.kind === 'hit' && !f.airborne) {
      f.recoverTimer = 0;
      f.stunParry = true;
      f.yaw = Math.atan2(opp.x - f.x, opp.z - f.z);
    }

    if (f.recoverTimer > 0) {
      f.recoverTimer -= dt;
      const t = reactionProgress(f.reaction);
      f.ragdoll.poseBlend = 0.45 + 0.4 * t; // Loose at the moment of impact, back in control by the end
      f.vx *= Math.pow(0.05, dt);
      f.vz *= Math.pow(0.05, dt);
      f.x += f.vx * dt;
      f.z += f.vz * dt;
      resolveArenaObstacles(f, this.arena.pillars);
      this.poseReaction(f, f.reaction.kind === 'recoil' ? 'recoil' : 'hit', t);
      f.rig.setHitFlash(f.hitFlash, 0xffffff);
      f.rig.setTrail(false, 0xffffff);
      return;
    }

    f.ragdoll.poseBlend = 0.94;

    const { x: wMoveX, y: wMoveZ } = this.worldMove(inp);
    const moveMag = Math.hypot(wMoveX, wMoveZ);

    const isFightActive = this.phase === 'fighting';
    const canCancel =
      !f.stunParry && (!f.attack || (f.attack.id !== 'ultimate' && f.attackTime > f.attack.activeEnd * 0.92));

    if (isFightActive) {
      // Guard + ultimate = awakened form
      if (inp.ultimatePressed && inp.guardHeld && canAwaken(f) && !f.stunParry) {
        this.input.consume(f.binding, 'ultimate');
        this.awaken(f);
        this.poseAwakening(f, opp, dt);
        return;
      }

      // Ultimate
      if (inp.ultimatePressed && f.focus >= f.maxFocus && canCancel && !f.attack && f.dodgeTimer <= 0 && f.blinkTimer <= 0) {
        this.input.consume(f.binding, 'ultimate');
        this.startAttack(f, opp, 'ultimate');
      }

      // Guard + direction = short blink
      if (blinkInput && moveMag > 0.15 && f.dodgeTimer <= 0 && canCancel && f.attack?.id !== 'ultimate') {
        if (spendStamina(f, BLINK.staminaCost, this.staminaCallbacks)) {
          startBlink(f, wMoveX, wMoveZ);
          this.audio.playBlink();
          showBlink(this.effects, f, 'off');
        }
      }

      // Jump
      if (inp.jumpPressed && canJump(f) && f.dodgeTimer <= 0 && f.blinkTimer <= 0 && canCancel) {
        this.input.consume(f.binding, 'jump');
        if (spendStamina(f, JUMP.staminaCost, this.staminaCallbacks)) {
          f.attack = null;
          f.whiffRecovering = false;
          startJump(f, wMoveX, wMoveZ, 4.25 * prof.speedMul);
          this.audio.playDodge();
          if (!f.gliding) this.effects.spawnDust(f.x, f.z, 5, 1.8);
        }
      }

      // Dodge step
      if (inp.dodgePressed && !f.airborne && f.blinkTimer <= 0 && f.dodgeTimer <= 0 && canCancel && f.attack?.id !== 'ultimate') {
        this.input.consume(f.binding, 'dodge');
        if (spendStamina(f, 20, this.staminaCallbacks)) {
          f.attack = null;
          f.whiffRecovering = false;
          f.dodgeTimer = 0.46;
          f.iframes = 0.38;
          f.postDodgeWindow = 0.72;
          f.guardFactor = 0;
          if (moveMag > 0.15) {
            f.dodgeDirX = wMoveX / moveMag;
            f.dodgeDirZ = wMoveZ / moveMag;
          } else {
            f.dodgeDirX = Math.sin(f.yaw);
            f.dodgeDirZ = Math.cos(f.yaw);
          }
          f.yaw = Math.atan2(f.dodgeDirX, f.dodgeDirZ);
          this.audio.playDodge();
          this.effects.spawnBurst(f.x, 0.18, f.z, 8, this.grit(), 4.0, -6, 0.3, 0.9);
        }
      }

      // Parry / Early-Windup Feint Cancel
      if (inp.parryPressed && !f.airborne && f.blinkTimer <= 0 && f.dodgeTimer <= 0 && f.attack?.id !== 'ultimate') {
        this.input.consume(f.binding, 'parry');
        if (f.attack && canFeintCancel(f)) {
          if (executeFeint(f, this.staminaCallbacks)) {
            this.audio.playWhoosh(false, 1.35);
            this.effects.spawnRing(f.x, 1.15 * f.scale, f.z, 0x94a3b8, 0.25, 1.1, 0.22, true);
            this.addCallout(f.x, 2.25 * f.scale, f.z, 'FEINT', '#cbd5e1', 0.86);
          }
        } else if (!f.attack) {
          const pRes = tryTriggerParry(f);
          if (pRes.triggered) {
            if (f.stunParry) f.parryWindow = PERFECT_PARRY_TIME + (getTrait(f.fighterClass).parryBonus ?? 0);
            this.audio.playWhoosh(false, 1.48);
            const px = f.x + Math.sin(f.yaw) * 0.55;
            const pz = f.z + Math.cos(f.yaw) * 0.55;
            this.effects.spawnRing(
              px,
              1.25 * f.scale,
              pz,
              pRes.penalized ? 0x94a3b8 : 0xffd166,
              0.1,
              0.4,
              0.2,
              true,
              0.35
            );
          }
        }
      }

      // Guard + light up close = throw
      if (
        inp.lightPressed &&
        inp.guardHeld &&
        !f.airborne &&
        !f.attack &&
        f.blinkTimer <= 0 &&
        f.dodgeTimer <= 0 &&
        !isParryCommitted(f) &&
        Math.hypot(opp.x - f.x, opp.z - f.z) < THROW.reach * 1.35
      ) {
        this.input.consume(f.binding, 'light');
        if (spendStamina(f, THROW.staminaCost, this.staminaCallbacks)) {
          startThrow(f);
          this.audio.playWhoosh(false, 0.85);
          this.updateGrapple(f, opp, inp, dt);
          return;
        }
      }

      // Light / Heavy attacks (locked until recovery unless past active end)
      if (f.airborne && f.blinkTimer <= 0) {
        // One committed strike per jump
        if (!f.airAttackUsed && !f.attack && (inp.heavyPressed || inp.lightPressed)) {
          const kind = inp.heavyPressed ? 'air_heavy' : 'air_light';
          this.input.consume(f.binding, inp.heavyPressed ? 'heavy' : 'light');
          this.startAttack(f, opp, kind);
          f.airAttackUsed = f.attack !== null;
        }
      } else if (f.dodgeTimer <= 0 && f.blinkTimer <= 0 && canCancel) {
        const distOpp = Math.hypot(opp.x - f.x, opp.z - f.z);
        if (inp.heavyPressed) {
          this.input.consume(f.binding, 'heavy');
          if (opp.staggerTimer > 0 && distOpp < 4.8) {
            this.startAttack(f, opp, 'riposte');
          } else if (f.comboStep === 2 && f.comboChainTimer > 0) {
            this.startAttack(f, opp, 'meteor_breaker');
          } else if (f.comboStep === 1 && f.comboChainTimer > 0) {
            this.startAttack(f, opp, 'rising_fang');
          } else if ((f.postDodgeWindow > 0 || f.sprinting) && !f.attack) {
            f.postDodgeWindow = 0;
            this.startAttack(f, opp, 'dash_heavy');
          } else {
            this.startAttack(f, opp, heavyFor(f, opp, wMoveX, wMoveZ));
          }
        } else if (inp.lightPressed) {
          this.input.consume(f.binding, 'light');
          if ((f.postDodgeWindow > 0 || f.sprinting) && !f.attack) {
            f.postDodgeWindow = 0;
            this.startAttack(f, opp, 'phantom_thrust');
          } else if (f.comboStep === 1 && f.comboChainTimer > 0) {
            this.startAttack(f, opp, 'light2');
          } else if (f.comboStep === 2 && f.comboChainTimer > 0) {
            this.startAttack(f, opp, 'light3');
          } else {
            this.startAttack(f, opp, 'light1');
          }
        }
      }
    }

    let anim: Parameters<typeof writeMartialPose>[6]['anim'] = 'idle';
    let animT = 0;
    let speedRatio = 0;

    if (f.blinkTimer > 0) {
      const before = 1 - f.blinkTimer / BLINK.duration;
      f.blinkTimer = Math.max(0, f.blinkTimer - dt);
      anim = 'blink';
      animT = 1 - f.blinkTimer / BLINK.duration;
      const fromX = f.x;
      const fromZ = f.z;
      const step = ultimateDrag(opp) * f.blinkDistance * (blinkTravel(animT) - blinkTravel(before));
      f.x += f.blinkDirX * step;
      f.z += f.blinkDirZ * step;
      resolveArenaObstacles(f, this.arena.pillars);
      f.ragdoll.translate(f.x - fromX, 0, f.z - fromZ);
      // A little drift afterwards so the stop is not robotic
      f.vx = f.blinkDirX * 2.4;
      f.vz = f.blinkDirZ * 2.4;
      f.yaw = Math.atan2(opp.x - f.x, opp.z - f.z);
      f.rig.setTrail(false, 0xffffff);
      if (f.blinkTimer <= 0) showBlink(this.effects, f, 'on');
    } else if (f.dodgeTimer > 0) {
      f.dodgeTimer -= dt;
      anim = 'dodge';
      animT = 1 - Math.max(0, f.dodgeTimer) / 0.46;
      const spd = ultimateDrag(opp) * 7.8 * prof.speedMul * (0.42 + 0.58 * Math.sin(animT * Math.PI));
      f.vx = f.dodgeDirX * spd;
      f.vz = f.dodgeDirZ * spd;
    } else if (f.attack) {
      this.tickAttackClock(f, inp, dt);
      // A dive stays dangerous until the feet touch down
      if (f.attack.id === 'air_heavy' && f.airborne) f.attackTime = Math.min(f.attackTime, f.attack.activeEnd * 0.92);
      if (f.attack.id === 'ultimate') this.moveUltimate(f, opp, dt);
      updateWhiffState(f);
      anim = f.attack.id;
      animT = Math.min(1, f.attackTime / f.attack.duration);
      const swinging =
        f.attack.multiHit !== undefined
          ? f.attackTime > f.attack.windup && f.attackTime < f.attack.activeEnd
          : f.attackTime > f.attack.windup * 0.92 && f.attackTime < f.attack.activeEnd + 0.05;
      f.rig.setTrail(swinging && f.attack.id !== 'ultimate' && !getTrait(f.fighterClass).fire, f.attack.trailColor, f.attack.isHeavy ? 1 : 0.7);

      let lunge = 0;
      if (f.attack.id === 'ultimate') {
        lunge = runSpeed(f, dt);
      } else if (f.attack.lungeSpeed < 0) {
        // Strikes first, then springs back out of reach
        const since = f.attackTime - contactTime(f.attack);
        lunge = since > 0.03 && since < 0.27 ? f.attack.lungeSpeed * prof.speedMul * buffOf(f).speed : 0;
      } else {
        lunge =
          f.attackTime > f.attack.windup * 0.5 && f.attackTime < f.attack.activeEnd
            ? f.attack.lungeSpeed * prof.speedMul
            : 0;
      }
      const heading = f.attack.id === 'ultimate' ? f.ultYaw : f.yaw;
      f.vx = Math.sin(heading) * lunge;
      f.vz = Math.cos(heading) * lunge;
      if (f.charging || (f.attack.id === 'heavy_side' && f.attackTime < f.attack.windup)) {
        f.yaw += shortestAngle(f.yaw, Math.atan2(opp.x - f.x, opp.z - f.z)) * Math.min(1, dt * (f.charging ? 4 : 10));
      }
      if (f.attack.id !== 'ultimate' && !f.airborne && opp.dodgeTimer <= 0 && opp.blinkTimer <= 0 && f.attackTime < contactTime(f.attack)) {
        const off = shortestAngle(f.yaw, Math.atan2(opp.x - f.x, opp.z - f.z));
        f.yaw += THREE.MathUtils.clamp(off, -TRACKING * dt, TRACKING * dt);
      }
      if (f.attack.id === 'heavy_side' && f.attackTime > 0.05 && f.attackTime < f.attack.windup * 0.95) {
        const side = f.sideStep * 3.2 * prof.speedMul;
        f.vx += Math.cos(f.yaw) * side;
        f.vz -= Math.sin(f.yaw) * side;
      }

      if (f.attackTime >= f.attack.duration) {
        f.attack = null;
        f.whiffRecovering = false;
      }
    } else {
      f.whiffRecovering = false;
      f.rig.setTrail(false, 0xffffff);
      const parrying = isParryCommitted(f);
      const guarding = isFightActive && !f.airborne && inp.guardHeld && !parrying;
      f.guardFactor = THREE.MathUtils.damp(f.guardFactor, guarding ? 1 : 0, 12, dt);

      const sprinting = tickSprint(
        f,
        isFightActive && inp.sprintHeld && moveMag > 0.3 && !f.airborne && !guarding && !parrying,
        dt
      );
      const maxSpd =
        (guarding || parrying ? 2.1 : f.exhaustedTimer > 0 ? 2.5 : sprinting ? 4.25 * SPRINT.speedMul : 4.25) *
        prof.speedMul * buffOf(f).speed *
        (f.hobbleTimer > 0 ? HOBBLED : 1) *
        ultimateDrag(opp);
      const tvx = isFightActive && moveMag > 0.05 ? wMoveX * maxSpd : 0;
      const tvz = isFightActive && moveMag > 0.05 ? wMoveZ * maxSpd : 0;
      // Little steering in the air: a jump is a commitment
      const grip = f.gliding ? 4 : f.airborne ? 1.6 : 10;
      f.vx = THREE.MathUtils.damp(f.vx, tvx, grip, dt);
      f.vz = THREE.MathUtils.damp(f.vz, tvz, grip, dt);

      // A sprint faces where it is going, which leaves the back open when running away
      const wantYaw = sprinting ? Math.atan2(wMoveX, wMoveZ) : Math.atan2(opp.x - f.x, opp.z - f.z);
      f.yaw += shortestAngle(f.yaw, wantYaw) * Math.min(1, dt * (sprinting ? 11 : 7.8));

      speedRatio = Math.hypot(f.vx, f.vz) / (4.25 * prof.speedMul * buffOf(f).speed);
      if (f.airborne) {
        anim = 'jump';
        animT = THREE.MathUtils.clamp(0.5 - f.vy / (2 * JUMP.speed), 0, 1);
      } else if (f.landTimer > 0) {
        anim = 'land';
        animT = 1 - f.landTimer / JUMP.landing;
      } else if (f.parryWindow > 0.04) {
        anim = 'parry';
        animT = Math.min(1, f.parryAge / 0.38);
      } else if (guarding && f.reaction.kind === 'block_hit' && f.reaction.time < BLOCK_HIT_TIME) {
        anim = 'block_hit';
        animT = reactionProgress(f.reaction);
      } else if (guarding) {
        anim = 'guard';
      } else if (f.exhaustedTimer > 0 && speedRatio < 0.25) {
        anim = 'exhausted';
      } else if (speedRatio > 0.14) {
        anim = 'run';
      }
    }

    f.x += f.vx * dt;
    f.z += f.vz * dt;
    resolveArenaObstacles(f, this.arena.pillars);

    writeMartialPose(f.ragdoll.target, f.x, f.y, f.z, f.yaw, f.scale, {
      anim,
      t: animT,
      speedRatio,
      verticalSpeed: f.vy,
      targetDist: Math.hypot(opp.x - f.x, opp.z - f.z),
      targetHeight: opp.ragdoll.pos[BONE.CHEST].y - f.y,
      time: this.simTime + f.id * 0.45,
      isBrute: prof.isHeavyBody,
      twoHanded: weapon.twoHanded,
      fighterClass: f.fighterClass,
      ragdollOut: f.ragdoll,
      weaponDirOut: f.ragdoll.weaponDir,
      weaponEdgeOut: f.ragdoll.weaponEdge,
      charge: f.charging ? f.charge : undefined,
      ...this.reactionPose(f),
    });

    f.rig.setHitFlash(f.hitFlash, 0xffffff);
  }

  private moveUltimate(f: Fighter, opp: Fighter, dt: number): void {
    trackUltimate(f, opp, dt);
    if (followRise(f)) this.landFighter(f);
    wheelRound(f, dt);
  }

  private reactionPose(f: Fighter) {
    const { hitPower, hitSide, hitLevel, hitBack, hitSeq, getupFrom } = f.reaction;
    return { hitPower, hitSide, hitLevel, hitBack, hitSeq, getupFrom };
  }

  private poseReaction(f: Fighter, anim: 'hit' | 'recoil' | 'stagger' | 'getup', t: number): void {
    writeMartialPose(f.ragdoll.target, f.x, f.y, f.z, f.yaw, f.scale, {
      anim,
      t,
      speedRatio: 0,
      time: this.simTime + f.id * 0.45,
      twoHanded: getWeaponSpec(f.fighterClass).twoHanded,
      fighterClass: f.fighterClass,
      ragdollOut: f.ragdoll,
      weaponDirOut: f.ragdoll.weaponDir,
      weaponEdgeOut: f.ragdoll.weaponEdge,
      ...this.reactionPose(f),
    });
  }

  /** Both sides of a throw; the thrower also drives the victim's position. */
  private updateGrapple(f: Fighter, opp: Fighter, inp: FighterInput, dt: number): void {
    const weapon = getWeaponSpec(f.fighterClass);
    let anim: Parameters<typeof writeMartialPose>[6]['anim'] = 'throw';
    let t = 0;

    if (f.throwState === 'held') {
      if (inp.parryPressed) {
        this.input.consume(f.binding, 'parry');
        f.throwBreak = true;
      }
      const gap = 0.52 * (f.scale + opp.scale);
      const k = Math.min(1, dt * 14);
      f.x += (opp.x + Math.sin(opp.yaw) * gap - f.x) * k;
      f.z += (opp.z + Math.cos(opp.yaw) * gap - f.z) * k;
      f.vx = 0;
      f.vz = 0;
      f.yaw = Math.atan2(opp.x - f.x, opp.z - f.z);
      anim = 'thrown';
      t = Math.min(1, f.throwTime / (THROW.releaseTime - THROW.grabTime));
    } else {
      const event = tickThrow(f, opp, dt);
      // Step into the grab, then plant the feet
      const step = f.throwState === 'reach' ? 3.6 : 0;
      f.yaw += shortestAngle(f.yaw, Math.atan2(opp.x - f.x, opp.z - f.z)) * Math.min(1, dt * (step ? 9 : 0));
      f.vx = Math.sin(f.yaw) * step;
      f.vz = Math.cos(f.yaw) * step;
      if (event === 'grabbed') {
        this.audio.playBlock();
        this.input.rumble(opp.binding, 0.5, 0.5, 140);
      } else if (event === 'broken') {
        this.breakThrow(f, opp);
      } else if (event === 'released') {
        this.releaseThrow(f, opp);
      }
      if (f.throwState === 'miss') {
        anim = 'throw_miss';
        t = f.throwTime / THROW.missDuration;
      } else {
        t = Math.min(1, f.throwTime / THROW.duration);
      }
    }

    f.ragdoll.poseBlend = 0.9;
    f.x += f.vx * dt;
    f.z += f.vz * dt;
    resolveArenaObstacles(f, this.arena.pillars);
    writeMartialPose(f.ragdoll.target, f.x, f.y, f.z, f.yaw, f.scale, {
      anim,
      t,
      speedRatio: 0,
      time: this.simTime + f.id * 0.45,
      isBrute: FIGHTER_PROFILES[f.fighterClass].isHeavyBody,
      twoHanded: weapon.twoHanded,
      fighterClass: f.fighterClass,
      ragdollOut: f.ragdoll,
      weaponDirOut: f.ragdoll.weaponDir,
      weaponEdgeOut: f.ragdoll.weaponEdge,
    });
    f.rig.setTrail(false, 0xffffff);
    f.rig.setHitFlash(f.hitFlash, 0xffffff);
  }

  private breakThrow(f: Fighter, opp: Fighter): void {
    const nx = Math.sin(f.yaw);
    const nz = Math.cos(f.yaw);
    f.recoverTimer = 0.32;
    opp.recoverTimer = 0.22;
    react(f, 'recoil', f.recoverTimer, 0.7);
    react(opp, 'recoil', opp.recoverTimer, 0.4);
    f.vx = -nx * 5;
    f.vz = -nz * 5;
    opp.vx = nx * 5;
    opp.vz = nz * 5;
    this.audio.playBlock();
    this.effects.spawnDust((f.x + opp.x) * 0.5, (f.z + opp.z) * 0.5, 8, 2.6);
    this.addCallout(opp.x, 2.35 * opp.scale, opp.z, 'BREAK FREE', '#38d6c4', 1.0);
  }

  private releaseThrow(f: Fighter, opp: Fighter): void {
    const nx = Math.sin(f.yaw);
    const nz = Math.cos(f.yaw);
    const dmg = Math.round(THROW.damage * DAMAGE_SCALE * FIGHTER_PROFILES[f.fighterClass].damageMul * (getTrait(f.fighterClass).throwDamage ?? 1));
    opp.hp = Math.max(this.minHp, opp.hp - dmg);
    opp.hitFlash = 1;
    opp.comboCount = 0;
    f.totalDamageDealt += dmg;
    addFocus(f, 10);
    addFocus(opp, dmg * 0.4);
    this.hitstopTimer = 0.06;
    this.shakeMag = Math.max(this.shakeMag, 0.4);
    this.audio.playHit(true, 1);
    this.input.rumble(f.binding, 0.3, 0.7, 150);
    this.input.rumble(opp.binding, 0.7, 1.0, 230);
    if (opp.hp <= 0) {
      this.knockOut(f, opp, nx, nz, 9, 5);
      return;
    }
    opp.ragdollTimer = 1.35;
    react(opp, 'down');
    opp.juggled = true;
    opp.ragdoll.poseBlend = 0;
    opp.ragdoll.applyImpulse(nx * 4.5, 2.6, nz * 4.5, -1, 0.016);
    opp.ragdoll.topple(nx, nz, 7);
    opp.vx = nx * 4.4;
    opp.vz = nz * 4.4;
    this.addCallout(opp.x, 2.2 * opp.scale, opp.z, `${dmg}`, '#fb923c', 1.15, 'THROW');
  }

  /** Colour of what flies up from the ground. */
  private grit(): number {
    return onWater() ? 0xdaf5f2 : 0xd8cbb8;
  }

  private landFighter(f: Fighter): void {
    f.ragdoll.poseBlend = 0.94;
    if (f.attack?.id === 'air_heavy') {
      this.audio.playUltimateSlam();
      this.shakeMag = Math.max(this.shakeMag, 0.34);
      const px = f.x + Math.sin(f.yaw) * 1.1;
      const pz = f.z + Math.cos(f.yaw) * 1.1;
      this.effects.spawnDust(px, pz, 12, 3.6);
      this.effects.spawnBurst(px, 0.12, pz, 12, this.grit(), 6.5, -13, 0.36, 1.0);
    } else {
      if (onWater()) this.audio.playWade(1);
      else this.audio.playLand();
      this.effects.spawnDust(f.x, f.z, f.attack ? 7 : 4, 1.8);
    }
  }

  /**
   * Side view that stays calm: it ignores small shifts, turns slowly, and never swings round
   * when the fighters swap sides, because either side of the line is an equally good view.
   */
  private updateDuelCamera(f0: Fighter, f1: Fighter, midX: number, midZ: number, sep: number, dt: number): void {
    let off = shortestAngle(this.duelCamSide, -Math.atan2(f1.z - f0.z, f1.x - f0.x));
    if (off > Math.PI / 2) off -= Math.PI;
    else if (off < -Math.PI / 2) off += Math.PI;
    // Up close the line between them is jittery and matters less
    const slack = sep < 2 ? 0.7 : 0.38;
    const excess = Math.sign(off) * Math.max(0, Math.abs(off) - slack);
    const turn = THREE.MathUtils.clamp(excess * 1.5, -DUEL_TURN_MAX, DUEL_TURN_MAX);
    this.duelCamTurn = THREE.MathUtils.damp(this.duelCamTurn, turn, 3, dt);
    this.duelCamSide += this.duelCamTurn * dt;

    this.camFocus.x = THREE.MathUtils.damp(this.camFocus.x, midX, 4.5, dt);
    this.camFocus.z = THREE.MathUtils.damp(this.camFocus.z, midZ, 4.5, dt);
    this.camFocus.y = THREE.MathUtils.damp(this.camFocus.y, 1.26 + Math.max(f0.y, f1.y) * 0.12, 4, dt);
    // Pull back quickly enough to keep both in frame, come in slowly
    const dist = THREE.MathUtils.clamp(6.9 + sep * 0.6, 7.6, 14.8);
    this.duelCamDist = THREE.MathUtils.damp(this.duelCamDist, dist, dist > this.duelCamDist ? 3.5 : 1.1, dt);

    _camDesired.set(
      this.camFocus.x + Math.sin(this.duelCamSide) * this.duelCamDist,
      THREE.MathUtils.clamp(1.2 + this.duelCamDist * 0.12, 1.9, 3.4),
      this.camFocus.z + Math.cos(this.duelCamSide) * this.duelCamDist
    );
    _camLook.copy(this.camFocus);
  }

  private updateCamera(dt: number): void {
    const f0 = this.fighters[0];
    const f1 = this.fighters[1];
    const midX = (f0.x + f1.x) * 0.5;
    const midZ = (f0.z + f1.z) * 0.5;
    const sep = Math.hypot(f1.x - f0.x, f1.z - f0.z);

    if (this.phase === 'home') {
      const sway = Math.sin(this.simTime * 0.22) * 0.22;
      _camDesired.set(Math.sin(sway) * MENU.distance, 1.75, Math.cos(sway) * MENU.distance);
      _camLook.set(0, 1.02, 0);
    } else if (this.cameraStyle === 'chase' && this.mode !== 'local') {
      const inp0 = this.input.sample(f0.binding, dt);
      this.chaseYaw += inp0.camYawDelta;
      this.chasePitch = THREE.MathUtils.clamp(this.chasePitch + inp0.camPitchDelta, 0.08, 0.65);
      const toOppYaw = Math.atan2(f1.x - f0.x, f1.z - f0.z);
      const desiredYaw = toOppYaw + Math.PI;
      const chaseTurn = shortestAngle(this.chaseYaw, desiredYaw) * 1.6;
      this.chaseYaw += THREE.MathUtils.clamp(chaseTurn, -CHASE_TURN_MAX, CHASE_TURN_MAX) * dt;
      const dist = 6.2;
      _camDesired.set(
        f0.x + Math.sin(this.chaseYaw) * Math.cos(this.chasePitch) * dist,
        Math.max(1.4, 1.55 + Math.sin(this.chasePitch) * dist),
        f0.z + Math.cos(this.chaseYaw) * Math.cos(this.chasePitch) * dist
      );
      _camLook.set(THREE.MathUtils.lerp(f0.x, f1.x, 0.35), 1.35, THREE.MathUtils.lerp(f0.z, f1.z, 0.35));
    } else {
      this.updateDuelCamera(f0, f1, midX, midZ, sep, dt);
    }

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camDesired.x, 9, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camDesired.y, 9, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camDesired.z, 9, dt);

    this.shakeMag = Math.max(0, this.shakeMag - dt * 2.2);
    // A short soft nudge instead of noise, which is tiring to watch
    const nudge = Math.min(this.shakeMag, 0.6) * SHAKE_SCALE;
    _camLook.y += Math.sin(this.simTime * 41) * nudge;
    this.camera.lookAt(_camLook);

    this.fovPunch = THREE.MathUtils.damp(this.fovPunch, 0, 7, dt);
    const targetFov = BASE_FOV + this.fovPunch * FOV_PUNCH_SCALE;
    if (Math.abs(targetFov - this.currentFov) > 0.05) {
      this.currentFov = targetFov;
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
  }

  /** The winner finishes the swing and lands before taking the victory stance. */
  private settleWinner(): void {
    if (this.matchWinner === 'draw') return;
    const w = this.fighters[this.matchWinner];
    if (w.dead || w.attack || w.throwState || w.airborne) return;
    if (w.landTimer > 0 || w.ragdollTimer > 0 || w.staggerTimer > 0) return;
    w.victory = true;
  }

  private updateFinisher(): void {
    if (this.director.takeCaption() && this.matchWinner !== 'draw') {
      const w = this.fighters[this.matchWinner];
      this.showBanner(FINISHER_CAPTIONS[w.fighterClass], `${w.label} Wins the Match`, 2.4);
    }
    for (const f of this.fighters) {
      const inp = this.input.sample(f.binding, 0);
      if ((inp.lightPressed || inp.heavyPressed || inp.ultimatePressed) && this.director.skip()) {
        this.phaseTimer = Math.min(this.phaseTimer, 1);
      }
    }
  }

  /**
   * Draws every effect once, unseen, when a stage has loaded. The graphics driver finishes a shader only when it is
   * first used, which would otherwise stop the picture at the first hit, guard or special move.
   */
  private async warmEffects(): Promise<void> {
    if (!this.pipeline) return;
    await this.pipeline.prepare([this.scene], this.scene, this.camera);
    if (this.isDisposed || (this.phase !== 'home' && this.phase !== 'round_intro')) return;
    const extras = this.fighters.flatMap(({ rig }) => [rig.telegraphRing, rig.shieldMesh, rig.trailGroup]);
    const shown = extras.map((o) => o.visible);
    this.effects.setCompileWarmup(true);
    this.ultimateVfx.setCompileWarmup(true);
    for (const o of extras) o.visible = true;
    this.pipeline.drawUnseen(this.scene, this.camera);
    extras.forEach((o, i) => (o.visible = shown[i]));
    this.effects.setCompileWarmup(false);
    this.ultimateVfx.setCompileWarmup(false);
  }

  private stopCinematics(): void {
    this.director.reset(this.camera);
    this.ultimateVfx.reset();
    this.effects.reset();
    this.fistFire.reset();
  }

  /** Fight camera first, then whatever the director lays over it for this frame. */
  private updateView(dt: number): void {
    this.director.releaseCamera(this.camera);
    this.updateCamera(dt);
    this.director.applyCamera(this.camera, dt);
    this.arena.hider.update(this.camera.position, this.fighters[0], this.fighters[1], dt);
  }

  private updateSimulation(rawDt: number): void {
    this.input.tick(rawDt);

    if (this.input.pausePressed) {
      this.input.pausePressed = false;
      if (this.phase === 'fighting' || this.phase === 'paused') {
        this.togglePause();
        return;
      }
    }

    if (this.phase === 'paused') return;

    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - rawDt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt * HITSTOP_RATE);
      this.shakeMag = Math.max(0, this.shakeMag - rawDt * 1.4);
      this.updateView(rawDt); // The freeze is for the fighters; a camera that stops too reads as lag
      return;
    }

    this.director.update(rawDt);
    const dt = rawDt * this.timeScale * this.director.timeScale;
    const f0 = this.fighters[0];
    const f1 = this.fighters[1];

    if (this.phase === 'round_intro') {
      this.phaseTimer -= rawDt;
      if (this.phaseTimer <= 0 && (this.preparing === 0 || this.phaseTimer < -StrikeboundEngine.LONGEST_WAIT)) {
        this.phase = 'fighting';
        this.showBanner('Fight!', '', 0.9);
      }
    } else if (this.phase === 'fighting') {
      // No clock: a round lasts until somebody is knocked out
    } else if (this.phase === 'round_end') {
      this.phaseTimer -= rawDt;
      this.settleWinner();
      this.updateFinisher();
      if (this.phaseTimer < 2.1) {
        this.timeScale = THREE.MathUtils.damp(this.timeScale, 1.0, 3.5, rawDt);
      }
      if (this.phaseTimer <= 0) {
        if (f0.roundsWon >= this.roundsToWin || f1.roundsWon >= this.roundsToWin) {
          this.phase = 'match_end';
          this.timeScale = 1.0;
          this.input.setMode(false, false, false);
          this.matchWinner = f0.roundsWon > f1.roundsWon ? 0 : 1;
          this.audio.playGong(true);
        } else {
          this.roundNumber++;
          this.startRound();
        }
      }
    } else if (this.phase === 'match_end') {
      this.settleWinner();
    }

    const i0 =
      this.phase === 'fighting'
        ? this.input.sample(f0.binding, dt)
        : this.input.sample('cpu', dt);
    const i1 =
      this.phase === 'fighting'
        ? f1.binding === 'cpu'
          ? this.mode === 'training'
            ? this.training.dummyInput(f1, f0, this.camera, this.difficulty, dt)
            : computeEnemyAiInput(f1, f0, this.camera, this.difficulty, true, dt)
          : this.input.sample(f1.binding, dt)
        : this.input.sample('cpu', dt);

    if (this.phase === 'home') {
      for (const f of this.fighters) {
        // Side by side, facing the player
        const x = f.id === 0 ? -MENU.apart : MENU.apart;
        f.ragdoll.translate(x - f.x, 0, -f.z);
        f.x = x;
        f.z = 0;
        f.yaw = f.id === 0 ? MENU.turn : -MENU.turn;
        f.ragdoll.poseBlend = 0.94;
        writeMartialPose(f.ragdoll.target, f.x, f.y, f.z, f.yaw, f.scale, {
          anim: 'idle',
          t: 0,
          speedRatio: 0,
          time: this.simTime + f.id * 0.45,
          twoHanded: getWeaponSpec(f.fighterClass).twoHanded,
          fighterClass: f.fighterClass,
          ragdollOut: f.ragdoll,
          weaponDirOut: f.ragdoll.weaponDir,
          weaponEdgeOut: f.ragdoll.weaponEdge,
        });
      }
    } else {
      this.updateFighter(f0, f1, i0, dt);
      this.updateFighter(f1, f0, i1, dt);

      // Simultaneous clash check BEFORE individual damage resolution!
      if (this.phase === 'fighting' && checkSimultaneousClash(f0, f1)) {
        this.triggerBladeClash(f0, f1);
      } else if (this.phase === 'fighting') {
        this.resolveAttackHit(f0, f1);
        this.resolveAttackHit(f1, f0);
      }
      if (this.mode === 'training' && this.phase === 'fighting') this.updateTraining(i0, dt);

      separateFighters(f0, f1);
    }

    const fixedStep = 1 / 60;
    this.physicsAcc = Math.min(this.physicsAcc + dt, fixedStep * 3);
    let substeps = 0;
    while (this.physicsAcc >= fixedStep && substeps < 3) {
      substeps++;
      for (const f of this.fighters) {
        this.smoother.capture(f);
        f.ragdoll.step(
          fixedStep,
          this.arena.pillars,
          this.simTime,
          0.9,
          0.35,
          (bx, by, bz) => {
            this.effects.spawnBurst(bx, by, bz, 8, this.grit(), 5.2, -12, 0.34, 0.92);
            this.effects.spawnDust(bx, bz, 5, 2.0);
            this.audio.playHit(false, 1);
            this.shakeMag = Math.max(this.shakeMag, 0.14);
          },
          (gx, _gy, gz) => {
            this.effects.spawnDust(gx, gz, 6, 2.6);
            this.shakeMag = Math.max(this.shakeMag, 0.11);
          }
        );
      }
      f0.ragdoll.collideWith(f1.ragdoll);
      this.physicsAcc -= fixedStep;
    }

    this.arena.update(this.simTime);
    this.wading.update(this.fighters, dt, (x, z, speed) => {
      this.audio.playWade(Math.min(0.9, speed * 0.11));
      if (speed > 3) this.effects.spawnSplash(x, z, 5, 1.6, 0.12);
    });
    this.effects.update(dt);
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      c.wy += c.vy * dt;
      c.vy *= 0.92;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }

    const slowed = dt < rawDt * 0.8;
    if (slowed) for (const f of this.fighters) this.smoother.blend(f, this.physicsAcc / fixedStep);
    this.updateView(rawDt);

    for (const f of this.fighters) {
      const windProg =
        f.attack && f.attackTime < f.attack.windup
          ? f.attackTime / Math.max(0.05, f.attack.windup)
          : 0;
      const isParryWin = windProg > 0.52;
      f.rig.syncFromRagdoll(
        f.ragdoll,
        f.yaw,
        f.guardFactor,
        f.parryFlash,
        f.focus >= f.maxFocus,
        this.phase === 'fighting' && f.attack?.id !== 'ultimate' ? windProg : 0, // Ultimates cannot be parried
        isParryWin,
        this.camera.position,
        dt
      );
      const { color, hot } = FORMS[f.fighterClass];
      f.rig.setForm(Math.max(formGlow(f), this.ultimateVfx.glow(f)), color, hot);
    }
    if (slowed) for (const f of this.fighters) this.smoother.restore(f);
    this.ultimateVfx.update(this.fighters, this.camera, dt);
    this.fistFire.update(this.fighters, dt);
  }

  /** Calls up the form: a breath in which nothing can touch the fighter, then the rival is pushed off. */
  private awaken(f: Fighter): void {
    startAwaken(f);
    const { name, color, kind } = FORMS[f.fighterClass];
    this.ultimateVfx.awaken(f);
    this.audio.playAwaken();
    this.input.rumble(f.binding, 0.7, 0.9, 500);
    this.addCallout(f.x, 2.7 * f.scale, f.z, name.toUpperCase(), `#${color.toString(16).padStart(6, '0')}`, 1.35, FORM_BLURB[kind]);
  }

  private poseAwakening(f: Fighter, opp: Fighter, dt: number): void {
    const at = AWAKEN.rise - f.formRise;
    f.ragdoll.poseBlend = 0.94;
    f.vx = f.vz = 0;
    f.yaw += shortestAngle(f.yaw, Math.atan2(opp.x - f.x, opp.z - f.z)) * Math.min(1, dt * 9);
    writeMartialPose(f.ragdoll.target, f.x, f.y, f.z, f.yaw, f.scale, {
      anim: 'victory',
      t: 0,
      speedRatio: 0,
      time: this.simTime,
      twoHanded: getWeaponSpec(f.fighterClass).twoHanded,
      fighterClass: f.fighterClass,
      ragdollOut: f.ragdoll,
      weaponDirOut: f.ragdoll.weaponDir,
      weaponEdgeOut: f.ragdoll.weaponEdge,
    });
    f.rig.setTrail(false, 0xffffff);
    f.rig.setHitFlash(0);
    if (at < AWAKEN.burst || at - dt >= AWAKEN.burst) return;
    const dx = opp.x - f.x;
    const dz = opp.z - f.z;
    const dist = Math.hypot(dx, dz) || 1;
    if (dist > AWAKEN.reach || opp.dead || opp.iframes > 0 || opp.throwState || opp.attack?.id === 'ultimate') return;
    opp.vx += (dx / dist) * AWAKEN.push;
    opp.vz += (dz / dist) * AWAKEN.push;
    if (opp.airborne || opp.ragdollTimer > 0) return;
    opp.attack = null;
    opp.recoverTimer = Math.max(opp.recoverTimer, 0.4);
    react(opp, 'recoil', opp.recoverTimer, 0.9);
  }

  private toFighterHud(f: Fighter, opp: Fighter, w: number, h: number): FighterHudState {
    const head = f.ragdoll.pos[BONE.HEAD];
    _proj.set(head.x, head.y + 0.52 * f.scale, head.z);
    _proj.project(this.camera);
    const vis = _proj.z >= -1 && _proj.z <= 1;
    const dist = Math.hypot(opp.x - f.x, opp.z - f.z);
    const prof = FIGHTER_PROFILES[f.fighterClass];
    return {
      id: f.id,
      label: f.label,
      fighterClass: f.fighterClass,
      className: prof.name,
      accentHex: f.id === 0 ? '#2de1c2' : '#f05d4f',
      binding: f.binding,
      hp: Math.ceil(f.hp),
      maxHp: f.maxHp,
      stamina: Math.round(f.stamina),
      maxStamina: f.maxStamina,
      posture: Math.round(f.posture),
      maxPosture: f.maxPosture,
      focus: Math.round(f.focus),
      maxFocus: f.maxFocus,
      formName: FORMS[f.fighterClass].name,
      formRatio: f.formRise > 0 ? 1 : f.formTimer / AWAKEN.length,
      formReady: f.focus >= AWAKEN.cost && !isAwake(f),
      flashCharges: f.flashCharges,
      flashProgress: f.flashTimer / FLASH.recharge,
      exhausted: f.exhaustedTimer > 0,
      guarding: f.guardFactor > 0.4,
      staggered: f.staggerTimer > 0,
      roundsWon: f.roundsWon,
      comboCount: f.comboCount,
      comboTimerRatio: Math.max(0, f.comboTimer / this.COMBO_WINDOW),
      comboRank: getComboRank(f.comboCount),
      lastMoveName: f.lastMoveName,
      parryFlash: f.parryFlash,
      riposteReady: opp.staggerTimer > 0 && dist < 4.8 && !f.dead,
      screenX: (_proj.x + 1) * 0.5 * w,
      screenY: (-_proj.y + 1) * 0.5 * h,
      screenVisible: vis,
    };
  }

  private pushHud(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const f0 = this.fighters[0];
    const f1 = this.fighters[1];

    const callouts: FloatingCallout[] = [];
    for (const c of this.callouts) {
      _proj.set(c.wx, c.wy, c.wz);
      _proj.project(this.camera);
      if (_proj.z > 1 || _proj.z < -1) continue;
      callouts.push({
        id: c.id,
        text: c.text,
        sub: c.sub,
        x: (_proj.x + 1) * 0.5 * w,
        y: (-_proj.y + 1) * 0.5 * h,
        color: c.color,
        scale: c.scale,
        alpha: Math.min(1, (c.life / c.maxLife) * 1.45),
      });
    }

    const bannerAlpha =
      this.bannerTimer > 0
        ? Math.min(1, this.bannerTimer * 1.6, (this.bannerDuration - this.bannerTimer) * 4 + 0.08)
        : 0;

    const stats: MatchStats = {
      p1Damage: f0.totalDamageDealt,
      p2Damage: f1.totalDamageDealt,
      p1Parries: f0.totalParries,
      p2Parries: f1.totalParries,
      p1MaxCombo: f0.maxCombo,
      p2MaxCombo: f1.maxCombo,
      winner: this.matchWinner,
    };

    this.onHud({
      phase: this.phase,
      mode: this.mode,
      difficulty: this.difficulty,
      cameraStyle: this.cameraStyle,
      stage: this.stage,
      roundNumber: this.roundNumber,
      roundsToWin: this.roundsToWin,
      p1: this.toFighterHud(f0, f1, w, h),
      p2: this.toFighterHud(f1, f0, w, h),
      gamepadCount: this.input.gamepadCount,
      muted: this.audio.muted,
      callouts,
      bannerText: this.bannerText,
      bannerSub: this.bannerSub,
      bannerAlpha,
      stats,
      training: this.mode === 'training' ? this.training.hud(f0, f1) : null,
    });
  }

  private onFrame(rawDt: number): void {
    this.simTime += rawDt;
    this.updateSimulation(rawDt);
    this.environment.setDim(this.director.dim);
    this.environment.update(this.simTime);
    this.effects.syncView(this.camera, this.sunLight, this.scene.environmentIntensity);
    if (this.pipeline) {
      const budget = this.pipeline.effectsBudget;
      this.effects.density = budget;
      this.ultimateVfx.rich = budget >= 0.5;
      this.pipeline.focus = this.director.focus;
      this.pipeline.focusDistance = this.director.focusDistance;
      this.pipeline.exposure = this.environment.exposure;
      this.pipeline.grade.copy(this.environment.grade);
      this.pipeline.render(this.scene, this.camera, this.simTime);
    } else {
      this.renderer.toneMappingExposure = this.environment.exposure;
      this.renderer.render(this.scene, this.camera);
    }

    this.audio.music.follow(this.phase, this.stage);

    this.hudTimer += rawDt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.pushHud();
    }
  }

  public dispose(): void {
    this.isDisposed = true;
    this.loop.stop();
    window.removeEventListener('resize', this.onResizeBound);
    for (const e of ['pointerdown', 'keydown']) window.removeEventListener(e, this.wakeAudio);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.input.detach();
    for (const f of this.fighters) {
      this.dropOutgoing(f.id);
      this.removeRig(f.rig);
    }
    this.effects.dispose();
    this.fistFire.dispose();
    this.ultimateVfx.dispose();
    this.arena.dispose();
    this.environment.dispose();
    this.pipeline?.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
