// Interface : bouton « œil », menu des points de vue / du monde, messages éphémères.

const $ = (sel, root = document) => root.querySelector(sel);

export class Ui {
  constructor(actions) {
    this.actions = actions;
    this.menu = $('#menu');
    this.eye = $('#eye-btn');
    this.toastEl = $('#toast');
    this.ambianceValue = $('#ambiance-value');
    this.fullscreenLabel = $('#fullscreen-label');
    this.open = false;

    this.eye.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggle();
    });
    // Toucher la scène ferme le menu
    document.addEventListener('pointerdown', (e) => {
      if (!this.open) return;
      if (this.menu.contains(e.target) || this.eye.contains(e.target)) return;
      this.toggle(false);
    });

    this.menu.querySelectorAll('[data-view]').forEach((b) =>
      b.addEventListener('click', () => {
        actions.view(b.dataset.view);
        this.toggle(false);
      }));
    $('#act-ambiance').addEventListener('click', () => actions.ambiance());
    $('#act-labels').addEventListener('click', () => actions.labels());
    $('#act-parcels').addEventListener('click', () => actions.parcels());
    $('#act-fullscreen').addEventListener('click', () => {
      actions.fullscreen();
      this.toggle(false);
    });

    // Message « tournez le téléphone » : on peut l'ignorer
    $('#rotate-dismiss')?.addEventListener('click', () => document.body.classList.add('rotate-dismissed'));
  }

  toggle(force) {
    this.open = typeof force === 'boolean' ? force : !this.open;
    this.menu.classList.toggle('open', this.open);
    this.eye.classList.toggle('active', this.open);
    this.eye.setAttribute('aria-expanded', String(this.open));
  }

  setView(mode) {
    this.menu.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === mode));
    document.body.dataset.mode = mode;
  }

  setAmbiance(label) { this.ambianceValue.textContent = label; }
  setLabelsOn(on) { $('#act-labels').classList.toggle('active', on); }
  setParcelsOn(on) { $('#act-parcels').classList.toggle('active', on); }
  setFullscreen(on) { this.fullscreenLabel.textContent = on ? 'Quitter le plein écran' : 'Plein écran'; }

  toast(msg, ms = 3800) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('show');
    clearTimeout(this._t);
    this._t = setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }
}
