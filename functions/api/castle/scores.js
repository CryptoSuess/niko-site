import { checkScore, cleanName, ensureTables, fail, json, topScores } from '../../_castle.js';

// GET /api/castle/scores: the leaderboard, best score per name.
export async function onRequestGet({ env }) {
  if (!env.DB) return fail(503, 'The leaderboard is not set up yet.');
  await ensureTables(env.DB);
  return json({ scores: await topScores(env.DB) });
}

// POST /api/castle/scores: { run, name, score, waveIndex, won }
export async function onRequestPost({ env, request }) {
  if (!env.DB) return fail(503, 'The leaderboard is not set up yet.');
  let body;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  if (!body || typeof body !== 'object' || typeof body.run !== 'string') return fail(400, 'That score could not be read.');

  const name = cleanName(body.name);
  if (!name) return fail(400, 'Pick a different name: 2 to 16 letters or numbers.');

  await ensureTables(env.DB);
  const run = await env.DB.prepare('SELECT started FROM castle_runs WHERE id = ?').bind(body.run).first();
  if (!run) return fail(409, 'This run was already posted or has expired.');

  const now = Date.now();
  const ended = checkScore(body, (now - run.started) / 1000);
  if (!ended) return fail(422, 'That score does not add up, so it was not posted.');

  // Deleting the ticket decides who wins if the same run is sent twice at once
  const used = await env.DB.prepare('DELETE FROM castle_runs WHERE id = ?').bind(body.run).run();
  if (used.meta.changes !== 1) return fail(409, 'This run was already posted or has expired.');

  const key = name.toLowerCase();
  await env.DB.prepare(
    `INSERT INTO castle_scores (name_key, name, score, castle, wave, won, created) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (name_key) DO UPDATE SET name = excluded.name, score = excluded.score, castle = excluded.castle,
       wave = excluded.wave, won = excluded.won, created = excluded.created
     WHERE excluded.score > castle_scores.score`
  )
    .bind(key, name, body.score, ended.castle, ended.wave, body.won ? 1 : 0, now)
    .run();

  const best = await env.DB.prepare('SELECT score, created FROM castle_scores WHERE name_key = ?').bind(key).first();
  const ahead = await env.DB.prepare('SELECT COUNT(*) AS n FROM castle_scores WHERE score > ? OR (score = ? AND created < ?)')
    .bind(best.score, best.score, best.created)
    .first();
  return json({ rank: ahead.n + 1, scores: await topScores(env.DB) });
}
