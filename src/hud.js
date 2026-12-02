// On-screen HUD: lap, time, position, speed, drift meter, minimap, messages, results.
import { LAPS } from './track.js';

export function ordinal(n) {
  if (n % 100 >= 11 && n % 100 <= 13) return 'th';
  return ['th', 'st', 'nd', 'rd'][n % 10] || 'th';
}

export function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor(track, city) {
    this.track = track;
    this.landmark = city.charminar;
    this.city = city;
    this.streetEl = $('street'); this.streetName = $('street-name'); this.streetSub = $('street-sub');
    this.currentStreet = null;
    this.root = $('hud');
    this.lapEl = $('lap'); this.timeEl = $('time');
    this.posEl = $('pos'); this.posSuffix = $('pos-suffix'); this.posOf = $('pos-of');
    this.speedEl = $('speed');
    this.driftMeter = $('drift-meter'); this.driftFill = $('drift-fill');
    this.wrongWay = $('wrong-way');
    this.msg = $('message');
    this.title = $('title');
    this.results = $('results'); this.resultsTitle = $('results-title'); this.resultsList = $('results-list');
    this.mm = $('minimap');
    this.mmCtx = this.mm.getContext('2d');
    this.msgTimer = null;
    this.buildMinimap();
  }

  buildMinimap() {
    const pts = this.track.samples.map((s) => s.p);
    const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const size = this.mm.width, pad = 28;
    const scale = Math.min((size - pad * 2) / (maxX - minX), (size - pad * 2) / (maxZ - minZ));
    const ox = (size - (maxX - minX) * scale) / 2, oz = (size - (maxZ - minZ) * scale) / 2;
    this.toMap = (x, z) => [ox + (x - minX) * scale, oz + (z - minZ) * scale];

    const base = this.mmBase = document.createElement('canvas');
    base.width = base.height = size;
    const ctx = base.getContext('2d');
    const path = () => {
      ctx.beginPath();
      pts.forEach((p, i) => {
        const [x, y] = this.toMap(p.x, p.z);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
    };
    ctx.lineJoin = 'round';
    // the Musi River
    ctx.strokeStyle = '#4f8fae'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath();
    this.city.river.forEach((p, i) => {
      const [x, y] = this.toMap(p.x, p.z);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    // landmarks
    const COLORS = { mecca: '#3e8c5a', masjid: '#3e8c5a', chowmahalla: '#ffffff', highcourt: '#c2563f',
      ashurkhana: '#2f6fa0', clocktower: '#ffd166' };
    for (const l of this.city.landmarks) {
      const [x, y] = this.toMap(l.x, l.z);
      const r = l.type === 'masjid' ? 2.5 : 4;
      ctx.fillStyle = COLORS[l.type] || '#fff';
      ctx.strokeStyle = '#1d1512'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    ctx.strokeStyle = '#1d1512'; ctx.lineWidth = 10; path(); ctx.stroke();
    ctx.strokeStyle = '#e0cfa9'; ctx.lineWidth = 5; path(); ctx.stroke();
    const [sx, sy] = this.toMap(pts[0].x, pts[0].z);
    ctx.fillStyle = '#fff'; ctx.fillRect(sx - 2, sy - 6, 4, 12);
    const [cx, cy] = this.toMap(this.landmark.x, this.landmark.z);
    ctx.fillStyle = '#e9c46a'; ctx.strokeStyle = '#1d1512'; ctx.lineWidth = 2;
    ctx.fillRect(cx - 5, cy - 5, 10, 10); ctx.strokeRect(cx - 5, cy - 5, 10, 10);
  }

  drawMinimap(karts) {
    const ctx = this.mmCtx;
    ctx.clearRect(0, 0, this.mm.width, this.mm.height);
    ctx.drawImage(this.mmBase, 0, 0);
    const sorted = [...karts].sort((a, b) => a.isPlayer - b.isPlayer);  // player drawn on top
    for (const k of sorted) {
      const [x, y] = this.toMap(k.pos.x, k.pos.z);
      ctx.beginPath();
      ctx.arc(x, y, k.isPlayer ? 6.5 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = k.color;
      ctx.fill();
      ctx.lineWidth = k.isPlayer ? 3 : 1.5;
      ctx.strokeStyle = k.isPlayer ? '#fff' : '#1d1512';
      ctx.stroke();
    }
  }

  setStreet(street) {
    if (street === this.currentStreet) return;
    this.currentStreet = street;
    this.streetName.textContent = street.name;
    this.streetSub.textContent = street.sub;
    this.streetEl.classList.remove('fresh');
    void this.streetEl.offsetWidth;
    this.streetEl.classList.add('fresh');
  }

  show(v) { this.root.classList.toggle('hidden', !v); }
  showTitle(v) { this.title.classList.toggle('hidden', !v); }

  message(text, ms = 1000, cls = '') {
    const m = this.msg;
    m.className = '';
    m.textContent = text;
    void m.offsetWidth;   // restart the pop animation
    m.className = `show ${cls}`;
    clearTimeout(this.msgTimer);
    this.msgTimer = setTimeout(() => { m.className = ''; }, ms);
  }

  update({ player, rank, total, raceTime, wrongWay }) {
    const lap = Math.min(Math.max(player.lap, 1), LAPS);
    this.lapEl.textContent = `${lap}/${LAPS}`;
    this.timeEl.textContent = formatTime(player.finished ? player.finishTime : raceTime);
    this.posEl.textContent = rank;
    this.posSuffix.textContent = ordinal(rank);
    this.posOf.textContent = `of ${total}`;
    this.speedEl.textContent = Math.round(Math.max(0, player.speed) * 3.4);
    const drifting = player.drifting !== 0 && !player.autopilot;
    this.driftMeter.classList.toggle('on', drifting);
    if (drifting) {
      this.driftFill.style.width = `${Math.min(player.driftTime / 1.7, 1) * 100}%`;
      const tier = player.driftTier;
      this.driftFill.className = tier === 2 ? 'orange' : tier === 1 ? 'blue' : '';
    }
    this.wrongWay.classList.toggle('hidden', !wrongWay);
  }

  showResults(order, player) {
    this.results.classList.remove('hidden');
    const rank = order.indexOf(player) + 1;
    this.resultsTitle.textContent = rank === 1 ? 'You win! Shabash!' : `You finished ${rank}${ordinal(rank)}`;
    this.resultsList.innerHTML = order.map((k) => `
      <li class="${k.isPlayer ? 'me' : ''}">
        <span class="swatch" style="background:${k.color}"></span>
        <span class="name">${k.name}</span>
        <span class="t">${k.finished ? formatTime(k.finishTime) : 'racing…'}</span>
      </li>`).join('');
  }

  hideResults() { this.results.classList.add('hidden'); }
}
