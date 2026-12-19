// Ambiances (Jour / Crépuscule / Nuit) : ciel en dégradé, brouillard, soleil/lune,
// étoiles, lumières. Les transitions sont fondues en douceur.

import * as THREE from 'three';
import { mulberry32 } from './noise.js';

// Remarque : intensités en unités « physiques » de three.js (≈ π × valeurs classiques).
export const PRESETS = {
  day: {
    label: 'Jour',
    skyTop: '#3f86dd', skyHorizon: '#b9dcf5', skyBottom: '#cfe3f2',
    fog: '#b9dcf5', fogNear: 220, fogFar: 780,
    sunColor: '#fff1d2', sunIntensity: 3.0, sunDir: [-0.45, 0.8, 0.55],
    hemiSky: '#d6ebff', hemiGround: '#8a9a6a', hemiIntensity: 1.7,
    celestial: '#fff6d8', celestialScale: 1,
    stars: 0, fireflies: 0.2, darkness: 0,
  },
  dusk: {
    label: 'Crépuscule',
    skyTop: '#d4684f', skyHorizon: '#f2a878', skyBottom: '#e8a07a',
    fog: '#e8a074', fogNear: 200, fogFar: 720,
    sunColor: '#ff9d5c', sunIntensity: 2.8, sunDir: [0.55, 0.28, 0.78],
    hemiSky: '#ffc3a0', hemiGround: '#7a5a48', hemiIntensity: 1.35,
    celestial: '#ffb067', celestialScale: 1.8,
    stars: 0.18, fireflies: 0.65, darkness: 0.5,
  },
  night: {
    label: 'Nuit',
    skyTop: '#070b24', skyHorizon: '#1c2a5e', skyBottom: '#141c42',
    fog: '#1b2a5c', fogNear: 160, fogFar: 620,
    sunColor: '#9fb4ff', sunIntensity: 1.2, sunDir: [-0.35, 0.65, 0.4],
    hemiSky: '#5a72c8', hemiGround: '#1d2450', hemiIntensity: 1.25,
    celestial: '#e9efff', celestialScale: 0.7,
    stars: 1, fireflies: 1, darkness: 1,
  },
};
export const AMBIANCE_ORDER = ['day', 'dusk', 'night'];

const COLOR_KEYS = ['skyTop', 'skyHorizon', 'skyBottom', 'fog', 'sunColor', 'hemiSky', 'hemiGround', 'celestial'];
const NUM_KEYS = ['fogNear', 'fogFar', 'sunIntensity', 'hemiIntensity', 'celestialScale', 'stars', 'fireflies', 'darkness'];

function compile(p) {
  const out = { label: p.label, sunDir: new THREE.Vector3(...p.sunDir).normalize() };
  for (const k of COLOR_KEYS) out[k] = new THREE.Color(p[k]);
  for (const k of NUM_KEYS) out[k] = p[k];
  return out;
}

export class Atmosphere {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.compiled = Object.fromEntries(Object.entries(PRESETS).map(([k, v]) => [k, compile(v)]));
    this.name = 'day';
    this.target = this.compiled.day;
    this.cur = compile(PRESETS.day); // état courant (interpolé)

    // Lumières
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    scene.add(this.hemi, this.sun, this.sun.target);

    // Brouillard
    scene.fog = new THREE.Fog(0xffffff, 200, 700);

    // Dôme de ciel (dégradé vertical)
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: this.cur.skyTop },
        uHorizon: { value: this.cur.skyHorizon },
        uBottom: { value: this.cur.skyBottom },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uBottom;
        varying vec3 vDir;
        void main() {
          float h = vDir.y;
          float up = smoothstep(-0.02, 0.7, h);
          vec3 col = mix(uHorizon, uTop, pow(up, 0.75));
          col = mix(col, uBottom, smoothstep(0.0, -0.35, h));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 24, 16), this.skyMat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    scene.add(this.sky);

    // Soleil / lune
    this.celestialMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
    this.celestial = new THREE.Mesh(new THREE.SphereGeometry(55, 20, 14), this.celestialMat);
    this.celestial.frustumCulled = false;
    scene.add(this.celestial);

    // Étoiles
    const rng = mulberry32(2024);
    const n = 800;
    const sp = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = rng(), v = 0.04 + rng() * 0.96; // hémisphère supérieure
      const a = u * Math.PI * 2;
      const rr = Math.sqrt(1 - v * v);
      sp[i * 3] = Math.cos(a) * rr * 1850;
      sp[i * 3 + 1] = v * 1850;
      sp[i * 3 + 2] = Math.sin(a) * rr * 1850;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xffffff, size: 2.4, sizeAttenuation: false,
      transparent: true, opacity: 0, fog: false, depthWrite: false,
    });
    this.stars = new THREE.Points(sg, this.starMat);
    this.stars.frustumCulled = false;
    scene.add(this.stars);

    this.apply();
  }

  get label() { return PRESETS[this.name].label; }

  set(name, instant = false) {
    if (!this.compiled[name]) return;
    this.name = name;
    this.target = this.compiled[name];
    if (instant) this.blend(1);
  }

  cycle() {
    const next = AMBIANCE_ORDER[(AMBIANCE_ORDER.indexOf(this.name) + 1) % AMBIANCE_ORDER.length];
    this.set(next);
    return next;
  }

  blend(k) {
    const c = this.cur, t = this.target;
    for (const key of COLOR_KEYS) c[key].lerp(t[key], k);
    for (const key of NUM_KEYS) c[key] += (t[key] - c[key]) * k;
    c.sunDir.lerp(t.sunDir, k).normalize();
  }

  update(dt) {
    this.blend(1 - Math.exp(-dt * 3.2));
    this.apply();
  }

  apply() {
    const c = this.cur;
    const cam = this.camera.position;

    this.skyMat.uniforms.uTop.value.copy(c.skyTop);
    this.skyMat.uniforms.uHorizon.value.copy(c.skyHorizon);
    this.skyMat.uniforms.uBottom.value.copy(c.skyBottom);

    this.scene.fog.color.copy(c.fog);
    this.scene.fog.near = c.fogNear;
    this.scene.fog.far = c.fogFar;

    this.hemi.color.copy(c.hemiSky);
    this.hemi.groundColor.copy(c.hemiGround);
    this.hemi.intensity = c.hemiIntensity;

    this.sun.color.copy(c.sunColor);
    this.sun.intensity = c.sunIntensity;
    this.sun.position.copy(c.sunDir).multiplyScalar(100);

    // ciel, astre et étoiles suivent la caméra (ils sont « à l'infini »)
    this.sky.position.copy(cam);
    this.stars.position.copy(cam);
    this.celestial.position.copy(cam).addScaledVector(c.sunDir, 1700);
    this.celestial.scale.setScalar(c.celestialScale);
    this.celestialMat.color.copy(c.celestial);
    this.starMat.opacity = c.stars;
  }
}
