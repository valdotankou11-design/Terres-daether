// Point d'entrée : assemble le monde, les caméras, l'ambiance et l'interface.

import * as THREE from 'three';
import { GAME, WORLD, ZONES, RIVER, PATHS, TERRITORY } from './config.js';
import { createHeightfield } from './world/heightfield.js';
import { createParcels } from './world/parcels.js';
import { buildTerrain, buildWater } from './world/terrain.js';
import { buildVegetation, buildFireflies } from './world/vegetation.js';
import { buildZones } from './world/zones.js';
import { buildTerritoryOverlay } from './world/territory.js';
import { Atmosphere } from './world/atmosphere.js';
import { CameraRig, VIEW_LABELS } from './cameras.js';
import { ZoneLabels } from './labels.js';
import { Ui } from './ui.js';

const $ = (s) => document.querySelector(s);
const isTouch = matchMedia('(pointer: coarse)').matches;

function fatal(msg) {
  const l = $('#loader');
  l.classList.remove('hidden');
  l.querySelector('.loader-text').textContent = msg;
  l.querySelector('.spinner').style.display = 'none';
}

async function boot() {
  const canvas = $('#scene');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
  } catch (err) {
    console.error(err);
    fatal("WebGL n'est pas disponible sur cet appareil ou ce navigateur.");
    return;
  }

  let pixelRatio = Math.min(window.devicePixelRatio || 1, isTouch ? 1.5 : 1.75);
  const resize = () => {
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  };

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.5, 3000);

  // Laisse le navigateur afficher l'écran de chargement avant le calcul du monde
  await new Promise((r) => setTimeout(r, 40));

  // ── Monde ────────────────────────────────────────────────
  const hf = createHeightfield(WORLD, ZONES, RIVER, PATHS);
  const terrain = buildTerrain(hf, WORLD);
  const water = buildWater(hf, RIVER);
  const vegetation = buildVegetation(hf, WORLD, ZONES);
  const fireflies = buildFireflies(hf, WORLD);
  const zones = buildZones(hf, RIVER, PATHS);
  const { parcels } = createParcels(TERRITORY);
  const overlay = buildTerritoryOverlay(parcels, hf);
  scene.add(terrain, water, vegetation, fireflies.points, zones.group, overlay);

  const atmosphere = new Atmosphere(scene, camera);
  atmosphere.set('day', true);

  const rig = new CameraRig(camera, canvas, hf, WORLD);
  rig.setStartView();

  // ── Interface ────────────────────────────────────────────
  const labels = new ZoneLabels($('#labels'), hf.zones, camera, (z) => {
    ui.toast(z.name);
    rig.flyToZone(z);
  });

  const ui = new Ui({
    view: (m) => rig.setMode(m),
    ambiance: () => {
      atmosphere.cycle();
      ui.setAmbiance(atmosphere.label);
    },
    labels: () => {
      labels.setVisible(!labels.visible);
      ui.setLabelsOn(labels.visible);
    },
    parcels: () => {
      overlay.visible = !overlay.visible;
      ui.setParcelsOn(overlay.visible);
    },
    fullscreen: toggleFullscreen,
  });
  ui.setView('free');
  ui.setAmbiance(atmosphere.label);
  ui.setLabelsOn(true);
  ui.setParcelsOn(false);
  ui.setFullscreen(false);

  rig.onModeChange = (mode) => {
    ui.setView(mode);
    if (mode === 'ground') {
      ui.toast(isTouch
        ? 'Au sol : glissez pour regarder, joystick pour avancer'
        : 'Au sol : glissez pour regarder, ZQSD / WASD ou flèches pour marcher (Maj = courir)');
    }
  };
  rig.attachJoystick($('#joystick'), $('#joystick-knob'));

  function toggleFullscreen() {
    const el = document.documentElement;
    if (!document.fullscreenEnabled && !el.webkitRequestFullscreen) {
      ui.toast("Plein écran indisponible ici. Sur iPhone : Partager → « Sur l'écran d'accueil ».", 6000);
      return;
    }
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      screen.orientation?.unlock?.();
    } else {
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      Promise.resolve(req.call(el, { navigationUI: 'hide' }))
        .then(() => screen.orientation?.lock?.('landscape').catch(() => {}))
        .catch(() => ui.toast('Le plein écran a été refusé par le navigateur.'));
    }
  }
  const fsChange = () => ui.setFullscreen(!!(document.fullscreenElement || document.webkitFullscreenElement));
  document.addEventListener('fullscreenchange', fsChange);
  document.addEventListener('webkitfullscreenchange', fsChange);

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 150));
  resize();

  // ── Boucle de rendu ──────────────────────────────────────
  let last = performance.now();
  let fpsAcc = 0, fpsFrames = 0, warm = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;

    rig.update(dt);
    atmosphere.update(dt);
    zones.update(t, atmosphere.cur.darkness);
    fireflies.update(t, atmosphere.cur.fireflies);
    water.userData.tex.offset.y -= dt * 0.22;
    labels.update(window.innerWidth, window.innerHeight);

    renderer.render(scene, camera);

    // Résolution adaptative : si l'appareil peine, on baisse le pixel ratio
    warm += dt;
    if (warm > 3) {
      fpsAcc += dt; fpsFrames++;
      if (fpsAcc > 2) {
        const fps = fpsFrames / fpsAcc;
        if (fps < 28 && pixelRatio > 0.7) {
          pixelRatio = Math.max(0.7, pixelRatio - 0.2);
          resize();
        }
        fpsAcc = 0; fpsFrames = 0;
      }
    }
  }
  requestAnimationFrame(frame);

  // Premier affichage prêt
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $('#loader').classList.add('hidden');
    ui.toast("Touchez l'œil en bas à droite pour changer de point de vue", 5000);
  }));

  // Accès de débogage en console : window.TERRES
  window.TERRES = { THREE, scene, camera, renderer, hf, rig, atmosphere, parcels, zones, GAME };
}

boot().catch((e) => {
  console.error(e);
  fatal('Erreur au chargement du monde : ' + (e && e.message ? e.message : e));
});
