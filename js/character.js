// 3D-Spielfigur aus Grundkörpern, komplett anpassbar über Skin-Parameter.
import * as THREE from 'three';
import { pumpkinFaceTexture, boardDeckTexture } from './textures.js';

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.72, metalness: 0.02 }, opts));
  matCache.set(key, m);
  return m;
}

const geoCache = new Map();
function G(key, make) {
  if (!geoCache.has(key)) geoCache.set(key, make());
  return geoCache.get(key);
}
const capsule = (r, l) => G(`cap${r}_${l}`, () => new THREE.CapsuleGeometry(r, l, 6, 14));
const sphere = (r, ws = 20, hs = 14) => G(`sph${r}_${ws}`, () => new THREE.SphereGeometry(r, ws, hs));
const box = (x, y, z) => G(`box${x}_${y}_${z}`, () => new THREE.BoxGeometry(x, y, z));
const cyl = (a, b, h, s = 16, open = false) => G(`cyl${a}_${b}_${h}_${s}_${open}`, () => new THREE.CylinderGeometry(a, b, h, s, 1, open));
const halfSphere = (r) => G(`hs${r}`, () => new THREE.SphereGeometry(r, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2));

function M(geo, material, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  if (parent) parent.add(m);
  return m;
}

function roundBox(w, h, d, r) {
  return G(`rb${w}_${h}_${d}_${r}`, () => {
    const shape = new THREE.Shape();
    const x = -w / 2, y = -h / 2;
    shape.moveTo(x + r, y);
    shape.lineTo(x + w - r, y); shape.quadraticCurveTo(x + w, y, x + w, y + r);
    shape.lineTo(x + w, y + h - r); shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    shape.lineTo(x + r, y + h); shape.quadraticCurveTo(x, y + h, x, y + h - r);
    shape.lineTo(x, y + r); shape.quadraticCurveTo(x, y, x + r, y);
    const g = new THREE.ExtrudeGeometry(shape, { depth: d - r, bevelEnabled: true, bevelThickness: r / 2, bevelSize: r / 2, bevelSegments: 3 });
    g.translate(0, 0, -(d - r) / 2);
    return g;
  });
}

export class Character {
  constructor(p) {
    this.p = p;
    this.root = new THREE.Group();
    this.spin = new THREE.Group();
    this.spin.position.y = 0.55;
    this.root.add(this.spin);
    this.body = new THREE.Group();
    this.body.position.y = -0.55;
    this.spin.add(this.body);
    this.build(p);
    this.time = 0;
    this.superShoes = false;
  }

  build(p) {
    const skin = mat(p.skin);
    const topM = mat(p.topColor);
    const top2 = mat(p.topColor2);
    const pantsM = mat(p.pantsColor, { roughness: 0.85 });
    const isBaggy = p.pants === 'baggy';

    // Hüfte
    const hips = new THREE.Group();
    hips.position.y = 0.95;
    this.body.add(hips);
    this.hips = hips;
    M(capsule(isBaggy ? 0.2 : 0.17, 0.12), pantsM, 0, isBaggy ? -0.04 : 0, 0, hips).rotation.z = Math.PI / 2;

    // Oberkörper
    const torso = new THREE.Group();
    torso.position.y = 0.04;
    hips.add(torso);
    this.torso = torso;
    const wide = p.top === 'oversize' ? 1.12 : 1;
    const chest = M(capsule(0.22 * wide, 0.32), p.top === 'tank' ? topM : topM, 0, 0.3, 0, torso);
    chest.scale.set(1.12, 1, 0.78);
    this.buildTop(p, torso, topM, top2, skin, wide);

    // Hals + Kopf
    M(cyl(0.075, 0.085, 0.14), skin, 0, 0.66, 0, torso);
    const head = new THREE.Group();
    head.position.y = 0.74;
    torso.add(head);
    this.head = head;
    this.buildHead(p, head, skin);

    // Arme
    this.arms = [];
    for (const side of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(side * 0.31 * wide, 0.52, 0);
      torso.add(sh);
      const sleeveFull = ['hoodie', 'jacket', 'police'].includes(p.top);
      const sleeveHalf = ['tee', 'oversize'].includes(p.top);
      const upperM = sleeveFull || sleeveHalf ? topM : skin;
      const upperR = sleeveHalf && p.top === 'oversize' ? 0.1 : sleeveFull ? 0.085 : 0.07;
      M(capsule(upperR, 0.22), upperM, 0, -0.15, 0, sh);
      if (sleeveHalf) M(cyl(upperR + 0.012, upperR + 0.02, 0.06), top2, 0, -0.25, 0, sh);
      const el = new THREE.Group();
      el.position.y = -0.3;
      sh.add(el);
      M(capsule(sleeveFull ? 0.078 : 0.062, 0.2), sleeveFull ? topM : skin, 0, -0.13, 0, el);
      if (sleeveFull && (p.top === 'jacket' || p.top === 'hoodie')) M(cyl(0.083, 0.083, 0.05), top2, 0, -0.22, 0, el);
      M(sphere(0.075, 12, 10), skin, 0, -0.29, 0, el);
      this.arms.push({ sh, el, side });
    }

    // Beine
    this.legs = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.11, 0, 0);
      hips.add(hip);
      let thighR = 0.105, shinTop = 0.09, shinBot = 0.085;
      if (isBaggy) { thighR = 0.145; shinTop = 0.14; shinBot = 0.165; }
      else if (p.pants === 'cargo') { thighR = 0.125; shinTop = 0.115; shinBot = 0.115; }
      else if (p.pants === 'joggers') { thighR = 0.115; shinTop = 0.105; shinBot = 0.07; }
      else if (p.pants === 'skinny') { thighR = 0.095; shinTop = 0.082; shinBot = 0.072; }
      M(capsule(thighR, 0.3), pantsM, 0, -0.22, 0, hip);
      if (p.pants === 'cargo') M(box(0.06, 0.14, 0.14), pantsM, side * (thighR + 0.01), -0.26, 0, hip);
      const knee = new THREE.Group();
      knee.position.y = -0.45;
      hip.add(knee);
      if (p.pants === 'shorts') {
        M(cyl(0.12, 0.12, 0.1), pantsM, 0, 0.0, 0, knee);
        M(capsule(0.065, 0.3), skin, 0, -0.2, 0, knee);
      } else {
        const len = isBaggy ? 0.44 : 0.4;
        M(cyl(shinTop, shinBot, len, 16), pantsM, 0, -len / 2 + 0.02, 0, knee);
        if (isBaggy) {
          // Falten am Knöchel
          M(G('torusBag', () => new THREE.TorusGeometry(0.15, 0.025, 8, 18)), pantsM, 0, -0.33, 0, knee).rotation.x = Math.PI / 2;
          M(G('torusBag2', () => new THREE.TorusGeometry(0.16, 0.022, 8, 18)), pantsM, 0, -0.18, 0, knee).rotation.x = Math.PI / 2;
        }
        if (p.pants === 'joggers') M(cyl(0.075, 0.075, 0.06), top2, 0, -0.37, 0, knee);
      }
      const foot = new THREE.Group();
      foot.position.y = -0.42;
      knee.add(foot);
      this.buildShoe(p, foot);
      this.legs.push({ hip, knee, foot, side });
    }

    // Accessoires
    if (p.acc.includes('backpack')) {
      const bp = M(roundBox(0.38, 0.42, 0.18, 0.06), mat(p.accColor), 0, 0.32, 0.24, torso);
      M(box(0.3, 0.12, 0.04), mat(p.accColor, { roughness: 0.5 }), 0, 0.22, 0.34, torso);
      bp.castShadow = true;
    }
    if (p.acc.includes('chain')) {
      const ch = M(G('chain', () => new THREE.TorusGeometry(0.17, 0.018, 8, 28)), mat(p.accColor, { metalness: 0.9, roughness: 0.25 }), 0, 0.5, -0.06, torso);
      ch.rotation.x = Math.PI / 2 - 0.5;
      ch.scale.set(1, 1.25, 1);
      M(sphere(0.045, 10, 8), mat(p.accColor, { metalness: 0.9, roughness: 0.25 }), 0, 0.33, -0.2, torso);
    }
  }

  buildTop(p, torso, topM, top2, skin, wide) {
    if (p.top === 'hoodie') {
      M(box(0.3, 0.14, 0.06), topM, 0, 0.16, -0.17, torso);
      M(box(0.31, 0.02, 0.065), top2, 0, 0.235, -0.17, torso);
      M(cyl(0.008, 0.008, 0.16, 6), top2, -0.05, 0.5, -0.19, torso);
      M(cyl(0.008, 0.008, 0.16, 6), top2, 0.05, 0.5, -0.19, torso);
      if (p.head !== 'hood') {
        const hood = M(G('hoodback', () => new THREE.TorusGeometry(0.17, 0.07, 10, 20, Math.PI * 1.3)), topM, 0, 0.62, 0.05, torso);
        hood.rotation.set(Math.PI / 2 + 0.25, 0, Math.PI * 1.35 + 0.15);
      }
      M(cyl(0.235, 0.24, 0.07, 18), top2, 0, 0.0, 0, torso).scale.set(1.12, 1, 0.78);
    } else if (p.top === 'tee' || p.top === 'oversize') {
      M(box(0.2 * wide, 0.16, 0.02), top2, 0, 0.36, -0.185 * wide, torso);
      M(cyl(0.1, 0.1, 0.03, 14), top2, 0, 0.6, 0, torso);
      if (p.top === 'oversize') M(cyl(0.26, 0.27, 0.1, 18), topM, 0, 0.03, 0, torso).scale.set(1.12, 1, 0.8);
    } else if (p.top === 'jacket') {
      M(box(0.03, 0.55, 0.02), top2, 0, 0.3, -0.185, torso);
      M(G('collar', () => new THREE.TorusGeometry(0.11, 0.04, 8, 18)), topM, 0, 0.6, 0, torso).rotation.x = Math.PI / 2;
      M(box(0.48, 0.035, 0.36), top2, 0, 0.42, 0, torso);
    } else if (p.top === 'tank') {
      M(box(0.06, 0.22, 0.3), topM, -0.13, 0.52, 0, torso);
      M(box(0.06, 0.22, 0.3), topM, 0.13, 0.52, 0, torso);
      M(box(0.16, 0.12, 0.02), top2, 0, 0.33, -0.18, torso);
    } else if (p.top === 'police') {
      M(box(0.03, 0.5, 0.02), mat(0xc9a227, { metalness: 0.6, roughness: 0.3 }), 0, 0.3, -0.183, torso);
      M(box(0.08, 0.09, 0.02), mat(0xffd54f, { metalness: 0.7, roughness: 0.3 }), -0.12, 0.42, -0.18, torso);
      M(cyl(0.245, 0.245, 0.07, 18), mat(0x111111), 0, 0.03, 0, torso).scale.set(1.12, 1, 0.8);
      M(box(0.07, 0.05, 0.03), mat(0xc0c0c0, { metalness: 0.8, roughness: 0.3 }), 0, 0.03, -0.195, torso);
      M(G('collarP', () => new THREE.TorusGeometry(0.11, 0.035, 8, 18)), mat(0xffffff), 0, 0.6, 0, torso).rotation.x = Math.PI / 2;
    }
  }

  buildShoe(p, foot) {
    const c1 = mat(p.shoeColor, { roughness: 0.5 });
    const c2 = mat(p.shoeColor2, { roughness: 0.5 });
    const sole = mat(0xf2f2f2, { roughness: 0.6 });
    const g = new THREE.Group();
    foot.add(g);
    let h = 0.1, sh = 0.035, l = 0.3;
    if (p.shoes === 'high') h = 0.16;
    if (p.shoes === 'chunky') { sh = 0.07; l = 0.32; }
    M(roundBox(0.14, h, l, 0.04), c1, 0, -0.01 - h / 2 + 0.06 + sh, -0.05, g);
    M(roundBox(0.15, sh, l + 0.02, 0.015), sole, 0, sh / 2 - 0.04, -0.05, g);
    M(box(0.152, 0.025, 0.12), c2, 0, 0.02 + sh - 0.03, -0.02, g);
    M(box(0.1, 0.02, 0.06), c2, 0, 0.03 + h - 0.06 + sh, -0.15, g);
    g.position.y = 0;
    this.shoes = this.shoes || [];
    this.shoes.push(g);
  }

  buildHead(p, head, skin) {
    const hairM = mat(p.hair, { roughness: 0.9 });
    const R = 0.21;
    const pumpkin = p.mask === 'pumpkin';
    if (pumpkin) {
      const tex = pumpkinFaceTexture();
      const pm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: 0x552200, emissiveIntensity: 0.4 });
      const ph = M(sphere(0.27, 24, 16), pm, 0, 0.12, 0, head);
      ph.scale.set(1.15, 0.9, 1.05);
      ph.rotation.y = Math.PI / 2 + Math.PI * 0.1;
      M(cyl(0.03, 0.04, 0.1, 8), mat(0x3e6b1f), 0, 0.37, 0, head);
      return;
    }
    const skull = M(sphere(R, 24, 18), skin, 0, 0.12, 0, head);
    skull.scale.set(1, 1.08, 1.02);
    // Ohren
    M(sphere(0.045, 10, 8), skin, -R, 0.11, 0, head);
    M(sphere(0.045, 10, 8), skin, R, 0.11, 0, head);
    // Gesicht
    const fullMask = ['ski', 'ninja'].includes(p.mask);
    const eyeZ = fullMask ? -0.222 : -0.19;
    const white = mat(0xffffff, { roughness: 0.3 });
    const black = mat(0x111111, { roughness: 0.3 });
    for (const s of [-1, 1]) {
      const e = M(sphere(0.038, 12, 10), white, s * 0.075, 0.15, eyeZ, head);
      e.scale.set(1, 1.15, 0.6);
      M(sphere(0.022, 10, 8), black, s * 0.075, 0.148, eyeZ - 0.02, head);
      if (!fullMask && p.mask !== 'gas') M(box(0.07, 0.015, 0.02), hairM, s * 0.075, 0.205, -0.195, head).rotation.z = s * -0.12;
    }
    if (!['gas', 'skull', 'hockey'].includes(p.mask) && !fullMask) {
      M(sphere(0.03, 10, 8), skin, 0, 0.1, -0.215, head);
      if (!['bandana', 'surgical'].includes(p.mask)) M(box(0.08, 0.015, 0.02), mat(0x7a2e2e), 0, 0.03, -0.198, head);
    }

    // Haare
    const covered = ['hood', 'beanie', 'santa', 'police', 'bucket', 'crown'].includes(p.head) || fullMask;
    if (!covered || p.head === 'crown') {
      if (p.hairStyle === 'short' || p.hairStyle === 'long' || p.hairStyle === 'bun') {
        const h = M(halfSphere(R + 0.015), hairM, 0, 0.13, 0.015, head);
        h.rotation.x = -0.25;
      }
      if (p.hairStyle === 'long') M(roundBox(0.38, 0.38, 0.12, 0.05), hairM, 0, -0.02, 0.13, head);
      if (p.hairStyle === 'bun') M(sphere(0.09, 12, 10), hairM, 0, 0.36, 0.08, head);
      if (p.hairStyle === 'afro') {
        const a = M(sphere(0.3, 18, 14), hairM, 0, 0.22, 0.05, head);
        a.scale.set(1, 0.9, 1);
      }
      if (p.hairStyle === 'mohawk') {
        M(halfSphere(R + 0.003), mat(p.skin), 0, 0.13, 0, head);
        M(box(0.05, 0.16, 0.36), hairM, 0, 0.36, 0.03, head);
      }
    }

    // Masken
    const mc = mat(p.maskColor, { roughness: 0.8 });
    if (fullMask) {
      const m = M(sphere(R + 0.008, 24, 18), mc, 0, 0.12, 0, head);
      m.scale.set(1, 1.1, 1.03);
      const band = M(roundBox(0.25, 0.075, 0.05, 0.02), skin, 0, 0.15, -0.2, head);
      band.scale.z = 0.6;
      if (p.mask === 'ski') M(sphere(0.04, 10, 8), mc, 0, 0.38, 0.02, head);
      if (p.mask === 'ninja') {
        M(box(0.04, 0.2, 0.02), mc, 0.04, 0.05, 0.24, head).rotation.z = 0.3;
        M(box(0.04, 0.2, 0.02), mc, -0.04, 0.05, 0.24, head).rotation.z = -0.3;
      }
    } else if (p.mask === 'bandana' || p.mask === 'surgical') {
      const wrap = M(G('bandwrap', () => new THREE.CylinderGeometry(0.218, 0.2, 0.15, 20, 1, true, Math.PI * 0.5, Math.PI)), mat(p.maskColor, { roughness: p.mask === 'surgical' ? 0.95 : 0.8, side: THREE.DoubleSide }), 0, 0.05, 0, head);
      wrap.castShadow = false;
      if (p.mask === 'bandana') {
        const tri = M(G('bandtri', () => new THREE.ConeGeometry(0.1, 0.14, 3)), mc, 0, -0.04, -0.17, head);
        tri.rotation.set(Math.PI, 0, 0);
        tri.scale.z = 0.4;
        M(sphere(0.02, 8, 6), mat(0xffffff), 0.08, 0.06, -0.2, head);
        M(sphere(0.02, 8, 6), mat(0xffffff), -0.06, 0.02, -0.2, head);
      } else {
        M(box(0.36, 0.01, 0.01), mat(0xffffff), 0, 0.1, 0.0, head);
      }
    } else if (p.mask === 'carnival') {
      const band = M(G('carnBand', () => new THREE.CylinderGeometry(0.222, 0.222, 0.08, 20, 1, true, Math.PI * 0.55, Math.PI * 0.9)), mat(p.maskColor, { metalness: 0.6, roughness: 0.3, side: THREE.DoubleSide }), 0, 0.15, 0, head);
      for (let i = 0; i < 3; i++) {
        const f = M(G('feather', () => new THREE.ConeGeometry(0.025, 0.28, 6)), mat([0xff4081, 0x00e5ff, 0x76ff03][i]), 0.17 + i * 0.03, 0.3 + i * 0.02, -0.08, head);
        f.rotation.z = -0.4 - i * 0.25;
      }
      band.castShadow = false;
    } else if (p.mask === 'gas') {
      const front = M(roundBox(0.2, 0.16, 0.12, 0.05), mc, 0, 0.06, -0.2, head);
      front.castShadow = true;
      M(cyl(0.05, 0.05, 0.08, 14), mat(0x555555, { metalness: 0.5 }), 0, 0.03, -0.28, head).rotation.x = Math.PI / 2;
      for (const s of [-1, 1]) {
        const f = M(cyl(0.05, 0.05, 0.1, 14), mat(0x6d6d6d, { metalness: 0.5, roughness: 0.4 }), s * 0.13, 0.02, -0.2, head);
        f.rotation.z = Math.PI / 2 + s * 0.4;
        const lens = M(cyl(0.05, 0.05, 0.03, 16), mat(0x203040, { metalness: 0.8, roughness: 0.1 }), s * 0.075, 0.16, -0.205, head);
        lens.rotation.x = Math.PI / 2;
      }
      M(G('gasstrap', () => new THREE.TorusGeometry(0.215, 0.015, 6, 24)), mat(0x222222), 0, 0.12, 0, head).rotation.x = Math.PI / 2;
    } else if (p.mask === 'skull' || p.mask === 'hockey') {
      const plate = M(G('plate', () => new THREE.SphereGeometry(0.225, 20, 16, Math.PI * 0.6, Math.PI * 0.8, 0.15 * Math.PI, 0.7 * Math.PI)), mat(p.maskColor, { roughness: 0.4, side: THREE.DoubleSide }), 0, 0.12, 0, head);
      plate.scale.set(1, 1.1, 1.04);
      for (const s of [-1, 1]) {
        const e = M(sphere(0.04, 10, 8), mat(0x111111), s * 0.075, 0.15, -0.21, head);
        e.scale.z = 0.4;
      }
      if (p.mask === 'skull') {
        M(G('skullnose', () => new THREE.ConeGeometry(0.025, 0.04, 3)), mat(0x111111), 0, 0.09, -0.225, head).rotation.x = Math.PI;
        for (let i = -2; i <= 2; i++) M(box(0.012, 0.04, 0.01), mat(0x111111), i * 0.025, 0.02, -0.215, head);
      } else {
        for (let i = 0; i < 6; i++) M(sphere(0.008, 6, 4), mat(0x222222), (i % 3 - 1) * 0.04, 0.05 - Math.floor(i / 3) * 0.035, -0.222, head);
        M(box(0.012, 0.18, 0.01), mat(0xc62828), -0.13, 0.12, -0.17, head).rotation.y = 0.6;
        M(box(0.012, 0.18, 0.01), mat(0xc62828), 0.13, 0.12, -0.17, head).rotation.y = -0.6;
      }
    } else if (p.mask === 'mustache') {
      const mu = M(capsule(0.025, 0.08), mat(p.maskColor), 0, 0.065, -0.205, head);
      mu.rotation.z = Math.PI / 2;
    }

    // Kopfbedeckung
    const hc = mat(p.headColor, { roughness: 0.75 });
    if (p.head === 'cap' || p.head === 'capback' || p.head === 'police') {
      const dome = M(halfSphere(R + 0.02), hc, 0, 0.17, 0, head);
      dome.scale.y = p.head === 'police' ? 0.7 : 0.85;
      if (p.head === 'police') {
        M(cyl(0.24, 0.235, 0.1, 22), hc, 0, 0.26, 0, head);
        M(cyl(0.25, 0.25, 0.03, 22), mat(0x111111), 0, 0.21, 0, head);
        M(box(0.06, 0.06, 0.02), mat(0xffd54f, { metalness: 0.7, roughness: 0.3 }), 0, 0.26, -0.24, head);
      }
      const brim = M(cyl(0.16, 0.16, 0.025, 20), p.head === 'police' ? mat(0x111111, { roughness: 0.3 }) : hc, 0, 0.18, p.head === 'capback' ? 0.2 : -0.2, head);
      brim.scale.set(1, 1, 0.75);
      if (p.head !== 'police') M(sphere(0.025, 8, 6), hc, 0, 0.39, 0, head);
    } else if (p.head === 'beanie') {
      const b = M(halfSphere(R + 0.025), hc, 0, 0.14, 0, head);
      b.scale.y = 1.25;
      M(G('beanieRim', () => new THREE.TorusGeometry(0.225, 0.04, 8, 24)), hc, 0, 0.16, 0, head).rotation.x = Math.PI / 2;
      M(sphere(0.06, 12, 10), mat(0xffffff, { roughness: 1 }), 0, 0.43, 0, head);
    } else if (p.head === 'hood') {
      const hood = M(G('hoodUp', () => new THREE.SphereGeometry(0.265, 22, 16, Math.PI * 1.75, Math.PI * 1.5)), hc, 0, 0.13, 0.02, head);
      hood.material = mat(p.headColor, { roughness: 0.85, side: THREE.DoubleSide });
      hood.castShadow = true;
      hood.scale.set(1, 1.1, 1.05);
    } else if (p.head === 'bucket') {
      M(cyl(0.19, 0.225, 0.16, 20), hc, 0, 0.29, 0, head);
      M(cyl(0.2, 0.32, 0.05, 22), hc, 0, 0.21, 0, head);
    } else if (p.head === 'headband') {
      M(G('hband', () => new THREE.TorusGeometry(0.215, 0.025, 8, 24)), hc, 0, 0.22, 0, head).rotation.x = Math.PI / 2;
    } else if (p.head === 'crown') {
      const gold = mat(p.headColor, { metalness: 0.95, roughness: 0.2, emissive: 0x3a2a00 });
      M(cyl(0.16, 0.15, 0.08, 16, true), mat(p.headColor, { metalness: 0.95, roughness: 0.2, emissive: 0x3a2a00, side: THREE.DoubleSide }), 0, 0.36, 0, head);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        M(G('crownSpike', () => new THREE.ConeGeometry(0.03, 0.09, 6)), gold, Math.cos(a) * 0.15, 0.44, Math.sin(a) * 0.15, head);
        M(sphere(0.018, 8, 6), mat(0xff1744, { roughness: 0.2 }), Math.cos(a) * 0.16, 0.36, Math.sin(a) * 0.16, head);
      }
    } else if (p.head === 'santa') {
      const c = M(G('santaCone', () => new THREE.ConeGeometry(0.21, 0.4, 20)), hc, 0, 0.42, 0.06, head);
      c.rotation.x = 0.45;
      M(G('santaRim', () => new THREE.TorusGeometry(0.21, 0.05, 10, 24)), mat(0xffffff, { roughness: 1 }), 0, 0.24, 0, head).rotation.x = Math.PI / 2;
      M(sphere(0.06, 12, 10), mat(0xffffff, { roughness: 1 }), 0, 0.55, 0.24, head);
    } else if (p.head === 'bunny') {
      for (const s of [-1, 1]) {
        const ear = M(capsule(0.05, 0.28), hc, s * 0.09, 0.48, 0.02, head);
        ear.rotation.z = s * -0.18;
        ear.scale.z = 0.5;
        const inner = M(capsule(0.028, 0.22), mat(0xf8bbd0), s * 0.09, 0.47, -0.005, head);
        inner.rotation.z = s * -0.18;
        inner.scale.z = 0.3;
      }
    }

    if (p.acc.includes('headphones')) {
      const am = mat(p.accColor, { roughness: 0.4 });
      M(G('hpband', () => new THREE.TorusGeometry(0.235, 0.02, 8, 24, Math.PI)), am, 0, 0.12, 0, head);
      M(cyl(0.065, 0.065, 0.06, 16), am, -0.23, 0.11, 0, head).rotation.z = Math.PI / 2;
      M(cyl(0.065, 0.065, 0.06, 16), am, 0.23, 0.11, 0, head).rotation.z = Math.PI / 2;
    }
    if (p.acc.includes('glasses') && !fullMask && p.mask !== 'gas') {
      const gm = mat(0x111111, { metalness: 0.6, roughness: 0.15 });
      for (const s of [-1, 1]) {
        const l = M(cyl(0.048, 0.048, 0.015, 16), gm, s * 0.078, 0.15, -0.225, head);
        l.rotation.x = Math.PI / 2;
      }
      M(box(0.06, 0.012, 0.01), mat(p.accColor, { metalness: 0.8, roughness: 0.3 }), 0, 0.16, -0.228, head);
    }
  }

  setSuperShoes(on) {
    if (on === this.superShoes) return;
    this.superShoes = on;
    for (const s of this.shoes) {
      s.scale.setScalar(on ? 1.55 : 1);
      s.traverse((o) => {
        if (o.isMesh) {
          if (on) {
            o.userData.orig = o.userData.orig || o.material;
            o.material = mat(0x39ff14, { emissive: 0x1aff00, emissiveIntensity: 0.6, roughness: 0.4 });
          } else if (o.userData.orig) o.material = o.userData.orig;
        }
      });
    }
  }

  setOpacity(alpha) {
    // für Geist-Gegner (Mehrspieler) und Unverwundbarkeit
    this.root.traverse((o) => {
      if (o.isMesh) o.visible = alpha > 0.01;
    });
  }

  // Animation
  animate(pose, dt, opts = {}) {
    this.time += dt;
    const t = this.time;
    const speed = opts.speed || 1;
    const L = this.legs, A = this.arms;
    const reset = () => {
      this.spin.rotation.set(0, 0, 0);
      this.body.rotation.set(0, 0, 0);
      this.torso.rotation.set(0, 0, 0);
      this.head.rotation.set(0, 0, 0);
      this.hips.position.y = 0.95;
      for (const l of L) { l.hip.rotation.set(0, 0, 0); l.knee.rotation.set(0, 0, 0); l.foot.rotation.set(0, 0, 0); }
      for (const a of A) { a.sh.rotation.set(0, 0, 0); a.el.rotation.set(0, 0, 0); }
    };
    reset();
    if (pose === 'run') {
      const p = t * 11 * speed;
      const s = Math.sin(p);
      L[0].hip.rotation.x = s * 0.95;
      L[1].hip.rotation.x = -s * 0.95;
      L[0].knee.rotation.x = -(0.25 + 1.1 * Math.max(0, Math.cos(p)));
      L[1].knee.rotation.x = -(0.25 + 1.1 * Math.max(0, -Math.cos(p)));
      L[0].foot.rotation.x = 0.2 * Math.max(0, -s);
      L[1].foot.rotation.x = 0.2 * Math.max(0, s);
      A[0].sh.rotation.x = -s * 1.0;
      A[1].sh.rotation.x = s * 1.0;
      A[0].sh.rotation.z = -0.12; A[1].sh.rotation.z = 0.12;
      A[0].el.rotation.x = 1.3; A[1].el.rotation.x = 1.3;
      this.hips.position.y = 0.92 + Math.abs(Math.cos(p)) * 0.07;
      this.torso.rotation.x = 0.18;
      this.torso.rotation.y = s * 0.14;
      this.head.rotation.x = -0.12;
    } else if (pose === 'jump') {
      const k = opts.phase ?? 0.5;
      L[0].hip.rotation.x = 1.0; L[0].knee.rotation.x = -1.6;
      L[1].hip.rotation.x = 0.1 - k * 0.3; L[1].knee.rotation.x = -0.5;
      A[0].sh.rotation.x = 2.4; A[0].sh.rotation.z = -0.5;
      A[1].sh.rotation.x = -0.6; A[1].sh.rotation.z = 0.6;
      A[0].el.rotation.x = 0.4; A[1].el.rotation.x = 0.8;
      this.torso.rotation.x = 0.1;
      this.hips.position.y = 0.98;
    } else if (pose === 'roll') {
      const k = opts.phase ?? 0;
      this.spin.rotation.x = -k * Math.PI * 2;
      for (const l of L) { l.hip.rotation.x = 1.7; l.knee.rotation.x = -2.3; }
      for (const a of A) { a.sh.rotation.x = 1.2; a.el.rotation.x = 1.6; }
      A[0].sh.rotation.z = 0.25; A[1].sh.rotation.z = -0.25;
      this.torso.rotation.x = 0.7;
      this.head.rotation.x = 0.4;
      this.hips.position.y = 0.72;
    } else if (pose === 'ride') {
      const w = Math.sin(t * 3);
      this.body.rotation.y = -0.25;
      L[0].hip.rotation.x = 0.35; L[0].knee.rotation.x = -0.65; L[0].hip.rotation.z = -0.1;
      L[1].hip.rotation.x = -0.2; L[1].knee.rotation.x = -0.45; L[1].hip.rotation.z = 0.1;
      A[0].sh.rotation.z = -1.1 + w * 0.1; A[1].sh.rotation.z = 1.0 - w * 0.1;
      A[0].el.rotation.x = 0.4; A[1].el.rotation.x = 0.4;
      this.torso.rotation.x = 0.25; this.torso.rotation.z = w * 0.05;
      this.hips.position.y = 0.86;
      if (opts.air) { L[0].hip.rotation.x = 0.8; L[0].knee.rotation.x = -1.3; L[1].hip.rotation.x = 0.5; L[1].knee.rotation.x = -1.1; this.hips.position.y = 0.8; }
    } else if (pose === 'fly') {
      const w = Math.sin(t * 6);
      this.body.rotation.x = 0.55;
      L[0].hip.rotation.x = -0.3 + w * 0.15; L[1].hip.rotation.x = -0.2 - w * 0.15;
      L[0].knee.rotation.x = -0.4; L[1].knee.rotation.x = -0.6;
      A[0].sh.rotation.x = 0.5; A[1].sh.rotation.x = 0.5;
      A[0].sh.rotation.z = -0.4; A[1].sh.rotation.z = 0.4;
      this.head.rotation.x = -0.5;
    } else if (pose === 'caught' || pose === 'surrender') {
      A[0].sh.rotation.x = 2.9; A[1].sh.rotation.x = 2.9;
      A[0].sh.rotation.z = -0.3; A[1].sh.rotation.z = 0.3;
      A[0].el.rotation.x = 0.3; A[1].el.rotation.x = 0.3;
      this.head.rotation.x = 0.2 + Math.sin(t * 8) * 0.05;
    } else if (pose === 'crash') {
      const k = Math.min(1, opts.phase ?? 1);
      this.spin.rotation.x = k * 1.35;
      this.spin.position.y = 0.55 - k * 0.35;
      A[0].sh.rotation.x = 2.6; A[1].sh.rotation.x = 2.2;
      A[0].sh.rotation.z = -0.8; A[1].sh.rotation.z = 0.8;
      L[0].hip.rotation.x = 0.4; L[1].hip.rotation.x = -0.3;
      return;
    } else if (pose === 'stumble') {
      const s = Math.sin(t * 25);
      A[0].sh.rotation.x = 1.5 + s; A[1].sh.rotation.x = 1.5 - s;
      A[0].sh.rotation.z = -1.0; A[1].sh.rotation.z = 1.0;
      this.torso.rotation.x = -0.3;
      L[0].hip.rotation.x = s * 0.6; L[1].hip.rotation.x = -s * 0.6;
    } else if (pose === 'idle' || pose === 'menu') {
      const b = Math.sin(t * 2.2);
      this.hips.position.y = 0.95 + b * 0.012;
      this.torso.rotation.z = Math.sin(t * 1.1) * 0.03;
      A[0].sh.rotation.z = -0.15 - b * 0.03; A[1].sh.rotation.z = 0.15 + b * 0.03;
      A[0].el.rotation.x = 0.15; A[1].el.rotation.x = 0.15;
      if (pose === 'menu') {
        // lässige Pose: eine Hand an der Hüfte, Kopfnicken zum Beat
        A[1].sh.rotation.z = 0.7; A[1].el.rotation.x = 1.9; A[1].el.rotation.y = -0.6; A[1].sh.rotation.x = -0.3;
        this.head.rotation.x = Math.max(0, Math.sin(t * 6)) * 0.12 - 0.05;
        this.head.rotation.y = Math.sin(t * 0.7) * 0.25;
        L[0].hip.rotation.z = -0.08; L[1].hip.rotation.z = 0.12;
        this.hips.position.y = 0.94 + Math.max(0, Math.sin(t * 6)) * 0.02;
      }
    } else if (pose === 'cheer') {
      const s = Math.abs(Math.sin(t * 7));
      A[0].sh.rotation.x = 2.8; A[1].sh.rotation.x = 2.8;
      A[0].sh.rotation.z = -0.4 - s * 0.3; A[1].sh.rotation.z = 0.4 + s * 0.3;
      this.hips.position.y = 0.95 + s * 0.25;
      L[0].knee.rotation.x = -s * 0.6; L[1].knee.rotation.x = -s * 0.6;
    }
    this.spin.position.y = 0.55;
  }
}

// Skateboard-Modell
export function buildSkateboard(board) {
  const g = new THREE.Group();
  const tex = boardDeckTexture(board);
  const deckGroup = new THREE.Group();
  const top = new THREE.Mesh(box(0.3, 0.03, 1.0), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: board.glow ? new THREE.Color(board.c2) : 0x000000, emissiveIntensity: board.glow ? 0.3 : 0 }));
  tex.center.set(0.5, 0.5);
  tex.rotation = Math.PI / 2;
  top.castShadow = true;
  deckGroup.add(top);
  // Kicktails
  for (const s of [-1, 1]) {
    const tail = new THREE.Mesh(box(0.3, 0.03, 0.18), top.material);
    tail.position.set(0, 0.04, s * 0.56);
    tail.rotation.x = s * -0.35;
    tail.castShadow = true;
    deckGroup.add(tail);
  }
  g.add(deckGroup);
  const wheelM = mat(board.wheel, { roughness: 0.4, emissive: board.glow ? board.wheel : 0x000000, emissiveIntensity: board.glow ? 0.5 : 0 });
  const truckM = mat(0xb0b0b0, { metalness: 0.8, roughness: 0.3 });
  const wheels = [];
  for (const z of [-0.36, 0.36]) {
    const truck = new THREE.Mesh(box(0.26, 0.04, 0.06), truckM);
    truck.position.set(0, -0.045, z);
    g.add(truck);
    for (const x of [-0.13, 0.13]) {
      const w = new THREE.Mesh(cyl(0.045, 0.045, 0.05, 14), wheelM);
      w.rotation.z = Math.PI / 2;
      w.position.set(x, -0.07, z);
      w.castShadow = true;
      g.add(w);
      wheels.push(w);
    }
  }
  g.userData.wheels = wheels;
  return g;
}
