import { ensureTables, fail, json, RUN_HOURS } from '../../_castle.js';

// POST /api/castle/run: hands out a one-time ticket when a run starts.
export async function onRequestPost({ env }) {
  if (!env.DB) return fail(503, 'The leaderboard is not set up yet.');
  const id = crypto.randomUUID();
  const now = Date.now();
  await ensureTables(env.DB);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM castle_runs WHERE started < ?').bind(now - RUN_HOURS * 3600_000),
    env.DB.prepare('INSERT INTO castle_runs (id, started) VALUES (?, ?)').bind(id, now),
  ]);
  return json({ run: id });
}
