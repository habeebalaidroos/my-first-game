// A kart: its look (boxes and cylinders) and its arcade handling.
import * as THREE from 'three';
import { nearestSample, wrapAngle, ROAD_HALF, WALL, KART_RADIUS } from './track.js';

export const BASE_MAX = 36;        // top speed on the road
const OFFROAD_MAX = 15;            // top speed on the pavement
const BOOST_EXTRA = 15;
const ACCEL = 22, BRAKE = 45, REVERSE_MAX = 10, DRAG = 7;
const DRIFT_BLUE = 0.8, DRIFT_ORANGE = 1.7;   // seconds of drifting for each mini-turbo

function box(w, h, d, color, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.55 }));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function nameTag(text, color) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.font = 'bold 30px "Trebuchet MS", sans-serif';
  const w = ctx.measureText(text).width + 28;
  ctx.fillStyle = 'rgba(15,45,46,0.75)';
  ctx.fillRect((256 - w) / 2, 10, w, 44);
  ctx.fillStyle = color;
  ctx.fillRect((256 - w) / 2, 50, w, 4);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
  s.scale.set(4.4, 1.1, 1);
  s.position.y = 3.7;
  return s;
}

export class Kart {
  constructor({ name, color, hat, skill = 1, player = false }) {
    this.name = name;
    this.color = color;
    this.isPlayer = player;
    this.skill = skill;
    this.pos = new THREE.Vector3();
    this.heading = 0;
    this.speed = 0;
    this.topSpeedMul = 1;
    this.idx = 0; this.lap = 0; this.progress = 0;
    this.lateral = 0; this.offroad = false;
    this.drifting = 0; this.driftTime = 0; this.boost = 0;
    this.finished = false; this.finishTime = 0; this.autopilot = false;
    this.laneBase = 0; this.phase = Math.random() * 10;
    this.hopY = 0; this.hopV = 0; this.bump = 0;
    this.visualYaw = 0; this.wheelSpin = 0; this.steerVis = 0; this.lastSteer = 0;
    this.buildMesh(color, hat, player ? null : name);
  }

  buildMesh(color, hat, tag) {
    const g = this.group = new THREE.Group();
    const body = this.body = new THREE.Group();
    g.add(body);
    body.add(box(2.0, 0.55, 3.0, color, 0, 0.65, 0));          // chassis
    body.add(box(1.7, 0.4, 0.9, color, 0, 0.55, 1.75));        // nose
    body.add(box(2.2, 0.25, 0.5, '#222', 0, 0.5, 2.2));        // bumper
    body.add(box(1.3, 1.0, 0.3, '#2b2b2b', 0, 1.3, -0.95));    // seat back
    body.add(box(2.2, 0.15, 0.6, color, 0, 1.3, -1.6));        // spoiler
    body.add(box(0.15, 0.5, 0.15, '#222', -0.8, 1.05, -1.6));
    body.add(box(0.15, 0.5, 0.15, '#222', 0.8, 1.05, -1.6));
    body.add(box(0.9, 0.12, 0.12, '#222', 0, 1.35, 0.7));      // steering wheel
    // driver in a white kurta, with a cap
    body.add(box(0.95, 0.9, 0.7, '#f5f0e6', 0, 1.45, -0.45));
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12),
      new THREE.MeshStandardMaterial({ color: '#b07a52', roughness: 0.7 }));
    head.position.set(0, 2.2, -0.4);
    head.castShadow = true;
    body.add(head);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.42, 16),
      new THREE.MeshStandardMaterial({ color: hat, roughness: 0.6 }));
    cap.position.set(0, 2.55, -0.4);
    cap.castShadow = true;
    body.add(cap);

    const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.42, 14);
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#1b1b1b', roughness: 0.9 });
    const hubMat = new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.4, metalness: 0.6 });
    this.wheels = [];
    this.frontPivots = [];
    for (const [x, z, front] of [[-1.15, 1.05, true], [1.15, 1.05, true], [-1.15, -1.05, false], [1.15, -1.05, false]]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.48, z);
      body.add(pivot);
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.rotation.z = Math.PI / 2;
      w.castShadow = true;
      const hub = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.44, 0.2), hubMat);
      w.add(hub);
      pivot.add(w);
      this.wheels.push(w);
      if (front) this.frontPivots.push(pivot);
    }

    // drift sparks and boost flame
    this.sparkMat = new THREE.MeshBasicMaterial({ color: '#fff3b0' });
    this.sparks = [-1.15, 1.15].map((x) => {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), this.sparkMat);
      s.position.set(x, 0.25, -1.6);
      s.visible = false;
      body.add(s);
      return s;
    });
    this.flame = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.6, 10),
      new THREE.MeshBasicMaterial({ color: '#ffa53a', transparent: true, opacity: 0.85 }));
    this.flame.rotation.x = -Math.PI / 2;
    this.flame.position.set(0, 0.75, -2.2);
    this.flame.visible = false;
    body.add(this.flame);

    if (tag) g.add(nameTag(tag, color));
  }

  reset(pos, heading, track) {
    this.pos.copy(pos);
    this.heading = heading;
    this.speed = 0;
    this.drifting = 0; this.driftTime = 0; this.boost = 0;
    this.lap = 0; this.finished = false; this.finishTime = 0; this.autopilot = false;
    this.idx = nearestSample(track, this.pos);
    this.progress = this.idx;
    this.offroad = false; this.lateral = 0;
    this.visualYaw = 0; this.hopY = 0; this.hopV = 0; this.bump = 0;
  }

  // input: { throttle: -1..1, steer: -1..1 (+1 = right), drift: bool }
  // Returns 1 or 2 when a mini-turbo fires (for sound), otherwise 0.
  update(dt, input, track) {
    const { N } = track;
    this.lastSteer = input.steer;
    const maxSpeed = (this.offroad ? OFFROAD_MAX : BASE_MAX * this.topSpeedMul) + (this.boost > 0 ? BOOST_EXTRA : 0);

    // --- speed ---
    if (input.throttle > 0) {
      if (this.speed < maxSpeed) this.speed = Math.min(maxSpeed, this.speed + ACCEL * input.throttle * dt);
    } else if (input.throttle < 0) {
      this.speed -= (this.speed > 0 ? BRAKE : ACCEL * 0.6) * -input.throttle * dt;
      this.speed = Math.max(this.speed, -REVERSE_MAX);
    } else {
      this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), DRAG * dt);
    }
    if (this.speed > maxSpeed) this.speed = Math.max(maxSpeed, this.speed - 25 * dt);
    if (this.boost > 0) {
      this.boost -= dt;
      this.speed = Math.min(this.speed + 60 * dt, maxSpeed);
    }

    // --- drifting ---
    let tier = 0;
    if (input.drift && !this.drifting && Math.abs(input.steer) > 0.3 && this.speed > 14) {
      this.drifting = Math.sign(input.steer);
      this.driftTime = 0;
      this.hopV = 4.5;
    }
    if (this.drifting && (!input.drift || this.speed < 9)) tier = this.endDrift();

    // --- steering ---
    const grip = THREE.MathUtils.clamp(this.speed / 8, -1, 1);
    let turn;
    if (this.drifting) {
      if (!this.offroad) this.driftTime += dt;
      // steering into the drift tightens it, steering out widens it
      turn = this.drifting * (1.25 + 0.7 * input.steer * this.drifting);
    } else {
      turn = input.steer * (2.0 - 0.6 * Math.min(this.speed / BASE_MAX, 1));
    }
    this.heading -= turn * grip * dt;

    // --- move ---
    this.pos.x += Math.sin(this.heading) * this.speed * dt;
    this.pos.z += Math.cos(this.heading) * this.speed * dt;

    // --- stay on the street ---
    const prev = this.idx;
    this.idx = nearestSample(track, this.pos, this.idx);
    const s = track.samples[this.idx];
    this.lateral = (this.pos.x - s.p.x) * s.right.x + (this.pos.z - s.p.z) * s.right.z;
    this.offroad = Math.abs(this.lateral) > ROAD_HALF + 0.6;
    const limit = WALL - KART_RADIUS;
    if (Math.abs(this.lateral) > limit) {
      const sgn = Math.sign(this.lateral);
      const excess = Math.abs(this.lateral) - limit;
      this.pos.x -= s.right.x * excess * sgn;
      this.pos.z -= s.right.z * excess * sgn;
      this.lateral = limit * sgn;
      const into = Math.abs((Math.sin(this.heading) * s.right.x + Math.cos(this.heading) * s.right.z));
      this.speed *= 1 - Math.min(0.5, into * 0.6);
      if (this.speed > 0) this.heading += wrapAngle(s.heading - this.heading) * 0.15;
      if (into > 0.3) this.bump = 0.25;
    }

    // --- laps ---
    if (prev > N * 0.75 && this.idx < N * 0.25) this.lap++;
    else if (prev < N * 0.25 && this.idx > N * 0.75) this.lap--;
    this.progress = this.lap * N + this.idx;

    return tier;
  }

  endDrift() {
    let tier = 0;
    if (this.driftTime > DRIFT_ORANGE) { this.boost = Math.max(this.boost, 1.3); tier = 2; }
    else if (this.driftTime > DRIFT_BLUE) { this.boost = Math.max(this.boost, 0.6); tier = 1; }
    this.drifting = 0;
    this.driftTime = 0;
    return tier;
  }

  get driftTier() {
    if (!this.drifting) return 0;
    return this.driftTime > DRIFT_ORANGE ? 2 : this.driftTime > DRIFT_BLUE ? 1 : 0;
  }

  syncMesh(dt) {
    this.group.position.set(this.pos.x, 0, this.pos.z);
    this.group.rotation.y = this.heading;

    this.hopY += this.hopV * dt;
    this.hopV -= 30 * dt;
    if (this.hopY < 0) { this.hopY = 0; this.hopV = 0; }
    this.bump = Math.max(0, this.bump - dt);

    const k = 1 - Math.exp(-10 * dt);
    this.visualYaw += (-this.drifting * 0.42 - this.visualYaw) * k;
    this.body.rotation.y = this.visualYaw;
    this.body.position.y = this.hopY + (this.bump > 0 ? Math.sin(this.bump * 80) * 0.08 : 0);
    this.body.rotation.z = -this.steerVis * 0.12;   // lean out of the turn

    this.wheelSpin += (this.speed * dt) / 0.48;
    for (const w of this.wheels) w.rotation.x = this.wheelSpin;
    this.steerVis += (this.lastSteer * 0.45 - this.steerVis) * (1 - Math.exp(-12 * dt));
    for (const p of this.frontPivots) p.rotation.y = -this.steerVis;

    const sparking = this.drifting !== 0 && this.speed > 9;
    const tier = this.driftTier;
    this.sparkMat.color.set(tier === 2 ? '#ff8c1a' : tier === 1 ? '#3fa9ff' : '#fff3b0');
    for (const s of this.sparks) {
      s.visible = sparking;
      s.scale.setScalar((0.6 + Math.random() * 0.6) * (1 + tier * 0.3));
    }
    this.flame.visible = this.boost > 0;
    if (this.flame.visible) this.flame.scale.set(1, 0.7 + Math.random() * 0.6, 1);
  }
}
