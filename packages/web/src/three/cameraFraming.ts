/** Enquadramento da câmera conforme o formato da tela (retrato, paisagem, monitor). */

export interface FollowFraming {
  fov: number;
  /** Multiplica a distância da câmera que segue a bola. */
  distScale: number;
}

const BASE_FOV = 44;
/** A partir desta proporção (largura/altura) o enquadramento de monitor já serve. */
const WIDE_ASPECT = 1.2;
/** Celular alto em pé. */
const TALL_ASPECT = 0.46;

/** Em tela estreita a câmera abre o ângulo e recua, senão só cabe meio corredor. */
export function followFraming(aspect: number): FollowFraming {
  const k = Math.max(0, Math.min(1, (WIDE_ASPECT - aspect) / (WIDE_ASPECT - TALL_ASPECT)));
  return { fov: BASE_FOV + 14 * k, distScale: 1 + 0.3 * k };
}

export interface OverviewInput {
  width: number;
  depth: number;
  yaw: number;
  elevation: number;
  fov: number;
  viewW: number;
  viewH: number;
}

/** Faixa (px) coberta pelo HUD em cima e embaixo. */
const HUD_BAND_PX = 84;

/** Menor distância em que os quatro cantos do campo cabem na tela, fora do HUD. */
export function overviewDistance(o: OverviewInput): number {
  const tanV = Math.tan((o.fov * Math.PI) / 360);
  const tanH = tanV * (o.viewW / o.viewH);
  const usableV = tanV * Math.max(0.6, 1 - (2 * HUD_BAND_PX) / o.viewH);
  const usableH = tanH * 0.94;
  const sinY = Math.sin(o.yaw);
  const cosY = Math.cos(o.yaw);
  const sinE = Math.sin(o.elevation);
  const cosE = Math.cos(o.elevation);
  let dist = 0;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = (sx * o.width) / 2;
      const z = (sz * o.depth) / 2;
      const right = x * cosY - z * sinY;
      const toward = x * sinY + z * cosY;
      const nearer = toward * cosE;
      const up = -toward * sinE;
      dist = Math.max(dist, Math.abs(right) / usableH + nearer, Math.abs(up) / usableV + nearer);
    }
  }
  return dist + 1.5;
}
