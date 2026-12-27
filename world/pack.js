// Other players. Positions are swapped every few seconds; there are no names or chat.
import { wolf, animateWolf, C } from './kit.js';

const HOODIES = [0x0a5cd6, 0xc62f3f, 0x1f9d63, 0x6d28d9, 0xc99014, 0x20242e];
const EVERY = 3000;

export function createPack({ scene, api }) {
  const id = crypto.randomUUID();
  const look = 1 + Math.floor(Math.random() * 5);
  const others = new Map();
  let howled = false, off = false, busy = false;

  async function beat() {
    if (off || busy || document.hidden || !api.started()) return;
    busy = true;
    const p = api.position();
    try {
      const r = await fetch('/api/world/pack', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id, x: p.x, z: p.z, ry: api.heading(), look, howl: howled }),
      });
      howled = false;
      if (r.status === 503 || r.status === 404 || r.status === 405) off = true; // not set up here
      if (!r.ok) return;
      const { wolves, total } = await r.json();
      api.online(total);
      const seen = new Set();
      for (const s of wolves) {
        seen.add(s.tag);
        let o = others.get(s.tag);
        if (!o) {
          o = { mesh: wolf({ hoodie: HOODIES[s.look] ?? C.blue, fur: 0x4b5563 }), howl: 0 };
          o.mesh.position.set(s.x, 0, s.z);
          scene.add(o.mesh); others.set(s.tag, o);
        }
        o.x = s.x; o.z = s.z; o.ry = s.ry;
        if (s.howl) o.howl = 2.4;
      }
      for (const [tag, o] of others) if (!seen.has(tag)) {
        scene.remove(o.mesh);
        o.mesh.traverse((m) => m.isMesh && m.geometry.dispose());
        others.delete(tag);
      }
    } catch { /* offline for a moment */ } finally { busy = false; }
  }
  setInterval(beat, EVERY);
  api.onHowl(() => { howled = true; });

  return {
    beat,
    update(t, dt) {
      const k = Math.min(1, dt * 1.5);
      for (const o of others.values()) {
        const m = o.mesh, me = api.position();
        m.visible = Math.hypot(m.position.x - me.x, m.position.z - me.z) > 1.6; // never stand inside another wolf
        const dx = o.x - m.position.x, dz = o.z - m.position.z;
        m.position.x += dx * k; m.position.z += dz * k;
        m.position.y = Math.hypot(dx, dz) > 0.3 ? Math.abs(Math.sin(t * 9)) * 0.08 : 0;
        // the wolf model faces +z; a player heading of 0 looks toward -z
        m.rotation.y += Math.atan2(Math.sin(o.ry + Math.PI - m.rotation.y), Math.cos(o.ry + Math.PI - m.rotation.y)) * k;
        animateWolf(m, t, (o.howl -= dt) > 0);
      }
    },
  };
}
