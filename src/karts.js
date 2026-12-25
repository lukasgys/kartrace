import { Group, Vector3, Color, CanvasTexture, SRGBColorSpace, Sprite, SpriteMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { KLEUREN } from './kleuren.js';
export const MAAT = 1.45; // iets groter dan echt, zodat je elkaar goed ziet
const VERF = { nachtblauw: 'a', geel: 'b', rood: 'c', pak: 'p', pakrood: 'c', pakgeel: 'a', helm: 'h', helmrood: 'c', helmgeel: 'a' };
const KOLOM = new Vector3(0, 0.69, -0.72).normalize();
const bron = {};
export async function laadKarts(basis = '') {
  const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder);
  await Promise.all(['kart', 'kart-licht'].map(async (n) => { bron[n] = (await l.loadAsync(`${basis}model/${n}.glb`)).scene; }));
}
function doek(w, h, teken) { const c = document.createElement('canvas'); c.width = w; c.height = h; teken(c.getContext('2d')); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t; }
const LETTER = 'italic 850 112px "Archivo Snel", Archivo, sans-serif';

/** Een kart in een van de elf kleuren. licht: het eenvoudige model voor tegenstanders. */
export function maakKart(nr, { licht = false, geest = false, naam = '' } = {}) {
  const kleur = KLEUREN[nr], scene = bron[licht ? 'kart-licht' : 'kart'].clone(true), deel = {}, eigen = new Map(), weg = [];
  scene.traverse((o) => { if (o.name) deel[o.name] = o; });
  // Het nummer op de voorplaat; de rest van de stickers blijft leeg
  const plaat = doek(512, 512, (g) => { g.fillStyle = kleur.b; g.beginPath(); g.roundRect(0, 256, 256, 256, 16); g.fill(); g.fillStyle = new Color(kleur.b).getHSL({}).l > 0.35 ? '#0b0f1c' : '#ffffff'; g.font = LETTER.replace('112', nr > 8 ? '165' : '210'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(nr + 1), 124, 394); }); plaat.flipY = false; weg.push(plaat);
  scene.traverse((o) => {
    if (!o.isMesh) return; const n = o.material.name;
    if (!eigen.has(o.material)) {
      const m = o.material.clone(); eigen.set(o.material, m); weg.push(m); if (VERF[n]) m.color.set(kleur[VERF[n]]);
      if (n === 'velg') m.color.set('#8a8f98');
      if (m.map) { m.map = plaat; m.vertexColors = false; m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -8; m.polygonOffsetUnits = -300; }
      if (geest) { m.transparent = true; m.opacity = 0.28; m.depthWrite = false; }
    }
    o.material = eigen.get(o.material); o.castShadow = !geest && !o.material.map; o.receiveShadow = !geest;
  });
  // De compressie verschuift het nulpunt van elk onderdeel: hier zet ik de draaipunten juist
  const draaipunt = (n, x, y, z) => { const o = deel[n], g = new Group(); g.position.set(x, y, z); o.position.sub(g.position); g.add(o); return g; };
  const hoofd = draaipunt('hoofd', 0, 0.7, -0.385), stuur = draaipunt('stuur', 0, 0.485, 0.115), achter = draaipunt('rear', 0, 0.14, -0.525);
  const wielen = [['wiel_vl', 0.535, 0.128, 0.525], ['wiel_vr', 0.535, 0.128, 0.525], ['wiel_al', 0.565, 0.139, -0.525], ['wiel_ar', 0.565, 0.139, -0.525]].map(([n, x, y, z]) => { const g = draaipunt(n, Math.sign(deel[n].position.x) * x, y, z); g.rotation.order = 'YXZ'; return g; });
  const lijf = new Group(), kart = new Group(); lijf.add(deel.body, hoofd, stuur); kart.add(lijf, achter, ...wielen); kart.scale.setScalar(MAAT);
  let bord = null;
  if (naam) {
    const t = doek(512, 96, (g) => { g.font = '700 50px Archivo, sans-serif'; const w = Math.min(500, g.measureText(naam).width + 56); g.fillStyle = 'rgba(10,17,40,.82)'; g.beginPath(); g.roundRect(256 - w / 2, 8, w, 80, 16); g.fill(); g.fillStyle = kleur.b; g.fillRect(256 - w / 2 + 14, 24, 8, 48); g.fillStyle = '#eef1f8'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(naam, 262, 50); });
    const m = new SpriteMaterial({ map: t, depthTest: true, transparent: true, fog: false }); bord = new Sprite(m); bord.scale.set(3.4, 0.64, 1); weg.push(t, m);
  }
  let trilt = Math.random() * 9;
  return {
    kart, bord,
    /** Zet de kart waar hij rijdt en laat stuur, wielen en hoofd meebewegen. */
    zet(k, dt) {
      trilt += dt; kart.position.set(k.x, 0.02, k.z); kart.rotation.y = k.angle + k.drift * 0.7;
      lijf.rotation.z += (k.steer * 0.045 * Math.min(1, k.speed / 12) - lijf.rotation.z) * Math.min(1, dt * 8); lijf.position.y = Math.sin(trilt * 47) * 0.0016 * (1 + k.speed / 14);
      hoofd.rotation.set(0, k.steer * 0.4, -k.steer * 0.12); stuur.quaternion.setFromAxisAngle(KOLOM, k.steer * 0.45);
      wielen.forEach((w, i) => { w.rotation.x = (w.rotation.x + (k.speed * dt) / ((i < 2 ? 0.128 : 0.139) * MAAT)) % 6.2832; if (i < 2) w.rotation.y = k.steer * 0.3; }); achter.rotation.x = wielen[2].rotation.x;
      if (bord) bord.position.set(k.x, 2.75, k.z);
    },
    weg() { kart.removeFromParent(); bord?.removeFromParent(); weg.forEach((o) => o.dispose()); },
  };
}
