import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { batchStaticMeshes, materialKey } from './batchStatic';

describe('batchStaticMeshes', () => {
  it('junta malhas do mesmo material preservando posição e contagem de triângulos', () => {
    const root = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial();
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
      m.position.x = i * 10;
      root.add(m);
    }
    batchStaticMeshes(root, new Set());
    expect(root.children).toHaveLength(1);
    const merged = root.children[0] as THREE.Mesh;
    expect(merged.geometry.index!.count).toBe(5 * 36);
    const box = new THREE.Box3().setFromObject(root);
    expect(box.min.x).toBeCloseTo(-0.5);
    expect(box.max.x).toBeCloseTo(40.5);
  });

  it('trata materiais iguais como um só, sem misturar os diferentes', () => {
    const gold = () => new THREE.MeshStandardMaterial({ color: 0xffd700, roughness: 0.3 });
    expect(materialKey(gold())).toBe(materialKey(gold()));
    expect(materialKey(gold())).not.toBe(materialKey(new THREE.MeshStandardMaterial({ color: 0xffd700 })));
    expect(materialKey(gold())).not.toBe(materialKey(new THREE.MeshPhysicalMaterial({ color: 0xffd700, roughness: 0.3 })));
    // Shader próprio carrega uniforms que a assinatura não vê.
    const patched = [gold(), gold()].map((m) => Object.assign(m, { onBeforeCompile: () => {} }));
    expect(materialKey(patched[0]!)).not.toBe(materialKey(patched[1]!));

    const root = new THREE.Group();
    const geo = new THREE.BoxGeometry(1, 1, 1);
    root.add(new THREE.Mesh(geo, gold()), new THREE.Mesh(geo, gold()), new THREE.Mesh(geo, new THREE.MeshStandardMaterial()));
    batchStaticMeshes(root, new Set());
    expect(root.children).toHaveLength(2);
  });

  it('não mexe em peças animadas, transparentes ou marcadas com noBatch', () => {
    const root = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial();
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const spinner = new THREE.Group();
    spinner.add(new THREE.Mesh(geo, mat));
    const glass = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ transparent: true }));
    const water = new THREE.Mesh(geo, mat);
    water.userData.noBatch = true;
    root.add(spinner, glass, water);
    batchStaticMeshes(root, new Set([spinner]));
    expect(root.children).toEqual([spinner, glass, water]);
    expect(spinner.children).toHaveLength(1);
  });
});
