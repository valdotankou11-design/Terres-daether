// ─────────────────────────────────────────────────────────────
//  Configuration centrale du monde — aucune dépendance (testable sous Node)
// ─────────────────────────────────────────────────────────────

export const GAME = {
  name: "Terres d'Aether",
  tagline: 'Nom provisoire',
  mission: 'Mission 01 · Fondations du monde',
  version: '0.1.0',
};

export const WORLD = {
  seed: 1337,
  size: 520,          // côté du terrain (unités = mètres)
  segments: 200,      // résolution de la grille du terrain
  basinRadius: 50,    // rayon du fond plat du cratère
  rimRadius: 125,     // rayon où la paroi atteint sa hauteur maximale
  rimHeight: 72,
  maxHeight: 125,
  walkRadius: 118,    // limite de marche en vue « Au sol »
};

// Zones nommées. `y` est calculé au chargement par le heightfield.
export const ZONES = [
  { id: 'village',   name: 'Village central',        x: -2,  z: -8,  radius: 13, labelHeight: 9,  color: '#ffd36b', kind: 'village' },
  { id: 'depart',    name: 'Zone de départ',         x: 12,  z: -62, radius: 7,  labelHeight: 10, color: '#8fd3ff', kind: 'depart' },
  { id: 'teleport',  name: 'Point de téléportation', x: -39, z: 6,   radius: 6,  labelHeight: 9,  color: '#b79bff', kind: 'teleport' },
  { id: 'campement', name: 'Campement',              x: 50,  z: 8,   radius: 9,  labelHeight: 7,  color: '#ffb36b', kind: 'campement' },
  { id: 'chateau',   name: 'Château',                x: 0,   z: 62,  radius: 11, labelHeight: 15, color: '#ff8aa0', kind: 'chateau' },
  { id: 'donjon',    name: 'Donjon',                 x: -92, z: -98, radius: 6,  labelHeight: 20, color: '#7fe3ff', kind: 'donjon' },
];

// Rivière : descend du nord vers l'étang au sud-est du château.
export const RIVER = {
  points: [[24, -56], [19, -38], [27, -15], [21, 6], [27, 27], [16, 47]],
  width: 3.2,   // largeur de la gaussienne de creusement
  depth: 2.4,
  waterDrop: 1.1, // niveau de l'eau sous la berge
};

// Chemins de terre entre les zones (waypoints, lissés en Catmull-Rom).
export const PATHS = [
  { id: 'village-depart',    points: [[-2, -8], [2, -24], [8, -42], [12, -62]] },
  { id: 'village-teleport',  points: [[-2, -8], [-18, -2], [-39, 6]] },
  { id: 'village-campement', points: [[-2, -8], [10, -7], [24, -3], [38, 3], [50, 8]], bridge: true },
  { id: 'village-chateau',   points: [[-2, -8], [-5, 10], [-3, 32], [0, 50], [0, 62]] },
];

// Vue de départ (proche de la capture de référence : on regarde le cratère depuis le sud)
export const START_VIEW = { pos: [0, 60, 108], target: [0, 2, -4] };

// Parcelles territoriales (hexagones) — modèle de données pour le futur PvP
export const TERRITORY = {
  center: { x: -2, z: -8 },
  hexSize: 11,
  rings: 3,
};
