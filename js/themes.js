// Jahreszeiten- und Feiertags-Themen.
export const THEMES = {
  christmas: {
    name: 'Weihnachten', icon: '🎄',
    sky: ['#14244a', '#5a6fa8', '#c9d6ee'],
    fog: 0x9fb0d4, fogNear: 60, fogFar: 230,
    sun: 0xfff1dd, sunI: 1.6, hemiSky: 0xc8d8ff, hemiGround: 0x8090b0, hemiI: 1.15,
    ground: 0xf4f7ff, ballast: '#8c8f99', sleeper: '#5b4a3e', snowy: true,
    particles: 'snow', night: true, moon: true,
    buildings: ['#7d3b3b', '#3e5a7a', '#8a6f4f', '#5d6e5a', '#9a8a7a', '#6c4f7a'],
    trains: [['#c0262d', '#f3f3f3'], ['#1f7a3d', '#f6d65c'], ['#2c4f9e', '#ffffff']],
    deco: 'christmas',
  },
  halloween: {
    name: 'Halloween', icon: '🎃',
    sky: ['#0d0718', '#3b1a4f', '#c4571b'],
    fog: 0x3a2142, fogNear: 40, fogFar: 190,
    sun: 0xffb36b, sunI: 1.1, hemiSky: 0x9a6ad0, hemiGround: 0x2a1a20, hemiI: 1.0,
    ground: 0x3b3328, ballast: '#55504a', sleeper: '#3a2e26',
    particles: 'leaves', night: true, moon: true,
    buildings: ['#3b3047', '#2e2a36', '#4a3a2e', '#3a3f45', '#52354a'],
    trains: [['#2b2b2b', '#ff7a1a'], ['#4b2a6b', '#9cff57'], ['#5a1d1d', '#e8e8e8']],
    deco: 'halloween',
  },
  easter: {
    name: 'Ostern', icon: '🐰',
    sky: ['#5fb6ff', '#a6d9ff', '#f6f0ff'],
    fog: 0xdfeefc, fogNear: 80, fogFar: 260,
    sun: 0xfff6e0, sunI: 2.4, hemiSky: 0xd8ecff, hemiGround: 0x9bc77a, hemiI: 1.2,
    ground: 0x7fcf5a, ballast: '#9a958c', sleeper: '#6e5847',
    particles: 'petals', night: false,
    buildings: ['#f2b8c6', '#b8e0f2', '#f7e3a1', '#c9b8f2', '#b8f2cf', '#f2d0b8'],
    trains: [['#ff9ec7', '#ffffff'], ['#7fd3ff', '#fff59e'], ['#b49cff', '#ffffff']],
    deco: 'easter',
  },
  spring: {
    name: 'Frühling', icon: '🌸',
    sky: ['#4aa6f0', '#9fd2fa', '#eaf6ff'],
    fog: 0xd6ebfa, fogNear: 80, fogFar: 260,
    sun: 0xfff4e0, sunI: 2.3, hemiSky: 0xd0e8ff, hemiGround: 0x88b866, hemiI: 1.15,
    ground: 0x74c050, ballast: '#9a958c', sleeper: '#6e5847',
    particles: 'petals', night: false,
    buildings: ['#d9a07a', '#a7b8c9', '#e6d3a3', '#b5927a', '#9fb39a', '#c98f8f'],
    trains: [['#1f6fd1', '#f5f5f5'], ['#e8b923', '#333333'], ['#d14b2a', '#f2f2f2']],
    deco: 'spring',
  },
  summer: {
    name: 'Sommer', icon: '☀️',
    sky: ['#2a8ff0', '#7cc4ff', '#e3f4ff'],
    fog: 0xcfe8ff, fogNear: 90, fogFar: 280,
    sun: 0xfff0d0, sunI: 2.7, hemiSky: 0xcfe6ff, hemiGround: 0xa89a6a, hemiI: 1.15,
    ground: 0x8bbf4a, ballast: '#a39c90', sleeper: '#73604f',
    particles: null, night: false,
    buildings: ['#e0b48a', '#9dc3d9', '#f0dcb0', '#d98f6f', '#a0c9a0', '#e6e0d0'],
    trains: [['#ff5a36', '#ffffff'], ['#00a6a6', '#ffe14d'], ['#3b5bdb', '#ffffff']],
    deco: 'summer',
  },
  autumn: {
    name: 'Herbst', icon: '🍂',
    sky: ['#4d7fb8', '#a8c0d8', '#f2dcc0'],
    fog: 0xd8c8b4, fogNear: 60, fogFar: 230,
    sun: 0xffd9a8, sunI: 2.0, hemiSky: 0xe0d0c0, hemiGround: 0x8a6a40, hemiI: 1.1,
    ground: 0x9c8a3c, ballast: '#958d82', sleeper: '#6a5443',
    particles: 'leaves', night: false,
    buildings: ['#a65d3f', '#7a8a99', '#c9a26b', '#8f5e4a', '#6f7f6a', '#b5835a'],
    trains: [['#c2410c', '#fef3c7'], ['#4b5563', '#fbbf24'], ['#7c2d12', '#e5e7eb']],
    deco: 'autumn',
  },
  winter: {
    name: 'Winter', icon: '❄️',
    sky: ['#7d97b8', '#b9c9dc', '#eef3f8'],
    fog: 0xdfe7f0, fogNear: 50, fogFar: 210,
    sun: 0xf0f4ff, sunI: 1.9, hemiSky: 0xe8f0ff, hemiGround: 0xa0a8b8, hemiI: 1.25,
    ground: 0xf2f5fa, ballast: '#8c8f99', sleeper: '#5b4a3e', snowy: true,
    particles: 'snow', night: false,
    buildings: ['#8a6a5a', '#5f7590', '#a8a090', '#6f6070', '#7f8f8a'],
    trains: [['#2563eb', '#f1f5f9'], ['#b91c1c', '#f1f5f9'], ['#334155', '#facc15']],
    deco: 'winter',
  },
};

export function easterDate(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day);
}

// Wählt das Thema nach dem echten Datum.
export function autoTheme(date = new Date()) {
  const y = date.getFullYear(), m = date.getMonth() + 1, d = date.getDate();
  const easter = easterDate(y);
  const diff = (date - easter) / 86400000;
  if (diff >= -14 && diff <= 7) return 'easter';
  if (m === 10 || (m === 11 && d <= 2)) return 'halloween';
  if ((m === 11 && d >= 24) || (m === 12 && d <= 26)) return 'christmas';
  if (m === 12 || m <= 2) return 'winter';
  if (m <= 5) return 'spring';
  if (m <= 8) return 'summer';
  return 'autumn';
}
