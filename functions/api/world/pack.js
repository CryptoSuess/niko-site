import { fail, json } from '../../_castle.js';
import { cleanWolf, ensureWorldTables, MAX_ONLINE, SEEN_MS } from '../../_world.js';

// POST my position, get back the other wolves in the world.
export async function onRequestPost({ env, request }) {
  if (!env.DB) return fail(503, 'Shared world is not set up yet.');
  const me = cleanWolf(await request.json().catch(() => null));
  if (!me) return fail(400, 'That could not be read.');
  await ensureWorldTables(env.DB);
  const now = Date.now();
  await env.DB.prepare('DELETE FROM world_wolves WHERE seen < ?').bind(now - SEEN_MS).run();
  const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM world_wolves WHERE id != ?').bind(me.id).first();
  if (n >= MAX_ONLINE) return fail(429, 'The world is full.');
  await env.DB.prepare(
    `INSERT INTO world_wolves (id, x, z, ry, look, howl, seen) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET x = excluded.x, z = excluded.z, ry = excluded.ry, look = excluded.look, howl = excluded.howl, seen = excluded.seen`
  ).bind(me.id, me.x, me.z, me.ry, me.look, me.howl, now).run();
  // Other players' ids stay on the server; a short tag is enough to follow them on screen.
  const { results } = await env.DB.prepare('SELECT substr(id, 1, 8) AS tag, x, z, ry, look, howl FROM world_wolves WHERE id != ? LIMIT 30').bind(me.id).all();
  return json({ wolves: results, total: n + 1 });
}
