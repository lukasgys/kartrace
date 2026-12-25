import circuits from '../data/circuits.json';
import { GRIP, VMAX, REM } from './rijden.js';
export { circuits };
export const BREED = 9, HALF = BREED / 2, MUUR = HALF + 3.3;
const KLEINSTE_BOCHT = 6.8; // meter, anders kan een kart de bocht niet halen

/** Gelijke stappen langs een gesloten lijn. */
function verdeel(p, n) {
  const m = p.length, d = [0];
  for (let i = 0; i < m; i++) { const a = p[i], b = p[(i + 1) % m]; d.push(d[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const L = d[m], uit = []; let k = 0;
  for (let i = 0; i < n; i++) { const s = (i / n) * L; while (d[k + 1] < s) k++; const a = p[k], b = p[(k + 1) % m], t = (s - d[k]) / (d[k + 1] - d[k] || 1); uit.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  return { punten: uit, L };
}
/** De kaart bestaat uit rechte stukjes. Rond de hoeken af, en scherpe bochten iets meer. */
function rond(p) {
  const n = p.length, w = (i) => p[(i + n) % n];
  const middel = (deel) => p.map((q, i) => { const a = w(i - 1), b = w(i + 1), k = deel(i); return [q[0] + ((a[0] + b[0]) / 2 - q[0]) * k, q[1] + ((a[1] + b[1]) / 2 - q[1]) * k]; });
  for (let r = 0; r < 14; r++) p = middel(() => 0.5);
  for (let r = 0; r < 500; r++) {
    const scherp = p.map((_, i) => bocht(w(i - 2), w(i), w(i + 2)) > 1 / KLEINSTE_BOCHT);
    if (!scherp.some(Boolean)) break;
    p = middel((i) => { for (let k = -5; k <= 5; k++) if (scherp[(i + k + n) % n]) return 0.5; return 0; });
  }
  return p;
}
const bocht = (a, b, c) => { const x1 = b[0] - a[0], y1 = b[1] - a[1], x2 = c[0] - b[0], y2 = c[1] - b[1], x3 = c[0] - a[0], y3 = c[1] - a[1]; return Math.abs(2 * (x1 * y2 - y1 * x2)) / (Math.hypot(x1, y1) * Math.hypot(x2, y2) * Math.hypot(x3, y3) || 1); };

export function maakBaan(c) {
  let p = c.punten.map((q) => [...q]); if (c.omgekeerd) p.reverse();
  const ruw = verdeel(p, Math.round(verdeel(p, 10).L));
  p = rond(ruw.punten);
  const L0 = verdeel(p, 10).L, N = Math.round(L0 / 0.6), { punten: q, L } = verdeel(p, N), STEP = L / N;
  const punten = q.map(([x, z], i) => { const a = q[(i - 1 + N) % N], b = q[(i + 1) % N], d = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / d, tz = (b[1] - a[1]) / d; return { x, z, tx, tz, nx: tz, nz: -tx, bend: 0, line: 0, speed: 0 }; });
  const wrap = (i) => ((i % N) + N) % N, at = (i) => punten[wrap(i)];
  for (let i = 0; i < N; i++) { const a = at(i - 4), b = at(i + 4); punten[i].bend = (a.tz * b.tx - a.tx * b.tz) / (8 * STEP); }
  const glad = (key, r) => { const uit = punten.map((_, i) => { let s = 0; for (let k = -r; k <= r; k++) s += at(i + k)[key]; return s / (2 * r + 1); }); punten.forEach((o, i) => { o[key] = uit[i]; }); };
  glad('bend', 5);

  // Rijlijn: zo recht mogelijk door de bochten, met steunpunten om de vier meter
  const stap = 7, M = Math.floor(N / stap), s = new Float64Array(M), grens = HALF - 1.25, r = (k) => { k = ((k % M) + M) % M; const o = punten[k * stap]; return [o.x + o.nx * s[k], o.z + o.nz * s[k]]; };
  for (let t = 0; t < 1500; t++) for (let k = 0; k < M; k++) {
    const [a, b, m, d, e] = [r(k - 2), r(k - 1), r(k), r(k + 1), r(k + 2)], o = punten[k * stap], f = (j) => (-a[j] + 4 * b[j] - 6 * m[j] + 4 * d[j] - e[j]) / 6;
    s[k] = Math.max(-grens, Math.min(grens, s[k] + (f(0) * o.nx + f(1) * o.nz) * 0.9));
  }
  for (let i = 0; i < N; i++) { const k = i / stap, a = Math.floor(k) % M, t = k - Math.floor(k); punten[i].line = s[a] + (s[(a + 1) % M] - s[a]) * t; }
  glad('line', 6);
  const lijn = (i) => { const o = at(i); return [o.x + o.nx * o.line, o.z + o.nz * o.line]; };
  for (let i = 0; i < N; i++) punten[i].speed = Math.min(VMAX, Math.sqrt((GRIP * 0.9) * Math.min(1e4, 1 / Math.max(1e-4, bocht(lijn(i - 6), lijn(i), lijn(i + 6))))));
  for (let i = 2 * N; i >= 0; i--) at(i).speed = Math.min(at(i).speed, Math.sqrt(at(i + 1).speed ** 2 + 2 * REM * 0.72 * STEP));

  // Start op het langste rechte stuk, op een derde ervan
  let best = 0, begin = 0; for (let i = 0; i < N; i++) { let k = 0; while (k < N && Math.abs(at(i + k).bend) < 0.008) k++; if (k > best) { best = k; begin = i; } }
  const start = wrap(begin + Math.round(Math.max(best * 0.45, Math.min(best * 0.8, 24 / STEP))));

  /** Het dichtstbijzijnde punt, alleen in de buurt van het vorige: zo kun je geen stuk overslaan. */
  function nearest(x, z, bij, heel) {
    let b = bij, dist = Infinity; const van = heel ? 0 : -14, tot = heel ? N - 1 : 22;
    for (let k = van; k <= tot; k++) { const o = at(bij + k), d = (o.x - x) ** 2 + (o.z - z) ** 2; if (d < dist) { dist = d; b = wrap(bij + k); } }
    const o = at(b); return { i: b, side: (x - o.x) * o.nx + (z - o.z) * o.nz };
  }
  const clear = (x, z) => { let d = Infinity; for (let i = 0; i < N; i += 4) { const o = punten[i]; d = Math.min(d, (o.x - x) ** 2 + (o.z - z) ** 2); } return Math.sqrt(d); };
  /** Startplaatsen: om en om links en rechts, zes meter uit elkaar. */
  const plaats = (k) => { const af = 5 + k * 4.5, o = at(start - Math.round(af / STEP)), kant = k % 2 ? -1.9 : 1.9; return { x: o.x + o.nx * kant, z: o.z + o.nz * kant, a: Math.atan2(o.tx, o.tz), i: wrap(start - Math.round(af / STEP)), done: -Math.round(af / STEP) }; };
  const xs = punten.map((o) => o.x), zs = punten.map((o) => o.z), vak = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  return { id: c.id, naam: c.naam, land: c.land, punten, at, wrap, nearest, clear, plaats, N, STEP, L, start, vak, recht: best * STEP };
}
/** Klein plaatje van de baan voor het menu en in beeld. */
export function schets(c) {
  const xs = c.punten.map((p) => p[0]), zs = c.punten.map((p) => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), b = Math.max(...xs) - x0, h = Math.max(...zs) - z0, r = 14;
  return { vak: [x0 - r, z0 - r, b + 2 * r, h + 2 * r], pad: 'M' + c.punten.map((p) => p.join(' ')).join('L') + 'Z' };
}
