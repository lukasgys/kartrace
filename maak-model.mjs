// Maakt van het kartmodel uit het portfolio twee versies: een voor je eigen kart en een lichte voor de rest.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
for (const [naam, ratio, error] of [['kart', 0.5, 0.0008], ['kart-licht', 0.12, 0.012]]) {
  const doc = await io.read('model/bron.glb');
  for (const n of doc.getRoot().listNodes()) if (['atleet', 'bovenarm', 'onderarm'].includes(n.getName())) n.dispose();
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) if (p.getMaterial()?.getName() === 'uitlaat') p.dispose();
  await doc.transform(prune(), dedup(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error }), prune());
  const tris = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((s, p) => s + p.getIndices().getCount() / 3, 0);
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(`model/${naam}.glb`, doc); console.log(naam, tris, 'driehoeken', doc.getRoot().listNodes().map((n) => n.getName() + ' ' + n.getTranslation().map((v) => v.toFixed(2))).join(' | '));
}
