// Strecke: Züge, Hindernisse, Münzen, Power-ups + prozeduraler Generator.
import * as THREE from 'three';
import { mulberry32, pick, range, irange, weighted, clamp } from './util.js';
import { trainSideTexture, trainFrontTexture, stripeTexture, signTexture, finishTexture, giftTexture } from './textures.js';
import { mat } from './character.js';

export const LANE_W = 2.6;
export const LANES = [-LANE_W, 0, LANE_W];
export const TRAIN_H = 3.4;
export const TRAIN_W = 2.3;
export const CAR_LEN = 12;
export const RAMP_LEN = 7.5;
export const JET_Y = 8;
export const MOVING_SPEED = 11;
const ACTIVATE_DIST = 150;
export const GEN_AHEAD = 230;

export function speedAt(s, mode) {
  if (mode === 'race') return 19 + 10 * (1 - Math.exp(-s / 1500));
  return 15.5 + 19 * (1 - Math.exp(-s / 4200));
}

// ---------- Modelle ----------
const geo = {};
function g(key, make) { return geo[key] || (geo[key] = make()); }

function rampGeometry() {
  return g('ramp', () => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(RAMP_LEN, 0);
    shape.lineTo(RAMP_LEN, TRAIN_H);
    shape.lineTo(RAMP_LEN - 0.3, TRAIN_H);
    shape.closePath();
    const gg = new THREE.ExtrudeGeometry(shape, { depth: TRAIN_W - 0.2, bevelEnabled: false });
    gg.translate(0, 0, -(TRAIN_W - 0.2) / 2);
    gg.rotateY(Math.PI / 2);
    // jetzt: x = Breite, z läuft von 0 (Rampenfuß) bis -RAMP_LEN (oben)
    return gg;
  });
}

const trainMatCache = new Map();
function buildTrain(len, colors, ramp, seed, moving, theme) {
  const grp = new THREE.Group();
  const bodyH = TRAIN_H - 0.55;
  const key = `${colors.join()}|${seed % 4}|${len}|${moving}`;
  let mats = trainMatCache.get(key);
  if (!mats) {
    const sideTex = trainSideTexture(colors, seed % 4).clone();
    sideTex.wrapS = THREE.RepeatWrapping;
    sideTex.repeat.set(len / CAR_LEN, 1);
    sideTex.needsUpdate = true;
    mats = {
      side: new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.45, metalness: 0.25 }),
      front: new THREE.MeshStandardMaterial({ map: trainFrontTexture(colors), roughness: 0.4, metalness: 0.2, emissive: moving ? 0x332200 : 0x000000 }),
    };
    trainMatCache.set(key, mats);
  }
  const sideM = mats.side, frontM = mats.front;
  const roofM = mat(0xb9c0c8, { roughness: 0.5, metalness: 0.5 });
  const body = new THREE.Mesh(g('trainBox' + len, () => new THREE.BoxGeometry(TRAIN_W, bodyH, len)), [sideM, sideM, roofM, roofM, frontM, frontM]);
  body.position.set(0, 0.55 + bodyH / 2, -len / 2);
  body.castShadow = true; body.receiveShadow = true;
  grp.add(body);
  // gewölbtes Dach
  const roof = new THREE.Mesh(g('trainRoof' + len, () => {
    const c = new THREE.CylinderGeometry(1, 1, len, 18, 1, false, -Math.PI / 2, Math.PI);
    c.rotateX(-Math.PI / 2);
    return c;
  }), roofM);
  roof.scale.set(TRAIN_W / 2 - 0.02, 0.2, 1);
  roof.position.set(0, TRAIN_H - 0.15, -len / 2);
  grp.add(roof);
  // Dach-Klimaanlagen
  const cars = Math.round(len / CAR_LEN);
  for (let i = 0; i < cars; i++) {
    const ac = new THREE.Mesh(g('ac', () => new THREE.BoxGeometry(1.1, 0.22, 2.2)), mat(0x8a939c, { roughness: 0.6, metalness: 0.4 }));
    ac.position.set(0, TRAIN_H + 0.1, -i * CAR_LEN - CAR_LEN / 2);
    ac.castShadow = true;
    grp.add(ac);
    // Wagenkupplung (dunkle Fuge)
    if (i > 0) {
      const gap = new THREE.Mesh(g('gap', () => new THREE.BoxGeometry(TRAIN_W + 0.02, bodyH - 0.2, 0.25)), mat(0x222222));
      gap.position.set(0, 0.55 + bodyH / 2, -i * CAR_LEN);
      grp.add(gap);
    }
    // Drehgestelle
    for (const zz of [1.8, CAR_LEN - 1.8]) {
      const bogie = new THREE.Mesh(g('bogie', () => new THREE.BoxGeometry(TRAIN_W - 0.5, 0.42, 2.4)), mat(0x2a2a2a, { roughness: 0.8 }));
      bogie.position.set(0, 0.3, -i * CAR_LEN - zz);
      grp.add(bogie);
      for (const dz of [-0.7, 0.7]) for (const dx of [-0.82, 0.82]) {
        const w = new THREE.Mesh(g('wheel', () => new THREE.CylinderGeometry(0.33, 0.33, 0.14, 16)), mat(0x555555, { metalness: 0.7, roughness: 0.4 }));
        w.rotation.z = Math.PI / 2;
        w.position.set(dx, 0.33, -i * CAR_LEN - zz + dz);
        grp.add(w);
      }
    }
  }
  // Scheinwerfer
  const lightM = mat(0xfff3c4, { emissive: 0xfff0b0, emissiveIntensity: moving ? 3 : 0.6 });
  for (const sx of [-0.75, 0.75]) {
    const l = new THREE.Mesh(g('hl', () => new THREE.SphereGeometry(0.14, 12, 8)), lightM);
    l.position.set(sx, 1.15, 0.02);
    grp.add(l);
  }
  if (moving) {
    const glowM = trainMatCache.get('glow') || trainMatCache.set('glow', new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })).get('glow');
    const glow = new THREE.Mesh(g('glow', () => new THREE.PlaneGeometry(3.2, 1.6)), glowM);
    glow.position.set(0, 1.15, 0.1);
    grp.add(glow);
  }
  // Theme-Deko auf dem Zug
  if (theme.deco === 'christmas') {
    const colorsL = [0xff3b3b, 0x3bff6b, 0xffd23b, 0x3bb8ff];
    for (let z = 0.5; z < len; z += 1.2) {
      for (const sx of [-1, 1]) {
        const b = new THREE.Mesh(g('bulb', () => new THREE.SphereGeometry(0.07, 8, 6)), mat(colorsL[Math.floor(z) % 4], { emissive: colorsL[Math.floor(z) % 4], emissiveIntensity: 2 }));
        b.position.set(sx * (TRAIN_W / 2 + 0.02), TRAIN_H - 0.15, -z);
        grp.add(b);
      }
    }
    const wreath = new THREE.Mesh(g('wreath', () => new THREE.TorusGeometry(0.35, 0.1, 8, 18)), mat(0x1b5e20));
    wreath.position.set(0, 2.5, 0.05);
    grp.add(wreath);
  } else if (theme.deco === 'halloween') {
    const p = new THREE.Mesh(g('pumpkinSmall', () => new THREE.SphereGeometry(0.35, 14, 10)), mat(0xff7a1a, { emissive: 0x7a2a00, emissiveIntensity: 0.6 }));
    p.scale.y = 0.8;
    p.position.set(0.5, TRAIN_H + 0.3, -CAR_LEN * 0.7);
    grp.add(p);
  }
  if (ramp) {
    const rampM = trainMatCache.get('ramp') || trainMatCache.set('ramp', new THREE.MeshStandardMaterial({ map: stripeTexture('#ffcc00', '#2a2a2a'), roughness: 0.6, metalness: 0.3 })).get('ramp');
    const rm = new THREE.Mesh(rampGeometry(), rampM);
    rm.position.set(0, 0, RAMP_LEN);
    rm.castShadow = true; rm.receiveShadow = true;
    grp.add(rm);
  }
  grp.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return grp;
}

const sMat = new Map();
function cm(key, make) { if (!sMat.has(key)) sMat.set(key, make()); return sMat.get(key); }
function buildLowBarrier(theme) {
  const grp = new THREE.Group();
  const board = new THREE.Mesh(g('lowBoard', () => new THREE.BoxGeometry(2.2, 0.38, 0.12)), cm('stripeRed', () => new THREE.MeshStandardMaterial({ map: stripeTexture('#e8262b', '#ffffff'), roughness: 0.5 })));
  board.position.y = 0.72;
  grp.add(board);
  const board2 = board.clone();
  board2.position.y = 0.3;
  board2.scale.y = 0.5;
  grp.add(board2);
  const legM = mat(0x333333, { metalness: 0.6, roughness: 0.4 });
  for (const sx of [-0.95, 0.95]) {
    for (const dz of [-0.25, 0.25]) {
      const leg = new THREE.Mesh(g('lowLeg', () => new THREE.BoxGeometry(0.08, 1.0, 0.08)), legM);
      leg.position.set(sx, 0.48, dz * 0.6);
      leg.rotation.x = dz > 0 ? -0.35 : 0.35;
      grp.add(leg);
    }
    const lamp = new THREE.Mesh(g('blink', () => new THREE.SphereGeometry(0.09, 10, 8)), mat(0xffa000, { emissive: 0xff8000, emissiveIntensity: 2 }));
    lamp.position.set(sx, 1.0, 0);
    grp.add(lamp);
  }
  if (theme.deco === 'halloween') {
    const p = new THREE.Mesh(g('pumpkinSmall', () => new THREE.SphereGeometry(0.35, 14, 10)), mat(0xff7a1a, { emissive: 0x7a2a00, emissiveIntensity: 0.6 }));
    p.scale.set(0.7, 0.55, 0.7);
    p.position.set(0.3, 1.05, 0);
    grp.add(p);
  } else if (theme.deco === 'christmas') {
    const gift = new THREE.Mesh(g('giftS', () => new THREE.BoxGeometry(0.35, 0.3, 0.35)), cm('giftS', () => new THREE.MeshStandardMaterial({ map: giftTexture('#1e88e5', '#ffd600') })));
    gift.position.set(-0.4, 1.06, 0);
    grp.add(gift);
  } else if (theme.deco === 'easter') {
    const e = new THREE.Mesh(g('eggS', () => new THREE.SphereGeometry(0.2, 14, 10)), mat(0xff9ec7));
    e.scale.y = 1.3;
    e.position.set(0.4, 1.12, 0);
    grp.add(e);
  }
  grp.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return grp;
}

function buildHighBarrier() {
  const grp = new THREE.Group();
  const postM = mat(0x444444, { metalness: 0.6, roughness: 0.4 });
  for (const sx of [-1.12, 1.12]) {
    const post = new THREE.Mesh(g('hiPost', () => new THREE.BoxGeometry(0.14, 2.9, 0.14)), postM);
    post.position.set(sx, 1.45, 0);
    grp.add(post);
  }
  const sign = new THREE.Mesh(g('hiSign', () => new THREE.BoxGeometry(2.3, 0.9, 0.1)), cm('hiSign', () => [mat(0x333333), mat(0x333333), mat(0x333333), mat(0x333333), new THREE.MeshStandardMaterial({ map: signTexture('ROLLEN!', '#ffcc00') }), mat(0x333333)]));
  sign.position.y = 2.15;
  grp.add(sign);
  const bar = new THREE.Mesh(g('hiBar', () => new THREE.BoxGeometry(2.3, 0.22, 0.12)), cm('stripeRed', () => new THREE.MeshStandardMaterial({ map: stripeTexture('#e8262b', '#ffffff'), roughness: 0.5 })));
  bar.position.y = 1.55;
  grp.add(bar);
  grp.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return grp;
}

function buildWall(theme) {
  const grp = new THREE.Group();
  const w = new THREE.Mesh(g('wall', () => new THREE.BoxGeometry(2.35, 2.5, 0.35)), cm('wallM', () => [mat(0x555555), mat(0x555555), mat(0x666666), mat(0x666666), new THREE.MeshStandardMaterial({ map: stripeTexture('#ff6d00', '#222222') }), mat(0x555555)]));
  w.position.y = 1.25;
  grp.add(w);
  const sign = new THREE.Mesh(g('wallSign', () => new THREE.PlaneGeometry(1.4, 0.55)), cm('wallSign', () => new THREE.MeshStandardMaterial({ map: signTexture('STOP', '#d50000', '#ffffff') })));
  sign.position.set(0, 1.6, 0.18);
  grp.add(sign);
  for (const sx of [-0.9, 0.9]) {
    const lamp = new THREE.Mesh(g('blinkW', () => new THREE.SphereGeometry(0.12, 10, 8)), mat(0xff1a1a, { emissive: 0xff0000, emissiveIntensity: 2.5 }));
    lamp.position.set(sx, 2.6, 0);
    grp.add(lamp);
  }
  if (theme.snowy) {
    const snow = new THREE.Mesh(g('wallSnow', () => new THREE.BoxGeometry(2.4, 0.12, 0.42)), mat(0xffffff));
    snow.position.y = 2.53;
    grp.add(snow);
  }
  grp.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return grp;
}

function buildFinish() {
  const grp = new THREE.Group();
  const tex = finishTexture();
  for (const sx of [-4.6, 4.6]) {
    const p = new THREE.Mesh(g('finPost', () => new THREE.CylinderGeometry(0.25, 0.25, 6.5, 12)), mat(0xffffff, { metalness: 0.3 }));
    p.position.set(sx, 3.25, 0);
    grp.add(p);
  }
  const banner = new THREE.Mesh(g('finBanner', () => new THREE.BoxGeometry(9.6, 1.6, 0.15)), new THREE.MeshStandardMaterial({ map: tex, emissive: 0x222222 }));
  banner.position.y = 6;
  grp.add(banner);
  const floor = new THREE.Mesh(g('finFloor', () => new THREE.PlaneGeometry(9, 1.2)), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.03;
  grp.add(floor);
  return grp;
}

// ---------- Power-up-Modelle ----------
export function buildPowerup(kind) {
  const grp = new THREE.Group();
  const inner = new THREE.Group();
  grp.add(inner);
  if (kind === 'magnet') {
    const u = new THREE.Mesh(g('magU', () => new THREE.TorusGeometry(0.32, 0.12, 10, 20, Math.PI)), mat(0xe53935, { roughness: 0.35 }));
    u.rotation.z = Math.PI;
    inner.add(u);
    for (const sx of [-0.32, 0.32]) {
      const t = new THREE.Mesh(g('magT', () => new THREE.CylinderGeometry(0.125, 0.125, 0.2, 12)), mat(0xeeeeee, { metalness: 0.9, roughness: 0.2 }));
      t.position.set(sx, 0.08, 0);
      inner.add(t);
    }
  } else if (kind === 'shoes') {
    const s = new THREE.Mesh(g('shoeP', () => new THREE.BoxGeometry(0.32, 0.3, 0.6)), mat(0x39ff14, { emissive: 0x22aa00, emissiveIntensity: 0.6, roughness: 0.4 }));
    inner.add(s);
    const sole = new THREE.Mesh(g('soleP', () => new THREE.BoxGeometry(0.36, 0.16, 0.66)), mat(0xffffff));
    sole.position.y = -0.2;
    inner.add(sole);
    for (const sx of [-1, 1]) {
      const wing = new THREE.Mesh(g('wing', () => new THREE.ConeGeometry(0.15, 0.5, 4)), mat(0xffffff, { roughness: 0.3 }));
      wing.position.set(sx * 0.25, 0.15, 0.1);
      wing.rotation.set(0.8, 0, sx * 1.2);
      inner.add(wing);
    }
  } else if (kind === 'multi') {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = '#ff2fd0'; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill();
    x.fillStyle = '#fff'; x.font = '900 64px Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('2x', 64, 68);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const d = new THREE.Mesh(g('multiD', () => new THREE.CylinderGeometry(0.45, 0.45, 0.12, 24)), [mat(0xff2fd0), new THREE.MeshStandardMaterial({ map: t, emissive: 0x550044 }), new THREE.MeshStandardMaterial({ map: t, emissive: 0x550044 })]);
    d.rotation.x = Math.PI / 2;
    inner.add(d);
  } else if (kind === 'jetpack') {
    for (const sx of [-0.18, 0.18]) {
      const t = new THREE.Mesh(g('jetT', () => new THREE.CylinderGeometry(0.15, 0.15, 0.6, 14)), mat(0xc0c0c0, { metalness: 0.9, roughness: 0.25 }));
      t.position.x = sx;
      inner.add(t);
      const cap = new THREE.Mesh(g('jetC', () => new THREE.ConeGeometry(0.15, 0.22, 14)), mat(0xe53935));
      cap.position.set(sx, 0.41, 0);
      inner.add(cap);
      const fl = new THREE.Mesh(g('jetF', () => new THREE.ConeGeometry(0.11, 0.3, 10)), mat(0xff9100, { emissive: 0xff6d00, emissiveIntensity: 2 }));
      fl.position.set(sx, -0.45, 0);
      fl.rotation.x = Math.PI;
      inner.add(fl);
    }
  }
  const ring = new THREE.Mesh(g('pring', () => new THREE.TorusGeometry(0.62, 0.035, 8, 32)), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }));
  grp.add(ring);
  const halo = new THREE.Mesh(g('phalo', () => new THREE.CircleGeometry(0.6, 24)), new THREE.MeshBasicMaterial({ color: { magnet: 0xff5252, shoes: 0x69f0ae, multi: 0xff4fd8, jetpack: 0xffab40 }[kind], transparent: true, opacity: 0.28, depthWrite: false }));
  grp.add(halo);
  grp.userData.inner = inner;
  grp.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return grp;
}

// ---------- Strecke ----------
export class Track {
  constructor(scene, theme, seed, mode, opts = {}) {
    this.scene = scene;
    this.theme = theme;
    this.mode = mode;
    this.rng = mulberry32(seed);
    this.seed = seed;
    this.objs = [];
    this.coins = [];
    this.powerups = [];
    this.group = new THREE.Group();
    scene.add(this.group);
    this.genS = 70;
    this.blocked = [-100, -100, -100];
    this.raceLen = opts.raceLen || 0;
    this.finishPlaced = false;
    this.trainSeed = 0;

    // Münzen als InstancedMesh
    const coinGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.08, 22);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({ color: 0xffd23a, metalness: 0.35, roughness: 0.3, emissive: 0xc88a00, emissiveIntensity: 0.55 });
    this.coinMesh = new THREE.InstancedMesh(coinGeo, coinMat, 700);
    this.coinMesh.castShadow = true;
    this.coinMesh.frustumCulled = false;
    this.coinMesh.count = 0;
    this.group.add(this.coinMesh);
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._v = new THREE.Vector3();
    this._sc = new THREE.Vector3(1, 1, 1);

    // Startbereich: ein paar Münzen
    for (let s = 25; s < 60; s += 2.4) this.addCoin(1, s, 0.75);
  }

  dispose() {
    this.scene.remove(this.group);
    for (const o of this.objs) if (o.mesh) this.group.remove(o.mesh);
    this.coinMesh.geometry.dispose();
    this.coinMesh.dispose();
  }

  addCoin(lane, s, y) {
    this.coins.push({ lane, x: LANES[lane], s, y, alive: true, fly: false });
  }

  addObj(o) {
    this.objs.push(o);
    if (o.mesh) this.group.add(o.mesh);
    return o;
  }

  speedAt(s) { return speedAt(s, this.mode); }

  laneFree(l, s, margin) {
    return this.blocked[l] + margin < s;
  }

  generate(playerS) {
    while (this.genS < playerS + GEN_AHEAD) this.genRow();
  }

  genRow() {
    const r = this.rng;
    const s = this.genS;
    if (this.raceLen && s > this.raceLen + 40) { this.genS += 50; return; }
    if (this.raceLen && !this.finishPlaced && s > this.raceLen - 30) {
      this.finishPlaced = true;
      const m = buildFinish();
      this.addObj({ type: 'finish', lane: -1, s0: this.raceLen, s1: this.raceLen + 1, mesh: m });
      // Ziel freihalten
      this.genS = this.raceLen + 60;
      return;
    }
    const v = this.speedAt(s);
    const diff = this.mode === 'race' ? clamp(0.35 + s / 4000, 0, 0.8) : clamp(s / 7000, 0, 1);
    const margin = 9 + v * 0.42;
    let free = [0, 1, 2].filter((l) => this.laneFree(l, s, margin));
    if (free.length === 0) {
      this.genS = Math.min(...this.blocked) + margin + 1;
      return;
    }
    const gap = range(r, 1, 1.25) * (34 - 15 * diff) * (v / 22);

    const pattern = weighted(r, [
      ['trains', free.length >= 2 ? 3.2 : 0],
      ['barriers', 3],
      ['moving', free.length >= 2 ? 0.6 + 1.6 * diff : 0],
      ['walls', free.length >= 2 ? 0.6 + 1.4 * diff : 0],
      ['coins', 1.2 - diff * 0.8],
    ]);

    const rowLanes = new Set(); // Spuren, in denen in dieser Reihe etwas steht
    if (pattern === 'trains') {
      const k = Math.min(free.length - 1, r() < 0.45 + diff * 0.3 ? 2 : 1);
      const lanes = shuffle(r, free.slice()).slice(0, k);
      for (const l of lanes) {
        const cars = irange(r, 1, diff > 0.4 ? 3 : 2);
        const len = cars * CAR_LEN;
        const ramp = r() < 0.38;
        const sStart = s + (ramp ? RAMP_LEN : 0) + range(r, 0, 4);
        this.addTrain(l, sStart, len, ramp, false);
        this.blocked[l] = sStart + len;
        rowLanes.add(l);
        if (ramp) {
          // Münzen die Rampe hoch und übers Dach
          for (let cs = sStart - RAMP_LEN + 1; cs < sStart + len - 1; cs += 2.4) {
            const h = cs < sStart ? TRAIN_H * (cs - (sStart - RAMP_LEN)) / RAMP_LEN : TRAIN_H;
            this.addCoin(l, cs, h + 0.75);
          }
        } else if (r() < 0.3) {
          for (let cs = sStart + 2; cs < sStart + len - 2; cs += 2.4) this.addCoin(l, cs, TRAIN_H + 0.75);
        }
        if (!ramp && r() < 0.12) this.addPowerup(pick(r, ['magnet', 'multi', 'jetpack']), l, sStart + len * 0.5, TRAIN_H + 0.9);
      }
    } else if (pattern === 'moving') {
      const l = pick(r, free);
      const k = MOVING_SPEED / v;
      const len = irange(r, 1, 2) * CAR_LEN;
      // Treffpunkt = s. Startposition so, dass er bei Aktivierung genau hier ankommt.
      const sInit = s + (k * ACTIVATE_DIST) / (1 + k);
      this.addTrain(l, sInit, len, false, true);
      this.blocked[l] = sInit + len + 4;
      rowLanes.add(l);
      // Warn-Münzen in einer anderen Spur
      const other = free.filter((x) => x !== l);
      const ol = pick(r, other);
      for (let cs = s - 6; cs < s + 12; cs += 2.4) this.addCoin(ol, cs, 0.75);
    } else if (pattern === 'walls') {
      const nWalls = Math.min(free.length - 1, r() < 0.5 ? 2 : 1);
      const lanes = shuffle(r, free.slice());
      for (let i = 0; i < lanes.length; i++) {
        const l = lanes[i];
        if (i < nWalls) this.addObj({ type: 'wall', lane: l, s0: s - 0.2, s1: s + 0.2, mesh: buildWall(this.theme) });
        else if (r() < 0.5) this.addBarrier(l, s, r() < 0.5 ? 'low' : 'high');
        rowLanes.add(l);
      }
    } else if (pattern === 'barriers') {
      const count = r() < 0.3 + diff * 0.5 ? free.length : Math.max(1, free.length - 1);
      const lanes = shuffle(r, free.slice()).slice(0, count);
      const same = r() < 0.4;
      const kindAll = r() < 0.55 ? 'low' : 'high';
      for (const l of lanes) {
        this.addBarrier(l, s, same ? kindAll : r() < 0.55 ? 'low' : 'high');
        rowLanes.add(l);
      }
    }

    // Münzen / Power-ups zwischen den Reihen
    if (r() < 0.75) {
      const cands = [0, 1, 2].filter((l) => this.blocked[l] < s + 3);
      if (cands.length) {
        const l = pick(r, cands);
        const a = s + 5, b = s + gap - 6;
        if (r() < 0.07 + 0.02 * (this.mode === 'race' ? 1 : 0)) {
          this.addPowerup(weighted(r, [['magnet', 3], ['shoes', 3], ['multi', 2], ['jetpack', 1.2]]), l, (a + b) / 2, 1.1);
        } else if (b > a) {
          // gerade Linie oder Schlange über zwei Spuren
          if (r() < 0.25) {
            const l2 = clamp(l + (r() < 0.5 ? -1 : 1), 0, 2);
            if (this.blocked[l2] < s + 3) {
              let i = 0;
              for (let cs = a; cs < b; cs += 2.4, i++) {
                const t = clamp((cs - a) / Math.max(1, b - a), 0, 1);
                const x = LANES[l] + (LANES[l2] - LANES[l]) * (0.5 - 0.5 * Math.cos(t * Math.PI));
                this.coins.push({ lane: l, x, s: cs, y: 0.75, alive: true, fly: false });
              }
            }
          } else for (let cs = a; cs < b; cs += 2.4) this.addCoin(l, cs, 0.75);
        }
      }
    }
    this.genS = s + Math.max(gap, 14);
  }

  addBarrier(l, s, kind) {
    if (kind === 'low') {
      this.addObj({ type: 'low', lane: l, s0: s - 0.18, s1: s + 0.18, mesh: buildLowBarrier(this.theme) });
      // Sprungbogen-Münzen
      for (let i = -2; i <= 2; i++) this.addCoin(l, s + i * 1.8, 0.75 + 1.25 * Math.cos((i / 2.6) * Math.PI / 2));
    } else {
      this.addObj({ type: 'high', lane: l, s0: s - 0.12, s1: s + 0.12, mesh: buildHighBarrier() });
      for (let i = -2; i <= 2; i++) this.addCoin(l, s + i * 1.8, 0.55);
    }
  }

  addTrain(l, sStart, len, ramp, moving) {
    const colors = pick(this.rng, this.theme.trains);
    const mesh = buildTrain(len, colors, ramp, this.trainSeed++, moving, this.theme);
    return this.addObj({ type: 'train', lane: l, s0: sStart, s1: sStart + len, len, ramp, moving, active: false, prevS0: sStart, mesh });
  }

  addPowerup(kind, lane, s, y) {
    const mesh = buildPowerup(kind);
    this.group.add(mesh);
    this.powerups.push({ kind, lane, s, y, mesh, alive: true });
  }

  // Bodenhöhe/Kollision: Liefert Höhe der Oberfläche unter (x, s) in der Spur.
  surfaceAt(x, s) {
    let h = 0;
    for (const o of this.objs) {
      if (o.type !== 'train') continue;
      if (Math.abs(LANES[o.lane] - x) > TRAIN_W / 2) continue;
      if (s >= o.s0 && s <= o.s1) h = Math.max(h, TRAIN_H);
      else if (o.ramp && s >= o.s0 - RAMP_LEN && s < o.s0) h = Math.max(h, TRAIN_H * (s - (o.s0 - RAMP_LEN)) / RAMP_LEN);
    }
    return h;
  }

  update(dt, playerS) {
    // Bewegte Züge
    for (const o of this.objs) {
      o.prevS0 = o.s0;
      if (o.type === 'train' && o.moving) {
        if (!o.active && playerS >= o.s0 - ACTIVATE_DIST) o.active = true;
        if (o.active) {
          o.s0 -= MOVING_SPEED * dt;
          o.s1 = o.s0 + o.len;
        }
      }
    }
    // Aufräumen
    for (let i = this.objs.length - 1; i >= 0; i--) {
      const o = this.objs[i];
      if (o.s1 < playerS - 20) {
        if (o.mesh) this.group.remove(o.mesh);
        this.objs.splice(i, 1);
      }
    }
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const p = this.powerups[i];
      if (!p.alive || p.s < playerS - 10) {
        this.group.remove(p.mesh);
        this.powerups.splice(i, 1);
      }
    }
    if (this.coins.length > 0 && (this.coins[0].s < playerS - 10 || !this.coins[0].alive)) {
      this.coins = this.coins.filter((c) => c.alive && c.s > playerS - 10);
    }
  }

  render(playerS, time) {
    for (const o of this.objs) {
      if (!o.mesh) continue;
      const vis = o.s0 - playerS < GEN_AHEAD + 20;
      o.mesh.visible = vis;
      if (o.type === 'finish') o.mesh.position.set(0, 0, -(o.s0 - playerS));
      else o.mesh.position.set(LANES[o.lane], 0, -(o.s0 - playerS));
    }
    for (const p of this.powerups) {
      p.mesh.position.set(LANES[p.lane], p.y + Math.sin(time * 3 + p.s) * 0.12, -(p.s - playerS));
      p.mesh.userData.inner.rotation.y = time * 2.5;
      p.mesh.rotation.y = 0;
    }
    // Münzen
    let n = 0;
    const max = this.coinMesh.instanceMatrix.count;
    this._e.set(0, time * 3.2, 0);
    this._q.setFromEuler(this._e);
    for (const c of this.coins) {
      if (!c.alive) continue;
      const dz = c.s - playerS;
      if (dz > 200 || dz < -8) continue;
      if (n >= max) break;
      this._v.set(c.x, c.y, -dz);
      this._m.compose(this._v, this._q, this._sc);
      this.coinMesh.setMatrixAt(n++, this._m);
    }
    this.coinMesh.count = n;
    this.coinMesh.instanceMatrix.needsUpdate = true;
  }
}

function shuffle(r, a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
