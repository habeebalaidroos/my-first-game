// On-screen controls for phones and tablets.
// Left side: a steering zone (slide your thumb left/right). Right side: DRIFT and BRAKE.
// The kart accelerates by itself while touch controls are in use.
const $ = (id) => document.getElementById(id);

export class TouchControls {
  constructor({ onRestart }) {
    this.enabled = false;
    this.steer = 0;
    this.drift = false;
    this.brake = false;

    const pad = $('steer-pad');
    this.arrowL = pad.querySelector('.l');
    this.arrowR = pad.querySelector('.r');
    const pointers = new Map();
    const refresh = () => {
      let s = 0;
      for (const v of pointers.values()) s = v;    // latest thumb wins
      this.steer = s;
      this.arrowL.classList.toggle('on', s < 0);
      this.arrowR.classList.toggle('on', s > 0);
    };
    const steerFrom = (e) => {
      const r = pad.getBoundingClientRect();
      const x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
      return Math.abs(x) < 0.1 ? 0 : Math.max(-1, Math.min(1, x * 1.8));
    };
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      pad.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, steerFrom(e));
      refresh();
    });
    pad.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, steerFrom(e));
      refresh();
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      pad.addEventListener(ev, (e) => { pointers.delete(e.pointerId); refresh(); });
    }

    this.driftBtn = $('drift-btn');
    hold(this.driftBtn, (v) => { this.drift = v; });
    hold($('brake-btn'), (v) => { this.brake = v; });
    $('restart-btn').addEventListener('pointerdown', (e) => { e.preventDefault(); onRestart(); });

    $('touch').addEventListener('contextmenu', (e) => e.preventDefault());
    // Switch on the first time the screen is actually touched (so laptops with
    // touchscreens don't get auto-accelerate unless someone uses it).
    window.addEventListener('touchstart', () => this.enable(), { passive: true });
  }

  enable() {
    if (this.enabled) return;
    this.enabled = true;
    document.body.classList.add('touch');
  }

  // Colour the DRIFT button like the mini-turbo sparks.
  setDriftTier(tier, drifting) {
    const b = this.driftBtn;
    b.classList.toggle('t0', drifting && tier === 0);
    b.classList.toggle('t1', drifting && tier === 1);
    b.classList.toggle('t2', drifting && tier === 2);
  }
}

function hold(el, set) {
  const down = new Set();
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    down.add(e.pointerId);
    set(true);
    el.classList.add('on');
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    el.addEventListener(ev, (e) => {
      down.delete(e.pointerId);
      if (!down.size) { set(false); el.classList.remove('on'); }
    });
  }
}
