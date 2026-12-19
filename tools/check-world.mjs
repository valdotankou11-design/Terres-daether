// Vérifications automatiques de la logique du monde (sans navigateur ni three.js).
// Lancer :  node tools/check-world.mjs   (ou  npm test)

import { WORLD, ZONES, RIVER, PATHS, TERRITORY } from '../js/config.js';
import { createHeightfield, smooth } from '../js/world/heightfield.js';
import { createParcels, hexCorners } from '../js/world/parcels.js';

let failed = 0;
const ok = (cond, msg, extra = '') => {
  console.log(`${cond ? '  ✔' : '  ✘'} ${msg}${extra ? '  → ' + extra : ''}`);
  if (!cond) failed++;
};

const t0 = performance.now();
const hf = createHeightfield(WORLD, ZONES, RIVER, PATHS);
console.log('\nRelief');

// 1. Toutes les altitudes sont finies, sur toute la grille
let min = Infinity, max = -Infinity, bad = 0;
const half = WORLD.size / 2, step = WORLD.size / WORLD.segments;
for (let j = 0; j <= WORLD.segments; j++) {
  for (let i = 0; i <= WORLD.segments; i++) {
    const h = hf.heightAt(-half + i * step, -half + j * step);
    if (!Number.isFinite(h)) bad++;
    min = Math.min(min, h); max = Math.max(max, h);
  }
}
const ms = performance.now() - t0;
ok(bad === 0, 'toutes les altitudes de la grille sont finies', `${bad} invalides`);
ok(max <= WORLD.maxHeight + 0.001, `altitude max ≤ ${WORLD.maxHeight}`, `max=${max.toFixed(1)}, min=${min.toFixed(1)}`);
ok(max > 60, 'les montagnes dépassent 60 m (cratère marqué)', `max=${max.toFixed(1)}`);
ok(ms < 4000, 'génération du relief < 4 s (Node)', `${ms.toFixed(0)} ms`);

// 2. Le bassin est plat, le bord est haut
let bs = 0, bn = 0, bmax = 0;
for (let a = 0; a < 360; a += 10) {
  for (const r of [10, 25, 40]) {
    const x = Math.cos((a * Math.PI) / 180) * r, z = Math.sin((a * Math.PI) / 180) * r;
    if (hf.riverDist(x, z) < 8) continue;
    const h = hf.heightAt(x, z);
    bs += h; bn++; bmax = Math.max(bmax, Math.abs(h));
  }
}
ok(bmax < 8, 'le fond du bassin reste bas et doux (|h| < 8)', `|h|max=${bmax.toFixed(1)}`);
let rim = 0;
for (let a = 0; a < 360; a += 15) rim += hf.heightAt(Math.cos((a * Math.PI) / 180) * 125, Math.sin((a * Math.PI) / 180) * 125);
ok(rim / 24 > 45, 'le bord du cratère (r=125) est haut', `moyenne=${(rim / 24).toFixed(1)}`);

// 3. Zones : plates-formes planes
console.log('\nZones');
for (const z of hf.zones) {
  ok(Number.isFinite(z.y), `${z.name} : altitude définie`, `y=${z.y.toFixed(1)}`);
  let lo = Infinity, hi = -Infinity;
  for (let a = 0; a < 360; a += 30) {
    for (const k of [0, 0.5, 0.95]) {
      const h = hf.heightAt(z.x + Math.cos((a * Math.PI) / 180) * z.radius * k, z.z + Math.sin((a * Math.PI) / 180) * z.radius * k);
      lo = Math.min(lo, h); hi = Math.max(hi, h);
    }
  }
  ok(hi - lo < 0.15, `${z.name} : plate-forme plane (écart < 15 cm)`, `écart=${(hi - lo).toFixed(3)}`);
}
// Les zones ne se chevauchent pas
let overlap = 0;
for (let i = 0; i < hf.zones.length; i++) {
  for (let j = i + 1; j < hf.zones.length; j++) {
    const a = hf.zones[i], b = hf.zones[j];
    if (Math.hypot(a.x - b.x, a.z - b.z) < (a.radius + b.radius) * 1.9) overlap++;
  }
}
ok(overlap === 0, 'aucune zone ne chevauche la plate-forme d’une autre', `${overlap} chevauchement(s)`);

// 4. Rivière
console.log('\nRivière et chemins');
const pts = hf.riverLine.filter((_, i) => i % 6 === 3 && i > 8 && i < hf.riverLine.length - 8);
let carved = 0;
for (const [x, z] of pts) if (hf.rawAt(x, z) - hf.heightAt(x, z) > 1.5) carved++;
ok(carved === pts.length, 'le lit de la rivière est creusé de > 1,5 m partout', `${carved}/${pts.length}`);
const inZone = hf.riverLine.some(([x, z]) => hf.zones.some((zn) => Math.hypot(x - zn.x, z - zn.z) < zn.radius * 1.9));
ok(!inZone, 'la rivière ne traverse aucune plate-forme de zone');

const cross = hf.findCrossing('village-campement');
ok(!!cross && cross.dist < 6, 'le chemin village→campement croise la rivière (pont nécessaire)', cross ? `à (${cross.x.toFixed(1)}, ${cross.z.toFixed(1)}), dist=${cross.dist.toFixed(1)}` : 'aucun croisement');
for (const p of PATHS) {
  const near = p.points.every(([x, z]) => Math.hypot(x, z) < 70);
  ok(near, `chemin ${p.id} reste dans le bassin`);
}
const slopeVillage = hf.slopeAt(hf.zones[0].x, hf.zones[0].z);
ok(slopeVillage < 0.05, 'pente nulle au centre du village', slopeVillage.toFixed(3));

// 5. Déterminisme (même graine → même monde)
const hf2 = createHeightfield(WORLD, ZONES, RIVER, PATHS);
ok(hf.heightAt(33.3, -17.7) === hf2.heightAt(33.3, -17.7), 'le monde est déterministe (même graine, même relief)');

// 6. Parcelles
console.log('\nParcelles');
const { parcels, byId } = createParcels(TERRITORY);
const expected = 1 + 3 * TERRITORY.rings * (TERRITORY.rings + 1);
ok(parcels.length === expected, `nombre de parcelles = ${expected}`, `${parcels.length}`);
ok(parcels.filter((p) => p.status === 'core').length === 1, 'un seul noyau protégé (status "core")');
ok(parcels.every((p) => p.ownerId === null), 'toutes les parcelles sont sans propriétaire (local)');
const ids = new Set(parcels.map((p) => p.id));
ok(ids.size === parcels.length, 'identifiants de parcelles uniques');
const sym = parcels.every((p) => p.adjacent.every((n) => byId.get(n).adjacent.includes(p.id)));
ok(sym, "l'adjacence est symétrique");
const core = parcels.find((p) => p.status === 'core');
ok(core.adjacent.length === 6, 'le noyau a 6 voisines');
const maxNb = Math.max(...parcels.map((p) => p.adjacent.length));
ok(maxNb === 6, 'aucune parcelle n’a plus de 6 voisines');
const c0 = hexCorners(core);
const side = Math.hypot(c0[0][0] - c0[1][0], c0[0][1] - c0[1][1]);
ok(Math.abs(side - TERRITORY.hexSize) < 1e-6, 'côté de l’hexagone = taille configurée');
const far = parcels.reduce((m, p) => Math.max(m, Math.hypot(p.x, p.z)), 0);
ok(far < 75, 'les parcelles restent autour du bassin', `distance max=${far.toFixed(1)}`);

// 7. Fonction smooth
ok(smooth(0, 1, -1) === 0 && smooth(0, 1, 2) === 1 && Math.abs(smooth(0, 1, 0.5) - 0.5) < 1e-9, 'smoothstep correct');
ok(smooth(0.9, 0.68, 0.9) === 0 && smooth(0.9, 0.68, 0.68) === 1, 'smoothstep inversé (a > b) correct');

console.log(failed ? `\n${failed} vérification(s) en échec\n` : '\nToutes les vérifications passent ✔\n');
process.exit(failed ? 1 : 0);
