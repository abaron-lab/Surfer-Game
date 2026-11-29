// Prozedurale Canvas-Texturen.
import * as THREE from 'three';
import { mulberry32, pick, range } from './util.js';

const cache = new Map();

function canvasTex(key, w, h, draw, opts = {}) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (opts.repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  cache.set(key, t);
  return t;
}

export function clearTextureCache(prefix) {
  for (const k of [...cache.keys()]) {
    if (!prefix || k.startsWith(prefix)) {
      cache.get(k).dispose();
      cache.delete(k);
    }
  }
}

function noise(g, w, h, alpha, r, n = 4000) {
  for (let i = 0; i < n; i++) {
    const v = Math.floor(r() * 255);
    g.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    g.fillRect(r() * w, r() * h, 2, 2);
  }
}

// Schotterbett mit Schwellen (eine Spur, kachelbar entlang V).
export function trackTexture(theme) {
  return canvasTex('track_' + theme.name, 256, 512, (g, w, h) => {
    const r = mulberry32(7);
    g.fillStyle = theme.ballast;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = 60 + Math.floor(r() * 120);
      g.fillStyle = `rgba(${v},${v - 5},${v - 10},0.55)`;
      const s = 2 + r() * 4;
      g.fillRect(r() * w, r() * h, s, s);
    }
    // Schwellen
    for (let i = 0; i < 4; i++) {
      const y = i * (h / 4) + 20;
      g.fillStyle = theme.sleeper;
      g.fillRect(14, y, w - 28, 54);
      g.fillStyle = 'rgba(0,0,0,0.25)';
      g.fillRect(14, y + 46, w - 28, 8);
      g.fillStyle = 'rgba(255,255,255,0.08)';
      g.fillRect(14, y, w - 28, 6);
      if (theme.snowy) {
        g.fillStyle = 'rgba(255,255,255,0.75)';
        for (let k = 0; k < 12; k++) g.fillRect(14 + r() * (w - 40), y + r() * 10, 10 + r() * 30, 6);
      }
    }
    if (theme.snowy) {
      for (let i = 0; i < 1500; i++) {
        g.fillStyle = `rgba(255,255,255,${0.4 + r() * 0.5})`;
        g.fillRect(r() * w, r() * h, 3 + r() * 6, 3 + r() * 4);
      }
    }
  }, { repeat: [1, 1] });
}

export function groundTexture(theme) {
  return canvasTex('ground_' + theme.name, 256, 256, (g, w, h) => {
    const r = mulberry32(3);
    const c = new THREE.Color(theme.ground);
    g.fillStyle = '#' + c.getHexString();
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) {
      const k = r() * 0.25 - 0.12;
      const cc = c.clone().offsetHSL(0, 0, k);
      g.fillStyle = '#' + cc.getHexString();
      g.fillRect(r() * w, r() * h, 3 + r() * 4, 3 + r() * 4);
    }
  }, { repeat: [6, 30] });
}

// Hausfassade mit Fenstern.
export function facadeTexture(baseColor, seed, night) {
  return canvasTex(`facade_${baseColor}_${seed}_${night}`, 256, 512, (g, w, h) => {
    const r = mulberry32(seed);
    g.fillStyle = baseColor;
    g.fillRect(0, 0, w, h);
    noise(g, w, h, 0.06, r, 3000);
    // Ziegel-Linien
    g.strokeStyle = 'rgba(0,0,0,0.06)';
    for (let y = 0; y < h; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    const cols = 3 + Math.floor(r() * 2), rows = 6;
    const ww = w / cols, hh = h / rows;
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const x = cx * ww + ww * 0.18, y = cy * hh + hh * 0.2;
        const fw = ww * 0.64, fh = hh * 0.55;
        g.fillStyle = 'rgba(0,0,0,0.35)';
        g.fillRect(x - 4, y - 4, fw + 8, fh + 10);
        const lit = night ? r() < 0.55 : r() < 0.12;
        if (lit) {
          const grd = g.createLinearGradient(x, y, x, y + fh);
          grd.addColorStop(0, '#ffe7a3'); grd.addColorStop(1, '#f5b75a');
          g.fillStyle = grd;
        } else {
          const grd = g.createLinearGradient(x, y, x + fw, y + fh);
          grd.addColorStop(0, '#9fc3d8'); grd.addColorStop(0.5, '#5f7f99'); grd.addColorStop(1, '#3b5468');
          g.fillStyle = grd;
        }
        g.fillRect(x, y, fw, fh);
        g.fillStyle = 'rgba(255,255,255,0.85)';
        g.fillRect(x + fw / 2 - 2, y, 4, fh);
        g.fillRect(x, y + fh / 2 - 2, fw, 4);
        g.fillStyle = 'rgba(255,255,255,0.5)';
        g.fillRect(x - 6, y + fh + 4, fw + 12, 5);
      }
    }
  });
}

// Lichtkarte für Fassaden (nachts leuchtende Fenster) – wir nutzen dieselbe Textur als emissiveMap.

const TAGS = ['SK8', 'RUSH', 'YO!', 'BOOM', 'KING', 'FLY', 'WOW', 'GO', 'ZAP', 'CREW', 'NOVA', 'DOPE', 'RAD', 'OMG'];
const GCOLORS = ['#ff3d7f', '#36d6ff', '#ffe600', '#7cff4f', '#ff8a00', '#b46bff', '#ffffff', '#00ffb3'];

function graffiti(g, x, y, size, r) {
  const t = pick(r, TAGS);
  g.save();
  g.translate(x, y);
  g.rotate(range(r, -0.18, 0.12));
  g.font = `900 ${size}px Impact, "Arial Black", sans-serif`;
  g.lineJoin = 'round';
  const c1 = pick(r, GCOLORS), c2 = pick(r, GCOLORS);
  g.lineWidth = size * 0.22;
  g.strokeStyle = '#111';
  g.strokeText(t, 0, 0);
  const grd = g.createLinearGradient(0, -size, 0, 0);
  grd.addColorStop(0, c1); grd.addColorStop(1, c2);
  g.fillStyle = grd;
  g.fillText(t, 0, 0);
  g.lineWidth = size * 0.05;
  g.strokeStyle = '#fff';
  g.strokeText(t, 0, 0);
  // Tropfen
  g.fillStyle = c2;
  for (let i = 0; i < 5; i++) g.fillRect(r() * size * 2, 2, 3, r() * size * 0.5);
  g.restore();
}

// Zug-Seitentextur.
export function trainSideTexture(colors, seed) {
  return canvasTex(`train_${colors.join()}_${seed}`, 1024, 256, (g, w, h) => {
    const r = mulberry32(seed);
    const [main, accent] = colors;
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#d8dde3'); grd.addColorStop(0.08, main); grd.addColorStop(0.92, main); grd.addColorStop(1, '#333');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    noise(g, w, h, 0.05, r, 4000);
    g.fillStyle = accent;
    g.fillRect(0, h * 0.68, w, h * 0.07);
    g.fillRect(0, h * 0.78, w, h * 0.025);
    // Fenster
    const n = 7;
    for (let i = 0; i < n; i++) {
      const x = 40 + i * (w - 80) / n;
      const isDoor = i === 2 || i === 5;
      if (isDoor) {
        g.fillStyle = '#2b2f36';
        g.fillRect(x + 10, h * 0.16, 90, h * 0.74);
        g.fillStyle = '#7fa7c4';
        g.fillRect(x + 18, h * 0.22, 32, h * 0.32);
        g.fillRect(x + 60, h * 0.22, 32, h * 0.32);
        g.fillStyle = '#555';
        g.fillRect(x + 53, h * 0.16, 4, h * 0.74);
      } else {
        g.fillStyle = '#222831';
        g.beginPath();
        g.roundRect(x, h * 0.2, 110, h * 0.36, 12);
        g.fill();
        const wg = g.createLinearGradient(x, h * 0.2, x + 110, h * 0.56);
        wg.addColorStop(0, '#bfe3f7'); wg.addColorStop(0.45, '#6b9ab8'); wg.addColorStop(1, '#2f4b60');
        g.fillStyle = wg;
        g.beginPath();
        g.roundRect(x + 5, h * 0.2 + 5, 100, h * 0.36 - 10, 9);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.35)';
        g.beginPath();
        g.moveTo(x + 15, h * 0.22 + 4); g.lineTo(x + 45, h * 0.22 + 4); g.lineTo(x + 25, h * 0.54); g.lineTo(x + 10, h * 0.54);
        g.fill();
      }
    }
    // Graffiti
    const tags = 1 + Math.floor(r() * 3);
    for (let i = 0; i < tags; i++) graffiti(g, 60 + r() * (w - 300), h * 0.9, 50 + r() * 40, r);
  });
}

export function trainFrontTexture(colors) {
  return canvasTex(`trainfront_${colors.join()}`, 256, 256, (g, w, h) => {
    const [main, accent] = colors;
    g.fillStyle = main;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1e242b';
    g.beginPath(); g.roundRect(20, 30, w - 40, 100, 16); g.fill();
    const wg = g.createLinearGradient(0, 30, w, 130);
    wg.addColorStop(0, '#cfeaff'); wg.addColorStop(0.5, '#6b9ab8'); wg.addColorStop(1, '#203445');
    g.fillStyle = wg;
    g.beginPath(); g.roundRect(28, 38, w - 56, 84, 12); g.fill();
    g.fillStyle = accent;
    g.fillRect(0, 150, w, 22);
    g.fillStyle = '#ffefb0';
    g.beginPath(); g.arc(50, 200, 20, 0, Math.PI * 2); g.arc(w - 50, 200, 20, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#222';
    g.fillRect(90, 190, w - 180, 34);
    g.fillStyle = '#ffd34d';
    g.font = 'bold 24px sans-serif';
    g.textAlign = 'center';
    g.fillText('S-RUSH', w / 2, 215);
  });
}

export function stripeTexture(c1 = '#e8262b', c2 = '#ffffff') {
  return canvasTex(`stripe_${c1}_${c2}`, 256, 64, (g, w, h) => {
    g.fillStyle = c2; g.fillRect(0, 0, w, h);
    g.fillStyle = c1;
    for (let x = -64; x < w + 64; x += 64) {
      g.beginPath(); g.moveTo(x, h); g.lineTo(x + 32, 0); g.lineTo(x + 64, 0); g.lineTo(x + 32, h); g.fill();
    }
    g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(0, h - 6, w, 6);
  });
}

export function signTexture(text, bg = '#ffcc00', fg = '#111') {
  return canvasTex(`sign_${text}_${bg}`, 256, 96, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = fg; g.font = '900 54px Impact, "Arial Black", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 3);
  });
}

export function wallTexture(seed, theme) {
  return canvasTex(`wall_${seed}_${theme.name}`, 1024, 256, (g, w, h) => {
    const r = mulberry32(seed);
    g.fillStyle = theme.night ? '#6b6870' : '#b7b2a8';
    g.fillRect(0, 0, w, h);
    noise(g, w, h, 0.08, r, 6000);
    g.strokeStyle = 'rgba(0,0,0,0.12)';
    g.lineWidth = 3;
    for (let x = 0; x < w; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    const n = 2 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) graffiti(g, 30 + r() * (w - 250), 120 + r() * 100, 60 + r() * 50, r);
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, 0, w, 10);
    if (theme.snowy) { g.fillStyle = '#fff'; g.fillRect(0, 0, w, 14); }
  });
}

export function finishTexture() {
  return canvasTex('finish', 512, 128, (g, w, h) => {
    const s = 32;
    for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) {
      g.fillStyle = ((x + y) / s) % 2 === 0 ? '#111' : '#fff';
      g.fillRect(x, y, s, s);
    }
    g.fillStyle = 'rgba(255,40,80,0.9)';
    g.fillRect(0, 34, w, 60);
    g.fillStyle = '#fff';
    g.font = '900 52px Impact, "Arial Black", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('ZIEL', w / 2, 66);
  });
}

export function eggTexture(seed) {
  return canvasTex('egg_' + seed, 256, 256, (g, w, h) => {
    const r = mulberry32(seed);
    const pal = ['#ff8fb8', '#8fd8ff', '#fff08f', '#b8a0ff', '#9fffb5', '#ffb58f', '#ffffff'];
    g.fillStyle = pick(r, pal); g.fillRect(0, 0, w, h);
    for (let y = 20; y < h; y += 40 + r() * 20) {
      g.fillStyle = pick(r, pal);
      const kind = Math.floor(r() * 3);
      if (kind === 0) g.fillRect(0, y, w, 14);
      else if (kind === 1) {
        g.beginPath();
        for (let x = 0; x <= w; x += 16) g.lineTo(x, y + ((x / 16) % 2 ? 12 : -2));
        g.lineTo(w, y + 16); g.lineTo(0, y + 16); g.fill();
      } else for (let x = 10; x < w; x += 30) { g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); }
    }
  });
}

export function pumpkinFaceTexture() {
  return canvasTex('pumpkinface', 256, 128, (g, w, h) => {
    g.fillStyle = '#e8701a'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) { g.fillStyle = 'rgba(120,40,0,0.25)'; g.fillRect(x, 0, 6, h); }
    g.fillStyle = '#ffd34a';
    const cx = w * 0.25;
    g.beginPath(); g.moveTo(cx - 30, 55); g.lineTo(cx - 12, 25); g.lineTo(cx + 6, 55); g.fill();
    g.beginPath(); g.moveTo(cx + 18, 55); g.lineTo(cx + 36, 25); g.lineTo(cx + 54, 55); g.fill();
    g.beginPath();
    g.moveTo(cx - 36, 75); g.lineTo(cx + 60, 75); g.lineTo(cx + 40, 105); g.lineTo(cx + 26, 92);
    g.lineTo(cx + 12, 105); g.lineTo(cx - 2, 92); g.lineTo(cx - 16, 105); g.closePath(); g.fill();
  });
}

export function giftTexture(c1, c2) {
  return canvasTex(`gift_${c1}_${c2}`, 128, 128, (g, w, h) => {
    g.fillStyle = c1; g.fillRect(0, 0, w, h);
    g.fillStyle = c2; g.fillRect(w / 2 - 10, 0, 20, h); g.fillRect(0, h / 2 - 10, w, 20);
  });
}

export function labelTexture(text) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.beginPath(); g.roundRect(4, 8, 248, 48, 24); g.fill();
  g.fillStyle = '#fff';
  g.font = 'bold 30px sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text.slice(0, 14), 128, 33);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function skyTexture(theme) {
  return canvasTex('sky_' + theme.name, 16, 512, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, theme.sky[0]);
    grd.addColorStop(0.55, theme.sky[1]);
    grd.addColorStop(1, theme.sky[2]);
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });
}

export function boardDeckTexture(board) {
  return canvasTex('deck_' + board.id, 256, 64, (g, w, h) => {
    g.fillStyle = board.c1; g.fillRect(0, 0, w, h);
    g.fillStyle = board.c2;
    if (board.pattern === 'stripes') for (let x = 0; x < w; x += 40) g.fillRect(x, 0, 18, h);
    else if (board.pattern === 'flame') {
      for (let i = 0; i < 6; i++) {
        g.beginPath(); g.moveTo(0, h * 0.2 + i * 6); g.quadraticCurveTo(w * 0.4, -10 + i * 14, w * (0.5 + i * 0.07), h / 2);
        g.quadraticCurveTo(w * 0.4, h + 10 - i * 14, 0, h * 0.8 - i * 6); g.fill();
      }
    } else if (board.pattern === 'dots') for (let x = 10; x < w; x += 24) for (let y = 10; y < h; y += 22) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
    else if (board.pattern === 'check') for (let x = 0; x < w; x += 16) for (let y = 0; y < h; y += 16) { if (((x + y) / 16) % 2) g.fillRect(x, y, 16, 16); }
    else if (board.pattern === 'bolt') {
      g.beginPath(); g.moveTo(w * 0.2, h * 0.2); g.lineTo(w * 0.55, h * 0.35); g.lineTo(w * 0.5, h * 0.5); g.lineTo(w * 0.85, h * 0.8);
      g.lineTo(w * 0.42, h * 0.62); g.lineTo(w * 0.48, h * 0.48); g.closePath(); g.fill();
    } else {
      g.font = '900 34px Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(board.text || 'SK8', w / 2, h / 2 + 2);
    }
  });
}
