import * as THREE from 'three';

interface Prop {
  x: number;
  z: number;
  radius: number;
  reach: number;
  /** 0 = there, 1 = gone. */
  hidden: number;
  blocking: boolean;
  /** Glow sprites and the like, which cannot dissolve with the stone. */
  extras: THREE.Object3D[];
  /** Belongs to scenery that is not shown on this stage. */
  off: boolean;
}

type Point = { readonly x: number; readonly z: number };

/** Most props that can be out of the way at the same moment; the others cost the shaders nothing. */
const MAX_PROPS = 14;
/** Room around the props, so they are gone before they touch a fighter on screen. */
const MARGIN = 0.75;
const KEEP_HIDDEN_MARGIN = 1.15;
const HIDE_TIME = 0.1;
const SHOW_TIME = 0.35;

const VERTEX_HEAD = `#include <common>
uniform vec4 uProps[${MAX_PROPS}];
varying float vPropHidden;`;

const VERTEX_BODY = `#include <project_vertex>
vPropHidden = 0.0;
#ifdef USE_INSTANCING
  vec3 propPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
  vec3 propPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif
for (int i = 0; i < ${MAX_PROPS}; i++) {
  if (distance(propPos.xz, uProps[i].xy) < uProps[i].z) vPropHidden = max(vPropHidden, uProps[i].w);
}`;

const FRAGMENT_CUT = `#include <clipping_planes_fragment>
if (vPropHidden > 0.0) {
  float propNoise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (vPropHidden > propNoise * 0.98 + 0.01) discard;
}`;

function segmentDistance(p: Point, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const t = THREE.MathUtils.clamp(((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return Math.hypot(p.x - ax - dx * t, p.z - az - dz * t);
}

/** Takes tall props out of the picture while they stand between the camera and the fighters. Their shadows stay. */
export class PropHider {
  private readonly props: Prop[] = [];
  public readonly uniforms = { uProps: { value: Array.from({ length: MAX_PROPS }, () => new THREE.Vector4(1e6, 1e6, 0, 0)) } };

  /** `reach` is how far the prop's meshes extend from its centre, `radius` how wide it blocks the view. */
  public add(x: number, z: number, radius: number, reach: number, extras: THREE.Object3D[] = []): number {
    this.props.push({ x, z, radius, reach, hidden: 0, blocking: false, extras, off: false });
    return this.props.length - 1;
  }

  /** Adds something that has to vanish with a prop but cannot dissolve. The first eight props are the pillars, in the order of `PILLARS`. */
  public attach(index: number, extra: THREE.Object3D): void {
    this.props[index].extras.push(extra);
  }

  /** Scenery of another stage neither blocks the view nor cuts holes into what is shown now. */
  public setEnabled(index: number, enabled: boolean): void {
    this.props[index].off = !enabled;
  }

  /** Lets everything drawn with this material dissolve together with the prop it belongs to. */
  public patch(mat: THREE.Material): void {
    const before = mat.onBeforeCompile;
    mat.userData.programKey = 'cut';
    mat.onBeforeCompile = (shader, renderer) => {
      before.call(mat, shader, renderer);
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', VERTEX_HEAD)
        .replace('#include <project_vertex>', VERTEX_BODY);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vPropHidden;')
        .replace('#include <clipping_planes_fragment>', FRAGMENT_CUT);
    };
  }

  /** Call once the camera has settled for the frame. */
  public update(camera: Point, a: Point, b: Point, dt: number): void {
    const slots = this.uniforms.uProps.value;
    let used = 0;
    for (const p of this.props) {
      if (p.off) {
        p.hidden = 0;
        p.blocking = false;
        continue;
      }
      const limit = p.radius + (p.blocking ? KEEP_HIDDEN_MARGIN : MARGIN);
      p.blocking = this.blocks(p, camera, a, b, limit);
      const step = p.blocking ? dt / HIDE_TIME : -dt / SHOW_TIME;
      p.hidden = THREE.MathUtils.clamp(p.hidden + step, 0, 1);
      for (const o of p.extras) o.visible = p.hidden < 0.5;
      // Only props that are going or gone need the shaders' attention
      if (p.hidden > 0 && used < MAX_PROPS) slots[used++].set(p.x, p.z, p.reach, p.hidden);
    }
    while (used < MAX_PROPS) slots[used++].set(1e6, 1e6, 0, 0);
  }

  /** Is the prop inside the wedge from the camera to both fighters and the space between them? */
  private blocks(p: Prop, camera: Point, a: Point, b: Point, limit: number): boolean {
    for (let i = 0; i <= 4; i++) {
      const x = a.x + ((b.x - a.x) * i) / 4;
      const z = a.z + ((b.z - a.z) * i) / 4;
      const dx = x - camera.x;
      const dz = z - camera.z;
      const depth = Math.hypot(dx, dz) || 1;
      // Something the fighters have in front of them, seen from here, hides nothing
      const ahead = ((p.x - camera.x) * dx + (p.z - camera.z) * dz) / depth;
      if (ahead > depth - 0.1 || ahead < -limit) continue;
      if (segmentDistance(p, camera.x, camera.z, x, z) < limit) return true;
    }
    return false;
  }
}
