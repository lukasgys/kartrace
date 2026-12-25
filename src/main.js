import { circuits, maakBaan, schets, HALF, MUUR } from './baan.js';
import { stap, tel, bots, computer, nieuweKart, hoek, VMAX } from './rijden.js';
import { KLEUREN } from './kleuren.js';
import { laadKarts, maakKart } from './karts.js';
import { maakWereld } from './wereld.js';
import { createSound } from './geluid.js';
import { openKamer, nieuweCode, schoneCode, schoneNaam, pak, MAX } from './kamer.js';

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)], lokaal = ['localhost', '127.0.0.1'].includes(location.hostname), vraag = new URLSearchParams(location.search);
const bewaar = { lees(k, v) { try { return JSON.parse(localStorage.getItem('kartrace.' + k)) ?? v; } catch { return v; } }, zet(k, v) { try { localStorage.setItem('kartrace.' + k, JSON.stringify(v)); } catch { /* geen opslag */ } } };
const keuze = { naam: '', kleur: 0, circuit: 'genk', rondes: 3, computers: 5, niveau: 0, geluid: true, ...bewaar.lees('keuze', {}) }; if (!KLEUREN[keuze.kleur]) keuze.kleur = 0; if (!circuits.some((c) => c.id === keuze.circuit)) keuze.circuit = 'genk';
const NIVEAU = [0.77, 0.88, 0.98], BOTNAMEN = ['Noor', 'Milan', 'Fien', 'Stan', 'Lotte'], aanraak = matchMedia('(pointer: coarse)').matches, DT = 1 / 120, { min, max, sin, cos, abs, exp } = Math;
const tijd = (s) => { const m = Math.round(s * 1000); return m > 0 ? `${Math.floor(m / 60000)}:${((m % 60000) / 1000).toFixed(3).padStart(6, '0')}` : '–'; };
let W = null, race = null, net = null, scherm = 'laden', geluid = null, opgesteld = [];
const invoer = { links: 0, rechts: 0, gas: 0, rem: 0 }, banen = new Map(), baanVan = (id) => { if (!banen.has(id)) banen.set(id, maakBaan(circuits.find((c) => c.id === id) || circuits[0])); return banen.get(id); };

/* Schermen */
function toon(n) { scherm = n; document.body.dataset.scherm = n; $$('.scherm').forEach((s) => { s.hidden = s.dataset.n !== n; }); if (n !== 'race') geluid?.volume(0); }
let meldT = 0; function meld(t) { const m = $('#melding'); m.textContent = t; m.classList.add('aan'); clearTimeout(meldT); meldT = setTimeout(() => m.classList.remove('aan'), 3200); }
const klik = (sel, f) => $$(sel).forEach((b) => b.addEventListener('click', () => f(b)));
function onthoud(d) { Object.assign(keuze, d); bewaar.zet('keuze', keuze); }

/* Baan en opstelling achter het menu */
let gebouwd = ''; function zetBaan(id) { const b = baanVan(id); if (gebouwd !== id) { W.bouw(b); gebouwd = id; } return b; }
function ruim() { opgesteld.forEach((o) => o.weg()); opgesteld = []; if (race) { race.karts.forEach((d) => d.beeld.weg()); race.geest?.weg(); race = null; } }
function stelOp(spelers) {
  ruim(); const b = zetBaan(net ? net.kamer.circuit : keuze.circuit); W.lichten(0); W.poort(false);
  opgesteld = spelers.map((s, n) => { const o = maakKart(s.kleur, { licht: s.licht, naam: spelers.length > 1 ? s.naam : '' }), k = nieuweKart(b.plaats(n)); W.scene.add(o.kart); if (o.bord) W.scene.add(o.bord); o.zet(k, 0); o.k = k; return o; });
}
const showroom = () => { if (scherm === 'start' || scherm === 'samen') stelOp([{ kleur: keuze.kleur, naam: keuze.naam }]); };

function vulMenu() {
  $('#naam').value = keuze.naam;
  $$('.kleuren').forEach((el) => { el.replaceChildren(...KLEUREN.map((k, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'staal'; b.style.setProperty('--a', k.a); b.style.setProperty('--b', k.b); b.style.setProperty('--c', k.c); b.title = k.naam; b.setAttribute('aria-label', k.naam); b.dataset.k = i; b.addEventListener('click', () => kiesKleur(i)); return b; })); });
  $$('.circuits').forEach((el) => el.replaceChildren(...circuits.map((c) => { const b = document.createElement('button'), s = schets(c); b.type = 'button'; b.className = 'circuit'; b.dataset.c = c.id; b.innerHTML = `<svg viewBox="${s.vak.join(' ')}" aria-hidden="true"><path d="${s.pad}"/></svg><strong>${c.naam}</strong><span>${c.land}<br>${Math.round(baanVan(c.id).L / 10) * 10} m</span>`; b.addEventListener('click', () => kiesCircuit(c.id)); return b; })));
  werkBij();
}
function werkBij() {
  const k = net?.kamer, mijn = k ? k.spelers.find((s) => s.id === k.jij)?.kleur ?? keuze.kleur : keuze.kleur, circ = k ? k.circuit : keuze.circuit;
  $$('.staal').forEach((b) => { const i = +b.dataset.k; b.setAttribute('aria-pressed', i === mijn); b.disabled = !!k && i !== mijn && k.spelers.some((s) => s.kleur === i); }); $$('.kleurnaam').forEach((e) => { e.textContent = KLEUREN[mijn].naam; });
  $$('.circuit').forEach((b) => { b.setAttribute('aria-pressed', b.dataset.c === circ); b.disabled = !!k && !k.maker; });
  $$('[data-zet]').forEach((g) => { const v = (k || keuze)[g.dataset.zet]; $$('button', g).forEach((b) => { b.setAttribute('aria-pressed', +b.value === v); b.disabled = !!k && !k.maker; }); });
  const rec = bewaar.lees('beste.' + circ, null); $('#record').textContent = rec ? `Jouw beste ronde hier is ${tijd(rec.tijd)}` : 'Je hebt hier nog geen rondetijd';
  $$('.geluidknop').forEach((b) => { b.textContent = keuze.geluid ? 'Geluid aan' : 'Geluid uit'; });
}
let laatstOp = ''; function werkKamer() {
  const k = net.kamer; $('#code').textContent = k.code; $('#spelers').replaceChildren(...k.spelers.map((s) => { const li = document.createElement('li'), v = document.createElement('i'); v.style.setProperty('--a', KLEUREN[s.kleur].a); v.style.setProperty('--b', KLEUREN[s.kleur].b); v.style.setProperty('--c', KLEUREN[s.kleur].c); li.append(v, s.naam + (s.id === k.jij ? ' (jij)' : '')); if (s.id === 0) { const e = document.createElement('em'); e.textContent = 'maakte de kamer'; li.append(e); } return li; }));
  $('#aantal').textContent = `${k.spelers.length} van ${MAX}`; $('#startkamer').hidden = !k.maker; $('#wacht').hidden = k.maker; $('#wacht').textContent = k.bezig ? 'Er is een race bezig. Je rijdt mee met de volgende.' : `Wachten tot ${k.spelers[0]?.naam || 'de maker'} de race start.`;
  const sleutel = JSON.stringify([k.circuit, k.spelers]); if (scherm === 'kamer' && sleutel !== laatstOp) { laatstOp = sleutel; stelOp(k.spelers.map((s) => ({ ...s, licht: s.id !== k.jij }))); } werkBij();
}
function kiesKleur(i) { onthoud({ kleur: i }); if (net) net.ik({ kleur: i, naam: schoneNaam(keuze.naam) }); else { showroom(); werkBij(); } }
function kiesCircuit(id) { if (net) { if (net.kamer.maker) { onthoud({ circuit: id }); net.wijzig({ circuit: id }); } return; } onthoud({ circuit: id }); showroom(); werkBij(); }

/* Kamer */
const opKamer = {
  kamer() { if (scherm === 'verbind') { laatstOp = ''; toon('kamer'); history.replaceState(null, '', '?kamer=' + net.kamer.code); } werkKamer(); },
  start(d) { if (d.wie.some((w) => w.id === net.kamer.jij)) begin({ ...d, modus: 'samen' }); }, staat(rijen) { rijen.forEach(ontvang); },
  einde(lijst) { if (race?.modus === 'samen') uitslag(lijst); }, weg(id) { const d = race?.karts.get(id); if (d && d.soort === 'ver') { d.beeld.weg(); race.karts.delete(id); race.weg.push(id); } }, melding: meld,
  dicht(reden) { net = null; history.replaceState(null, '', location.pathname); if (race && scherm === 'race') { meld(reden + ' Je kan je race nog uitrijden.'); for (const [id, d] of race.karts) if (d.soort === 'ver') { d.beeld.weg(); race.karts.delete(id); } race.alleen = true; return; } $('#samenfout').textContent = reden; $('#samenfout').hidden = false; naarSamen(true); },
};
function verbind(maker, code) {
  $('#samenfout').hidden = true; naamKlaar(); toon('verbind'); $('#verbindtekst').textContent = maker ? 'Kamer maken' : `Verbinden met kamer ${code}`;
  net = openKamer({ code, maker, ik: { naam: schoneNaam(keuze.naam), kleur: keuze.kleur }, instelling: maker ? { circuit: keuze.circuit, rondes: keuze.rondes, computers: 0, niveau: keuze.niveau } : null, vertraging: lokaal ? +vraag.get('traag') || 0 : 0, op: { ...opKamer, dubbel() { net = null; if (maker) verbind(true, nieuweCode()); } } });
}
function naarSamen(houd) { if (!houd) $('#samenfout').hidden = true; toon('samen'); showroom(); werkBij(); }
function verlaat() { net?.weg(); net = null; history.replaceState(null, '', location.pathname); }
function naarStart() { verlaat(); ruim(); toon('start'); showroom(); werkBij(); }
const naamKlaar = () => { onthoud({ naam: $('#naam').value.trim() ? schoneNaam($('#naam').value) : '' }); };

/* Race */
const schud = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function deelnemers(spelers, computers) {
  const bezet = new Set(spelers.map((s) => s.kleur)), vrij = schud(KLEUREN.map((_, i) => i).filter((i) => !bezet.has(i))), botten = Array.from({ length: min(computers, MAX - spelers.length) }, (_, n) => ({ id: 100 + n, naam: BOTNAMEN[n], kleur: vrij[n], bot: true }));
  return [...botten, ...schud([...spelers])].map(({ id, naam, kleur, bot }) => ({ id, naam, kleur, bot: !!bot }));
}
function begin({ T0, circuit, rondes, wie, modus }) {
  ruim(); laatstOp = ''; const baan = zetBaan(circuit), jij = net && modus === 'samen' ? net.kamer.jij : 0, maker = !net || net.kamer.maker, karts = new Map(), niveau = NIVEAU[(net ? net.kamer : keuze).niveau] ?? 0.92;
  wie.forEach((w, n) => { const ik = w.id === jij, soort = ik ? 'ik' : w.bot && maker ? 'bot' : 'ver', k = nieuweKart(baan.plaats(n)), beeld = maakKart(w.kleur, { licht: !ik, naam: ik ? '' : w.naam }); k.eigen = (n % 3 - 1) * 0.5; W.scene.add(beeld.kart); if (beeld.bord) W.scene.add(beeld.bord); karts.set(w.id, { ...w, soort, k, beeld, niveau: niveau - n * 0.008, v: { x: k.x, z: k.z, angle: k.angle }, toon: { ...k }, laatst: null }); });
  W.poort(true); race = { T0, baan, rondes, modus, karts, jij, ik: karts.get(jij), wie, t: -99, stuurT: 0, lamp: -1, lijst: null, weg: [], cam: null, opname: [], sinds: 0, eersteKlaar: 0, vertrek: 0 };
  if (modus === 'tijdrit') { const rec = bewaar.lees('beste.' + circuit, null); if (rec?.spoor?.length > 5) { race.geest = maakKart(keuze.kleur, { licht: true, geest: true }); race.spoor = rec.spoor; race.geest.kart.visible = false; W.scene.add(race.geest.kart); } }
  Object.assign(invoer, { links: 0, rechts: 0, gas: 0, rem: 0 }); $('#uitslag').hidden = true; $('#hud').hidden = false; $('#plaats').hidden = wie.length < 2; toon('race'); document.activeElement?.blur?.(); geluid?.idle(); geluid?.volume(keuze.geluid ? 1 : 0); kaartje(); $('#hint').textContent = aanraak ? 'Gas geven gaat vanzelf. Stuur met de knoppen.' : 'Pijltjes om te rijden, R om terug op de baan te komen'; $('#hint').classList.add('aan');
}
const klok = () => (net ? net.nu() : performance.now());
function startAlleen(modus) { naamKlaar(); maakGeluid(); const ik = { id: 0, naam: schoneNaam(keuze.naam || 'Jij'), kleur: keuze.kleur }; begin({ T0: performance.now() + 5600, circuit: keuze.circuit, rondes: modus === 'tijdrit' ? 0 : keuze.rondes, wie: modus === 'tijdrit' ? [ik] : deelnemers([ik], keuze.computers), modus }); }
function startKamer() { const k = net.kamer, d = { T0: performance.now() + 7000, circuit: k.circuit, rondes: k.rondes, wie: deelnemers(k.spelers, k.computers) }; net.start(d); begin({ ...d, modus: 'samen' }); }

/** Nieuws over een kart van iemand anders. Oude berichten die te laat komen, tellen niet. */
function ontvang(r) {
  const d = race?.karts.get(r[0]); if (!d || d.soort !== 'ver') return; const t = r[1] / 1000; if (d.laatst && t <= d.laatst.t) return;
  const [, , x, z, angle, drift, speed, steer, i, done, ronde, beste, klaar] = r, vorig = d.laatst; d.laatst = { t, x, z, angle, drift, speed, steer, draai: vorig && t - vorig.t < 0.3 ? hoek(angle - vorig.angle) / max(0.02, t - vorig.t) : 0 }; Object.assign(d.k, { drift, speed, steer, i: race.baan.wrap(Math.round(i)), done, ronde, beste: beste / 1000, klaar: klaar / 1000 });
}
/** Waar rijdt die ander nu? Reken door vanaf het laatste bericht en schuif zacht bij. */
function voorspel(d, t, dt) {
  const l = d.laatst, k = d.k; if (!l) return; const v = max(0, min(0.45, t - l.t)), a = l.angle + l.draai * v * 0.5, r = a - l.drift * 0.5, x = l.x + sin(r) * l.speed * v, z = l.z + cos(r) * l.speed * v, b = Math.hypot(x - k.x, z - k.z) > 7 ? 1 : 1 - exp(-11 * dt), rk = k.angle - k.drift * 0.5;
  if (b < 1 && t - l.t < 0.45) { k.x += sin(rk) * l.speed * dt; k.z += cos(rk) * l.speed * dt; } k.x += (x - k.x) * b; k.z += (z - k.z) * b; k.angle += hoek(l.angle + l.draai * v - k.angle) * (1 - exp(-13 * dt));
  const n = race.baan.nearest(k.x, k.z, k.i); k.side = n.side;
}
function stapRace(t) {
  const r = race, b = r.baan, alle = [...r.karts.values()], ks = alle.map((d) => d.k);
  for (const d of alle) {
    if (d.soort === 'ver') { voorspel(d, t, DT); continue; } const k = d.k; Object.assign(d.v, { x: k.x, z: k.z, angle: k.angle }); if (t < 0) continue;
    const auto = d.soort === 'bot' || (k.klaar && r.modus !== 'tijdrit') || r.piloot, inp = auto ? computer(k, b, HALF, ks, k.klaar ? 0.7 : r.piloot && d.soort === 'ik' ? r.piloot : d.niveau, DT) : invoer, vorig = k.done; stap(k, inp, b, HALF, MUUR, DT, d.soort === 'bot' ? 0.985 : 1);
    for (const o of ks) if (o !== k) { const h = bots(k, o, 0.5); if (d.soort === 'ik' && h > 1.2) k.klap = max(k.klap, h); }
    const ronde = tel(k, vorig, t, DT, b, r.rondes); if (d.soort === 'ik') { opname(k, t, ronde); if (k.klap > 2) r.tik = 1; }
  }
}
function opname(k, t, ronde) {
  const r = race;
  if (ronde) { const oud = bewaar.lees('beste.' + r.baan.id, null), record = !oud || ronde < oud.tijd; if (record) { bewaar.zet('beste.' + r.baan.id, { tijd: ronde, spoor: r.opname }); if (r.modus === 'tijdrit') { r.spoor = r.opname; if (!r.geest) { r.geest = maakKart(keuze.kleur, { licht: true, geest: true }); W.scene.add(r.geest.kart); } } } geluid?.lap(record); meld(record ? `Je beste ronde, ${tijd(ronde)}` : `Ronde ${tijd(ronde)}`); }
  if (k.ronde && k.start !== r.sinds) { r.sinds = k.start; r.opname = []; } if (k.ronde && t - k.start >= r.opname.length * 0.1) r.opname.push([k.x, k.z, hoek(k.angle), k.steer].map((v) => Math.round(v * 100) / 100));
}
const stand = () => [...race.karts.values()].sort((a, b) => (a.k.klaar || 1e9) - (b.k.klaar || 1e9) || b.k.done - a.k.done);

function rekenRace() {
  const r = race; if (!r) return; const t = (klok() - r.T0) / 1000; if (r.t < -90) r.t = t; let n = Math.floor((t - r.t) / DT); if (n > 240) { r.t = t - 240 * DT; n = 240; } for (let i = 0; i < n; i++) { r.t += DT; stapRace(r.t); }
  if (net && r.modus === 'samen' && !r.alleen && t - r.stuurT > 0.05) { r.stuurT = t; const mijn = [...r.karts.values()].filter((d) => d.soort !== 'ver'); if (t > -0.2) net.staat(mijn.map((d) => pak(d.id, r.t, d.k))); }
  const lamp = t >= 0 ? 'groen' : max(0, min(5, Math.floor(t + 6))); if (lamp !== r.lamp) { if (r.lamp !== -1 || lamp === 'groen') if (lamp) geluid?.light(lamp === 'groen' ? 0 : lamp); r.lamp = lamp; W.lichten(lamp); $('#aftel').className = lamp === 'groen' ? 'go' : 'aan'; $$('#aftel i').forEach((e, i) => { e.className = lamp === 'groen' ? 'g' : i < lamp ? 'r' : ''; }); }
  if (!r.rondes || r.lijst) return; const s = stand(), eerste = s[0].k.klaar; if (r.ik.k.klaar && !r.klaarT) { r.klaarT = t; }
  if ((!net || net.kamer.maker || r.alleen) && eerste && (s.every((d) => d.k.klaar) || (t - eerste > 40) || (!net && r.klaarT && t - r.klaarT > 2.5))) { const lijst = s.map((d) => [d.id, Math.round(d.k.klaar * 1000), Math.round(d.k.beste * 1000)]); if (net && !r.alleen) net.einde(lijst); uitslag(lijst); }
}
function uitslag(lijst) {
  const r = race; r.lijst = lijst; $('#melding').classList.remove('aan'); const eerste = lijst[0]?.[1] || 0;
  $('#uitslaglijst').replaceChildren(...lijst.filter((q) => Array.isArray(q)).map(([id, klaar, beste], i) => { const w = r.wie.find((q) => q.id === id), tr = document.createElement('tr'); if (!w) return tr; if (id === r.jij) tr.className = 'ik'; for (const v of [i + 1, w.naam, klaar ? (i ? '+' + ((klaar - eerste) / 1000).toFixed(3) : tijd(klaar / 1000)) : 'niet binnen', tijd(beste / 1000)]) { const td = document.createElement('td'); td.textContent = v; tr.append(td); } return tr; }));
  const p = lijst.findIndex((q) => q[0] === r.jij) + 1; $('#uitslagkop').textContent = p === 1 ? 'Gewonnen' : `${p}e plaats`; $('#nogeens').hidden = !!net && !r.alleen; $('#naarkamer').hidden = !net || !!r.alleen; $('#uitslag').hidden = false; $('#hud').hidden = true; geluid?.volume(0); (net && !r.alleen ? $('#naarkamer') : $('#nogeens')).focus({ preventScroll: true });
}
function stopRace() { if (net && race?.modus === 'samen' && !race.lijst) { if (net.kamer.maker) { const lijst = stand().map((d) => [d.id, Math.round(d.k.klaar * 1000), Math.round(d.k.beste * 1000)]); net.einde(lijst); } else { naarStart(); return; } } naKlaar(); }
function naKlaar() { ruim(); if (net) { laatstOp = ''; toon('kamer'); werkKamer(); } else { toon('start'); showroom(); werkBij(); } }

/* Beeld */
const kaart = $('#kaart'), kc = kaart.getContext('2d'); let kp = null, ks = 1;
function kaartje() { const v = race.baan.vak, m = 14, d = min(2, devicePixelRatio), S = 150; kaart.width = kaart.height = S * d; ks = (S - 2 * m) / max(v.x1 - v.x0, v.z1 - v.z0) * d; const ox = (S * d - (v.x1 - v.x0) * ks) / 2, oz = (S * d - (v.z1 - v.z0) * ks) / 2; kp = { X: (x) => ox + (x - v.x0) * ks, Z: (z) => oz + (z - v.z0) * ks, d, pad: new Path2D() }; race.baan.punten.forEach((p, i) => { if (i % 4 === 0) kp.pad[i ? 'lineTo' : 'moveTo'](kp.X(p.x), kp.Z(p.z)); }); kp.pad.closePath(); }
function tekenKaart() { const { X, Z, d, pad } = kp; kc.clearRect(0, 0, kaart.width, kaart.height); kc.lineJoin = 'round'; kc.strokeStyle = 'rgba(10,17,40,.75)'; kc.lineWidth = 8 * d; kc.stroke(pad); kc.strokeStyle = '#dfe5f2'; kc.lineWidth = 3 * d; kc.stroke(pad); const s = race.baan.at(race.baan.start); kc.fillStyle = '#f7b500'; kc.fillRect(X(s.x) - 2 * d, Z(s.z) - 2 * d, 4 * d, 4 * d); for (const q of [...race.karts.values()].sort((a) => (a.soort === 'ik' ? 1 : -1))) { kc.beginPath(); kc.arc(X(q.k.x), Z(q.k.z), (q.soort === 'ik' ? 6 : 4.5) * d, 0, 7); kc.fillStyle = KLEUREN[q.kleur].a; kc.fill(); kc.lineWidth = (q.soort === 'ik' ? 2.5 : 1.2) * d; kc.strokeStyle = q.soort === 'ik' ? '#fff' : KLEUREN[q.kleur].b; kc.stroke(); } }
const zet = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
function hud(t) {
  const r = race, k = r.ik.k, s = stand(), p = s.findIndex((d) => d.id === r.jij) + 1; zet('#pos', String(p)); zet('#posvan', '/' + s.length); zet('#ronde', r.rondes ? `Ronde ${min(r.rondes, max(1, k.ronde))} van ${r.rondes}` : `Ronde ${max(1, k.ronde)}`);
  zet('#tijd', tijd(k.klaar ? k.klaar : k.ronde ? (r.rondes ? t : t - k.start) : max(0, t)).replace('–', '0:00.000')); zet('#beste', k.beste ? `Beste ronde ${tijd(k.beste)}` : ''); zet('#snelheid', String(Math.round(abs(k.speed) * 3.6)));
  if (r.vorigeS === undefined || t - r.vorigeS > 0.3) { r.vorigeS = t; $('#stand').replaceChildren(...(s.length > 1 ? s : []).map((d, i) => { const li = document.createElement('li'), v = document.createElement('i'); v.style.background = KLEUREN[d.kleur].a; v.style.borderColor = KLEUREN[d.kleur].b; if (d.id === r.jij) li.className = 'ik'; li.append(`${i + 1}`, v, d.naam); return li; })); }
  const o = r.baan.at(k.i), fout = t > 2 && !k.klaar && k.speed > 2 && cos(k.angle - Math.atan2(o.tx, o.tz)) < -0.3; $('#verkeerd').hidden = !fout; if (t > 4) $('#hint').classList.remove('aan'); if (t > 1.2 && $('#aftel').className === 'go') $('#aftel').className = ''; tekenKaart();
}
let vorige = 0, trilling = 0;
function beeld(nu) {
  requestAnimationFrame(beeld); const dt = min(0.05, (nu - vorige) / 1000 || 0.016); vorige = nu; if (!W) return; const c = W.camera;
  if (race) {
    rekenRace(); const r = race; if (!r) return; const t = (klok() - r.T0) / 1000, f = max(0, min(1, (t - r.t) / DT));
    for (const d of r.karts.values()) { const k = d.k, q = d.toon; Object.assign(q, k); if (d.soort !== 'ver') { q.x = d.v.x + (k.x - d.v.x) * f; q.z = d.v.z + (k.z - d.v.z) * f; q.angle = d.v.angle + (k.angle - d.v.angle) * f; } d.beeld.zet(q, dt); if (d.beeld.bord) { const a = Math.hypot(c.position.x - q.x, c.position.z - q.z), g = 1.75 * max(0.5, min(2.6, a / 13)); d.beeld.bord.visible = a > 3.5 && a < 90; d.beeld.bord.scale.set(g, g * 0.1875, 1); d.beeld.bord.position.y = 2.15 + g * 0.13; } if (k.speed > 8 && abs(k.drift) > 0.1 && abs(k.side) < HALF + 0.5) W.sleep(q, dt); }
    if (r.geest) { const k = r.ik.k, i = k.ronde ? (t - k.start) * 10 : -1, a = r.spoor?.[Math.floor(i)], b = r.spoor?.[Math.floor(i) + 1]; r.geest.kart.visible = !!(a && b); if (a && b) { const g = i % 1; r.geest.zet({ x: a[0] + (b[0] - a[0]) * g, z: a[1] + (b[1] - a[1]) * g, angle: a[2] + hoek(b[2] - a[2]) * g, steer: a[3], drift: 0, speed: Math.hypot(b[0] - a[0], b[1] - a[1]) * 10 }, dt); } }
    const q = r.ik.toon, v = max(0, q.speed) / VMAX; r.cam ??= { a: q.angle, v: 0 }; r.cam.a += hoek(q.angle + q.drift * 0.25 - r.cam.a) * (1 - exp(-7.5 * dt)); r.cam.v += (v - r.cam.v) * (1 - exp(-3 * dt)); if (r.tik) { trilling = 1; r.tik = 0; } trilling *= exp(-7 * dt);
    if (r.ik.k.klaar && r.modus !== 'tijdrit') r.vertrek = min(1, r.vertrek + dt * 0.35); const e = r.vertrek * r.vertrek * (3 - 2 * r.vertrek), a = r.cam.a + e * (2.4 + t * 0.0), staand = c.aspect < 0.8 ? 1.25 : 1, ver = (6.1 + r.cam.v * 0.9 + e * 2) * staand, hoog = (2.75 + e * 0.6) * staand; c.position.set(q.x - sin(a) * ver, hoog + trilling * sin(nu / 18) * 0.12, q.z - cos(a) * ver); c.lookAt(q.x + sin(a) * 4 * (1 - e), 1.05 + trilling * cos(nu / 23) * 0.05, q.z + cos(a) * 4 * (1 - e)); const fov = (c.aspect < 0.8 ? 66 : 54) + r.cam.v * 11; if (abs(c.fov - fov) > 0.05) { c.fov = fov; c.updateProjectionMatrix(); }
    if (geluid && scherm === 'race' && !r.lijst) geluid.set({ speed: q.speed, drift: q.drift * 1.2, side: r.ik.k.side, wall: r.ik.k.wall || trilling > 0.9, gas: invoer.gas && !invoer.rem && t > 0, brake: invoer.rem, half: HALF }, dt); if (scherm === 'race' && !r.lijst) hud(t); W.teken(q.x, q.z, dt);
  } else if (opgesteld.length) {
    const veel = opgesteld.length > 1, m = opgesteld.reduce((s, o) => [s[0] + o.k.x / opgesteld.length, s[1] + o.k.z / opgesteld.length], [0, 0]), a = opgesteld[0].k.angle + (veel ? 0.5 : 0.75) + sin(nu / 5200) * (veel ? 0.12 : 0.5), breed = c.aspect > 1.05, r = (veel ? 11.5 + opgesteld.length * 1.1 : 6.2) * (breed ? 1 : 1.35), h = veel ? 4.6 : 1.9; c.position.set(m[0] + sin(a) * r, h, m[1] + cos(a) * r); c.lookAt(m[0], 0.8, m[1]); c.fov = 40; c.updateProjectionMatrix();
    // Het paneel staat links (of onderaan op een telefoon): schuif het beeld naar de vrije kant
    const w = innerWidth, hh = innerHeight; if (breed) c.setViewOffset(w, hh, -w * 0.21, 0, w, hh); else c.setViewOffset(w, hh, 0, hh * 0.31, w, hh); opgesteld.forEach((o) => o.zet(o.k, dt)); W.teken(m[0], m[1], dt); c.clearViewOffset();
  }
  meet(dt);
}
let traagT = 0, metingen = 0, trap = 0, dicht = min(devicePixelRatio, aanraak ? 1.6 : 2); const maat = () => W?.maat(innerWidth, innerHeight, dicht);
function meet(dt) { if (document.hidden) { traagT = metingen = 0; return; } traagT += dt; if (++metingen < 90) return; const gem = traagT / metingen; traagT = metingen = 0; if (gem > 1 / 42 && trap < 4) { trap++; if (trap === 2) W.zuinig(); else { dicht = max(0.6, dicht * 0.75); maat(); } } }

/* Bediening */
const TOETS = { ArrowUp: 'gas', ArrowDown: 'rem', ArrowLeft: 'links', ArrowRight: 'rechts', KeyW: 'gas', KeyS: 'rem', KeyA: 'links', KeyD: 'rechts', Space: 'rem' };
const zetterug = () => { const r = race, k = r?.ik.k; if (!k || r.t < 0 || k.klaar) return; const p = r.baan.at(k.i); Object.assign(k, { x: p.x, z: p.z, angle: Math.atan2(p.tx, p.tz), speed: 0, drift: 0, sx: 0, sz: 0, side: 0 }); Object.assign(r.ik.v, { x: k.x, z: k.z, angle: k.angle }); };
addEventListener('keydown', (e) => { if (scherm !== 'race' || race?.lijst) return; if (e.code === 'KeyR') return zetterug(); if (e.code === 'Escape') return stopRace(); if (e.code === 'KeyM' && !e.repeat) return wisselGeluid(); const k = TOETS[e.code]; if (k) { e.preventDefault(); invoer[k] = 1; } });
addEventListener('keyup', (e) => { const k = TOETS[e.code]; if (k) invoer[k] = 0; });
const los = () => Object.assign(invoer, { links: 0, rechts: 0, gas: 0, rem: 0 }); addEventListener('blur', los);
$$('[data-stuur]').forEach((b) => { const k = b.dataset.stuur, aan = (v) => (e) => { e.preventDefault(); invoer[k] = v; b.classList.toggle('in', !!v); }; b.addEventListener('pointerdown', (e) => { try { b.setPointerCapture(e.pointerId); } catch { /* maakt niet uit */ } aan(1)(e); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, aan(0)); b.addEventListener('contextmenu', (e) => e.preventDefault()); });
if (aanraak) { document.body.classList.add('aanraak'); setInterval(() => { invoer.gas = scherm === 'race' && !invoer.rem ? 1 : 0; }, 30); }
function maakGeluid() { if (geluid) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { const ctx = new A(); ctx.resume?.(); geluid = createSound(ctx); document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : ctx.resume())); } catch { geluid = null; } }
function wisselGeluid() { onthoud({ geluid: !keuze.geluid }); geluid?.volume(keuze.geluid && scherm === 'race' ? 1 : 0); werkBij(); }
addEventListener('pointerdown', maakGeluid, { once: true }); addEventListener('keydown', maakGeluid, { once: true });
// In een verborgen tabblad staat het beeld stil. Een worker laat de race dan wel doorlopen voor de anderen.
try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' }))); w.onmessage = () => { if (document.hidden && race) rekenRace(); }; } catch { /* zonder worker gaat het ook */ }

klik('[data-alleen]', (b) => startAlleen(b.dataset.alleen)); klik('#samen', () => { naamKlaar(); naarSamen(); }); klik('.terug', naarStart); klik('#maak', () => verbind(true, nieuweCode()));
$('#meedoen').addEventListener('submit', (e) => { e.preventDefault(); const c = schoneCode($('#codein').value); if (c.length !== 5) { $('#samenfout').textContent = 'Een code heeft vijf tekens.'; $('#samenfout').hidden = false; return; } verbind(false, c); });
klik('#startkamer', startKamer); klik('#stop', stopRace); klik('#herstel', zetterug); klik('#naarkamer', naKlaar); klik('#klaar', () => (net ? naarStart() : naKlaar())); klik('#nogeens', () => { const m = race.modus; if (m === 'samen') naKlaar(); else startAlleen(m); }); klik('.geluidknop', wisselGeluid);
$$('[data-zet]').forEach((g) => klik2(g)); function klik2(g) { g.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const d = { [g.dataset.zet]: +b.value }; if (net) net.wijzig(d); else onthoud(d); werkBij(); }); }
klik('#deel', async () => { const url = `${location.origin}${location.pathname}?kamer=${net.kamer.code}`; if (aanraak && navigator.share) { try { await navigator.share({ title: 'Kartrace', text: `Kom karten in kamer ${net.kamer.code}`, url }); } catch { /* geannuleerd */ } return; } try { await navigator.clipboard.writeText(url); meld('Link gekopieerd'); } catch { meld(url); } });
$('#naam').addEventListener('change', naamKlaar); addEventListener('resize', maat); addEventListener('pagehide', () => net?.weg());

(async () => {
  try { await Promise.all([document.fonts.load('italic 850 40px "Archivo Snel"', 'Genk 1'), document.fonts.load('700 40px Archivo', 'Noor')]).catch(() => {}); [W] = await Promise.all([maakWereld($('#beeld'), { klein: aanraak }), laadKarts()]); } catch (e) { console.error(e); $('#laadtekst').textContent = 'Het spel kan niet starten. Je browser moet 3D-beelden (WebGL) ondersteunen.'; return; }
  maat(); vulMenu(); const code = schoneCode(vraag.get('kamer')); if (code.length === 5) { $('#codein').value = code; toon('samen'); $('#samenkop').textContent = `Je bent uitgenodigd in kamer ${code}`; } else toon('start'); showroom(); requestAnimationFrame(beeld);
  if (lokaal) window.spel = { get race() { return race; }, get net() { return net; }, get W() { return W; }, keuze, invoer, startAlleen, get trap() { return trap; }, baanVan };
})();
