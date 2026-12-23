import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { followFraming, overviewDistance } from './cameraFraming';

const SCREENS = {
  'celular em pé': [390, 844],
  'celular pequeno': [360, 640],
  'celular deitado': [844, 390],
  'tablet em pé': [820, 1180],
  'tablet deitado': [1180, 820],
  'notebook 14"': [1366, 650],
  'notebook 15"': [1536, 730],
  'monitor 24"': [1920, 950],
} as const;

describe('enquadramento da câmera', () => {
  it('não muda o enquadramento em telas largas', () => {
    expect(followFraming(16 / 9)).toEqual({ fov: 44, distScale: 1 });
  });

  it('mostra ao menos dois corredores de largura em qualquer tela', () => {
    for (const [w, h] of Object.values(SCREENS)) {
      const f = followFraming(w / h);
      const visible = 2 * 14.5 * f.distScale * Math.tan((f.fov * Math.PI) / 360) * (w / h);
      expect(visible).toBeGreaterThan(8);
    }
  });

  it('a visão geral cabe inteira em toda tela e ângulo', () => {
    const elevation = 0.96;
    for (const [viewW, viewH] of Object.values(SCREENS)) {
      const { fov } = followFraming(viewW / viewH);
      for (const [width, depth] of [[36, 28], [16, 44], [44, 16]] as const) {
        for (let yaw = 0; yaw < 6.2; yaw += 0.4) {
          const d = overviewDistance({ width, depth, yaw, elevation, fov, viewW, viewH });
          const cam = new THREE.PerspectiveCamera(fov, viewW / viewH, 0.5, 400);
          cam.position.set(
            Math.sin(yaw) * Math.cos(elevation) * d,
            Math.sin(elevation) * d,
            Math.cos(yaw) * Math.cos(elevation) * d,
          );
          cam.lookAt(0, 0, 0);
          cam.updateMatrixWorld();
          for (const sx of [-0.5, 0.5]) {
            for (const sz of [-0.5, 0.5]) {
              const p = new THREE.Vector3(sx * width, 0, sz * depth).project(cam);
              expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
              expect(Math.abs(p.y)).toBeLessThanOrEqual(1);
            }
          }
        }
      }
    }
  });
});
