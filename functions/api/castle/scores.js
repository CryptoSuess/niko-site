import { board, checkRun, ensureTables, fail, isSeasonId, json, readReplay, seasonId, sessionAddress } from '../../_castle.js';
import { GAME_VERSION } from '../../_castle-rules.js';

// GET /api/castle/scores?season=YYYY-MM-DD: one week's board (this week by default).
export async function onRequestGet({ env, request }) {
  if (!env.DB) return fail(503, 'The leaderboard is not set up yet.');
  await ensureTables(env.DB);
  const asked = new URL(request.url).searchParams.get('season');
  const id = asked && isSeasonId(asked) ? asked : seasonId(Date.now());
  const address = await sessionAddress(request, env.DB);
  return json({ ...(await board(env.DB, id)), you: address, version: GAME_VERSION });
}

// POST /api/castle/scores: { run, score, waveIndex, won, ticks, version, replay }
export async function onRequestPost({ env, request }) {
  if (!env.DB) return fail(503, 'The leaderboard is not set up yet.');
  await ensureTables(env.DB);
  const address = await sessionAddress(request, env.DB);
  if (!address) return fail(401, 'Connect your wallet to enter the prize board.');

  let body;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  if (!body || typeof body.run !== 'string') return fail(400, 'That run could not be read.');

  const ticket = await env.DB.prepare('SELECT seed, started FROM castle_tickets WHERE id = ?').bind(body.run).first();
  if (!ticket) return fail(409, 'This run was already entered or has expired.');
  const now = Date.now();
  const ended = checkRun(body, (now - ticket.started) / 1000);
  if (typeof ended === 'string') return fail(422, ended);
  const replay = await readReplay(body.replay);
  if (!replay || replay.seed !== ticket.seed || replay.ticks !== body.ticks) return fail(422, 'That run does not add up.');

  // Deleting the ticket decides who wins if the same run is sent twice at once
  const used = await env.DB.prepare('DELETE FROM castle_tickets WHERE id = ?').bind(body.run).run();
  if (used.meta.changes !== 1) return fail(409, 'This run was already entered or has expired.');

  const season = seasonId(now);
  await env.DB.prepare(
    `INSERT INTO castle_entries (season, address, score, castle, wave, won, ticks, seed, replay, version, created)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (season, address) DO UPDATE SET score = excluded.score, castle = excluded.castle, wave = excluded.wave,
       won = excluded.won, ticks = excluded.ticks, seed = excluded.seed, replay = excluded.replay,
       version = excluded.version, created = excluded.created
     WHERE excluded.score > castle_entries.score`
  )
    .bind(season, address, body.score, ended.castle, ended.wave, body.won ? 1 : 0, body.ticks, ticket.seed, body.replay, GAME_VERSION, now)
    .run();

  const result = await board(env.DB, season);
  const mine = result.entries.find((row) => row.address === address) ?? null;
  const best = await env.DB.prepare('SELECT score FROM castle_entries WHERE season = ? AND address = ?').bind(season, address).first();
  return json({ ...result, you: address, rank: mine?.rank ?? null, best: best?.score ?? body.score, improved: best?.score === body.score });
}
