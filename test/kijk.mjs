// Opent het spel in Chrome, maakt beelden en meet snelheid en fouten.
import { createRequire } from 'module'; import { spawn } from 'child_process'; const { chromium } = createRequire(process.cwd() + '/../tools/x.js')('playwright-core');
const srv = spawn(process.execPath, ['test/server.mjs', '4188']); await new Promise((r) => setTimeout(r, 500));
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1440, height: 810 } }), fouten = []; p.on('pageerror', (e) => fouten.push(e.message)); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) fouten.push(m.text().slice(0, 300)); });
try {
  await p.goto('http://localhost:4188/'); await p.waitForFunction(() => window.spel, null, { timeout: 30000 }); await p.waitForTimeout(1500); await p.screenshot({ path: 'test/uit/k-menu.png' });
  await p.evaluate((c) => { spel.keuze.circuit = c; spel.startAlleen('race'); spel.race.piloot = 0.97; }, process.argv[2] || 'genk'); await p.waitForTimeout(3500); await p.screenshot({ path: 'test/uit/k-start.png' });
  for (const [i, w] of [6000, 6000, 8000].entries()) { await p.waitForTimeout(w); await p.screenshot({ path: `test/uit/k-rij${i}.png` }); }
  console.log(await p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); (function f() { if (++n < 120) requestAnimationFrame(f); else { const g = spel.W.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); r({ fps: Math.round(120000 / (performance.now() - t)), kaart: g.getParameter(e.UNMASKED_RENDERER_WEBGL), trap: spel.trap, teken: spel.W.renderer.info.render, pos: spel.race.ik.k.done }); } })(); })));
} catch (e) { console.log('FOUT', e.message); } console.log('fouten:', fouten); await b.close(); srv.kill();
