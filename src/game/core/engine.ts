import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AiDifficulty,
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
} from '../types';
import { ArenaTextures, createArenaTextures } from '../rendering/textures';
import { ArenaBuild, buildArena } from '../maps/arena';
import { BONE } from '../physics/ragdoll';
import {
  checkSimultaneousClash,
  checkWeaponHitArc,
  resolveArenaObstacles,
  separateFighters,
} from '../physics/collision';
import { writeMartialPose } from '../animation/poses';
import { CombatAudio } from '../audio/combatAudio';
import { CombatEffects } from '../rendering/effects';
import { UltimateVfxSystem } from '../rendering/ultimateVfx';
import { FighterInput, LocalInputRouter } from '../input';
import { Fighter, createFighter, resetFighterForRound } from '../entities/player';
import { computeEnemyAiInput } from '../entities/enemy';
import { StaminaCallbacks, spendStamina, tickStaminaAndPosture } from '../combat/stamina';
import { canFeintCancel, executeFeint, initiateAttack, updateWhiffState } from '../combat/attack';
import {
  applySuccessfulParry,
  resolveGuardBlock,
  tickParryState,
  tryTriggerParry,
} from '../combat/block';
import { applyBladeClash, calculateHitDamage } from '../combat/damage';
import { getWeaponSpec } from '../weapons/definitions';
import { GameLoop } from './gameLoop';

const _proj = new THREE.Vector3();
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
  private ultimateVfx: UltimateVfxSystem;
  private audio = new CombatAudio();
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

  // Round State
  private roundNumber = 1;
  private roundTimer = 120;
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
  private duelCamSide = 0;
  private chaseYaw = Math.PI * 0.5;
  private chasePitch = 0.24;

  // Fighters & VFX
  private fighters: [Fighter, Fighter];
  private callouts: InternalCallout[] = [];
  private readonly staminaCallbacks: StaminaCallbacks;

  private onResizeBound: () => void;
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
      antialias: !this.isSoftwareGl,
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

    const stCfg = STAGE_CONFIGS[this.stage];
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(stCfg.fogColor);
    this.scene.fog = new THREE.FogExp2(stCfg.fogColor, stCfg.fogDensity);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.9;
    pmrem.dispose();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(50, w / Math.max(1, h), 0.15, 340);

    this.hemiLight = new THREE.HemisphereLight(stCfg.hemiSky, stCfg.hemiGround, stCfg.hemiIntensity);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(stCfg.sunColor, stCfg.sunIntensity);
    this.sunLight.position.set(...stCfg.sunPos);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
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

    this.rimLight = new THREE.DirectionalLight(stCfg.rimColor, stCfg.rimIntensity);
    this.rimLight.position.set(-18, 12, 20);
    this.scene.add(this.rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createArenaTextures(maxAniso);
    this.arena = buildArena(this.textures, this.stage);
    this.scene.add(this.arena.group);

    this.effects = new CombatEffects();
    this.scene.add(this.effects.group);
    this.ultimateVfx = new UltimateVfxSystem();
    this.scene.add(this.ultimateVfx.group);

    this.fighters = [
      this.spawnFighter(0, this.p1Class, this.p1Binding),
      this.spawnFighter(1, this.p2Class, this.p2Binding),
    ];
    this.positionFightersForRound();

    this.input.attach(this.renderer.domElement);
    this.autoAssignBindings();

    if (!this.isSoftwareGl) {
      this.effects.setCompileWarmup(true);
      this.ultimateVfx.setCompileWarmup(true);
      for (const f of this.fighters) {
        f.rig.trailMesh.visible = true;
        f.rig.telegraphRing.visible = true;
        f.rig.shieldMesh.visible = true;
      }
      this.renderer.compile(this.scene, this.camera);
      this.effects.setCompileWarmup(false);
      this.ultimateVfx.setCompileWarmup(false);
      for (const f of this.fighters) {
        f.rig.trailMesh.visible = false;
        f.rig.telegraphRing.visible = false;
        if (f.fighterClass !== 'warden') f.rig.shieldMesh.visible = false;
      }
    }

    this.onResizeBound = this.handleResize.bind(this);
    this.onContextLostBound = (e: Event) => e.preventDefault();
    window.addEventListener('resize', this.onResizeBound);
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

  private spawnFighter(slot: 0 | 1, cls: FighterClass, binding: InputBinding): Fighter {
    const f = createFighter(slot, cls, binding, this.mode, this.textures);
    this.scene.add(f.rig.group);
    this.scene.add(f.rig.trailMesh);
    if (f.rig.scarfMesh) this.scene.add(f.rig.scarfMesh);
    return f;
  }

  private rebuildFighterRig(slot: 0 | 1, newClass: FighterClass): void {
    const old = this.fighters[slot];
    const { roundsWon, binding, x, z, yaw } = old;

    this.scene.remove(old.rig.group);
    this.scene.remove(old.rig.trailMesh);
    if (old.rig.scarfMesh) this.scene.remove(old.rig.scarfMesh);
    old.rig.dispose();

    const fresh = this.spawnFighter(slot, newClass, binding);
    fresh.roundsWon = roundsWon;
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
    resetFighterForRound(this.fighters[0], -3.6, Math.PI * 0.5);
    resetFighterForRound(this.fighters[1], 3.6, -Math.PI * 0.5);
    this.duelCamSide = 0;
    this.chaseYaw = -Math.PI * 0.5;
    this.callouts = [];
  }

  public startMatch(): void {
    this.audio.unlock();
    this.autoAssignBindings();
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
    this.positionFightersForRound();
    this.roundTimer = 120;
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

  private startAttack(f: Fighter, opp: Fighter, kind: AttackKind): void {
    const res = initiateAttack(f, opp, kind, this.staminaCallbacks);
    if (!res.started) return;

    if (res.isUltimate && f.attack) {
      this.hitstopTimer = 0.082;
      this.fovPunch = 11.5;
      this.shakeMag = Math.max(this.shakeMag, 0.58);
      this.audio.playUltimate();
      const prof = FIGHTER_PROFILES[f.fighterClass];
      if (prof.ultimateArchetype === 'iajutsu' || prof.ultimateArchetype === 'cleave') {
        this.audio.playUltimateDraw();
      }
      this.input.rumble(f.binding, 0.85, 1.0, 420);
      const col = f.attack.trailColor;
      this.effects.spawnRing(f.x, 0.16, f.z, col, 0.6, 7.6, 0.62);
      this.effects.spawnRing(f.x, 1.25, f.z, 0xffffff, 0.3, 4.6, 0.42, true);
      this.addCallout(
        f.x,
        2.65 * f.scale,
        f.z,
        f.attack.name.toUpperCase(),
        prof.accentHex,
        1.3,
        prof.ultimateSubtitle
      );
    } else if (f.attack) {
      this.audio.playWhoosh(
        f.attack.isHeavy,
        kind === 'light2' ? 1.18 : kind === 'light3' ? 0.92 : 1.0
      );
    }
  }

  private triggerBladeClash(a: Fighter, b: Fighter): void {
    const { nx, nz } = applyBladeClash(a, b);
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
    this.effects.spawnBurst(mx, my, mz, 26, 0xffd166, 11.5, -14, 0.4, 1.25);
    this.effects.spawnRing(mx, my, mz, 0xffffff, 0.2, 3.2, 0.34, true);
    this.addCallout(mx, my + 1.15, mz, 'CLASH!', '#ffd166', 1.28, 'Neutral Reset');
  }

  private resolveAttackHit(att: Fighter, def: Fighter): void {
    const atk = att.attack;
    if (!atk || def.dead) return;

    let currentHitIdx = 0;
    if (atk.multiHit) {
      if (att.multiHitIdx < atk.multiHit.length && att.attackTime >= atk.multiHit[att.multiHitIdx]) {
        currentHitIdx = att.multiHitIdx++;
        const sinY = Math.sin(att.ultYaw);
        const cosY = Math.cos(att.ultYaw);

        if (atk.id === 'ultimate') {
          const attArch = FIGHTER_PROFILES[att.fighterClass].ultimateArchetype;
          const col = atk.trailColor;
          if (attArch === 'iajutsu') {
            if (currentHitIdx === 0) {
              this.audio.playWhoosh(true, 1.28);
              this.audio.playUltimateDraw();
              this.effects.spawnBurst(att.x + sinY * 2.8, 1.2, att.z + cosY * 2.8, 22, col, 12.5, -6, 0.42, 1.2);
              this.effects.spawnRing(att.x, 0.35, att.z, col, 0.8, 6.8, 0.38);
            } else {
              this.audio.playUltimateDraw();
              this.audio.playParry();
              this.shakeMag = Math.max(this.shakeMag, 0.56);
              this.effects.spawnBurst(att.x + sinY * 3.8, 1.15, att.z + cosY * 3.8, 30, 0xffffff, 14, -8, 0.48, 1.35);
            }
          } else if (attArch === 'cleave') {
            this.audio.playUltimateSlam();
            this.shakeMag = Math.max(this.shakeMag, 0.68);
            const fx = att.x + sinY * (currentHitIdx === 0 ? 3.2 : 5.4);
            const fz = att.z + cosY * (currentHitIdx === 0 ? 3.2 : 5.4);
            this.effects.spawnDust(fx, fz, 12, 4.4);
            this.effects.spawnBurst(fx, 0.4, fz, 26, col, 13.5, -15, 0.5, 1.3);
            this.effects.spawnRing(fx, 0.16, fz, col, 0.5, 5.4, 0.44);
          } else if (attArch === 'phalanx') {
            const isGrand = currentHitIdx >= atk.multiHit.length - 1;
            if (isGrand) {
              this.audio.playUltimateSlam();
              this.shakeMag = Math.max(this.shakeMag, 0.64);
              this.effects.spawnDust(att.ultAimX, att.ultAimZ, 12, 4.0);
              this.effects.spawnBurst(att.ultAimX, 0.5, att.ultAimZ, 30, col, 13, -12, 0.52, 1.35);
              this.effects.spawnRing(att.ultAimX, 0.16, att.ultAimZ, col, 0.4, 5.6, 0.46);
            } else {
              this.audio.playHit(true, 3);
              this.effects.spawnBurst(att.ultAimX, 0.4, att.ultAimZ, 14, col, 9.5, -14, 0.34, 1.05);
            }
          } else {
            // Earthshaker archetype (Breaker, Executioner)
            this.audio.playUltimateSlam();
            this.shakeMag = Math.max(this.shakeMag, 0.78);
            const bx = att.x + sinY * (currentHitIdx === 0 ? 2.6 : 4.8);
            const bz = att.z + cosY * (currentHitIdx === 0 ? 2.6 : 4.8);
            this.effects.spawnDust(bx, bz, 14, 4.8);
            this.effects.spawnBurst(bx, 0.45, bz, 28, col, 14, -18, 0.54, 1.4);
            this.effects.spawnRing(bx, 0.16, bz, col, 0.6, 6.2, 0.48);
          }
        } else {
          this.audio.playWhoosh(true, 1.08 + currentHitIdx * 0.14);
        }
        att.didHitThisSwing = false;
      } else {
        return;
      }
    } else if (att.didHitThisSwing || att.attackTime < atk.windup || att.attackTime > atk.activeEnd) {
      return;
    }

    // Hit check: Warden's Solar Phalanx checks the locked ground target ring (dodgeable!)
    let hit = false;
    let nx = Math.sin(att.yaw);
    let nz = Math.cos(att.yaw);
    if (atk.id === 'ultimate' && FIGHTER_PROFILES[att.fighterClass].ultimateArchetype === 'phalanx') {
      const dx = def.x - att.ultAimX;
      const dz = def.z - att.ultAimZ;
      const d = Math.hypot(dx, dz);
      hit = d <= 2.75 + def.scale * 0.35;
      if (d > 0.001) {
        nx = dx / d;
        nz = dz / d;
      }
    } else {
      const arc = checkWeaponHitArc(att, def, atk);
      hit = arc.hit;
      nx = arc.nx;
      nz = arc.nz;
    }
    if (!hit) return;

    att.didHitThisSwing = true;
    att.whiffRecovering = false;

    const isFinalUlt = atk.id === 'ultimate' && att.multiHitIdx >= (atk.multiHit?.length ?? 1);
    const mx = (att.x + def.x) * 0.5;
    const my = 1.18 * def.scale;
    const mz = (att.z + def.z) * 0.5;

    // 1. Dodge I-Frames
    if (def.iframes > 0) {
      def.focus = Math.min(def.maxFocus, def.focus + 10);
      this.addCallout(def.x, 2.3 * def.scale, def.z, 'EVADED', '#38d6c4', 0.92);
      return;
    }

    // 2. Perfect Parry (timing reward!)
    if (def.parryWindow > 0 && atk.id !== 'ultimate') {
      applySuccessfulParry(att, def, this.COMBO_WINDOW);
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

    // 3. Guard Block
    if (def.guardFactor > 0.45 && atk.id !== 'ultimate') {
      const outcome = resolveGuardBlock(att, def, atk);
      def.vx += nx * 4.8;
      def.vz += nz * 4.8;
      def.ragdoll.applyImpulse(nx * 5.2, 0.5, nz * 5.2, BONE.HA_L, 0.016);
      this.hitstopTimer = 0.036;
      this.shakeMag = Math.max(this.shakeMag, 0.22);
      this.input.rumble(def.binding, 0.35, 0.6, 110);
      this.effects.spawnBurst(mx, my, mz, 12, 0x93c5fd, 7.0, -14, 0.26, 0.92);

      if (outcome.guardBroken) {
        this.audio.playGuardBreak();
        this.addCallout(def.x, 2.4 * def.scale, def.z, 'GUARD BREAK', '#ef4444', 1.2);
      } else {
        this.audio.playBlock();
        this.addCallout(def.x, 2.2 * def.scale, def.z, 'GUARDED', '#93c5fd', 0.85);
      }
      return;
    }

    // 4. Clean Hit / Counter / Whiff Punish!
    att.comboCount++;
    att.comboTimer = this.COMBO_WINDOW;
    if (att.comboCount > att.maxCombo) att.maxCombo = att.comboCount;

    const baseHitDmg = atk.multiHitDamage ? atk.multiHitDamage[currentHitIdx] : undefined;
    const calc = calculateHitDamage(att, def, atk, baseHitDmg);
    const { damage: dmg, poiseDamage, tag } = calc;

    def.hp = Math.max(0, def.hp - dmg);
    def.posture = Math.max(0, def.posture - poiseDamage);
    def.hitFlash = 1.0;
    def.attack = null;
    def.whiffRecovering = false;
    def.staggerTimer = 0;
    def.comboCount = 0;
    def.comboTimer = 0;

    att.totalDamageDealt += dmg;
    if (atk.focusGain > 0) {
      att.focus = Math.min(att.maxFocus, att.focus + atk.focusGain + (att.comboCount >= 4 ? 2 : 0));
    }
    def.focus = Math.min(def.maxFocus, def.focus + Math.round(dmg * 0.28));

    const extraReadStop = tag === 'PUNISH' || tag === 'COUNTER' ? 0.02 : 0;
    this.hitstopTimer = Math.max(this.hitstopTimer, atk.hitstop + extraReadStop);
    this.shakeMag = Math.max(this.shakeMag, atk.shake);
    if (atk.isHeavy || tag === 'PUNISH') this.fovPunch = Math.max(this.fovPunch, 5.8);
    this.audio.playHit(atk.isHeavy || isFinalUlt, att.comboCount);
    this.input.rumble(att.binding, 0.3, atk.isHeavy ? 0.85 : 0.45, atk.isHeavy ? 170 : 80);
    this.input.rumble(def.binding, 0.65, atk.isHeavy ? 1.0 : 0.65, atk.isHeavy ? 220 : 120);

    const sparkCol = tag === 'PUNISH' || tag === 'COUNTER' ? 0xffd166 : att.id === 0 ? 0x2de1c2 : 0xf05d4f;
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
    if (atk.isHeavy || atk.id === 'light3' || isFinalUlt || tag === 'PUNISH') {
      this.effects.spawnRing(def.x, 0.14, def.z, atk.trailColor, 0.35, 3.2, 0.35);
    }

    const fScale = atk.id === 'ultimate' && !isFinalUlt ? 0.42 : 1.0;
    const kb = atk.knockback * fScale;
    const ly = atk.launchY * fScale;
    const spin = (Math.random() - 0.5) * 15 * (atk.isHeavy ? 1.45 : 0.65);

    if (def.hp <= 0) {
      def.dead = true;
      def.ragdoll.poseBlend = 0.0;
      def.ragdoll.applyImpulse(
        nx * Math.max(kb, 17),
        Math.max(ly, 7.6),
        nz * Math.max(kb, 17),
        BONE.CHEST,
        0.024,
        spin,
        10
      );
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
      def.recoverTimer = 0.3;
      this.addCallout(
        def.x,
        2.2 * def.scale,
        def.z,
        `${dmg}`,
        tag === 'PUNISH' || tag === 'COUNTER' ? '#ffd166' : '#f8fafc',
        tag !== 'NORMAL' ? 1.12 : 0.96,
        tag !== 'NORMAL' ? tag : undefined
      );
    }
  }

  private endRound(winner: 0 | 1 | 'draw', reason: string): void {
    if (this.phase !== 'fighting') return;
    this.phase = 'round_end';
    this.phaseTimer = 3.1;
    this.timeScale = 0.28;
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

  private updateFighter(f: Fighter, opp: Fighter, inp: FighterInput, dt: number): void {
    const prof = FIGHTER_PROFILES[f.fighterClass];
    const weapon = getWeaponSpec(f.fighterClass);

    f.hitFlash = Math.max(0, f.hitFlash - dt * 4.0);
    f.iframes = Math.max(0, f.iframes - dt);
    f.postDodgeWindow = Math.max(0, f.postDodgeWindow - dt);
    f.comboChainTimer = Math.max(0, f.comboChainTimer - dt);
    if (f.comboChainTimer <= 0 && !f.attack) f.comboStep = 0;

    if (f.comboCount > 0) {
      f.comboTimer -= dt;
      if (f.comboTimer <= 0) {
        f.comboCount = 0;
        f.comboTimer = 0;
      }
    }

    tickParryState(f, dt);
    tickStaminaAndPosture(f, inp.guardHeld, dt);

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
        twoHanded: weapon.twoHanded,
        weaponDirOut: f.ragdoll.weaponDir,
        weaponEdgeOut: f.ragdoll.weaponEdge,
      });
      f.rig.setTrail(false, 0xffd166);
      f.rig.setHitFlash(0);
      return;
    }

    if (f.ragdollTimer > 0) {
      f.ragdollTimer -= dt;
      const pelv = f.ragdoll.pos[BONE.PELVIS];
      f.x = THREE.MathUtils.lerp(f.x, pelv.x, 0.28);
      f.z = THREE.MathUtils.lerp(f.z, pelv.z, 0.28);
      f.ragdoll.poseBlend = f.ragdollTimer < 0.35 ? 0.56 : 0.03;
      resolveArenaObstacles(f, this.arena.pillars);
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
      resolveArenaObstacles(f, this.arena.pillars);
      writeMartialPose(f.ragdoll.target, f.x, 0, f.z, f.yaw, f.scale, {
        anim: 'stagger',
        t: 0.5,
        speedRatio: 0,
        time: this.simTime,
        twoHanded: weapon.twoHanded,
        weaponDirOut: f.ragdoll.weaponDir,
        weaponEdgeOut: f.ragdoll.weaponEdge,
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
      resolveArenaObstacles(f, this.arena.pillars);
      writeMartialPose(f.ragdoll.target, f.x, 0, f.z, f.yaw, f.scale, {
        anim: 'idle',
        t: 0,
        speedRatio: 0,
        time: this.simTime,
        twoHanded: weapon.twoHanded,
        weaponDirOut: f.ragdoll.weaponDir,
        weaponEdgeOut: f.ragdoll.weaponEdge,
      });
      f.rig.setHitFlash(f.hitFlash, 0xffffff);
      f.rig.setTrail(false, 0xffffff);
      return;
    }

    f.ragdoll.poseBlend = 0.94;

    // Camera-relative movement direction
    const midX = (this.fighters[0].x + this.fighters[1].x) * 0.5;
    const midZ = (this.fighters[0].z + this.fighters[1].z) * 0.5;
    let fwdX = midX - this.camera.position.x;
    let fwdZ = midZ - this.camera.position.z;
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

      // Dodge step
      if (inp.dodgePressed && f.dodgeTimer <= 0 && canCancel && f.attack?.id !== 'ultimate') {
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
          this.effects.spawnBurst(f.x, 0.18, f.z, 8, 0xd8cbb8, 4.0, -6, 0.3, 0.9);
        }
      }

      // Parry / Early-Windup Feint Cancel
      if (inp.parryPressed && f.dodgeTimer <= 0 && f.attack?.id !== 'ultimate') {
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
            this.audio.playWhoosh(false, 1.48);
            const px = f.x + Math.sin(f.yaw) * 0.55;
            const pz = f.z + Math.cos(f.yaw) * 0.55;
            this.effects.spawnRing(
              px,
              1.25 * f.scale,
              pz,
              pRes.penalized ? 0x94a3b8 : 0xffd166,
              0.16,
              0.85,
              0.24,
              true
            );
          }
        }
      }

      // Light / Heavy attacks (locked until recovery unless past active end)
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
      animT = 1 - Math.max(0, f.dodgeTimer) / 0.46;
      const spd = 7.8 * prof.speedMul * (0.42 + 0.58 * Math.sin(animT * Math.PI));
      f.vx = f.dodgeDirX * spd;
      f.vz = f.dodgeDirZ * spd;
    } else if (f.attack) {
      f.attackTime += dt;
      updateWhiffState(f);
      anim = f.attack.id;
      animT = Math.min(1, f.attackTime / f.attack.duration);
      const swinging =
        f.attack.multiHit !== undefined
          ? f.attackTime > f.attack.windup && f.attackTime < f.attack.activeEnd
          : f.attackTime > f.attack.windup * 0.65 && f.attackTime < f.attack.activeEnd + 0.08;
      f.rig.setTrail(swinging, f.attack.trailColor);

      let lunge = 0;
      if (f.attack.id === 'ultimate') {
        const arch = prof.ultimateArchetype;
        if (arch === 'iajutsu') {
          lunge = f.attackTime > 0.44 && f.attackTime < 0.62 ? f.attack.lungeSpeed : 0;
        } else if (arch === 'cleave') {
          lunge = f.attackTime > 0.28 && f.attackTime < 0.62 ? f.attack.lungeSpeed : 0;
        } else if (arch === 'earthshaker') {
          lunge = f.attackTime > 0.34 && f.attackTime < 0.66 ? f.attack.lungeSpeed : 0;
        } else {
          lunge = f.attackTime < 0.25 ? -f.attack.lungeSpeed : 0;
        }
      } else {
        lunge =
          f.attackTime > f.attack.windup * 0.5 && f.attackTime < f.attack.activeEnd
            ? f.attack.lungeSpeed * prof.speedMul
            : 0;
      }
      f.vx = Math.sin(f.yaw) * lunge;
      f.vz = Math.cos(f.yaw) * lunge;

      if (f.attackTime >= f.attack.duration) {
        f.attack = null;
        f.whiffRecovering = false;
      }
    } else {
      f.whiffRecovering = false;
      f.rig.setTrail(false, f.id === 0 ? 0x2de1c2 : 0xf05d4f);
      const guarding = isFightActive && (inp.guardHeld || f.parryWindow > 0);
      f.guardFactor = THREE.MathUtils.damp(f.guardFactor, guarding ? 1 : 0, 12, dt);

      const maxSpd = (guarding ? 2.1 : f.exhaustedTimer > 0 ? 2.5 : 4.25) * prof.speedMul;
      const tvx = isFightActive && moveMag > 0.05 ? wMoveX * maxSpd : 0;
      const tvz = isFightActive && moveMag > 0.05 ? wMoveZ * maxSpd : 0;
      f.vx = THREE.MathUtils.damp(f.vx, tvx, 10, dt);
      f.vz = THREE.MathUtils.damp(f.vz, tvz, 10, dt);

      const toOppYaw = Math.atan2(opp.x - f.x, opp.z - f.z);
      f.yaw += shortestAngle(f.yaw, toOppYaw) * Math.min(1, dt * 7.8);

      speedRatio = Math.hypot(f.vx, f.vz) / (4.25 * prof.speedMul);
      if (f.parryWindow > 0.04) {
        anim = 'parry';
        animT = 1 - f.parryWindow / 0.38;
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

    writeMartialPose(f.ragdoll.target, f.x, 0, f.z, f.yaw, f.scale, {
      anim,
      t: animT,
      speedRatio,
      time: this.simTime + f.id * 0.45,
      isBrute: prof.isHeavyBody,
      twoHanded: weapon.twoHanded,
      fighterClass: f.fighterClass,
      weaponDirOut: f.ragdoll.weaponDir,
      weaponEdgeOut: f.ragdoll.weaponEdge,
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
      const orbit = this.simTime * 0.16;
      _camDesired.set(Math.sin(orbit) * 9.8, 3.0 + Math.sin(this.simTime * 0.4) * 0.22, Math.cos(orbit) * 9.8);
      _camLook.set(0, 1.35, 0);
    } else if (this.cameraStyle === 'chase' && this.mode === 'cpu') {
      const inp0 = this.input.sample(f0.binding, dt);
      this.chaseYaw += inp0.camYawDelta;
      this.chasePitch = THREE.MathUtils.clamp(this.chasePitch + inp0.camPitchDelta, 0.08, 0.65);
      const toOppYaw = Math.atan2(f1.x - f0.x, f1.z - f0.z);
      const desiredYaw = toOppYaw + Math.PI;
      this.chaseYaw += shortestAngle(this.chaseYaw, desiredYaw) * Math.min(1, dt * 1.6);
      const dist = 6.2;
      _camDesired.set(
        f0.x + Math.sin(this.chaseYaw) * Math.cos(this.chasePitch) * dist,
        Math.max(1.4, 1.55 + Math.sin(this.chasePitch) * dist),
        f0.z + Math.cos(this.chaseYaw) * Math.cos(this.chasePitch) * dist
      );
      _camLook.set(THREE.MathUtils.lerp(f0.x, f1.x, 0.35), 1.35, THREE.MathUtils.lerp(f0.z, f1.z, 0.35));
    } else {
      const lineAng = Math.atan2(f1.z - f0.z, f1.x - f0.x);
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

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
      this.shakeMag = Math.max(0, this.shakeMag - rawDt * 1.4);
      this.updateCamera(rawDt * 0.2);
      return;
    }

    const dt = rawDt * this.timeScale;
    const f0 = this.fighters[0];
    const f1 = this.fighters[1];

    if (this.phase === 'round_intro') {
      this.phaseTimer -= rawDt;
      if (this.phaseTimer <= 0) {
        this.phase = 'fighting';
        this.showBanner('Fight!', '', 0.9);
      }
    } else if (this.phase === 'fighting') {
      this.roundTimer = Math.max(0, this.roundTimer - dt);
      if (this.roundTimer <= 0) {
        const r0 = f0.hp / f0.maxHp;
        const r1 = f1.hp / f1.maxHp;
        this.endRound(r0 > r1 ? 0 : r1 > r0 ? 1 : 'draw', 'Time Over');
      }
    } else if (this.phase === 'round_end') {
      this.phaseTimer -= rawDt;
      if (this.phaseTimer < 1.9) {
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
    }

    const i0 =
      this.phase === 'fighting'
        ? this.input.sample(f0.binding, dt)
        : this.input.sample('cpu', dt);
    const i1 =
      this.phase === 'fighting'
        ? f1.binding === 'cpu'
          ? computeEnemyAiInput(f1, f0, this.camera, this.difficulty, true, dt)
          : this.input.sample(f1.binding, dt)
        : this.input.sample('cpu', dt);

    if (this.phase === 'home') {
      for (const f of this.fighters) {
        f.ragdoll.poseBlend = 0.94;
        writeMartialPose(f.ragdoll.target, f.x, 0, f.z, f.yaw, f.scale, {
          anim: 'idle',
          t: 0,
          speedRatio: 0,
          time: this.simTime + f.id * 1.1,
          twoHanded: getWeaponSpec(f.fighterClass).twoHanded,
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

      separateFighters(f0, f1);
    }

    const fixedStep = 1 / 60;
    this.physicsAcc = Math.min(this.physicsAcc + dt, fixedStep * 2);
    let substeps = 0;
    while (this.physicsAcc >= fixedStep && substeps < 2) {
      substeps++;
      for (const f of this.fighters) {
        f.ragdoll.step(
          fixedStep,
          this.arena.pillars,
          this.simTime,
          0.9,
          0.35,
          (bx, by, bz) => {
            this.effects.spawnBurst(bx, by, bz, 8, 0xd8cbb8, 5.2, -12, 0.34, 0.92);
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
    }
    this.ultimateVfx.update(this.fighters, this.camera.position);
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

  private onFrame(rawDt: number): void {
    this.simTime += rawDt;
    this.updateSimulation(rawDt);
    this.renderer.render(this.scene, this.camera);

    this.hudTimer += rawDt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.pushHud();
    }
  }

  public dispose(): void {
    this.loop.stop();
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
    this.ultimateVfx.dispose();
    this.arena.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
