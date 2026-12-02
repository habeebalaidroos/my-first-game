// The race track: a closed loop through the old city, sampled into evenly spaced
// points that everything else (karts, AI, buildings, minimap) works from.
import * as THREE from 'three';
import { ROUTE, START, STREETS, fromMap } from './oldcity.js';

export const ROAD_HALF = 7;      // half the road width (metres-ish)
export const WALL = 12;          // how far from the centre line a kart may go
export const KART_RADIUS = 1.3;
export const LAPS = 3;
const SAMPLE_COUNT = 900;

// Top-down layout (x, z), traced from the real Old City streets (see oldcity.js).
const CONTROL_POINTS = ROUTE.map((p) => { const w = fromMap(p); return [w.x, w.z]; });
const START_POINT = fromMap(START);

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function buildTrack() {
  const curve = new THREE.CatmullRomCurve3(
    CONTROL_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');

  const raw = [];
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const t = i / SAMPLE_COUNT;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    tan.y = 0;
    tan.normalize();
    raw.push({
      p,
      tan,
      right: new THREE.Vector3(-tan.z, 0, tan.x),
      heading: Math.atan2(tan.x, tan.z),
    });
  }

  // Rotate the list so sample 0 is the start/finish line.
  let best = 0, bestD = Infinity;
  raw.forEach((s, i) => {
    const d = (s.p.x - START_POINT.x) ** 2 + (s.p.z - START_POINT.z) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  });
  const samples = raw.slice(best).concat(raw.slice(0, best));

  let dist = 0;
  samples.forEach((s, i) => {
    if (i > 0) dist += s.p.distanceTo(samples[i - 1].p);
    s.index = i;
    s.dist = dist;
  });
  const length = dist + samples[samples.length - 1].p.distanceTo(samples[0].p);

  // How sharply the road bends just ahead of each sample (used by the AI to slow for corners).
  const N = samples.length;
  samples.forEach((s, i) => {
    s.bend = Math.abs(wrapAngle(samples[(i + 25) % N].heading - s.heading));
  });

  const track = { samples, length, N };

  // Which street each sample is on.
  const starts = STREETS.map((st, k) => ({ k, idx: nearestSample(track, fromMap(st.from)) }))
    .sort((a, b) => a.idx - b.idx);
  track.streetStarts = starts;
  samples.forEach((s, i) => {
    let cur = starts[starts.length - 1];
    for (const st of starts) if (st.idx <= i) cur = st;
    s.street = cur.k;
  });
  return track;
}

// Index of the sample closest to pos. With a hint, only searches nearby (fast).
export function nearestSample(track, pos, hint) {
  const { samples, N } = track;
  let best = 0, bestD = Infinity;
  const check = (i) => {
    const p = samples[i].p;
    const d = (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  };
  if (hint == null) {
    for (let i = 0; i < N; i++) check(i);
  } else {
    for (let k = -20; k <= 20; k++) check((hint + k + N) % N);
  }
  return best;
}

// ---------- meshes ----------

function canvasTexture(renderer, w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

// A flat strip following the track between two lateral offsets (a < b).
function ribbon(track, a, b, y, vScale) {
  const { samples, N, length } = track;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const s = samples[i % N];
    const d = i === N ? length : s.dist;
    for (const [off, u] of [[a, 0], [b, 1]]) {
      pos.push(s.p.x + s.right.x * off, y, s.p.z + s.right.z * off);
      uv.push(u, d / vScale);
    }
  }
  for (let i = 0; i < N; i++) {
    const a0 = i * 2, b0 = a0 + 1, c0 = a0 + 2, d0 = a0 + 3;
    idx.push(a0, b0, c0, b0, d0, c0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// A low vertical kerb wall at a lateral offset.
function wallRibbon(track, off, h) {
  const { samples, N, length } = track;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const s = samples[i % N];
    const x = s.p.x + s.right.x * off, z = s.p.z + s.right.z * off;
    const d = i === N ? length : s.dist;
    pos.push(x, 0, z, x, h, z);
    uv.push(d / 4, 0, d / 4, 1);
  }
  for (let i = 0; i < N; i++) {
    const a0 = i * 2;
    idx.push(a0, a0 + 2, a0 + 1, a0 + 1, a0 + 2, a0 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function buildTrackMeshes(track, renderer) {
  const group = new THREE.Group();
  const obstacles = [];
  const { samples, N } = track;

  // Asphalt with worn lane markings.
  const roadTex = canvasTexture(renderer, 256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#58504a';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) {
      const v = 60 + Math.random() * 50;
      ctx.fillStyle = `rgb(${v + 8},${v + 2},${v - 4})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = 'rgba(40,34,30,0.35)';
      ctx.beginPath();
      ctx.ellipse(Math.random() * w, Math.random() * h, 10 + Math.random() * 25, 8 + Math.random() * 30, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f1ead8';
    ctx.fillRect(8, 0, 5, h);
    ctx.fillRect(w - 13, 0, 5, h);
    ctx.fillStyle = '#f2c14e';
    ctx.fillRect(w / 2 - 3, 0, 6, h / 2);
  });
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.95, side: THREE.DoubleSide });
  const road = new THREE.Mesh(ribbon(track, -ROAD_HALF, ROAD_HALF, 0.02, 14), roadMat);
  road.receiveShadow = true;
  group.add(road);

  // Red-and-white kerbs, Mario Kart style.
  const curbTex = canvasTexture(renderer, 8, 64, (ctx, w, h) => {
    ctx.fillStyle = '#c62828'; ctx.fillRect(0, 0, w, h / 2);
    ctx.fillStyle = '#f5f5f5'; ctx.fillRect(0, h / 2, w, h / 2);
  });
  const curbMat = new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.8, side: THREE.DoubleSide });
  for (const [a, b] of [[-ROAD_HALF - 0.9, -ROAD_HALF], [ROAD_HALF, ROAD_HALF + 0.9]]) {
    const m = new THREE.Mesh(ribbon(track, a, b, 0.03, 4), curbMat);
    m.receiveShadow = true;
    group.add(m);
  }

  // Sandstone paving between the road and the shop fronts.
  const paveTex = canvasTexture(renderer, 128, 128, (ctx, w, h) => {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const v = Math.random() * 24 - 12;
      ctx.fillStyle = `rgb(${201 + v},${173 + v},${128 + v})`;
      ctx.fillRect(x * 32, y * 32, 32, 32);
    }
    ctx.strokeStyle = 'rgba(110,85,55,0.6)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath(); ctx.moveTo(i * 32, 0); ctx.lineTo(i * 32, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * 32); ctx.lineTo(w, i * 32); ctx.stroke();
    }
  });
  const paveMat = new THREE.MeshStandardMaterial({ map: paveTex, roughness: 1, side: THREE.DoubleSide });
  for (const [a, b] of [[-WALL - 1.5, -ROAD_HALF - 0.9], [ROAD_HALF + 0.9, WALL + 1.5]]) {
    const m = new THREE.Mesh(ribbon(track, a, b, 0.0, 5), paveMat);
    m.receiveShadow = true;
    group.add(m);
  }

  // Low stone kerb marking the edge you can't drive past.
  const kerbMat = new THREE.MeshStandardMaterial({ color: '#a8916b', roughness: 1, side: THREE.DoubleSide });
  for (const off of [-WALL - 0.1, WALL + 0.1]) {
    const m = new THREE.Mesh(wallRibbon(track, off, 0.6), kerbMat);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }

  // Start/finish line and banner gantry.
  const s0 = samples[0];
  const checker = canvasTexture(renderer, 128, 16, (ctx) => {
    for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) {
      ctx.fillStyle = (x + y) % 2 ? '#111' : '#fff';
      ctx.fillRect(x * 8, y * 8, 8, 8);
    }
  });
  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_HALF * 2, 1.8).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: checker, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
  line.position.set(s0.p.x, 0.04, s0.p.z);
  line.rotation.y = s0.heading;
  line.receiveShadow = true;
  group.add(line);

  const gantry = new THREE.Group();
  gantry.position.copy(s0.p);
  gantry.rotation.y = s0.heading;
  const poleMat = new THREE.MeshStandardMaterial({ color: '#7a1f1f', roughness: 0.6 });
  const span = ROAD_HALF + 2;
  for (const x of [-span, span]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 10, 10), poleMat);
    pole.position.set(x, 5, 0);
    pole.castShadow = true;
    gantry.add(pole);
  }
  const bannerTex = canvasTexture(renderer, 1024, 128, (ctx, w, h) => {
    ctx.fillStyle = '#7a1f1f'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 8; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 72px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('OLD CITY GRAND PRIX', w / 2, h / 2 + 4);
  });
  bannerTex.wrapS = bannerTex.wrapT = THREE.ClampToEdgeWrapping;
  const bannerFace = new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.7 });
  const banner = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 1, 2.2, 0.4),
    [poleMat, poleMat, poleMat, poleMat, bannerFace, bannerFace]);
  banner.position.y = 9.4;
  banner.castShadow = true;
  gantry.add(banner);
  group.add(gantry);
  for (const side of [-1, 1]) {
    // A kart that clips the gantry pole should bounce off it.
    obstacles.push({ x: s0.p.x + s0.right.x * span * side, z: s0.p.z + s0.right.z * span * side, r: 0.6 });
  }

  // Boost pads: scrolling chevrons that give a short speed burst.
  const padTex = canvasTexture(renderer, 64, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#ffe066'); g.addColorStop(1, '#ff7b00');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const y0 of [8, 72]) {
      ctx.beginPath();
      ctx.moveTo(w / 2, y0); ctx.lineTo(w - 6, y0 + 30); ctx.lineTo(w - 6, y0 + 48);
      ctx.lineTo(w / 2, y0 + 18); ctx.lineTo(6, y0 + 48); ctx.lineTo(6, y0 + 30);
      ctx.closePath(); ctx.fill();
    }
  });
  padTex.repeat.set(1, 2);
  const padMat = new THREE.MeshBasicMaterial({ map: padTex, polygonOffset: true, polygonOffsetFactor: -2 });
  const pads = [];
  for (const [frac, lateral] of [[0.24, -3], [0.47, 3], [0.71, 0], [0.88, -2.5]]) {
    const idx = Math.round(frac * N);
    const s = samples[idx];
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 6).rotateX(-Math.PI / 2), padMat);
    m.position.set(s.p.x + s.right.x * lateral, 0.05, s.p.z + s.right.z * lateral);
    m.rotation.y = s.heading + Math.PI;
    group.add(m);
    pads.push({ idx, lateral });
  }

  function update(dt) {
    padTex.offset.y -= dt * 1.6;
  }

  return { group, obstacles, pads, update };
}
