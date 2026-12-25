// Kartgeluid, live gemaakt in de browser. Alles volgt uit snelheid, gas, rem en drift.
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
function rng(s) { return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

/** Piepende banden: een toon die trilt en breekt, met schurend rubber eroverheen. */
function squealLoop(ctx) {
  const rate = ctx.sampleRate, len = rate * 3, buf = ctx.createBuffer(1, len, rate), out = buf.getChannelData(0), r = rng(91); let p1 = 0, p2 = 0, wob = 0, rough = 0, low = 0;
  for (let i = 0; i < len; i++) {
    const n = r() * 2 - 1; wob += (n - wob) * 0.0016; rough += (Math.abs(n) - rough) * 0.004; low += (n - low) * 0.22;
    const f = 820 * (1 + wob * 1.5); p1 += (6.283 * f) / rate; p2 += (6.283 * f * 1.337) / rate;
    const grip = 0.55 + 3.2 * (rough - 0.5);
    out[i] = (Math.sin(p1) + 0.45 * Math.sin(2 * p1) + 0.2 * Math.sin(3 * p1) + 0.5 * Math.sin(p2)) * clamp(grip, 0.1, 1.2) * 0.5 + (n - low) * 0.22;
  }
  return level(seam(buf));
}
function noiseLoop(ctx, brown) {
  const rate = ctx.sampleRate, buf = ctx.createBuffer(1, rate * 2, rate), out = buf.getChannelData(0), r = rng(brown ? 7 : 13); let b = 0;
  for (let i = 0; i < out.length; i++) { const n = r() * 2 - 1; b = (b + n * 0.03) * 0.996; out[i] = brown ? b : n; }
  return level(seam(buf));
}
/** Een doffe tik per ribbel van de kerbstone. */
function bumpLoop(ctx) {
  const rate = ctx.sampleRate, len = rate * 0.4, buf = ctx.createBuffer(1, len, rate), out = buf.getChannelData(0), r = rng(5);
  for (let k = 0; k < 8; k++) for (let i = 0; i < len / 8; i++) { const t = i / rate; out[Math.floor((k * len) / 8) + i] = Math.exp(-t * 95) * (Math.sin(6.283 * 88 * t) + 0.35 * (r() * 2 - 1)) * (0.8 + 0.2 * (k % 2)); }
  return level(buf);
}
/** Laat het einde overlopen in het begin, zodat je de lus niet hoort. */
function seam(buf) {
  const d = buf.getChannelData(0), n = Math.round(buf.sampleRate * 0.12), from = d.length - n; buf.loopFrom = n / buf.sampleRate;
  for (let i = 0; i < n; i++) { const k = i / n; d[from + i] = d[from + i] * Math.sqrt(1 - k) + d[i] * Math.sqrt(k); }
  return buf;
}
function level(buf) { const d = buf.getChannelData(0); let top = 0; for (const v of d) top = Math.max(top, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] /= top; return buf; }

export function createSound(ctx) {
  const master = ctx.createGain(), limit = ctx.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 9; limit.attack.value = 0.004; limit.release.value = 0.16; master.gain.value = 0; master.connect(limit).connect(ctx.destination);
  const gain = (to, v = 0) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filter = (to, type, f, q = 0.7, db = 0) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.gain.value = db; n.connect(to); return n; };
  const loop = (buf, to) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = buf.loopFrom || 0; s.connect(to); s.start(); return s; };

  // Elektromotor: een zoemtoon die met de snelheid stijgt. Alleen bij optrekken en afremmen goed hoorbaar.
  const engine = gain(master, 0), tone = filter(engine, 'lowpass', 1200, 0.5);
  const hum = ctx.createPeriodicWave(new Float32Array(7), Float32Array.from([0, 1, 0.34, 0.16, 0.05, 0.04, 0.02]));
  const spin = (level, detune = 0) => { const o = ctx.createOscillator(); o.setPeriodicWave(hum); o.detune.value = detune; o.connect(gain(tone, level)); o.start(); return o.frequency; };
  const coils = [[1, spin(0.5, -5)], [1, spin(0.5, 6)], [0.5, spin(0.42)]];
  const gears = ctx.createOscillator(), teeth = gain(engine, 0.05); gears.connect(teeth); gears.start();
  // Banden, gras, kerbstones en wind
  const noise = noiseLoop(ctx, false), dull = noiseLoop(ctx, true);
  const squeal = gain(master), cry = loop(squealLoop(ctx), filter(squeal, 'bandpass', 1250, 0.5));
  const scrub = gain(master), scrape = filter(scrub, 'bandpass', 1500, 0.9); loop(noise, scrape);
  const grass = gain(master); loop(dull, filter(grass, 'lowpass', 620)); const pebbles = gain(master); loop(noise, filter(pebbles, 'bandpass', 2600, 0.6));
  const kerb = gain(master), ribs = loop(bumpLoop(ctx), kerb);
  const roll = gain(master); loop(dull, filter(roll, 'lowpass', 340));
  const wind = gain(master); loop(noise, filter(filter(wind, 'lowpass', 1500), 'highpass', 380));

  let revs = 0, before = 0, push = 0, hit = 0, volume = 1;
  const to = (param, v, t, speed = 0.05) => param.setTargetAtTime(v, t, speed);
  function ping(f, t, long, loud = 0.16) { const o = ctx.createOscillator(), g = gain(master); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.008); g.gain.setValueAtTime(loud, t + long); g.gain.exponentialRampToValueAtTime(0.0001, t + long + 0.12); o.connect(g); o.start(t); o.stop(t + long + 0.15); }
  function thud(force, t) { const s = ctx.createBufferSource(), g = gain(master), f = filter(g, 'lowpass', 240 + force * 500); s.buffer = dull; g.gain.setValueAtTime(0.9 * force, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28); s.connect(f); s.start(t, 0.2, 0.3); }
  return {
    /** speed in m/s, side is de afstand tot het midden van de baan, half de halve baanbreedte */
    set({ speed, drift, gas, brake, side, half, wall }, dt, t = ctx.currentTime) {
      const v = Math.abs(speed), off = Math.abs(side) > half + 0.9, onKerb = !off && Math.abs(side) > half - 0.4, slide = off ? 0 : smooth(0.07, 0.22, Math.abs(drift)) * smooth(8, 13, v), lock = off || !brake ? 0 : smooth(7, 17, speed);
      // Hoe harder hij optrekt, hoe luider. Op volle snelheid blijven vooral de banden en de wind over.
      const pace = (speed - before) / Math.max(dt, 0.004); before = speed; push += (clamp(gas ? pace / 6 : 0) - push) * (1 - Math.exp(-dt * 7));
      const slows = !gas && v > 1.5 ? (brake ? 0.55 : 0.3) * smooth(1.5, 8, v) : 0, wanted = 70 + v * 40 + (gas && v < 3 ? 40 : 0) + slide * 45; revs += (wanted - revs) * (1 - Math.exp(-dt * 14));
      for (const [part, pitch] of coils) to(pitch, revs * part, t, 0.03); to(gears.frequency, revs * 3.02, t, 0.03); to(teeth.gain, 0.02 + push * 0.05, t);
      to(tone.frequency, 500 + revs * 1.4 + push * 1500, t); to(engine.gain, (gas || v > 0.5 ? 0.035 : 0) + push * 0.2 + slows * 0.12, t, 0.07);
      to(roll.gain, off ? 0 : 0.2 * clamp(v / 20), t, 0.1);
      to(squeal.gain, slide * 0.44 + lock * 0.1, t, slide > 0.05 ? 0.05 : 0.09); to(cry.playbackRate, 0.84 + 0.3 * smooth(8, 22, v) - slide * 0.1 + lock * 0.08, t, 0.08);
      to(scrub.gain, slide * 0.14 + lock * 0.2, t); to(scrape.frequency, 900 + v * 38, t, 0.1);
      to(grass.gain, off ? 0.8 * clamp(v / 10) : 0, t); to(pebbles.gain, off ? 0.09 * clamp(v / 16) : 0, t); to(kerb.gain, onKerb ? 0.42 * clamp(v / 8) : 0, t, 0.02); to(ribs.playbackRate, Math.max(0.15, v / 20), t);
      to(wind.gain, 0.05 * clamp(v / 22) ** 2, t, 0.2);
      hit -= dt; if (wall && hit <= 0 && v > 4) thud(clamp(v / 18, 0.3, 1), t); if (wall) hit = 0.5;
    },
    light(n, t = ctx.currentTime) { ping(n ? 520 : 1040, t, n ? 0.12 : 0.45, 0.2); },
    lap(record, t = ctx.currentTime) { ping(1320, t, 0.07, 0.1); if (record) ping(1760, t + 0.13, 0.16, 0.1); },
    idle() { revs = before = push = 0; },
    volume(v, t = ctx.currentTime) { volume = v; to(master.gain, v * 0.8, t, 0.06); },
    get revs() { return revs; }, get level() { return volume; },
  };
}
