import { ensureTables, fail, json } from '../../_castle.js';

// GET /api/castle/nonce: a one-time value for the wallet sign-in message.
export async function onRequestGet({ env }) {
  if (!env.DB) return fail(503, 'The leaderboard is not set up yet.');
  await ensureTables(env.DB);
  const nonce = crypto.randomUUID().replace(/-/g, '');
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM castle_nonces WHERE created < ?').bind(now - 15 * 60_000),
    env.DB.prepare('INSERT INTO castle_nonces (nonce, created) VALUES (?, ?)').bind(nonce, now),
  ]);
  return json({ nonce });
}
