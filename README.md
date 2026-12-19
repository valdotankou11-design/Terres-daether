# Terres d'Aether *(nom provisoire)* — Mission 01 : fondations du monde

RPG 3D fantasy low-poly, **100 % web** (Three.js + JavaScript), sans moteur de jeu :
on pousse sur GitHub, Vercel déploie, et on regarde le monde sur le téléphone.

> Cette mission ne contient **ni personnage, ni combat, ni réseau**. Uniquement le monde,
> les points de vue, les ambiances et l'architecture qui accueillera la suite
> (voir `Cahier_des_charges_Multijoueur_RPG_Missions.pdf`).

## Ce que contient le monde

Un grand cratère fantasy : un bassin vert (forêts, clairières, fleurs, rivière, chemins) entouré
de montagnes enneigées. Six zones nommées, chacune sur une plate-forme plane :

| Zone | Rôle futur |
|---|---|
| Village central | Village du joueur (noyau protégé) |
| Zone de départ | Arrivée des nouveaux joueurs |
| Point de téléportation | Voyage rapide / portail |
| Campement | Zone secondaire (PNJ, quêtes) |
| Château | Forteresse / adversaires IA |
| Donjon | Zone de haut niveau, sur la crête |

Plus : un pont sur la rivière, des lucioles, 37 **parcelles hexagonales** (modèle de données
du cahier des charges : 1 noyau + 3 anneaux) affichables depuis le menu.

## Interface (bouton œil en bas à droite)

- **POINT DE VUE** : Panorama (rotation automatique) · Vue aérienne · Au sol (marche à la première
  personne) · Vue libre (orbite, zoom, déplacement).
- **MONDE** : Ambiance (Jour → Crépuscule → Nuit), Emplacements (étiquettes, touchables pour s'y rendre),
  Parcelles (contours hexagonaux), Plein écran.
- Téléphone en portrait : invitation à le tourner en paysage. En plein écran, le paysage est demandé
  automatiquement (Android/Chrome).
- Au sol : glisser pour regarder, joystick à l'écran (tactile) ou ZQSD / WASD / flèches, Maj pour courir.

## Tester en local

Les modules ES ne se chargent pas en double-cliquant sur `index.html` : il faut un petit serveur.

- **VS Code** : extension *Live Server* → clic droit sur `index.html` → *Open with Live Server*.
- ou **terminal** : `npx serve .` (Node.js requis) puis ouvrir l'adresse affichée.
- ou **Python** : `python -m http.server 3000` puis ouvrir `http://localhost:3000`.

Une connexion Internet est nécessaire (three.js est chargé depuis le CDN jsDelivr, version figée 0.160.0).

Tests automatiques de la logique du monde (relief, zones, rivière, parcelles) :

```bash
npm test      # ou : node tools/check-world.mjs
```

## Déployer : GitHub → Vercel

```bash
git init
git add .
git commit -m "Mission 01 : fondations du monde"
git branch -M main
git remote add origin https://github.com/<ton-compte>/terres-daether.git
git push -u origin main
```

Puis sur vercel.com : **Add New → Project → Import** le dépôt. Réglages : *Framework Preset* = **Other**,
aucune commande de build, dossier de sortie vide (racine). Chaque `git push` redéploie automatiquement.

## Structure

```
index.html            page, menu, chargement
css/style.css         interface
js/main.js            assemblage + boucle de rendu
js/config.js          zones, rivière, chemins, paramètres du monde
js/cameras.js         4 points de vue + marche au sol
js/labels.js          étiquettes des emplacements
js/ui.js              bouton œil, menu, messages
js/world/
  noise.js            bruit de Perlin + aléatoire à graine
  heightfield.js      relief du cratère, rivière, plates-formes (pur, testable)
  parcels.js          modèle de données des parcelles (pur, testable)
  terrain.js          maillage low-poly + rivière animée
  vegetation.js       arbres, buissons, rochers, lucioles (instanciés)
  zones.js            structures provisoires des zones + pont
  territory.js        contours hexagonaux des parcelles
  atmosphere.js       ciel, jour/crépuscule/nuit, brouillard, lumières
tools/check-world.mjs vérifications automatiques
```

## Performance (cible : Dell Latitude 7280, 8 Go)

Environ 80 000 triangles pour le terrain, végétation en `InstancedMesh` (quelques appels de rendu),
éclairage Lambert sans ombres portées, pixel ratio plafonné, et **résolution adaptative** : si la
fluidité passe sous ~28 images/s, la définition baisse automatiquement.

## Limites connues

- Pas d'ombres portées (choix de performance).
- Une connexion Internet est requise (CDN three.js). Pour un mode hors ligne, copier three.js dans le dépôt.
- iPhone : l'API plein écran n'existe pas dans Safari ; utiliser *Partager → Sur l'écran d'accueil*
  (le manifeste demande alors le paysage plein écran).
- Les structures des zones sont des volumes provisoires, à remplacer lors des missions suivantes.
