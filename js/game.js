// Spiel-Kern: Szene, Spieler-Physik, Kollisionen, Power-ups, Kommissar, Kamera, Rennen.
import * as THREE from 'three';
import { Track, LANES, TRAIN_H, TRAIN_W, RAMP_LEN, JET_Y, CAR_LEN, speedAt } from './track.js';
import { Scenery } from './scenery.js';
import { Character, buildSkateboard } from './character.js';
import { THEMES } from './themes.js';
import { getSkin, getBoard, POLICE } from './skins.js';
import { save, persist } from './save.js';
import { sfx, startMusic } from './audio.js';
import { clamp, damp, lerp } from './util.js';
import { labelTexture } from './textures.js';

const GRAV = 40;
const JUMP_V = Math.sqrt(2 * GRAV * 1.45);
const SUPER_V = Math.sqrt(2 * GRAV * 4.9);
const ROLL_TIME = 0.62;
const LANE_SPEED = 19;
const P_HALF = 0.28;

export const UPGRADE_INFO = {
  magnet: { name: 'Münzmagnet', base: 10, per: 2.5, icon: '🧲' },
  shoes: { name: 'Sprungschuhe', base: 10, per: 2.5, icon: '👟' },
  multi: { name: '2x Punkte', base: 10, per: 2.5, icon: '✖️' },
  jetpack: { name: 'Jetpack', base: 6, per: 1.2, icon: '🚀' },
  board: { name: 'Skateboard', base: 25, per: 5, icon: '🛹' },
};
export const UPGRADE_COST = [400, 1200, 2800, 6000, 12000];
export const MAX_UPGRADE = 5;
export function powerDuration(kind) {
  const u = UPGRADE_INFO[kind];
  return u.base + u.per * (save.upgrades[kind] || 0);
}

export class Game {
  constructor(canvas, cb) {
    this.cb = cb;
    this.mobile = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: !this.mobile || devicePixelRatio < 2, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, this.mobile ? 1.6 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 600);
    this.clock = new THREE.Clock();
    this.time = 0;
    this.state = 'menu';
    this.view = 'menu';
    this.mode = 'endless';
    this.shake = 0;
    this.camY = 0;
    this.player = null;
    this.opp = null;
    this.particles = [];
    this.resize();
    addEventListener('resize', () => this.resize());
    this.setTheme(this.resolveTheme(), true);
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  resolveTheme() {
    return save.theme === 'auto' ? this.cb.autoTheme() : save.theme;
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Hochformat: etwas weiterer Blickwinkel
    this.baseFov = w < h ? 72 : 60;
    this.camera.updateProjectionMatrix();
  }

  setTheme(key, force = false) {
    if (!THEMES[key]) key = 'summer';
    if (this.themeKey === key && !force) return;
    this.themeKey = key;
    this.theme = THEMES[key];
    if (this.scenery) this.scenery.dispose();
    this.scenery = new Scenery(this.scene, this.theme, this.mobile);
    this.buildMenuScene();
    startMusic(key);
  }

  // ---------- Menü ----------
  buildMenuScene() {
    if (this.track) { this.track.dispose(); this.track = null; }
    this.clearRunObjects();
    this.track = new Track(this.scene, this.theme, 4242, 'endless');
    this.track.coins.length = 0;
    // Deko-Züge hinter der Figur
    this.track.addTrain(0, 7, CAR_LEN * 3, false, false);
    this.track.addTrain(2, 16, CAR_LEN * 2, true, false);
    this.track.genS = 1e9;
    this.ps = 0;
    this.setPlayerSkin(save.skin);
    this.state = 'menu';
    this.scenery.update(0, 0, 0, this.camera);
  }

  clearRunObjects() {
    if (this.char) { this.scene.remove(this.char.root); this.char = null; }
    if (this.police) { this.scene.remove(this.police.root); this.police = null; }
    if (this.oppChar) { this.scene.remove(this.oppChar.root); this.oppChar = null; }
    if (this.boardMesh) { this.boardMesh.parent && this.boardMesh.parent.remove(this.boardMesh); this.boardMesh = null; }
    for (const p of this.particles) this.scene.remove(p.mesh);
    this.particles = [];
  }

  setPlayerSkin(id) {
    if (this.char) this.scene.remove(this.char.root);
    this.char = new Character(getSkin(id));
    this.scene.add(this.char.root);
    this.attachBoard();
  }

  previewSkin(skin) {
    if (this.state !== 'menu') return;
    if (this.char) this.scene.remove(this.char.root);
    this.char = new Character(skin);
    this.scene.add(this.char.root);
    this.attachBoard();
  }

  attachBoard(boardId = save.board) {
    if (this.boardMesh && this.boardMesh.parent) this.boardMesh.parent.remove(this.boardMesh);
    this.boardMesh = buildSkateboard(getBoard(boardId));
    this.boardMesh.visible = false;
    this.char.root.add(this.boardMesh);
  }

  previewBoard(id) {
    this.attachBoard(id);
    this.boardMesh.visible = true;
    this.previewBoardOn = true;
  }

  setView(v) {
    this.view = v;
    if (v !== 'shop-board' && this.boardMesh) { this.boardMesh.visible = false; this.previewBoardOn = false; }
  }

  // ---------- Lauf starten ----------
  start(mode = 'endless', opts = {}) {
    this.mode = mode;
    if (this.track) this.track.dispose();
    this.clearRunObjects();
    const seed = opts.seed ?? Math.floor(Math.random() * 1e9);
    this.track = new Track(this.scene, this.theme, seed, mode, { raceLen: opts.raceLen });
    this.raceLen = opts.raceLen || 0;
    this.setPlayerSkin(save.skin);
    this.char.root.rotation.y = 0;
    this.p = {
      s: 0, lane: 1, prevLane: 1, x: 0, prevX: 0, prevS: 0, y: 0, vy: 0, grounded: true,
      rollT: 0, rollQueued: false, jumpT: 0, superJump: false,
      stumbleT: 0, stumbleAnim: 0, sideGrace: 0, invulnT: 0, boardT: 0,
      magnetT: 0, shoesT: 0, multiT: 0, jetT: 0, penaltyT: 0, slowT: 0,
      overlapping: false, support: 0,
    };
    this.score = 0;
    this.coins = 0;
    this.distance = 0;
    this.revives = 0;
    this.runTime = 0;
    this.deadT = 0;
    this.camY = 0;
    this.policeGap = 3.2;
    this.policeX = 0;
    this.policeY = 0;
    this.startDelay = 2.2;
    if (mode === 'endless') {
      this.police = new Character(POLICE);
      this.police.root.scale.setScalar(1.02);
      this.scene.add(this.police.root);
      setTimeout(() => sfx.whistle(), 300);
    }
    if (mode === 'race') {
      this.opp = { s: 0, x: 0, y: 0, a: 'run', tS: 0, tX: 0, tY: 0, finished: false, name: opts.oppName || 'Gegner', board: false };
      this.oppChar = new Character(getSkin(opts.oppSkin));
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(this.opp.name), depthTest: false, transparent: true }));
      label.scale.set(2.2, 0.55, 1);
      label.position.y = 2.5;
      label.renderOrder = 10;
      this.oppChar.root.add(label);
      this.oppBoard = buildSkateboard(getBoard(opts.oppBoard || 'b_classic'));
      this.oppBoard.visible = false;
      this.oppChar.root.add(this.oppBoard);
      this.scene.add(this.oppChar.root);
      this.state = 'countdown';
      this.countdown = 3.2;
      this.raceTime = 0;
      this.finished = false;
    } else {
      this.state = 'play';
    }
    this.track.generate(0);
  }

  // ---------- Eingaben ----------
  action(a) {
    if (a === 'pause') { this.cb.onPauseKey(); return; }
    if (this.state !== 'play') return;
    const p = this.p;
    if (p.penaltyT > 0) return;
    if (a === 'left' || a === 'right') {
      const nl = clamp(p.lane + (a === 'left' ? -1 : 1), 0, 2);
      if (nl !== p.lane) {
        p.prevLane = p.lane;
        p.lane = nl;
        sfx.lane();
      } else {
        // Gegen die Wand gewischt – kleiner Wackler
        this.shake = Math.max(this.shake, 0.15);
      }
    } else if (a === 'up') {
      if (p.jetT > 0) return;
      if (p.grounded) {
        p.superJump = p.shoesT > 0;
        p.vy = p.superJump ? SUPER_V : JUMP_V;
        p.grounded = false;
        p.rollT = 0;
        p.jumpT = 0;
        p.superJump ? sfx.superJump() : sfx.jump();
      }
    } else if (a === 'down') {
      if (p.jetT > 0) return;
      if (p.grounded) {
        if (p.rollT <= 0) sfx.roll();
        p.rollT = ROLL_TIME;
      } else {
        p.vy = Math.min(p.vy, -24);
        p.rollQueued = true;
        sfx.roll();
      }
    } else if (a === 'board') {
      this.useBoard();
    }
  }

  useBoard() {
    const p = this.p;
    if (this.state !== 'play' || p.boardT > 0) return false;
    if (save.skateboards <= 0) { this.cb.toast('Keine Skateboards mehr – kauf welche im Shop!'); sfx.error(); return false; }
    save.skateboards--;
    persist();
    p.boardT = powerDuration('board');
    sfx.board();
    this.cb.toast('🛹 Skateboard aktiv!');
    return true;
  }

  // ---------- Hauptschleife ----------
  loop() {
    requestAnimationFrame(this.loop);
    let dt = this.clock.getDelta();
    if (dt > 0.05) dt = 0.05;
    this.time += dt;
    if (this.state === 'paused') { this.renderer.render(this.scene, this.camera); return; }
    try {
      if (this.state === 'play') this.updatePlay(dt);
      else if (this.state === 'countdown') this.updateCountdown(dt);
      else if (this.state === 'dead') this.updateDead(dt);
      else if (this.state === 'finished') this.updateFinished(dt);
      this.updateVisuals(dt);
    } catch (e) {
      console.error(e);
    }
    this.renderer.render(this.scene, this.camera);
  }

  updateCountdown(dt) {
    const before = Math.ceil(this.countdown);
    this.countdown -= dt;
    const after = Math.ceil(this.countdown);
    if (after !== before && after > 0) { sfx.count(); this.cb.countdown(after); }
    if (this.countdown <= 0) {
      this.state = 'play';
      sfx.go();
      this.cb.countdown('LOS!');
    }
    this.updateOpponent(dt, false);
  }

  updatePlay(dt) {
    const p = this.p, tr = this.track;
    this.runTime += dt;
    if (this.mode === 'race') this.raceTime += dt;
    let v = tr.speedAt(p.s);
    if (p.jetT > 0) v *= 1.12;
    if (p.slowT > 0) { p.slowT -= dt; v *= 0.65; }
    if (p.penaltyT > 0) {
      p.penaltyT -= dt;
      v = 0;
      if (p.penaltyT <= 0) { p.invulnT = 2; p.rollT = 0; }
    }
    this.speed = v;
    p.prevS = p.s;
    p.prevX = p.x;
    const ds = v * dt;
    p.s += ds;
    this.distance = p.s;
    // Spurwechsel
    const tx = LANES[p.lane];
    const dx = tx - p.x;
    const stepX = LANE_SPEED * dt;
    p.x = Math.abs(dx) <= stepX ? tx : p.x + Math.sign(dx) * stepX;

    // Vertikal
    const tol = 0.35 + ds * 0.6;
    if (p.jetT > 0) {
      p.jetT -= dt;
      p.y = damp(p.y, JET_Y, 4, dt);
      p.vy = 0;
      p.grounded = false;
      if (p.jetT <= 0) { p.invulnT = Math.max(p.invulnT, 1.6); this.cb.toast('Landung!'); }
    } else {
      const support = this.supportAt(p.x, p.s, p.y + tol);
      p.support = support;
      if (p.grounded && p.y > support + 0.05) p.grounded = false;
      if (!p.grounded) {
        p.vy -= GRAV * dt;
        p.y += p.vy * dt;
        if (p.y <= support) {
          p.y = support;
          p.vy = 0;
          p.grounded = true;
          sfx.land();
          if (p.rollQueued) { p.rollT = ROLL_TIME; p.rollQueued = false; }
        }
      } else p.y = support;
    }
    if (p.rollT > 0) p.rollT -= dt;
    if (!p.grounded) p.jumpT += dt;

    tr.update(dt, p.s);
    tr.generate(p.s);
    this.collide(dt);
    this.pickups(dt);

    // Timer
    for (const k of ['magnetT', 'shoesT', 'multiT', 'boardT']) if (p[k] > 0) p[k] = Math.max(0, p[k] - dt);
    if (p.sideGrace > 0) p.sideGrace -= dt;
    if (p.stumbleT > 0) p.stumbleT -= dt;
    if (p.stumbleAnim > 0) p.stumbleAnim -= dt;
    if (p.invulnT > 0) {
      p.invulnT -= dt;
      if (p.invulnT <= 0.1 && p.overlapping) p.invulnT = 0.1;
    }
    const mult = p.multiT > 0 ? 2 : 1;
    this.mult = mult;
    this.score += ds * mult;

    // Kommissar
    if (this.mode === 'endless') {
      this.startDelay -= dt;
      const target = p.stumbleT > 0 ? 3.4 : this.startDelay > 0 ? 3.2 : 30;
      this.policeGap = damp(this.policeGap, target, p.stumbleT > 0 ? 4 : 0.6, dt);
    }

    // Ziel
    if (this.mode === 'race') {
      this.updateOpponent(dt, true);
      if (!this.finished && p.s >= this.raceLen) this.finishRace(true);
    }
    this.cb.hud(this.hudState());
  }

  supportAt(x, s, maxH) {
    let h = 0;
    for (const o of this.track.objs) {
      if (o.type !== 'train') continue;
      if (Math.abs(LANES[o.lane] - x) > TRAIN_W / 2 + 0.05) continue;
      let sh = -1;
      if (s >= o.s0 - 0.2 && s <= o.s1) sh = TRAIN_H;
      else if (o.ramp && s >= o.s0 - RAMP_LEN && s < o.s0) sh = TRAIN_H * (s - (o.s0 - RAMP_LEN)) / RAMP_LEN;
      const lim = s < o.s0 - 0.2 ? maxH + 0.9 : maxH;
      if (sh >= 0 && sh <= lim && sh > h) h = sh;
    }
    return h;
  }

  collide() {
    const p = this.p;
    const top = p.y + (p.rollT > 0 ? 0.85 : 1.65);
    p.overlapping = false;
    for (const o of this.track.objs) {
      if (o.type === 'finish') continue;
      const lx = LANES[o.lane];
      const half = o.type === 'train' ? TRAIN_W / 2 : 1.12;
      if (Math.abs(p.x - lx) > half + P_HALF) continue;
      const s0 = o.type === 'train' && o.ramp ? o.s0 - RAMP_LEN : o.s0;
      if (p.s + 0.3 < s0 || p.s - 0.3 > o.s1) continue;
      let hb = 0, ht = 0;
      if (o.type === 'train') {
        if (p.s + 0.3 >= o.s0) ht = TRAIN_H;
        else ht = TRAIN_H * clamp((p.s + 0.3 - (o.s0 - RAMP_LEN)) / RAMP_LEN, 0, 1);
      } else if (o.type === 'low') ht = 1.0;
      else if (o.type === 'high') { hb = 1.32; ht = 3.0; }
      else if (o.type === 'wall') ht = 2.55;
      const tolTop = o.type === 'train' ? 0.45 : o.type === 'low' ? 0.45 : 0.15;
      if (!(top > hb + 0.05 && p.y < ht - tolTop)) continue;
      // Rampe von vorne ist begehbar
      if (o.type === 'train' && o.ramp && p.s + 0.3 < o.s0 && (ht < 1.2 || p.y >= ht - 0.9)) continue;
      p.overlapping = true;
      if (p.invulnT > 0 || p.jetT > 0 || p.penaltyT > 0) continue;
      const wasOverlapX = Math.abs(p.prevX - lx) <= half + P_HALF;
      const front = o.type === 'train' && o.ramp ? o.s0 : o.prevS0;
      const frontal = wasOverlapX && p.prevS + 0.3 <= front + 0.35 + Math.abs(o.prevS0 - o.s0);
      const side = !wasOverlapX;
      if (p.boardT > 0) { this.breakBoard(); return; }
      if (side) {
        if (p.sideGrace > 0) continue;
        this.stumble();
        return;
      }
      if (frontal || o.type !== 'train') { this.crash(o); return; }
      // überlappt schon länger (z.B. von einem Dach gefallen) -> seitlich wegstolpern
      if (p.sideGrace <= 0) { this.stumble(); return; }
    }
  }

  stumble() {
    const p = this.p;
    sfx.stumble();
    this.shake = 0.35;
    p.stumbleAnim = 0.45;
    p.sideGrace = 0.5;
    const back = p.prevLane;
    p.prevLane = p.lane;
    p.lane = back;
    if (this.mode === 'race') { p.slowT = 0.7; return; }
    if (p.stumbleT > 0) { this.crash(null, true); return; }
    p.stumbleT = 5;
    sfx.whistle();
    this.cb.toast('Vorsicht! Der Kommissar ist dicht hinter dir!');
  }

  breakBoard() {
    const p = this.p;
    p.boardT = 0;
    p.invulnT = 1.6;
    sfx.boardBreak();
    this.shake = 0.4;
    this.burst(p.x, p.y + 0.3, 0xffcc66, 26);
    this.cb.toast('Skateboard kaputt – du lebst noch!');
  }

  crash(o, caught = false) {
    const p = this.p;
    sfx.crash();
    this.shake = 0.7;
    this.burst(p.x, p.y + 1, 0xffffff, 18);
    if (this.mode === 'race') {
      p.penaltyT = 1.6;
      p.vy = 0;
      return;
    }
    this.state = 'dead';
    this.deadT = 0;
    this.caught = caught;
    p.rollT = 0;
  }

  revive() {
    const p = this.p;
    this.revives++;
    this.state = 'play';
    p.invulnT = 3;
    p.stumbleT = 0;
    p.vy = 0;
    this.policeGap = 6;
    this.startDelay = 0;
    if (p.y < 0.5) p.grounded = true;
    sfx.powerup();
  }

  updateDead(dt) {
    this.deadT += dt;
    this.policeGap = damp(this.policeGap, 1.0, 3, dt);
    if (this.deadT > 1.5 && !this.goShown) {
      this.goShown = true;
      this.cb.gameOver(this.runResult());
    }
  }

  runResult() {
    return { score: Math.floor(this.score), coins: this.coins, distance: Math.floor(this.distance), revives: this.revives };
  }

  pickups(dt) {
    const p = this.p, tr = this.track;
    const mag = p.magnetT > 0;
    const k = Math.min(1, dt * 12);
    for (const c of tr.coins) {
      if (!c.alive) continue;
      const d = c.s - p.s;
      if (d > 16 || d < -2) continue;
      if (mag && !c.fly && d < 14 && d > -1) c.fly = true;
      if (c.fly) {
        c.s += (p.s - c.s) * k + (this.speed || 0) * dt * 0.5;
        c.x += (p.x - c.x) * k;
        c.y += (p.y + 0.9 - c.y) * k;
      }
      if (Math.abs(c.s - p.s) < 0.9 && Math.abs(c.x - p.x) < 0.95 && c.y > p.y - 0.35 && c.y < p.y + 1.95) {
        c.alive = false;
        this.coins++;
        this.score += 10 * (this.mult || 1);
        sfx.coin();
      }
    }
    for (const pu of tr.powerups) {
      if (!pu.alive) continue;
      if (Math.abs(pu.s - p.s) < 1.1 && Math.abs(LANES[pu.lane] - p.x) < 1.0 && pu.y > p.y - 0.4 && pu.y < p.y + 2.1) {
        pu.alive = false;
        this.applyPowerup(pu.kind);
      }
    }
  }

  applyPowerup(kind) {
    const p = this.p;
    sfx.powerup();
    this.burst(p.x, p.y + 1, 0xffffff, 14);
    const dur = powerDuration(kind);
    if (kind === 'magnet') { p.magnetT = dur; this.cb.toast('🧲 Münzmagnet!'); }
    else if (kind === 'shoes') { p.shoesT = dur; this.cb.toast('👟 Sprungschuhe! Jetzt kommst du auf die Züge!'); }
    else if (kind === 'multi') { p.multiT = dur; this.cb.toast('✖️ Doppelte Punkte!'); }
    else if (kind === 'jetpack') {
      p.jetT = dur;
      p.rollT = 0;
      sfx.jet();
      this.cb.toast('🚀 Jetpack!');
      // Münzen in der Luft
      const v = this.track.speedAt(p.s) * 1.12;
      let lane = p.lane, i = 0;
      for (let cs = p.s + 18; cs < p.s + v * dur - 10; cs += 2.6, i++) {
        if (i % 12 === 0) lane = clamp(lane + (Math.random() < 0.5 ? -1 : 1), 0, 2);
        this.track.coins.push({ lane, x: LANES[lane], s: cs, y: JET_Y + 0.8, alive: true, fly: false });
      }
      this.track.coins.sort((a, b) => a.s - b.s);
    }
  }

  // ---------- Rennen ----------
  setOpponentState(d) {
    if (!this.opp) return;
    this.opp.tS = d.s; this.opp.tX = d.x; this.opp.tY = d.y; this.opp.a = d.a; this.opp.board = !!d.b;
    this.opp.lastUpdate = this.time;
  }

  updateOpponent(dt, running) {
    const o = this.opp;
    if (!o) return;
    if (running && !o.finished) {
      // Vorhersage + Korrektur
      o.s += speedAt(o.s, 'race') * dt * (o.a === 'crash' ? 0 : 1);
      o.s = lerp(o.s, o.tS, Math.min(1, dt * 4));
    }
    o.x = damp(o.x, o.tX, 12, dt);
    o.y = damp(o.y, o.tY, 14, dt);
  }

  opponentFinished(time) {
    if (!this.opp) return;
    this.opp.finished = true;
    this.opp.finishTime = time;
    if (!this.finished) this.finishRace(false);
  }

  finishRace(iFinished) {
    this.finished = true;
    this.state = 'finished';
    this.finishT = 0;
    const myTime = this.raceTime;
    let won;
    if (iFinished) {
      won = !(this.opp.finished && this.opp.finishTime < myTime);
      this.cb.raceFinishedLocal(myTime);
    } else won = false;
    this.raceWon = won;
    won ? sfx.win() : sfx.lose();
    setTimeout(() => this.cb.raceEnd({ won, time: myTime, coins: this.coins, oppName: this.opp.name }), 1600);
  }

  updateFinished(dt) {
    this.finishT += dt;
    const p = this.p;
    const v = Math.max(0, 14 - this.finishT * 10);
    p.s += v * dt;
    this.track.update(dt, p.s);
    this.updateOpponent(dt, true);
  }

  hudState() {
    const p = this.p;
    return {
      score: this.score, coins: this.coins, mult: this.mult || 1,
      magnet: p.magnetT / powerDuration('magnet'), shoes: p.shoesT / powerDuration('shoes'),
      multi: p.multiT / powerDuration('multi'), jetpack: p.jetT / powerDuration('jetpack'), board: p.boardT / powerDuration('board'),
      boards: save.skateboards, mode: this.mode,
      race: this.mode === 'race' ? { me: p.s / this.raceLen, opp: this.opp.s / this.raceLen, left: Math.max(0, this.raceLen - p.s) } : null,
    };
  }

  // ---------- Effekte ----------
  burst(x, y, color, n) {
    const geo = this.burstGeo || (this.burstGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12));
    const m = new THREE.MeshBasicMaterial({ color, transparent: true });
    for (let i = 0; i < n; i++) {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, 0);
      this.scene.add(mesh);
      this.particles.push({ mesh, vx: (Math.random() - 0.5) * 8, vy: Math.random() * 7 + 1, vz: (Math.random() - 0.5) * 8, life: 0.7, mat: m });
    }
  }

  // ---------- Darstellung ----------
  updateVisuals(dt) {
    const cam = this.camera;
    const sc = this.scenery;
    if (this.state === 'menu') {
      sc.speedHint = 0;
      sc.update(dt, 0, this.time, cam);
      this.track.render(0, this.time);
      const ch = this.char;
      ch.root.position.set(0, 0, 0);
      ch.root.rotation.y = Math.PI + Math.sin(this.time * 0.4) * 0.35;
      if (this.view === 'shop-board' && this.boardMesh) {
        this.boardMesh.visible = true;
        this.boardMesh.position.set(0, 0.12, 0);
        ch.animate('ride', dt);
      } else ch.animate('menu', dt);
      const shop = this.view.startsWith('shop');
      const portrait = innerWidth < innerHeight;
      const tx = shop ? (portrait ? 0 : 0.9) : (portrait ? 0 : -0.75);
      const ty = shop ? (portrait ? 0.35 : 0.2) : (portrait ? 0.3 : 0);
      if (shop && portrait) {
        // Figur im oberen Bildbereich über dem Shop-Panel zeigen
        cam.position.set(0.3, 1.25, 6.4);
        cam.lookAt(0, 0.95, 0);
        cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.27, innerWidth, innerHeight);
      } else {
        cam.clearViewOffset();
        cam.position.set(tx + 0.3, 1.55 + ty, portrait ? 4.6 : 4.0);
        cam.lookAt(tx, 1.0 + ty, 0);
      }
      cam.fov = this.baseFov - 8;
      cam.updateProjectionMatrix();
      return;
    }
    const p = this.p;
    if (cam.view && cam.view.enabled) cam.clearViewOffset();
    sc.speedHint = this.state === 'play' ? this.speed || 0 : 0;
    sc.update(dt, p.s, this.time, cam);
    this.track.render(p.s, this.time);

    // Spielerfigur
    const ch = this.char;
    ch.root.position.set(p.x, p.y, 0);
    ch.root.rotation.y = 0;
    const tilt = (LANES[p.lane] - p.x) * -0.08;
    ch.root.rotation.z = tilt;
    ch.setSuperShoes(p.shoesT > 0);
    const onBoard = p.boardT > 0;
    this.boardMesh.visible = onBoard;
    if (onBoard) {
      this.boardMesh.position.set(0, 0.11, 0);
      this.boardMesh.rotation.set(p.grounded ? 0 : -0.25, 0, 0);
      for (const w of this.boardMesh.userData.wheels) w.rotation.x += dt * 30;
    }
    let pose = 'run', opts = { speed: clamp((this.speed || 15) / 18, 0.9, 1.6) };
    if (this.state === 'dead') { pose = this.caught ? 'surrender' : 'crash'; opts.phase = this.deadT * 4; }
    else if (this.state === 'finished') pose = this.raceWon ? 'cheer' : 'idle';
    else if (this.state === 'countdown') pose = 'idle';
    else if (p.penaltyT > 0) { pose = 'crash'; opts.phase = (1.6 - p.penaltyT) * 4; }
    else if (p.jetT > 0) pose = 'fly';
    else if (p.stumbleAnim > 0) pose = 'stumble';
    else if (p.rollT > 0) { pose = 'roll'; opts.phase = 1 - p.rollT / ROLL_TIME; }
    else if (onBoard) { pose = 'ride'; opts.air = !p.grounded; }
    else if (!p.grounded) { pose = 'jump'; opts.phase = clamp(p.jumpT / 0.6, 0, 1); }
    ch.animate(pose, dt, opts);
    if (p.rollT > 0 && onBoard) { ch.spin.rotation.x = 0; }
    // Blinken bei Unverwundbarkeit
    const blink = this.state === 'play' && p.invulnT > 0 && p.jetT <= 0 && Math.floor(this.time * 14) % 2 === 0;
    ch.root.visible = !blink;
    // Jetpack-Flammen
    if (p.jetT > 0) {
      if (!this.jetMesh) {
        this.jetMesh = new THREE.Group();
        for (const sx of [-0.15, 0.15]) {
          const t = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 12), new THREE.MeshStandardMaterial({ color: 0xc0c0c0, metalness: 0.9, roughness: 0.25 }));
          t.position.set(sx, 0, 0);
          this.jetMesh.add(t);
          const f = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.6, 10), new THREE.MeshBasicMaterial({ color: 0xffa000 }));
          f.rotation.x = Math.PI;
          f.position.set(sx, -0.55, 0);
          this.jetMesh.add(f);
        }
      }
      if (this.jetMesh.parent !== ch.torso) ch.torso.add(this.jetMesh);
      this.jetMesh.position.set(0, 0.32, 0.3);
      this.jetMesh.children.forEach((c, i) => { if (i % 2) c.scale.y = 0.8 + Math.random() * 0.6; });
    } else if (this.jetMesh && this.jetMesh.parent) this.jetMesh.parent.remove(this.jetMesh);

    // Kommissar
    if (this.police) {
      const pol = this.police;
      const gap = this.policeGap;
      pol.root.visible = gap < 22;
      // leicht seitlich versetzt, damit er die Spielfigur nicht verdeckt
      const side = p.lane === 2 ? -1.1 : 1.1;
      this.policeX = damp(this.policeX, this.state === 'dead' ? p.x + side * 0.6 : p.x + side, 5, dt);
      const surf = this.supportAt(this.policeX, p.s - gap, 99) > 0 ? TRAIN_H : 0;
      this.policeY = damp(this.policeY, Math.min(surf, p.y + 0.2), 8, dt);
      pol.root.position.set(this.policeX, this.policeY, gap);
      if (this.state === 'dead' && gap < 1.6) pol.animate('idle', dt);
      else pol.animate('run', dt, { speed: 1.2 });
      if (this.state === 'dead' && gap < 1.6) {
        pol.arms[0].sh.rotation.x = 1.6; pol.arms[1].sh.rotation.x = 1.6;
      }
    }
    // Gegner
    if (this.oppChar) {
      const o = this.opp;
      const oc = this.oppChar;
      const dz = o.s - p.s;
      oc.root.visible = dz > -30 && dz < 200;
      oc.root.position.set(o.x, o.y, -dz);
      this.oppBoard.visible = o.board;
      if (o.board) this.oppBoard.position.set(0, 0.11, 0);
      const a = o.a || 'run';
      oc.animate(this.state === 'countdown' ? 'idle' : (a === 'crash' ? 'crash' : a === 'roll' ? 'roll' : a === 'jump' ? 'jump' : a === 'fly' ? 'fly' : o.board ? 'ride' : 'run'), dt, { speed: 1.2, phase: a === 'roll' ? (this.time * 1.6) % 1 : 1 });
    }

    // Partikel
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const q = this.particles[i];
      q.life -= dt;
      q.vy -= 18 * dt;
      q.mesh.position.x += q.vx * dt;
      q.mesh.position.y += q.vy * dt;
      q.mesh.position.z += q.vz * dt + (this.speed || 0) * dt * (this.state === 'play' ? 1 : 0);
      q.mat.opacity = Math.max(0, q.life / 0.7);
      if (q.life <= 0) { this.scene.remove(q.mesh); this.particles.splice(i, 1); }
    }

    // Kamera
    const groundY = p.jetT > 0 ? p.y - 1 : Math.min(p.y, p.support || 0) ;
    this.camY = damp(this.camY, groundY, 5, dt);
    const jumpOff = Math.max(0, p.y - this.camY) * 0.35;
    let cx = p.x * 0.78, cy = this.camY + 3.55 + jumpOff, cz = 6.9;
    let lx = p.x * 0.88, ly = this.camY + 1.25 + jumpOff * 0.6, lz = -7;
    if (p.jetT > 0 || (p.y > TRAIN_H + 1.5 && !p.grounded && this.camY > 4)) {
      cy = this.camY + 4.6; cz = 7.6; ly = this.camY - 0.4; lz = -12;
    }
    if (this.state === 'dead') {
      const k = clamp(this.deadT / 1.2, 0, 1);
      const sx = p.x > 0.5 ? -2.4 : 2.4;
      cx = lerp(cx, p.x + sx, k); cy = lerp(cy, p.y + 2.4, k); cz = lerp(cz, 4.4, k);
      lx = lerp(lx, p.x, k); ly = lerp(ly, p.y + 0.8, k); lz = lerp(lz, 0.5, k);
    } else if (this.state === 'finished') {
      const k = clamp(this.finishT / 1.2, 0, 1);
      cx = lerp(cx, p.x - 1.5, k); cy = lerp(cy, p.y + 1.8, k); cz = lerp(cz, -4.5, k);
      lx = lerp(lx, p.x, k); ly = lerp(ly, p.y + 1.1, k); lz = lerp(lz, 0, k);
    }
    if (!this.camInit) { cam.position.set(cx, cy, cz); this.camInit = true; }
    cam.position.x = damp(cam.position.x, cx, 8, dt);
    cam.position.y = damp(cam.position.y, cy, 6, dt);
    cam.position.z = damp(cam.position.z, cz, 6, dt);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.6);
      cam.position.x += (Math.random() - 0.5) * this.shake * 0.6;
      cam.position.y += (Math.random() - 0.5) * this.shake * 0.6;
    }
    cam.lookAt(lx, ly, lz);
    const targetFov = this.baseFov + clamp(((this.speed || 15) - 15) * 0.45, 0, 10);
    cam.fov = damp(cam.fov, targetFov, 3, dt);
    cam.updateProjectionMatrix();
  }

  backToMenu() {
    this.goShown = false;
    this.camInit = false;
    this.opp = null;
    this.buildMenuScene();
  }
}

// ---------- Vorschaubilder für den Shop ----------
let thumbRenderer = null, thumbScene = null, thumbCam = null;
export function renderThumb(skin) {
  if (!thumbRenderer) {
    const c = document.createElement('canvas');
    thumbRenderer = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true });
    thumbRenderer.setSize(150, 190);
    thumbRenderer.setPixelRatio(1);
    thumbRenderer.outputColorSpace = THREE.SRGBColorSpace;
    thumbRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    thumbScene = new THREE.Scene();
    thumbScene.add(new THREE.HemisphereLight(0xffffff, 0x666688, 1.6));
    const d = new THREE.DirectionalLight(0xffffff, 2.2);
    d.position.set(2, 4, 5);
    thumbScene.add(d);
    thumbCam = new THREE.PerspectiveCamera(30, 150 / 190, 0.1, 50);
    thumbCam.position.set(0.55, 1.2, -3.9);
    thumbCam.lookAt(0, 0.92, 0);
  }
  const ch = new Character(skin);
  ch.animate('idle', 0.5);
  ch.root.rotation.y = 0.35;
  thumbScene.add(ch.root);
  thumbRenderer.render(thumbScene, thumbCam);
  const url = thumbRenderer.domElement.toDataURL('image/png');
  thumbScene.remove(ch.root);
  return url;
}
