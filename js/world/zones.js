// Structures provisoires des zones nommées + pont. Formes simples en low-poly,
// pensées pour être remplacées/enrichies dans les missions suivantes.

import * as THREE from 'three';

const matCache = new Map();
const lam = (c) => {
  if (!matCache.has(c)) matCache.set(c, new THREE.MeshLambertMaterial({ color: c }));
  return matCache.get(c);
};
const bas = (c, extra = {}) => new THREE.MeshBasicMaterial({ color: c, ...extra });

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}
const box = (w, h, d, c, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), lam(c), x, y, z);
const cyl = (rt, rb, h, seg, c, x, y, z) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), lam(c), x, y, z);
const cone = (r, h, seg, c, x, y, z) => mesh(new THREE.ConeGeometry(r, h, seg), lam(c), x, y, z);

function beam(color, h, r) {
  const m = mesh(
    new THREE.CylinderGeometry(r, r * 1.6, h, 12, 1, true),
    bas(color, { transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    0, h / 2, 0,
  );
  m.name = 'beam';
  return m;
}

function ring(radius, color) {
  const pts = [];
  for (let i = 0; i < 80; i++) {
    const a = (i / 80) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0.25, Math.sin(a) * radius));
  }
  const line = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.6 }),
  );
  line.name = 'ring';
  return line;
}

// ── Village ──────────────────────────────────────────────────
function makeVillage() {
  const g = new THREE.Group();
  g.add(cyl(6.2, 6.6, 0.3, 28, '#cdbf9f', 0, 0.15, 0));       // place pavée
  g.add(cyl(2.0, 2.2, 0.9, 16, '#9aa0aa', 0, 0.7, 0));         // vasque
  g.add(mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.2, 16), bas('#6fd0ff'), 0, 1.12, 0)); // eau
  g.add(cyl(0.3, 0.4, 2.6, 8, '#b4b9c4', 0, 1.9, 0));
  const orb = mesh(new THREE.SphereGeometry(0.55, 10, 8), bas('#9cecff'), 0, 3.4, 0);
  orb.name = 'orb';
  g.add(orb);

  const walls = ['#efe6d2', '#e8d9bd', '#f3ead8'];
  const roofs = ['#c8553d', '#b5483a', '#d4713f', '#3f78a8'];
  const n = 7;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + 0.3;
    const house = new THREE.Group();
    house.add(box(3.4, 2.4, 3.0, walls[k % 3], 0, 1.2, 0));
    const roof = cone(2.8, 1.9, 4, roofs[k % 4], 0, 2.4 + 0.95, 0);
    roof.rotation.y = Math.PI / 4;
    house.add(roof);
    house.add(box(0.8, 1.5, 0.1, '#5a3d28', 0, 0.75, 1.52));
    house.add(mesh(new THREE.BoxGeometry(0.6, 0.6, 0.1), bas('#ffd36b'), 1.0, 1.5, 1.52));
    house.add(mesh(new THREE.BoxGeometry(0.6, 0.6, 0.1), bas('#ffd36b'), -1.0, 1.5, 1.52));
    house.position.set(Math.cos(a) * 9.2, 0, Math.sin(a) * 9.2);
    house.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)); // façade tournée vers la place
    g.add(house);
  }
  return g;
}

// ── Château ──────────────────────────────────────────────────
function makeCastle() {
  const g = new THREE.Group();
  const stone = '#bdb7ab', stoneDark = '#9a948a', red = '#b5483a', blue = '#3d5fa8';
  g.add(box(16, 4, 1.4, stone, 0, 2, 8));            // mur sud
  g.add(box(6, 4, 1.4, stone, -5, 2, -8));           // mur nord (porte au centre)
  g.add(box(6, 4, 1.4, stone, 5, 2, -8));
  g.add(box(1.4, 4, 16, stone, -8, 2, 0));           // murs est/ouest
  g.add(box(1.4, 4, 16, stone, 8, 2, 0));
  g.add(box(4, 1.2, 1.4, stoneDark, 0, 3.4, -8));    // linteau de la porte
  g.add(box(3.4, 2.8, 0.3, '#3a2f2a', 0, 1.4, -7.9)); // porte

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(cyl(1.9, 2.1, 7.5, 10, stoneDark, sx * 8, 3.75, sz * 8));
      g.add(cyl(2.3, 2.3, 0.6, 10, stone, sx * 8, 7.6, sz * 8));
      g.add(cone(2.6, 2.9, 10, red, sx * 8, 9.35, sz * 8));
    }
  }
  g.add(box(6, 9, 6, '#cfc9bd', 0, 4.5, 1));         // donjon central
  const keepRoof = cone(4.8, 3.4, 4, blue, 0, 10.7, 1);
  keepRoof.rotation.y = Math.PI / 4;
  g.add(keepRoof);
  g.add(cyl(0.08, 0.08, 3, 4, '#44302a', 0, 14.3, 1));
  const flag = mesh(new THREE.PlaneGeometry(1.8, 1.0), bas('#e8554b', { side: THREE.DoubleSide }), 0.9, 15, 1);
  flag.name = 'flag';
  g.add(flag);
  return g;
}

// ── Campement ────────────────────────────────────────────────
function makeCamp() {
  const g = new THREE.Group();
  const colors = ['#d9534f', '#f0ad4e', '#5bc0de', '#f2f2f2', '#8e6bbf'];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.5;
    const t = cone(2.1, 2.8, 6, colors[k], Math.cos(a) * 5.6, 1.4, Math.sin(a) * 5.6);
    t.rotation.y = a;
    g.add(t);
  }
  // foyer
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const log = cyl(0.22, 0.22, 1.3, 5, '#6b4a2f', Math.cos(a) * 0.7, 0.3, Math.sin(a) * 0.7);
    log.rotation.order = 'YXZ';
    log.rotation.y = -a;
    log.rotation.z = Math.PI / 2.4;
    g.add(log);
  }
  const flame = mesh(new THREE.ConeGeometry(0.55, 1.5, 6), bas('#ff9a3c'), 0, 0.9, 0);
  flame.name = 'flame';
  g.add(flame);
  const light = new THREE.PointLight(0xff8a3c, 0, 28, 2);
  light.position.set(0, 2.0, 0);
  light.name = 'firelight';
  g.add(light);
  return g;
}

// ── Point de téléportation ───────────────────────────────────
function makeTeleport() {
  const g = new THREE.Group();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const s = box(0.9, 3.4, 0.9, '#9a9aa6', Math.cos(a) * 4, 1.7, Math.sin(a) * 4);
    s.rotation.y = -a;
    s.rotation.z = (k % 2 ? 1 : -1) * 0.05;
    g.add(s);
  }
  g.add(mesh(new THREE.CylinderGeometry(3, 3, 0.12, 24), bas('#9d7bff', { transparent: true, opacity: 0.85 }), 0, 0.12, 0));
  // cerceau vertical qui pivote lentement autour de l'axe vertical
  const torus = mesh(new THREE.TorusGeometry(2.6, 0.1, 6, 40), bas('#8fe6ff'), 0, 2.9, 0);
  torus.name = 'spin';
  g.add(torus);
  g.add(beam('#a98bff', 60, 0.3));
  return g;
}

// ── Zone de départ ───────────────────────────────────────────
function makeStart() {
  const g = new THREE.Group();
  g.add(cyl(4.2, 4.5, 0.4, 20, '#b8b2a4', 0, 0.2, 0));
  g.add(box(0.8, 5, 0.8, '#a9a39a', -2.8, 2.5, 0));
  g.add(box(0.8, 5, 0.8, '#a9a39a', 2.8, 2.5, 0));
  g.add(box(6.8, 0.8, 1, '#8f897f', 0, 5.2, 0));
  for (const sx of [-1, 1]) {
    const b = mesh(new THREE.PlaneGeometry(1.2, 2.6), bas('#4aa3e0', { side: THREE.DoubleSide }), sx * 2.8, 3.2, 0.5);
    b.name = 'flag';
    g.add(b);
  }
  g.add(beam('#8fd3ff', 45, 0.22));
  return g;
}

// ── Donjon (sur la crête) ────────────────────────────────────
function makeKeep() {
  const g = new THREE.Group();
  g.add(cyl(2.6, 3.1, 12, 10, '#5a5e70', 0, 6, 0));
  g.add(cyl(3.3, 3.3, 0.9, 10, '#6b7086', 0, 12.4, 0));
  g.add(cone(3.4, 5.2, 10, '#2f3350', 0, 15.5, 0));
  for (let k = 0; k < 3; k++) {
    g.add(mesh(new THREE.BoxGeometry(0.5, 0.9, 0.2), bas('#ffd36b'), Math.sin(k * 2.1) * 2.6, 5 + k * 2.2, Math.cos(k * 2.1) * 2.6));
  }
  g.add(beam('#7fe3ff', 70, 0.28));
  return g;
}

const MAKERS = {
  village: makeVillage, chateau: makeCastle, campement: makeCamp,
  teleport: makeTeleport, depart: makeStart, donjon: makeKeep,
};

// ── Pont de bois ─────────────────────────────────────────────
function makeBridge(y) {
  const g = new THREE.Group();
  const wood = '#8a5e3b', dark = '#5e3f27';
  g.add(box(3.2, 0.3, 10, wood, 0, y, 0));
  for (const sx of [-1, 1]) {
    g.add(box(0.15, 0.9, 10, dark, sx * 1.5, y + 0.6, 0));
    for (const z of [-4.5, 0, 4.5]) g.add(box(0.28, 1.2, 0.28, dark, sx * 1.5, y + 0.45, z));
  }
  return g;
}

export function buildZones(hf, RIVER, PATHS) {
  const root = new THREE.Group();
  root.name = 'zones';
  const animated = { spin: [], beams: [], flags: [], flame: [], fire: [], orbs: [] };

  for (const zn of hf.zones) {
    const g = new THREE.Group();
    g.name = `zone:${zn.id}`;
    g.position.set(zn.x, zn.y, zn.z);
    const content = MAKERS[zn.kind]();
    g.add(content);
    g.add(ring(zn.radius * 0.92, zn.color));
    g.traverse((o) => {
      if (o.name === 'spin') animated.spin.push(o);
      else if (o.name === 'beam') animated.beams.push(o);
      else if (o.name === 'flag') animated.flags.push(o);
      else if (o.name === 'flame') animated.flame.push(o);
      else if (o.name === 'firelight') animated.fire.push(o);
      else if (o.name === 'orb') animated.orbs.push(o);
    });
    root.add(g);
  }

  // Pont sur le chemin qui franchit la rivière
  const bridges = [];
  for (const p of PATHS.filter((q) => q.bridge)) {
    const c = hf.findCrossing(p.id);
    if (!c) continue;
    const dx = Math.sin(c.angle) * 5, dz = Math.cos(c.angle) * 5;
    const y = Math.max(hf.heightAt(c.x + dx, c.z + dz), hf.heightAt(c.x - dx, c.z - dz)) + 0.3;
    const b = makeBridge(0);
    b.position.set(c.x, y, c.z);
    b.rotation.y = c.angle;
    b.name = `bridge:${p.id}`;
    root.add(b);
    bridges.push({ pathId: p.id, ...c, y });
  }

  return {
    group: root,
    bridges,
    update(t, dark) {
      for (const o of animated.spin) { o.rotation.y = t * 0.9; o.position.y = 2.9 + Math.sin(t * 1.4) * 0.2; }
      for (const b of animated.beams) b.material.opacity = 0.24 + Math.sin(t * 1.7) * 0.08 + dark * 0.14;
      for (const f of animated.flags) f.rotation.y = Math.sin(t * 2 + f.position.x) * 0.25;
      for (const f of animated.flame) {
        f.scale.set(1 + Math.sin(t * 9) * 0.08, 1 + Math.sin(t * 7.3) * 0.18, 1 + Math.cos(t * 8.1) * 0.08);
      }
      for (const l of animated.fire) l.intensity = 6 + dark * 70 + Math.sin(t * 10) * 3 * (0.4 + dark);
      for (const o of animated.orbs) o.scale.setScalar(1 + Math.sin(t * 2.2) * 0.08);
    },
  };
}
