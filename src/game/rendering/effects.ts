import * as THREE from 'three';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  gravity: number;
  isDust: boolean;
  color: THREE.Color;
}

interface ShockRing {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

const MAX_PARTICLES = 150;
const _dummy = new THREE.Object3D();

export class CombatEffects {
  public group = new THREE.Group();
  private particles: Particle[] = [];
  private inst: THREE.InstancedMesh;
  private rings: ShockRing[] = [];
  private disposables: { dispose: () => void }[] = [];
  private colorDirty = false;

  constructor() {
    const pGeo = new THREE.OctahedronGeometry(0.078, 0);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.inst = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.inst.frustumCulled = false;

    const initColor = new THREE.Color(0xffffff);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.4,
        scale: 1,
        gravity: -16,
        isDust: false,
        color: new THREE.Color(0xffffff),
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.inst.setMatrixAt(i, _dummy.matrix);
      this.inst.setColorAt(i, initColor);
    }
    this.group.add(this.inst);
    this.disposables.push(pGeo, pMat);

    // Pre-allocated expanding shockwave rings
    const ringGeo = new THREE.RingGeometry(0.76, 1.0, 36);
    ringGeo.rotateX(-Math.PI / 2);
    this.disposables.push(ringGeo);

    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.rings.push({
        active: false,
        mesh,
        mat,
        life: 0,
        maxLife: 0.4,
        startScale: 0.5,
        endScale: 4,
      });
      this.disposables.push(mat);
    }
  }

  public setCompileWarmup(visible: boolean): void {
    const r = this.rings[0];
    if (r && !r.active) {
      r.mesh.visible = visible;
    }
  }

  public spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed = 7.5,
    gravity = -16,
    lifeBase = 0.36,
    scaleBase = 1.0
  ): void {
    let spawned = 0;
    for (let i = 0; i < MAX_PARTICLES && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.isDust = false;
        p.x = x;
        p.y = y;
        p.z = z;
        const theta = Math.random() * Math.PI * 2;
        const elev = (Math.random() - 0.15) * Math.PI * 0.7;
        const sp = speed * (0.45 + Math.random() * 0.85);
        p.vx = Math.cos(theta) * Math.cos(elev) * sp;
        p.vy = Math.abs(Math.sin(elev)) * sp + 1.8;
        p.vz = Math.sin(theta) * Math.cos(elev) * sp;
        p.maxLife = lifeBase * (0.7 + Math.random() * 0.65);
        p.life = p.maxLife;
        p.scale = scaleBase * (0.65 + Math.random() * 0.85);
        p.gravity = gravity;
        p.color.setHex(colorHex);
        this.inst.setColorAt(i, p.color);
        this.colorDirty = true;
        spawned++;
      }
    }
  }

  /** Spawns soft billowing sandstone dust puffs on slams, dodges, and sprints. */
  public spawnDust(x: number, z: number, count = 7, spread = 2.6): void {
    let spawned = 0;
    for (let i = 0; i < MAX_PARTICLES && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.isDust = true;
        const a = Math.random() * Math.PI * 2;
        p.x = x + Math.cos(a) * 0.25;
        p.y = 0.12 + Math.random() * 0.1;
        p.z = z + Math.sin(a) * 0.25;
        const sp = spread * (0.4 + Math.random() * 0.8);
        p.vx = Math.cos(a) * sp;
        p.vy = 0.9 + Math.random() * 1.4;
        p.vz = Math.sin(a) * sp;
        p.maxLife = 0.42 + Math.random() * 0.3;
        p.life = p.maxLife;
        p.scale = 1.6 + Math.random() * 1.4;
        p.gravity = -1.6;
        p.color.setHex(0xd6c7af);
        this.inst.setColorAt(i, p.color);
        this.colorDirty = true;
        spawned++;
      }
    }
  }

  public spawnRing(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    startScale: number,
    endScale: number,
    duration = 0.38,
    vertical = false
  ): void {
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) {
        r.active = true;
        r.life = duration;
        r.maxLife = duration;
        r.startScale = startScale;
        r.endScale = endScale;
        r.mat.color.setHex(colorHex);
        r.mat.opacity = 0.9;
        r.mesh.position.set(x, y, z);
        r.mesh.rotation.set(vertical ? Math.PI / 2 : 0, Math.random() * Math.PI, 0);
        r.mesh.scale.setScalar(startScale);
        r.mesh.visible = true;
        return;
      }
    }
  }

  public update(dt: number): void {
    let anyDirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.inst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy += p.gravity * dt;
      if (p.isDust) {
        p.vx *= 0.94;
        p.vz *= 0.94;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.05) {
        p.y = 0.05;
        p.vy *= -0.25;
        p.vx *= 0.72;
        p.vz *= 0.72;
      }
      const ratio = p.life / p.maxLife;
      const sc = p.isDust ? p.scale * (0.6 + (1 - ratio) * 1.1) * ratio : p.scale * ratio;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.life * 6, p.life * 4, 0);
      if (p.isDust) {
        _dummy.scale.set(sc * 1.1, sc * 0.75, sc * 1.1);
      } else {
        _dummy.scale.set(sc * 0.65, sc * 1.55, sc * 0.65);
      }
      _dummy.updateMatrix();
      this.inst.setMatrixAt(i, _dummy.matrix);
    }
    if (anyDirty) {
      this.inst.instanceMatrix.needsUpdate = true;
    }
    if (this.colorDirty && this.inst.instanceColor) {
      this.inst.instanceColor.needsUpdate = true;
      this.colorDirty = false;
    }

    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const t = 1 - r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - t, 3);
      r.mesh.scale.setScalar(THREE.MathUtils.lerp(r.startScale, r.endScale, ease));
      r.mat.opacity = (1 - t) * 0.85;
    }
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
