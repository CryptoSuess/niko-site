import { cleanName, fail, json } from '../../_castle.js';
import { ensureWorldTables, topRugs, validScore } from '../../_world.js';

const HOUR = 3600_000;

export async function onRequestGet({ env }) {
  if (!env.DB) return fail(503, 'The leaderboard is not set up yet.');
  await ensureWorldTables(env.DB);
  return json({ scores: await topRugs(env.DB) });
}

// POST {} starts a round; POST { run, name, score } posts it.
export async function onRequestPost({ env, request }) {
  if (!env.DB) return fail(503, 'The leaderboard is not set up yet.');
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return fail(400, 'That could not be read.');
  await ensureWorldTables(env.DB);
  const now = Date.now();

  if (body.run === undefined) {
    const run = crypto.randomUUID();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM rug_runs WHERE started < ?').bind(now - HOUR),
      env.DB.prepare('INSERT INTO rug_runs (id, started) VALUES (?, ?)').bind(run, now),
    ]);
    return json({ run });
  }

  const name = cleanName(body.name);
  if (!name) return fail(400, 'Pick a different name: 2 to 16 letters or numbers.');
  const run = await env.DB.prepare('SELECT started FROM rug_runs WHERE id = ?').bind(String(body.run)).first();
  if (!run) return fail(409, 'This round was already posted or has expired.');
  if (!validScore(body.score, (now - run.started) / 1000)) return fail(422, 'That score does not add up.');
  const used = await env.DB.prepare('DELETE FROM rug_runs WHERE id = ?').bind(String(body.run)).run();
  if (used.meta.changes !== 1) return fail(409, 'This round was already posted.');

  await env.DB.prepare(
    `INSERT INTO rug_scores (name_key, name, score, created) VALUES (?, ?, ?, ?)
     ON CONFLICT (name_key) DO UPDATE SET name = excluded.name, score = excluded.score, created = excluded.created
     WHERE excluded.score > rug_scores.score`
  ).bind(name.toLowerCase(), name, body.score, now).run();
  return json({ scores: await topRugs(env.DB) });
}
