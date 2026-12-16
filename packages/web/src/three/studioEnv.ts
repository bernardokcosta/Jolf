import * as THREE from 'three';

/**
 * Gera um mapa de ambiente PMREM procedural de alta qualidade (0 KB de download)
 * com cúpula de céu gradiente, reflexo solar principal, softboxes de preenchimento
 * e rebote suave de solo — fazendo metais, água, gelo, chapéus e bolas com clearcoat
 * refletirem luz de forma cinematográfica sem nenhum arquivo HDR externo.
 */
export function buildStudioEnvMap(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();

  // Cúpula com gradiente realista (zênite azul-celeste -> horizonte quente -> solo suave)
  const domeGeo = new THREE.SphereGeometry(24, 24, 16);
  const pos = domeGeo.attributes.position!;
  const colors = new Float32Array(pos.count * 3);
  const zenith = new THREE.Color(0x5ea8ff);
  const horizon = new THREE.Color(0xeef6ff);
  const ground = new THREE.Color(0x3b6940);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const ny = pos.getY(i) / 24;
    if (ny >= 0) {
      c.copy(horizon).lerp(zenith, Math.pow(ny, 0.65));
    } else {
      c.copy(horizon).lerp(ground, Math.min(1, Math.pow(-ny, 0.55) * 1.15));
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  domeGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  envScene.add(
    new THREE.Mesh(
      domeGeo,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }),
    ),
  );

  // Softbox principal quente (reflexo especular nítido)
  const keyPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({ color: 0xfffaf0, side: THREE.DoubleSide }),
  );
  keyPanel.position.set(10, 14, 8);
  keyPanel.lookAt(0, 0, 0);
  envScene.add(keyPanel);

  // Disco solar de alto brilho para highlights especulares vivos em metal/clearcoat
  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(3.2, 20),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
  );
  sunDisc.position.set(11, 15, 7);
  sunDisc.lookAt(0, 0, 0);
  envScene.add(sunDisc);

  // Painel lateral frio (rim/fill azulado)
  const fillPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 10),
    new THREE.MeshBasicMaterial({ color: 0x9bd6ff, side: THREE.DoubleSide }),
  );
  fillPanel.position.set(-14, 7, -9);
  fillPanel.lookAt(0, 0, 0);
  envScene.add(fillPanel);

  // Painel de recorte quente oposto (realça contornos 3D em chapéus e bordas)
  const rimPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 8),
    new THREE.MeshBasicMaterial({ color: 0xffd7a8, side: THREE.DoubleSide }),
  );
  rimPanel.position.set(-6, 9, 14);
  rimPanel.lookAt(0, 0, 0);
  envScene.add(rimPanel);

  const rt = pmrem.fromScene(envScene, 0.035);
  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      (obj.material as THREE.Material).dispose();
    }
  });
  pmrem.dispose();
  return rt;
}
