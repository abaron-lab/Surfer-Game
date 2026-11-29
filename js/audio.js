// Synthetische Soundeffekte + einfache Hintergrundmusik über WebAudio.
import { save } from './save.js';

let ctx = null, master = null, musicGain = null, noiseBuf = null;
let musicTimer = null, step = 0, musicTheme = 'summer';

function init() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(ctx.destination);
  musicGain = ctx.createGain();
  musicGain.gain.value = 0.32;
  musicGain.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export function unlockAudio() {
  init();
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

function tone(freq, dur, type = 'sine', vol = 0.3, slide = 0, delay = 0, dest = null) {
  if (!ctx || !save.sound) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(dest || master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur, vol = 0.3, freq = 1200, q = 1, delay = 0, type = 'bandpass', sweep = 0, dest = null) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(50, freq + sweep), t + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest || master);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.02);
}

let lastCoin = 0, coinPitch = 0;
export const sfx = {
  coin() {
    if (!ctx || !save.sound) return;
    const now = ctx.currentTime;
    coinPitch = now - lastCoin < 0.25 ? Math.min(coinPitch + 1, 8) : 0;
    lastCoin = now;
    const f = 1320 * Math.pow(2, coinPitch / 24);
    tone(f, 0.08, 'square', 0.06);
    tone(f * 1.5, 0.16, 'square', 0.05, 0, 0.05);
  },
  jump() { if (save.sound) { tone(320, 0.22, 'triangle', 0.18, 500); noise(0.15, 0.06, 2500, 1, 0, 'highpass'); } },
  superJump() { if (save.sound) { tone(260, 0.4, 'square', 0.12, 900); tone(520, 0.4, 'triangle', 0.1, 1200, 0.05); } },
  roll() { if (save.sound) noise(0.3, 0.18, 600, 0.8, 0, 'lowpass', 1800); },
  lane() { if (save.sound) noise(0.12, 0.08, 3000, 1.2, 0, 'bandpass', -1500); },
  land() { if (save.sound) noise(0.08, 0.1, 300, 1, 0, 'lowpass'); },
  crash() {
    if (!save.sound) return;
    noise(0.6, 0.5, 900, 0.6, 0, 'lowpass', -700);
    tone(140, 0.5, 'sawtooth', 0.25, -100);
    tone(90, 0.7, 'square', 0.15, -50, 0.05);
  },
  stumble() { if (save.sound) { noise(0.25, 0.3, 500, 1, 0, 'lowpass'); tone(220, 0.2, 'square', 0.1, -80); } },
  powerup() { if (save.sound) [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'square', 0.08, 0, i * 0.06)); },
  board() { if (save.sound) { noise(0.4, 0.2, 1500, 2, 0, 'bandpass', 1500); tone(400, 0.3, 'sawtooth', 0.06, 400); } },
  boardBreak() { if (save.sound) { noise(0.5, 0.4, 2000, 0.7, 0, 'bandpass', -1700); tone(600, 0.3, 'square', 0.1, -450); } },
  click() { if (save.sound) tone(880, 0.05, 'square', 0.05); },
  buy() { if (save.sound) [660, 880, 1320].forEach((f, i) => tone(f, 0.12, 'triangle', 0.12, 0, i * 0.07)); },
  error() { if (save.sound) { tone(200, 0.15, 'square', 0.1); tone(150, 0.2, 'square', 0.1, 0, 0.12); } },
  count() { if (save.sound) tone(660, 0.15, 'square', 0.12); },
  go() { if (save.sound) tone(1320, 0.4, 'square', 0.12); },
  win() { if (save.sound) [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, 0.22, 'square', 0.1, 0, i * 0.11)); },
  lose() { if (save.sound) [392, 349, 311, 262].forEach((f, i) => tone(f, 0.3, 'triangle', 0.14, 0, i * 0.18)); },
  whistle() { if (save.sound) { tone(2200, 0.25, 'sine', 0.12); tone(2350, 0.3, 'sine', 0.1, 0, 0.28); } },
  jet() { if (save.sound) noise(0.5, 0.2, 400, 0.5, 0, 'lowpass', 800); },
};

// ---------- Musik ----------
const SCALES = {
  christmas: [0, 2, 4, 5, 7, 9, 11, 12], halloween: [0, 1, 3, 5, 6, 8, 10, 12], easter: [0, 2, 4, 7, 9, 12, 14, 16],
  spring: [0, 2, 4, 7, 9, 12, 14, 16], summer: [0, 3, 5, 7, 10, 12, 15, 17], autumn: [0, 2, 3, 5, 7, 8, 10, 12], winter: [0, 2, 3, 7, 8, 12, 14, 15],
};
const ROOTS = { christmas: 60, halloween: 57, easter: 62, spring: 60, summer: 57, autumn: 55, winter: 58 };
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
let melody = [];

function makeMelody(theme) {
  const sc = SCALES[theme] || SCALES.summer;
  let seed = theme.length * 997;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  melody = [];
  for (let i = 0; i < 32; i++) melody.push(r() < 0.62 ? sc[Math.floor(r() * sc.length)] : null);
}

export function startMusic(theme) {
  init();
  if (!ctx) return;
  musicTheme = theme;
  makeMelody(theme);
  stopMusic();
  step = 0;
  const bpm = theme === 'halloween' ? 104 : theme === 'christmas' ? 120 : 116;
  const stepDur = 60 / bpm / 4;
  let next = ctx.currentTime + 0.05;
  musicTimer = setInterval(() => {
    if (!save.music) { next = ctx.currentTime + 0.05; return; }
    while (next < ctx.currentTime + 0.15) {
      playStep(step, next, stepDur);
      next += stepDur;
      step++;
    }
  }, 40);
}

export function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
}

function playStep(i, t, sd) {
  const root = ROOTS[musicTheme] || 57;
  const bar = Math.floor(i / 16) % 4;
  const prog = [0, 5, 3, 4][bar];
  const sc = SCALES[musicTheme] || SCALES.summer;
  const delay = t - ctx.currentTime;
  const s = i % 16;
  // Kick
  if (s % 4 === 0) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + 0.2);
  }
  // Snare
  if (s === 4 || s === 12) noise(0.14, 0.22, 1800, 0.7, delay, 'bandpass', 0, musicGain);
  // Hi-Hat
  if (s % 2 === 1) noise(0.04, 0.07, 8000, 1, delay, 'highpass', 0, musicGain);
  // Bass
  if (s % 4 === 0 || s === 6 || s === 14) {
    const n = root - 24 + sc[prog % sc.length];
    tone(mtof(n), sd * 1.8, 'sawtooth', 0.09, 0, delay, musicGain);
  }
  // Melodie
  const m = melody[i % 32];
  if (m !== null && i % 64 >= 16) {
    const n = root + m;
    tone(mtof(n), sd * 1.6, musicTheme === 'christmas' ? 'triangle' : 'square', 0.045, 0, delay, musicGain);
    if (musicTheme === 'christmas' && s % 4 === 0) tone(mtof(n + 24), 0.3, 'sine', 0.03, 0, delay, musicGain);
  }
}

// Soundfehler dürfen das Spiel nie anhalten.
for (const k of Object.keys(sfx)) {
  const f = sfx[k];
  sfx[k] = (...a) => { try { if (ctx) f(...a); } catch (e) { /* ignorieren */ } };
}
