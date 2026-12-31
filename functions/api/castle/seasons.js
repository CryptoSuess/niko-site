import { ensureTables, fail, json, seasonId, seasonInfo, shortAddress } from '../../_castle.js';

// GET /api/castle/seasons: this week's timing and prizes, plus past winners.
export async function onRequestGet({ env }) {
  const current = seasonInfo(seasonId(Date.now()));
  if (!env.DB) return fail(503, 'The leaderboard is not set up yet.');
  await ensureTables(env.DB);
  const { results } = await env.DB.prepare('SELECT season, winners, tx FROM castle_results ORDER BY season DESC LIMIT 12').all();
  const past = results.map((row) => ({
    season: row.season,
    tx: row.tx ?? null,
    winners: JSON.parse(row.winners).map((w) => ({ ...w, label: w.name || shortAddress(w.address) })),
  }));
  return json({ current, past, now: new Date().toISOString() });
}
