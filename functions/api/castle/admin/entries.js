import { ensureTables, fail, isAdmin, isSeasonId, json } from '../../../_castle.js';

// GET /api/castle/admin/entries?season=YYYY-MM-DD&limit=100 (needs ADMIN_KEY): runs with their replays.
export async function onRequestGet({ env, request }) {
  if (!isAdmin(request, env)) return fail(401, 'Not allowed.');
  if (!env.DB) return fail(503, 'The leaderboard is not set up yet.');
  await ensureTables(env.DB);
  const params = new URL(request.url).searchParams;
  const season = params.get('season');
  if (!isSeasonId(season)) return fail(400, 'Give a season, the Monday it started: YYYY-MM-DD.');
  const limit = Math.min(500, Math.max(1, Number(params.get('limit')) || 100));
  const { results } = await env.DB.prepare(
    `SELECT e.*, p.name FROM castle_entries e LEFT JOIN castle_players p ON p.address = e.address
     WHERE e.season = ? ORDER BY e.score DESC, e.created LIMIT ?`
  )
    .bind(season, limit)
    .all();
  return json({ season, entries: results });
}
