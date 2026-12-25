import { build } from 'esbuild'; import fs from 'fs';
fs.rmSync('uit', { recursive: true, force: true }); fs.mkdirSync('uit/model', { recursive: true });
const uitslag = await build({ metafile: true, entryPoints: { spel: 'src/main.js' }, bundle: true, format: 'esm', minify: true, target: 'es2022', outdir: 'uit', legalComments: 'none' });
for (const f of ['index.html', 'stijl.css', 'beeld', 'lettertypes']) fs.cpSync(f, 'uit/' + f, { recursive: true });
for (const f of ['kart.glb', 'kart-licht.glb']) fs.copyFileSync('model/' + f, 'uit/model/' + f);
// De licenties van alles wat in spel.js zit
const mappen = [...new Set(Object.keys(uitslag.metafile.inputs).map((f) => f.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1]).filter(Boolean))].sort();
fs.writeFileSync('uit/licenties.txt', 'Baanvormen: (c) OpenStreetMap-bijdragers, ODbL, https://www.openstreetmap.org/copyright\n\nLettertype Archivo: zie lettertypes/LICENSE-archivo.txt\n\n' + mappen.map((m) => { const map = 'node_modules/' + m, l = fs.readdirSync(map).find((f) => /^licen[sc]e/i.test(f)), pk = JSON.parse(fs.readFileSync(map + '/package.json')); return `== ${m} ${pk.version} (${pk.license})\n\n${l ? fs.readFileSync(map + '/' + l, 'utf8') : ''}`; }).join('\n\n'));
fs.writeFileSync('uit/.nojekyll', '');
let som = 0; for (const f of fs.readdirSync('uit', { recursive: true })) { const s = fs.statSync('uit/' + f); if (s.isFile()) som += s.size; } console.log('klaar,', (som / 1e6).toFixed(2), 'MB');
