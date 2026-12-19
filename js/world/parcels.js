// Modèle de données des parcelles territoriales (grille hexagonale).
// Aucune dépendance → testable sous Node. Sera synchronisé avec le serveur
// lors des missions multijoueur : pour l'instant tout est « neutre » local.

const SQRT3 = Math.sqrt(3);

export const hexDistance = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
export const parcelId = (q, r) => `P_${q}_${r}`;

const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

export function createParcels({ center, hexSize, rings }) {
  const parcels = [];
  const byId = new Map();

  for (let q = -rings; q <= rings; q++) {
    for (let r = -rings; r <= rings; r++) {
      const ring = hexDistance(q, r);
      if (ring > rings) continue;
      const p = {
        id: parcelId(q, r),
        q, r, ring,
        // Centre monde (hexagones « pointy-top »)
        x: center.x + hexSize * SQRT3 * (q + r / 2),
        z: center.z + hexSize * 1.5 * r,
        size: hexSize,
        ownerId: null,              // futur : identifiant du joueur
        status: ring === 0 ? 'core' : 'neutral', // core = noyau protégé (inviolable)
        adjacent: [],
      };
      parcels.push(p);
      byId.set(p.id, p);
    }
  }
  for (const p of parcels) {
    for (const [dq, dr] of DIRS) {
      const n = byId.get(parcelId(p.q + dq, p.r + dr));
      if (n) p.adjacent.push(n.id);
    }
  }
  return { parcels, byId };
}

// Sommets d'un hexagone « pointy-top »
export function hexCorners(p) {
  const out = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i + 30);
    out.push([p.x + p.size * Math.cos(a), p.z + p.size * Math.sin(a)]);
  }
  return out;
}
