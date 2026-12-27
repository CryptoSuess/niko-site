// Shared pieces of Niko World's server side: the Rug Blaster board and who is in the world.
// Uses the same D1 binding (DB) as the Castle Guardian leaderboard.
export const ROUND_SECONDS = 60;
export const MAX_SCORE = 6000; // above what one round can produce
export const SEEN_MS = 12_000;
export const MAX_ONLINE = 200;

export async function ensureWorldTables(db) {
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS rug_runs (id TEXT PRIMARY KEY, started INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS rug_scores (name_key TEXT PRIMARY KEY, name TEXT NOT NULL, score INTEGER NOT NULL, created INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS world_wolves (id TEXT PRIMARY KEY, x REAL NOT NULL, z REAL NOT NULL, ry REAL NOT NULL, look INTEGER NOT NULL, howl INTEGER NOT NULL, seen INTEGER NOT NULL)'),
  ]);
}

export async function topRugs(db) {
  const { results } = await db.prepare('SELECT name, score FROM rug_scores ORDER BY score DESC, created LIMIT 10').all();
  return results;
}

export const validScore = (score, secondsPlayed) =>
  Number.isInteger(score) && score > 0 && score <= MAX_SCORE && score % 10 === 0 && secondsPlayed >= ROUND_SECONDS * 0.95;

/** A player's position as sent by the page, or null if it is not believable. No names, no free text. */
export function cleanWolf(body) {
  if (!body || typeof body.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(body.id)) return null;
  const { id, x, z, ry, look, howl } = body;
  if (![x, z, ry].every(Number.isFinite) || Math.hypot(x, z) > 90) return null;
  if (!Number.isInteger(look) || look < 0 || look > 5) return null;
  return { id, x, z, ry, look, howl: howl ? 1 : 0 };
}
