// Speicherstand im Browser (localStorage).
const KEY = 'streetrush_save_v1';

const defaults = {
  coins: 250,
  highscore: 0,
  bestDistance: 0,
  owned: ['f_street'],
  skin: 'f_street',
  boardsOwned: ['b_classic'],
  board: 'b_classic',
  skateboards: 3,
  upgrades: { magnet: 0, shoes: 0, multi: 0, jetpack: 0, board: 0 },
  theme: 'auto',
  sound: true,
  music: true,
  name: '',
  racesWon: 0,
  racesPlayed: 0,
  totalCoins: 0,
};

function load() {
  let d = null;
  try {
    d = JSON.parse(localStorage.getItem(KEY));
  } catch (e) { /* ignorieren */ }
  const base = JSON.parse(JSON.stringify(defaults));
  if (!d || typeof d !== 'object') return base;
  const out = Object.assign(base, d);
  out.upgrades = Object.assign({}, defaults.upgrades, d.upgrades || {});
  if (!Array.isArray(out.owned)) out.owned = ['f_street'];
  if (!Array.isArray(out.boardsOwned)) out.boardsOwned = ['b_classic'];
  return out;
}

export const save = load();

export function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch (e) { /* privat-modus o.ä. */ }
}

export function addCoins(n) {
  save.coins += n;
  if (n > 0) save.totalCoins += n;
  persist();
}

export function spend(n) {
  if (save.coins < n) return false;
  save.coins -= n;
  persist();
  return true;
}
