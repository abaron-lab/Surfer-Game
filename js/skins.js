// Skins: handgemachte "Featured"-Skins + eine fast unendliche, generierte Galerie.
import { mulberry32, pick, weighted, hsl } from './util.js';

const SKIN_TONES = [0xf6d3b3, 0xeec19a, 0xd9a578, 0xb97f55, 0x8d5a3b, 0x5e3a24];
const HAIR = [0x1b1410, 0x3b2516, 0x6b4426, 0xb8862b, 0xe6c46b, 0xc0392b, 0x6c5ce7, 0x00b894, 0xf5f5f5, 0xff6fb1];

const base = {
  skin: 0xeec19a, hair: 0x2b1d12, hairStyle: 'short',
  top: 'hoodie', topColor: 0x3d5afe, topColor2: 0xffffff,
  pants: 'baggy', pantsColor: 0x3b5b8c,
  shoes: 'sneaker', shoeColor: 0xffffff, shoeColor2: 0xe53935,
  head: 'none', headColor: 0x222222,
  mask: 'none', maskColor: 0x111111,
  acc: [], accColor: 0xffd700,
};

function S(id, name, price, rarity, p) {
  return Object.assign({}, base, { id, name, price, rarity }, p);
}

export const FEATURED = [
  S('f_street', 'Straßen-Kid', 0, 'common', { top: 'hoodie', topColor: 0xff5722, pants: 'baggy', pantsColor: 0x3b5b8c, head: 'capback', headColor: 0x1e88e5 }),
  S('f_mask', 'Maskenmann', 500, 'rare', { top: 'hoodie', topColor: 0x1c1c1c, topColor2: 0x9e9e9e, pants: 'baggy', pantsColor: 0x2b2b2b, head: 'hood', headColor: 0x1c1c1c, mask: 'ski', maskColor: 0x121212, shoeColor2: 0x111111 }),
  S('f_baggy', 'Baggy King', 750, 'rare', { top: 'oversize', topColor: 0xfdd835, topColor2: 0x111111, pants: 'baggy', pantsColor: 0x5c86c4, head: 'capback', headColor: 0x111111, acc: ['chain'], skin: 0x8d5a3b, hair: 0x111111 }),
  S('f_bandana', 'Bandana Girl', 750, 'rare', { hairStyle: 'long', hair: 0x6b4426, top: 'jacket', topColor: 0xe91e63, topColor2: 0xffffff, pants: 'cargo', pantsColor: 0x4e5b31, mask: 'bandana', maskColor: 0xd32f2f, acc: ['headphones'], accColor: 0x212121 }),
  S('f_ninja', 'Gleis-Ninja', 1500, 'epic', { top: 'tee', topColor: 0x111111, topColor2: 0xd50000, pants: 'joggers', pantsColor: 0x111111, mask: 'ninja', maskColor: 0x111111, head: 'headband', headColor: 0xd50000, shoeColor: 0x111111, shoeColor2: 0xd50000 }),
  S('f_gas', 'Gasmasken-Gang', 2000, 'epic', { top: 'jacket', topColor: 0x556b2f, topColor2: 0xffa000, pants: 'cargo', pantsColor: 0x3e3e3e, mask: 'gas', maskColor: 0x2e2e2e, head: 'beanie', headColor: 0x333333, acc: ['backpack'], accColor: 0x795548, shoes: 'high', shoeColor: 0x3e2723 }),
  S('f_carnival', 'Karneval', 1200, 'rare', { hairStyle: 'bun', hair: 0x111111, top: 'tank', topColor: 0x8e24aa, topColor2: 0xffd600, pants: 'shorts', pantsColor: 0x283593, mask: 'carnival', maskColor: 0xffd600, shoeColor: 0xff4081 }),
  S('f_skull', 'Totenkopf', 2500, 'epic', { top: 'hoodie', topColor: 0x212121, topColor2: 0xffffff, pants: 'baggy', pantsColor: 0x1a1a1a, mask: 'skull', maskColor: 0xf5f5f5, head: 'hood', headColor: 0x212121, shoeColor: 0x111111, shoeColor2: 0xffffff }),
  S('f_hockey', 'Eishockey-Psycho', 3000, 'epic', { top: 'jacket', topColor: 0x37474f, topColor2: 0xc62828, pants: 'baggy', pantsColor: 0x263238, mask: 'hockey', maskColor: 0xfafafa, shoes: 'high', shoeColor: 0x263238 }),
  S('f_drip', 'Drip Lord', 5000, 'legendary', { top: 'oversize', topColor: 0xffffff, topColor2: 0xff1744, pants: 'baggy', pantsColor: 0x0d47a1, shoes: 'chunky', shoeColor: 0xffffff, shoeColor2: 0xff1744, head: 'bucket', headColor: 0xfafafa, acc: ['chain', 'glasses'], accColor: 0xffd700, skin: 0x5e3a24 }),
  S('f_gold', 'Goldjunge', 10000, 'legendary', { top: 'jacket', topColor: 0xffc400, topColor2: 0x111111, pants: 'baggy', pantsColor: 0x111111, shoes: 'chunky', shoeColor: 0xffd54f, shoeColor2: 0x111111, head: 'crown', headColor: 0xffd700, acc: ['chain', 'glasses'], accColor: 0xffd700 }),
  S('f_elf', 'Weihnachtself', 1500, 'epic', { top: 'hoodie', topColor: 0x2e7d32, topColor2: 0xffffff, pants: 'joggers', pantsColor: 0xc62828, head: 'santa', headColor: 0xd32f2f, shoeColor: 0x2e7d32, shoeColor2: 0xffd600, theme: 'christmas' }),
  S('f_pumpkin', 'Kürbiskopf', 1500, 'epic', { top: 'hoodie', topColor: 0x4a148c, topColor2: 0xff6d00, pants: 'baggy', pantsColor: 0x212121, mask: 'pumpkin', maskColor: 0xff6d00, shoeColor: 0x212121, shoeColor2: 0xff6d00, theme: 'halloween' }),
  S('f_bunny', 'Osterhase', 1500, 'epic', { top: 'hoodie', topColor: 0xf8bbd0, topColor2: 0xffffff, pants: 'baggy', pantsColor: 0xb3e5fc, head: 'bunny', headColor: 0xffffff, shoeColor: 0xffffff, shoeColor2: 0xf48fb1, theme: 'easter' }),
  S('f_frost', 'Frostbeule', 1200, 'rare', { top: 'jacket', topColor: 0x4fc3f7, topColor2: 0xffffff, pants: 'baggy', pantsColor: 0x455a64, head: 'beanie', headColor: 0xffffff, mask: 'surgical', maskColor: 0x81d4fa, acc: ['headphones'], accColor: 0xffffff }),
  S('f_punk', 'Punk Rocker', 2000, 'epic', { hairStyle: 'mohawk', hair: 0xff1744, top: 'jacket', topColor: 0x111111, topColor2: 0xbdbdbd, pants: 'skinny', pantsColor: 0x37474f, shoes: 'high', shoeColor: 0x111111, acc: ['chain'], accColor: 0xbdbdbd }),
  S('f_afro', 'Groove Master', 1000, 'rare', { hairStyle: 'afro', hair: 0x1b1410, skin: 0x8d5a3b, top: 'tee', topColor: 0xff9100, topColor2: 0x6200ea, pants: 'baggy', pantsColor: 0x6200ea, acc: ['glasses'], accColor: 0x111111 }),
];

export const POLICE = Object.assign({}, base, {
  id: 'police', name: 'Kommissar', skin: 0xf0c8a0, hair: 0x5a4030,
  top: 'police', topColor: 0x1a2a5a, topColor2: 0xffd54f,
  pants: 'skinny', pantsColor: 0x1a2340, shoes: 'sneaker', shoeColor: 0x111111, shoeColor2: 0x111111,
  head: 'police', headColor: 0x1a2a5a, mask: 'mustache', maskColor: 0x5a4030, acc: [],
});

// ---------- Generierte Galerie ----------
const ADJ = ['Neon', 'Shadow', 'Street', 'Urban', 'Turbo', 'Midnight', 'Golden', 'Toxic', 'Frozen', 'Blazing', 'Silent', 'Wild', 'Cyber', 'Retro', 'Cosmic', 'Electric', 'Savage', 'Lucky', 'Crazy', 'Royal', 'Ghost', 'Hyper', 'Velvet', 'Rusty', 'Pixel', 'Mega', 'Stealth', 'Funky', 'Galaxy', 'Thunder'];
const NOUN = ['Rider', 'Runner', 'Tagger', 'Skater', 'Rebel', 'Fox', 'Wolf', 'Panther', 'Hustler', 'Viper', 'Phantom', 'Bandit', 'Raven', 'Hawk', 'Shark', 'Tiger', 'Ninja', 'Dealer', 'Racer', 'Joker', 'Rookie', 'Legend', 'Cobra', 'Comet', 'Drifter', 'Outlaw', 'Spark', 'Nomad', 'Maverick', 'Boss'];

const RARITY_PRICE = { common: 300, rare: 900, epic: 2500, legendary: 7500 };
export const RARITY_LABEL = { common: 'Normal', rare: 'Selten', epic: 'Episch', legendary: 'Legendär' };
export const RARITY_COLOR = { common: '#9aa5b1', rare: '#3fa9ff', epic: '#b46bff', legendary: '#ffb300' };

function randColor(r, sat = 0.75) {
  const mode = r();
  if (mode < 0.18) return pick(r, [0x111111, 0x1f1f1f, 0xf5f5f5, 0x9e9e9e, 0x3e3e3e]);
  return hsl(r() * 360, sat * (0.5 + r() * 0.5), 0.3 + r() * 0.4);
}

const galleryCache = new Map();

export function gallerySkin(n) {
  if (galleryCache.has(n)) return galleryCache.get(n);
  const r = mulberry32(n * 7919 + 13);
  const rarity = weighted(r, [['common', 55], ['rare', 28], ['epic', 13], ['legendary', 4]]);
  const fancy = { common: 0, rare: 1, epic: 2, legendary: 3 }[rarity];
  const masks = fancy >= 2 ? ['ski', 'bandana', 'gas', 'ninja', 'skull', 'hockey', 'carnival', 'surgical'] : ['none', 'none', 'bandana', 'surgical', 'ski'];
  const heads = ['none', 'cap', 'capback', 'beanie', 'hood', 'bucket', 'headband'].concat(fancy >= 3 ? ['crown'] : []);
  const accPool = ['chain', 'headphones', 'backpack', 'glasses'];
  const acc = [];
  for (let i = 0; i < fancy + (r() < 0.4 ? 1 : 0); i++) {
    const a = pick(r, accPool);
    if (!acc.includes(a)) acc.push(a);
  }
  const jeans = [0x3b5b8c, 0x5c86c4, 0x1f3a5f, 0x2b2b2b, 0x8aa6c9, 0x111111];
  const skin = Object.assign({}, base, {
    id: 'g' + n,
    name: `${pick(r, ADJ)} ${pick(r, NOUN)} #${n}`,
    rarity,
    price: Math.round(RARITY_PRICE[rarity] * (0.8 + r() * 0.5) / 50) * 50,
    skin: pick(r, SKIN_TONES),
    hair: pick(r, HAIR),
    hairStyle: pick(r, ['short', 'short', 'long', 'afro', 'bun', 'mohawk', 'none']),
    top: pick(r, ['hoodie', 'hoodie', 'tee', 'jacket', 'tank', 'oversize']),
    topColor: randColor(r), topColor2: randColor(r),
    pants: pick(r, ['baggy', 'baggy', 'baggy', 'cargo', 'joggers', 'shorts', 'skinny']),
    pantsColor: r() < 0.55 ? pick(r, jeans) : randColor(r, 0.6),
    shoes: pick(r, ['sneaker', 'high', 'chunky']),
    shoeColor: randColor(r), shoeColor2: randColor(r),
    head: pick(r, heads), headColor: randColor(r),
    mask: pick(r, masks), maskColor: randColor(r),
    acc, accColor: pick(r, [0xffd700, 0xc0c0c0, 0x111111, randColor(r)]),
  });
  galleryCache.set(n, skin);
  return skin;
}

export function getSkin(id) {
  if (!id) return FEATURED[0];
  if (id[0] === 'g') {
    const n = parseInt(id.slice(1), 10);
    if (Number.isFinite(n) && n >= 0) return gallerySkin(n);
  }
  return FEATURED.find((s) => s.id === id) || FEATURED[0];
}

// ---------- Skateboard-Designs ----------
export const BOARDS = [
  { id: 'b_classic', name: 'Classic', price: 0, c1: '#d84315', c2: '#ffcc80', pattern: 'text', text: 'SK8', wheel: 0xfff3e0 },
  { id: 'b_stripes', name: 'Zebra', price: 600, c1: '#111111', c2: '#ffffff', pattern: 'stripes', wheel: 0xffffff },
  { id: 'b_flame', name: 'Feuer', price: 1200, c1: '#1a1a1a', c2: '#ff6d00', pattern: 'flame', wheel: 0xff9100, trail: 0xff6d00 },
  { id: 'b_neon', name: 'Neon Blitz', price: 1800, c1: '#120036', c2: '#00e5ff', pattern: 'bolt', wheel: 0x00e5ff, trail: 0x00e5ff, glow: true },
  { id: 'b_dots', name: 'Bubblegum', price: 900, c1: '#ff80ab', c2: '#ffffff', pattern: 'dots', wheel: 0xffffff },
  { id: 'b_check', name: 'Checker', price: 900, c1: '#ffffff', c2: '#111111', pattern: 'check', wheel: 0x111111 },
  { id: 'b_gold', name: 'Gold Deck', price: 6000, c1: '#ffd54f', c2: '#8d6e00', pattern: 'text', text: '24K', wheel: 0xffd700, trail: 0xffd700, glow: true },
  { id: 'b_toxic', name: 'Toxic', price: 2500, c1: '#1b5e20', c2: '#b2ff59', pattern: 'bolt', wheel: 0xb2ff59, trail: 0x76ff03, glow: true },
];

export function getBoard(id) {
  return BOARDS.find((b) => b.id === id) || BOARDS[0];
}
