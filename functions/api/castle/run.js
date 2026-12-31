import { ensureTables, fail, json, RUN_HOURS } from '../../_castle.js';

// POST /api/castle/run: a one-time ticket and the random seed the run must be played with.
export async function onRequestPost({ env }) {
  if (!env.DB) return fail(503, 'The leaderboard is not set up yet.');
  const id = crypto.randomUUID();
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  const now = Date.now();
  await ensureTables(env.DB);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM castle_tickets WHERE started < ?').bind(now - RUN_HOURS * 3600_000),
    env.DB.prepare('INSERT INTO castle_tickets (id, seed, started) VALUES (?, ?, ?)').bind(id, seed, now),
  ]);
  return json({ run: id, seed });
}
