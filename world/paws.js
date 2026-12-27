// Twelve diamond paws hidden around the world. Walk into one to collect it.
import * as THREE from './lib/three.module.js';
import { halo } from './kit.js';
import { load, save } from './store.js';

const SPOTS = [[0, -10.5], [-43, 9], [-30, -10], [44, -9], [34, 11.5], [-12, -38], [12, -40], [-33, 37], [34, 36], [-8, 41], [-52, -40], [55, 45]];

export function createPaws({ scene, api }) {
  const have = new Set(load('paws', []).filter((i) => Number.isInteger(i) && i < SPOTS.length));
  const geo = new THREE.OctahedronGeometry(0.28);
  const mat = new THREE.MeshBasicMaterial({ color: 0x9ff4ff });
  const gems = SPOTS.map(([x, z], i) => {
    if (have.has(i)) return null;
    const g = new THREE.Group();
    g.position.set(x, 1, z);
    g.add(new THREE.Mesh(geo, mat), halo(0x67e8f9, 2, 0.8));
    scene.add(g);
    return g;
  });
  api.paws(have.size, SPOTS.length);
  return {
    get done() { return have.size === SPOTS.length; },
    update(t) {
      const p = api.position();
      gems.forEach((g, i) => {
        if (!g) return;
        g.rotation.y = t * 1.6;
        g.position.y = 1 + Math.sin(t * 2 + i) * 0.15;
        if (Math.hypot(p.x - g.position.x, p.z - g.position.z) > 1.2) return;
        scene.remove(g); gems[i] = null; have.add(i); save('paws', [...have]);
        api.sfx('mark'); api.paws(have.size, SPOTS.length);
        if (have.size === SPOTS.length) { api.toast('All 12 paws. Diamond hoodie unlocked in the photo booth.'); api.celebrate(); }
        else api.toast(`Diamond Paw found (${have.size}/${SPOTS.length})`);
      });
    },
  };
}
