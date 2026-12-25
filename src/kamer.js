// Samen spelen zonder eigen server: de browsers praten rechtstreeks met elkaar (WebRTC).
// PeerJS brengt ze alleen met elkaar in contact. Wie de kamer maakt, geeft alles door aan de rest.
import { Peer } from 'peerjs';
import { KLEUREN } from './kleuren.js';
export const MAX = 6;
const VOOR = 'kartrace-lg-', LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', STIL = 7000, VERSIE = 1;
export const nieuweCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (v) => LETTERS[v % LETTERS.length]).join('');
export const schoneCode = (t) => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
export const schoneNaam = (t) => String(t ?? '').replace(/[\p{C}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Rijder';
const schoneKleur = (v) => (Number.isInteger(v) && v >= 0 && v < KLEUREN.length ? v : 0);
/** Toestand van een kart als korte rij getallen. Alles wat geen getal is, wordt geweigerd. */
export const pak = (id, t, k) => [id, Math.round(t * 1000), ...[k.x, k.z, k.angle, k.drift, k.speed, k.steer].map((v) => Math.round(v * 1000) / 1000), k.i, k.done, k.ronde, Math.round(k.beste * 1000), Math.round(k.klaar * 1000)];
export const goedPak = (r) => Array.isArray(r) && r.length === 13 && r.every((v) => Number.isFinite(v) && Math.abs(v) < 1e8);

const FOUT = {
  'peer-unavailable': 'Deze kamer bestaat niet of is al gesloten. Kijk de code nog eens na.',
  'network': 'Geen verbinding. Kijk je internet na en probeer opnieuw.', 'server-error': 'De dienst die spelers verbindt werkt nu niet. Probeer het straks opnieuw.',
  'browser-incompatible': 'Deze browser kan niet samen spelen. Probeer Chrome, Edge, Firefox of Safari.',
};
export const GEEN_LIJN = 'De verbinding lukt niet. Op sommige netwerken, zoals op school of met mobiele data, wordt rechtstreeks verbinden tegengehouden. Probeer een ander netwerk.';

/** op: { kamer, start, staat, einde, weg, melding } */
export function openKamer({ code, maker, ik, instelling, op, vertraging = 0 }) {
  let peer = null, dicht = false, nummer = 0, laatste = -1, verschil = 0, beste = Infinity, klaar = false, tikker = 0;
  const gasten = new Map(), nu = () => performance.now() + verschil;
  const kamer = { code, maker, jij: 0, spelers: maker ? [{ id: 0, naam: ik.naam, kleur: ik.kleur }] : [], bezig: false, ...(instelling || {}) };
  const stuur = (lijn, d) => { const doe = () => { try { if (lijn?.open) lijn.send(d); } catch { /* lijn is net weg */ } }; if (vertraging) setTimeout(doe, vertraging * (0.6 + Math.random() * 0.8)); else doe(); };
  const allen = (d, behalve) => gasten.forEach((g, id) => { if (g.binnen && id !== behalve) stuur(g.lijn, d); });
  const vrij = (kleur, id) => { const bezet = new Set(kamer.spelers.filter((s) => s.id !== id).map((s) => s.kleur)); while (bezet.has(kleur)) kleur = (kleur + 1) % KLEUREN.length; return kleur; };
  const deel = () => { nummer++; gasten.forEach((g, id) => { if (g.binnen) stuur(g.lijn, { s: 'kamer', n: nummer, jij: id, spelers: kamer.spelers, bezig: kamer.bezig, circuit: kamer.circuit, rondes: kamer.rondes, computers: kamer.computers, niveau: kamer.niveau }); }); op.kamer(kamer); };
  function eruit(id, zeg = true) { const g = gasten.get(id); if (!g) return; gasten.delete(id); try { g.lijn.close(); } catch { /* al weg */ } if (!g.binnen) return; const s = kamer.spelers.find((q) => q.id === id); kamer.spelers = kamer.spelers.filter((q) => q.id !== id); allen({ s: 'weg', id }); op.weg(id); if (zeg && s) op.melding(`${s.naam} is weg`); deel(); }
  function stop(reden) { if (dicht) return; dicht = true; clearInterval(tikker); clearTimeout(wacht); if (reden) op.dicht(reden); setTimeout(() => peer?.destroy(), 150 + vertraging); }

  function gast(lijn) {
    let id = 0; lijn.on('open', () => {
      if (kamer.spelers.length >= MAX) { stuur(lijn, { s: 'nee', waarom: 'Deze kamer is vol. Er kunnen zes spelers in.' }); setTimeout(() => lijn.close(), 800); return; }
      for (id = 1; gasten.has(id); id++); gasten.set(id, { lijn, gezien: performance.now(), binnen: false });
    });
    lijn.on('data', (d) => {
      const g = gasten.get(id); if (!g || g.lijn !== lijn || !d || typeof d !== 'object') return; g.gezien = performance.now();
      if (d.s === 'hoi' && !g.binnen) {
        if (d.v !== VERSIE) { stuur(lijn, { s: 'nee', waarom: 'Jullie hebben niet dezelfde versie. Laat iedereen de pagina vernieuwen.' }); return; }
        if (kamer.spelers.length >= MAX) { stuur(lijn, { s: 'nee', waarom: 'Deze kamer is vol. Er kunnen zes spelers in.' }); return; }
        g.binnen = true; const naam = schoneNaam(d.naam); kamer.spelers.push({ id, naam, kleur: vrij(schoneKleur(d.kleur), id) }); op.melding(`${naam} doet mee`); deel();
      } else if (!g.binnen) return;
      else if (d.s === 'ik') { const s = kamer.spelers.find((q) => q.id === id); s.naam = schoneNaam(d.naam); s.kleur = vrij(schoneKleur(d.kleur), id); deel(); }
      else if (d.s === 'ping' && Number.isFinite(d.t)) stuur(lijn, { s: 'pong', t: d.t, h: performance.now() });
      else if (d.s === 'k' && goedPak(d.k) && d.k[0] === id) { op.staat([d.k]); allen({ s: 'k', k: [d.k] }, id); }
      else if (d.s === 'weg') eruit(id);
    });
    lijn.on('close', () => { if (gasten.get(id)?.lijn === lijn) eruit(id); }); lijn.on('error', () => { if (gasten.get(id)?.lijn === lijn) eruit(id); });
  }
  let lijn = null, gezien = 0, wacht = 0;
  function naarMaker() {
    lijn = peer.connect(VOOR + code, { reliable: false, serialization: 'json' }); wacht = setTimeout(() => stop(GEEN_LIJN), 14000);
    lijn.on('open', () => { gezien = performance.now(); stuur(lijn, { s: 'hoi', v: VERSIE, naam: ik.naam, kleur: ik.kleur }); for (let i = 0; i < 6; i++) setTimeout(ping, i * 150); });
    lijn.on('data', (d) => {
      if (dicht || !d || typeof d !== 'object') return; gezien = performance.now();
      if (d.s === 'nee') stop(String(d.waarom).slice(0, 160));
      else if (d.s === 'kamer') { if (d.n <= laatste || !Array.isArray(d.spelers)) return; laatste = d.n; clearTimeout(wacht); klaar = true; Object.assign(kamer, { jij: d.jij, bezig: !!d.bezig, circuit: String(d.circuit), rondes: +d.rondes || 3, computers: +d.computers || 0, niveau: +d.niveau || 0, spelers: d.spelers.slice(0, MAX).map((s) => ({ id: +s.id || 0, naam: schoneNaam(s.naam), kleur: schoneKleur(s.kleur) })) }); op.kamer(kamer); }
      else if (d.s === 'pong') { const heen = performance.now() - d.t; if (heen < beste + 4) { beste = Math.min(beste, heen); verschil = d.h - d.t - heen / 2; } }
      else if (d.s === 'k' && Array.isArray(d.k)) op.staat(d.k.slice(0, 12).filter(goedPak));
      else if (d.s === 'start' && Array.isArray(d.wie)) op.start({ T0: +d.T0, circuit: String(d.circuit), rondes: +d.rondes || 3, wie: d.wie.slice(0, MAX).map((w) => ({ id: +w.id, naam: schoneNaam(w.naam), kleur: schoneKleur(w.kleur), bot: !!w.bot })) });
      else if (d.s === 'einde' && Array.isArray(d.lijst)) op.einde(d.lijst.slice(0, MAX));
      else if (d.s === 'weg') { op.weg(+d.id); const s = kamer.spelers.find((q) => q.id === +d.id); if (s) op.melding(`${s.naam} is weg`); }
    });
    lijn.on('close', () => stop(klaar ? 'De kamer is gesloten.' : GEEN_LIJN)); lijn.on('error', () => stop(GEEN_LIJN));
  }
  const ping = () => stuur(lijn, { s: 'ping', t: performance.now() });
  peer = maker ? new Peer(VOOR + code) : new Peer();
  peer.on('open', () => { if (dicht) return; if (maker) { klaar = true; op.kamer(kamer); } else naarMaker(); });
  if (maker) peer.on('connection', gast);
  peer.on('disconnected', () => { if (!dicht && !peer.destroyed) setTimeout(() => { if (!dicht && !peer.destroyed && peer.disconnected) try { peer.reconnect(); } catch { /* later opnieuw */ } }, 2500); });
  peer.on('error', (e) => { if (e.type === 'unavailable-id') { stop(); op.dubbel?.(); return; } if (klaar) return; stop(FOUT[e.type] || GEEN_LIJN); });
  tikker = setInterval(() => { const t = performance.now(); if (maker) gasten.forEach((g, id) => { if (t - g.gezien > STIL) eruit(id); }); else if (klaar) { ping(); if (t - gezien > STIL) stop('De verbinding met de kamer is weggevallen.'); } }, 1500);
  return {
    get kamer() { return kamer; }, nu,
    wijzig(d) { if (!maker) return; Object.assign(kamer, d); deel(); },
    ik(d) { Object.assign(ik, d); if (!maker) return stuur(lijn, { s: 'ik', ...ik }); const s = kamer.spelers[0]; s.naam = schoneNaam(ik.naam); s.kleur = vrij(ik.kleur, 0); deel(); },
    start(d) { kamer.bezig = true; allen({ s: 'start', ...d }); deel(); },
    einde(lijst) { kamer.bezig = false; allen({ s: 'einde', lijst }); deel(); },
    staat(rijen) { if (maker) allen({ s: 'k', k: rijen }); else for (const k of rijen) stuur(lijn, { s: 'k', k }); },
    weg() { if (!maker) stuur(lijn, { s: 'weg' }); stop(); }, knip() { dicht = true; clearInterval(tikker); peer.destroy(); },
  };
}
