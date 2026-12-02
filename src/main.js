// Charminar Kart: game setup, race flow, AI, camera and the main loop.
import * as THREE from 'three';
import { buildTrack, buildTrackMeshes, wrapAngle, LAPS, KART_RADIUS } from './track.js';
import { buildCity } from './city.js';
import { Kart, BASE_MAX } from './kart.js';
import { Hud } from './hud.js';
import { Sound } from './sound.js';
import { STREETS } from './oldcity.js';
import { TouchControls } from './touch.js';

// Phones and tablets get a lighter render budget.
const MOBILE = window.matchMedia('(pointer: coarse)').matches;

// ---------- renderer, scene, lights ----------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, MOBILE ? 1.25 : 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.background = skyTexture();
scene.fog = new THREE.Fog('#efcf9f', 160, 520);

const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.5, 1000);

scene.add(new THREE.HemisphereLight('#fff1d6', '#8c6b4f', 1.3));
const sun = new THREE.DirectionalLight('#ffe0b0', 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 10, far: 320 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);
const SUN_OFFSET = new THREE.Vector3(-70, 110, -45);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600),
  new THREE.MeshStandardMaterial({ color: '#cdb68e', roughness: 1, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }));
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.08;
ground.receiveShadow = true;
scene.add(ground);

function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 2; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#5b9bd5');
  g.addColorStop(0.55, '#a9cde8');
  g.addColorStop(1, '#f6d7a7');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- world ----------
const track = buildTrack();
const trackStuff = buildTrackMeshes(track, renderer);
scene.add(trackStuff.group);
const city = buildCity(scene, track);
const obstacles = [...trackStuff.obstacles, ...city.obstacles];

// ---------- racers (the player starts at the back, Mario Kart style) ----------
const RACERS = [
  { name: 'Nawab Sahab', color: '#f4c430', hat: '#7b2d8e', skill: 0.95 },
  { name: 'Biryani Bhai', color: '#2a9d8f', hat: '#f1f1f1', skill: 0.93 },
  { name: 'Irani Chai', color: '#3a6ea5', hat: '#6b3e26', skill: 0.91 },
  { name: 'Auto Anna', color: '#7cb518', hat: '#222222', skill: 0.89 },
  { name: 'You', color: '#e63946', hat: '#b5121b', player: true },
];
const GRID = [[8, -3.5], [8, 3.5], [16, -3.5], [16, 3.5], [24, 0]];   // [samples behind the line, lateral]
const karts = RACERS.map((r) => new Kart(r));
karts.forEach((k) => scene.add(k.group));
const player = karts.find((k) => k.isPlayer);

const hud = new Hud(track, city);
const sound = new Sound();

const game = {
  state: 'title',          // 'title' | 'countdown' | 'race'
  countdown: 0, lastCount: 0,
  raceTime: 0,
  playerDone: false, resultsTimer: 0, resultsRefresh: 0,
};

// ---------- input ----------
const keys = new Set();
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === 'Enter' && (game.state === 'title' || game.playerDone)) startRace();
  if (e.code === 'KeyR' && game.state !== 'title') startRace();
  if (e.code === 'KeyM') sound.toggleMute();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
document.getElementById('start-btn').addEventListener('click', startRace);
document.getElementById('again-btn').addEventListener('click', startRace);

const touch = new TouchControls({ onRestart: () => { if (game.state !== 'title') startRace(); } });

const IDLE = { throttle: 0, steer: 0, drift: false };
function playerInput() {
  const up = keys.has('ArrowUp') || keys.has('KeyW');
  const down = keys.has('ArrowDown') || keys.has('KeyS');
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  let throttle = (up ? 1 : 0) - (down ? 1 : 0);
  let steer = (right ? 1 : 0) - (left ? 1 : 0);
  if (touch.enabled) {
    if (touch.brake) throttle = -1;
    else if (throttle === 0) throttle = 1;      // auto-accelerate on touch screens
    if (steer === 0) steer = touch.steer;
  }
  return {
    throttle,
    steer,
    drift: keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.drift,
  };
}

// ---------- AI: follow the road with a wandering racing line ----------
function aiInput(k, t) {
  const { samples, N } = track;
  const look = Math.round(8 + Math.max(k.speed, 0) * 0.35);
  const s = samples[(k.idx + look) % N];
  const lane = THREE.MathUtils.clamp(k.laneBase + Math.sin(t * 0.4 + k.phase) * 2.2, -5.5, 5.5);
  const tx = s.p.x + s.right.x * lane, tz = s.p.z + s.right.z * lane;
  const diff = wrapAngle(Math.atan2(tx - k.pos.x, tz - k.pos.z) - k.heading);
  const steer = THREE.MathUtils.clamp(-diff * 3, -1, 1);
  const bend = samples[(k.idx + 15) % N].bend;
  const target = BASE_MAX * k.topSpeedMul * (1 - Math.min(bend * 0.5, 0.3));
  const throttle = k.speed < target ? 1 : k.speed > target + 3 ? -0.3 : 0;
  return { throttle, steer, drift: false };
}

// ---------- race flow ----------
function startRace() {
  sound.init();
  const { samples, N } = track;
  karts.forEach((k, i) => {
    const [back, lat] = GRID[i];
    const s = samples[(N - back) % N];
    k.reset(s.p.clone().addScaledVector(s.right, lat), s.heading, track);
    k.laneBase = lat * 0.5;
  });
  Object.assign(game, { state: 'countdown', countdown: 3.6, lastCount: 4, raceTime: 0, playerDone: false, resultsTimer: 0 });
  hud.hideResults();
  hud.showTitle(false);
  hud.show(true);
  followCamera(0, true);
}

function standings() {
  return [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return b.progress - a.progress;
  });
}

function onLapChange(k, prevLap) {
  if (k.lap <= prevLap) return;
  if (k.lap > LAPS && !k.finished) {
    k.finished = true;
    k.finishTime = game.raceTime;
    if (k.isPlayer) {
      game.playerDone = true;
      k.autopilot = true;
      const rank = standings().indexOf(k) + 1;
      hud.message(rank === 1 ? 'You win!' : 'Finish!', 2500, 'go');
      sound.fanfare();
    }
  } else if (k.isPlayer && !k.finished) {
    if (k.lap === LAPS) { hud.message('Final lap!', 1600); sound.beep(988, 0.3, 'triangle'); }
    else if (k.lap > 1) hud.message(`Lap ${k.lap}`, 1200);
  }
}

// ---------- collisions ----------
function collideObstacles(k) {
  for (const o of obstacles) {
    const dx = k.pos.x - o.x, dz = k.pos.z - o.z;
    const min = o.r + KART_RADIUS;
    const d2 = dx * dx + dz * dz;
    if (d2 >= min * min || d2 === 0) continue;
    const d = Math.sqrt(d2), nx = dx / d, nz = dz / d;
    k.pos.x = o.x + nx * min;
    k.pos.z = o.z + nz * min;
    const fx = Math.sin(k.heading), fz = Math.cos(k.heading);
    const dot = fx * nx + fz * nz;
    const into = -dot * Math.sign(k.speed || 1);
    if (into <= 0) continue;
    k.bump = 0.25;
    if (into > 0.6 && k.speed > 4) k.speed = -Math.min(6, k.speed * 0.25);   // head-on: bounce back
    else k.speed *= 1 - 0.5 * into;
    // Every obstacle sits at the roadside, so turn the kart toward "forward and in toward
    // the middle of the road". That way nobody gets pinned against a pillar or a parked auto.
    const s = track.samples[k.idx], side = Math.sign(k.lateral || 1);
    const ex = s.tan.x - s.right.x * side * 0.7, ez = s.tan.z - s.right.z * side * 0.7;
    k.heading += wrapAngle(Math.atan2(ex, ez) - k.heading) * 0.3;
  }
}

function collideKarts() {
  const min = KART_RADIUS * 2;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, push = (min - d) / 2;
      a.pos.x -= nx * push; a.pos.z -= nz * push;
      b.pos.x += nx * push; b.pos.z += nz * push;
      if (Math.sin(a.heading) * nx + Math.cos(a.heading) * nz > 0.3) a.speed *= 0.93;
      if (-(Math.sin(b.heading) * nx + Math.cos(b.heading) * nz) > 0.3) b.speed *= 0.93;
      a.bump = b.bump = 0.2;
    }
  }
}

function checkPads(k) {
  const { N } = track;
  for (const pad of trackStuff.pads) {
    let di = Math.abs(k.idx - pad.idx);
    di = Math.min(di, N - di);
    if (di <= 2 && Math.abs(k.lateral - pad.lateral) < 2.5) {
      if (k.boost < 0.5 && k === player && !k.autopilot) sound.boost(1);
      k.boost = Math.max(k.boost, 1.0);
    }
  }
}

// ---------- camera ----------
const cam = { yaw: 0, desired: new THREE.Vector3(), orbit: 0 };
function followCamera(dt, snap = false) {
  const k = player;
  const a = snap ? 1 : 1 - Math.exp(-4 * dt);
  if (snap) cam.yaw = k.heading;
  cam.yaw += wrapAngle(k.heading - cam.yaw) * a;
  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
  cam.desired.set(k.pos.x - fx * 8.5, 3.8, k.pos.z - fz * 8.5);
  if (snap) camera.position.copy(cam.desired);
  else camera.position.lerp(cam.desired, 1 - Math.exp(-10 * dt));
  camera.lookAt(k.pos.x + fx * 5, 1.4, k.pos.z + fz * 5);
  const fov = 62 + Math.max(k.speed, 0) * 0.22 + (k.boost > 0 ? 6 : 0);
  camera.fov = snap ? fov : camera.fov + (fov - camera.fov) * (1 - Math.exp(-4 * dt));
  camera.updateProjectionMatrix();
  moveSun(k.pos);
}

function titleCamera(dt) {
  cam.orbit += dt * 0.12;
  const c = city.charminar;
  camera.position.set(c.x + Math.cos(cam.orbit) * 78, 26, c.z + Math.sin(cam.orbit) * 78);
  camera.lookAt(c.x, 24, c.z);
  if (camera.fov !== 60) { camera.fov = 60; camera.updateProjectionMatrix(); }
  moveSun(new THREE.Vector3(c.x, 0, c.z));
}

function moveSun(p) {
  sun.position.copy(p).add(SUN_OFFSET);
  sun.target.position.copy(p);
}

// ---------- main loop ----------
function update(dt, t) {
  city.update(t);
  trackStuff.update(dt);

  if (game.state === 'title') {
    titleCamera(dt);
    karts.forEach((k) => k.syncMesh(dt));
    return;
  }

  if (game.state === 'countdown') {
    game.countdown -= dt;
    const c = Math.ceil(game.countdown);
    if (c !== game.lastCount && c >= 1 && c <= 3) { hud.message(String(c), 800, 'count'); sound.beep(440); }
    game.lastCount = c;
    if (game.countdown <= 0) {
      game.state = 'race';
      hud.message('GO!', 900, 'go');
      sound.beep(880, 0.45);
    }
  }

  const racing = game.state === 'race';
  if (racing) game.raceTime += dt;

  for (const k of karts) {
    const ai = !k.isPlayer || k.autopilot;
    if (ai) {
      const gap = player.progress - k.progress;   // rubber-banding keeps the pack close
      k.topSpeedMul = k.isPlayer ? 0.95 : k.skill * THREE.MathUtils.clamp(1 + gap * 0.0008, 0.9, 1.08);
    }
    const input = !racing ? IDLE : ai ? aiInput(k, t) : playerInput();
    const prevLap = k.lap;
    const tier = k.update(dt, input, track);
    if (tier && k === player && !k.autopilot) sound.boost(tier);
    checkPads(k);
    collideObstacles(k);
    if (racing) onLapChange(k, prevLap);
  }
  collideKarts();
  karts.forEach((k) => k.syncMesh(dt));
  followCamera(dt);

  const order = standings();
  const s = track.samples[player.idx];
  const wrongWay = racing && !player.finished && player.speed > 3 &&
    Math.sin(player.heading) * s.tan.x + Math.cos(player.heading) * s.tan.z < -0.2;
  hud.update({ player, rank: order.indexOf(player) + 1, total: karts.length, raceTime: game.raceTime, wrongWay });
  hud.drawMinimap(karts);
  hud.setStreet(STREETS[s.street]);
  if (touch.enabled) touch.setDriftTier(player.driftTier, player.drifting !== 0);
  sound.setEngine(player.speed, player.boost > 0, !player.finished);

  if (game.playerDone) {
    game.resultsTimer += dt;
    game.resultsRefresh -= dt;
    if (game.resultsTimer > 1.5 && game.resultsRefresh <= 0) {
      hud.showResults(order, player);
      game.resultsRefresh = 0.3;
    }
  }
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const timer = new THREE.Timer();
timer.connect(document);
renderer.setAnimationLoop(() => {
  timer.update();
  const dt = Math.min(Math.max(timer.getDelta(), 0), 0.05);
  update(dt, timer.getElapsed());
  renderer.render(scene, camera);
});

// ?demo starts a race straight away with the player on autopilot (handy for testing).
if (new URLSearchParams(location.search).has('demo')) {
  startRace();
  player.autopilot = true;
  game.countdown = 0.01;
}

// Debug handles for the browser console. step(n) fast-forwards n frames of 1/60 s.
let simTime = 0;
const step = (n) => { for (let i = 0; i < n; i++) update(1 / 60, (simTime += 1 / 60)); };
Object.assign(window, { renderer, scene, camera, game, karts, step });
