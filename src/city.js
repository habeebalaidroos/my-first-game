// The old city: Charminar, the landmarks, shop-lined streets with signboards,
// chai shops with tables out front, side streets, the Musi River, parked autos,
// trees and kites. Ordinary buildings are instanced so thousands of parts cost few draw calls.
import * as THREE from 'three';
import { ROAD_HALF, WALL, nearestSample } from './track.js';
import { fromMap, SHOP_TYPES, STREETS, LANDMARKS, SIDE_STREETS, RIVER } from './oldcity.js';
import { placeLandmark, kaman } from './landmarks.js';

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WALL_COLORS = ['#efe6d2', '#e8d9b5', '#dcb77a', '#d08c5b', '#c7704f', '#a9cbb8',
  '#e7b0a6', '#f1dc93', '#b9cbe3', '#e9e2cf', '#d6c3a0', '#c9a3c9'];
const TRIM_COLORS = ['#f7f1e3', '#8a5a3c', '#3f7f6a', '#2f5d8a'];
const AWNING_COLORS = ['#d7263d', '#f46036', '#ffb400', '#2e86ab', '#1b998b', '#c5d86d',
  '#9b5de5', '#f15bb5', '#00a676'];
const LIGHT_COLORS = ['#ffd166', '#ff6b6b', '#4cc9f0', '#80ff72', '#f72585', '#ffffff'];
const LEAF_COLORS = ['#4f7f3a', '#5e8f45', '#3f6e33', '#6a9a4c'];
const KITE_COLORS = ['#ff006e', '#ffbe0b', '#3a86ff', '#8338ec', '#fb5607', '#06d6a0'];
const STOOL_COLORS = ['#d62828', '#1d4ed8', '#16a34a', '#f59e0b'];

// Collects instances of one geometry, then becomes a single InstancedMesh.
class Batch {
  constructor(geometry, material, shadows = true) {
    this.geometry = geometry; this.material = material; this.shadows = shadows;
    this.matrices = []; this.colors = [];
  }
  add(matrix, color) { this.matrices.push(matrix.clone()); this.colors.push(new THREE.Color(color)); }
  build(scene) {
    if (!this.matrices.length) return;
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, this.matrices.length);
    this.matrices.forEach((m, i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, this.colors[i]); });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = this.shadows;
    mesh.receiveShadow = this.shadows;
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }
}

function textCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function fitText(ctx, text, maxW, size, weight = 'bold') {
  let s = size;
  do { ctx.font = `${weight} ${s}px "Trebuchet MS", "Segoe UI", sans-serif`; s -= 2; }
  while (ctx.measureText(text).width > maxW && s > 10);
}

// Shop signboard: big name, small line of what they sell.
function shopSignTexture(t) {
  return textCanvas(512, 128, (ctx, w, h) => {
    ctx.fillStyle = t.bg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = t.fg; ctx.lineWidth = 6; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = t.fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    fitText(ctx, t.text, w - 50, 58);
    ctx.fillText(t.text, w / 2, 52);
    fitText(ctx, t.sub, w - 60, 24, 'normal');
    ctx.fillText(t.sub, w / 2, 98);
  });
}

// Road-side board on a pole (street names are green, landmarks brown, like the real ones).
function boardSign(text, sub, bg, fg) {
  const g = new THREE.Group();
  const tex = textCanvas(512, 128, (ctx, w, h) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5; ctx.strokeRect(7, 7, w - 14, h - 14);
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    fitText(ctx, text, w - 40, sub ? 52 : 60);
    ctx.fillText(text, w / 2, sub ? 50 : 66);
    if (sub) { fitText(ctx, sub, w - 40, 26, 'normal'); ctx.fillText(sub, w / 2, 98); }
  });
  const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
  const edge = new THREE.MeshStandardMaterial({ color: '#555', roughness: 0.6 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(8, 2, 0.15), [edge, edge, edge, edge, face, face]);
  board.castShadow = true;
  g.add(board);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 6.6, 8), edge);
  pole.castShadow = true;
  g.add(pole);
  return { group: g, board, pole };
}

export function buildCity(scene, track) {
  const rng = mulberry32(1591);   // the year the Charminar was built
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const { samples, N } = track;
  const spacing = track.length / N;
  const obstacles = [];
  const footprints = [];        // {x, z, r}: keeps buildings off landmarks, plazas and side streets
  const landmarks = [];         // for the minimap

  const lit = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 });
  const glow = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const B = {
    box: new Batch(new THREE.BoxGeometry(1, 1, 1), lit),
    dome: new Batch(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), lit),
    cyl: new Batch(new THREE.CylinderGeometry(1, 1, 1, 10), lit),
    cone: new Batch(new THREE.ConeGeometry(1, 1, 8), lit),
    leaf: new Batch(new THREE.IcosahedronGeometry(1, 1), lit),
    bulb: new Batch(new THREE.SphereGeometry(0.22, 8, 6), glow, false),
  };
  const signBatches = {};
  const planeGeo = new THREE.PlaneGeometry(1, 1);
  for (const [key, t] of Object.entries(SHOP_TYPES)) {
    signBatches[key] = new Batch(planeGeo, new THREE.MeshStandardMaterial({ map: shopSignTexture(t), roughness: 0.7 }), false);
  }

  // ---- placing parts relative to a building's own frame ----
  const frame = new THREE.Matrix4();
  const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion();
  const _s = new THREE.Vector3(), _e = new THREE.Euler(), _up = new THREE.Vector3(0, 1, 0);
  const ONE = new THREE.Vector3(1, 1, 1);
  function setFrame(x, z, heading) {
    _q.setFromAxisAngle(_up, heading);
    frame.compose(_p.set(x, 0, z), _q, ONE);
  }
  function part(batch, x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0) {
    _q.setFromEuler(_e.set(rx, ry, rz));
    _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz)).premultiply(frame);
    batch.add(_m, color);
  }

  // ---- the Musi River ----
  const riverCurve = new THREE.CatmullRomCurve3(RIVER.map((p) => { const w = fromMap(p); return new THREE.Vector3(w.x, 0, w.z); }));
  const riverPts = riverCurve.getSpacedPoints(160);
  const RIVER_HALF = 18;
  function riverDist(x, z) {
    let m = Infinity;
    for (const p of riverPts) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < m) m = d; }
    return Math.sqrt(m);
  }
  scene.add(riverMesh(riverPts, RIVER_HALF + 3, 0.0, '#b9a57f'));
  scene.add(riverMesh(riverPts, RIVER_HALF, 0.1, '#4f8fae', 0.25));

  // Distance from a point to the track centre line (coarse but plenty for placement).
  function clearance(x, z) {
    let m = Infinity;
    for (let i = 0; i < N; i += 2) {
      const p = samples[i].p;
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < m) m = d;
    }
    return Math.sqrt(m);
  }
  const hitsFootprint = (x, z, r) => footprints.some((f) => (f.x - x) ** 2 + (f.z - z) ** 2 < (f.r + r) ** 2);
  function footprintClear(x, z, heading, hd, hw, minClear) {
    const c = Math.cos(heading), s = Math.sin(heading);
    for (const [lx, lz] of [[hd, hw], [hd, -hw], [-hd, hw], [-hd, -hw], [0, 0]]) {
      const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
      if (clearance(wx, wz) < minClear) return false;
      if (riverDist(wx, wz) < RIVER_HALF + 4) return false;
    }
    return !hitsFootprint(x, z, Math.min(hd, hw));
  }

  // ---------- Charminar, straddling the road ----------
  const ci = nearestSample(track, { x: 0, z: 0 });
  const cs = samples[ci];
  buildCharminar(scene, cs.p, cs.heading, obstacles);
  footprints.push({ x: cs.p.x, z: cs.p.z, r: 26 });
  const charminar = { x: cs.p.x, z: cs.p.z, idx: ci };

  // The kaman arch at Gulzar Houz, between the start line and Charminar.
  const ki = (ci - Math.round(42 / spacing) + N) % N;
  kaman(scene, samples[ki].p, samples[ki].heading, WALL);

  // ---------- landmarks ----------
  for (const L of LANDMARKS) {
    const w = fromMap(L.map);
    const idx = nearestSample(track, w);
    const s = samples[idx];
    const side = Math.sign((w.x - s.p.x) * s.right.x + (w.z - s.p.z) * s.right.z) || 1;
    const x = s.p.x + s.right.x * side * L.dist, z = s.p.z + s.right.z * side * L.dist;
    const facing = Math.atan2(-s.right.x * side, -s.right.z * side);
    const radius = placeLandmark(scene, L.type, x, z, facing, L.dist - WALL - 0.3);
    footprints.push({ x, z, r: radius });
    for (let d = WALL + 4; d < L.dist; d += 6) {   // keep the forecourt open to the street
      footprints.push({ x: s.p.x + s.right.x * side * d, z: s.p.z + s.right.z * side * d, r: radius * 0.8 });
    }
    landmarks.push({ type: L.type, name: L.name, x, z });
    if (L.type !== 'masjid') {
      const si = (idx - Math.round(45 / spacing) + N) % N;
      placeBoard(si, side, `${L.name.toUpperCase()} ${side > 0 ? '→' : '←'}`, '', '#7a4a21', '#ffffff');
    }
  }

  // ---------- side streets you can glimpse (Laad Bazaar through Charminar's arch) ----------
  for (const ss of SIDE_STREETS) sideStreet(ss);

  // ---------- buildings lining the route, two rows deep on each side ----------
  for (const side of [-1, 1]) {
    for (const row of [0, 1]) {
      let i = 0;
      while (i < N) {
        const s = samples[i];
        const street = STREETS[s.street];
        const w = row === 0 ? 7 + rng() * 6 : 9 + rng() * 8;
        const d = row === 0 ? 7 + rng() * 4 : 9 + rng() * 6;
        const ht = row === 0 ? 7 + rng() * 7 : 10 + rng() * 12;
        const shopType = row === 0 && rng() < street.shopChance ? pick(street.shops) : null;
        const kind = shopType && SHOP_TYPES[shopType].kind;
        const setback = kind === 'chai' || kind === 'food' ? 3 : 0;   // room for tables out front
        const off = row === 0 ? WALL + 1.6 + setback + d / 2 : WALL + 17.5 + d / 2;
        const x = s.p.x + s.right.x * off * side;
        const z = s.p.z + s.right.z * off * side;
        if (footprintClear(x, z, s.heading, d / 2, w / 2, WALL + 1.2)) {
          addBuilding(x, z, s.heading, w, d, ht, side, { detailed: true, shopType, domeChance: row === 0 ? 0.06 : 0.12 });
        }
        i += Math.max(2, Math.round((w + 0.8 + rng() * 1.5) / spacing));
      }
    }
  }

  // ---------- filler blocks so the city feels dense out to the haze ----------
  for (let k = 0; k < 1000; k++) {
    const x = (rng() * 2 - 1) * 360, z = (rng() * 2 - 1) * 360;
    const w = 10 + rng() * 10, d = 10 + rng() * 10, ht = 8 + rng() * 18, h = rng() * Math.PI;
    if (!footprintClear(x, z, h, d / 2, w / 2, WALL + 33)) continue;
    addBuilding(x, z, h, w, d, ht, 1, { detailed: true, shopType: null, domeChance: 0.1 });
  }

  // ---------- neem trees in the gaps and along the river ----------
  let trees = 0;
  for (let k = 0; k < 3000 && trees < 170; k++) {
    const x = (rng() * 2 - 1) * 330, z = (rng() * 2 - 1) * 330;
    const c = clearance(x, z), rd = riverDist(x, z);
    if (c < WALL + 2 || rd < RIVER_HALF + 3.5 || hitsFootprint(x, z, 2)) continue;
    if (c > 90 && rd > 30) continue;
    setFrame(x, z, 0);
    const s = 0.8 + rng() * 0.7;
    part(B.cyl, 0, 1.8 * s, 0, 0.35 * s, 3.6 * s, 0.35 * s, '#6b4a2f');
    part(B.leaf, 0, 5 * s, 0, 2.8 * s, 2.3 * s, 2.8 * s, pick(LEAF_COLORS));
    trees++;
  }

  // ---------- string lights over the bazaar streets ----------
  setFrame(0, 0, 0);
  const lightStreets = new Set(['Patthergatti Road', 'Gulzar Houz', 'Mehboob Chowk', 'Shah Ali Banda Road']);
  for (let i = 0; i < N; i += 5) {
    if (!lightStreets.has(STREETS[samples[i].street].name)) continue;
    if (Math.min(Math.abs(i - ci), N - Math.abs(i - ci)) < 22) continue;
    if (Math.min(Math.abs(i - ki), N - Math.abs(i - ki)) < 5) continue;
    const s = samples[i];
    for (let b = 0; b < 13; b++) {
      const off = -WALL - 1 + (b / 12) * (WALL + 1) * 2;
      const t = off / (WALL + 1);
      part(B.bulb, s.p.x + s.right.x * off, 8 - 1.6 * (1 - t * t), s.p.z + s.right.z * off, 1, 1, 1,
        LIGHT_COLORS[(b + i) % LIGHT_COLORS.length]);
    }
  }

  // ---------- street-name boards where each street begins ----------
  for (const st of track.streetStarts) {
    const street = STREETS[st.k];
    if (street.name === 'Charminar') continue;
    placeBoard((st.idx + 4) % N, 1, street.name.toUpperCase(), street.sub, '#1f6b3a', '#ffffff');
  }

  // ---------- parked auto-rickshaws on the pavement (they're solid!) ----------
  const autoSpots = [];
  for (let k = 0; k < 600 && autoSpots.length < 18; k++) {
    const i = Math.floor(rng() * N);
    if (i < 40 || i > N - 50 || Math.abs(i - ci) < 45) continue;
    if (autoSpots.some((j) => Math.min(Math.abs(j - i), N - Math.abs(j - i)) < 30)) continue;
    const s = samples[i];
    const side = rng() < 0.5 ? -1 : 1;
    const lat = (ROAD_HALF + 3) * side;
    const x = s.p.x + s.right.x * lat, z = s.p.z + s.right.z * lat;
    if (obstacles.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < 36)) continue;
    autoSpots.push(i);
    scene.add(makeAuto(x, z, s.heading + (rng() - 0.5) * 0.4));
    obstacles.push({ x, z, r: 1.7 });
  }

  for (const b of Object.values(B)) b.build(scene);
  for (const b of Object.values(signBatches)) b.build(scene);

  // ---------- kites over the city (Sankranti!) ----------
  const kites = [];
  const kiteShape = new THREE.Shape();
  kiteShape.moveTo(0, 1.6); kiteShape.lineTo(1.1, 0); kiteShape.lineTo(0, -1.4); kiteShape.lineTo(-1.1, 0);
  kiteShape.closePath();
  const kiteGeo = new THREE.ShapeGeometry(kiteShape);
  for (let k = 0; k < 32; k++) {
    const m = new THREE.Mesh(kiteGeo, new THREE.MeshBasicMaterial({ color: pick(KITE_COLORS), side: THREE.DoubleSide }));
    m.position.set((rng() * 2 - 1) * 280, 40 + rng() * 45, (rng() * 2 - 1) * 280);
    m.rotation.y = rng() * Math.PI * 2;
    m.userData = { base: m.position.y, phase: rng() * 10, yaw: m.rotation.y };
    scene.add(m);
    kites.push(m);
  }

  function update(t) {
    for (const k of kites) {
      const u = k.userData;
      k.position.y = u.base + Math.sin(t * 0.8 + u.phase) * 1.5;
      k.rotation.z = Math.sin(t * 1.3 + u.phase) * 0.35;
      k.rotation.y = u.yaw + Math.sin(t * 0.4 + u.phase) * 0.3;
    }
  }

  return { obstacles, charminar, landmarks, river: riverPts, update };

  // ---------- builders (hoisted) ----------

  function placeBoard(idx, side, text, sub, bg, fg) {
    const s = samples[idx];
    const { group, board, pole } = boardSign(text, sub, bg, fg);
    group.position.set(s.p.x + s.right.x * side * (WALL + 0.9), 0, s.p.z + s.right.z * side * (WALL + 0.9));
    group.rotation.y = s.heading;
    pole.position.y = 3.3;
    board.position.set(side * 2.6, 5.6, 0);
    scene.add(group);
  }

  // f = which local-x side faces the street (+1 or -1).
  function addBuilding(x, z, heading, w, d, ht, f, opts) {
    setFrame(x, z, heading);
    footprints.push({ x, z, r: Math.min(w, d) / 2 });
    const wallColor = pick(WALL_COLORS);
    const trim = rng() < 0.6 ? '#f7f1e3' : pick(TRIM_COLORS);
    part(B.box, 0, ht / 2, 0, d, ht, w, wallColor);
    part(B.box, 0, ht + 0.3, 0, d + 0.5, 0.6, w + 0.5, trim);           // cornice
    if (rng() < 0.5) {                                                   // parapet merlons
      const n = Math.max(2, Math.floor(w / 2.2));
      for (let k = 0; k < n; k++) part(B.box, f * (d / 2), ht + 0.9, -w / 2 + (k + 0.5) * w / n, 0.4, 0.7, 0.8, trim);
    }
    const fx = f * (d / 2 + 0.06);
    const shop = opts.shopType && SHOP_TYPES[opts.shopType];
    if (shop) {
      part(B.box, fx, 1.55, 0, 0.12, 2.9, w * 0.72, '#2a1c12');                         // open shop front
      part(B.box, f * (d / 2 + 1.05), 3.35, 0, 2.2, 0.14, w * 0.82, pick(AWNING_COLORS), 0, 0, -f * 0.3);
      part(signBatches[opts.shopType], f * (d / 2 + 0.09), 4.4, 0, w * 0.8, w * 0.2, 1, '#ffffff', 0, f * Math.PI / 2, 0);
      shopDressing(shop.kind, d, w, f);
    } else if (opts.detailed) {
      part(B.box, fx, 1.5, 0, 0.12, 3.0, 1.8, '#4a2e1c');               // door
      part(B.box, f * (d / 2 + 0.12), 3.2, 0, 0.2, 0.3, 2.4, trim);      // lintel
    }
    if (opts.detailed) {
      const cols = Math.max(1, Math.floor(w / 3.6));
      for (let y = shop ? 6.6 : 4.9; y < ht - 1.4; y += 3.4) {
        for (let c = 0; c < cols; c++) {
          const zz = -w / 2 + (c + 0.5) * w / cols;
          part(B.box, fx, y, zz, 0.12, 1.8, 1.2, rng() < 0.25 ? '#3e7b5c' : '#2f3a45');   // window / shutters
          part(B.box, f * (d / 2 + 0.35), y + 1.1, zz, 0.7, 0.12, 1.7, trim);              // chajja sunshade
        }
        if (rng() < 0.3) part(B.box, f * (d / 2 + 0.6), y - 1.0, 0, 1.2, 0.18, w * 0.6, trim); // balcony
      }
    }
    if (rng() < opts.domeChance) {
      const r = Math.min(w, d) * 0.28;
      part(B.cyl, 0, ht + 0.9, 0, r * 1.05, 0.6, r * 1.05, trim);
      part(B.dome, 0, ht + 1.2, 0, r, r * 1.15, r, rng() < 0.7 ? '#f3eee2' : '#4f9a7a');
      part(B.cone, 0, ht + 1.2 + r * 1.15 + 0.4, 0, 0.18, 0.9, 0.18, '#d4af37');
    }
  }

  // What's out on the pavement in front of each kind of shop.
  function shopDressing(kind, d, w, f) {
    const front = f * (d / 2 + 0.55);
    if (kind === 'chai' || kind === 'food') {
      part(B.box, front, 0.55, 0, 0.9, 1.1, w * 0.5, '#6b4a2f');                     // counter
      if (kind === 'chai') {
        part(B.cyl, front, 1.45, -w * 0.12, 0.42, 0.7, 0.42, '#c9c9c9');             // big chai kettle
        part(B.cone, front, 1.95, -w * 0.12, 0.3, 0.3, 0.3, '#9a9a9a');
        part(B.cyl, front, 1.2, w * 0.12, 0.6, 0.15, 0.6, '#e8c07a');                // plate of biscuits
      } else {
        part(B.cyl, front, 1.55, 0, 0.85, 0.9, 0.85, '#b87333');                     // biryani deg
        part(B.dome, front, 2.0, 0, 0.85, 0.35, 0.85, '#8c5a2b');
      }
      for (const zz of [-w / 4, w / 4]) {                                             // tables and stools
        const tx = f * (d / 2 + 1.9);
        part(B.box, tx, 0.78, zz, 1.0, 0.08, 1.0, '#f5f5f5');
        part(B.cyl, tx, 0.39, zz, 0.07, 0.78, 0.07, '#888');
        const stool = pick(STOOL_COLORS);
        for (const oz of [-0.85, 0.85]) part(B.cyl, tx, 0.25, zz + oz, 0.28, 0.5, 0.28, stool);
      }
    } else if (kind === 'bangles') {
      for (let k = 0; k < 4; k++) {                                                   // racks of bangles
        part(B.box, f * (d / 2 + 0.12), 0.7 + k * 0.5, 0, 0.12, 0.16, w * 0.62, pick(AWNING_COLORS));
      }
      part(B.box, front, 0.45, 0, 0.7, 0.9, w * 0.55, '#7a4a21');
      for (let k = -2; k <= 2; k++) part(B.cyl, front, 0.95, k * w * 0.1, 0.22, 0.12, 0.22, pick(LIGHT_COLORS));
    } else {
      part(B.box, f * (d / 2 + 0.12), 1.2, 0, 0.1, 1.6, w * 0.6, '#cfe3e8');             // glass display
    }
  }

  // A short straight street off the circuit, lined with shops and lights.
  function sideStreet(ss) {
    const a = fromMap(ss.from), b = fromMap(ss.to);
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
    const ux = dx / len, uz = dz / len, rx = -uz, rz = ux;
    const heading = Math.atan2(ux, uz);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(16, len).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#c9ad80', roughness: 1 }));
    road.position.set(a.x + dx / 2, -0.02, a.z + dz / 2);
    road.rotation.y = heading;
    road.receiveShadow = true;
    scene.add(road);
    const lane = new THREE.Mesh(new THREE.PlaneGeometry(8, len).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#6a615a', roughness: 1 }));
    lane.position.set(a.x + dx / 2, 0.0, a.z + dz / 2);
    lane.rotation.y = heading;
    lane.receiveShadow = true;
    scene.add(lane);
    for (let t = 0; t <= len; t += 6) footprints.push({ x: a.x + ux * t, z: a.z + uz * t, r: 5 });

    for (const side of [-1, 1]) {
      let t = 6;
      while (t < len - 4) {
        const w = 6 + rng() * 4, d = 7 + rng() * 3, ht = 7 + rng() * 6;
        const off = 4 + 1.5 + d / 2;
        const x = a.x + ux * (t + w / 2) + rx * off * side, z = a.z + uz * (t + w / 2) + rz * off * side;
        if (!hitsFootprint(x, z, Math.min(w, d) / 2) && clearance(x, z) > WALL + 6) {
          addBuilding(x, z, heading, w, d, ht, side, { detailed: true, shopType: pick(ss.shops), domeChance: 0.05 });
        }
        t += w + 0.4;
      }
    }
    setFrame(0, 0, 0);
    if (ss.lights) {
      for (let t = 6; t < len; t += 5) {
        for (let k = 0; k < 9; k++) {
          const off = -6 + k * 1.5, tt = off / 6;
          part(B.bulb, a.x + ux * t + rx * off, 7 - 1.2 * (1 - tt * tt), a.z + uz * t + rz * off, 1, 1, 1,
            LIGHT_COLORS[(k + t) % LIGHT_COLORS.length]);
        }
      }
    }
    if (ss.name) {
      const { group, board, pole } = boardSign(ss.name, 'Bangles · Bridal wear · Attar', '#9b1d64', '#ffe3f1');
      group.position.set(a.x + ux * 9, 0, a.z + uz * 9);
      group.rotation.y = heading;
      board.position.y = 7.6;
      pole.visible = false;
      board.scale.set(1.1, 1.1, 1);
      // hang it across the street, facing someone looking down the street from the circuit
      group.rotation.y = heading + Math.PI;
      scene.add(group);
    }
  }
}

function riverMesh(pts, half, y, color, roughness = 0.9) {
  const pos = [], idx = [];
  pts.forEach((p, i) => {
    const q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)];
    let tx = q.x - o.x, tz = q.z - o.z;
    const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    pos.push(p.x + tz * half, y, p.z - tx * half, p.x - tz * half, y, p.z + tx * half);
    if (i < pts.length - 1) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide }));
  m.receiveShadow = true;
  return m;
}

function makeAuto(x, z, heading) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = heading;
  const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 });
  const add = (geo, m, px, py, pz) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(px, py, pz);
    mesh.castShadow = true;
    g.add(mesh);
    return mesh;
  };
  add(new THREE.BoxGeometry(1.5, 0.9, 2.4), mat('#f2c200'), 0, 0.85, -0.2);
  add(new THREE.BoxGeometry(1.0, 1.0, 0.7), mat('#f2c200'), 0, 0.95, 1.25);
  add(new THREE.BoxGeometry(1.6, 0.12, 2.9), mat('#1e1e1e'), 0, 2.2, 0.05);
  add(new THREE.BoxGeometry(1.55, 0.9, 0.1), mat('#1e1e1e'), 0, 1.75, -1.35);
  add(new THREE.BoxGeometry(1.52, 0.14, 2.42), mat('#2e7d32'), 0, 0.5, -0.2);
  const wheel = new THREE.CylinderGeometry(0.32, 0.32, 0.25, 12);
  const dark = mat('#151515');
  for (const [wx, wz] of [[-0.7, -0.9], [0.7, -0.9], [0, 1.4]]) {
    add(wheel, dark, wx, 0.32, wz).rotation.z = Math.PI / 2;
  }
  return g;
}

function buildCharminar(scene, pos, heading, obstacles) {
  const g = new THREE.Group();
  g.position.copy(pos);
  g.rotation.y = heading;
  const stone = new THREE.MeshStandardMaterial({ color: '#dccaa6', roughness: 0.85 });
  const stoneDark = new THREE.MeshStandardMaterial({ color: '#b39d7a', roughness: 0.9 });
  const shade = new THREE.MeshStandardMaterial({ color: '#5b4a38', roughness: 1 });
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  const W = 34, H = 30, OPEN = 9, SPRING = 15, TOP = 24, T = 3;
  // One face: a wall with a tall pointed arch cut out of it.
  const shape = new THREE.Shape();
  shape.moveTo(-W / 2, 0); shape.lineTo(-OPEN, 0); shape.lineTo(-OPEN, SPRING);
  shape.quadraticCurveTo(-OPEN, SPRING + 6, 0, TOP);
  shape.quadraticCurveTo(OPEN, SPRING + 6, OPEN, SPRING);
  shape.lineTo(OPEN, 0); shape.lineTo(W / 2, 0); shape.lineTo(W / 2, H); shape.lineTo(-W / 2, H);
  shape.closePath();
  const faceGeo = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false, curveSegments: 14 });
  faceGeo.translate(0, 0, -T / 2);
  const nicheGeo = new THREE.BoxGeometry(2.2, 2.8, 0.3);
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2;
    const m = add(faceGeo, stone, Math.sin(a) * (W / 2 - T / 2), 0, Math.cos(a) * (W / 2 - T / 2));
    m.rotation.y = a;
    for (let n = -3; n <= 3; n++) {             // a row of small niches above the big arch
      const niche = add(nicheGeo, shade,
        Math.sin(a) * (W / 2 + 0.05) + Math.cos(a) * n * 4, 27,
        Math.cos(a) * (W / 2 + 0.05) - Math.sin(a) * n * 4);
      niche.rotation.y = a;
    }
  }
  add(new THREE.BoxGeometry(W + 2, 1.2, W + 2), stoneDark, 0, H + 0.6, 0);      // gallery ledge
  add(new THREE.BoxGeometry(W - 8, 5, W - 8), stone, 0, H + 3.7, 0);             // upper storey
  add(new THREE.BoxGeometry(W - 6, 0.8, W - 6), stoneDark, 0, H + 6.6, 0);
  const arcGeo = new THREE.BoxGeometry(2.6, 3, 0.3);
  for (let k = 0; k < 4; k++) {                                                  // upper arcade
    const a = k * Math.PI / 2;
    for (let n = -2; n <= 2; n++) {
      const arc = add(arcGeo, shade,
        Math.sin(a) * ((W - 8) / 2 + 0.05) + Math.cos(a) * n * 4.8, H + 3.5,
        Math.cos(a) * ((W - 8) / 2 + 0.05) - Math.sin(a) * n * 4.8);
      arc.rotation.y = a;
    }
  }
  add(new THREE.SphereGeometry(4, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), stone, 0, H + 7, 0);

  // Four minarets, the city's skyline signature.
  const c = W / 2 - 1;
  for (const [mx, mz] of [[c, c], [c, -c], [-c, c], [-c, -c]]) {
    add(new THREE.CylinderGeometry(2.8, 3.1, H + 2, 8), stone, mx, (H + 2) / 2, mz);
    add(new THREE.CylinderGeometry(2.3, 2.5, 26, 8), stone, mx, H + 13, mz);
    for (const by of [H + 7, H + 15, H + 22]) add(new THREE.CylinderGeometry(3.4, 3.0, 0.9, 12), stoneDark, mx, by, mz);
    add(new THREE.CylinderGeometry(2.6, 2.4, 0.8, 12), stoneDark, mx, H + 26.2, mz);
    const dome = add(new THREE.SphereGeometry(2.4, 14, 10), stone, mx, H + 27.6, mz);
    dome.scale.y = 1.25;
    add(new THREE.ConeGeometry(0.3, 2.2, 8), stoneDark, mx, H + 31.5, mz);
  }

  scene.add(g);
  g.updateMatrixWorld(true);

  // Solid parts of the two faces the road passes through.
  const v = new THREE.Vector3();
  for (const lz of [W / 2 - T / 2, -(W / 2 - T / 2)]) {
    for (const lx of [10.4, 12.8, 15.2, -10.4, -12.8, -15.2]) {
      g.localToWorld(v.set(lx, 0, lz));
      obstacles.push({ x: v.x, z: v.z, r: 1.5 });
    }
  }
}
