// Végétation, rochers, cristaux et lucioles — tout en InstancedMesh (très léger).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { smooth } from './heightfield.js';
import { mulberry32 } from './noise.js';

// ── Aides de géométrie ──────────────────────────────────────
function part(geo, { x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1 } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g.getAttribute('uv')) g.deleteAttribute('uv');
  g.scale(sx, sy, sz);
  g.translate(x, y, z);
  return g;
}
function merged(parts) {
  const g = mergeGeometries(parts, false);
  g.computeVertexNormals(); // non indexé → normales plates = look low-poly
  return g;
}

const pineFoliage = () => merged([
  part(new THREE.ConeGeometry(2.1, 3.2, 6), { y: 2.6 }),
  part(new THREE.ConeGeometry(1.65, 2.8, 6), { y: 3.7 }),
  part(new THREE.ConeGeometry(1.15, 2.5, 6), { y: 4.75 }),
]);
const roundFoliage = () => merged([
  part(new THREE.IcosahedronGeometry(2.0, 0), { y: 3.4, sy: 0.9 }),
  part(new THREE.IcosahedronGeometry(1.3, 0), { x: 1.1, y: 2.7, z: 0.5 }),
  part(new THREE.IcosahedronGeometry(1.2, 0), { x: -1.0, y: 2.9, z: -0.6 }),
]);
const trunkGeo = () => merged([part(new THREE.CylinderGeometry(0.28, 0.4, 2.4, 5), { y: 1.2 })]);
const bushGeo = () => merged([part(new THREE.IcosahedronGeometry(0.85, 0), { y: 0.5, sy: 0.75 })]);
const rockGeo = () => merged([part(new THREE.DodecahedronGeometry(1, 0), { y: 0.35, sy: 0.7 })]);
const crystalGeo = () => merged([part(new THREE.ConeGeometry(0.7, 3.4, 5), { y: 1.7 })]);
const flowerGeo = () => merged([part(new THREE.OctahedronGeometry(0.3, 0), { y: 0.3 })]);

const PALETTE = {
  pine: ['#2f7d4a', '#2a6e45', '#388a52', '#1f6040'],
  round: ['#5fb04a', '#74c04f', '#4a9d46', '#68b84c'],
  autumn: ['#e07a2a', '#d9902f', '#c9602a'],
  magic: ['#6aa7e8', '#5b8fdc', '#7fb6ff'],
  bush: ['#4d9a44', '#62ad4a', '#3f8a3e'],
  crystalBush: ['#79c4ff', '#9bd8ff'],
  flower: ['#ffffff', '#ffe27a', '#ff9ec7', '#c9a2ff', '#ffb27a'],
  rock: ['#8b8b92', '#a2a2aa', '#6e6e76'],
  shard: ['#44474f', '#383b43', '#52565f'],
};

export function buildVegetation(hf, W, ZONES) {
  const rng = mulberry32(W.seed + 99);
  const noise = hf.noise;
  const group = new THREE.Group();
  group.name = 'vegetation';

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const zones = hf.zones;

  // Un point est « libre » s'il évite la rivière, les chemins, les zones et les pentes raides
  function free(x, z, o = {}) {
    const { river = 5, path = 3.4, zone = 1.15, slope = 0.55 } = o;
    if (hf.riverDist(x, z) < river) return false;
    if (hf.pathDist(x, z) < path) return false;
    for (const zn of zones) if (Math.hypot(x - zn.x, z - zn.z) < zn.radius * zone) return false;
    if (hf.slopeAt(x, z) > slope) return false;
    return true;
  }

  // Tirage de points dans un disque/anneau avec un filtre d'acceptation
  function scatter(count, rMin, rMax, accept) {
    const pts = [];
    let tries = 0;
    while (pts.length < count && tries < count * 40) {
      tries++;
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rMin * rMin + rng() * (rMax * rMax - rMin * rMin));
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (accept(x, z, r)) pts.push({ x, z, y: hf.heightAt(x, z) });
    }
    return pts;
  }

  function instanced(geo, mat, list, { scale = [0.8, 1.3], palette = null, lift = 0, tilt = 0 } = {}) {
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((p, i) => {
      // p.s / p.ry / p.sy sont pré-tirés pour les arbres (tronc + feuillage alignés)
      const s = p.s ?? scale[0] + rng() * (scale[1] - scale[0]);
      const ry = p.ry ?? rng() * Math.PI * 2;
      const sy = p.sy ?? 0.9 + rng() * 0.3;
      dummy.position.set(p.x, p.y + lift, p.z);
      dummy.rotation.set((rng() - 0.5) * tilt, ry, (rng() - 0.5) * tilt);
      dummy.scale.set(s, s * sy, s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (palette) {
        const hex = typeof palette === 'function' ? palette(i, p) : palette[Math.floor(rng() * palette.length)];
        mesh.setColorAt(i, color.set(hex));
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  }

  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2f });
  const leafMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const rockMat = new THREE.MeshLambertMaterial({ color: 0xffffff });

  // Forêt par bosquets : le bruit crée des clairières
  const forest = (x, z) => noise.noise2(x * 0.045 + 100, z * 0.045 - 30);
  const edgeFade = (r) => 1 - smooth(50, 66, r);

  // Pins
  const pines = scatter(560, 6, 66, (x, z, r) =>
    rng() < edgeFade(r) && (forest(x, z) > -0.12 || rng() < 0.12) && free(x, z));
  // même géométrie de tronc pour pins et feuillus : on fusionne les listes
  const rounds = scatter(330, 6, 64, (x, z, r) =>
    rng() < edgeFade(r) && (forest(x, z) < 0.2 || rng() < 0.18) && free(x, z));

  // Échelle/rotation tirées une seule fois par arbre, partagées par le tronc et le feuillage
  const prep = (list, lo, hi) => list.forEach((p) => {
    p.s = lo + rng() * (hi - lo);
    p.ry = rng() * Math.PI * 2;
    p.sy = 0.9 + rng() * 0.3;
  });
  prep(pines, 0.8, 1.45);
  prep(rounds, 0.8, 1.35);

  instanced(trunkGeo(), trunkMat, pines.concat(rounds));
  instanced(pineFoliage(), leafMat, pines, { palette: PALETTE.pine });
  instanced(roundFoliage(), leafMat, rounds, {
    palette: () => {
      const q = rng();
      const set = q < 0.2 ? PALETTE.autumn : q < 0.27 ? PALETTE.magic : PALETTE.round;
      return set[Math.floor(rng() * set.length)];
    },
  });

  // Buissons et buissons de cristal bleu
  const bushes = scatter(260, 4, 62, (x, z, r) => rng() < edgeFade(r) && free(x, z, { path: 2.4, river: 4 }));
  instanced(bushGeo(), leafMat, bushes, {
    scale: [0.7, 1.4],
    palette: () => (rng() < 0.12 ? PALETTE.crystalBush[0] : PALETTE.bush[Math.floor(rng() * 3)]),
  });

  // Fleurs
  const flowers = scatter(700, 3, 56, (x, z) => free(x, z, { path: 2.0, river: 3.5, zone: 0.9, slope: 0.4 }));
  instanced(flowerGeo(), leafMat, flowers, { scale: [0.7, 1.3], palette: PALETTE.flower });

  // Petits rochers dans le bassin
  const smallRocks = scatter(70, 8, 60, (x, z) => free(x, z, { path: 2.5, river: 3, slope: 0.5 }));
  instanced(rockGeo(), rockMat, smallRocks, { scale: [0.5, 1.2], palette: PALETTE.rock, tilt: 0.3 });

  // Rochers de paroi et éclats sombres
  const bigRocks = scatter(240, 62, 175, (x, z) => hf.heightAt(x, z) > 1);
  instanced(rockGeo(), rockMat, bigRocks, { scale: [1.1, 3.6], palette: PALETTE.rock, tilt: 0.5, lift: -0.3 });

  const shards = scatter(64, 80, 150, (x, z) => hf.heightAt(x, z) > 8);
  instanced(crystalGeo(), rockMat, shards, { scale: [0.9, 2.4], palette: PALETTE.shard, tilt: 0.45, lift: -0.4 });

  return group;
}

// Lucioles : petits points lumineux qui flottent dans le bassin
export function buildFireflies(hf, W, count = 320) {
  const rng = mulberry32(W.seed + 4242);
  const base = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  const positions = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * 60;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    base[i * 3] = x;
    base[i * 3 + 1] = hf.heightAt(x, z) + 0.8 + rng() * 6;
    base[i * 3 + 2] = z;
    phase[i] = rng() * Math.PI * 2;
  }
  positions.set(base);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xffe28a,
    size: 0.9,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.name = 'fireflies';
  points.frustumCulled = false;

  return {
    points,
    update(t, level) {
      mat.opacity = Math.min(1, 0.05 + level * 0.95);
      const p = geo.attributes.position.array;
      for (let i = 0; i < count; i++) {
        const ph = phase[i];
        p[i * 3] = base[i * 3] + Math.sin(t * 0.5 + ph) * 1.6;
        p[i * 3 + 1] = base[i * 3 + 1] + Math.sin(t * 0.8 + ph * 2) * 0.9;
        p[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * 0.45 + ph) * 1.6;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
