// Champ de hauteur du monde : cratère fantasy, rivière, plates-formes de zones.
// Fonctions pures (aucune dépendance à three.js) → testables sous Node.

import { createNoise } from './noise.js';

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// Spline de Catmull-Rom sur des points [x, z] → polyligne dense
export function catmull(points, per = 10) {
  const out = [];
  const n = points.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(n - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push([points[n - 1][0], points[n - 1][1]]);
  return out;
}

function toSegments(line) {
  const s = new Float64Array((line.length - 1) * 4);
  for (let i = 0; i < line.length - 1; i++) {
    s[i * 4] = line[i][0];
    s[i * 4 + 1] = line[i][1];
    s[i * 4 + 2] = line[i + 1][0];
    s[i * 4 + 3] = line[i + 1][1];
  }
  return s;
}

// Point le plus proche sur un ensemble de segments (résultat écrit dans `out`)
function nearest(segs, x, z, out) {
  let best = Infinity, bx = 0, bz = 0;
  for (let i = 0; i < segs.length; i += 4) {
    const ax = segs[i], az = segs[i + 1];
    const dx = segs[i + 2] - ax, dz = segs[i + 3] - az;
    const l2 = dx * dx + dz * dz;
    let t = l2 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = ax + dx * t, pz = az + dz * t;
    const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (d2 < best) { best = d2; bx = px; bz = pz; }
  }
  out.d = Math.sqrt(best);
  out.x = bx;
  out.z = bz;
  return out;
}

export function createHeightfield(W, ZONES, RIVER, PATHS) {
  const N = createNoise(W.seed);

  const riverLine = catmull(RIVER.points, 12);
  const riverSegs = toSegments(riverLine);
  const pathLines = PATHS.map((p) => ({ ...p, line: catmull(p.points, 8) }));
  const pathSegs = new Float64Array(
    pathLines.reduce((n, p) => n + (p.line.length - 1) * 4, 0),
  );
  {
    let o = 0;
    for (const p of pathLines) {
      const s = toSegments(p.line);
      pathSegs.set(s, o);
      o += s.length;
    }
  }

  const sR = { d: 0, x: 0, z: 0 };
  const sP = { d: 0, x: 0, z: 0 };
  const sC = { d: 0, x: 0, z: 0 };

  // Relief brut, sans rivière ni plates-formes
  function rawAt(x, z) {
    const r = Math.hypot(x, z);
    const wall = smooth(W.basinRadius, W.rimRadius, r);
    const ang = Math.atan2(z, x);
    const rimVar = 1 + 0.28 * N.noise2(Math.cos(ang) * 1.6 + 7.3, Math.sin(ang) * 1.6 + 3.1);
    let h = Math.pow(wall, 1.15) * W.rimHeight * rimVar;
    const outer = Math.max(0, r - W.rimRadius);
    h += outer * 0.22;
    const amp = 1.5 + wall * 13 + smooth(120, 260, r) * 22;
    h += N.fbm(x * 0.022, z * 0.022, 4) * amp;
    h += N.ridge(x * 0.03 + 11, z * 0.03 - 5, 3) * wall * 10;
    h += N.fbm(x * 0.09 + 20, z * 0.09, 2) * (0.5 + wall * 2.5);
    return Math.min(h, W.maxHeight);
  }

  // Altitude des plates-formes de zones = relief brut à leur centre
  const zones = ZONES.map((z) => ({ ...z, y: rawAt(z.x, z.z) }));

  function heightAt(x, z) {
    let h = rawAt(x, z);
    const r = Math.hypot(x, z);

    // Rivière : berges adoucies puis lit creusé (uniquement dans le bassin)
    if (r < 86) {
      nearest(riverSegs, x, z, sR);
      const d = sR.d;
      if (d < 12) {
        const bank = rawAt(sR.x, sR.z) + Math.max(0, d - 3) * 0.12;
        h = lerp(h, bank, 1 - smooth(5, 12, d));
        h -= RIVER.depth * Math.exp(-((d / RIVER.width) ** 2)) * (1 - smooth(62, 80, r));
      }
    }

    // Plates-formes des zones
    for (let i = 0; i < zones.length; i++) {
      const zn = zones[i];
      const d = Math.hypot(x - zn.x, z - zn.z);
      const rr = zn.radius;
      if (d < rr * 1.9) h = lerp(h, zn.y, 1 - smooth(rr, rr * 1.9, d));
    }
    return h;
  }

  const riverDist = (x, z) => nearest(riverSegs, x, z, sR).d;
  const pathDist = (x, z) => nearest(pathSegs, x, z, sP).d;

  // Pente locale (dh/ds) par différences finies
  function slopeAt(x, z, e = 1.2) {
    const h = heightAt(x, z);
    return Math.max(Math.abs(heightAt(x + e, z) - h), Math.abs(heightAt(x, z + e) - h)) / e;
  }

  // Point où un chemin croise la rivière (pour poser un pont)
  function findCrossing(pathId) {
    const p = pathLines.find((q) => q.id === pathId);
    if (!p) return null;
    let best = Infinity, bi = 0;
    for (let i = 1; i < p.line.length - 1; i++) {
      const d = nearest(riverSegs, p.line[i][0], p.line[i][1], sC).d;
      if (d < best) { best = d; bi = i; }
    }
    const [x, z] = p.line[bi];
    const [ax, az] = p.line[bi - 1];
    const [bx, bz] = p.line[bi + 1];
    const angle = Math.atan2(bx - ax, bz - az); // direction du chemin (autour de Y)
    return { x, z, angle, dist: best };
  }

  return {
    W, zones, riverLine, pathLines,
    rawAt, heightAt, riverDist, pathDist, slopeAt, findCrossing,
    noise: N,
  };
}
