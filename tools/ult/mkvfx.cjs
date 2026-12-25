// builds ultimateVfx.ts and vfxShaders.ts from the live originals + new parts
const fs=require('fs');const [,,src,out]=process.argv;const S=__dirname.replace(/\\/g,'/');
let a=fs.readFileSync(src+'/game/rendering/ultimateVfx.ts','utf8').replace(/\r\n/g,'\n');
if(!a.includes('buildCues'))throw 'already new';
const cut=(from,to)=>{const i=a.indexOf(from),j=a.indexOf(to,i);if(i<0||j<0)throw 'missing '+from+' / '+to;a=a.slice(0,i)+a.slice(j)};
const rep=(x,y)=>{if(a.split(x).length!==2)throw 'not unique '+x.slice(0,60);a=a.replace(x,()=>y)};
rep(`import { AttackDef, FIGHTER_CLASSES, FIGHTER_PROFILES, FighterClass, getUltimateDef } from '../types';
import { Fighter } from '../entities/player';
import { CombatEffects } from './effects';
import {
  createCrackMaterial,`,`import { AttackDef } from '../types';
import { ULTIMATE_MOTIONS } from '../combat/ultimates';
import { Fighter } from '../entities/player';
import { CombatEffects } from './effects';
import { ShapeName, createUltimateShapes } from './ultimateShapes';
import { Cast, ULTIMATE_SHOWS } from './ultimateShows';
import {
  InkBody,
  createCrackMaterial,
  createInkMaterial,`);
rep(`const _b = new THREE.Vector3();
const _at = new THREE.Vector3();
`,`const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
`);
cut('/** What one fighter\'s ultimate keeps on screen','/**\n * Ultimates and finisher accents');
rep('/**\n * Ultimates and finisher accents',`/** Main colour, shadows and outline, highlights and glow. */
export type Look = [color: number, dark: number, hot: number];

/** Where a prop stands for one frame. */
export interface Placing {
  yaw?: number;
  pitch?: number;
  roll?: number;
  /** Direction of its +Y axis, with +Z towards \`edge\` or else the camera. */
  along?: THREE.Vector3;
  edge?: THREE.Vector3;
  /** Flat towards the camera, turned by \`roll\`. */
  face?: boolean;
  turn?: THREE.Quaternion;
  size?: number | [number, number, number];
  /** 0 = whole, 1 = burnt away. */
  gone?: number;
  glow?: number;
  /** Drawn round with ink unless false. */
  line?: boolean;
}

export interface Bending {
  /** Where the nose is along the path; past 1 it carries on straight. */
  head: number;
  /** Length of the path in metres. */
  length: number;
  girth?: number;
  /** Radius at the start and at the end, turns in radians, phase. */
  coil?: [number, number, number, number];
  up?: THREE.Vector3;
  flap?: number;
  gone?: number;
}

/** A painted prop and its outline. Handed out afresh every frame, so nothing is ever left behind. */
interface Prop {
  mesh: THREE.Mesh;
  line: THREE.Mesh;
  u: Record<string, THREE.IUniform>;
}

const SOLIDS = 46;
const SERPENTS = 10;
const CLONES = 12;

/** What one fighter's ultimate keeps on screen while it runs. */
interface Slot {
  live: boolean;
  clock: number;
  cast: Cast;
  trail: THREE.Mesh;
  trailU: Record<string, THREE.IUniform>;
  trailPos: THREE.BufferAttribute;
  trailInfo: THREE.BufferAttribute;
  trailAt: Float32Array;
  trailFade: number;
  target: THREE.Mesh;
  targetU: Record<string, THREE.IUniform>;
  glow: THREE.Mesh;
  glowU: Record<string, THREE.IUniform>;
}

/**
 * Ultimates and finisher accents`);
rep('Ultimates and finisher accents built from light, dust and broken ground.','Ultimates and finisher accents built from painted props, light, dust and broken ground.');
rep(`  private readonly cues: Record<FighterClass, Cue[]>;\n`,'');
rep(`  private readonly bolts: Piece[];\n`,`  private readonly shapes: Record<ShapeName, THREE.BufferGeometry>;
  private readonly solids: Prop[];
  private readonly serpents: Prop[];
  private readonly clones: Prop[];
  private solidsUsed = 0;
  private serpentsUsed = 0;
  private clonesUsed = 0;
  public readonly view = new THREE.Quaternion();
  public readonly eye = new THREE.Vector3();
`);
rep(`    this.cues = Object.fromEntries(FIGHTER_CLASSES.map((c) => [c, buildCues(c, getUltimateDef(c))])) as Record<FighterClass, Cue[]>;\n`,'');
rep(`    const upright = this.keep(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0));\n`,'');
cut(`    this.bolts = pool(3`,`    this.shards = pool(14`);
rep('this.slots = [0, 1].map(() => this.createSlot(sphere, ground, mesh)) as [Slot, Slot];',`this.shapes = createUltimateShapes();
    Object.values(this.shapes).forEach((g) => this.keep(g));
    this.solids = Array.from({ length: SOLIDS }, () => this.createProp('solid'));
    this.serpents = Array.from({ length: SERPENTS }, () => this.createProp('serpent'));
    this.clones = Array.from({ length: CLONES }, () => this.createProp('clone'));

    this.slots = [0, 1].map(() => this.createSlot(ground, mesh)) as [Slot, Slot];`);
rep(`  private createSlot(
    sphere: THREE.BufferGeometry,
`,`  private createProp(body: InkBody): Prop {
    const paint = this.keep(createInkMaterial(body, 0));
    const ink = this.keep(createInkMaterial(body, body === 'clone' ? 0.0018 : 0.0034, paint.uniforms));
    const make = (mat: THREE.Material) => {
      const m = body === 'clone' ? new THREE.SkinnedMesh(this.shapes.burst, mat) : new THREE.Mesh(this.shapes.burst, mat);
      m.visible = false;
      m.matrixAutoUpdate = false;
      m.frustumCulled = body === 'solid';
      if (m instanceof THREE.SkinnedMesh) m.bindMode = THREE.DetachedBindMode;
      this.group.add(m);
      return m;
    };
    return { mesh: make(paint), line: make(ink), u: paint.uniforms };
  }

  private createSlot(
`);
rep(`    const auraMat = this.keep(createVolumeMaterial());\n`,'');
rep(`      tint: new THREE.Color(),
      aura: mesh(sphere, auraMat, 4),
      auraU: auraMat.uniforms,
`,`      cast: new Cast(this),
`);
cut(`      lances: Array.from`,`    };\n    slot.glow.position.y`);
rep(`[slot.aura, slot.trail, slot.target, slot.glow, ...slot.lances.map((l) => l.mesh)]`,`[slot.trail, slot.target, slot.glow]`);
rep(`    for (const list of [this.waves, this.cracks, this.shafts, this.blasts, this.bolts, this.shards]) list[0].mesh.visible = visible;
    this.slots[0].aura.visible = visible;
`,`    for (const list of [this.waves, this.cracks, this.shafts, this.blasts, this.shards]) list[0].mesh.visible = visible;
    for (const list of [this.solids, this.serpents, this.clones]) list[0].mesh.visible = list[0].line.visible = visible;
`);
cut(`  public bolt(x: number`,`  public shard(`);
rep(`  // ---------------------------------------------------------------- Finisher accents`,`  private paint(p: Prop, look: Look, gone: number, glow: number): void {
    p.mesh.visible = p.line.visible = true;
    p.u.uColor.value.setHex(look[0]);
    p.u.uDark.value.setHex(look[1]);
    p.u.uHot.value.setHex(look[2]);
    p.u.uGone.value = gone;
    p.u.uGlow.value = glow;
  }

  private stand(p: Prop, m: THREE.Matrix4): void {
    p.mesh.matrix.copy(m);
    p.line.matrix.copy(m);
    p.mesh.matrixWorldNeedsUpdate = p.line.matrixWorldNeedsUpdate = true;
  }

  public solid(shape: ShapeName | THREE.BufferGeometry, look: Look, at: THREE.Vector3, o: Placing = {}): void {
    const { size = 1, gone = 0, glow = 1.15, line = true } = o;
    _b.set(...(typeof size === 'number' ? ([size, size, size] as [number, number, number]) : size));
    if (gone >= 1 || Math.min(Math.abs(_b.x), Math.abs(_b.y), Math.abs(_b.z)) < 0.004 || this.solidsUsed >= SOLIDS) return;
    const p = this.solids[this.solidsUsed++];
    p.mesh.geometry = p.line.geometry = typeof shape === 'string' ? this.shapes[shape] : shape;
    this.paint(p, look, gone, glow);
    p.line.visible = this.rich && line;
    if (o.along) {
      _a.copy(o.edge ?? _c.subVectors(this.eye, at)).cross(o.along).negate().normalize();
      if (_a.lengthSq() > 0.5) {
        _c.crossVectors(_a, o.along).normalize();
        _q.setFromRotationMatrix(_m.makeBasis(_a, o.along, _c));
      } else _q.setFromUnitVectors(UP, o.along);
    } else if (o.turn) {
      _q.copy(o.turn);
    } else if (o.face) {
      _q.copy(this.view).multiply(new THREE.Quaternion().setFromAxisAngle(_a.set(0, 0, 1), o.roll ?? 0));
    } else {
      _q.setFromEuler(_e.set(o.pitch ?? 0, o.yaw ?? 0, o.roll ?? 0, 'YXZ'));
    }
    this.stand(p, _m.compose(at, _q, _b));
  }

  /** A long body bent along a cubic path in world space. */
  public serpent(shape: 'dragon' | 'wyvern' | 'wisp', look: Look, path: THREE.Vector3[], o: Bending): void {
    if ((o.gone ?? 0) >= 1 || this.serpentsUsed >= SERPENTS) return;
    const p = this.serpents[this.serpentsUsed++];
    p.mesh.geometry = p.line.geometry = this.shapes[shape];
    this.paint(p, look, o.gone ?? 0, 1.15);
    path.forEach((v, i) => p.u.uPath.value[i].copy(v));
    p.u.uUp.value.copy(o.up ?? UP);
    p.u.uCoil.value.set(...(o.coil ?? [0, 0, 0, 0]));
    p.u.uBody.value.set(o.head, o.length, o.girth ?? 1);
    p.u.uFlap.value = o.flap ?? 0;
  }

  /** The fighter's own body in its present pose, painted as a shadow and moved by \`m\`. */
  public clone(skin: THREE.BufferGeometry, skeleton: THREE.Skeleton, look: Look, m: THREE.Matrix4, gone: number): void {
    if (gone >= 1 || this.clonesUsed >= CLONES) return;
    const p = this.clones[this.clonesUsed++];
    for (const mesh of [p.mesh, p.line] as THREE.SkinnedMesh[]) {
      mesh.geometry = skin;
      mesh.skeleton = skeleton;
    }
    this.paint(p, look, gone, 1.15);
    p.line.visible = this.rich;
    this.stand(p, m);
  }

  /** A point moved straight away from the camera, to set something up behind the fight. */
  public behind(at: THREE.Vector3, distance: number): THREE.Vector3 {
    _a.set(0, 0, -1).applyQuaternion(this.view).setY(0).normalize();
    return at.addScaledVector(_a, distance);
  }

  // ---------------------------------------------------------------- Finisher accents`);
rep(`    for (const list of [this.waves, this.cracks, this.shafts, this.blasts, this.bolts, this.shards]) {
      for (const p of list) p.mesh.visible = false;
    }
`,`    for (const list of [this.waves, this.cracks, this.shafts, this.blasts, this.shards]) {
      for (const p of list) p.mesh.visible = false;
    }
    this.clearProps();
`);
rep(`  private hideSlot(s: Slot): void {
    s.aura.visible = s.target.visible = s.glow.visible = s.trail.visible = false;
    for (const l of s.lances) l.mesh.visible = false;
  }

  public update(fighters: [Fighter, Fighter], cameraPos: THREE.Vector3, dt: number): void {
    this.time += dt;
    for (let i = 0; i < 2; i++) this.updateSlot(this.slots[i], fighters[i], dt);
`,`  private hideSlot(s: Slot): void {
    s.target.visible = s.glow.visible = s.trail.visible = false;
  }

  private clearProps(): void {
    for (const p of [...this.solids, ...this.serpents, ...this.clones]) p.mesh.visible = p.line.visible = false;
    this.solidsUsed = this.serpentsUsed = this.clonesUsed = 0;
  }

  public update(fighters: [Fighter, Fighter], camera: THREE.Camera, dt: number): void {
    this.time += dt;
    this.view.copy(camera.quaternion);
    this.eye.copy(camera.position);
    if (this.solidsUsed + this.serpentsUsed + this.clonesUsed > 0) this.clearProps();
    for (let i = 0; i < 2; i++) this.updateSlot(this.slots[i], fighters[i], fighters[1 - i], dt);
`);
cut(`    for (const p of this.bolts) {`,`    let hot = 0;`);
// slot update
{const i=a.indexOf('  private updateSlot('),j=a.indexOf('  /** Ribbon swept by the weapon');a=a.slice(0,i)+`  private updateSlot(s: Slot, f: Fighter, opp: Fighter, dt: number): void {
    const atk = f.attack?.id === 'ultimate' && !f.dead ? f.attack : null;
    this.updateTrail(s, f, atk, dt);
    if (atk && (!s.live || f.attackTime < s.clock)) {
      s.live = true;
      s.clock = 0;
      s.cast.begin(f, opp, atk.trailColor);
    }
    const show = ULTIMATE_SHOWS[f.fighterClass];
    if (!s.live) {
      show.prepare?.(s.cast, f);
      return;
    }
    const from = s.clock;
    // What was conjured up fades in its own time once the fighter has moved on
    const t = atk ? f.attackTime : from + dt;
    if (f.dead || s.cast.f !== f || t > show.end) {
      this.hideSlot(s);
      s.live = false;
      return;
    }
    s.clock = t;
    s.cast.t = t;
    for (const [at, run] of show.cues) if (at > from && at <= t) run(s.cast);
    show.draw(s.cast);

    const { windup, activeEnd, multiHit } = f.ultimate;
    const charge = smooth(t / windup);
    const { area } = ULTIMATE_MOTIONS[f.fighterClass];
    const last = multiHit![multiHit!.length - 1];
    s.target.visible = area.kind === 'mark' && t < last + 0.2;
    if (area.kind === 'mark') {
      s.target.position.x = f.ultAimX;
      s.target.position.z = f.ultAimZ;
      s.target.scale.setScalar((area.radius + 0.35) * 2 * (1.5 - smooth(t / (windup * 0.9)) * 0.5));
      s.targetU.uColor.value.setHex(s.cast.tint);
      s.targetU.uOpacity.value = 0.6 * smooth(t / 0.15) * (1 - smooth((t - last) / 0.2));
    }

    // Light the weapon throws on the floor
    s.glow.visible = t < activeEnd + 0.3;
    s.glow.position.x = f.x;
    s.glow.position.z = f.z;
    s.glow.scale.setScalar(5 + charge * 3);
    s.glowU.uColor.value.setHex(s.cast.tint);
    s.glowU.uOpacity.value = 0.2 * charge * (1 - smooth((t - activeEnd) / 0.3));
  }

`+a.slice(j)}
rep(`s.trailU.uColor.value.copy(s.tint);`,`s.trailU.uColor.value.setHex(s.cast.tint);`);
a=a.replace(/f\.ultimate;/,"getUltimateDef(f.fighterClass);").replace("import { AttackDef } from '../types';","import { AttackDef, getUltimateDef } from '../types';");
// the swing ribbon is replaced by the painted shapes
const all=(x,y='')=>{if(!a.includes(x))throw 'missing '+x.slice(0,60);a=a.split(x).join(y)};
all("import { AttackDef, getUltimateDef }","import { getUltimateDef }");
all("const TRAIL = 22;\nconst TRAIL_LIFE = 0.2;\n");
{const x='interface Slot {',i=a.indexOf('  trail: THREE.Mesh;\n',a.indexOf(x)),j=a.indexOf('  target: THREE.Mesh;',i);a=a.slice(0,i)+a.slice(j)}
cut("    const trailGeo = this.keep","    const targetMat = this.keep");
cut("      trail,\n","      target: mesh(");
all("[slot.trail, slot.target, slot.glow]","[slot.target, slot.glow]");
all("s.target.visible = s.glow.visible = s.trail.visible = false;","s.target.visible = s.glow.visible = false;");
all("      s.trailFade = 0;\n      s.trailAt.fill(-9);\n");
all("    this.updateTrail(s, f, atk, dt);\n");
all('    this.disposables.forEach((d) => d.dispose());','    this.slots.forEach((s) => s.cast.dispose());\n    this.disposables.forEach((d) => d.dispose());');
{const i=a.indexOf('  /** Ribbon swept by the weapon'),j=a.indexOf('  public dispose(): void',i);if(i<0||j<0)throw 'ribbon';a=a.slice(0,i)+a.slice(j)}
fs.writeFileSync(out+'/game/rendering/ultimateVfx.ts',a);
let v=fs.readFileSync(src+'/game/rendering/vfxShaders.ts','utf8').replace(/\r\n/g,'\n');
if(!v.includes('createInkMaterial')){const k='\n/** Broken stone lump;';v=v.replace(k,()=>fs.readFileSync(S+'/ink.txt','utf8')+k)}
v=v.replace(' Also drives lightning bolts. */',' */').replace(' Also drives lightning bolts.','');
fs.writeFileSync(out+'/game/rendering/vfxShaders.ts',v);
