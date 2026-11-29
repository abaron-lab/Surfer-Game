// Umgebung: Himmel, Licht, Boden, Gleise, Häuser, Jahreszeiten-Deko, Partikel.
import * as THREE from 'three';
import { mulberry32, pick, range, irange } from './util.js';
import { trackTexture, groundTexture, facadeTexture, wallTexture, skyTexture, eggTexture, pumpkinFaceTexture, giftTexture } from './textures.js';
import { mat } from './character.js';
import { LANES, LANE_W } from './track.js';

const CHUNK = 36;
const VIEW_AHEAD = 260;
const geo = {};
const g = (k, f) => geo[k] || (geo[k] = f());

export class Scenery {
  constructor(scene, theme, mobile) {
    this.scene = scene;
    this.theme = theme;
    this.mobile = mobile;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.chunks = [];
    this.nextChunk = -CHUNK * 2;
    this.rng = mulberry32(12345);
    this.animated = [];
    this.speedHint = 0;
    this.setupSky();
    this.setupLights();
    this.setupGround();
    this.setupParticles();
  }

  dispose() {
    this.scene.remove(this.root);
    this.scene.remove(this.sun);
    this.scene.remove(this.sun.target);
    this.scene.remove(this.hemi);
    if (this.particles) this.scene.remove(this.particles);
    if (this.skyObj) this.scene.remove(this.skyObj);
  }

  setupSky() {
    const t = this.theme;
    this.scene.background = skyTexture(t);
    this.scene.fog = new THREE.Fog(t.fog, t.fogNear, t.fogFar);
    // Sonne / Mond
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    const grd = x.createRadialGradient(128, 128, 10, 128, 128, 128);
    if (t.moon) {
      grd.addColorStop(0, 'rgba(255,255,240,1)'); grd.addColorStop(0.28, 'rgba(250,245,220,1)');
      grd.addColorStop(0.32, 'rgba(255,240,200,0.35)'); grd.addColorStop(1, 'rgba(255,240,200,0)');
    } else {
      grd.addColorStop(0, 'rgba(255,255,230,1)'); grd.addColorStop(0.2, 'rgba(255,250,210,1)');
      grd.addColorStop(0.45, 'rgba(255,230,160,0.35)'); grd.addColorStop(1, 'rgba(255,220,150,0)');
    }
    x.fillStyle = grd; x.fillRect(0, 0, 256, 256);
    if (t.moon) {
      x.fillStyle = 'rgba(200,195,170,0.5)';
      [[110, 110, 9], [145, 130, 6], [120, 150, 7]].forEach(([a, b, r]) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); });
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sm = new THREE.SpriteMaterial({ map: tex, fog: false, depthWrite: false, transparent: true });
    this.skyObj = new THREE.Sprite(sm);
    this.skyObj.scale.set(t.moon ? 60 : 80, t.moon ? 60 : 80, 1);
    this.skyObj.position.set(t.moon ? -60 : 70, t.moon ? 75 : 85, -250);
    this.scene.add(this.skyObj);
    // Sterne in der Nacht
    if (t.night) {
      const n = 400, pos = new Float32Array(n * 3);
      const r = mulberry32(9);
      for (let i = 0; i < n; i++) {
        pos[i * 3] = range(r, -300, 300); pos[i * 3 + 1] = range(r, 40, 180); pos[i * 3 + 2] = range(r, -320, -200);
      }
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const stars = new THREE.Points(gg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.3, fog: false, sizeAttenuation: true }));
      this.root.add(stars);
      this.stars = stars;
    }
  }

  setupLights() {
    const t = this.theme;
    this.hemi = new THREE.HemisphereLight(t.hemiSky, t.hemiGround, t.hemiI);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(t.sun, t.sunI);
    this.sun.position.set(-12, 26, 12);
    this.sun.target.position.set(0, 0, -14);
    this.sun.castShadow = true;
    const sz = this.mobile ? 1024 : 2048;
    this.sun.shadow.mapSize.set(sz, sz);
    const sc = this.sun.shadow.camera;
    sc.left = -16; sc.right = 16; sc.top = 34; sc.bottom = -22; sc.near = 1; sc.far = 90;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
  }

  setupGround() {
    const t = this.theme;
    // Seitlicher Boden
    const gt = groundTexture(t).clone();
    gt.needsUpdate = true;
    gt.wrapS = gt.wrapT = THREE.RepeatWrapping;
    gt.repeat.set(10, 50);
    this.groundTex = gt;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 520), new THREE.MeshStandardMaterial({ map: gt, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.02, -200);
    ground.receiveShadow = true;
    this.root.add(ground);
    // Gleisbett pro Spur
    const tt = trackTexture(t).clone();
    tt.needsUpdate = true;
    tt.wrapS = tt.wrapT = THREE.RepeatWrapping;
    const TL = 520, tile = 3.2;
    tt.repeat.set(1, TL / tile);
    this.trackTex = tt;
    this.trackTile = tile;
    const bedM = new THREE.MeshStandardMaterial({ map: tt, roughness: 0.95 });
    const railM = mat(0xc9ced6, { metalness: 0.85, roughness: 0.3 });
    const railBaseM = mat(0x6b5a4a, { metalness: 0.3, roughness: 0.8 });
    for (const x of LANES) {
      const bed = new THREE.Mesh(g('bed', () => new THREE.PlaneGeometry(LANE_W - 0.05, TL)), bedM);
      bed.rotation.x = -Math.PI / 2;
      bed.position.set(x, 0.005, -TL / 2 + 60);
      bed.receiveShadow = true;
      this.root.add(bed);
      for (const sx of [-0.62, 0.62]) {
        const base = new THREE.Mesh(g('railBase', () => new THREE.BoxGeometry(0.16, 0.1, TL)), railBaseM);
        base.position.set(x + sx, 0.05, -TL / 2 + 60);
        base.receiveShadow = true;
        this.root.add(base);
        const rail = new THREE.Mesh(g('rail', () => new THREE.BoxGeometry(0.09, 0.07, TL)), railM);
        rail.position.set(x + sx, 0.135, -TL / 2 + 60);
        rail.receiveShadow = true;
        this.root.add(rail);
      }
    }
    // Schotter-Randstreifen
    const edgeM = mat(t.snowy ? 0xe8edf5 : 0x8a847a, { roughness: 1 });
    for (const sx of [-1, 1]) {
      const edge = new THREE.Mesh(g('edge', () => new THREE.BoxGeometry(0.6, 0.12, TL)), edgeM);
      edge.position.set(sx * (LANE_W * 1.5 + 0.3), 0.06, -TL / 2 + 60);
      edge.receiveShadow = true;
      this.root.add(edge);
    }
  }

  setupParticles() {
    const kind = this.theme.particles;
    if (!kind) return;
    const n = this.mobile ? 500 : 1100;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const r = mulberry32(77);
    const palette = kind === 'snow' ? [0xffffff, 0xeef4ff] : kind === 'leaves' ? [0xd2691e, 0xff8c00, 0xb22222, 0xdaa520, 0x8b4513] : [0xffc0d9, 0xffffff, 0xffe0f0, 0xfff59d];
    const c = new THREE.Color();
    this.pvel = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = range(r, -30, 30);
      pos[i * 3 + 1] = range(r, 0, 22);
      pos[i * 3 + 2] = range(r, -90, 10);
      c.setHex(pick(r, palette));
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      this.pvel[i * 3] = range(r, -0.6, 0.6);
      this.pvel[i * 3 + 1] = kind === 'snow' ? range(r, -2.5, -1.2) : range(r, -2.0, -0.8);
      this.pvel[i * 3 + 2] = range(r, 0, 1);
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    gg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const x = cv.getContext('2d');
    if (kind === 'snow') {
      const grd = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.8)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = grd; x.fillRect(0, 0, 64, 64);
    } else {
      x.fillStyle = '#fff';
      x.beginPath(); x.ellipse(32, 32, 26, 14, 0.6, 0, Math.PI * 2); x.fill();
    }
    const tex = new THREE.CanvasTexture(cv);
    const pm = new THREE.PointsMaterial({ size: kind === 'snow' ? 0.32 : 0.45, map: tex, vertexColors: true, transparent: true, depthWrite: false, alphaTest: 0.05 });
    this.particles = new THREE.Points(gg, pm);
    this.particles.frustumCulled = false;
    this.scene.add(this.particles);
  }

  // ---------- Seiten-Chunks ----------
  buildChunk(s0) {
    const r = mulberry32((Math.floor(s0 / CHUNK) * 9973 + 17) >>> 0);
    const t = this.theme;
    const grp = new THREE.Group();
    const anim = [];
    for (const side of [-1, 1]) {
      // Mauer mit Graffiti direkt neben den Gleisen oder offener Zaun
      const wallType = r() < 0.55 ? 'wall' : 'fence';
      const wx = side * (LANE_W * 1.5 + 1.0);
      if (wallType === 'wall') {
        const w = new THREE.Mesh(g('sideWall', () => new THREE.BoxGeometry(0.5, 2.6, CHUNK)), wallMaterials(irange(r, 0, 5), t));
        w.position.set(wx, 1.3, -CHUNK / 2);
        w.receiveShadow = true; w.castShadow = true;
        grp.add(w);
        if (t.deco === 'christmas') {
          const cols = [0xff3b3b, 0x3bff6b, 0xffd23b, 0x3bb8ff, 0xff5bf0];
          for (let z = 0; z < CHUNK; z += 1.3) {
            const cc = cols[Math.floor(z / 1.3) % cols.length];
            const b = new THREE.Mesh(g('wbulb', () => new THREE.SphereGeometry(0.09, 8, 6)), mat(cc, { emissive: cc, emissiveIntensity: 2.2 }));
            b.position.set(wx - side * 0.3, 2.3 + Math.sin(z * 0.8) * 0.15, -z);
            grp.add(b);
          }
        }
      } else {
        const postM = mat(0x5a5f66, { metalness: 0.6, roughness: 0.5 });
        for (let z = 0; z < CHUNK; z += 3) {
          const p = new THREE.Mesh(g('fpost', () => new THREE.CylinderGeometry(0.05, 0.05, 1.8, 6)), postM);
          p.position.set(wx, 0.9, -z);
          grp.add(p);
        }
        const net = new THREE.Mesh(g('fnet', () => new THREE.PlaneGeometry(CHUNK, 1.6)), mat(0x7a8088, { transparent: true, opacity: 0.35, side: THREE.DoubleSide, metalness: 0.5 }));
        net.rotation.y = Math.PI / 2;
        net.position.set(wx, 0.95, -CHUNK / 2);
        grp.add(net);
      }

      // Deko-Zone zwischen Mauer und Häusern
      this.buildDeco(grp, anim, r, side, s0);

      // Häuser
      let z = 0;
      while (z < CHUNK) {
        const w = range(r, 7, 13);
        const h = range(r, 8, 24);
        const d = range(r, 8, 12);
        const color = pick(r, t.buildings);
        const fm = facadeMaterial(color, irange(r, 1, 4), t.night, Math.max(1, Math.round(w / 6)), Math.max(1, Math.round(h / 8)));
        const roofM = mat(t.snowy ? 0xf4f7fb : 0x5b5b60, { roughness: 0.9 });
        const b = new THREE.Mesh(g('bld', () => new THREE.BoxGeometry(1, 1, 1)), [fm, fm, roofM, roofM, fm, fm]);
        b.scale.set(d, h, w);
        const bx = side * (13 + d / 2 + range(r, 0, 3));
        b.position.set(bx, h / 2, -z - w / 2);
        b.castShadow = false; b.receiveShadow = true;
        grp.add(b);
        // Dachaufbauten
        if (r() < 0.6) {
          const ac = new THREE.Mesh(g('rac', () => new THREE.BoxGeometry(1.6, 1, 1.6)), mat(0x9aa0a6, { metalness: 0.4 }));
          ac.position.set(bx + range(r, -2, 2), h + 0.5, -z - w / 2 + range(r, -2, 2));
          grp.add(ac);
        }
        if (r() < 0.3) {
          const tank = new THREE.Mesh(g('rtank', () => new THREE.CylinderGeometry(1.1, 1.1, 2, 12)), mat(0x8d6e63));
          tank.position.set(bx, h + 1.5, -z - w / 2);
          grp.add(tank);
          const roofCone = new THREE.Mesh(g('rtankc', () => new THREE.ConeGeometry(1.2, 0.8, 12)), mat(t.snowy ? 0xffffff : 0x6d4c41));
          roofCone.position.set(bx, h + 2.9, -z - w / 2);
          grp.add(roofCone);
        }
        if (t.deco === 'christmas' && r() < 0.5) {
          // Lichterkette am Dach
          const cols = [0xff3b3b, 0x3bff6b, 0xffd23b, 0x3bb8ff];
          for (let k = 0; k < w; k += 1) {
            const cc = cols[k % 4];
            const bl = new THREE.Mesh(g('rbulb', () => new THREE.SphereGeometry(0.14, 6, 5)), mat(cc, { emissive: cc, emissiveIntensity: 2.5 }));
            bl.position.set(bx - side * (d / 2 + 0.05), h - 0.3 - Math.sin((k / w) * Math.PI) * 0.6, -z - k);
            grp.add(bl);
          }
        }
        if (t.deco === 'halloween' && r() < 0.35) {
          const web = new THREE.Mesh(g('moonwin', () => new THREE.CircleGeometry(1.2, 16)), mat(0xff8a1a, { emissive: 0xff6a00, emissiveIntensity: 1.2 }));
          web.position.set(bx - side * (d / 2 + 0.05), h * 0.7, -z - w / 2);
          web.rotation.y = side * -Math.PI / 2;
          grp.add(web);
        }
        z += w + range(r, 0.5, 3);
      }
    }
    // Brücke über die Gleise
    if (r() < 0.16) {
      const bz = -range(r, 6, CHUNK - 6);
      const deckM = mat(0x7d7f84, { roughness: 0.8 });
      const deck = new THREE.Mesh(g('bridge', () => new THREE.BoxGeometry(34, 1.2, 5)), deckM);
      deck.position.set(0, 8.2, bz);
      deck.castShadow = true;
      grp.add(deck);
      for (const sx of [-1, 1]) {
        const pil = new THREE.Mesh(g('pillar', () => new THREE.BoxGeometry(1.2, 8, 3)), mat(0x9a9ca0));
        pil.position.set(sx * (LANE_W * 1.5 + 2.2), 4, bz);
        pil.castShadow = true;
        grp.add(pil);
      }
      const rail = new THREE.Mesh(g('bridgeRail', () => new THREE.BoxGeometry(34, 0.8, 0.15)), mat(0xd84315));
      rail.position.set(0, 9.2, bz + 2.4);
      grp.add(rail);
      if (t.snowy) {
        const sn = new THREE.Mesh(g('bridgeSnow', () => new THREE.BoxGeometry(34, 0.2, 5.1)), mat(0xffffff));
        sn.position.set(0, 8.9, bz);
        grp.add(sn);
      }
    }
    // Straßenlaternen / Signale
    for (const side of [-1, 1]) {
      if (r() < 0.7) {
        const lz = -range(r, 0, CHUNK);
        const lx = side * (LANE_W * 1.5 + 1.8);
        const pole = new THREE.Mesh(g('lpole', () => new THREE.CylinderGeometry(0.08, 0.1, 5.5, 8)), mat(0x3a3f45, { metalness: 0.6 }));
        pole.position.set(lx, 2.75, lz);
        grp.add(pole);
        const arm = new THREE.Mesh(g('larm', () => new THREE.BoxGeometry(1.2, 0.1, 0.1)), mat(0x3a3f45));
        arm.position.set(lx - side * 0.55, 5.45, lz);
        grp.add(arm);
        const lamp = new THREE.Mesh(g('llamp', () => new THREE.BoxGeometry(0.5, 0.18, 0.3)), mat(0xfff3c4, { emissive: 0xffe9a0, emissiveIntensity: t.night ? 2.5 : 0.4 }));
        lamp.position.set(lx - side * 1.05, 5.35, lz);
        grp.add(lamp);
        if (t.night) {
          const cone = new THREE.Mesh(g('lcone', () => new THREE.ConeGeometry(1.6, 5.2, 16, 1, true)), new THREE.MeshBasicMaterial({ color: 0xffe7a0, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
          cone.position.set(lx - side * 1.05, 2.7, lz);
          grp.add(cone);
        }
        if (t.deco === 'christmas') {
          const wr = new THREE.Mesh(g('lwreath', () => new THREE.TorusGeometry(0.35, 0.1, 8, 16)), mat(0x1b5e20));
          wr.position.set(lx, 3.8, lz);
          wr.rotation.y = Math.PI / 2;
          grp.add(wr);
          const bow = new THREE.Mesh(g('lbow', () => new THREE.SphereGeometry(0.12, 8, 6)), mat(0xd32f2f));
          bow.position.set(lx, 4.1, lz);
          grp.add(bow);
        }
      }
    }
    return { grp, anim };
  }

  buildDeco(grp, anim, r, side, s0) {
    const t = this.theme;
    const dx = () => side * range(r, 6.2, 11);
    const n = irange(r, 2, 4);
    for (let i = 0; i < n; i++) {
      const x = dx(), z = -range(r, 1, CHUNK - 1);
      const k = t.deco;
      if (k === 'christmas') {
        const kind = r();
        if (kind < 0.45) grp.add(xmasTree(r, x, z, range(r, 2.4, 4.2)));
        else if (kind < 0.7) grp.add(snowman(x, z, range(r, 0.9, 1.3)));
        else grp.add(gifts(r, x, z));
      } else if (k === 'halloween') {
        const kind = r();
        if (kind < 0.35) grp.add(jackOLantern(x, z, range(r, 0.6, 1.1), r));
        else if (kind < 0.6) grp.add(gravestone(r, x, z));
        else if (kind < 0.8) grp.add(deadTree(r, x, z));
        else {
          const gh = ghost(x, range(r, 2, 4), z);
          grp.add(gh);
          anim.push({ obj: gh, type: 'ghost', base: gh.position.y, ph: r() * 6 });
        }
        if (r() < 0.25) {
          const bat = makeBat();
          bat.position.set(side * range(r, 3, 10), range(r, 6, 11), z);
          grp.add(bat);
          anim.push({ obj: bat, type: 'bat', base: bat.position.y, bx: bat.position.x, ph: r() * 6 });
        }
      } else if (k === 'easter') {
        const kind = r();
        if (kind < 0.4) grp.add(easterEgg(r, x, z, range(r, 0.8, 1.6)));
        else if (kind < 0.7) {
          const b = bunny(x, z, range(r, 0.8, 1.3), side);
          grp.add(b);
          anim.push({ obj: b, type: 'hop', base: 0, ph: r() * 6 });
        } else grp.add(flowerPatch(r, x, z));
        if (r() < 0.5) grp.add(blossomTree(r, side * range(r, 9, 12), -range(r, 1, CHUNK - 1), 0xffc1dc));
      } else if (k === 'spring') {
        if (r() < 0.55) grp.add(blossomTree(r, x, z, pick(r, [0xffc1dc, 0xffffff, 0xf8bbd0])));
        else grp.add(flowerPatch(r, x, z));
      } else if (k === 'summer') {
        const kind = r();
        if (kind < 0.4) grp.add(palm(r, x, z));
        else if (kind < 0.75) grp.add(leafTree(r, x, z, pick(r, [0x4caf50, 0x388e3c, 0x66bb6a])));
        else grp.add(sunflowers(r, x, z));
      } else if (k === 'autumn') {
        const kind = r();
        if (kind < 0.6) grp.add(leafTree(r, x, z, pick(r, [0xe65100, 0xff8f00, 0xc62828, 0xf9a825, 0x8d6e63])));
        else if (kind < 0.8) grp.add(hayBale(x, z));
        else grp.add(jackOLantern(x, z, range(r, 0.5, 0.8), r, true));
      } else if (k === 'winter') {
        const kind = r();
        if (kind < 0.5) grp.add(snowPine(r, x, z));
        else if (kind < 0.75) grp.add(snowman(x, z, range(r, 0.9, 1.2)));
        else grp.add(deadTree(r, x, z, true));
      }
    }
  }

  update(dt, playerS, time, camera) {
    // Texturen verschieben
    this.trackTex.offset.y = (playerS / this.trackTile) % 1;
    this.groundTex.offset.y = (playerS / (520 / 50)) % 1;
    // Chunks erzeugen / entfernen
    while (this.nextChunk < playerS + VIEW_AHEAD) {
      const c = this.buildChunk(this.nextChunk);
      c.s0 = this.nextChunk;
      this.root.add(c.grp);
      this.chunks.push(c);
      this.nextChunk += CHUNK;
    }
    while (this.chunks.length && this.chunks[0].s0 + CHUNK < playerS - 40) {
      const c = this.chunks.shift();
      this.root.remove(c.grp);
    }
    for (const c of this.chunks) {
      c.grp.position.z = -(c.s0 - playerS);
      for (const a of c.anim) {
        if (a.type === 'ghost') { a.obj.position.y = a.base + Math.sin(time * 2 + a.ph) * 0.4; a.obj.rotation.y = Math.sin(time + a.ph) * 0.5; }
        else if (a.type === 'bat') {
          a.obj.position.y = a.base + Math.sin(time * 3 + a.ph) * 0.8;
          a.obj.position.x = a.bx + Math.sin(time * 1.3 + a.ph) * 2;
          const f = Math.sin(time * 18 + a.ph) * 0.9;
          a.obj.children[1].rotation.z = f; a.obj.children[2].rotation.z = -f;
        } else if (a.type === 'hop') {
          const h = Math.max(0, Math.sin(time * 4 + a.ph));
          a.obj.position.y = h * 0.4;
        }
      }
    }
    // Partikel
    if (this.particles) {
      const p = this.particles.geometry.attributes.position;
      const arr = p.array, v = this.pvel;
      const n = arr.length / 3;
      const sway = this.theme.particles !== 'snow';
      for (let i = 0; i < n; i++) {
        const i3 = i * 3;
        arr[i3] += (v[i3] + (sway ? Math.sin(time * 2 + i) * 0.8 : Math.sin(time + i) * 0.3)) * dt;
        arr[i3 + 1] += v[i3 + 1] * dt;
        arr[i3 + 2] += (v[i3 + 2] + this.speedHint) * dt;
        if (arr[i3 + 1] < 0) arr[i3 + 1] += 22;
        if (arr[i3 + 2] > 12) arr[i3 + 2] -= 100;
        if (arr[i3] > 30) arr[i3] -= 60; else if (arr[i3] < -30) arr[i3] += 60;
      }
      p.needsUpdate = true;
    }
  }
}

// ---------- Material-Caches (wichtig für die Leistung auf dem Handy) ----------
const matCacheS = new Map();
function facadeMaterial(color, seed, night, rx, ry) {
  const key = `f|${color}|${seed}|${night}|${rx}|${ry}`;
  if (matCacheS.has(key)) return matCacheS.get(key);
  const ft = facadeTexture(color, seed, night).clone();
  ft.needsUpdate = true;
  ft.wrapS = ft.wrapT = THREE.RepeatWrapping;
  ft.repeat.set(rx, ry);
  const m = new THREE.MeshStandardMaterial({ map: ft, roughness: 0.85, emissive: night ? 0xffffff : 0x000000, emissiveMap: night ? ft : null, emissiveIntensity: night ? 0.32 : 0 });
  matCacheS.set(key, m);
  return m;
}
function wallMaterials(seed, t) {
  const key = `w|${seed}|${t.name}`;
  if (matCacheS.has(key)) return matCacheS.get(key);
  const wm = new THREE.MeshStandardMaterial({ map: wallTexture(seed, t) });
  const arr = [wm, wm, mat(t.snowy ? 0xffffff : 0x8a8a8a), mat(0x555555), mat(0x888888), mat(0x888888)];
  matCacheS.set(key, arr);
  return arr;
}

// ---------- Deko-Objekte ----------
function at(obj, x, y, z) { obj.position.set(x, y, z); return obj; }
function cast(o) { o.traverse((m) => { if (m.isMesh) m.castShadow = true; }); return o; }

function xmasTree(r, x, z, h) {
  const grp = new THREE.Group();
  const trunk = new THREE.Mesh(g('xtrunk', () => new THREE.CylinderGeometry(0.15, 0.2, 0.6, 8)), mat(0x5d4037));
  trunk.position.y = 0.3;
  grp.add(trunk);
  const green = mat(0x1b6b2f, { roughness: 0.9 });
  const snow = mat(0xffffff);
  for (let i = 0; i < 3; i++) {
    const cone = new THREE.Mesh(g('xcone' + i, () => new THREE.ConeGeometry(1.0 - i * 0.25, 1.1, 10)), green);
    cone.position.y = 0.9 + i * 0.6;
    grp.add(cone);
    const sc = new THREE.Mesh(g('xsnow' + i, () => new THREE.ConeGeometry(0.62 - i * 0.18, 0.4, 10)), snow);
    sc.position.y = 1.3 + i * 0.6;
    grp.add(sc);
  }
  const cols = [0xff1744, 0xffd600, 0x2979ff, 0xff4081, 0x00e676];
  for (let i = 0; i < 12; i++) {
    const a = r() * Math.PI * 2, y = 0.6 + r() * 1.6, rad = (1.0 - (y - 0.4) / 2.4) * 0.95;
    const c = pick(r, cols);
    const b = new THREE.Mesh(g('orn', () => new THREE.SphereGeometry(0.07, 8, 6)), mat(c, { emissive: c, emissiveIntensity: 1.6, metalness: 0.3 }));
    b.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
    grp.add(b);
  }
  const star = new THREE.Mesh(g('star', () => new THREE.OctahedronGeometry(0.2)), mat(0xffd600, { emissive: 0xffc400, emissiveIntensity: 2.5 }));
  star.position.y = 2.75;
  grp.add(star);
  grp.scale.setScalar(h / 2.8);
  return cast(at(grp, x, 0, z));
}

function snowman(x, z, s) {
  const grp = new THREE.Group();
  const w = mat(0xffffff, { roughness: 0.9 });
  [[0.55, 0.5], [0.4, 1.25], [0.28, 1.8]].forEach(([rr, y]) => {
    const b = new THREE.Mesh(g('sm' + rr, () => new THREE.SphereGeometry(rr, 16, 12)), w);
    b.position.y = y;
    grp.add(b);
  });
  const nose = new THREE.Mesh(g('smnose', () => new THREE.ConeGeometry(0.05, 0.25, 8)), mat(0xff6d00));
  nose.rotation.x = Math.PI / 2; nose.position.set(0, 1.8, 0.3);
  grp.add(nose);
  for (const sx of [-0.1, 0.1]) {
    const e = new THREE.Mesh(g('smeye', () => new THREE.SphereGeometry(0.035, 6, 5)), mat(0x111111));
    e.position.set(sx, 1.88, 0.25);
    grp.add(e);
  }
  const hat = new THREE.Mesh(g('smhat', () => new THREE.CylinderGeometry(0.2, 0.2, 0.35, 12)), mat(0x111111));
  hat.position.y = 2.18; grp.add(hat);
  const brim = new THREE.Mesh(g('smbrim', () => new THREE.CylinderGeometry(0.32, 0.32, 0.04, 12)), mat(0x111111));
  brim.position.y = 2.02; grp.add(brim);
  const scarf = new THREE.Mesh(g('smscarf', () => new THREE.TorusGeometry(0.27, 0.07, 8, 16)), mat(0xd32f2f));
  scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.55; grp.add(scarf);
  grp.scale.setScalar(s);
  grp.rotation.y = Math.random() * 0.6 - 0.3 + (x > 0 ? -Math.PI / 2 : Math.PI / 2);
  return cast(at(grp, x, 0, z));
}

function gifts(r, x, z) {
  const grp = new THREE.Group();
  const pal = [['#d32f2f', '#ffd600'], ['#1976d2', '#ffffff'], ['#388e3c', '#d32f2f'], ['#7b1fa2', '#ffd600']];
  const n = irange(r, 2, 4);
  for (let i = 0; i < n; i++) {
    const [a, b] = pick(r, pal);
    const s = range(r, 0.4, 0.8);
    const m = new THREE.Mesh(g('giftB', () => new THREE.BoxGeometry(1, 1, 1)), new THREE.MeshStandardMaterial({ map: giftTexture(a, b) }));
    m.scale.setScalar(s);
    m.position.set(range(r, -0.8, 0.8), s / 2, range(r, -0.8, 0.8));
    m.rotation.y = r() * 3;
    grp.add(m);
  }
  return cast(at(grp, x, 0, z));
}

function jackOLantern(x, z, s, r, plain = false) {
  const grp = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ map: pumpkinFaceTexture(), emissive: plain ? 0x000000 : 0xff6a00, emissiveIntensity: plain ? 0 : 0.5, emissiveMap: plain ? null : pumpkinFaceTexture(), roughness: 0.6 });
  const p = new THREE.Mesh(g('pumpkin', () => new THREE.SphereGeometry(0.6, 18, 12)), m);
  p.scale.set(1.15, 0.85, 1.1);
  p.position.y = 0.5;
  p.rotation.y = (x > 0 ? Math.PI : 0) + Math.PI / 2;
  grp.add(p);
  const stem = new THREE.Mesh(g('pstem', () => new THREE.CylinderGeometry(0.06, 0.09, 0.25, 6)), mat(0x4e7d1f));
  stem.position.y = 1.05;
  grp.add(stem);
  grp.scale.setScalar(s);
  return cast(at(grp, x, 0, z));
}

function gravestone(r, x, z) {
  const grp = new THREE.Group();
  const st = mat(0x8a8d94, { roughness: 0.95 });
  const body = new THREE.Mesh(g('grave', () => new THREE.BoxGeometry(0.9, 1.1, 0.25)), st);
  body.position.y = 0.55;
  grp.add(body);
  const top = new THREE.Mesh(g('graveTop', () => new THREE.CylinderGeometry(0.45, 0.45, 0.25, 16, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2)), st);
  top.position.y = 1.1;
  grp.add(top);
  const cross = new THREE.Mesh(g('graveX', () => new THREE.BoxGeometry(0.08, 0.4, 0.02)), mat(0x333333));
  cross.position.set(0, 0.75, 0.135);
  grp.add(cross);
  const cross2 = new THREE.Mesh(g('graveX2', () => new THREE.BoxGeometry(0.26, 0.08, 0.02)), mat(0x333333));
  cross2.position.set(0, 0.82, 0.135);
  grp.add(cross2);
  grp.rotation.set(range(r, -0.15, 0.15), (x > 0 ? -1 : 1) * Math.PI / 2 + range(r, -0.3, 0.3), range(r, -0.1, 0.1));
  return cast(at(grp, x, 0, z));
}

function deadTree(r, x, z, snowy = false) {
  const grp = new THREE.Group();
  const bark = mat(snowy ? 0x4e3b30 : 0x2e2622, { roughness: 1 });
  const trunk = new THREE.Mesh(g('dtrunk', () => new THREE.CylinderGeometry(0.12, 0.28, 4, 7)), bark);
  trunk.position.y = 2;
  grp.add(trunk);
  for (let i = 0; i < 5; i++) {
    const br = new THREE.Mesh(g('dbranch', () => new THREE.CylinderGeometry(0.03, 0.08, 1.6, 5)), bark);
    const a = r() * Math.PI * 2;
    br.position.set(Math.cos(a) * 0.45, 2.4 + i * 0.35, Math.sin(a) * 0.45);
    br.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
    grp.add(br);
    if (snowy) {
      const sn = new THREE.Mesh(g('dsnow', () => new THREE.BoxGeometry(0.12, 0.05, 1.2)), mat(0xffffff));
      sn.position.copy(br.position).add(new THREE.Vector3(0, 0.08, 0));
      sn.rotation.copy(br.rotation);
      sn.rotation.x += Math.PI / 2;
      grp.add(sn);
    }
  }
  return cast(at(grp, x, 0, z));
}

function ghost(x, y, z) {
  const grp = new THREE.Group();
  const gm = mat(0xf5f5ff, { transparent: true, opacity: 0.82, emissive: 0x8888aa, emissiveIntensity: 0.4 });
  const head = new THREE.Mesh(g('ghead', () => new THREE.SphereGeometry(0.5, 16, 12)), gm);
  head.position.y = 0.5;
  grp.add(head);
  const body = new THREE.Mesh(g('gbody', () => new THREE.ConeGeometry(0.52, 1.3, 16, 1, true)), mat(0xf5f5ff, { transparent: true, opacity: 0.82, side: THREE.DoubleSide, emissive: 0x8888aa, emissiveIntensity: 0.4 }));
  body.rotation.x = Math.PI;
  body.position.y = -0.1;
  grp.add(body);
  for (const sx of [-0.17, 0.17]) {
    const e = new THREE.Mesh(g('geye', () => new THREE.SphereGeometry(0.09, 8, 6)), mat(0x111111));
    e.position.set(sx, 0.6, 0.43);
    e.scale.y = 1.4;
    grp.add(e);
  }
  const mouth = new THREE.Mesh(g('gmouth', () => new THREE.SphereGeometry(0.08, 8, 6)), mat(0x111111));
  mouth.position.set(0, 0.33, 0.46);
  mouth.scale.set(1, 1.5, 0.5);
  grp.add(mouth);
  grp.rotation.y = x > 0 ? -1.2 : 1.2;
  return at(grp, x, y, z);
}

function makeBat() {
  const grp = new THREE.Group();
  const bm = mat(0x1a1a1a);
  const body = new THREE.Mesh(g('batb', () => new THREE.SphereGeometry(0.18, 8, 6)), bm);
  grp.add(body);
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    const wing = new THREE.Mesh(g('batw', () => {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0); sh.lineTo(0.7, 0.25); sh.lineTo(0.55, -0.05); sh.lineTo(0.4, 0.05); sh.lineTo(0.25, -0.1); sh.lineTo(0, -0.05);
      return new THREE.ShapeGeometry(sh);
    }), mat(0x1a1a1a, { side: THREE.DoubleSide }));
    wing.scale.x = s;
    wing.rotation.x = -Math.PI / 2;
    pivot.add(wing);
    grp.add(pivot);
  }
  return grp;
}

function easterEgg(r, x, z, s) {
  const m = new THREE.Mesh(g('egg', () => new THREE.SphereGeometry(0.5, 20, 16)), new THREE.MeshStandardMaterial({ map: eggTexture(irange(r, 1, 8)), roughness: 0.45 }));
  m.scale.set(s, s * 1.35, s);
  m.position.set(x, s * 0.62, z);
  m.rotation.set(range(r, -0.2, 0.2), r() * 6, range(r, -0.2, 0.2));
  m.castShadow = true;
  return m;
}

function bunny(x, z, s, side) {
  const grp = new THREE.Group();
  const fur = mat(0xf5f0ea, { roughness: 1 });
  const body = new THREE.Mesh(g('bbody', () => new THREE.SphereGeometry(0.45, 16, 12)), fur);
  body.scale.set(1, 1.1, 1.2);
  body.position.y = 0.45;
  grp.add(body);
  const head = new THREE.Mesh(g('bhead', () => new THREE.SphereGeometry(0.3, 16, 12)), fur);
  head.position.set(0, 0.95, 0.3);
  grp.add(head);
  for (const sx of [-0.1, 0.1]) {
    const ear = new THREE.Mesh(g('bear', () => new THREE.CapsuleGeometry(0.07, 0.45, 4, 8)), fur);
    ear.position.set(sx, 1.4, 0.25);
    ear.rotation.z = sx * -1.5;
    grp.add(ear);
    const inner = new THREE.Mesh(g('bearin', () => new THREE.CapsuleGeometry(0.04, 0.35, 4, 8)), mat(0xf8bbd0));
    inner.position.set(sx, 1.4, 0.3);
    inner.rotation.z = sx * -1.5;
    grp.add(inner);
    const eye = new THREE.Mesh(g('beye', () => new THREE.SphereGeometry(0.04, 6, 5)), mat(0x111111));
    eye.position.set(sx * 1.1, 1.0, 0.56);
    grp.add(eye);
  }
  const nose = new THREE.Mesh(g('bnose', () => new THREE.SphereGeometry(0.04, 6, 5)), mat(0xff80ab));
  nose.position.set(0, 0.92, 0.6);
  grp.add(nose);
  const tail = new THREE.Mesh(g('btail', () => new THREE.SphereGeometry(0.13, 8, 6)), mat(0xffffff));
  tail.position.set(0, 0.4, -0.55);
  grp.add(tail);
  grp.scale.setScalar(s);
  grp.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
  const wrap = new THREE.Group();
  wrap.add(grp);
  return cast(at(wrap, x, 0, z));
}

function flowerPatch(r, x, z) {
  const grp = new THREE.Group();
  const cols = [0xff4081, 0xffeb3b, 0xffffff, 0xba68c8, 0xff7043, 0x4fc3f7];
  for (let i = 0; i < 9; i++) {
    const fx = range(r, -1.2, 1.2), fz = range(r, -1.2, 1.2);
    const stem = new THREE.Mesh(g('fstem', () => new THREE.CylinderGeometry(0.02, 0.02, 0.5, 4)), mat(0x388e3c));
    stem.position.set(fx, 0.25, fz);
    grp.add(stem);
    const c = pick(r, cols);
    const bloom = new THREE.Mesh(g('fbloom', () => new THREE.SphereGeometry(0.12, 8, 6)), mat(c));
    bloom.scale.y = 0.6;
    bloom.position.set(fx, 0.52, fz);
    grp.add(bloom);
  }
  return at(grp, x, 0, z);
}

function blossomTree(r, x, z, color) {
  const grp = new THREE.Group();
  const trunk = new THREE.Mesh(g('btrunk', () => new THREE.CylinderGeometry(0.18, 0.28, 2.4, 8)), mat(0x6d4c41));
  trunk.position.y = 1.2;
  grp.add(trunk);
  const lm = mat(color, { roughness: 0.9 });
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Mesh(g('blos', () => new THREE.IcosahedronGeometry(0.9, 1)), lm);
    b.position.set(range(r, -0.8, 0.8), 2.7 + range(r, -0.3, 0.6), range(r, -0.8, 0.8));
    b.scale.setScalar(range(r, 0.8, 1.3));
    grp.add(b);
  }
  return cast(at(grp, x, 0, z));
}

function leafTree(r, x, z, color) {
  const grp = new THREE.Group();
  const trunk = new THREE.Mesh(g('ltrunk', () => new THREE.CylinderGeometry(0.2, 0.3, 2.6, 8)), mat(0x5d4037));
  trunk.position.y = 1.3;
  grp.add(trunk);
  const lm = mat(color, { roughness: 0.85, flatShading: true });
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(g('leafb', () => new THREE.IcosahedronGeometry(1.1, 0)), lm);
    b.position.set(range(r, -0.7, 0.7), 3.0 + range(r, -0.3, 0.8), range(r, -0.7, 0.7));
    b.scale.setScalar(range(r, 0.8, 1.25));
    b.rotation.set(r() * 3, r() * 3, 0);
    grp.add(b);
  }
  return cast(at(grp, x, 0, z));
}

function palm(r, x, z) {
  const grp = new THREE.Group();
  const bark = mat(0x8d6e63, { roughness: 1 });
  let px = 0, py = 0;
  const lean = range(r, -0.25, 0.25);
  for (let i = 0; i < 7; i++) {
    const seg = new THREE.Mesh(g('palmseg', () => new THREE.CylinderGeometry(0.16, 0.2, 0.75, 7)), bark);
    px += lean * 0.3 * i * 0.3;
    seg.position.set(px, py + 0.37, 0);
    seg.rotation.z = -lean * 0.4;
    grp.add(seg);
    py += 0.7;
  }
  const lm = mat(0x2e9d4a, { side: THREE.DoubleSide, roughness: 0.8 });
  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.Mesh(g('palmleaf', () => {
      const gg = new THREE.PlaneGeometry(0.6, 2.4, 1, 4);
      const p = gg.attributes.position;
      for (let k = 0; k < p.count; k++) { const yy = p.getY(k); p.setZ(k, -Math.pow((yy + 1.2) / 2.4, 2) * 0.9); }
      gg.translate(0, 1.2, 0);
      return gg;
    }), lm);
    leaf.position.set(px, py, 0);
    leaf.rotation.set(0, (i / 7) * Math.PI * 2, 1.1);
    leaf.rotation.order = 'YZX';
    grp.add(leaf);
  }
  for (let i = 0; i < 3; i++) {
    const nut = new THREE.Mesh(g('nut', () => new THREE.SphereGeometry(0.13, 8, 6)), mat(0x5d4037));
    nut.position.set(px + Math.cos(i * 2) * 0.18, py - 0.15, Math.sin(i * 2) * 0.18);
    grp.add(nut);
  }
  return cast(at(grp, x, 0, z));
}

function sunflowers(r, x, z) {
  const grp = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const h = range(r, 1.2, 2.0);
    const fx = range(r, -1, 1), fz = range(r, -1, 1);
    const stem = new THREE.Mesh(g('sfstem', () => new THREE.CylinderGeometry(0.04, 0.05, 1, 5)), mat(0x558b2f));
    stem.scale.y = h;
    stem.position.set(fx, h / 2, fz);
    grp.add(stem);
    const petals = new THREE.Mesh(g('sfpet', () => new THREE.CylinderGeometry(0.35, 0.35, 0.05, 12)), mat(0xffd600));
    petals.position.set(fx, h, fz);
    petals.rotation.x = Math.PI / 2 - 0.3;
    grp.add(petals);
    const center = new THREE.Mesh(g('sfcen', () => new THREE.CylinderGeometry(0.16, 0.16, 0.08, 12)), mat(0x4e342e));
    center.position.set(fx, h, fz + 0.03);
    center.rotation.x = Math.PI / 2 - 0.3;
    grp.add(center);
  }
  grp.rotation.y = x > 0 ? -Math.PI / 2 : Math.PI / 2;
  return at(grp, x, 0, z);
}

function hayBale(x, z) {
  const m = new THREE.Mesh(g('hay', () => new THREE.CylinderGeometry(0.7, 0.7, 1.2, 16)), mat(0xd4a64a, { roughness: 1 }));
  m.rotation.z = Math.PI / 2;
  m.position.set(x, 0.7, z);
  m.castShadow = true;
  return m;
}

function snowPine(r, x, z) {
  const grp = new THREE.Group();
  const trunk = new THREE.Mesh(g('ptrunk', () => new THREE.CylinderGeometry(0.15, 0.2, 0.8, 7)), mat(0x5d4037));
  trunk.position.y = 0.4;
  grp.add(trunk);
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Mesh(g('pcone' + i, () => new THREE.ConeGeometry(1.3 - i * 0.28, 1.2, 9)), mat(0x24563a, { flatShading: true }));
    c.position.y = 1.1 + i * 0.7;
    grp.add(c);
    const s = new THREE.Mesh(g('pscone' + i, () => new THREE.ConeGeometry(0.85 - i * 0.2, 0.5, 9)), mat(0xffffff));
    s.position.y = 1.55 + i * 0.7;
    grp.add(s);
  }
  grp.scale.setScalar(range(r, 0.9, 1.5));
  return cast(at(grp, x, 0, z));
}
