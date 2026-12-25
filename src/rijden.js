// Rijgedrag. Dezelfde regels voor jou en voor de computerkarts.
export const VMAX = 33, GRIP = 21, REM = 15;
const { min, max, abs, sin, cos, atan2, sqrt, exp, sign, hypot, PI } = Math;
const klem = (v, a, b) => max(a, min(b, v)), damp = (a, b, l, dt) => b + (a - b) * exp(-l * dt);
export const hoek = (a) => atan2(sin(a), cos(a));

export const nieuweKart = (p) => ({ x: p.x, z: p.z, angle: p.a, drift: 0, speed: 0, steer: 0, i: p.i, done: p.done, side: 0, wall: false, klap: 0, t: 0, ronde: 0, start: 0, beste: 0, klaar: 0, sx: 0, sz: 0 });

/** Een stap van dt seconden. in: { links, rechts, gas, rem } tussen 0 en 1. */
export function stap(k, inp, baan, half, muur, dt, kracht = 1) {
  const gras = abs(k.side) > half + 0.8, wil = klem(inp.links - inp.rechts, -1, 1), v = abs(k.speed);
  k.steer = damp(k.steer, wil, wil === 0 ? 12 : 8, dt);
  if (inp.rem) k.speed -= (k.speed > 0.5 ? REM : 5) * inp.rem * dt;
  else if (inp.gas) k.speed += (gras ? 5 : 10.5) * kracht * inp.gas * max(0, 1 - (v / (VMAX * 1.04)) ** 2) * dt;
  k.speed -= k.speed * (gras ? 0.55 + v * 0.022 : inp.gas ? 0 : 0.16) * dt;
  if (!inp.gas && !inp.rem && v < 0.3) k.speed = 0;
  k.speed = klem(k.speed, -5, VMAX * 1.02);
  // Banden kunnen maar zoveel aan: hoe sneller, hoe wijder de bocht
  const grip = GRIP * (gras ? 0.6 : 1), draai = min(2.5, grip / max(v, 1)) * min(1, v / 5) * (inp.rem ? 1.08 : 1);
  k.angle += k.steer * draai * sign(k.speed || 1) * dt;
  const druk = abs(k.steer) * draai * v / GRIP, glij = klem((druk - 0.72) / 0.35, 0, 1) * (inp.rem ? 1.5 : 1);
  k.drift = damp(k.drift, k.steer * glij * 0.24, 5, dt); if (k.speed > 0) k.speed -= (druk ** 2 * 2.6 + glij * 1.6) * dt;
  const a = k.angle - k.drift * 0.5;
  k.x += (sin(a) * k.speed + k.sx) * dt; k.z += (cos(a) * k.speed + k.sz) * dt; k.sx *= exp(-5 * dt); k.sz *= exp(-5 * dt);
  const n = baan.nearest(k.x, k.z, k.i); let s = n.i - k.i; if (s > baan.N / 2) s -= baan.N; if (s < -baan.N / 2) s += baan.N;
  k.done += s; k.i = n.i; k.side = n.side; k.wall = abs(n.side) > muur; k.klap = 0;
  if (k.wall) {
    const p = baan.at(n.i), kant = sign(n.side), over = abs(n.side) - muur; k.x -= p.nx * kant * over; k.z -= p.nz * kant * over; k.side = kant * muur;
    const langs = atan2(p.tx, p.tz), weg = hoek(langs - k.angle), inslag = abs(sin(weg)) * v; k.klap = inslag; k.speed *= exp(-(1.2 + inslag * 0.35) * dt); k.angle += (abs(weg) < PI / 2 ? weg : hoek(weg + PI)) * (1 - exp(-3 * dt));
  }
}
/** Rondes tellen. Geeft de rondetijd terug als er net een ronde klaar is. */
export function tel(k, vorig, t, dt, baan, rondes) {
  k.t = t; if (vorig === k.done) return 0;
  const doel = k.ronde * baan.N; if (vorig >= doel || k.done < doel) return 0;
  const net = t - dt * ((k.done - doel) / max(1, k.done - vorig)), tijd = k.ronde ? net - k.start : 0; k.start = net; k.ronde++;
  if (tijd && (!k.beste || tijd < k.beste)) k.beste = tijd;
  if (rondes && k.ronde > rondes && !k.klaar) k.klaar = net;
  return tijd;
}
/** Twee karts die elkaar raken. Elk toestel duwt alleen zijn eigen karts weg; `deel` is welk stuk. */
const STRAAL = 0.92, ARM = 0.72;
export function bots(k, o, deel) {
  if (abs(k.x - o.x) + abs(k.z - o.z) > 7) return 0;
  let hard = 0;
  for (const p of [ARM, -ARM]) for (const q of [ARM, -ARM]) {
    const dx = k.x + sin(k.angle) * p - o.x - sin(o.angle) * q, dz = k.z + cos(k.angle) * p - o.z - cos(o.angle) * q, d = hypot(dx, dz) || 0.01, over = 2 * STRAAL - d; if (over <= 0) continue;
    const nx = dx / d, nz = dz / d; k.x += nx * over * deel; k.z += nz * over * deel;
    const naar = (sin(k.angle) * k.speed + k.sx - sin(o.angle) * o.speed - (o.sx || 0)) * nx + (cos(k.angle) * k.speed + k.sz - cos(o.angle) * o.speed - (o.sz || 0)) * nz; if (naar >= 0) continue;
    const duw = -naar * 0.6, voor = nx * sin(k.angle) + nz * cos(k.angle); k.speed += duw * voor; k.sx += nx * duw * (1 - abs(voor)); k.sz += nz * duw * (1 - abs(voor)); hard = max(hard, -naar);
  }
  return hard;
}
/** Stuur- en gaskeuze van een computerkart. */
export function computer(k, baan, half, anderen, niveau, dt) {
  const kijk = 5 + k.speed * 0.34, i = k.i + Math.round(kijk / baan.STEP), p = baan.at(i); let kant = p.line + (k.eigen || 0), rustig = 1;
  for (const o of anderen) {
    if (o === k) continue; const dx = o.x - k.x, dz = o.z - k.z, voor = dx * sin(k.angle) + dz * cos(k.angle), naast = (o.side ?? 0) - k.side; if (voor < 0.5 || voor > 9 || abs(naast) > 2.3) continue;
    k.wijk = (o.side ?? 0) > 0 ? -2.4 : 2.4; if (voor < 4 && k.speed > o.speed) rustig = 0.9;
  }
  k.wijk = damp(k.wijk || 0, 0, 0.8, dt); kant = klem(kant + k.wijk, -half + 1, half - 1);
  const af = hoek(atan2(p.x + p.nx * kant - k.x, p.z + p.nz * kant - k.z) - k.angle), stuur = klem(af * 3.2, -1, 1), doel = baan.at(k.i + Math.round(k.speed * 0.12 / baan.STEP)).speed * niveau * rustig, te = k.speed - doel;
  // Vastgereden: even achteruit
  k.vast = k.speed < 1.5 && k.t > 2 ? (k.vast || 0) + dt : max(0, (k.vast || 0) - dt * 2); if (k.vast > 1.2) k.terug = 1; if (k.vast <= 0) k.terug = 0;
  if (k.terug) { k.vast -= dt * 1.6; return { links: max(0, -stuur), rechts: max(0, stuur), gas: 0, rem: 1 }; }
  return { links: max(0, stuur), rechts: max(0, -stuur), gas: te < 0 ? 1 : 0, rem: te > 0.8 ? klem(te / 4, 0, 1) : 0 };
}
