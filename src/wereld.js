import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Fog, HemisphereLight, DirectionalLight, Mesh, Group, BufferGeometry, InstancedBufferGeometry, InstancedBufferAttribute, Float32BufferAttribute,
  MeshStandardMaterial, MeshBasicMaterial, ShaderMaterial, CircleGeometry, BoxGeometry, CylinderGeometry, SphereGeometry, TorusGeometry, PlaneGeometry, InstancedMesh, Object3D, Vector2, Vector4,
  Points, PointsMaterial, AdditiveBlending, CustomBlending, OneFactor, ZeroFactor, BackSide, DoubleSide, CanvasTexture, TextureLoader, SRGBColorSpace, RepeatWrapping, EquirectangularReflectionMapping, PMREMGenerator, ACESFilmicToneMapping, PCFShadowMap, MathUtils,
} from 'three';
import { HALF, BREED, MUUR } from './baan.js';

const C = { mist: '#0e1630', rood: '#c8102e', geel: '#f7b500', navy: '#0d1a3a' }, { lerp, clamp } = MathUtils, ease = (t) => t * t * (3 - 2 * t);
const mat = (color, roughness = 0.7, metalness = 0, extra) => new MeshStandardMaterial({ color, roughness, metalness, ...extra });
function box(w, h, d, m, x = 0, y = 0, z = 0) { const o = new Mesh(new BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; }
function rod(r, h, m, x = 0, y = 0, z = 0) { const o = new Mesh(new CylinderGeometry(r, r, h, 10), m); o.position.set(x, y, z); o.castShadow = true; return o; }
const rng = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
function doek(w, h, teken, kleur = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; teken(c.getContext('2d'), w, h); const t = new CanvasTexture(c); if (kleur) t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; }

/** Ruis die naadloos herhaalt, voor asfalt en gras. */
function korrel(size, lagen, seed) {
  const random = rng(seed), uit = new Float32Array(size * size);
  for (const [cellen, sterk] of lagen) {
    const g = Float32Array.from({ length: cellen * cellen }, random), k = cellen / size;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const u = x * k, v = y * k, x0 = Math.floor(u), y0 = Math.floor(v), a = ease(u - x0), b = ease(v - y0), x1 = (x0 + 1) % cellen, y1 = (y0 + 1) % cellen; uit[y * size + x] += sterk * (lerp(lerp(g[y0 * cellen + x0], g[y0 * cellen + x1], a), lerp(g[y1 * cellen + x0], g[y1 * cellen + x1], a), b) - 0.5); }
  }
  return uit;
}
function weefsel(size, w, verf, kleur) { const t = doek(size, size, (g) => { const d = g.createImageData(size, size); for (let i = 0; i < size * size; i++) { const [r, gr, b] = verf(w[i]); d.data.set([r, gr, b, 255], i * 4); } g.putImageData(d, 0, 0); }, kleur); t.wrapS = t.wrapT = RepeatWrapping; return t; }

/** Avondlucht met een laatste gloed, wolken en lichtjes aan de horizon. */
function maakLucht() {
  const W = 2048, H = 1024, random = rng(5), ruis = korrel(256, [[4, 1], [8, 0.6], [16, 0.35], [32, 0.2], [64, 0.1]], 9);
  const t = doek(W, H, (g) => {
    const f = g.createLinearGradient(0, 0, 0, H * 0.53); for (const [a, k] of [[0, '#040816'], [0.55, '#0a1330'], [0.82, '#142048'], [0.95, '#202a55'], [1, '#3a3558']]) f.addColorStop(a, k); g.fillStyle = f; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(220,230,255,${random() * 0.55})`; const s = random() < 0.06 ? 2 : 1; g.fillRect(random() * W, random() ** 1.5 * H * 0.4, s, s); }
    for (const [x, r, c] of [[430, 560, '235,110,60'], [430 + W, 560, '235,110,60'], [1500, 380, '225,130,90']]) { const q = g.createRadialGradient(x, H * 0.52, 0, x, H * 0.52, r); q.addColorStop(0, `rgba(${c},.42)`); q.addColorStop(1, `rgba(${c},0)`); g.save(); g.translate(0, H * 0.52 * 0.72); g.scale(1, 0.28); g.fillStyle = q; g.fillRect(0, 0, W, H); g.restore(); }
    const c = document.createElement('canvas'); c.width = c.height = 256; const cg = c.getContext('2d'), d = cg.createImageData(256, 256); ruis.forEach((v, i) => d.data.set([70, 74, 118, clamp((v - 0.05) * 330, 0, 120)], i * 4)); cg.putImageData(d, 0, 0); g.imageSmoothingQuality = 'high'; for (let k = 0; k < 2; k++) g.drawImage(c, k * W / 2, H * 0.12, W / 2, H * 0.36);
    g.fillStyle = '#070c1c'; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 3) g.lineTo(x, H * 0.5 - 5 - Math.abs(ruis[(x >> 2) % 256 + 256 * 40]) * 34 - random() * 4); g.lineTo(W, H); g.fill();
    for (let i = 0; i < 190; i++) { g.fillStyle = `rgba(255,${180 + random() * 50},${110 + random() * 60},${0.25 + random() * 0.7})`; g.fillRect(random() * W, H * 0.5 - 3 - random() * 6, 1.6, 1.6); }
  });
  t.mapping = EquirectangularReflectionMapping; return t;
}
/** Wat je in de lak weerspiegeld ziet: de lucht en een rij schijnwerpers. */
function weerspiegeling(renderer, lucht) {
  const s = new Scene(), gen = new PMREMGenerator(renderer); s.add(new Mesh(new SphereGeometry(50, 32, 16), new MeshBasicMaterial({ map: lucht, side: BackSide })));
  const vloer = new Mesh(new CircleGeometry(49, 24), new MeshBasicMaterial({ color: '#0c0f16' })); vloer.rotation.x = -Math.PI / 2; vloer.position.y = -1; s.add(vloer);
  for (let i = 0; i < 9; i++) { const a = i * 0.698, l = new Mesh(new PlaneGeometry(i % 3 ? 5 : 9, 2.2), new MeshBasicMaterial({ color: new Color(i % 2 ? '#fff0d8' : '#dfe9ff').multiplyScalar(i % 3 ? 11 : 17), side: DoubleSide })); l.position.set(Math.cos(a) * 24, 11 + (i % 3) * 4, Math.sin(a) * 24); l.lookAt(0, 0, 0); s.add(l); }
  const uit = gen.fromScene(s, 0.015).texture; gen.dispose(); return uit;
}

/** Bomen: beelden die naar de camera draaien. */
function maakBomen(map, lijst) {
  const g = new InstancedBufferGeometry(), q = new PlaneGeometry(1, 1), HOOG = [16.5, 19, 16.3]; g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.instanceCount = lijst.length;
  g.setAttribute('at', new InstancedBufferAttribute(new Float32Array(lijst.flatMap((t) => [t.x, t.z, HOOG[t.soort] * t.maat, t.soort])), 4)); g.setAttribute('shine', new InstancedBufferAttribute(new Float32Array(lijst.map((t) => t.licht)), 1));
  const m = new ShaderMaterial({ uniforms: { map: { value: map }, haze: { value: new Color(C.mist) }, far: { value: new Vector2(70, 380) } }, alphaToCoverage: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: ZeroFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
    vertexShader: `attribute vec4 at; attribute float shine; varying vec2 vA; varying float vS, vD;
void main() { vec3 r = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0])); vec3 w = vec3(at.x, at.z * .5 - .1, at.y) + (r * position.x + vec3(0., 1., 0.) * position.y) * at.z; vec4 v = viewMatrix * vec4(w, 1.); vD = -v.z; vS = shine; vA = vec2((uv.x + at.w) / 3., .5 + uv.y * .5); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 haze; uniform vec2 far; varying vec2 vA; varying float vS, vD;
void main() { vec4 c = texture2D(map, vA); float a = (c.a - .45) / max(fwidth(c.a), .0001) + .5; if (a < .01) discard; vec3 k = mix(c.rgb * mix(vec3(.10, .14, .24), vec3(1.25, 1.12, .85), vS), haze, smoothstep(far.x, far.y, vD)); gl_FragColor = vec4(k, clamp(a, 0., 1.));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const o = new Mesh(g, m); o.frustumCulled = false; return o;
}

export async function maakWereld(el, { basis = '', klein = false } = {}) {
  const renderer = new WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance' });
  const blad = await new TextureLoader().loadAsync(`${basis}beeld/bomen.webp`); blad.colorSpace = SRGBColorSpace; blad.anisotropy = 4;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap; renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.6;
  const scene = new Scene(), camera = new PerspectiveCamera(50, 1, 0.4, 900), lucht = maakLucht(); scene.fog = new Fog(C.mist, 70, 380); scene.background = lucht; scene.backgroundIntensity = 0.9; scene.environment = weerspiegeling(renderer, lucht); scene.environmentIntensity = 0.6;
  scene.add(new HemisphereLight('#6a82c0', '#1a1a16', 0.6));
  const zon = new DirectionalLight('#fff1dc', 3.2); zon.castShadow = true; zon.shadow.mapSize.setScalar(klein ? 1024 : 2048); zon.shadow.bias = -0.0004; zon.shadow.normalBias = 0.03; zon.shadow.radius = 2.5; Object.assign(zon.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 170 }); scene.add(zon, zon.target);
  const rand = new DirectionalLight('#9db8ff', 0.9); scene.add(rand, rand.target);

  const ruw = korrel(512, [[256, 0.7], [128, 0.5], [32, 0.25], [6, 0.35]], 3), spriet = korrel(512, [[256, 0.8], [96, 0.5], [24, 0.4], [5, 0.5]], 8);
  const gras = weefsel(512, spriet, (v) => [54 + v * 60, 70 + v * 70, 34 + v * 34], true), grasB = weefsel(512, spriet, (v) => Array(3).fill(128 + v * 120), false), teer = weefsel(512, ruw, (v) => { const k = 118 + v * 105; return [k, k * 1.01, k * 1.04]; }, true), teerB = weefsel(512, ruw, (v) => Array(3).fill(128 + v * 160), false);
  for (const t of [gras, grasB]) t.repeat.set(150, 150);
  const kerb = doek(128, 8, (g) => { g.fillStyle = '#d9dce2'; g.fillRect(0, 0, 128, 8); g.fillStyle = C.rood; g.fillRect(0, 0, 64, 8); }); kerb.wrapS = kerb.wrapT = RepeatWrapping; kerb.repeat.set(2, 1);
  const gloed = doek(128, 128, (g) => { const f = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [a, k] of [[0, 'rgba(255,244,224,1)'], [0.12, 'rgba(255,232,196,.5)'], [0.4, 'rgba(180,196,255,.1)'], [1, 'rgba(120,150,255,0)']]) f.addColorStop(a, k); g.fillStyle = f; g.fillRect(0, 0, 128, 128); });
  const vlek = doek(64, 64, (g) => { const f = g.createRadialGradient(32, 32, 4, 32, 32, 32); f.addColorStop(0, 'rgba(0,0,0,.75)'); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); });
  const metaal = mat('#2a303c', 0.4, 0.85), kap = mat(C.navy, 0.45, 0.3), dummy = new Object3D();
  const SPOREN = 420, sporen = new InstancedMesh(new PlaneGeometry(0.2, 1), new MeshBasicMaterial({ color: '#050608', transparent: true, opacity: 0.5, depthWrite: false }), SPOREN); sporen.frustumCulled = false; scene.add(sporen); let spoor = 0;
  const veeg = () => { dummy.scale.setScalar(0); dummy.updateMatrix(); for (let i = 0; i < SPOREN; i++) sporen.setMatrixAt(i, dummy.matrix); sporen.instanceMatrix.needsUpdate = true; dummy.scale.setScalar(1); };

  let poortje = null, circuit = null, baan = null, lampen = [], helder = 1, w = 1, h = 1;
  /** Bouwt een circuit op en ruimt het vorige op. */
  function bouw(b) {
    if (circuit) { circuit.removeFromParent(); circuit.traverse((o) => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material && ![metaal, kap].includes(o.material)) { if (o.material.userData.los) o.material.map?.dispose(); o.material.dispose(); } }); circuit.userData.licht.dispose(); }
    baan = b; veeg(); const g = circuit = new Group(), { N, STEP, at, vak } = b, RAND = 70, X0 = vak.x0 - RAND, Z0 = vak.z0 - RAND, BX = vak.x1 - vak.x0 + 2 * RAND, BZ = vak.z1 - vak.z0 + 2 * RAND, random = rng(77);

    // Lichtmasten: elke mast maakt een plas licht op de grond, vooraf getekend op een kaart
    const masten = [], om = Math.round(b.L / 46);
    for (let i = 0; i < om; i++) { const p = at(Math.round((i + 0.35) * (N / om))), kant = p.bend > 0 ? -1 : 1; for (const s of [kant, -kant]) { const x = p.x + p.nx * s * (HALF + 5.6), z = p.z + p.nz * s * (HALF + 5.6); if (b.clear(x, z) > HALF + 4.2 && masten.every((m) => Math.hypot(m.x - x, m.z - z) > 24)) { masten.push({ x, z, tx: p.x, tz: p.z }); break; } } }
    const plek = masten.map((m) => [lerp(m.x, m.tx, 0.7), lerp(m.z, m.tz, 0.7)]), schijn = (x, z) => Math.min(1.25, plek.reduce((s, [a, c]) => s + Math.exp(-((x - a) ** 2 + (z - c) ** 2) / 380), 0));
    const lichtkaart = doek(256, 256, (c) => { const d = c.createImageData(256, 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const v = schijn(X0 + (x + 0.5) / 256 * BX, Z0 + (y + 0.5) / 256 * BZ) / 1.25 * 255; d.data.set([v, v, v, 255], (y * 256 + x) * 4); } c.putImageData(d, 0, 0); }, false); lichtkaart.flipY = false; g.userData = { licht: lichtkaart, schijn };
    const verlicht = (m, laag = 0.2) => { m.onBeforeCompile = (s) => {
      s.uniforms.lk = { value: lichtkaart }; s.uniforms.lv = { value: new Vector4(X0, Z0, BX, BZ) };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vVloer;').replace('#include <project_vertex>', '#include <project_vertex>\nvVloer = (modelMatrix * vec4(transformed, 1.)).xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vVloer; uniform sampler2D lk; uniform vec4 lv;').replace('#include <opaque_fragment>', `float pl = texture2D(lk, (vVloer - lv.xy) / lv.zw).r * 1.25; outgoingLight *= mix(vec3(.82, .9, 1.08) * ${laag.toFixed(2)}, vec3(1.08, 1., .9), min(pl, 1.25));\n#include <opaque_fragment>`);
    }; m.customProgramCacheKey = () => 'vloer' + laag; return m; };
    const lint = (kol, y, verf, m, houd = () => true) => {
      const pos = [], col = [], uv = [], idx = [], n = kol(at(0)).length, c = new Color(), S = 2;
      for (let i = 0, r = 0; i <= N; i += S, r++) { const p = at(Math.min(i, N)), l = kol(p).sort((a, c2) => a - c2); l.forEach((s) => { pos.push(p.x + p.nx * s, y, p.z + p.nz * s); c.set(verf(i, s, p)); col.push(c.r, c.g, c.b); uv.push((i * STEP) / 5, s / 5); }); if (i + S <= N + 1 && r * S < N && houd(p, i)) for (let k = 0; k < n - 1; k++) { const a = r * n + k, d = a + n; idx.push(a, d, a + 1, d, d + 1, a + 1); } }
      const rijen = pos.length / 3 / n, goed = idx.filter((_, i) => { const t = Math.floor(i / 6) * 6; return Math.max(...idx.slice(t, t + 6)) < rijen * n; });
      // Sluit de lus
      const laatste = (rijen - 1) * n; if (houd(at(0), 0)) for (let k = 0; k < n - 1; k++) goed.push(laatste + k, k, laatste + k + 1, k, k + 1, laatste + k + 1);
      const q = new BufferGeometry(); q.setAttribute('position', new Float32BufferAttribute(pos, 3)); q.setAttribute('color', new Float32BufferAttribute(col, 3)); q.setAttribute('uv', new Float32BufferAttribute(uv, 2)); q.setAttribute('normal', new Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); q.setIndex(goed);
      m.vertexColors = true; m.side = DoubleSide; const o = new Mesh(q, m); o.receiveShadow = true; return o;
    };
    const grond = new Mesh(new CircleGeometry(620, 48), verlicht(mat('#ffffff', 1, 0, { map: gras, bumpMap: grasB, bumpScale: 3 }))); grond.rotation.x = -Math.PI / 2; grond.position.set((vak.x0 + vak.x1) / 2, -0.06, (vak.z0 + vak.z1) / 2); grond.receiveShadow = true;
    const scherp = (p) => Math.abs(p.bend) > 0.024, asfalt = () => verlicht(mat('#ffffff', 0.86, 0, { map: teer, bumpMap: teerB, bumpScale: 1.2 })), tint = new Color(), kant = (s) => Math.sign(s) || 1, dwars = Array.from({ length: 13 }, (_, k) => (k / 12 - 0.5) * BREED);
    g.add(grond,
      lint(() => [-HALF - 1.5, 0, HALF + 1.5], -0.02, () => '#4d5058', asfalt()),
      lint(() => [...dwars], 0.02, (i, s, p) => tint.set('#5b5f69').multiplyScalar(1 - 0.5 * Math.exp(-((s - p.line) ** 2) / 1.7) * (0.75 + Math.min(0.25, Math.abs(p.bend) * 4))), asfalt()),
      ...[-1, 1].map((q) => lint(() => [q * (HALF - 0.3), q * (HALF - 0.08)], 0.035, () => '#cfd3da', verlicht(mat('#ffffff', 0.6)))),
      ...[1, -1].map((q) => lint((p) => [0, 0.5, 1.15].map((d) => q * kant(p.bend) * (HALF - 0.05 + d)), 0.055, () => '#ffffff', verlicht(mat('#ffffff', 0.55, 0, { map: kerb, bumpMap: teerB })), (p) => (q > 0 ? scherp(p) : Math.abs(p.bend) > 0.045))));

    // Vangrail waar plaats is, banden waar de bocht scherp is
    const rail = [], ver = MUUR + 1.25, R = 6;
    for (const q of [-1, 1]) for (let i = 0; i < N; i += R) { const a = at(i), c = at(i + R), A = [a.x + a.nx * q * ver, a.z + a.nz * q * ver], B = [c.x + c.nx * q * ver, c.z + c.nz * q * ver]; if (b.clear(...A) > ver - 0.6 && b.clear(...B) > ver - 0.6 && !(q * a.bend > 0.05)) rail.push([A, B]); }
    const balk = new InstancedMesh(new BoxGeometry(1, 0.34, 0.07), mat('#9aa1ad', 0.38, 0.85), rail.length * 2), paal = new InstancedMesh(new BoxGeometry(0.1, 1.1, 0.12), mat('#5d636d', 0.5, 0.8), rail.length);
    rail.forEach(([a, c], i) => { const L = Math.hypot(c[0] - a[0], c[1] - a[1]); dummy.rotation.set(0, -Math.atan2(c[1] - a[1], c[0] - a[0]), 0); for (const [k, y] of [[0, 0.82], [1, 0.42]]) { dummy.position.set((a[0] + c[0]) / 2, y, (a[1] + c[1]) / 2); dummy.scale.set(L + 0.05, 1, 1); dummy.updateMatrix(); balk.setMatrixAt(i * 2 + k, dummy.matrix); } dummy.scale.setScalar(1); dummy.position.set(a[0], 0.5, a[1]); dummy.updateMatrix(); paal.setMatrixAt(i, dummy.matrix); });
    balk.castShadow = balk.receiveShadow = true; g.add(balk, paal);
    const stapels = []; for (let i = 0; i < N; i += 2) { const p = at(i), d = -Math.sign(p.bend) * (MUUR + 0.65); if (Math.abs(p.bend) > 0.05 && b.clear(p.x + p.nx * d, p.z + p.nz * d) > MUUR - 0.3) stapels.push([p, d]); }
    const banden = new InstancedMesh(new TorusGeometry(0.42, 0.2, 8, 16), mat('#ffffff', 0.85), stapels.length * 3);
    stapels.forEach(([p, d], i) => { for (let y = 0; y < 3; y++) { dummy.position.set(p.x + p.nx * d, 0.2 + y * 0.37, p.z + p.nz * d); dummy.rotation.set(Math.PI / 2, 0, 0); dummy.updateMatrix(); banden.setMatrixAt(i * 3 + y, dummy.matrix); banden.setColorAt(i * 3 + y, new Color(y === 2 ? (i % 8 < 4 ? '#8e1526' : '#a9adb6') : '#17181b')); } }); dummy.rotation.set(0, 0, 0); banden.receiveShadow = true; g.add(banden);

    // Startpoort met vijf lichten, startvakken, tribune en pitgebouw
    const s = at(b.start), poort = new Group(); lampen = [];
    const streep = new Mesh(new PlaneGeometry(BREED - 0.6, 1.8), verlicht(mat('#ffffff', 0.7, 0, { map: doek(480, 128, (c) => { for (let x = 0; x < 15; x++) for (let y = 0; y < 4; y++) { c.fillStyle = (x + y) % 2 ? '#d5d9e0' : '#15171c'; c.fillRect(x * 32, y * 32, 32, 32); } }) }))); streep.material.userData.los = true; streep.rotation.x = -Math.PI / 2; streep.position.y = 0.045; streep.receiveShadow = true; poort.add(streep);
    const PX = HALF + 1.9; for (const x of [-PX, PX]) { for (const [a, c] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) poort.add(rod(0.05, 7.2, metaal, x + a, 3.6, c)); for (let y = 0.4; y < 7; y += 0.85) for (const z of [-0.3, 0.3]) { const d = rod(0.028, 1.02, metaal, x, y + 0.4, z); d.rotation.z = (Math.round(y) % 2 ? 1 : -1) * 0.62; poort.add(d); } }
    const PB = PX * 2 + 0.8; poort.add(box(PB, 1.55, 0.7, kap, 0, 6.5, 0), box(PB, 0.09, 0.74, mat(C.rood, 0.4), 0, 5.72, 0), box(PB, 0.09, 0.74, mat(C.geel, 0.4), 0, 7.28, 0));
    for (let i = 0; i < 5; i++) { const m = new MeshBasicMaterial({ color: '#230a0e' }); for (const z of [-0.37, 0.37]) { const l = new Mesh(new CircleGeometry(0.42, 24), m), ring = new Mesh(new TorusGeometry(0.45, 0.05, 8, 24), metaal); for (const o of [l, ring]) o.position.set((2 - i) * 1.55, 6.5, z); if (z < 0) l.rotation.y = Math.PI; poort.add(l, ring); } lampen.push(m); }
    poortje = poort; poort.position.set(s.x, 0, s.z); poort.rotation.y = Math.atan2(s.tx, s.tz); g.add(poort);
    for (let k = 0; k < 6; k++) { const p = b.plaats(k), v = new Mesh(new PlaneGeometry(1.9, 0.14), verlicht(mat('#d5d9e0', 0.7))); v.rotation.set(-Math.PI / 2, 0, p.a); const f = [Math.sin(p.a) * 1.75, Math.cos(p.a) * 1.75]; v.position.set(p.x + f[0], 0.04, p.z + f[1]); g.add(v); }
    const vrij = (afstand, straal) => { for (const q of [-1, 1]) for (const i of [0, 14, -14, 28, -28, 45, -45]) { const p = at(b.start + i), x = p.x + p.nx * q * afstand, z = p.z + p.nz * q * afstand; if ([-1, -0.5, 0, 0.5, 1].every((k) => b.clear(x + p.tx * straal * k, z + p.tz * straal * k) > MUUR + 3.2)) return { x, z, p, q }; } return null; };
    const gebouwen = [], t = vrij(MUUR + 7, 13);
    if (t) { const o = new Group(), bank = mat('#39415a', 0.8), dak = mat('#141c36', 0.6, 0.3); for (let r = 0; r < 6; r++) o.add(box(24, 0.35, 1, bank, 0, 0.5 + r * 0.55, r * 1)); o.add(box(24.6, 0.2, 7, dak, 0, 6.6, 2.6)); for (const x of [-12, -4, 4, 12]) o.add(rod(0.1, 6.6, metaal, x, 3.3, 5.4));
      const mensen = []; for (let r = 0; r < 6; r++) for (let x = -11.4; x < 11.5; x += 0.62) if (random() < 0.7) mensen.push([x + random() * 0.18, 0.68 + r * 0.55, r + 0.1]);
      const lijven = new InstancedMesh(new CylinderGeometry(0.2, 0.17, 0.62, 7).scale(1, 1, 0.6), mat('#ffffff', 0.95), mensen.length), hoofden = new InstancedMesh(new SphereGeometry(0.115, 8, 6), mat('#ffffff', 0.8), mensen.length), kleed = ['#7d1526', '#a8801a', '#8b93a6', '#26417f', '#2b3040', '#1d5a4c', '#3b3f4d', '#59606f'], huid = ['#d9a883', '#b87f5a', '#8a5a3c', '#e3bb9b'];
      mensen.forEach(([x, y, z], i) => { dummy.position.set(x, y + 0.3, z); dummy.updateMatrix(); lijven.setMatrixAt(i, dummy.matrix); lijven.setColorAt(i, new Color(kleed[Math.floor(random() * 8)]).multiplyScalar(0.3)); dummy.position.set(x, y + 0.74, z - 0.02); dummy.updateMatrix(); hoofden.setMatrixAt(i, dummy.matrix); hoofden.setColorAt(i, new Color(huid[Math.floor(random() * 4)]).multiplyScalar(0.4)); }); o.add(lijven, hoofden);
      o.position.set(t.x, 0, t.z); o.rotation.y = Math.atan2(t.p.nx * t.q, t.p.nz * t.q); g.add(o); gebouwen.push([t.x, t.z, 17]); }
    // Bord met de naam van het circuit
    const naambord = (i) => { for (const q of [-1, 1]) { const p = at(i), x = p.x + p.nx * q * (MUUR + 3.6), z = p.z + p.nz * q * (MUUR + 3.6); if (b.clear(x, z) < MUUR + 3 || gebouwen.some(([a, c, r]) => Math.hypot(a - x, c - z) < r + 4)) continue; const o = new Group(), m = new MeshBasicMaterial({ map: doek(1024, 320, (c) => { c.fillStyle = '#0d1a3a'; c.fillRect(0, 0, 1024, 320); c.fillStyle = C.geel; c.fillRect(0, 296, 1024, 24); c.fillStyle = '#eef1f8'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `italic 850 ${b.naam.length > 9 ? 150 : 190}px "Archivo Snel", Archivo, sans-serif`; c.fillText(b.naam, 512, 155); }), color: '#c9cede' }); m.userData.los = true; const v = new Mesh(new PlaneGeometry(8.6, 2.7), m); v.position.set(0, 3.4, 0.17); o.add(box(9, 3.1, 0.3, kap, 0, 3.4, 0), rod(0.12, 2, metaal, -3.4, 0.9, 0), rod(0.12, 2, metaal, 3.4, 0.9, 0), v); o.position.set(x, 0, z); o.rotation.y = Math.atan2(-p.tx, -p.tz) + q * 0.45; g.add(o); gebouwen.push([x, z, 9]); return; } };
    for (const deel of [0.09, 0.42, 0.74]) naambord(b.start + Math.round(N * deel));

    const mastM = mat('#3a404c', 0.5, 0.8), peer = new MeshBasicMaterial({ color: new Color('#fff2dc').multiplyScalar(4) }), punt = [], stam = new InstancedMesh(new CylinderGeometry(0.13, 0.13, 13, 8), mastM, masten.length), kop = new InstancedMesh(new BoxGeometry(2.6, 1.1, 0.22), mastM, masten.length), bol = new InstancedMesh(new CircleGeometry(0.3, 14), peer, masten.length * 6), kopO = new Object3D(), bolO = new Object3D(); kopO.add(bolO);
    masten.forEach((m, i) => { dummy.position.set(m.x, 6.5, m.z); dummy.updateMatrix(); stam.setMatrixAt(i, dummy.matrix); kopO.position.set(m.x, 13, m.z); kopO.rotation.set(0.75, Math.atan2(m.tx - m.x, m.tz - m.z), 0, 'YXZ'); kopO.updateMatrix(); kop.setMatrixAt(i, kopO.matrix); for (let k = 0; k < 6; k++) { bolO.position.set((k % 3 - 1) * 0.8, k < 3 ? 0.27 : -0.27, 0.13); kopO.updateMatrixWorld(true); bol.setMatrixAt(i * 6 + k, bolO.matrixWorld); } punt.push(m.x, 13, m.z); });
    g.add(stam, kop, bol, new Points(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(punt, 3)), new PointsMaterial({ map: gloed, size: 11, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false })));

    const bos = [], cx = (vak.x0 + vak.x1) / 2, cz = (vak.z0 + vak.z1) / 2; for (let k = 0; bos.length < (klein ? 220 : 420) && k < 5000; k++) { const x = cx + (random() - 0.5) * (BX + 110), z = cz + (random() - 0.5) * (BZ + 110); if (b.clear(x, z) > MUUR + 7 && gebouwen.every(([a, c, r]) => Math.hypot(a - x, c - z) > r) && bos.every((q) => Math.hypot(q.x - x, q.z - z) > 5.5)) bos.push({ x, z, maat: 0.5 + random() * 0.4, soort: Math.floor(random() * 3), licht: Math.min(1, schijn(x, z) * 1.5) * 0.8 + random() * 0.06 }); }
    g.add(maakBomen(blad, bos)); const voet = new InstancedMesh(new CircleGeometry(1, 16), new MeshBasicMaterial({ map: vlek, transparent: true, depthWrite: false }), bos.length); bos.forEach((q, i) => { dummy.position.set(q.x - 1, -0.03, q.z - 0.8); dummy.rotation.set(-Math.PI / 2, 0, 0); dummy.scale.setScalar(q.maat * 8.5); dummy.updateMatrix(); voet.setMatrixAt(i, dummy.matrix); }); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); g.add(voet);
    g.traverse((o) => { if (!o.isPoints && !o.isInstancedMesh && o !== grond) { o.updateMatrix(); } }); scene.add(g); for (const o of [balk, paal, banden, stam, kop, bol, voet]) o.frustumCulled = false;
  }
  return {
    scene, camera, renderer, bouw,
    lichten(n) { lampen.forEach((m, i) => m.color.set(n === 'groen' ? '#2bff66' : i < n ? '#ff2a1c' : '#230a0e')); },
    poort(zichtbaar) { poortje.children.forEach((o) => { if (o !== poortje.children[0]) o.visible = zichtbaar; }); },
    sleep(k, dt) { const a = k.angle + k.drift * 0.7; for (const x of [-0.8, 0.8]) { dummy.position.set(k.x + Math.cos(a) * x - Math.sin(a) * 0.8, 0.034, k.z - Math.sin(a) * x - Math.cos(a) * 0.8); dummy.rotation.set(-Math.PI / 2, 0, k.angle); dummy.scale.set(1, Math.max(0.5, k.speed * dt * 1.4), 1); dummy.updateMatrix(); sporen.setMatrixAt(spoor++ % SPOREN, dummy.matrix); } sporen.instanceMatrix.needsUpdate = true; dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); },
    maat(b, hh, dichtheid) { w = b; h = hh; renderer.setPixelRatio(dichtheid); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); },
    zuinig() { renderer.shadowMap.enabled = false; zon.castShadow = false; scene.traverse((m) => { if (m.material) m.material.needsUpdate = true; }); },
    teken(x, z, dt) { helder += ((circuit ? circuit.userData.schijn(x, z) : 1) - helder) * Math.min(1, dt * 5); zon.target.position.set(x, 0, z); zon.position.set(x + 38, 62, z + 30); zon.intensity = lerp(1.7, 3.4, Math.min(1, helder)); rand.target.position.set(x, 0, z); rand.position.set(x - 30, 22, z - 40); renderer.render(scene, camera); },
  };
}
