// Hand-built Old City landmarks. Each builder works in local space with +z facing the road
// and the origin at the landmark's centre. `toRoad` is the distance from the origin to the kerb,
// so forecourts and gardens can run right up to the street.
import * as THREE from 'three';

const matCache = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...opts }));
  return matCache.get(key);
}

function add(parent, geo, material, x, y, z, shadows = true) {
  const m = new THREE.Mesh(geo, typeof material === 'string' ? mat(material) : material);
  m.position.set(x, y, z);
  m.castShadow = shadows;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
const box = (p, w, h, d, c, x, y, z) => add(p, new THREE.BoxGeometry(w, h, d), c, x, y, z);
const cyl = (p, rt, rb, h, seg, c, x, y, z) => add(p, new THREE.CylinderGeometry(rt, rb, h, seg), c, x, y, z);
function dome(p, r, c, x, y, z, sy = 1.15) {
  const m = add(p, new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), c, x, y, z);
  m.scale.y = sy;
  return m;
}
const finial = (p, x, y, z, h = 1.6) => add(p, new THREE.ConeGeometry(0.22, h, 8), mat('#d4af37', { metalness: 0.6, roughness: 0.4 }), x, y + h / 2, z);

// A flat pointed (Qutb Shahi style) arch, used as a dark opening or coloured panel.
export function archShape(w, spring, top) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(-w / 2, spring);
  s.quadraticCurveTo(-w / 2, spring + (top - spring) * 0.75, 0, top);
  s.quadraticCurveTo(w / 2, spring + (top - spring) * 0.75, w / 2, spring);
  s.lineTo(w / 2, 0);
  s.closePath();
  return s;
}
function arch(p, w, spring, top, c, x, y, z, rotY = 0) {
  const m = add(p, new THREE.ShapeGeometry(archShape(w, spring, top), 10), c, x, y, z, false);
  m.rotation.y = rotY;
  return m;
}
// Ground slab (forecourt, garden, pool) from local z0 to z1.
function slab(p, w, z0, z1, c, y = 0.06, h = 0.12) {
  if (z1 <= z0) return null;
  return box(p, w, h, z1 - z0, c, 0, y, (z0 + z1) / 2);
}

let clockTex = null;
function clockTexture() {
  if (clockTex) return clockTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#6b4a2f'; ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#fbf6e9'; ctx.beginPath(); ctx.arc(64, 64, 56, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#222'; ctx.lineWidth = 4;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.sin(a) * 44, 64 - Math.cos(a) * 44);
    ctx.lineTo(64 + Math.sin(a) * 52, 64 - Math.cos(a) * 52);
    ctx.stroke();
  }
  ctx.lineCap = 'round';
  ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(64 - 22, 64 - 14); ctx.stroke();
  ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(64 + 30, 64 - 26); ctx.stroke();
  clockTex = new THREE.CanvasTexture(c);
  clockTex.colorSpace = THREE.SRGBColorSpace;
  return clockTex;
}

function tileTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1f5f96'; ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const cx = x * 32 + 16, cy = y * 32 + 16;
    ctx.fillStyle = '#f2c84b';
    ctx.beginPath(); ctx.moveTo(cx, cy - 12); ctx.lineTo(cx + 12, cy); ctx.lineTo(cx, cy + 12); ctx.lineTo(cx - 12, cy); ctx.fill();
    ctx.fillStyle = '#3e9b6a';
    ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x * 32, y * 32, 3, 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 3);
  return t;
}

export function clockTower(p, x, z, h = 20, color = '#efe3c8') {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  p.add(g);
  box(g, 6, 3, 6, '#cbb48c', 0, 1.5, 0);
  box(g, 3.8, h, 3.8, color, 0, 3 + h / 2, 0);
  for (const y of [3 + h * 0.35, 3 + h * 0.7]) box(g, 4.3, 0.5, 4.3, '#cbb48c', 0, y, 0);
  const top = 3 + h;
  box(g, 5.2, 5.2, 5.2, color, 0, top + 2.6, 0);
  const face = new THREE.MeshStandardMaterial({ map: clockTexture(), roughness: 0.6 });
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const f = add(g, new THREE.PlaneGeometry(3.8, 3.8), face, Math.sin(a) * 2.62, top + 2.6, Math.cos(a) * 2.62, false);
    f.rotation.y = a;
  }
  box(g, 6, 0.6, 6, '#cbb48c', 0, top + 5.5, 0);
  for (const [cx, cz] of [[2.4, 2.4], [2.4, -2.4], [-2.4, 2.4], [-2.4, -2.4]]) {
    cyl(g, 0.35, 0.35, 1.6, 8, color, cx, top + 6.6, cz);
    dome(g, 0.5, color, cx, top + 7.4, cz);
  }
  dome(g, 2.4, color, 0, top + 5.8, 0, 1.3);
  finial(g, 0, top + 8.9, 0);
  return g;
}

// ---------------------------------------------------------------------------

function meccaMasjid(toRoad) {
  const g = new THREE.Group();
  const granite = '#a3967f', light = '#cdbf9f', dark = '#2e261f';
  box(g, 62, 1.2, 22, light, 0, 0.6, -6);
  box(g, 58, 20, 18, granite, 0, 11.2, -6);                     // prayer hall
  for (let i = -2; i <= 2; i++) arch(g, 7, 10, 14.5, dark, i * 10.5, 1.2, 3.06);
  box(g, 59, 0.8, 19, light, 0, 21.6, -6);
  for (let x = -27.5; x <= 27.5; x += 2.75) box(g, 1.1, 1.5, 0.8, granite, x, 22.7, 2.6);
  for (const sx of [-1, 1]) {                                   // the two great minarets
    const x = sx * 31;
    cyl(g, 3.0, 3.4, 26, 8, granite, x, 13, 1);
    cyl(g, 4.0, 3.6, 0.9, 12, light, x, 19, 1);
    cyl(g, 4.0, 3.6, 0.9, 12, light, x, 26, 1);
    cyl(g, 2.6, 2.6, 4, 8, granite, x, 28.5, 1);
    dome(g, 2.9, light, x, 30.5, 1, 1.2);
    finial(g, x, 34, 1);
  }
  slab(g, 62, 3, toRoad, '#d8cbb0');                             // courtyard
  box(g, 12, 0.5, 6, '#3f8fa3', 0, 0.25, 3 + (toRoad - 3) * 0.45);   // wazu pool
  for (const sx of [-1, 1]) box(g, 1, 2.4, toRoad - 3, light, sx * 31, 1.2, (3 + toRoad) / 2);
  for (const sx of [-1, 1]) box(g, 22, 2.4, 1, light, sx * 20, 1.2, toRoad - 0.5);   // front wall with a gap
  for (const sx of [-1, 1]) {                                   // gate piers
    box(g, 2, 6, 2, light, sx * 9, 3, toRoad - 0.5);
    dome(g, 1.1, light, sx * 9, 6, toRoad - 0.5);
  }
  return { group: g, radius: 34 };
}

function chowmahalla(toRoad) {
  const g = new THREE.Group();
  const white = '#f4ecda', yellow = '#e7c26a', dark = '#4a3b2c';
  box(g, 70, 14, 22, white, 0, 7, -8);
  for (let i = -5; i <= 5; i++) {
    arch(g, 4.2, 5, 7.5, dark, i * 6, 0.3, 3.06);
    box(g, 2, 3, 0.2, dark, i * 6, 10.5, 3.05);
  }
  box(g, 72, 1, 24, yellow, 0, 14.5, -8);
  box(g, 72, 1.2, 0.5, white, 0, 15.6, 3.7);
  box(g, 16, 19, 6, white, 0, 9.5, 5);                           // central portico
  arch(g, 8, 9, 13.5, dark, 0, 0.3, 8.06);
  box(g, 17, 1, 7, yellow, 0, 19.3, 5);
  dome(g, 4, white, 0, 19.8, 4);
  finial(g, 0, 24.4, 4);
  for (const sx of [-1, 1]) {
    for (const cz of [2, -18]) {
      for (const [ox, oz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) {
        cyl(g, 0.25, 0.25, 3, 6, white, sx * 33 + ox, 16.5, cz + oz);
      }
      box(g, 3.6, 0.4, 3.6, yellow, sx * 33, 18.2, cz);
      dome(g, 2, white, sx * 33, 18.4, cz);
    }
  }
  slab(g, 66, 8, toRoad, '#6f9c4a');                             // Mughal garden
  box(g, 3.5, 0.3, Math.max(toRoad - 14, 1), '#4a9bbf', 0, 0.16, (8 + toRoad) / 2);  // water channel
  cyl(g, 2.4, 2.4, 0.6, 16, '#d9cdb4', 0, 0.3, (8 + toRoad) / 2);
  for (let z = 12; z < toRoad - 3; z += 7) {
    for (const sx of [-1, 1]) {
      cyl(g, 0.25, 0.3, 2, 6, '#6b4a2f', sx * 8, 1, z);
      add(g, new THREE.IcosahedronGeometry(1.6, 1), '#3f6e33', sx * 8, 3, z);
    }
  }
  clockTower(g, -26, toRoad - 5, 18, '#f4ecda');                 // Khilwat clock tower at the gate
  return { group: g, radius: 40 };
}

function highCourt(toRoad) {
  const g = new THREE.Group();
  const red = '#b5533c', white = '#f1e9dc', dark = '#4a2a20';
  box(g, 90, 16, 24, red, 0, 8, 0);
  box(g, 91, 0.8, 25, white, 0, 6, 0);
  box(g, 91, 0.8, 25, white, 0, 16.4, 0);
  for (let i = -6; i <= 6; i++) {
    arch(g, 4, 3, 5.6, dark, i * 6.6, 0.3, 12.06);
    arch(g, 3.2, 3, 4.6, dark, i * 6.6, 8, 12.06);
  }
  box(g, 18, 26, 18, red, 0, 13, 4);
  box(g, 18.6, 0.8, 18.6, white, 0, 18, 4);
  arch(g, 8, 8, 13, dark, 0, 0.3, 13.06);
  cyl(g, 7.5, 7.5, 2, 16, white, 0, 27, 4);
  dome(g, 7.5, white, 0, 28, 4, 1.25);
  finial(g, 0, 37.4, 4, 2.4);
  for (const sx of [-1, 1]) {
    box(g, 9, 22, 9, red, sx * 41, 11, 0);
    box(g, 9.6, 0.8, 9.6, white, sx * 41, 22.4, 0);
    dome(g, 3.8, white, sx * 41, 22.8, 0, 1.3);
    finial(g, sx * 41, 27.6, 0);
    for (const x of [18, 30]) {
      cyl(g, 1.2, 1.2, 2.5, 8, white, sx * x, 17.6, 8);
      dome(g, 1.5, white, sx * x, 18.8, 8);
    }
  }
  slab(g, 70, 13, toRoad, '#7da653');
  slab(g, 10, 13, toRoad, '#d8cbb0', 0.1, 0.14);
  return { group: g, radius: 48 };
}

function ashurkhana(toRoad) {
  const g = new THREE.Group();
  box(g, 26, 14, 14, '#d8c9a8', 0, 7, -2);
  const tiles = new THREE.MeshStandardMaterial({ map: tileTexture(), roughness: 0.5 });
  add(g, new THREE.BoxGeometry(24, 13, 0.4), tiles, 0, 6.5, 5.2);
  arch(g, 9, 6.5, 11.5, '#1a1410', 0, 0, 5.45);
  box(g, 26.4, 0.9, 0.6, '#e8c35a', 0, 13.5, 5.3);
  for (const sx of [-1, 1]) {
    box(g, 1.2, 15, 0.8, '#3e8c5a', sx * 12.4, 7.5, 5.4);
    dome(g, 1, '#3e8c5a', sx * 12.4, 15, 5.4);
  }
  slab(g, 24, 5.6, toRoad, '#d8cbb0');
  return { group: g, radius: 16 };
}

function smallMasjid(toRoad) {
  const g = new THREE.Group();
  const white = '#f6f3ea', green = '#2f8a5a';
  box(g, 16, 9, 12, white, 0, 4.5, -1);
  for (const x of [-5, 0, 5]) arch(g, 3.2, 4, 6.5, green, x, 0, 5.06);
  box(g, 16.4, 0.6, 12.4, green, 0, 9.3, -1);
  cyl(g, 3.6, 3.6, 1.5, 16, white, 0, 10.3, -1);
  dome(g, 3.5, green, 0, 11, -1, 1.2);
  finial(g, 0, 15.2, -1);
  for (const sx of [-1, 1]) {
    const x = sx * 7.2;
    cyl(g, 0.7, 0.8, 20, 10, white, x, 10, 4.2);
    cyl(g, 1.1, 1.0, 0.4, 10, green, x, 14.5, 4.2);
    cyl(g, 1.1, 1.0, 0.4, 10, green, x, 18.5, 4.2);
    dome(g, 0.85, green, x, 20, 4.2, 1.4);
    finial(g, x, 21.2, 4.2, 1);
    box(g, 0.5, 0.4, 0.5, '#8c8c8c', x, 17, 5.1);                // loudspeaker
  }
  slab(g, 16, 5, toRoad, '#d8cbb0');
  return { group: g, radius: 11 };
}

function mehboobChowk(toRoad) {
  const g = new THREE.Group();
  slab(g, 16, -8, Math.max(toRoad, 8), '#6f9c4a');
  for (const [x, z] of [[-7.5, 0], [7.5, 0]]) box(g, 0.2, 1, 16, '#2b2b2b', x, 0.5, z);
  clockTower(g, 0, 0, 22);
  for (const [x, z] of [[-5, -5], [5, -5]]) {
    cyl(g, 0.3, 0.35, 2.5, 6, '#6b4a2f', x, 1.25, z);
    add(g, new THREE.IcosahedronGeometry(2, 1), '#3f6e33', x, 4, z);
  }
  return { group: g, radius: 10 };
}

const BUILDERS = { mecca: meccaMasjid, chowmahalla, highcourt: highCourt, ashurkhana, masjid: smallMasjid, clocktower: mehboobChowk };

// Builds a landmark of `type` and places it so its front faces the road.
export function placeLandmark(scene, type, x, z, facing, toRoad) {
  const { group, radius } = BUILDERS[type](toRoad);
  group.position.set(x, 0, z);
  group.rotation.y = facing;
  scene.add(group);
  return radius;
}

// The kaman (ceremonial arch) spanning the road at Gulzar Houz.
export function kaman(scene, pos, heading, span) {
  const g = new THREE.Group();
  g.position.copy(pos);
  g.rotation.y = heading;
  const W = span * 2 + 7, H = 17;
  const s = new THREE.Shape();
  s.moveTo(-W / 2, 0); s.lineTo(-span, 0); s.lineTo(-span, 9);
  s.quadraticCurveTo(-span, 13, 0, 14.5);
  s.quadraticCurveTo(span, 13, span, 9);
  s.lineTo(span, 0); s.lineTo(W / 2, 0); s.lineTo(W / 2, H); s.lineTo(-W / 2, H);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 3, bevelEnabled: false, curveSegments: 12 });
  geo.translate(0, 0, -1.5);
  add(g, geo, '#d9c6a0', 0, 0, 0);
  box(g, W + 1, 0.8, 3.6, '#b39d7a', 0, H + 0.4, 0);
  for (let x = -W / 2 + 1; x <= W / 2 - 1; x += 2) box(g, 0.9, 1.2, 0.6, '#d9c6a0', x, H + 1.4, 1.4);
  for (let x = -W / 2 + 1; x <= W / 2 - 1; x += 2) box(g, 0.9, 1.2, 0.6, '#d9c6a0', x, H + 1.4, -1.4);
  for (const sx of [-1, 1]) {
    cyl(g, 1.3, 1.5, 5, 8, '#d9c6a0', sx * (W / 2 - 1.5), H + 2.5, 0);
    dome(g, 1.4, '#d9c6a0', sx * (W / 2 - 1.5), H + 5, 0, 1.3);
    finial(g, sx * (W / 2 - 1.5), H + 6.8, 0, 1);
  }
  for (let i = -3; i <= 3; i++) arch(g, 1.4, 1.2, 2.2, '#5b4a38', i * 3, 15, 1.56);
  scene.add(g);
}
