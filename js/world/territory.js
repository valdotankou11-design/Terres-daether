// Superposition visuelle des parcelles (contours hexagonaux posés sur le relief).
// Les données viennent de parcels.js ; ici on ne fait que dessiner.

import * as THREE from 'three';
import { hexCorners } from './parcels.js';

const RING_COLORS = ['#ffd36b', '#ffffff', '#b9d4ff', '#8fb6f0'];

export function buildTerritoryOverlay(parcels, hf) {
  const positions = [];
  const colors = [];
  const c = new THREE.Color();
  const SUB = 6; // subdivisions par arête pour épouser le relief

  for (const p of parcels) {
    const corners = hexCorners(p);
    c.set(RING_COLORS[Math.min(p.ring, RING_COLORS.length - 1)]);
    for (let i = 0; i < 6; i++) {
      const [ax, az] = corners[i];
      const [bx, bz] = corners[(i + 1) % 6];
      for (let s = 0; s < SUB; s++) {
        const t0 = s / SUB, t1 = (s + 1) / SUB;
        const x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0;
        const x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
        positions.push(x0, hf.heightAt(x0, z0) + 0.45, z0, x1, hf.heightAt(x1, z1) + 0.45, z1);
        colors.push(c.r, c.g, c.b, c.r, c.g, c.b);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const lines = new THREE.LineSegments(
    geo,
    new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false }),
  );
  lines.name = 'territory-overlay';
  lines.frustumCulled = false;
  lines.visible = false; // masqué par défaut : activable depuis le menu « Parcelles »
  return lines;
}
