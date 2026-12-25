// Laat op elk circuit zes computerkarts drie rondes rijden, zonder beeld.
import { build } from 'esbuild'; import fs from 'fs';
await build({ stdin: { contents: "export * from './src/baan.js'; export * from './src/rijden.js';", resolveDir: '.' }, bundle: true, format: 'esm', platform: 'node', outfile: 'test/uit/kern.mjs', logLevel: 'error' });
const { circuits, maakBaan, HALF, MUUR, stap, tel, bots, computer, nieuweKart } = await import('./uit/kern.mjs?' + Date.now());
let svg = '', fout = 0;
for (const [n, c] of circuits.entries()) {
  const b = maakBaan(c), ks = Array.from({ length: 6 }, (_, k) => Object.assign(nieuweKart(b.plaats(k)), { nr: k, eigen: (k % 3 - 1) * 0.4 })), dt = 1 / 60; let gras = 0, muur = 0, botsing = 0, t = 0; const rondes = [];
  let krap = Infinity; for (let i = 0; i < b.N; i += 5) for (let j = i + Math.round(40 / b.STEP); j < i + b.N - 40 / b.STEP; j += 5) krap = Math.min(krap, Math.hypot(b.at(i).x - b.at(j).x, b.at(i).z - b.at(j).z));
  for (; t < 400 && ks.some((k) => !k.klaar); t += dt) for (const k of ks) { const v = k.done; stap(k, computer(k, b, HALF, ks, 0.98 - k.nr * 0.015, dt), b, HALF, MUUR, dt); for (const o of ks) if (o !== k && bots(k, o, 0.5) > 1) botsing++; const r = tel(k, v, t, dt, b, 3); if (r && !k.nr) rondes.push(r.toFixed(1)); if (Math.abs(k.side) > HALF + 0.8) gras++; if (k.wall) muur++; }
  const goed = ks.every((k) => k.klaar); if (!goed) fout++;
  console.log(goed ? 'OK  ' : 'FOUT', c.naam.padEnd(12), 'lengte', Math.round(b.L), 'm, recht', Math.round(b.recht), 'm, smalste afstand', krap.toFixed(0), 'm, rondes', rondes.join('/'), '| gras', (gras / 60).toFixed(1), 's muur', (muur / 60).toFixed(1), 's botsingen', botsing, '| top', Math.max(...b.punten.map((p) => p.speed)).toFixed(0), 'min', Math.min(...b.punten.map((p) => p.speed)).toFixed(0));
  const s = 440 / Math.max(b.vak.x1 - b.vak.x0, b.vak.z1 - b.vak.z0), X = (x) => (n % 4) * 480 + 20 + (x - b.vak.x0) * s, Z = (z) => Math.floor(n / 4) * 480 + 25 + (z - b.vak.z0) * s, lijn = (f) => 'M' + b.punten.filter((_, i) => i % 3 === 0).map((p) => { const q = f(p); return X(q[0]).toFixed(1) + ' ' + Z(q[1]).toFixed(1); }).join('L') + 'Z';
  const st = b.at(b.start), pijl = b.at(b.start + 30); svg += `<path d="${lijn((p) => [p.x, p.z])}" stroke="#888" stroke-width="${9 * s}" fill="none"/><path d="M${c.punten.map((p) => X(p[0]) + ' ' + Z(p[1])).join('L')}Z" stroke="#06f" fill="none"/><path d="${lijn((p) => [p.x + p.nx * p.line, p.z + p.nz * p.line])}" stroke="#e00" fill="none"/><circle cx="${X(st.x)}" cy="${Z(st.z)}" r="6"/><path d="M${X(st.x)} ${Z(st.z)}L${X(pijl.x)} ${Z(pijl.z)}" stroke="#000" stroke-width="3"/><text x="${(n % 4) * 480 + 20}" y="${Math.floor(n / 4) * 480 + 18}">${c.naam}</text>`;
}
fs.writeFileSync('test/uit/banen.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="960" style="background:#fff">${svg}</svg>`);
{ const b = maakBaan(circuits[2]), dt = 1 / 60; for (const n of [0.77, 0.88, 0.98]) { const k = Object.assign(nieuweKart(b.plaats(0)), { nr: 0 }); for (let t = 0; t < 250 && !k.klaar; t += dt) { const v = k.done; stap(k, computer(k, b, HALF, [k], n, dt), b, HALF, MUUR, dt, 0.985); tel(k, v, t, dt, b, 2); } console.log('Lonato niveau', n, k.beste.toFixed(1)); } }
process.exit(fout ? 1 : 0);
