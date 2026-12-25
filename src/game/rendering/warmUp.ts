import * as THREE from 'three';

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/** Waits for some work, but no longer than until `stop` says so. */
export async function unless(stop: () => boolean, work: Promise<unknown>): Promise<void> {
  let done = false;
  const finished = work.finally(() => (done = true));
  const stopped = async () => {
    while (!done && !stop()) await nextFrame();
  };
  await Promise.race([finished, stopped()]);
}

/** Sends the textures of some objects to the graphics card, one per frame, so that no frame waits for all of them. */
export async function uploadTextures(renderer: THREE.WebGLRenderer, roots: THREE.Object3D[], cancelled: () => boolean): Promise<void> {
  const textures = new Set<THREE.Texture>();
  for (const root of roots) {
    root.traverse((o) => {
      const material = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!material) return;
      for (const t of [material.map, material.normalMap, material.roughnessMap, material.metalnessMap, material.aoMap, material.alphaMap, material.emissiveMap]) {
        if (t?.image && !uploaded.has(t)) textures.add(t);
      }
    });
  }
  for (const t of textures) {
    if (cancelled()) return;
    renderer.initTexture(t);
    uploaded.add(t);
    await nextFrame();
  }
}
const uploaded = new WeakSet<THREE.Texture>();

const drawn = new Set<string>();

/**
 * Draws new objects for the first time without showing them, two per frame. The graphics driver finishes a shader only
 * when it is first used, however early it was built. Call `show` on the result to let them appear.
 */
export async function drawUnseen(kind: string, group: THREE.Object3D, parts: THREE.Object3D[], cancelled: () => boolean): Promise<() => void> {
  const meshes: { mesh: THREE.Mesh; layers: number }[] = [];
  group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push({ mesh: o as THREE.Mesh, layers: o.layers.mask });
  });
  const materials = new Set<THREE.Material>();
  const show = () => {
    for (const { mesh, layers } of meshes) mesh.layers.mask = layers;
    for (const m of materials) m.colorWrite = m.depthWrite = true;
  };
  if (drawn.has(kind)) return show;
  for (const { mesh } of meshes) mesh.layers.mask = 0;
  group.visible = true;
  const fresh = new Set<THREE.Object3D>();
  for (const part of parts) part.traverseVisible((o) => fresh.add(o));
  let count = 0;
  for (const { mesh, layers } of meshes) {
    if (!fresh.has(mesh)) continue;
    if (cancelled()) break;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!m.colorWrite || !m.depthWrite) continue; // See-through parts have their own settings
      m.colorWrite = m.depthWrite = false;
      materials.add(m);
    }
    mesh.layers.mask = layers;
    if (++count % 2 === 0) await nextFrame();
  }
  await nextFrame();
  if (!cancelled()) drawn.add(kind);
  return show;
}

const keepers = new Map<string, THREE.Material>();

/**
 * Lets go of a fighter's material. The first of each kind is kept, because the graphics card throws a shader away
 * with its last material and would have to build it again when the fighter comes back.
 */
export function retireMaterial(kind: string, material: THREE.Material): void {
  const kept = keepers.get(kind);
  if (!kept) keepers.set(kind, material);
  else if (kept !== material) material.dispose();
}
