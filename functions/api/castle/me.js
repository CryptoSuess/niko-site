import { cleanName, ensureTables, fail, json, sessionAddress } from '../../_castle.js';

// GET /api/castle/me: the signed-in wallet, if any.
export async function onRequestGet({ env, request }) {
  if (!env.DB) return fail(503, 'The leaderboard is not set up yet.');
  await ensureTables(env.DB);
  const address = await sessionAddress(request, env.DB);
  if (!address) return json({ address: null });
  const player = await env.DB.prepare('SELECT name FROM castle_players WHERE address = ?').bind(address).first();
  return json({ address, name: player?.name ?? null });
}

// POST /api/castle/me: { name } sets or clears the display name.
export async function onRequestPost({ env, request }) {
  if (!env.DB) return fail(503, 'The leaderboard is not set up yet.');
  await ensureTables(env.DB);
  const address = await sessionAddress(request, env.DB);
  if (!address) return fail(401, 'Connect your wallet first.');
  const body = await request.json().catch(() => ({}));
  const name = body?.name ? cleanName(body.name) : null;
  if (body?.name && !name) return fail(400, 'Pick a different name: 2 to 16 letters or numbers.');
  await env.DB.prepare('INSERT INTO castle_players (address, name) VALUES (?, ?) ON CONFLICT (address) DO UPDATE SET name = excluded.name')
    .bind(address, name)
    .run();
  return json({ address, name });
}
