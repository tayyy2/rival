import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ARENA_RADIUS,
  ATTACK_DEFS,
  AiDifficulty,
  AttackDef,
  AttackKind,
  CameraStyle,
  ComboRank,
  FIGHTER_PROFILES,
  FighterClass,
  FighterHudState,
  FloatingCallout,
  GameMode,
  GamePhase,
  HudSnapshot,
  InputBinding,
  MatchStats,
  STAGE_CONFIGS,
  StageId,
} from './types';
import { ArenaTextures, createArenaTextures } from './textures';
import { ArenaBuild, buildArena } from './arena';
import { ActiveRagdoll, BONE, writeMartialPose } from './ragdoll';
import { StickmanVisualRig } from './stickmanMesh';
import { CombatAudio } from './audio';
import { CombatEffects } from './effects';
import { FighterInput, LocalInputRouter } from './input';

const _proj = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _aiRight = new THREE.Vector3();
const _aiFwd = new THREE.Vector3();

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

interface Fighter {
  id: 0 | 1;
  label: string;
  fighterClass: FighterClass;
  binding: InputBinding;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  staminaDelay: number;
  exhaustedTimer: number;
  posture: number;
  maxPosture: number;
  focus: number;
  maxFocus: number;
  roundsWon: number;
  scale: number;
  ragdoll: ActiveRagdoll;
  rig: StickmanVisualRig;
  hitFlash: number;
  guardFactor: number;
  parryWindow: number;
  parryCooldown: number;
  parryFlash: number;
  iframes: number;
  dodgeTimer: number;
  dodgeDirX: number;
  dodgeDirZ: number;
  postDodgeWindow: number;
  staggerTimer: number;
  ragdollTimer: number;
  recoverTimer: number;
  dead: boolean;
  victory: boolean;
  attack: AttackDef | null;
  attackTime: number;
  didHitThisSwing: boolean;
  multiHitIdx: number;
  comboStep: number;
  comboChainTimer: number;
  comboCount: number;
  comboTimer: number;
  lastMoveName: string;
  // AI brain state
  aiDecisionTimer: number;
  aiStrafeDir: number;
  aiGuardTimer: number;
  aiWantAttack: boolean;
  // Match stats
  totalDamageDealt: number;
  totalParries: number;
  maxCombo: number;
}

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
  private textures: ArenaTextures;
  private arena: ArenaBuild;
  private effects: CombatEffects;
  private audio = new CombatAudio();
  private input = new LocalInputRouter();

  private frameId = 0;
  private disposed = false;
  private lastTs = 0;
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

  // Round State
  private roundNumber = 1;
  private roundTimer = 99;
  private phaseTimer = 0;
  private timeScale = 1.0;
  private hitstopTimer = 0;
  private shakeMag = 0;
  private fovPunch = 0;
  private currentFov = 50;
  private bannerText = '';
  private bannerSub = '';
  private bannerTimer = 0;
  private bannerDuration = 2.0;
  private matchWinner: 0 | 1 | 'draw' = 'draw';

  // Camera state
  private duelCamSide = 0; // Perpendicular angle around midpoint
  private chaseYaw = Math.PI * 0.5;
  private chasePitch = 0.24;

  // Fighters & VFX
  private fighters: [Fighter, Fighter];
  private callouts: InternalCallout[] = [];

  private onResizeBound: () => void;
  private onContextLostBound: (e: Event) => void;

  private readonly COMBO_WINDOW = 3.5;

  constructor(container: HTMLElement, onHud: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHud = onHud;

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
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );

    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    const stCfg = STAGE_CONFIGS[this.stage];
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(stCfg.fogColor);
    this.scene.fog = new THREE.FogExp2(stCfg.fogColor, stCfg.fogDensity);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(50, w / Math.max(1, h), 0.15, 340);

    this.hemiLight = new THREE.HemisphereLight(stCfg.hemiSky, stCfg.hemiGround, stCfg.hemiIntensity);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(stCfg.sunColor, stCfg.sunIntensity);
    this.sunLight.position.set(...stCfg.sunPos);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 75;
    this.sunLight.shadow.camera.left = -22;
    this.sunLight.shadow.camera.right = 22;
    this.sunLight.shadow.camera.top = 22;
    this.sunLight.shadow.camera.bottom = -22;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(stCfg.rimColor, stCfg.rimIntensity);
    this.rimLight.position.set(-18, 12, 20);
    this.scene.add(this.rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createArenaTextures(maxAniso);
    this.arena = buildArena(this.textures, this.stage);
    this.scene.add(this.arena.group);

    this.effects = new CombatEffects();
    this.scene.add(this.effects.group);

    this.fighters = [
      this.createFighter(0, this.p1Class, this.p1Binding),
      this.createFighter(1, this.p2Class, this.p2Binding),
    ];
    this.positionFightersForRound();

    this.input.attach(this.renderer.domElement);
    this.autoAssignBindings();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.onResizeBound = this.handleResize.bind(this);
    this.onContextLostBound = (e: Event) => e.preventDefault();
    window.addEventListener('resize', this.onResizeBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);

    this.lastTs = performance.now();
    this.pushHud();
    this.scheduleNextTick();
  }

  private createFighter(slot: 0 | 1, fighterClass: FighterClass, binding: InputBinding): Fighter {
    const profile = FIGHTER_PROFILES[fighterClass];
    const ragdoll = new ActiveRagdoll(profile.scale, fighterClass === 'ronin' || fighterClass === 'vanguard');
    const rig = new StickmanVisualRig({
      playerSlot: slot,
      fighterClass,
      scale: profile.scale,
      metalRoughMap: this.textures.metalRough,
      contactShadowMap: this.textures.contactShadow,
    });
    this.scene.add(rig.group);
    this.scene.add(rig.trailMesh);
    if (rig.scarfMesh) this.scene.add(rig.scarfMesh);

    const startX = slot === 0 ? -3.8 : 3.8;
    const startYaw = slot === 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    ragdoll.resetAt(startX, 0, 0);

    return {
      id: slot,
      label: slot === 0 ? 'P1' : this.mode === 'cpu' ? 'CPU' : 'P2',
      fighterClass,
      binding,
      x: startX,
      z: 0,
      vx: 0,
      vz: 0,
      yaw: startYaw,
      hp: profile.maxHp,
      maxHp: profile.maxHp,
      stamina: 100,
      maxStamina: 100,
      staminaDelay: 0,
      exhaustedTimer: 0,
      posture: 100,
      maxPosture: 100,
      focus: 0,
      maxFocus: 100,
      roundsWon: 0,
      scale: profile.scale,
      ragdoll,
      rig,
      hitFlash: 0,
      guardFactor: 0,
      parryWindow: 0,
      parryCooldown: 0,
      parryFlash: 0,
      iframes: 0,
      dodgeTimer: 0,
      dodgeDirX: 0,
      dodgeDirZ: 0,
      postDodgeWindow: 0,
      staggerTimer: 0,
      ragdollTimer: 0,
      recoverTimer: 0,
      dead: false,
      victory: false,
      attack: null,
      attackTime: 0,
      didHitThisSwing: false,
      multiHitIdx: 0,
      comboStep: 0,
      comboChainTimer: 0,
      comboCount: 0,
      comboTimer: 0,
      lastMoveName: '',
      aiDecisionTimer: 0.3,
      aiStrafeDir: slot === 0 ? 1 : -1,
      aiGuardTimer: 0,
      aiWantAttack: false,
      totalDamageDealt: 0,
      totalParries: 0,
      maxCombo: 0,
    };
  }

  private rebuildFighterRig(slot: 0 | 1, newClass: FighterClass): void {
    const old = this.fighters[slot];
    const wins = old.roundsWon;
    const binding = old.binding;
    const x = old.x;
    const z = old.z;
    const yaw = old.yaw;

    this.scene.remove(old.rig.group);
    this.scene.remove(old.rig.trailMesh);
    if (old.rig.scarfMesh) this.scene.remove(old.rig.scarfMesh);
    old.rig.dispose();

    const fresh = this.createFighter(slot, newClass, binding);
    fresh.roundsWon = wins;
    fresh.x = x;
    fresh.z = z;
    fresh.yaw = yaw;
    fresh.ragdoll.resetAt(x, 0, z);
    this.fighters[slot] = fresh;
  }

  private autoAssignBindings(): void {
    const pads = this.input.refreshGamepadCount();
    if (this.mode === 'cpu') {
      if (this.p1Binding !== 'kbm' && this.p1Binding !== 'pad0') {
        this.p1Binding = pads >= 1 ? 'pad0' : 'kbm';
      }
      if (this.p1Binding === 'pad0' && pads < 1) {
        this.p1Binding = 'kbm';
      }
      this.p2Binding = 'cpu';
    } else {
      // Local 2P smart defaults:
      // 2+ pads -> P1 = Pad 1, P2 = Pad 2
      // 1 pad   -> P1 = Keyboard, P2 = Pad 1
      // 0 pads  -> P1 = WASD, P2 = Arrows + I/O/P
      if (pads >= 2) {
        this.p1Binding = 'pad0';
        this.p2Binding = 'pad1';
      } else if (pads === 1) {
        this.p1Binding = 'kbm';
        this.p2Binding = 'pad0';
      } else {
        this.p1Binding = 'kbm';
        this.p2Binding = 'arrows';
      }
    }
    this.fighters[0].binding = this.p1Binding;
    this.fighters[1].binding = this.p2Binding;
    this.fighters[1].label = this.mode === 'cpu' ? 'CPU' : 'P2';
  }

  // Public Configuration Methods for Home Page
  public setMode(mode: GameMode): void {
    this.mode = mode;
    if (mode === 'local') this.cameraStyle = 'duel';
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
    this.effects.spawnRing(this.fighters[slot].x, 0.08, this.fighters[slot].z, slot === 0 ? 0x2de1c2 : 0xf05d4f, 0.3, 1.8, 0.4);
    this.pushHud();
  }

  public cycleBinding(slot: 0 | 1): void {
    const pads = this.input.refreshGamepadCount();
    const options: InputBinding[] = ['kbm'];
    if (this.mode === 'local') options.push('arrows');
    if (pads >= 1) options.push('pad0');
    if (pads >= 2) options.push('pad1');

    if (this.mode === 'cpu' && slot === 1) return;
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
    const cfg = STAGE_CONFIGS[stageId];
    this.arena.setStage(stageId, this.scene);
    this.sunLight.color.setHex(cfg.sunColor);
    this.sunLight.intensity = cfg.sunIntensity;
    this.sunLight.position.set(...cfg.sunPos);
    this.hemiLight.color.setHex(cfg.hemiSky);
    this.hemiLight.groundColor.setHex(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity;
    this.rimLight.color.setHex(cfg.rimColor);
    this.rimLight.intensity = cfg.rimIntensity;
    this.pushHud();
  }

  private positionFightersForRound(): void {
    const f0 = this.fighters[0];
    const f1 = this.fighters[1];
    f0.x = -3.6;
    f0.z = 0;
    f0.vx = 0;
    f0.vz = 0;
    f0.yaw = Math.PI * 0.5;
    f1.x = 3.6;
    f1.z = 0;
    f1.vx = 0;
    f1.vz = 0;
    f1.yaw = -Math.PI * 0.5;

    for (const f of this.fighters) {
      f.hp = f.maxHp;
      f.stamina = f.maxStamina;
      f.staminaDelay = 0;
      f.exhaustedTimer = 0;
      f.posture = f.maxPosture;
      f.dead = false;
      f.victory = false;
      f.attack = null;
      f.attackTime = 0;
      f.dodgeTimer = 0;
      f.iframes = 0;
      f.guardFactor = 0;
      f.parryWindow = 0;
      f.parryCooldown = 0;
      f.parryFlash = 0;
      f.staggerTimer = 0;
      f.ragdollTimer = 0;
      f.recoverTimer = 0;
      f.hitFlash = 0;
      f.comboStep = 0;
      f.comboCount = 0;
      f.comboTimer = 0;
      f.ragdoll.poseBlend = 0.94;
      f.ragdoll.resetAt(f.x, 0, f.z);
      f.rig.resetTrailAt(f.x, 1.2, f.z);
      f.rig.setHitFlash(0);
    }
    this.duelCamSide = 0;
    this.chaseYaw = -Math.PI * 0.5;
    this.callouts = [];
  }

  public startMatch(): void {
    this.audio.unlock();
    this.autoAssignBindings();
    this.roundNumber = 1;
    this.fighters[0].roundsWon = 0;
    this.fighters[1].roundsWon = 0;
    this.fighters[0].focus = 0;
    this.fighters[1].focus = 0;
    this.fighters[0].totalDamageDealt = 0;
    this.fighters[1].totalDamageDealt = 0;
    this.fighters[0].totalParries = 0;
    this.fighters[1].totalParries = 0;
    this.fighters[0].maxCombo = 0;
    this.fighters[1].maxCombo = 0;
    this.matchWinner = 'draw';
    this.startRound();
  }

  private startRound(): void {
    this.positionFightersForRound();
    this.roundTimer = 99;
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
    this.showBanner(title, 'Ready', 1.55);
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
    this.pushHud();
  }

  public togglePause(): void {
    if (this.phase === 'fighting') {
      this.phase = 'paused';
      this.input.setMode(false, false, false);
      this.pushHud();
    } else if (this.phase === 'paused') {
      this.phase = 'fighting';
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
    this.renderer.setSize(w, h);
  }

  private spendStamina(f: Fighter, cost: number): boolean {
    if (f.exhaustedTimer > 0) {
      if (f.binding !== 'cpu') this.audio.playExhausted();
      return false;
    }
    if (f.stamina < Math.max(8, cost * 0.42)) {
      f.exhaustedTimer = 0.7;
      f.staminaDelay = 0.85;
      if (f.binding !== 'cpu') this.audio.playExhausted();
      this.addCallout(f.x, 2.25 * f.scale, f.z, 'LOW STAMINA', '#f59e0b', 0.82);
      return false;
    }
    f.stamina = Math.max(0, f.stamina - cost);
    f.staminaDelay = 0.68;
    if (f.stamina <= 0.1) f.exhaustedTimer = 0.62;
    return true;
  }

  private startAttack(f: Fighter, opp: Fighter, kind: AttackKind): void {
    const def = ATTACK_DEFS[kind];
    if (kind !== 'ultimate' && !this.spendStamina(f, def.staminaCost)) return;

    f.attack = def;
    f.attackTime = 0;
    f.didHitThisSwing = false;
    f.multiHitIdx = 0;
    f.lastMoveName = def.name;
    f.guardFactor = 0;
    f.parryWindow = 0;

    // Auto-face opponent on attack initiation for crisp martial arts feel
    if (!opp.dead) {
      f.yaw = Math.atan2(opp.x - f.x, opp.z - f.z);
    }

    if (kind === 'ultimate') {
      f.focus = 0;
      f.iframes = def.duration + 0.15;
      this.hitstopTimer = 0.068;
      this.fovPunch = 10;
      this.shakeMag = Math.max(this.shakeMag, 0.56);
      this.audio.playUltimate();
      this.input.rumble(f.binding, 0.8, 1.0, 400);
      const col = f.id === 0 ? 0x2de1c2 : 0xffb703;
      this.effects.spawnRing(f.x, 0.18, f.z, col, 0.6, 7.2, 0.6);
      this.effects.spawnRing(f.x, 1.2, f.z, 0xffd166, 0.4, 5.2, 0.45, true);
      this.addCallout(f.x, 2.55 * f.scale, f.z, 'SOLAR TEMPEST', '#ffd166', 1.32);
    } else {
      this.audio.playWhoosh(def.isHeavy, kind === 'light2' ? 1.18 : kind === 'light3' ? 0.92 : 1.0);
    }

    if (kind === 'light1') {
      f.comboStep = 1;
      f.comboChainTimer = 0.9;
    } else if (kind === 'light2') {
      f.comboStep = 2;
      f.comboChainTimer = 0.95;
    } else {
      f.comboStep = 0;
      f.comboChainTimer = 0;
    }
  }

  private resolveAttackHit(att: Fighter, def: Fighter): void {
    const atk = att.attack;
    if (!atk || def.dead) return;

    const attProf = FIGHTER_PROFILES[att.fighterClass];
    const fwdX = Math.sin(att.yaw);
    const fwdZ = Math.cos(att.yaw);

    if (atk.multiHit) {
      if (att.multiHitIdx < atk.multiHit.length && att.attackTime >= atk.multiHit[att.multiHitIdx]) {
        const hi = att.multiHitIdx++;
        this.audio.playWhoosh(true, 1.08 + hi * 0.14);
        this.effects.spawnRing(att.x, 0.35 + hi * 0.24, att.z, hi % 2 === 0 ? 0xffb703 : 0x2de1c2, 0.7, 6.2, 0.34);
        att.didHitThisSwing = false;
      } else {
        return;
      }
    } else if (att.didHitThisSwing || att.attackTime < atk.windup || att.attackTime > atk.activeEnd) {
      return;
    }

    const dx = def.x - att.x;
    const dz = def.z - att.z;
    const dist = Math.hypot(dx, dz);
    const maxRange = atk.range * attProf.rangeMul + def.scale * 0.35;
    if (dist > maxRange) return;

    const nx = dist > 0.001 ? dx / dist : fwdX;
    const nz = dist > 0.001 ? dz / dist : fwdZ;
    if (nx * fwdX + nz * fwdZ < atk.arcCos && dist > 1.25) return;

    att.didHitThisSwing = true;

    const isFinalUlt = atk.id === 'ultimate' && att.multiHitIdx >= (atk.multiHit?.length ?? 1);
    const mx = (att.x + def.x) * 0.5;
    const my = 1.18 * def.scale;
    const mz = (att.z + def.z) * 0.5;

    // 1. Dodge I-Frames!
    if (def.iframes > 0) {
      def.focus = Math.min(def.maxFocus, def.focus + 10);
      this.addCallout(def.x, 2.3 * def.scale, def.z, 'EVADED', '#38d6c4', 0.92);
      return;
    }

    // 2. Perfect Parry!
    if (def.parryWindow > 0 && atk.id !== 'ultimate') {
      def.totalParries++;
      def.parryCooldown = 0; // Reset immediately so you can chain-parry fast combos!
      def.parryFlash = 1.0;
      def.stamina = Math.min(def.maxStamina, def.stamina + 36);
      def.exhaustedTimer = 0;
      def.focus = Math.min(def.maxFocus, def.focus + 28);
      def.comboCount++;
      def.comboTimer = this.COMBO_WINDOW;
      if (def.comboCount > def.maxCombo) def.maxCombo = def.comboCount;

      att.attack = null;
      att.staggerTimer = 2.15;
      att.posture = 0;
      att.hitFlash = 1.0;
      att.ragdoll.poseBlend = 0.55;
      att.ragdoll.applyImpulse(-nx * 10.5, 2.0, -nz * 10.5, BONE.CHEST, 0.018);

      this.hitstopTimer = 0.078;
      this.shakeMag = Math.max(this.shakeMag, 0.48);
      this.fovPunch = Math.max(this.fovPunch, 6.2);
      this.audio.playParry();
      this.input.rumble(def.binding, 0.75, 1.0, 220);
      this.input.rumble(att.binding, 0.65, 0.9, 200);
      this.effects.spawnBurst(mx, my, mz, 28, 0xffd166, 12.2, -14, 0.45, 1.35);
      this.effects.spawnRing(mx, my, mz, 0xffd166, 0.25, 3.8, 0.4, true);
      this.effects.spawnRing(def.x, 0.14, def.z, def.id === 0 ? 0x2de1c2 : 0xf05d4f, 0.4, 3.6, 0.4);
      this.addCallout(att.x, 2.55 * att.scale, att.z, 'PARRIED!', '#ffd166', 1.34, 'Riposte Open');
      return;
    }

    // 3. Guard Shield Block
    if (def.guardFactor > 0.45 && atk.id !== 'ultimate') {
      const stamCost = (atk.isHeavy ? 28 : 14) * attProf.poiseMul;
      def.stamina = Math.max(0, def.stamina - stamCost);
      def.staminaDelay = 0.82;
      def.posture = Math.max(0, def.posture - atk.poiseDamage * 0.55);
      def.hitFlash = 0.45;
      def.vx += nx * 4.8;
      def.vz += nz * 4.8;
      def.ragdoll.applyImpulse(nx * 5.2, 0.5, nz * 5.2, BONE.HA_L, 0.016);
      this.hitstopTimer = 0.036;
      this.shakeMag = Math.max(this.shakeMag, 0.22);
      this.input.rumble(def.binding, 0.35, 0.6, 110);
      this.effects.spawnBurst(mx, my, mz, 12, 0x93c5fd, 7.0, -14, 0.26, 0.92);

      if (def.stamina <= 0 || def.posture <= 0) {
        def.staggerTimer = 1.65;
        def.exhaustedTimer = 1.05;
        def.hp = Math.max(1, def.hp - Math.round(atk.damage * 0.28));
        this.audio.playGuardBreak();
        this.addCallout(def.x, 2.4 * def.scale, def.z, 'GUARD BREAK', '#ef4444', 1.2);
      } else {
        this.audio.playBlock();
        this.addCallout(def.x, 2.2 * def.scale, def.z, 'GUARDED', '#93c5fd', 0.85);
      }
      return;
    }

    // 4. Clean Direct Hit!
    att.comboCount++;
    att.comboTimer = this.COMBO_WINDOW;
    if (att.comboCount > att.maxCombo) att.maxCombo = att.comboCount;

    const comboMul = 1 + Math.min(att.comboCount, 18) * 0.03;
    const stagMul = def.staggerTimer > 0 ? 1.4 : 1.0;
    const dmg = Math.round(atk.damage * attProf.damageMul * comboMul * stagMul);

    def.hp = Math.max(0, def.hp - dmg);
    def.posture = Math.max(0, def.posture - atk.poiseDamage * attProf.poiseMul);
    def.hitFlash = 1.0;
    def.attack = null;
    def.staggerTimer = 0;
    def.comboCount = 0;
    def.comboTimer = 0;

    att.totalDamageDealt += dmg;
    if (atk.focusGain > 0) {
      att.focus = Math.min(att.maxFocus, att.focus + atk.focusGain + (att.comboCount >= 4 ? 3 : 0));
    }
    def.focus = Math.min(def.maxFocus, def.focus + Math.round(dmg * 0.35)); // Comeback rage focus!

    this.hitstopTimer = Math.max(this.hitstopTimer, atk.hitstop);
    this.shakeMag = Math.max(this.shakeMag, atk.shake);
    if (atk.isHeavy) this.fovPunch = Math.max(this.fovPunch, 5.8);
    this.audio.playHit(atk.isHeavy || isFinalUlt, att.comboCount);
    this.input.rumble(att.binding, 0.3, atk.isHeavy ? 0.85 : 0.45, atk.isHeavy ? 170 : 80);
    this.input.rumble(def.binding, 0.65, atk.isHeavy ? 1.0 : 0.65, atk.isHeavy ? 220 : 120);

    const sparkCol = att.id === 0 ? 0x2de1c2 : 0xf05d4f;
    this.effects.spawnBurst(
      mx,
      my,
      mz,
      atk.isHeavy ? 22 : 12,
      atk.isHeavy ? 0xffb703 : sparkCol,
      atk.isHeavy ? 11 : 7.8,
      -17,
      0.38,
      atk.isHeavy ? 1.3 : 0.95
    );
    if (atk.isHeavy || atk.id === 'light3' || isFinalUlt) {
      this.effects.spawnRing(def.x, 0.14, def.z, atk.trailColor, 0.35, 3.2, 0.35);
    }

    const fScale = atk.id === 'ultimate' && !isFinalUlt ? 0.42 : 1.0;
    const kb = atk.knockback * fScale;
    const ly = atk.launchY * fScale;
    const spin = (Math.random() - 0.5) * 15 * (atk.isHeavy ? 1.45 : 0.65);

    if (def.hp <= 0) {
      // Dramatic Round-Ending KO Ragdoll in Slow-Motion!
      def.dead = true;
      def.ragdoll.poseBlend = 0.0;
      def.ragdoll.applyImpulse(nx * Math.max(kb, 17), Math.max(ly, 7.6), nz * Math.max(kb, 17), BONE.CHEST, 0.024, spin, 10);
      def.vx = nx * kb * 0.72;
      def.vz = nz * kb * 0.72;
      this.effects.spawnBurst(def.x, 1.2, def.z, 34, 0xffd166, 13, -16, 0.65, 1.45);
      this.effects.spawnRing(def.x, 0.18, def.z, 0xffd166, 0.4, 5.8, 0.62);
      this.endRound(att.id, 'K.O.!');
    } else if (atk.ragdollTime > 0 || def.posture <= 0 || isFinalUlt) {
      const postureBroken = def.posture <= 0;
      def.ragdollTimer = Math.max(atk.ragdollTime, postureBroken ? 1.35 : 0.85);
      def.ragdoll.poseBlend = 0.02;
      def.ragdoll.applyImpulse(nx * kb, Math.max(ly, 4.2), nz * kb, BONE.CHEST, 0.02, spin, 7);
      def.vx = nx * kb * 0.55;
      def.vz = nz * kb * 0.55;
      def.posture = def.maxPosture;
      this.addCallout(
        def.x,
        2.35 * def.scale,
        def.z,
        `${dmg}`,
        atk.id === 'riposte' ? '#ffd166' : '#fb923c',
        atk.isHeavy ? 1.26 : 1.0,
        atk.id === 'riposte' ? 'RIPOSTE' : postureBroken ? 'BREAK' : undefined
      );
    } else {
      def.ragdoll.poseBlend = 0.34;
      def.ragdoll.applyImpulse(nx * kb * 0.72, ly * 0.35, nz * kb * 0.72, BONE.HEAD, 0.016);
      def.vx = nx * kb * 0.38;
      def.vz = nz * kb * 0.38;
      def.recoverTimer = 0.3;
      this.addCallout(def.x, 2.2 * def.scale, def.z, `${dmg}`, '#f8fafc', 0.96);
    }
  }

  private endRound(winner: 0 | 1 | 'draw', reason: string): void {
    if (this.phase !== 'fighting') return;
    this.phase = 'round_end';
    this.phaseTimer = 3.1;
    this.timeScale = 0.28; // Iconic cinematic slow-mo KO ragdoll!
    this.hitstopTimer = 0.095;
    this.shakeMag = Math.max(this.shakeMag, 0.72);
    this.fovPunch = 9.5;
    this.audio.playGong(true);

    if (winner === 0 || winner === 1) {
      this.fighters[winner].roundsWon++;
      this.fighters[winner].victory = true;
      const wLabel = this.fighters[winner].label;
      this.showBanner(reason, `${wLabel} Wins Round ${this.roundNumber}`, 2.9);
      this.matchWinner = winner;
    } else {
      this.showBanner('Time Over', 'Draw Round', 2.9);
      this.matchWinner = 'draw';
    }
    this.pushHud();
  }

  private computeAiInput(ai: Fighter, opp: Fighter, dt: number): FighterInput {
    const out: FighterInput = {
      moveX: 0,
      moveY: 0,
      camYawDelta: 0,
      camPitchDelta: 0,
      lightPressed: false,
      heavyPressed: false,
      dodgePressed: false,
      guardHeld: false,
      parryPressed: false,
      ultimatePressed: false,
    };
    if (this.phase !== 'fighting' || ai.dead || opp.dead) return out;

    const dx = opp.x - ai.x;
    const dz = opp.z - ai.z;
    const dist = Math.hypot(dx, dz) || 1;
    const skill = this.difficulty === 'legend' ? 0.92 : this.difficulty === 'master' ? 0.62 : 0.3;

    ai.aiDecisionTimer -= dt;
    ai.aiGuardTimer = Math.max(0, ai.aiGuardTimer - dt);

    // Defensive reaction when opponent swings!
    if (opp.attack && dist < 4.5 && ai.stamina > 18) {
      const windProg = opp.attackTime / Math.max(0.1, opp.attack.duration);
      if (windProg > 0.08 && windProg < 0.42 && ai.aiGuardTimer <= 0) {
        const roll = Math.random();
        if (roll < skill * 0.48) {
          out.parryPressed = true;
          out.guardHeld = true;
          ai.aiGuardTimer = 0.25;
        } else if (roll < skill * 0.78) {
          out.dodgePressed = true;
          out.moveX = ai.aiStrafeDir;
          out.moveY = -0.3;
          ai.aiGuardTimer = 0.55;
        } else {
          ai.aiGuardTimer = 0.42;
        }
      }
    }

    if (ai.aiGuardTimer > 0) {
      out.guardHeld = true;
    }

    // Use Ultimate when full and in range!
    if (ai.focus >= ai.maxFocus && dist < 5.2 && !ai.attack && Math.random() < skill * 0.12) {
      out.ultimatePressed = true;
    }

    // Move in world-space mapped to camera-free relative axes using direct dot with camera basis
    const desiredFwdX = dx / dist;
    const desiredFwdZ = dz / dist;
    const tangentX = -desiredFwdZ * ai.aiStrafeDir;
    const tangentZ = desiredFwdX * ai.aiStrafeDir;

    let wx = 0;
    let wz = 0;
    if (ai.stamina < 28) {
      // Back off smartly when low on stamina!
      wx = -desiredFwdX * 0.75 + tangentX * 0.5;
      wz = -desiredFwdZ * 0.75 + tangentZ * 0.5;
    } else if (dist > 3.1) {
      wx = desiredFwdX * 0.92 + tangentX * 0.35;
      wz = desiredFwdZ * 0.92 + tangentZ * 0.35;
    } else if (dist < 1.9) {
      wx = tangentX * 0.85 - desiredFwdX * 0.2;
      wz = tangentZ * 0.85 - desiredFwdZ * 0.2;
    } else {
      wx = tangentX * 0.8;
      wz = tangentZ * 0.8;
    }

    // Project desired world move onto camera basis (zero-GC)
    _aiRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    _aiRight.y = 0;
    _aiRight.normalize();
    _aiFwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    _aiFwd.y = 0;
    _aiFwd.normalize();

    out.moveX = wx * _aiRight.x + wz * _aiRight.z;
    out.moveY = wx * _aiFwd.x + wz * _aiFwd.z;
    const mag = Math.hypot(out.moveX, out.moveY);
    if (mag > 1) {
      out.moveX /= mag;
      out.moveY /= mag;
    }

    if (ai.aiDecisionTimer <= 0) {
      ai.aiDecisionTimer = this.difficulty === 'legend' ? 0.34 : this.difficulty === 'master' ? 0.55 : 0.85;
      if (Math.random() < 0.35) ai.aiStrafeDir *= -1;
      ai.aiWantAttack = dist < 3.7 && ai.stamina > 24 && Math.random() < 0.36 + skill * 0.48;
    }

    // Riposte staggered opponent!
    if (opp.staggerTimer > 0.2 && dist < 4.3 && !ai.attack && Math.random() < skill * 0.25) {
      out.heavyPressed = true;
    } else if (ai.aiWantAttack && dist < 3.6 && ai.aiGuardTimer <= 0) {
      if (ai.comboStep === 1 && Math.random() < 0.45 * skill) {
        out.heavyPressed = true;
      } else if (Math.random() < 0.26 && ai.stamina > 35) {
        out.heavyPressed = true;
      } else {
        out.lightPressed = true;
      }
      ai.aiWantAttack = false;
    }

    return out;
  }

  private resolveObstacles(f: Fighter): void {
    const rad = 0.46 * f.scale;
    const maxR = ARENA_RADIUS - 0.62 - rad;
    const dSq = f.x * f.x + f.z * f.z;
    if (dSq > maxR * maxR) {
      const d = Math.sqrt(dSq);
      f.x = (f.x / d) * maxR;
      f.z = (f.z / d) * maxR;
    }
    for (const pil of this.arena.pillars) {
      const dx = f.x - pil.x;
      const dz = f.z - pil.z;
      const minD = pil.radius + rad;
      const pSq = dx * dx + dz * dz;
      if (pSq < minD * minD && pSq > 0.0001) {
        const d = Math.sqrt(pSq);
        f.x = pil.x + (dx / d) * minD;
        f.z = pil.z + (dz / d) * minD;
      }
    }
  }

  private updateFighter(f: Fighter, opp: Fighter, inp: FighterInput, dt: number): void {
    const prof = FIGHTER_PROFILES[f.fighterClass];
    f.hitFlash = Math.max(0, f.hitFlash - dt * 4.0);
    f.parryFlash = Math.max(0, f.parryFlash - dt * 2.8);
    f.parryWindow = Math.max(0, f.parryWindow - dt);
    f.parryCooldown = Math.max(0, f.parryCooldown - dt);
    f.iframes = Math.max(0, f.iframes - dt);
    f.postDodgeWindow = Math.max(0, f.postDodgeWindow - dt);
    f.exhaustedTimer = Math.max(0, f.exhaustedTimer - dt);
    f.comboChainTimer = Math.max(0, f.comboChainTimer - dt);
    if (f.comboChainTimer <= 0 && !f.attack) f.comboStep = 0;

    if (f.comboCount > 0) {
      f.comboTimer -= dt;
      if (f.comboTimer <= 0) {
        f.comboCount = 0;
        f.comboTimer = 0;
      }
    }

    if (f.staminaDelay > 0) {
      f.staminaDelay -= dt;
    } else {
      const rate = inp.guardHeld && !f.attack && f.dodgeTimer <= 0 ? 10 : prof.staminaRegen;
      f.stamina = Math.min(f.maxStamina, f.stamina + rate * dt);
    }

    if (f.staggerTimer <= 0 && f.recoverTimer <= 0 && f.ragdollTimer <= 0) {
      f.posture = Math.min(f.maxPosture, f.posture + 14 * dt);
    }

    if (f.dead) {
      f.ragdoll.poseBlend = 0;
      f.rig.setHitFlash(f.hitFlash, 0xffffff);
      f.rig.setTrail(false, 0xffffff);
      return;
    }

    if (f.victory) {
      f.ragdoll.poseBlend = 0.94;
      f.vx = THREE.MathUtils.damp(f.vx, 0, 10, dt);
      f.vz = THREE.MathUtils.damp(f.vz, 0, 10, dt);
      writeMartialPose(f.ragdoll.target, f.x, 0, f.z, f.yaw, f.scale, {
        anim: 'victory',
        t: 0,
        speedRatio: 0,
        time: this.simTime,
      });
      f.rig.setTrail(false, 0xffd166);
      f.rig.setHitFlash(0);
      return;
    }

    // Ragdoll knockback recovery
    if (f.ragdollTimer > 0) {
      f.ragdollTimer -= dt;
      const pelv = f.ragdoll.pos[BONE.PELVIS];
      f.x = THREE.MathUtils.lerp(f.x, pelv.x, 0.28);
      f.z = THREE.MathUtils.lerp(f.z, pelv.z, 0.28);
      f.ragdoll.poseBlend = f.ragdollTimer < 0.35 ? 0.56 : 0.03;
      this.resolveObstacles(f);
      f.rig.setHitFlash(f.hitFlash, 0xffffff);
      f.rig.setTrail(false, 0xffffff);
      return;
    }

    if (f.staggerTimer > 0) {
      f.staggerTimer -= dt;
      f.ragdoll.poseBlend = 0.58;
      f.vx *= Math.pow(0.05, dt);
      f.vz *= Math.pow(0.05, dt);
      f.x += f.vx * dt;
      f.z += f.vz * dt;
      this.resolveObstacles(f);
      writeMartialPose(f.ragdoll.target, f.x, 0, f.z, f.yaw, f.scale, {
        anim: 'stagger',
        t: 0.5,
        speedRatio: 0,
        time: this.simTime,
      });
      f.rig.setHitFlash(f.hitFlash, 0xffd166);
      f.rig.setTrail(false, 0xffd166);
      return;
    }

    if (f.recoverTimer > 0) {
      f.recoverTimer -= dt;
      f.ragdoll.poseBlend = 0.45;
      f.vx *= Math.pow(0.05, dt);
      f.vz *= Math.pow(0.05, dt);
      f.x += f.vx * dt;
      f.z += f.vz * dt;
      this.resolveObstacles(f);
      writeMartialPose(f.ragdoll.target, f.x, 0, f.z, f.yaw, f.scale, {
        anim: 'idle',
        t: 0,
        speedRatio: 0,
        time: this.simTime,
      });
      f.rig.setHitFlash(f.hitFlash, 0xffffff);
      f.rig.setTrail(false, 0xffffff);
      return;
    }

    f.ragdoll.poseBlend = 0.94;

    // Camera-relative movement direction (so Left/Right/Up/Down always match screen!)
    const camFwdX = this.camera.position.x;
    const camFwdZ = this.camera.position.z;
    const midX = (this.fighters[0].x + this.fighters[1].x) * 0.5;
    const midZ = (this.fighters[0].z + this.fighters[1].z) * 0.5;
    let fwdX = midX - camFwdX;
    let fwdZ = midZ - camFwdZ;
    if (this.cameraStyle === 'chase' && this.mode === 'cpu') {
      fwdX = -Math.sin(this.chaseYaw);
      fwdZ = -Math.cos(this.chaseYaw);
    }
    const fLen = Math.hypot(fwdX, fwdZ) || 1;
    fwdX /= fLen;
    fwdZ /= fLen;
    const rightX = -fwdZ;
    const rightZ = fwdX;

    const wMoveX = fwdX * inp.moveY + rightX * inp.moveX;
    const wMoveZ = fwdZ * inp.moveY + rightZ * inp.moveX;
    const moveMag = Math.hypot(wMoveX, wMoveZ);

    const isFightActive = this.phase === 'fighting';
    const canCancel =
      !f.attack || (f.attack.id !== 'ultimate' && f.attackTime > f.attack.activeEnd * 0.92);

    if (isFightActive) {
      // Ultimate
      if (inp.ultimatePressed && f.focus >= f.maxFocus && !f.attack && f.dodgeTimer <= 0) {
        this.input.consume(f.binding, 'ultimate');
        this.startAttack(f, opp, 'ultimate');
      }

      // Dodge roll
      if (inp.dodgePressed && f.dodgeTimer <= 0 && canCancel && f.attack?.id !== 'ultimate') {
        this.input.consume(f.binding, 'dodge');
        if (this.spendStamina(f, 20)) {
          f.attack = null;
          f.dodgeTimer = 0.34;
          f.iframes = 0.3;
          f.postDodgeWindow = 0.52;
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
          this.effects.spawnBurst(f.x, 0.18, f.z, 9, 0xd8cbb8, 4.6, -6, 0.3, 0.9);
        }
      }

      // Parry / Guard Shield (cancels attack windup immediately for crisp Sekiro-style deflects!)
      if (inp.parryPressed && f.dodgeTimer <= 0 && f.attack?.id !== 'ultimate') {
        this.input.consume(f.binding, 'parry');
        if (f.parryCooldown <= 0) {
          f.attack = null;
          f.parryWindow = 0.32;
          f.parryCooldown = 0.56;
          f.guardFactor = 1.0;
          this.audio.playWhoosh(false, 1.52);
          // Visible parry-ready glint ring in front of the fighter
          const px = f.x + Math.sin(f.yaw) * 0.55;
          const pz = f.z + Math.cos(f.yaw) * 0.55;
          this.effects.spawnRing(px, 1.25 * f.scale, pz, 0xffd166, 0.16, 0.85, 0.22, true);
        }
      }

      // Light / Heavy combo attacks
      if (f.dodgeTimer <= 0 && canCancel) {
        const distOpp = Math.hypot(opp.x - f.x, opp.z - f.z);
        if (inp.heavyPressed) {
          this.input.consume(f.binding, 'heavy');
          if (opp.staggerTimer > 0 && distOpp < 4.8) {
            this.startAttack(f, opp, 'riposte');
          } else if (f.comboStep === 2 && f.comboChainTimer > 0) {
            this.startAttack(f, opp, 'meteor_breaker');
          } else if (f.comboStep === 1 && f.comboChainTimer > 0) {
            this.startAttack(f, opp, 'rising_fang');
          } else {
            this.startAttack(f, opp, 'heavy1');
          }
        } else if (inp.lightPressed) {
          this.input.consume(f.binding, 'light');
          if (f.postDodgeWindow > 0 && !f.attack) {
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

    if (f.dodgeTimer > 0) {
      f.dodgeTimer -= dt;
      anim = 'dodge';
      animT = 1 - Math.max(0, f.dodgeTimer) / 0.34;
      const spd = 12.8 * prof.speedMul * (0.45 + 0.55 * Math.sin(animT * Math.PI));
      f.vx = f.dodgeDirX * spd;
      f.vz = f.dodgeDirZ * spd;
    } else if (f.attack) {
      f.attackTime += dt;
      anim = f.attack.id;
      animT = Math.min(1, f.attackTime / f.attack.duration);
      const swinging =
        f.attack.multiHit !== undefined
          ? f.attackTime > f.attack.windup && f.attackTime < f.attack.activeEnd
          : f.attackTime > f.attack.windup * 0.65 && f.attackTime < f.attack.activeEnd + 0.06;
      f.rig.setTrail(swinging, f.attack.trailColor);

      const lunge =
        f.attackTime > f.attack.windup * 0.5 && f.attackTime < f.attack.activeEnd
          ? f.attack.lungeSpeed * prof.speedMul
          : 0;
      f.vx = Math.sin(f.yaw) * lunge;
      f.vz = Math.cos(f.yaw) * lunge;

      this.resolveAttackHit(f, opp);

      if (f.attack && f.attackTime >= f.attack.duration) {
        f.attack = null;
      }
    } else {
      f.rig.setTrail(false, f.id === 0 ? 0x2de1c2 : 0xf05d4f);
      const guarding = isFightActive && (inp.guardHeld || f.parryWindow > 0);
      f.guardFactor = THREE.MathUtils.damp(f.guardFactor, guarding ? 1 : 0, 16, dt);

      const maxSpd = (guarding ? 3.2 : f.exhaustedTimer > 0 ? 3.7 : 6.9) * prof.speedMul;
      const tvx = isFightActive && moveMag > 0.05 ? wMoveX * maxSpd : 0;
      const tvz = isFightActive && moveMag > 0.05 ? wMoveZ * maxSpd : 0;
      f.vx = THREE.MathUtils.damp(f.vx, tvx, 14, dt);
      f.vz = THREE.MathUtils.damp(f.vz, tvz, 14, dt);

      // In 1v1 duel, always smoothly face your rival!
      const toOppYaw = Math.atan2(opp.x - f.x, opp.z - f.z);
      f.yaw += shortestAngle(f.yaw, toOppYaw) * Math.min(1, dt * 13);

      speedRatio = Math.hypot(f.vx, f.vz) / (6.9 * prof.speedMul);
      if (f.parryWindow > 0.04) {
        anim = 'parry';
        animT = 1 - f.parryWindow / 0.25;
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
    this.resolveObstacles(f);

    writeMartialPose(f.ragdoll.target, f.x, 0, f.z, f.yaw, f.scale, {
      anim,
      t: animT,
      speedRatio,
      time: this.simTime + f.id * 0.45,
      isBrute: f.fighterClass === 'breaker',
    });

    f.rig.setHitFlash(f.hitFlash, 0xffffff);
  }

  private updateCamera(dt: number): void {
    const f0 = this.fighters[0];
    const f1 = this.fighters[1];
    const midX = (f0.x + f1.x) * 0.5;
    const midZ = (f0.z + f1.z) * 0.5;
    const sep = Math.hypot(f1.x - f0.x, f1.z - f0.z);

    if (this.phase === 'home') {
      // Cinematic sweeping Home Page camera showcasing both selectable duelists!
      const ang = this.simTime * 0.18;
      _camDesired.set(Math.sin(ang) * 7.8, 2.55 + Math.sin(this.simTime * 0.35) * 0.2, Math.cos(ang) * 7.8);
      _camLook.set(0, 1.18, 0);
      this.camera.position.lerp(_camDesired, Math.min(1, dt * 6));
      this.camera.lookAt(_camLook);
      return;
    }

    if (this.phase === 'round_end') {
      // Dramatic zoom toward the defeated ragdoll & victorious fighter
      const loser = f0.dead ? f0 : f1;
      const pelv = loser.ragdoll.pos[BONE.PELVIS];
      _camLook.set(
        THREE.MathUtils.lerp(midX, pelv.x, 0.55),
        1.05,
        THREE.MathUtils.lerp(midZ, pelv.z, 0.55)
      );
      const dist = 6.2;
      _camDesired.set(
        _camLook.x + Math.sin(this.duelCamSide) * dist,
        2.6,
        _camLook.z + Math.cos(this.duelCamSide) * dist
      );
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camDesired.x, 5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camDesired.y, 5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camDesired.z, 5, dt);
      this.camera.lookAt(_camLook);
      return;
    }

    if (this.cameraStyle === 'chase' && this.mode === 'cpu') {
      const targetYaw = Math.atan2(f0.x - f1.x, f0.z - f1.z);
      this.chaseYaw += shortestAngle(this.chaseYaw, targetYaw) * Math.min(1, dt * 8);
      const dist = 6.6;
      _camDesired.set(
        f0.x + Math.sin(this.chaseYaw) * Math.cos(this.chasePitch) * dist,
        2.4 + Math.sin(this.chasePitch) * 3.0,
        f0.z + Math.cos(this.chaseYaw) * Math.cos(this.chasePitch) * dist
      );
      _camLook.set(THREE.MathUtils.lerp(f0.x, f1.x, 0.35), 1.35, THREE.MathUtils.lerp(f0.z, f1.z, 0.35));
    } else {
      // Dynamic side-on / three-quarter Fighting Game Duel Camera!
      const lineAng = Math.atan2(f1.z - f0.z, f1.x - f0.x);
      // Perpendicular side angle so P1 stays framed cleanly on left and P2 on right
      const targetSide = -lineAng;
      this.duelCamSide += shortestAngle(this.duelCamSide, targetSide) * Math.min(1, dt * 3.4);

      const zoomDist = THREE.MathUtils.clamp(6.8 + sep * 0.62, 6.8, 15.2);
      const elev = THREE.MathUtils.clamp(2.55 + sep * 0.16, 2.55, 5.2);
      _camDesired.set(
        midX + Math.sin(this.duelCamSide) * zoomDist,
        elev,
        midZ + Math.cos(this.duelCamSide) * zoomDist
      );
      _camLook.set(midX, 1.24, midZ);
    }

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camDesired.x, 9, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camDesired.y, 9, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camDesired.z, 9, dt);

    this.shakeMag = Math.max(0, this.shakeMag - dt * 2.2);
    _camLook.x += (Math.random() - 0.5) * this.shakeMag * 0.45;
    _camLook.y += (Math.random() - 0.5) * this.shakeMag * 0.45;
    this.camera.lookAt(_camLook);

    this.fovPunch = THREE.MathUtils.damp(this.fovPunch, 0, 7, dt);
    const targetFov = 50 + this.fovPunch;
    if (Math.abs(targetFov - this.currentFov) > 0.05) {
      this.currentFov = targetFov;
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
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

    // Hitstop impact freeze
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
      this.shakeMag = Math.max(0, this.shakeMag - rawDt * 1.4);
      this.updateCamera(rawDt * 0.2);
      return;
    }

    const dt = rawDt * this.timeScale;

    if (this.phase === 'round_intro') {
      this.phaseTimer -= rawDt;
      if (this.phaseTimer <= 0) {
        this.phase = 'fighting';
        this.showBanner('Fight!', '', 0.9);
      }
    } else if (this.phase === 'fighting') {
      this.roundTimer = Math.max(0, this.roundTimer - dt);
      if (this.roundTimer <= 0) {
        const f0 = this.fighters[0];
        const f1 = this.fighters[1];
        const r0 = f0.hp / f0.maxHp;
        const r1 = f1.hp / f1.maxHp;
        this.endRound(r0 > r1 ? 0 : r1 > r0 ? 1 : 'draw', 'Time Over');
      }
    } else if (this.phase === 'round_end') {
      this.phaseTimer -= rawDt;
      // Smoothly ramp slow-mo back to normal after first dramatic second
      if (this.phaseTimer < 1.9) {
        this.timeScale = THREE.MathUtils.damp(this.timeScale, 1.0, 3.5, rawDt);
      }
      if (this.phaseTimer <= 0) {
        if (
          this.fighters[0].roundsWon >= this.roundsToWin ||
          this.fighters[1].roundsWon >= this.roundsToWin
        ) {
          this.phase = 'match_end';
          this.timeScale = 1.0;
          this.input.setMode(false, false, false);
          this.matchWinner = this.fighters[0].roundsWon > this.fighters[1].roundsWon ? 0 : 1;
          this.audio.playGong(true);
        } else {
          this.roundNumber++;
          this.startRound();
        }
      }
    }

    const f0 = this.fighters[0];
    const f1 = this.fighters[1];

    const i0 =
      this.phase === 'fighting'
        ? this.input.sample(f0.binding, dt)
        : this.input.sample('cpu', dt);
    const i1 =
      this.phase === 'fighting'
        ? f1.binding === 'cpu'
          ? this.computeAiInput(f1, f0, dt)
          : this.input.sample(f1.binding, dt)
        : this.input.sample('cpu', dt);

    if (this.phase === 'home') {
      // Gentle living breathing pose for Home Page duelists
      for (const f of this.fighters) {
        f.ragdoll.poseBlend = 0.94;
        writeMartialPose(f.ragdoll.target, f.x, 0, f.z, f.yaw, f.scale, {
          anim: 'idle',
          t: 0,
          speedRatio: 0,
          time: this.simTime + f.id * 1.1,
        });
      }
    } else {
      this.updateFighter(f0, f1, i0, dt);
      this.updateFighter(f1, f0, i1, dt);

      // Soft body separation so duelists never overlap awkwardly
      if (!f0.dead && !f1.dead && f0.ragdollTimer <= 0 && f1.ragdollTimer <= 0) {
        const dx = f1.x - f0.x;
        const dz = f1.z - f0.z;
        const minD = (0.64 * f0.scale + 0.64 * f1.scale);
        const d = Math.hypot(dx, dz);
        if (d < minD && d > 0.001) {
          const push = (minD - d) * 0.5;
          const nx = dx / d;
          const nz = dz / d;
          f0.x -= nx * push;
          f0.z -= nz * push;
          f1.x += nx * push;
          f1.z += nz * push;
        }
      }
    }

    // Fixed-substep Verlet active ragdoll physics
    const fixedStep = 1 / 90;
    this.physicsAcc = Math.min(this.physicsAcc + dt, 0.05);
    while (this.physicsAcc >= fixedStep) {
      for (const f of this.fighters) {
        f.ragdoll.step(fixedStep, this.arena.pillars, this.simTime, 0.9, 0.35, (bx, by, bz) => {
          this.effects.spawnBurst(bx, by, bz, 8, 0xd8cbb8, 5.8, -14, 0.32, 0.95);
          this.audio.playHit(false, 1);
          this.shakeMag = Math.max(this.shakeMag, 0.16);
        });
      }
      this.physicsAcc -= fixedStep;
    }

    this.arena.update(this.simTime);
    this.effects.update(dt);
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      c.wy += c.vy * dt;
      c.vy *= 0.92;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }

    this.updateCamera(rawDt);

    for (const f of this.fighters) {
      const opp = f.id === 0 ? f1 : f0;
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
        this.phase === 'fighting' ? windProg : 0,
        isParryWin,
        this.camera.position
      );
      void opp;
    }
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
      screenX: ((_proj.x + 1) * 0.5) * w,
      screenY: ((-_proj.y + 1) * 0.5) * h,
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
        x: ((_proj.x + 1) * 0.5) * w,
        y: ((-_proj.y + 1) * 0.5) * h,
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
      roundTimer: Math.ceil(this.roundTimer),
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
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.min(Math.max((now - this.lastTs) / 1000, 0.001), 0.05);
    this.lastTs = now;
    this.simTime += rawDt;

    this.updateSimulation(rawDt);
    this.renderer.render(this.scene, this.camera);

    this.hudTimer += rawDt;
    if (this.hudTimer >= 0.04) {
      this.hudTimer = 0;
      this.pushHud();
    }

    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  };

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResizeBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.input.detach();
    for (const f of this.fighters) {
      this.scene.remove(f.rig.group);
      this.scene.remove(f.rig.trailMesh);
      if (f.rig.scarfMesh) this.scene.remove(f.rig.scarfMesh);
      f.rig.dispose();
    }
    this.effects.dispose();
    this.arena.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
