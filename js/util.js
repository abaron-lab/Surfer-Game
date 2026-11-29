// Kleine Hilfsfunktionen: deterministischer Zufall, Mathe.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
export const range = (r, a, b) => a + (b - a) * r();
export const irange = (r, a, b) => Math.floor(a + (b - a + 1) * r());
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export function weighted(r, entries) {
  // entries: [[value, weight], ...]
  let total = 0;
  for (const e of entries) total += e[1];
  let x = r() * total;
  for (const e of entries) {
    x -= e[1];
    if (x <= 0) return e[0];
  }
  return entries[entries.length - 1][0];
}
export function hsl(h, s, l) {
  // h 0..360, s,l 0..1 -> hex int
  s = clamp(s, 0, 1); l = clamp(l, 0, 1);
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255);
}
export const hex = (n) => '#' + n.toString(16).padStart(6, '0');
export function fmt(n) {
  return Math.floor(n).toLocaleString('de-DE');
}
