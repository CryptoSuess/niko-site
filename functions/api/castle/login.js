import { ensureTables, fail, json, SESSION_DAYS, sessionCookie } from '../../_castle.js';
import { getAddress, parseSiweMessage, signatureIsValid } from '../../_wallet.js';

// POST /api/castle/login: { message, signature } from Sign-In with Ethereum.
export async function onRequestPost({ env, request }) {
  if (!env.DB) return fail(503, 'The leaderboard is not set up yet.');
  let body;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const { message, signature } = body ?? {};
  if (typeof message !== 'string' || typeof signature !== 'string' || message.length > 2000) return fail(400, 'Sign-in could not be read.');

  const fields = parseSiweMessage(message);
  const host = new URL(request.url).host;
  if (!fields.address || fields.domain !== host || fields.chainId !== 8453 || !fields.nonce) return fail(400, 'Sign-in was for a different site.');
  if (fields.issuedAt && Math.abs(Date.now() - fields.issuedAt.getTime()) > 15 * 60_000) return fail(400, 'Sign-in expired. Try again.');

  await ensureTables(env.DB);
  // Deleting the nonce makes each signed message usable once
  const used = await env.DB.prepare('DELETE FROM castle_nonces WHERE nonce = ? AND created > ?')
    .bind(fields.nonce, Date.now() - 15 * 60_000)
    .run();
  if (used.meta.changes !== 1) return fail(400, 'Sign-in expired. Try again.');
  if (!(await signatureIsValid(fields.address, message, signature))) return fail(401, 'That signature did not match the wallet.');

  const address = getAddress(fields.address);
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO castle_sessions (id, address, created) VALUES (?, ?, ?)').bind(id, address, Date.now()).run();
  const player = await env.DB.prepare('SELECT name FROM castle_players WHERE address = ?').bind(address).first();
  return json({ address, name: player?.name ?? null }, 200, { 'set-cookie': sessionCookie(id, SESSION_DAYS * 86_400) });
}
