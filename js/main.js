// Einstieg: verbindet Spiel, Oberfläche, Steuerung und Mehrspieler.
import { Game, renderThumb, UPGRADE_INFO, UPGRADE_COST, MAX_UPGRADE, powerDuration } from './game.js';
import { Input } from './input.js';
import { save, persist, addCoins, spend } from './save.js';
import { THEMES, autoTheme } from './themes.js';
import { FEATURED, gallerySkin, getSkin, BOARDS, getBoard, RARITY_LABEL, RARITY_COLOR } from './skins.js';
import { sfx, unlockAudio, startMusic } from './audio.js';
import { Net, Bot } from './net.js';
import { speedAt } from './track.js';
import { fmt } from './util.js';

const $ = (id) => document.getElementById(id);
const RACE_LEN = 1800;
const screens = ['menu', 'shop', 'themes', 'race', 'gameover', 'raceResult', 'pause', 'help'];
let current = 'menu';
let toastTimer = null;
let banked = 0;
let net = null;
let bot = null;
let raceInfo = null;
let sendTimer = 0;

function show(name) {
  for (const s of screens) $(s).classList.toggle('hidden', s !== name);
  current = name;
  $('hud').classList.toggle('hidden', !['hud', 'pause'].includes(name));
  if (name === 'menu') refreshMenu();
}

function toast(msg, ms = 1800) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

function refreshCoins() {
  document.querySelectorAll('.js-coins').forEach((e) => (e.textContent = fmt(save.coins)));
  document.querySelectorAll('.js-boards').forEach((e) => (e.textContent = save.skateboards));
}

function refreshMenu() {
  refreshCoins();
  $('menuBest').textContent = fmt(save.highscore);
  const th = THEMES[game.themeKey];
  $('themeLabel').textContent = `${th.icon} ${th.name}-Edition`;
  $('soundBtn').textContent = save.sound ? '🔊' : '🔇';
}

// ---------- Spiel ----------
const game = new Game($('game'), {
  autoTheme: () => autoTheme(),
  toast: (m) => toast(m),
  hud: (h) => updateHud(h),
  countdown: (n) => {
    const c = $('countdown');
    c.textContent = n;
    c.classList.remove('hidden', 'pop');
    void c.offsetWidth;
    c.classList.add('pop');
  },
  gameOver: (r) => onGameOver(r),
  onPauseKey: () => togglePause(),
  raceFinishedLocal: (time) => { if (net && net.open) net.send({ t: 'fin', time }); },
  raceEnd: (r) => onRaceEnd(r),
});
window.__game = game;

const input = new Input($('game'), (a) => {
  unlockAudio();
  game.action(a);
});

// ---------- HUD ----------
const hudCache = {};
function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
function updateHud(h) {
  setText('hudScore', fmt(h.score));
  setText('hudCoins', fmt(h.coins));
  $('hudMult').classList.toggle('hidden', h.mult < 2);
  setText('boardCount', String(h.boards));
  $('boardBtn').classList.toggle('active', h.board > 0);
  $('boardBtn').classList.toggle('empty', h.boards <= 0 && h.board <= 0);
  const bars = [['magnet', '🧲'], ['shoes', '👟'], ['multi', '✖️'], ['jetpack', '🚀'], ['board', '🛹']];
  let html = '';
  for (const [k, ic] of bars) if (h[k] > 0) html += `<div class="pbar">${ic}<i style="--w:${Math.round(h[k] * 100)}%"></i></div>`;
  if (hudCache.pb !== html) { hudCache.pb = html; $('powerbars').innerHTML = html; }
  if (h.race) {
    $('raceBar').classList.remove('hidden');
    document.querySelector('.rb-me').style.left = Math.min(100, h.race.me * 100) + '%';
    document.querySelector('.rb-opp').style.left = Math.min(100, h.race.opp * 100) + '%';
    setText('raceLeft', `${fmt(h.race.left)} m bis zum Ziel`);
  } else $('raceBar').classList.add('hidden');

  // Positions-Updates für Rennen
  if (h.race) {
    sendTimer -= 1 / 60;
    if (sendTimer <= 0) {
      sendTimer = 0.08;
      const p = game.p;
      const a = p.penaltyT > 0 ? 'crash' : p.jetT > 0 ? 'fly' : p.rollT > 0 ? 'roll' : !p.grounded ? 'jump' : 'run';
      if (net && net.open) net.send({ t: 'p', s: +p.s.toFixed(2), x: +p.x.toFixed(2), y: +p.y.toFixed(2), a, b: p.boardT > 0 ? 1 : 0 });
    }
  }
}

// Bot-Takt
setInterval(() => {
  if (bot && (game.state === 'play' || game.state === 'finished') && game.mode === 'race') {
    bot.update(0.05);
    game.setOpponentState({ s: bot.s, x: bot.x, y: bot.y, a: bot.pause > 0 ? 'crash' : bot.y > 0.1 ? 'jump' : 'run', b: 0 });
    if (bot.s >= RACE_LEN && !game.opp.finished) game.opponentFinished(game.raceTime);
  }
}, 50);

function startEndless() {
  unlockAudio();
  banked = 0;
  game.start('endless');
  show('hud');
  input.enabled = true;
  hudCache.pb = null;
  if (!save.seenHelp) {
    save.seenHelp = true;
    persist();
    toast('Wischen: ← → Spur · ↑ Springen · ↓ Rollen · 2× tippen: Skateboard', 4200);
  }
}

function onGameOver(r) {
  input.enabled = false;
  const gained = r.coins - banked;
  banked = r.coins;
  addCoins(gained);
  let best = false;
  if (r.score > save.highscore) { save.highscore = r.score; best = true; }
  if (r.distance > save.bestDistance) save.bestDistance = r.distance;
  persist();
  $('goScore').textContent = fmt(r.score);
  $('goCoins').textContent = fmt(r.coins);
  $('goDist').textContent = fmt(r.distance) + ' m';
  $('goBest').textContent = fmt(save.highscore);
  $('newBest').classList.toggle('hidden', !best);
  const cost = 250 * Math.pow(2, r.revives);
  $('reviveCost').textContent = fmt(cost);
  $('reviveBtn').disabled = save.coins < cost;
  $('reviveBtn').dataset.cost = cost;
  show('gameover');
}

$('reviveBtn').onclick = () => {
  const cost = +$('reviveBtn').dataset.cost;
  if (!spend(cost)) { sfx.error(); return; }
  game.goShown = false;
  game.revive();
  show('hud');
  input.enabled = true;
};
$('againBtn').onclick = () => { sfx.click(); game.goShown = false; startEndless(); };
$('goMenuBtn').onclick = () => { sfx.click(); game.backToMenu(); show('menu'); };

function togglePause() {
  if (current === 'hud' && (game.state === 'play' || game.state === 'countdown')) {
    if (game.mode === 'race' && net && net.open) { toast('Im Online-Rennen gibt es keine Pause!'); return; }
    game.prevState = game.state;
    game.state = 'paused';
    input.enabled = false;
    $('musicBtn').textContent = 'Musik: ' + (save.music ? 'an' : 'aus');
    show('pause');
  } else if (current === 'pause') resume();
}
function resume() {
  game.state = game.prevState || 'play';
  game.clock.getDelta();
  show('hud');
  input.enabled = true;
}
$('pauseBtn').onclick = (e) => { e.stopPropagation(); togglePause(); };
$('pauseBtn').addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
$('resumeBtn').onclick = () => { sfx.click(); resume(); };
$('musicBtn').onclick = () => { save.music = !save.music; persist(); $('musicBtn').textContent = 'Musik: ' + (save.music ? 'an' : 'aus'); };
$('quitBtn').onclick = () => {
  sfx.click();
  if (game.mode === 'endless') {
    game.state = 'dead';
    game.deadT = 2;
    game.goShown = true;
    onGameOver(game.runResult());
  } else { leaveRace(); }
};
$('boardBtn').addEventListener('touchstart', (e) => { e.stopPropagation(); unlockAudio(); game.useBoard(); }, { passive: true });
$('boardBtn').addEventListener('click', (e) => { e.stopPropagation(); if (!('ontouchstart' in window)) game.useBoard(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && current === 'hud' && game.state === 'play' && !(net && net.open)) togglePause(); });

// ---------- Menü ----------
$('playBtn').onclick = () => { sfx.click(); startEndless(); };
$('shopBtn').onclick = () => { sfx.click(); openShop(); };
$('themeBtn').onclick = () => { sfx.click(); openThemes(); };
$('raceBtn').onclick = () => { sfx.click(); openRace(); };
$('helpBtn').onclick = () => { sfx.click(); show('help'); };
$('soundBtn').onclick = () => {
  unlockAudio();
  save.sound = !save.sound;
  save.music = save.sound;
  persist();
  refreshMenu();
};
document.querySelectorAll('[data-back]').forEach((b) => (b.onclick = () => {
  sfx.click();
  if (current === 'race') closeLobby();
  if (current === 'shop') { game.previewSkin(getSkin(save.skin)); game.setView('menu'); }
  show('menu');
}));
document.addEventListener('pointerdown', () => unlockAudio(), { once: true });

// ---------- Shop ----------
let shopTab = 'featured';
let previewId = null;
let galleryCount = 0;
const thumbCache = new Map();
const thumbQueue = [];
let thumbBusy = false;

function queueThumb(img, skin) {
  if (thumbCache.has(skin.id)) { img.src = thumbCache.get(skin.id); return; }
  thumbQueue.push({ img, skin });
  if (!thumbBusy) pumpThumbs();
}
function pumpThumbs() {
  thumbBusy = true;
  const job = thumbQueue.shift();
  if (!job) { thumbBusy = false; return; }
  if (!job.img.isConnected) { pumpThumbs(); return; }
  if (!thumbCache.has(job.skin.id)) thumbCache.set(job.skin.id, renderThumb(job.skin));
  job.img.src = thumbCache.get(job.skin.id);
  setTimeout(pumpThumbs, 16);
}

const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    const el = e.target;
    if (el.classList.contains('sentinel')) { addGallery(24); continue; }
    if (el.dataset.loaded) continue;
    el.dataset.loaded = '1';
    queueThumb(el, getSkin(el.dataset.skin));
    io.unobserve(el);
  }
}, { root: null, rootMargin: '200px' });

function skinCard(skin) {
  const owned = save.owned.includes(skin.id);
  const sel = save.skin === skin.id;
  const d = document.createElement('div');
  d.className = 'card' + (sel ? ' sel' : '') + (previewId === skin.id ? ' preview' : '');
  d.dataset.id = skin.id;
  d.innerHTML = `<span class="rar" style="background:${RARITY_COLOR[skin.rarity]}"></span>
    <img class="thumb" alt="" data-skin="${skin.id}">
    <div class="nm">${skin.name}</div>
    <div class="pr ${owned ? 'own' : ''}">${sel ? '✔ Aktiv' : owned ? 'Gekauft' : `<i class="coin-ico"></i>${fmt(skin.price)}`}</div>
    ${skin.theme ? `<span class="tag">${THEMES[skin.theme].icon}</span>` : ''}`;
  d.onclick = () => selectPreview(skin.id);
  io.observe(d.querySelector('img'));
  return d;
}

function renderFeatured() {
  const g = $('gridFeatured');
  g.innerHTML = '';
  for (const s of FEATURED) g.appendChild(skinCard(s));
}
function addGallery(n) {
  const g = $('gridGallery');
  const sentinel = g.querySelector('.sentinel');
  for (let i = 0; i < n; i++) g.insertBefore(skinCard(gallerySkin(galleryCount++)), sentinel);
}
function renderGallery() {
  const g = $('gridGallery');
  g.innerHTML = '<div class="sentinel">Mehr laden …</div>';
  galleryCount = 0;
  addGallery(24);
  io.observe(g.querySelector('.sentinel'));
}
function renderBoards() {
  const g = $('gridBoards');
  g.innerHTML = '';
  for (const b of BOARDS) {
    const owned = save.boardsOwned.includes(b.id);
    const sel = save.board === b.id;
    const d = document.createElement('div');
    d.className = 'card' + (sel ? ' sel' : '') + (previewId === b.id ? ' preview' : '');
    d.innerHTML = `<div class="board-thumb"><div style="background:linear-gradient(${b.c1},${b.c2},${b.c1})"></div></div>
      <div class="nm">${b.name}</div>
      <div class="pr ${owned ? 'own' : ''}">${sel ? '✔ Aktiv' : owned ? 'Gekauft' : `<i class="coin-ico"></i>${fmt(b.price)}`}</div>`;
    d.onclick = () => selectPreview(b.id);
    g.appendChild(d);
  }
}
function renderItems() {
  const l = $('listItems');
  l.innerHTML = '<div class="section-title">SKATEBOARDS (2× tippen im Spiel)</div>';
  const packs = [[1, 250], [5, 1000], [15, 2500]];
  for (const [n, price] of packs) {
    const r = document.createElement('div');
    r.className = 'row-item';
    r.innerHTML = `<div class="ic">🛹</div><div class="info"><b>${n}× Skateboard</b><small>Du hast ${save.skateboards}. Schützt dich ${powerDuration('board')} s lang vor einem Unfall.</small></div>
      <button class="mid-btn gold"><i class="coin-ico"></i>${fmt(price)}</button>`;
    r.querySelector('button').onclick = () => {
      if (!spend(price)) { sfx.error(); toast('Nicht genug Münzen!'); return; }
      save.skateboards += n; persist(); sfx.buy(); toast(`+${n} Skateboard${n > 1 ? 's' : ''}!`);
      refreshCoins(); renderItems();
    };
    l.appendChild(r);
  }
  const t = document.createElement('div');
  t.className = 'section-title';
  t.textContent = 'POWER-UP UPGRADES';
  l.appendChild(t);
  for (const k of Object.keys(UPGRADE_INFO)) {
    const u = UPGRADE_INFO[k];
    const lvl = save.upgrades[k] || 0;
    const r = document.createElement('div');
    r.className = 'row-item';
    const maxed = lvl >= MAX_UPGRADE;
    r.innerHTML = `<div class="ic">${u.icon}</div><div class="info"><b>${u.name}</b><small>Dauer: ${powerDuration(k).toFixed(1)} s</small>
      <div class="pips">${Array.from({ length: MAX_UPGRADE }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</div></div>
      <button class="mid-btn ${maxed ? 'ghost' : 'alt'}" ${maxed ? 'disabled' : ''}>${maxed ? 'MAX' : `<i class="coin-ico"></i>${fmt(UPGRADE_COST[lvl])}`}</button>`;
    r.querySelector('button').onclick = () => {
      if (maxed) return;
      if (!spend(UPGRADE_COST[lvl])) { sfx.error(); toast('Nicht genug Münzen!'); return; }
      save.upgrades[k] = lvl + 1; persist(); sfx.buy(); refreshCoins(); renderItems();
    };
    l.appendChild(r);
  }
}

function openShop() {
  show('shop');
  previewId = null;
  $('previewBar').classList.add('hidden');
  game.setView('shop');
  switchTab(shopTab);
  refreshCoins();
}

function switchTab(tab) {
  shopTab = tab;
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === tab));
  $('gridFeatured').classList.toggle('hidden', tab !== 'featured');
  $('gridGallery').classList.toggle('hidden', tab !== 'gallery');
  $('gridBoards').classList.toggle('hidden', tab !== 'boards');
  $('listItems').classList.toggle('hidden', tab !== 'items');
  previewId = null;
  $('previewBar').classList.add('hidden');
  game.previewSkin(getSkin(save.skin));
  if (tab === 'featured') renderFeatured();
  else if (tab === 'gallery') { if (!$('gridGallery').children.length) renderGallery(); }
  else if (tab === 'boards') { renderBoards(); game.setView('shop-board'); game.previewBoard(save.board); return; }
  else renderItems();
  game.setView('shop');
}
document.querySelectorAll('.tab').forEach((t) => (t.onclick = () => { sfx.click(); switchTab(t.dataset.tab); }));

function selectPreview(id) {
  sfx.click();
  previewId = id;
  const isBoard = id.startsWith('b_');
  const item = isBoard ? getBoard(id) : getSkin(id);
  if (isBoard) { game.setView('shop-board'); game.previewBoard(id); }
  else { game.setView('shop'); game.previewSkin(item); }
  document.querySelectorAll('.card').forEach((c) => c.classList.toggle('preview', c.dataset.id === id));
  updatePreviewBar();
}

function updatePreviewBar() {
  const id = previewId;
  if (!id) return;
  const isBoard = id.startsWith('b_');
  const item = isBoard ? getBoard(id) : getSkin(id);
  const owned = isBoard ? save.boardsOwned.includes(id) : save.owned.includes(id);
  const active = isBoard ? save.board === id : save.skin === id;
  $('previewBar').classList.remove('hidden');
  $('pvName').textContent = item.name;
  $('pvRarity').textContent = isBoard ? 'Skateboard' : RARITY_LABEL[item.rarity];
  $('pvRarity').style.color = isBoard ? '#ffb703' : RARITY_COLOR[item.rarity];
  const btn = $('pvAction');
  if (active) { btn.textContent = '✔ Aktiv'; btn.className = 'mid-btn ghost'; btn.disabled = true; }
  else if (owned) { btn.textContent = 'Auswählen'; btn.className = 'mid-btn alt'; btn.disabled = false; }
  else { btn.innerHTML = `Kaufen <i class="coin-ico"></i>${fmt(item.price)}`; btn.className = 'mid-btn gold'; btn.disabled = save.coins < item.price; }
}

$('pvAction').onclick = () => {
  const id = previewId;
  if (!id) return;
  const isBoard = id.startsWith('b_');
  const item = isBoard ? getBoard(id) : getSkin(id);
  const ownedList = isBoard ? save.boardsOwned : save.owned;
  if (!ownedList.includes(id)) {
    if (!spend(item.price)) { sfx.error(); toast('Nicht genug Münzen!'); return; }
    ownedList.push(id);
    sfx.buy();
    toast(`${item.name} gekauft!`);
  } else sfx.click();
  if (isBoard) save.board = id; else save.skin = id;
  persist();
  refreshCoins();
  updatePreviewBar();
  // Karten aktualisieren
  document.querySelectorAll('.card').forEach((c) => {
    const cid = c.dataset.id;
    if (!cid) return;
    if (cid === id || c.classList.contains('sel')) {
      const fresh = cid.startsWith('b_') ? null : skinCard(getSkin(cid));
      if (fresh) { const img = c.querySelector('img'); c.replaceWith(fresh); if (img && img.src) { fresh.querySelector('img').src = img.src; fresh.querySelector('img').dataset.loaded = '1'; } }
    }
  });
  if (isBoard) renderBoards();
};

// ---------- Themen ----------
function openThemes() {
  const g = $('themeGrid');
  g.innerHTML = '';
  const auto = autoTheme();
  const a = document.createElement('button');
  a.className = 'theme-card auto' + (save.theme === 'auto' ? ' sel' : '');
  a.innerHTML = `<span>📅</span>Automatisch<small>Jetzt: ${THEMES[auto].icon} ${THEMES[auto].name}</small>`;
  a.onclick = () => pickTheme('auto');
  g.appendChild(a);
  for (const k of Object.keys(THEMES)) {
    const b = document.createElement('button');
    b.className = 'theme-card' + (save.theme === k ? ' sel' : '');
    b.innerHTML = `<span>${THEMES[k].icon}</span>${THEMES[k].name}`;
    b.onclick = () => pickTheme(k);
    g.appendChild(b);
  }
  show('themes');
}
function pickTheme(k) {
  sfx.click();
  save.theme = k;
  persist();
  game.setTheme(game.resolveTheme());
  openThemes();
}

// ---------- Rennen ----------
function openRace() {
  $('nameInput').value = save.name || '';
  $('raceStart').classList.remove('hidden');
  $('raceLobby').classList.add('hidden');
  $('lobbyStatus').className = 'status';
  show('race');
}
function myName() {
  const n = ($('nameInput').value || '').trim().slice(0, 14) || 'Spieler';
  save.name = n; persist();
  return n;
}
function lobbyStatus(msg, cls = '') {
  const s = $('lobbyStatus');
  s.textContent = msg;
  s.className = 'status ' + cls;
}

function setupNet() {
  if (net) net.close();
  net = new Net();
  net.on('connected', () => {
    net.send({ t: 'hello', name: save.name || 'Spieler', skin: save.skin, board: save.board });
  });
  net.on('msg', (m) => onNetMsg(m));
  net.on('closed', () => {
    if (game.mode === 'race' && (game.state === 'play' || game.state === 'countdown') && raceInfo && !raceInfo.bot) {
      toast('Gegner hat das Rennen verlassen – du gewinnst!');
      game.opp.finished = false;
      game.finishRace(true);
    } else if (current === 'race') {
      lobbyStatus('Verbindung getrennt.', 'err');
      $('startRaceBtn').classList.add('hidden');
    } else if (current === 'raceResult') {
      $('rematchBtn').disabled = true;
      toast('Gegner ist weg.');
    }
  });
  net.on('error', (e) => { console.warn(e); });
  return net;
}

function onNetMsg(m) {
  if (m.t === 'hello') {
    raceInfo = { oppName: String(m.name || 'Gegner').slice(0, 14), oppSkin: String(m.skin || ''), oppBoard: String(m.board || ''), bot: false };
    lobbyStatus(`Verbunden mit ${raceInfo.oppName}!`, 'ok');
    if (net.isHost) $('startRaceBtn').classList.remove('hidden');
    else lobbyStatus(`Verbunden mit ${raceInfo.oppName}! Warte auf Start …`, 'ok');
  } else if (m.t === 'start') {
    beginRace(Number(m.seed) >>> 0);
  } else if (m.t === 'p') {
    if (game.mode === 'race') game.setOpponentState({ s: +m.s || 0, x: +m.x || 0, y: +m.y || 0, a: String(m.a || 'run'), b: m.b });
  } else if (m.t === 'fin') {
    if (game.mode === 'race') game.opponentFinished(+m.time || 0);
  } else if (m.t === 'rematch') {
    if (net.isHost) hostStart();
    else toast('Gegner will eine Revanche!');
  } else if (m.t === 'full') {
    lobbyStatus('Der Raum ist schon voll.', 'err');
  }
}

$('hostBtn').onclick = async () => {
  sfx.click();
  myName();
  setupNet();
  $('raceStart').classList.add('hidden');
  $('raceLobby').classList.remove('hidden');
  $('codeBox').classList.remove('hidden');
  $('startRaceBtn').classList.add('hidden');
  $('roomCode').textContent = '…';
  lobbyStatus('Erstelle Raum …');
  try {
    const code = await net.host();
    $('roomCode').textContent = code;
    lobbyStatus('Warte auf Mitspieler … Gib deinem Freund den Code!');
  } catch (e) {
    lobbyStatus('Konnte keinen Raum erstellen (' + (e.message || e.type || 'Fehler') + '). Internet an?', 'err');
  }
};
$('joinBtn').onclick = async () => {
  sfx.click();
  const code = $('codeInput').value.trim().toUpperCase();
  if (code.length !== 5) { toast('Der Code hat 5 Zeichen.'); return; }
  myName();
  setupNet();
  $('raceStart').classList.add('hidden');
  $('raceLobby').classList.remove('hidden');
  $('codeBox').classList.add('hidden');
  $('startRaceBtn').classList.add('hidden');
  lobbyStatus('Verbinde mit Raum ' + code + ' …');
  try {
    await net.join(code);
    lobbyStatus('Verbunden! Warte auf Start …', 'ok');
  } catch (e) {
    lobbyStatus((e.message || 'Verbindung fehlgeschlagen') + '.', 'err');
  }
};
$('copyBtn').onclick = () => {
  const code = $('roomCode').textContent;
  if (navigator.share) navigator.share({ title: 'Street Rush', text: `Lauf gegen mich in Street Rush! Raum-Code: ${code}` }).catch(() => {});
  else if (navigator.clipboard) navigator.clipboard.writeText(code).then(() => toast('Code kopiert!')).catch(() => {});
};
$('startRaceBtn').onclick = () => { sfx.click(); hostStart(); };
$('leaveBtn').onclick = () => { sfx.click(); closeLobby(); openRace(); };
$('botBtn').onclick = () => {
  sfx.click();
  myName();
  if (net) { net.close(); net = null; }
  const names = ['Blitz-Bot', 'Rail-Robo', 'Turbo-Tom', 'Skate-Sam', 'Neon-Nina'];
  raceInfo = { oppName: names[Math.floor(Math.random() * names.length)], oppSkin: 'g' + Math.floor(Math.random() * 500), oppBoard: 'b_classic', bot: true };
  beginRace(Math.floor(Math.random() * 1e9));
};

function hostStart() {
  const seed = Math.floor(Math.random() * 1e9);
  net.send({ t: 'start', seed });
  beginRace(seed);
}

function beginRace(seed) {
  unlockAudio();
  bot = raceInfo.bot ? new Bot(seed, (s) => speedAt(s, 'race'), 0.93 + Math.random() * 0.06) : null;
  game.start('race', { seed, raceLen: RACE_LEN, oppName: raceInfo.oppName, oppSkin: raceInfo.oppSkin, oppBoard: raceInfo.oppBoard });
  hudCache.pb = null;
  show('hud');
  input.enabled = true;
  $('rematchBtn').disabled = false;
}

function onRaceEnd(r) {
  input.enabled = false;
  const reward = r.won ? (raceInfo && raceInfo.bot ? 250 : 500) : (raceInfo && raceInfo.bot ? 25 : 100);
  addCoins(reward + r.coins);
  save.racesPlayed++;
  if (r.won) save.racesWon++;
  persist();
  $('rrTitle').textContent = r.won ? 'GEWONNEN!' : 'VERLOREN!';
  $('rrTitle').style.color = r.won ? '#2ee59d' : '#ff6b6b';
  $('rrText').textContent = r.won ? `Du warst schneller als ${r.oppName}!` : `${r.oppName} war diesmal schneller.`;
  $('rrTime').textContent = r.time.toFixed(1) + ' s';
  $('rrReward').innerHTML = `<i class="coin-ico"></i>${fmt(reward + r.coins)}`;
  $('rematchBtn').disabled = !(raceInfo && (raceInfo.bot || (net && net.open)));
  show('raceResult');
}
$('rematchBtn').onclick = () => {
  sfx.click();
  if (raceInfo && raceInfo.bot) { $('botBtn').onclick(); return; }
  if (!net || !net.open) return;
  if (net.isHost) hostStart();
  else { net.send({ t: 'rematch' }); toast('Revanche angefragt …'); }
};
$('rrMenuBtn').onclick = () => { sfx.click(); leaveRace(); };

function leaveRace() {
  closeLobby();
  bot = null;
  game.backToMenu();
  show('menu');
}
function closeLobby() {
  if (net) { net.close(); net = null; }
  raceInfo = null;
}

// ---------- Start ----------
refreshMenu();
$('loading').classList.add('hidden');
show('menu');
startMusic(game.themeKey);

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
