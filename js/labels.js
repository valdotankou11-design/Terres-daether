// Étiquettes des emplacements (HTML superposé à la scène, projeté chaque image).
// Toucher une étiquette envoie la caméra vers la zone.

import * as THREE from 'three';
import { clamp } from './world/heightfield.js';

export class ZoneLabels {
  constructor(container, zones, camera, onPick) {
    this.container = container;
    this.camera = camera;
    this.visible = true;
    this.v = new THREE.Vector3();
    this.items = zones.map((z) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'zone-label';
      el.textContent = z.name;
      el.style.setProperty('--accent', z.color);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        onPick(z);
      });
      container.appendChild(el);
      return { z, el, pos: new THREE.Vector3(z.x, z.y + z.labelHeight, z.z) };
    });
  }

  setVisible(on) {
    this.visible = on;
    this.container.classList.toggle('hidden', !on);
  }

  update(w, h) {
    if (!this.visible) return;
    const cam = this.camera;
    cam.updateMatrixWorld();
    for (const { el, pos } of this.items) {
      this.v.copy(pos).project(cam);
      const behind = this.v.z > 1 || this.v.z < -1;
      const x = (this.v.x * 0.5 + 0.5) * w;
      const y = (-this.v.y * 0.5 + 0.5) * h;
      const off = x < -80 || x > w + 80 || y < -40 || y > h + 40;
      if (behind || off) {
        el.style.visibility = 'hidden';
        continue;
      }
      const dist = cam.position.distanceTo(pos);
      const s = clamp(150 / dist, 0.62, 1.2);
      el.style.visibility = 'visible';
      el.style.opacity = String(clamp(1.15 - dist / 520, 0.35, 1));
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${s.toFixed(3)})`;
    }
  }
}
