import { ensureTables, fail, isAdmin, isSeasonId, json } from '../../../_castle.js';

// POST /api/castle/admin/finalize (needs ADMIN_KEY): { season, winners, disqualified, tx? }
// Written by the payout script once it has replayed the top runs. Sending it again replaces it.
export async function onRequestPost({ env, request }) {
  if (!isAdmin(request, env)) return fail(401, 'Not allowed.');
  if (!env.DB) return fail(503, 'The leaderboard is not set up yet.');
  const body = await request.json().catch(() => null);
  if (!body || !isSeasonId(body.season) || !Array.isArray(body.winners) || !Array.isArray(body.disqualified)) {
    return fail(400, 'Send season, winners and disqualified.');
  }
  if (body.tx != null && !/^0x[0-9a-fA-F]{64}$/.test(body.tx)) return fail(400, 'tx must be a Base transaction hash.');
  await ensureTables(env.DB);
  await env.DB.prepare(
    `INSERT INTO castle_results (season, winners, disqualified, tx, finalized) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (season) DO UPDATE SET winners = excluded.winners, disqualified = excluded.disqualified,
       tx = COALESCE(excluded.tx, castle_results.tx), finalized = excluded.finalized`
  )
    .bind(body.season, JSON.stringify(body.winners), JSON.stringify(body.disqualified), body.tx ?? null, Date.now())
    .run();
  return json({ ok: true });
}
