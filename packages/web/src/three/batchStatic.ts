import * as THREE from 'three';

/** Não mudam o desenho: identidade, contadores e dados soltos. */
const KEY_IGNORED = new Set(['uuid', 'name', 'version', 'userData', '_listeners']);

/**
 * Assinatura do que o material desenha. Peças montadas em laço criam um material
 * por cópia (pérolas da coroa, portais, areia); com a mesma assinatura elas cabem
 * na mesma malha. Material com shader próprio só é igual a si mesmo.
 */
export function materialKey(mat: THREE.Material): string {
  if (Object.hasOwn(mat, 'onBeforeCompile') || Object.hasOwn(mat, 'customProgramCacheKey')) return mat.uuid;
  const parts: string[] = [];
  for (const [name, value] of Object.entries(mat) as [string, unknown][]) {
    if (KEY_IGNORED.has(name)) continue;
    let text: string;
    if (value instanceof THREE.Texture) text = value.uuid;
    else if (value instanceof THREE.Color || value instanceof THREE.Vector2 || value instanceof THREE.Euler) {
      text = value.toArray().join();
    } else if (typeof value === 'object' && value !== null) text = JSON.stringify(value);
    else text = String(value);
    parts.push(`${name}=${text}`);
  }
  return parts.join('|');
}

/**
 * Junta todas as malhas estáticas e opacas de `root` em uma malha por
 * (material igual, sombra). A cena é montada com centenas de peças pequenas (blocos,
 * paredes, postes); em GPU integrada o gargalo é o nº de draw calls, não o de
 * triângulos, e cada peça ainda era redesenhada no passe de sombra.
 *
 * Ficam de fora: subárvores em `dynamic` (animadas), materiais transparentes
 * (dependem de ordenação) e malhas com `userData.noBatch` (shader que usa o
 * espaço local, como a água).
 */
export function batchStaticMeshes(root: THREE.Group, dynamic: ReadonlySet<THREE.Object3D>): void {
  interface Bucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    parts: { geo: THREE.BufferGeometry; matrix: THREE.Matrix4; start: number; count: number }[];
    vertexCount: number;
    indexCount: number;
  }
  const buckets = new Map<string, Bucket>();
  const keys = new Map<THREE.Material, string>();
  const keyOf = (mat: THREE.Material): string => {
    let key = keys.get(mat);
    if (key === undefined) keys.set(mat, (key = materialKey(mat)));
    return key;
  };
  const batched: THREE.Mesh[] = [];

  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();

  const visit = (obj: THREE.Object3D): void => {
    if (dynamic.has(obj)) return;
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && !mesh.userData.noBatch && mesh.children.length === 0) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      if (mats.every((m) => !m.transparent)) {
        const geo = mesh.geometry;
        const total = geo.index ? geo.index.count : geo.attributes.position!.count;
        const ranges =
          Array.isArray(mesh.material) && geo.groups.length > 0
            ? geo.groups.map((g) => ({
                start: g.start,
                count: Math.min(g.count, total - g.start),
                mat: mats[g.materialIndex ?? 0]!,
              }))
            : [{ start: 0, count: total, mat: mats[0]! }];
        const matrix = toRoot.clone().multiply(mesh.matrixWorld);
        for (const r of ranges) {
          const key = `${keyOf(r.mat)}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}`;
          let bucket = buckets.get(key);
          if (!bucket) {
            bucket = {
              material: r.mat,
              castShadow: mesh.castShadow,
              receiveShadow: mesh.receiveShadow,
              parts: [],
              vertexCount: 0,
              indexCount: 0,
            };
            buckets.set(key, bucket);
          }
          bucket.parts.push({ geo, matrix, start: r.start, count: r.count });
          bucket.indexCount += r.count;
        }
        batched.push(mesh);
      }
    }
    for (const child of obj.children) visit(child);
  };
  visit(root);

  const v = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3();
  for (const bucket of buckets.values()) {
    const pos: number[] = [];
    const nor: number[] = [];
    const uvs: number[] = [];
    const index = new Uint32Array(bucket.indexCount);
    let w = 0;
    for (const part of bucket.parts) {
      const p = part.geo.attributes.position!;
      const n = part.geo.attributes.normal;
      const uv = part.geo.attributes.uv;
      normalMatrix.getNormalMatrix(part.matrix);
      // Copia só os vértices usados por este intervalo (um cubo com 6 materiais
      // não deve duplicar os 24 vértices em cada material).
      const remap = new Map<number, number>();
      for (let i = part.start; i < part.start + part.count; i++) {
        const src = part.geo.index ? part.geo.index.getX(i) : i;
        let dst = remap.get(src);
        if (dst === undefined) {
          dst = pos.length / 3;
          remap.set(src, dst);
          v.fromBufferAttribute(p, src).applyMatrix4(part.matrix);
          pos.push(v.x, v.y, v.z);
          if (n) v.fromBufferAttribute(n, src).applyMatrix3(normalMatrix).normalize();
          else v.set(0, 1, 0);
          nor.push(v.x, v.y, v.z);
          uvs.push(uv ? uv.getX(src) : 0, uv ? uv.getY(src) : 0);
        }
        index[w++] = dst;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    const merged = new THREE.Mesh(geo, bucket.material);
    merged.castShadow = bucket.castShadow;
    merged.receiveShadow = bucket.receiveShadow;
    merged.matrixAutoUpdate = false;
    root.add(merged);
  }

  for (const mesh of batched) {
    const parent = mesh.parent;
    mesh.removeFromParent();
    // Remove grupos que ficaram vazios (ilhotas, árvores).
    let g = parent;
    while (g && g !== root && g.children.length === 0 && !dynamic.has(g)) {
      const up: THREE.Object3D | null = g.parent;
      g.removeFromParent();
      g = up;
    }
  }
}
