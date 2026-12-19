// Construction du maillage du terrain (low-poly, couleurs par facette) et de la rivière.

import * as THREE from 'three';
import { smooth, clamp } from './heightfield.js';
import { mulberry32 } from './noise.js';

const C = (hex) => new THREE.Color(hex);

export function buildTerrain(hf, W) {
  const N = W.segments;
  const S = W.size;
  const step = S / N;
  const half = S / 2;
  const stride = N + 1;

  // 1) Hauteurs de la grille
  const hs = new Float32Array(stride * stride);
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      hs[j * stride + i] = hf.heightAt(-half + i * step, -half + j * step);
    }
  }

  // 2) Triangles non indexés : normales plates + couleur par facette
  const triCount = N * N * 2;
  const pos = new Float32Array(triCount * 9);
  const nor = new Float32Array(triCount * 9);
  const col = new Float32Array(triCount * 9);

  const grassA = C('#5aa83c'), grassB = C('#7cc84c'), grassDark = C('#3f8a3a');
  const dirt = C('#c29a68'), sand = C('#d9c690');
  const rockWarm = C('#8f8574'), rock = C('#8a8a8e'), rockDark = C('#6b6a70');
  const snow = C('#f1f6ff');
  const tmp = new THREE.Color();
  const rng = mulberry32(W.seed + 3);
  const noise = hf.noise;

  let t = 0; // index de triangle

  function addTri(ax, ay, az, bx, by, bz, cx, cy, cz) {
    // normale
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;

    const o = t * 9;
    pos[o] = ax; pos[o + 1] = ay; pos[o + 2] = az;
    pos[o + 3] = bx; pos[o + 4] = by; pos[o + 5] = bz;
    pos[o + 6] = cx; pos[o + 7] = cy; pos[o + 8] = cz;
    for (let k = 0; k < 3; k++) {
      nor[o + k * 3] = nx; nor[o + k * 3 + 1] = ny; nor[o + k * 3 + 2] = nz;
    }

    // couleur de la facette
    const mx = (ax + bx + cx) / 3, mz = (az + bz + cz) / 3, my = (ay + by + cy) / 3;
    faceColor(mx, my, mz, ny, tmp);
    const jitter = 1 + (rng() - 0.5) * 0.07;
    for (let k = 0; k < 3; k++) {
      col[o + k * 3] = tmp.r * jitter;
      col[o + k * 3 + 1] = tmp.g * jitter;
      col[o + k * 3 + 2] = tmp.b * jitter;
    }
    t++;
  }

  function faceColor(x, y, z, ny, out) {
    const r = Math.hypot(x, z);
    const n1 = noise.fbm(x * 0.06, z * 0.06, 2);
    const n2 = noise.noise2(x * 0.12 + 50, z * 0.12);

    out.copy(grassA).lerp(grassB, clamp(0.5 + n1 * 1.5, 0, 1));
    if (n2 > 0.3) out.lerp(grassDark, 0.5);

    if (r < 90) {
      // chemins de terre
      const pd = hf.pathDist(x, z);
      if (pd < 2.7) out.lerp(dirt, 1 - smooth(1.3, 2.7, pd));
      // berges de la rivière
      const rd = hf.riverDist(x, z);
      if (rd < 6.5) out.lerp(sand, (1 - smooth(3, 6.5, rd)) * 0.9);
    }

    // le bord du bassin se fond dans la roche
    out.lerp(rockWarm, smooth(46, 74, r + n1 * 9) * 0.9);

    // pentes raides = roche
    const rockMix = smooth(0.9, 0.68, ny);
    out.lerp(n2 > 0 ? rock : rockDark, rockMix);

    // neige en altitude (sauf falaises verticales)
    const snowLine = 34 + n1 * 12;
    const snowAmt = smooth(snowLine, snowLine + 12, y) * smooth(0.42, 0.68, ny);
    out.lerp(snow, snowAmt);
  }

  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x0 = -half + i * step, x1 = x0 + step;
      const z0 = -half + j * step, z1 = z0 + step;
      const ha = hs[j * stride + i];
      const hb = hs[j * stride + i + 1];
      const hc = hs[(j + 1) * stride + i];
      const hd = hs[(j + 1) * stride + i + 1];
      if (((i + j) & 1) === 0) {
        addTri(x0, ha, z0, x0, hc, z1, x1, hb, z0);
        addTri(x1, hb, z0, x0, hc, z1, x1, hd, z1);
      } else {
        addTri(x0, ha, z0, x0, hc, z1, x1, hd, z1);
        addTri(x0, ha, z0, x1, hd, z1, x1, hb, z0);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeBoundingSphere();

  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = 'terrain';
  mesh.frustumCulled = false;
  return mesh;
}

// Rivière : ruban animé qui suit le lit creusé
export function buildWater(hf, RIVER) {
  const line = hf.riverLine;
  const n = line.length;
  const positions = [];
  const uvs = [];
  const index = [];
  let dist = 0;

  for (let i = 0; i < n; i++) {
    const [x, z] = line[i];
    const [px, pz] = line[Math.max(0, i - 1)];
    const [nx, nz] = line[Math.min(n - 1, i + 1)];
    let tx = nx - px, tz = nz - pz;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl; tz /= tl;
    if (i > 0) dist += Math.hypot(x - line[i - 1][0], z - line[i - 1][1]);

    // la rivière naît fine puis s'élargit, et s'amincit dans l'étang final
    const wf = Math.min(smooth(0, 7, i), smooth(0, 4, n - 1 - i));
    const hw = 3.1 * (0.25 + 0.75 * wf);
    const y = hf.rawAt(x, z) - RIVER.waterDrop;

    positions.push(x - tz * -hw, y, z + tx * -hw);   // bord gauche
    positions.push(x + (-tz) * hw, y, z + tx * hw);  // bord droit
    uvs.push(0, dist / 7, 1, dist / 7);
    if (i < n - 1) {
      const a = i * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();

  const tex = makeWaterTexture();
  const mat = new THREE.MeshPhongMaterial({
    color: 0xa8e0ff,
    map: tex,
    transparent: true,
    opacity: 0.88,
    shininess: 70,
    specular: 0x99bbdd,
    emissive: 0x0b2c4a,
    emissiveIntensity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'river';
  mesh.frustumCulled = false;
  mesh.userData.tex = tex;
  return mesh;
}

function makeWaterTexture() {
  const s = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const g = cv.getContext('2d');
  g.fillStyle = '#d4efff';
  g.fillRect(0, 0, s, s);
  const rng = mulberry32(77);
  for (let k = 0; k < 46; k++) {
    const x = rng() * s, y = rng() * s;
    const w = 6 + rng() * 22, h = 1.5 + rng() * 3.5;
    g.fillStyle = rng() > 0.45 ? 'rgba(255,255,255,0.75)' : 'rgba(120,190,235,0.55)';
    // dessin répété pour que la texture boucle sans coupure
    for (const ox of [-s, 0, s]) {
      for (const oy of [-s, 0, s]) g.fillRect(x + ox, y + oy, w, h);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  return tex;
}
