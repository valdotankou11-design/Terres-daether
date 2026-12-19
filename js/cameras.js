// Gestion des points de vue : Panorama, Vue aérienne, Au sol, Vue libre.
// Les transitions sont animées (vol de caméra). « Au sol » = marche à la première personne
// (glisser pour regarder, joystick tactile ou ZQSD/WASD/flèches pour avancer).

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { START_VIEW } from './config.js';
import { clamp } from './world/heightfield.js';

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

const EYE = 1.75;

export const VIEW_LABELS = {
  panorama: 'Panorama',
  aerial: 'Vue aérienne',
  ground: 'Au sol',
  free: 'Vue libre',
};

export class CameraRig {
  constructor(camera, dom, hf, W) {
    this.camera = camera;
    this.dom = dom;
    this.hf = hf;
    this.W = W;
    this.mode = null;
    this.flight = null;
    this.onModeChange = null;

    const c = (this.controls = new OrbitControls(camera, dom));
    c.enableDamping = true;
    c.dampingFactor = 0.08;
    c.rotateSpeed = 0.55;
    c.zoomSpeed = 0.9;
    c.panSpeed = 0.8;
    c.screenSpacePanning = false;
    c.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

    this.walker = {
      active: false,
      x: 0, z: 0, y: 0,
      yaw: Math.PI, pitch: -0.05,
      keys: new Set(),
      joy: { x: 0, y: 0 },
      look: null,
    };
    this._bindWalkerInput();
  }

  // ── API publique ─────────────────────────────────────────
  setStartView() {
    const s = START_VIEW;
    this.camera.position.set(...s.pos);
    this.controls.target.set(...s.target);
    this._limits('free');
    this.mode = 'free';
    this.controls.update();
    this.onModeChange?.('free');
  }

  // opts.pos / opts.target : pose précise (pour « aller à une zone »)
  setMode(mode, opts = {}) {
    if (mode === this.mode && !opts.pos) return;
    const prev = this.mode;
    const cam = this.camera;
    const c = this.controls;

    // On quitte « Au sol » : l'orbite doit viser un point devant la caméra
    if (prev === 'ground') {
      const f = this._forward(this.walker.yaw, this.walker.pitch);
      c.target.copy(cam.position).addScaledVector(f, 30);
    }
    this.walker.active = false;
    this.walker.look = null;

    let toPos, toTarget, dur = 1.4;
    switch (mode) {
      case 'free':
        toPos = opts.pos ? V(opts.pos) : V(START_VIEW.pos);
        toTarget = opts.target ? V(opts.target) : V(START_VIEW.target);
        break;
      case 'aerial':
        toPos = V([0, 250, 46]);
        toTarget = V([0, 0, -2]);
        break;
      case 'panorama': {
        const az = Math.atan2(cam.position.x, cam.position.z);
        toPos = V([Math.sin(az) * 104, 58, Math.cos(az) * 104]);
        toTarget = V([0, 8, 0]);
        break;
      }
      case 'ground': {
        // Apparition sur la place du village, face au sud (vers le château)
        const z0 = this.hf.zones.find((z) => z.id === 'village');
        const x = z0.x, z = z0.z + 8;
        const y = this.hf.heightAt(x, z) + EYE;
        toPos = V([x, y, z]);
        toTarget = V([x, y - 0.2, z + 10]);
        dur = 1.8;
        break;
      }
      default: return;
    }

    // Absorber l'inertie restante avant de décoller
    c.enableDamping = false;
    c.update();
    c.enableDamping = true;

    this.mode = mode;
    this._fly(toPos, toTarget, dur, () => {
      this.flight = null;
      this._limits(mode);
      if (mode === 'ground') {
        const w = this.walker;
        const dir = toTarget.clone().sub(toPos).normalize();
        w.x = toPos.x; w.z = toPos.z; w.y = toPos.y;
        w.yaw = Math.atan2(-dir.x, -dir.z);
        w.pitch = Math.asin(clamp(dir.y, -1, 1));
        w.active = true;
        c.enabled = false;
      } else {
        c.enabled = true;
        c.update();
      }
    });
    this.onModeChange?.(mode);
  }

  flyToZone(zone) {
    const target = [zone.x, zone.y + 3, zone.z];
    // On se place du côté du centre du monde, un peu en hauteur
    const dx = -zone.x, dz = -zone.z;
    const l = Math.hypot(dx, dz) || 1;
    const back = zone.id === 'donjon' ? 46 : 38;
    const pos = [zone.x + (dx / l) * back, zone.y + (zone.id === 'donjon' ? 30 : 24), zone.z + (dz / l) * back];
    this.setMode('free', { pos, target });
  }

  attachJoystick(base, knob) {
    const w = this.walker;
    const R = 46;
    let id = null, cx = 0, cy = 0;
    const move = (e) => {
      if (e.pointerId !== id) return;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const l = Math.hypot(dx, dy);
      if (l > R) { dx = (dx / l) * R; dy = (dy / l) * R; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      w.joy.x = dx / R;
      w.joy.y = -dy / R;
    };
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      w.joy.x = w.joy.y = 0;
      knob.style.transform = '';
    };
    base.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      id = e.pointerId;
      base.setPointerCapture(id);
      const r = base.getBoundingClientRect();
      cx = r.left + r.width / 2;
      cy = r.top + r.height / 2;
      move(e);
    });
    base.addEventListener('pointermove', move);
    base.addEventListener('pointerup', end);
    base.addEventListener('pointercancel', end);
  }

  update(dt) {
    const cam = this.camera;
    const c = this.controls;

    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / f.dur);
      const e = ease(f.t);
      cam.position.lerpVectors(f.fromPos, f.toPos, e);
      c.target.lerpVectors(f.fromTarget, f.toTarget, e);
      cam.lookAt(c.target);
      if (f.t >= 1) f.done();
      return;
    }

    if (this.mode === 'ground' && this.walker.active) {
      this._updateWalker(dt);
      return;
    }

    c.update(dt);
    // Ne jamais passer sous le relief
    const minY = this.hf.heightAt(cam.position.x, cam.position.z) + 2.5;
    if (cam.position.y < minY) cam.position.y = minY;
  }

  // ── Interne ──────────────────────────────────────────────
  _fly(toPos, toTarget, dur, done) {
    const c = this.controls;
    c.enabled = false;
    c.autoRotate = false;
    this.flight = {
      t: 0, dur, done,
      fromPos: this.camera.position.clone(),
      fromTarget: c.target.clone(),
      toPos, toTarget,
    };
  }

  _limits(mode) {
    const c = this.controls;
    c.autoRotate = false;
    c.enableRotate = true;
    c.enablePan = true;
    c.enableZoom = true;
    c.minPolarAngle = 0.05;
    c.maxPolarAngle = 1.52;
    c.minDistance = 6;
    c.maxDistance = 330;
    if (mode === 'panorama') {
      c.autoRotate = true;
      c.autoRotateSpeed = 1.0;
      c.enablePan = false;
      c.minDistance = 40;
      c.maxDistance = 220;
      c.maxPolarAngle = 1.45;
    } else if (mode === 'aerial') {
      c.minPolarAngle = 0;
      c.maxPolarAngle = 0.7;
      c.minDistance = 60;
      c.maxDistance = 340;
    }
  }

  _forward(yaw, pitch) {
    return new THREE.Vector3(
      -Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch),
    );
  }

  _updateWalker(dt) {
    const w = this.walker;
    const k = w.keys;
    let fy = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    let fx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    fx += w.joy.x;
    fy += w.joy.y;
    const len = Math.min(1, Math.hypot(fx, fy));
    if (len > 0.01) {
      const run = k.has('ShiftLeft') || k.has('ShiftRight');
      const speed = (run ? 14 : 7.5) * len * dt;
      const n = Math.hypot(fx, fy);
      fx /= n; fy /= n;
      const sy = Math.sin(w.yaw), cy = Math.cos(w.yaw);
      const dx = (-sy * fy + cy * fx) * speed;
      const dz = (-cy * fy - sy * fx) * speed;
      this._tryMove(w.x + dx, w.z + dz) || this._tryMove(w.x + dx, w.z) || this._tryMove(w.x, w.z + dz);
    }
    const targetY = this.hf.heightAt(w.x, w.z) + EYE;
    w.y += (targetY - w.y) * (1 - Math.exp(-dt * 12));

    this.camera.position.set(w.x, w.y, w.z);
    this.camera.rotation.set(w.pitch, w.yaw, 0, 'YXZ');
  }

  _tryMove(nx, nz) {
    const w = this.walker;
    if (Math.hypot(nx, nz) > this.W.walkRadius) return false;
    const step = Math.hypot(nx - w.x, nz - w.z);
    if (step > 1e-4) {
      const rise = this.hf.heightAt(nx, nz) - this.hf.heightAt(w.x, w.z);
      if (rise / step > 0.95) return false; // trop raide pour marcher
    }
    w.x = nx; w.z = nz;
    return true;
  }

  _bindWalkerInput() {
    const w = this.walker;
    const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');
    window.addEventListener('keydown', (e) => { if (!typing(e)) w.keys.add(e.code); });
    window.addEventListener('keyup', (e) => w.keys.delete(e.code));
    window.addEventListener('blur', () => w.keys.clear());

    // Regard : glisser un doigt / la souris sur la scène
    const dom = this.dom;
    dom.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'ground' || !w.active) return;
      w.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
      dom.setPointerCapture(e.pointerId);
    });
    dom.addEventListener('pointermove', (e) => {
      if (!w.look || e.pointerId !== w.look.id) return;
      const dx = e.clientX - w.look.x, dy = e.clientY - w.look.y;
      w.look.x = e.clientX; w.look.y = e.clientY;
      w.yaw += dx * 0.0045;
      w.pitch = clamp(w.pitch + dy * 0.0045, -1.3, 1.3);
    });
    const end = (e) => { if (w.look && e.pointerId === w.look.id) w.look = null; };
    dom.addEventListener('pointerup', end);
    dom.addEventListener('pointercancel', end);
  }
}
