import * as THREE from 'three';
import { batchStaticMeshes } from './batchStatic';

const hatTexCache = new Map<string, THREE.CanvasTexture>();

function getHatTexture(kind: 'party' | 'straw' | 'wizard'): THREE.CanvasTexture | null {
  const cached = hatTexCache.get(kind);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;

  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  if (kind === 'party') {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#f472b6');
    grad.addColorStop(0.5, '#ec4899');
    grad.addColorStop(1, '#be185d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    // Diagonal festive stripes
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.lineWidth = 14;
    for (let x = -size; x < size * 2; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + size * 0.6, size);
      ctx.stroke();
    }
    // Confetti dots
    const dotColors = ['#38bdf8', '#fef08a', '#4ade80', '#ffffff'];
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = dotColors[i % dotColors.length]!;
      ctx.beginPath();
      ctx.arc((i * 53 + 17) % size, (i * 37 + 13) % size, 5 + (i % 3) * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'straw') {
    ctx.fillStyle = '#f5b93b';
    ctx.fillRect(0, 0, size, size);
    // Woven straw pattern
    for (let y = 0; y < size; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? 'rgba(180, 83, 9, 0.28)' : 'rgba(254, 243, 199, 0.28)';
      ctx.fillRect(0, y, size, 3);
    }
    for (let x = 0; x < size; x += 16) {
      for (let y = 0; y < size; y += 16) {
        const off = ((y / 16) % 2) * 8;
        ctx.fillStyle = 'rgba(146, 64, 14, 0.22)';
        ctx.fillRect((x + off) % size, y, 7, 7);
      }
    }
    // Colorful embroidered zigzag near bottom
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 8;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const y = size * 0.78 + (x % 32 === 0 ? -10 : 10);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const y = size * 0.88 + (x % 32 === 0 ? 8 : -8);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else if (kind === 'wizard') {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#1e1b4b');
    grad.addColorStop(0.55, '#312e81');
    grad.addColorStop(1, '#3730a3');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    // Gold stars and crescents
    ctx.fillStyle = '#fde047';
    for (let i = 0; i < 20; i++) {
      const sx = (i * 67 + 23) % size;
      const sy = (i * 43 + 19) % size;
      const r = 4 + (i % 3) * 2.5;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        const rad = k % 2 === 0 ? r : r * 0.35;
        const px = sx + Math.cos(a) * rad;
        const py = sy + Math.sin(a) * rad;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
    // Crescent moons
    for (const [mx, my, mr] of [[60, 120, 14], [185, 90, 12], [130, 185, 13]] as const) {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#312e81';
      ctx.beginPath();
      ctx.arc(mx + mr * 0.42, my - mr * 0.15, mr * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  hatTexCache.set(kind, tex);
  return tex;
}

/**
 * Builds a smooth tapered tube along a 3D curve (for curved horns, crooked wizard tips, santa hats).
 */
function buildTaperedTube(
  points: THREE.Vector3[],
  radiusStart: number,
  radiusEnd: number,
  tubularSegments = 16,
  radialSegments = 12,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const center = curve.getPointAt(t);
    const N = frames.normals[i]!;
    const B = frames.binormals[i]!;
    // Smooth ease-out taper
    const r = radiusStart * (1 - t) + radiusEnd * t;
    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      const vx = center.x + r * (cos * N.x + sin * B.x);
      const vy = center.y + r * (cos * N.y + sin * B.y);
      const vz = center.z + r * (cos * N.z + sin * B.z);
      positions.push(vx, vy, vz);
      uvs.push(j / radialSegments, t);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function phys(opts: THREE.MeshPhysicalMaterialParameters): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    roughness: 0.4,
    metalness: 0.08,
    ...opts,
  });
}

/**
 * Constrói o chapéu / acessório 3D detalhado que acompanha o topo da bola sem girar de ponta-cabeça.
 */
export function buildBallHat(hatId: string, accentHex: number): THREE.Group | null {
  if (!hatId || hatId === 'none') return null;
  const g = new THREE.Group();

  switch (hatId) {
    case 'crown': {
      const goldMat = phys({
        color: 0xfacc15,
        metalness: 0.88,
        roughness: 0.16,
        clearcoat: 0.5,
        emissive: 0x3b2a00,
        emissiveIntensity: 0.25,
      });
      const velvetMat = phys({
        color: 0x991b1b,
        roughness: 0.88,
        metalness: 0.02,
        sheen: 0.7,
        sheenColor: new THREE.Color(0xf87171),
      });
      // Royal inner velvet cushion
      const cushion = new THREE.Mesh(new THREE.SphereGeometry(0.185, 18, 12), velvetMat);
      cushion.scale.set(1, 0.72, 1);
      cushion.position.y = 0.12;
      g.add(cushion);

      // Flared sculpted gold band via LatheGeometry
      const bandPts = [
        new THREE.Vector2(0.185, 0.0),
        new THREE.Vector2(0.205, 0.025),
        new THREE.Vector2(0.202, 0.075),
        new THREE.Vector2(0.23, 0.15),
        new THREE.Vector2(0.215, 0.155),
        new THREE.Vector2(0.18, 0.02),
      ];
      const band = new THREE.Mesh(new THREE.LatheGeometry(bandPts, 24), goldMat);
      g.add(band);

      // Bottom & mid ornate beaded rings
      const lowerRing = new THREE.Mesh(new THREE.TorusGeometry(0.198, 0.018, 10, 28), goldMat);
      lowerRing.rotation.x = Math.PI / 2;
      lowerRing.position.y = 0.025;
      g.add(lowerRing);

      // 6 sculpted crown points with pearl tips + faceted jewels in gold bezels
      const gemColors = [0xff1e56, 0x38bdf8, 0x22c55e];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.14, 6), goldMat);
        spike.position.set(Math.cos(a) * 0.215, 0.195, Math.sin(a) * 0.215);
        spike.rotation.z = -Math.cos(a) * 0.16;
        spike.rotation.x = Math.sin(a) * 0.16;
        g.add(spike);

        const pearl = new THREE.Mesh(
          new THREE.SphereGeometry(0.026, 10, 8),
          phys({ color: 0xfffbeb, roughness: 0.12, metalness: 0.1, clearcoat: 1.0 }),
        );
        pearl.position.set(Math.cos(a) * 0.228, 0.268, Math.sin(a) * 0.228);
        g.add(pearl);

        const gHex = gemColors[i % gemColors.length]!;
        const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 8, 12), goldMat);
        bezel.position.set(Math.cos(a) * 0.208, 0.085, Math.sin(a) * 0.208);
        bezel.lookAt(Math.cos(a) * 2, 0.085, Math.sin(a) * 2);
        g.add(bezel);

        const gem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.028, 0),
          phys({
            color: gHex,
            emissive: gHex,
            emissiveIntensity: 0.35,
            roughness: 0.08,
            metalness: 0.15,
            clearcoat: 1.0,
          }),
        );
        gem.position.set(Math.cos(a) * 0.213, 0.085, Math.sin(a) * 0.213);
        g.add(gem);
      }

      // Top orb finial
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), goldMat);
      orb.position.y = 0.265;
      g.add(orb);
      break;
    }

    case 'tophat': {
      const feltMat = phys({
        color: 0x18181b,
        roughness: 0.72,
        metalness: 0.04,
        sheen: 0.45,
        sheenColor: new THREE.Color(0x52525b),
      });
      const ribbonMat = phys({
        color: 0xdc2626,
        roughness: 0.32,
        metalness: 0.12,
        clearcoat: 0.35,
      });
      const goldMat = phys({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 });

      // Classic bell-crowned top hat with curled brim via LatheGeometry
      const profile = [
        new THREE.Vector2(0.0, 0.01),
        new THREE.Vector2(0.28, 0.01),
        new THREE.Vector2(0.34, 0.035),
        new THREE.Vector2(0.35, 0.055),
        new THREE.Vector2(0.32, 0.062),
        new THREE.Vector2(0.21, 0.035),
        new THREE.Vector2(0.195, 0.055),
        new THREE.Vector2(0.188, 0.16),
        new THREE.Vector2(0.218, 0.36),
        new THREE.Vector2(0.21, 0.375),
        new THREE.Vector2(0.0, 0.378),
      ];
      const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 28), feltMat);
      g.add(body);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.196, 0.199, 0.068, 24), ribbonMat);
      band.position.y = 0.082;
      g.add(band);

      // Gold buckle on front
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.062, 0.025), goldMat);
      buckle.position.set(0, 0.082, 0.196);
      g.add(buckle);
      const buckleInner = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.036, 0.03), ribbonMat);
      buckleInner.position.set(0, 0.082, 0.197);
      g.add(buckleInner);
      break;
    }

    case 'cap': {
      const mainColor = accentHex === 0xffffff ? 0x2563eb : accentHex;
      const capMat = phys({ color: mainColor, roughness: 0.62, metalness: 0.04 });
      const whiteMat = phys({ color: 0xf8fafc, roughness: 0.45 });

      // Smooth rounded dome
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.238, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.54),
        capMat,
      );
      dome.position.y = -0.025;
      g.add(dome);

      // Subtle panel seam ribs
      const seamMat = phys({ color: mainColor, roughness: 0.8 });
      for (let i = 0; i < 6; i++) {
        const rib = new THREE.Mesh(
          new THREE.TorusGeometry(0.239, 0.005, 6, 16, Math.PI * 0.52),
          seamMat,
        );
        rib.rotation.y = (i * Math.PI) / 3;
        rib.position.y = -0.025;
        g.add(rib);
      }

      // Sculpted curved visor (ExtrudeGeometry rounded bill)
      const visorShape = new THREE.Shape();
      visorShape.moveTo(-0.16, 0);
      visorShape.quadraticCurveTo(-0.17, 0.24, 0, 0.27);
      visorShape.quadraticCurveTo(0.17, 0.24, 0.16, 0);
      visorShape.quadraticCurveTo(0, 0.04, -0.16, 0);
      const visorGeo = new THREE.ExtrudeGeometry(visorShape, {
        depth: 0.026,
        bevelEnabled: true,
        bevelThickness: 0.007,
        bevelSize: 0.006,
        bevelSegments: 3,
      });
      visorGeo.rotateX(Math.PI / 2);
      const visor = new THREE.Mesh(visorGeo, capMat);
      visor.position.set(0, 0.022, 0.12);
      visor.rotation.x = 0.08;
      g.add(visor);

      // Front embroidered badge + top button
      const badge = new THREE.Mesh(new THREE.CircleGeometry(0.055, 16), whiteMat);
      badge.position.set(0, 0.095, 0.215);
      badge.rotation.x = -0.45;
      g.add(badge);

      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), whiteMat);
      btn.scale.y = 0.65;
      btn.position.y = 0.215;
      g.add(btn);
      break;
    }

    case 'party': {
      const partyTex = getHatTexture('party');
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.205, 0.46, 24),
        phys({ map: partyTex ?? undefined, color: 0xffffff, roughness: 0.42, clearcoat: 0.25 }),
      );
      cone.position.y = 0.23;
      g.add(cone);

      // Festive ruffled collar puffs around base
      const ruffColors = [0xfacc15, 0x38bdf8, 0x4ade80, 0xf472b6];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(0.042, 10, 8),
          phys({ color: ruffColors[i % ruffColors.length]!, roughness: 0.55 }),
        );
        puff.position.set(Math.cos(a) * 0.2, 0.02, Math.sin(a) * 0.2);
        g.add(puff);
      }

      // Fluffy multi-sphere pom-pom on top
      const pomMat = phys({ color: 0x38bdf8, roughness: 0.7 });
      const pomCenter = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), pomMat);
      pomCenter.position.y = 0.47;
      g.add(pomCenter);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const sub = new THREE.Mesh(
          new THREE.SphereGeometry(0.036, 8, 6),
          phys({ color: i % 2 === 0 ? 0xfef08a : 0x7dd3fc, roughness: 0.7 }),
        );
        sub.position.set(Math.cos(a) * 0.048, 0.47 + (i % 2 === 0 ? 0.02 : -0.015), Math.sin(a) * 0.048);
        g.add(sub);
      }
      break;
    }

    case 'halo': {
      const outerHalo = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.038, 16, 36),
        phys({
          color: 0xfef08a,
          emissive: 0xfacc15,
          emissiveIntensity: 0.95,
          metalness: 0.5,
          roughness: 0.12,
          clearcoat: 1.0,
        }),
      );
      outerHalo.rotation.x = Math.PI / 2;
      outerHalo.position.y = 0.23;
      g.add(outerHalo);

      const innerGlow = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.056, 12, 32),
        new THREE.MeshBasicMaterial({
          color: 0xfef9c3,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
        }),
      );
      innerGlow.rotation.x = Math.PI / 2;
      innerGlow.position.y = 0.23;
      g.add(innerGlow);

      // Orbiting tiny golden sparkles
      const sparkles = new THREE.Group();
      sparkles.position.y = 0.23;
      const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), sparkMat);
        sp.position.set(Math.cos(a) * 0.31, (i % 2 === 0 ? 0.04 : -0.04), Math.sin(a) * 0.31);
        sparkles.add(sp);
      }
      g.add(sparkles);
      g.userData.haloSparkles = sparkles;
      break;
    }

    case 'horns': {
      const hornMat = phys({
        color: 0xb91c1c,
        emissive: 0x450a0a,
        emissiveIntensity: 0.45,
        roughness: 0.22,
        metalness: 0.18,
        clearcoat: 0.75,
      });
      const baseRingMat = phys({ color: 0x18181b, roughness: 0.4, metalness: 0.5 });

      for (const side of [-1, 1]) {
        const pts = [
          new THREE.Vector3(side * 0.12, -0.01, 0),
          new THREE.Vector3(side * 0.19, 0.1, -0.01),
          new THREE.Vector3(side * 0.22, 0.23, 0.02),
          new THREE.Vector3(side * 0.15, 0.33, 0.06),
        ];
        const horn = new THREE.Mesh(buildTaperedTube(pts, 0.068, 0.008, 16, 12), hornMat);
        g.add(horn);

        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.018, 8, 16), baseRingMat);
        collar.position.set(side * 0.125, 0.01, 0);
        collar.rotation.x = Math.PI / 2;
        collar.rotation.y = side * 0.4;
        g.add(collar);
      }
      break;
    }

    case 'propeller': {
      // Multi-color 4-panel beanie dome!
      const panelCols = [0xef4444, 0xfacc15, 0x22c55e, 0x3b82f6];
      for (let i = 0; i < 4; i++) {
        const panel = new THREE.Mesh(
          new THREE.SphereGeometry(
            0.232,
            10,
            12,
            (i * Math.PI) / 2,
            Math.PI / 2,
            0,
            Math.PI * 0.52,
          ),
          phys({ color: panelCols[i]!, roughness: 0.65 }),
        );
        panel.position.y = -0.02;
        g.add(panel);
      }

      // Rolled cuff rim
      const cuff = new THREE.Mesh(
        new THREE.TorusGeometry(0.228, 0.024, 10, 24),
        phys({ color: 0x1e3a8a, roughness: 0.72 }),
      );
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = 0.0;
      g.add(cuff);

      // Brass shaft + collar
      const brassMat = phys({ color: 0xfacc15, metalness: 0.85, roughness: 0.18 });
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.03, 14), brassMat);
      collar.position.y = 0.22;
      g.add(collar);
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 10), brassMat);
      pin.position.y = 0.27;
      g.add(pin);

      // Contoured 2-blade propeller with rounded paddle tips
      const prop = new THREE.Group();
      prop.position.y = 0.32;
      const bladeMat = phys({ color: 0xef4444, roughness: 0.25, clearcoat: 0.7 });
      const tipMat = phys({ color: 0xfef08a, roughness: 0.25, clearcoat: 0.7 });
      for (const side of [-1, 1]) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.018, 0.075), bladeMat);
        blade.position.set(side * 0.12, 0, 0);
        blade.rotation.x = side * 0.22;
        prop.add(blade);
        const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.018, 12), tipMat);
        tip.position.set(side * 0.23, 0, 0);
        tip.rotation.x = side * 0.22;
        prop.add(tip);
      }
      const hub = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 12), brassMat);
      hub.scale.y = 0.8;
      prop.add(hub);
      g.add(prop);
      g.userData.propeller = prop;
      break;
    }

    case 'cowboy': {
      const leather = phys({
        color: 0x854d0e,
        roughness: 0.72,
        metalness: 0.05,
        sheen: 0.35,
        sheenColor: new THREE.Color(0xd97706),
      });
      const darkBand = phys({ color: 0x451a03, roughness: 0.55 });
      const silver = phys({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.15 });

      // Curved upturned brim via deformed LatheGeometry
      const brimGeo = new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.18, 0.01),
          new THREE.Vector2(0.26, 0.012),
          new THREE.Vector2(0.36, 0.035),
          new THREE.Vector2(0.4, 0.068),
          new THREE.Vector2(0.385, 0.08),
          new THREE.Vector2(0.25, 0.03),
          new THREE.Vector2(0.18, 0.025),
        ],
        28,
      );
      // Bend sides upward more than front/back for authentic cowboy curl
      const bp = brimGeo.attributes.position!;
      for (let i = 0; i < bp.count; i++) {
        const x = bp.getX(i);
        const y = bp.getY(i);
        const z = bp.getZ(i);
        const sideLift = (x * x) * 0.42;
        const frontDip = (z * z) * 0.1;
        bp.setY(i, y + sideLift - frontDip);
        bp.setZ(i, z * 1.15);
      }
      brimGeo.computeVertexNormals();
      const brim = new THREE.Mesh(brimGeo, leather);
      g.add(brim);

      // Pinched crown (two side domes + lower body)
      const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.205, 0.18, 20), leather);
      crownBase.position.y = 0.12;
      crownBase.scale.z = 1.12;
      g.add(crownBase);

      for (const sx of [-0.065, 0.065]) {
        const ridge = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), leather);
        ridge.scale.set(0.85, 0.72, 1.45);
        ridge.position.set(sx, 0.21, 0);
        g.add(ridge);
      }

      // Leather hatband + silver concho buckle
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.202, 0.212, 0.048, 20), darkBand);
      band.scale.z = 1.12;
      band.position.y = 0.06;
      g.add(band);

      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.035, 0), silver);
      star.scale.set(1, 1, 0.35);
      star.position.set(0, 0.065, 0.232);
      g.add(star);
      break;
    }

    case 'viking': {
      const steel = phys({ color: 0x64748b, metalness: 0.85, roughness: 0.24, clearcoat: 0.25 });
      const bronze = phys({ color: 0xd97706, metalness: 0.82, roughness: 0.26 });
      const ivory = phys({ color: 0xfef3c7, roughness: 0.32, clearcoat: 0.4 });

      // Riveted steel dome
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.248, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.54),
        steel,
      );
      dome.position.y = -0.025;
      g.add(dome);

      // Central bronze crest strap front-to-back
      const crest = new THREE.Mesh(new THREE.TorusGeometry(0.248, 0.018, 8, 20, Math.PI), bronze);
      crest.rotation.y = Math.PI / 2;
      crest.position.y = -0.02;
      g.add(crest);

      // Ornate brow rim with metallic rivets
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.244, 0.028, 10, 28), bronze);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.0;
      g.add(rim);

      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), steel);
        rivet.position.set(Math.cos(a) * 0.266, 0.0, Math.sin(a) * 0.266);
        g.add(rivet);
      }

      // Curved ivory Viking horns with bronze base caps
      for (const side of [-1, 1]) {
        const pts = [
          new THREE.Vector3(side * 0.22, 0.08, 0),
          new THREE.Vector3(side * 0.34, 0.14, 0.02),
          new THREE.Vector3(side * 0.37, 0.27, 0.05),
          new THREE.Vector3(side * 0.29, 0.37, 0.08),
        ];
        const horn = new THREE.Mesh(buildTaperedTube(pts, 0.062, 0.008, 16, 12), ivory);
        g.add(horn);

        const cap = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.018, 8, 14), bronze);
        cap.position.set(side * 0.225, 0.082, 0);
        cap.rotation.y = Math.PI / 2;
        cap.rotation.x = side * 0.35;
        g.add(cap);
      }
      break;
    }

    case 'chicken': {
      const white = phys({ color: 0xffffff, roughness: 0.48, clearcoat: 0.15 });
      const red = phys({ color: 0xef4444, roughness: 0.38, clearcoat: 0.3 });
      const orange = phys({ color: 0xf97316, roughness: 0.32, clearcoat: 0.4 });
      const black = phys({ color: 0x09090b, roughness: 0.1, clearcoat: 1.0 });

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.185, 20, 16), white);
      body.scale.set(0.96, 0.85, 1.28);
      body.position.set(0, 0.11, -0.02);
      g.add(body);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 14), white);
      head.position.set(0, 0.255, 0.11);
      g.add(head);

      // Plump 3-lobe red comb
      for (const [cz, cy, r] of [[0.145, 0.38, 0.044], [0.095, 0.395, 0.052], [0.04, 0.365, 0.04]] as const) {
        const comb = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), red);
        comb.scale.set(0.62, 1.15, 1.0);
        comb.position.set(0, cy, cz);
        g.add(comb);
      }

      // Upper & lower beak + double wattle
      const upperBeak = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.11, 8), orange);
      upperBeak.rotation.x = Math.PI / 2 + 0.08;
      upperBeak.position.set(0, 0.248, 0.265);
      g.add(upperBeak);

      const lowerBeak = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.075, 8), orange);
      lowerBeak.rotation.x = Math.PI / 2 - 0.12;
      lowerBeak.position.set(0, 0.222, 0.245);
      g.add(lowerBeak);

      for (const sx of [-0.022, 0.022]) {
        const wattle = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), red);
        wattle.scale.y = 1.3;
        wattle.position.set(sx, 0.19, 0.215);
        g.add(wattle);
      }

      // Glossy eyes with white catchlights
      for (const sx of [-0.075, 0.075]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), black);
        eye.position.set(sx, 0.275, 0.205);
        g.add(eye);
        const glint = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), white);
        glint.position.set(sx + (sx > 0 ? 0.006 : -0.006), 0.283, 0.224);
        g.add(glint);
      }

      // Layered sculpted wings + fanned tail feathers
      for (const sx of [-0.17, 0.17]) {
        const wing = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), white);
        wing.scale.set(0.45, 0.72, 1.35);
        wing.position.set(sx, 0.12, -0.02);
        wing.rotation.z = sx > 0 ? -0.2 : 0.2;
        g.add(wing);
      }
      for (const [tx, ty, rz] of [[0, 0.21, 0], [-0.055, 0.19, 0.3], [0.055, 0.19, -0.3]] as const) {
        const feather = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.17, 8), white);
        feather.rotation.x = -0.7;
        feather.rotation.z = rz;
        feather.position.set(tx, ty, -0.23);
        g.add(feather);
      }
      break;
    }

    case 'claudecode': {
      // Iconic voxel/pixel Clawd mascot with crisp layered shading & glossy eyes
      const coral = phys({ color: 0xd97757, roughness: 0.38, metalness: 0.04, clearcoat: 0.25 });
      const coralShade = phys({ color: 0xc26142, roughness: 0.45 });
      const dark = phys({ color: 0x111827, roughness: 0.15, clearcoat: 0.9 });

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.195, 0.175), coral);
      body.position.set(0, 0.175, 0);
      g.add(body);

      // Subtle pixel top bevel highlight
      const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.02, 0.15), coral);
      topCap.position.set(0, 0.278, 0);
      g.add(topCap);

      for (const sx of [-0.2, 0.2]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.078, 0.115), coral);
        arm.position.set(sx, 0.175, 0);
        g.add(arm);
      }

      for (const sx of [-0.11, -0.04, 0.04, 0.11]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.085, 0.085), coralShade);
        leg.position.set(sx, 0.042, 0);
        g.add(leg);
      }

      for (const sz of [0.09, -0.09]) {
        for (const sx of [-0.075, 0.075]) {
          const eye = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.056, 0.016), dark);
          eye.position.set(sx, 0.195, sz);
          g.add(eye);
        }
      }
      break;
    }

    case 'wizard': {
      const wizTex = getHatTexture('wizard');
      const indigo = phys({
        map: wizTex ?? undefined,
        color: 0xffffff,
        roughness: 0.62,
        sheen: 0.5,
        sheenColor: new THREE.Color(0x818cf8),
      });
      const gold = phys({
        color: 0xfacc15,
        metalness: 0.85,
        roughness: 0.2,
        emissive: 0x422006,
        emissiveIntensity: 0.35,
      });

      // Wide slightly wavy brim
      const brimGeo = new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.16, 0.01),
          new THREE.Vector2(0.28, 0.015),
          new THREE.Vector2(0.39, 0.045),
          new THREE.Vector2(0.37, 0.06),
          new THREE.Vector2(0.18, 0.03),
        ],
        28,
      );
      const bp = brimGeo.attributes.position!;
      for (let i = 0; i < bp.count; i++) {
        const x = bp.getX(i);
        const z = bp.getZ(i);
        const r = Math.hypot(x, z);
        if (r > 0.22) {
          bp.setY(i, bp.getY(i) + Math.sin(Math.atan2(z, x) * 3) * 0.018);
        }
      }
      brimGeo.computeVertexNormals();
      g.add(new THREE.Mesh(brimGeo, indigo));

      // Gold buckle band
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.21, 0.068, 22), gold);
      band.position.y = 0.072;
      g.add(band);

      // Crooked/curved wizard cone via tapered tube!
      const tipPts = [
        new THREE.Vector3(0, 0.06, 0),
        new THREE.Vector3(0, 0.24, -0.02),
        new THREE.Vector3(0.03, 0.42, -0.09),
        new THREE.Vector3(0.09, 0.54, -0.2),
      ];
      const crookedCone = new THREE.Mesh(buildTaperedTube(tipPts, 0.205, 0.012, 18, 18), indigo);
      g.add(crookedCone);

      // Glowing star charm hanging off the tip
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.04, 0),
        phys({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.9, metalness: 0.6, roughness: 0.15 }),
      );
      star.position.set(0.095, 0.52, -0.21);
      g.add(star);
      break;
    }

    case 'chef': {
      const white = phys({ color: 0xffffff, roughness: 0.68, sheen: 0.3, sheenColor: new THREE.Color(0xe2e8f0) });
      const trim = phys({ color: 0xe2e8f0, roughness: 0.72 });

      // Pleated headband
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.208, 0.192, 0.165, 24), white);
      band.position.y = 0.082;
      g.add(band);

      const lowerTrim = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.014, 8, 24), trim);
      lowerTrim.rotation.x = Math.PI / 2;
      lowerTrim.position.y = 0.015;
      g.add(lowerTrim);

      // Vertical fabric pleats around band
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const pleat = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.155, 6), trim);
        pleat.position.set(Math.cos(a) * 0.202, 0.085, Math.sin(a) * 0.202);
        g.add(pleat);
      }

      // Billowy multi-puff toque crown
      const puffs: [number, number, number, number][] = [
        [0, 0.275, 0, 0.175],
        [0.125, 0.235, 0.075, 0.125],
        [-0.125, 0.235, 0.075, 0.125],
        [0.125, 0.235, -0.075, 0.125],
        [-0.125, 0.235, -0.075, 0.125],
        [0, 0.245, 0.13, 0.115],
        [0, 0.245, -0.13, 0.115],
      ];
      for (const [px, py, pz, r] of puffs) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), white);
        puff.position.set(px, py, pz);
        g.add(puff);
      }
      break;
    }

    case 'pirate': {
      // Sculpted Captain Bicorne/Tricorne Hat (NO MORE BOX!)
      const black = phys({
        color: 0x18181b,
        roughness: 0.7,
        sheen: 0.4,
        sheenColor: new THREE.Color(0x52525b),
      });
      const gold = phys({ color: 0xfacc15, metalness: 0.85, roughness: 0.22 });
      const white = phys({ color: 0xf8fafc, roughness: 0.35 });
      const redFeather = phys({ color: 0xef4444, roughness: 0.55 });

      // Inner rounded crown dome
      const crown = new THREE.Mesh(
        new THREE.SphereGeometry(0.21, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
        black,
      );
      crown.position.y = 0.0;
      g.add(crown);

      // Sculpted curved upturned front & back pirate bicorne brim
      const flapShape = new THREE.Shape();
      flapShape.moveTo(-0.34, 0.0);
      flapShape.quadraticCurveTo(-0.22, 0.24, 0, 0.29);
      flapShape.quadraticCurveTo(0.22, 0.24, 0.34, 0.0);
      flapShape.quadraticCurveTo(0, 0.06, -0.34, 0.0);
      const flapGeo = new THREE.ExtrudeGeometry(flapShape, {
        depth: 0.032,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 2,
      });
      // Slight backward curve on front flap
      const fp = flapGeo.attributes.position!;
      for (let i = 0; i < fp.count; i++) {
        const x = fp.getX(i);
        fp.setZ(i, fp.getZ(i) - x * x * 0.85);
      }
      flapGeo.computeVertexNormals();

      const frontFlap = new THREE.Mesh(flapGeo, black);
      frontFlap.position.set(0, 0.01, 0.16);
      g.add(frontFlap);

      const backFlap = new THREE.Mesh(flapGeo, black);
      backFlap.rotation.y = Math.PI;
      backFlap.position.set(0, 0.01, -0.16);
      g.add(backFlap);

      // Gold brocade trim arch along top edge of front flap
      const trimPts = [
        new THREE.Vector3(-0.33, 0.02, 0.07),
        new THREE.Vector3(-0.18, 0.21, 0.15),
        new THREE.Vector3(0, 0.3, 0.18),
        new THREE.Vector3(0.18, 0.21, 0.15),
        new THREE.Vector3(0.33, 0.02, 0.07),
      ];
      const goldTrim = new THREE.Mesh(buildTaperedTube(trimPts, 0.016, 0.016, 18, 8), gold);
      g.add(goldTrim);

      // Skull & crossbones emblem on front (positioned cleanly in front of flap surface)
      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 12), white);
      skull.scale.set(1.0, 1.08, 0.65);
      skull.position.set(0, 0.165, 0.212);
      g.add(skull);

      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.032, 0.035), white);
      jaw.position.set(0, 0.118, 0.212);
      g.add(jaw);

      const eyeMat = phys({ color: 0x09090b, roughness: 0.2 });
      for (const sx of [-0.02, 0.02]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), eyeMat);
        eye.position.set(sx, 0.165, 0.244);
        g.add(eye);
      }
      for (const rot of [0.65, -0.65]) {
        const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.14, 6), white);
        bone.rotation.z = rot;
        bone.position.set(0, 0.115, 0.208);
        g.add(bone);
      }

      // Jaunty red captain's plume feather on side
      const plumePts = [
        new THREE.Vector3(0.2, 0.12, 0.04),
        new THREE.Vector3(0.28, 0.26, -0.02),
        new THREE.Vector3(0.33, 0.34, -0.12),
      ];
      const plume = new THREE.Mesh(buildTaperedTube(plumePts, 0.036, 0.01, 12, 8), redFeather);
      g.add(plume);
      break;
    }

    case 'santa': {
      const redVelvet = phys({
        color: 0xdc2626,
        roughness: 0.72,
        sheen: 0.65,
        sheenColor: new THREE.Color(0xfca5a5),
      });
      const furWhite = phys({ color: 0xf8fafc, roughness: 0.92 });

      // Plush furry white brim made of overlapping soft puffs
      const baseTorus = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.052, 12, 24), furWhite);
      baseTorus.rotation.x = Math.PI / 2;
      baseTorus.position.y = 0.035;
      g.add(baseTorus);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 8), furWhite);
        f.position.set(Math.cos(a) * 0.22, 0.035 + (i % 2) * 0.01, Math.sin(a) * 0.22);
        g.add(f);
      }

      // Soft curved drooping Santa hat body
      const santaPts = [
        new THREE.Vector3(0, 0.05, 0),
        new THREE.Vector3(0, 0.22, -0.02),
        new THREE.Vector3(0.05, 0.34, -0.1),
        new THREE.Vector3(0.14, 0.31, -0.22),
        new THREE.Vector3(0.18, 0.21, -0.27),
      ];
      const hatBody = new THREE.Mesh(buildTaperedTube(santaPts, 0.205, 0.025, 18, 16), redVelvet);
      g.add(hatBody);

      // Fluffy pom-pom at drooping tip
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 12), furWhite);
      pom.position.set(0.19, 0.19, -0.28);
      g.add(pom);
      break;
    }

    case 'sombrero': {
      const strawTex = getHatTexture('straw');
      const straw = phys({ map: strawTex ?? undefined, color: 0xffffff, roughness: 0.78 });
      const red = phys({ color: 0xef4444, roughness: 0.55 });
      const green = phys({ color: 0x16a34a, roughness: 0.55 });
      const gold = phys({ color: 0xfacc15, roughness: 0.45 });

      // Classic wide upturned sombrero brim + high rounded crown via LatheGeometry
      const profile = [
        new THREE.Vector2(0.0, 0.02),
        new THREE.Vector2(0.24, 0.02),
        new THREE.Vector2(0.38, 0.045),
        new THREE.Vector2(0.46, 0.11),
        new THREE.Vector2(0.47, 0.135),
        new THREE.Vector2(0.44, 0.14),
        new THREE.Vector2(0.35, 0.068),
        new THREE.Vector2(0.21, 0.055),
        new THREE.Vector2(0.185, 0.21),
        new THREE.Vector2(0.13, 0.32),
        new THREE.Vector2(0.05, 0.355),
        new THREE.Vector2(0.0, 0.36),
      ];
      const hatMesh = new THREE.Mesh(new THREE.LatheGeometry(profile, 32), straw);
      g.add(hatMesh);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.204, 0.214, 0.055, 24), green);
      band.position.y = 0.088;
      g.add(band);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.458, 0.022, 10, 32), red);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.132;
      g.add(rim);

      // Hanging festive pom-pom tassels around brim
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const tassel = new THREE.Mesh(
          new THREE.SphereGeometry(0.026, 8, 6),
          i % 3 === 0 ? red : i % 3 === 1 ? green : gold,
        );
        tassel.position.set(Math.cos(a) * 0.46, 0.095, Math.sin(a) * 0.46);
        g.add(tassel);
      }
      break;
    }

    case 'headphones': {
      const matteDark = phys({ color: 0x1e293b, roughness: 0.32, metalness: 0.55, clearcoat: 0.4 });
      const cushionMat = phys({ color: 0x0f172a, roughness: 0.82 });
      const metalYoke = phys({ color: 0x94a3b8, metalness: 0.88, roughness: 0.2 });
      const neon = phys({
        color: 0x00f5d4,
        emissive: 0x00e5c8,
        emissiveIntensity: 0.95,
        roughness: 0.15,
      });

      // Outer headband + soft inner pad
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.036, 12, 28, Math.PI), matteDark);
      arc.position.y = -0.14;
      g.add(arc);

      const pad = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.022, 10, 20, Math.PI * 0.7), cushionMat);
      pad.rotation.z = Math.PI * 0.15;
      pad.position.y = -0.14;
      g.add(pad);

      for (const sx of [-1, 1]) {
        const x = sx * 0.285;
        // Metal yoke bracket
        const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.08, 10), metalYoke);
        yoke.position.set(x, -0.1, 0);
        g.add(yoke);

        // Plush ear cushion
        const earPad = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.032, 12, 22), cushionMat);
        earPad.rotation.y = Math.PI / 2;
        earPad.position.set(x - sx * 0.028, -0.145, 0);
        g.add(earPad);

        // Sculpted earcup shell
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.118, 0.072, 22), matteDark);
        cup.rotation.z = sx * (Math.PI / 2);
        cup.position.set(x + sx * 0.012, -0.145, 0);
        g.add(cup);

        // Glowing LED ring + center dot
        const led = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.016, 10, 22), neon);
        led.rotation.y = Math.PI / 2;
        led.position.set(x + sx * 0.052, -0.145, 0);
        g.add(led);
      }

      // Gaming mic boom on left side
      const micPts = [
        new THREE.Vector3(-0.29, -0.18, 0.04),
        new THREE.Vector3(-0.24, -0.22, 0.17),
        new THREE.Vector3(-0.14, -0.22, 0.25),
      ];
      const boom = new THREE.Mesh(buildTaperedTube(micPts, 0.012, 0.01, 10, 8), matteDark);
      g.add(boom);
      const micTip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), cushionMat);
      micTip.position.set(-0.14, -0.22, 0.25);
      g.add(micTip);
      break;
    }

    case 'cat': {
      const fur = phys({ color: 0x18181b, roughness: 0.68, sheen: 0.45, sheenColor: new THREE.Color(0x52525b) });
      const pink = phys({ color: 0xf472b6, roughness: 0.5 });
      const gold = phys({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 });

      // Cute headband arc
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.022, 10, 24, Math.PI), fur);
      band.position.y = -0.1;
      g.add(band);

      for (const side of [-1, 1]) {
        const earGroup = new THREE.Group();
        earGroup.position.set(side * 0.145, 0.09, 0);
        earGroup.rotation.z = -side * 0.34;

        // Rounded sculpted cat ear (flattened cone with 12 segments)
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.098, 0.23, 12), fur);
        ear.scale.set(1.0, 1.0, 0.55);
        earGroup.add(ear);

        const inner = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.15, 10), pink);
        inner.scale.set(1.0, 1.0, 0.45);
        inner.position.set(0, -0.015, 0.028);
        earGroup.add(inner);

        // Cute tiny gold ear-ring on left ear
        if (side === -1) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 8, 14), gold);
          ring.position.set(-0.072, -0.02, 0.01);
          ring.rotation.y = Math.PI / 2;
          earGroup.add(ring);
        }

        g.add(earGroup);
      }
      break;
    }

    case 'bunny': {
      const white = phys({ color: 0xffffff, roughness: 0.7, sheen: 0.4, sheenColor: new THREE.Color(0xfce7f3) });
      const pink = phys({ color: 0xf9a8d4, roughness: 0.52 });
      const ribbonMat = phys({ color: 0xec4899, roughness: 0.38, clearcoat: 0.3 });

      const band = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.024, 10, 24, Math.PI), white);
      band.position.y = -0.1;
      g.add(band);

      // Left ear upright, right ear playfully tilted/bent!
      for (const side of [-1, 1]) {
        const earG = new THREE.Group();
        earG.position.set(side * 0.11, 0.06, 0);
        earG.rotation.z = -side * 0.22;
        if (side === 1) earG.rotation.x = 0.28;

        const outer = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.24, 8, 14), white);
        outer.scale.set(1.0, 1.0, 0.55);
        outer.position.y = 0.14;
        earG.add(outer);

        const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.17, 6, 10), pink);
        inner.scale.set(1.0, 1.0, 0.45);
        inner.position.set(0, 0.13, 0.022);
        earG.add(inner);

        g.add(earG);
      }

      // Cute pink bow between the ears
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), ribbonMat);
      knot.position.set(0, 0.08, 0.05);
      g.add(knot);
      for (const sx of [-1, 1]) {
        const loop = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.085, 10), ribbonMat);
        loop.rotation.z = sx * (Math.PI / 2);
        loop.scale.z = 0.45;
        loop.position.set(sx * 0.045, 0.08, 0.05);
        g.add(loop);
      }
      break;
    }

    case 'frog': {
      const green = phys({ color: 0x22c55e, roughness: 0.58, sheen: 0.35, sheenColor: new THREE.Color(0x86efac) });
      const blush = phys({ color: 0xf472b6, roughness: 0.65 });
      const white = phys({ color: 0xffffff, roughness: 0.15, clearcoat: 0.9 });
      const black = phys({ color: 0x09090b, roughness: 0.1, clearcoat: 1.0 });

      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.242, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.54),
        green,
      );
      cap.position.y = -0.025;
      g.add(cap);

      // Soft rim
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.238, 0.02, 10, 24), green);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.0;
      g.add(rim);

      // Big expressive frog eyes with eyelids & catchlights
      for (const sx of [-0.13, 0.13]) {
        const bump = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), green);
        bump.position.set(sx, 0.22, 0.04);
        g.add(bump);

        const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 12), white);
        eyeW.position.set(sx, 0.23, 0.095);
        g.add(eyeW);

        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), black);
        pupil.position.set(sx, 0.232, 0.142);
        g.add(pupil);

        const glint = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), white);
        glint.position.set(sx + 0.012, 0.246, 0.165);
        g.add(glint);

        // Rosy cheeks
        const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), blush);
        cheek.scale.set(1.2, 0.7, 0.4);
        cheek.position.set(sx * 1.15, 0.07, 0.205);
        g.add(cheek);
      }

      // Cute smile arc on front
      const smile = new THREE.Mesh(
        new THREE.TorusGeometry(0.055, 0.009, 6, 14, Math.PI),
        black,
      );
      smile.rotation.z = Math.PI;
      smile.position.set(0, 0.09, 0.225);
      g.add(smile);
      break;
    }

    case 'astronaut': {
      const whiteShell = phys({ color: 0xf8fafc, roughness: 0.18, metalness: 0.12, clearcoat: 0.85 });
      const darkRubber = phys({ color: 0x1e293b, roughness: 0.75 });
      const goldVisor = phys({
        color: 0xf59e0b,
        roughness: 0.06,
        metalness: 0.95,
        clearcoat: 1.0,
        emissive: 0x451a03,
        emissiveIntensity: 0.25,
      });
      const cyanLed = phys({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.0 });

      // Main helmet dome
      const helmet = new THREE.Mesh(
        new THREE.SphereGeometry(0.285, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.68),
        whiteShell,
      );
      helmet.position.y = -0.05;
      g.add(helmet);

      // Dark neck ring
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.028, 10, 28), darkRubber);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = -0.06;
      g.add(collar);

      // Curved mirror-gold visor + rubber frame
      const visor = new THREE.Mesh(new THREE.SphereGeometry(0.225, 22, 16), goldVisor);
      visor.scale.set(1.02, 0.68, 0.62);
      visor.position.set(0, 0.055, 0.155);
      g.add(visor);

      // Side ear comms pods + LED
      for (const sx of [-1, 1]) {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.072, 0.06, 16), whiteShell);
        pod.rotation.z = Math.PI / 2;
        pod.position.set(sx * 0.275, 0.02, 0);
        g.add(pod);
        const led = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), cyanLed);
        led.position.set(sx * 0.305, 0.02, 0.02);
        g.add(led);
      }

      // Comms antenna + glowing tip
      const ant = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.016, 0.2, 8),
        phys({ color: 0x94a3b8, metalness: 0.85, roughness: 0.2 }),
      );
      ant.position.set(0.275, 0.16, -0.02);
      g.add(ant);
      const antTip = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), cyanLed);
      antTip.position.set(0.275, 0.265, -0.02);
      g.add(antTip);
      break;
    }

    case 'fire': {
      const flameGroup = new THREE.Group();
      const redMat = phys({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 0.9,
        roughness: 0.25,
      });
      const orangeMat = phys({
        color: 0xf97316,
        emissive: 0xea580c,
        emissiveIntensity: 1.0,
        roughness: 0.2,
      });
      const coreMat = phys({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 1.2,
        roughness: 0.15,
      });

      // Curved central flame tongue
      const mainPts = [
        new THREE.Vector3(0, 0.0, 0),
        new THREE.Vector3(0.02, 0.16, 0.01),
        new THREE.Vector3(-0.02, 0.32, -0.01),
        new THREE.Vector3(0.01, 0.48, 0),
      ];
      flameGroup.add(new THREE.Mesh(buildTaperedTube(mainPts, 0.12, 0.008, 12, 10), coreMat));

      // Ring of 8 curved orange/red flame tongues
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = 0.135;
        const h = 0.28 + (i % 3) * 0.065;
        const pts = [
          new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r),
          new THREE.Vector3(Math.cos(a) * (r + 0.045), h * 0.45, Math.sin(a) * (r + 0.045)),
          new THREE.Vector3(Math.cos(a + 0.25) * (r - 0.02), h, Math.sin(a + 0.25) * (r - 0.02)),
        ];
        const fl = new THREE.Mesh(
          buildTaperedTube(pts, 0.068, 0.006, 10, 8),
          i % 2 === 0 ? orangeMat : redMat,
        );
        flameGroup.add(fl);
      }

      // Floating glowing embers
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.4;
        const ember = new THREE.Mesh(new THREE.OctahedronGeometry(0.02, 0), coreMat);
        ember.position.set(Math.cos(a) * 0.18, 0.36 + (i % 3) * 0.07, Math.sin(a) * 0.18);
        flameGroup.add(ember);
      }

      g.add(flameGroup);
      g.userData.flameGroup = flameGroup;
      break;
    }

    case 'duck': {
      // Classic glossy rubber ducky!
      const yellow = phys({
        color: 0xfacc15,
        roughness: 0.22,
        metalness: 0.04,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
      });
      const orange = phys({ color: 0xf97316, roughness: 0.26, clearcoat: 0.7 });
      const black = phys({ color: 0x09090b, roughness: 0.08, clearcoat: 1.0 });
      const white = phys({ color: 0xffffff, roughness: 0.1 });

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.175, 20, 16), yellow);
      body.scale.set(0.98, 0.82, 1.3);
      body.position.set(0, 0.1, -0.02);
      g.add(body);

      // Cute upturned duck tail
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.15, 10), yellow);
      tail.rotation.x = -0.82;
      tail.position.set(0, 0.165, -0.22);
      g.add(tail);

      // Tucked sculpted wings
      for (const sx of [-0.165, 0.165]) {
        const wing = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 10), yellow);
        wing.scale.set(0.42, 0.7, 1.32);
        wing.position.set(sx, 0.11, -0.02);
        g.add(wing);
      }

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.128, 18, 14), yellow);
      head.position.set(0, 0.245, 0.1);
      g.add(head);

      // Tiny feather tuft on top of head
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.065, 8), yellow);
      tuft.position.set(0, 0.375, 0.09);
      tuft.rotation.x = -0.25;
      g.add(tuft);

      // Rounded sculpted duck bill (upper & lower!)
      const upperBill = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 10), orange);
      upperBill.scale.set(1.1, 0.38, 1.35);
      upperBill.position.set(0, 0.232, 0.225);
      g.add(upperBill);

      const lowerBill = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 8), orange);
      lowerBill.scale.set(0.95, 0.3, 1.15);
      lowerBill.position.set(0, 0.208, 0.215);
      g.add(lowerBill);

      // Glossy eyes with white catchlights
      for (const sx of [-0.068, 0.068]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.023, 12, 10), black);
        eye.position.set(sx, 0.275, 0.195);
        g.add(eye);
        const glint = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), white);
        glint.position.set(sx + (sx > 0 ? 0.006 : -0.006), 0.283, 0.214);
        g.add(glint);
      }
      break;
    }

    default:
      return null;
  }

  // Enable crisp shadows on all hat sub-meshes
  g.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  // Um chapéu tem dezenas de peças; juntas por material, viram poucas malhas.
  const animated = [g.userData.propeller, g.userData.haloSparkles, g.userData.flameGroup].filter(
    (part): part is THREE.Group => part instanceof THREE.Group,
  );
  for (const part of animated) batchStaticMeshes(part, new Set());
  batchStaticMeshes(g, new Set(animated));

  return g;
}
