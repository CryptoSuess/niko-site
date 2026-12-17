// Shared pieces of the NIKO: Castle Guardian leaderboard (see README, "The Game").
import { VICTORY, WAVES } from './_castle-rules.js';

export const RUN_HOURS = 12;
const BOARD_SIZE = 50;

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export const fail = (status, error) => json({ error }, status);

export async function ensureTables(db) {
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS castle_runs (id TEXT PRIMARY KEY, started INTEGER NOT NULL)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS castle_scores (
      name_key TEXT PRIMARY KEY, name TEXT NOT NULL, score INTEGER NOT NULL,
      castle TEXT NOT NULL, wave INTEGER NOT NULL, won INTEGER NOT NULL, created INTEGER NOT NULL)`),
    db.prepare('CREATE INDEX IF NOT EXISTS castle_scores_by_score ON castle_scores (score DESC, created)'),
  ]);
}

export async function topScores(db) {
  const { results } = await db
    .prepare('SELECT name, score, castle, wave, won FROM castle_scores ORDER BY score DESC, created LIMIT ?')
    .bind(BOARD_SIZE)
    .all();
  return results.map((row) => ({ ...row, won: row.won === 1 }));
}

const BLOCKED = ['fuck', 'shit', 'cunt', 'bitch', 'nigg', 'fagg', 'rape', 'nazi', 'hitler', 'porn'];
const LOOKALIKES = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' };

/** Returns a tidy display name, or null if it is not allowed. */
export function cleanName(value) {
  if (typeof value !== 'string') return null;
  const name = value.trim().replace(/\s+/g, ' ');
  if (!/^[\p{L}\p{N} _.-]{2,16}$/u.test(name) || !/[\p{L}\p{N}]/u.test(name)) return null;
  const plain = name.toLowerCase().replace(/[013457]/g, (c) => LOOKALIKES[c]).replace(/[ _.-]/g, '');
  return BLOCKED.some((word) => plain.includes(word)) ? null : name;
}

/** Checks a score against what the game can actually produce. Returns the wave it ended on, or null. */
export function checkScore({ score, waveIndex, won }, secondsPlayed) {
  if (!Number.isInteger(score) || !Number.isInteger(waveIndex) || typeof won !== 'boolean') return null;
  const ended = WAVES[waveIndex];
  if (!ended || (won && waveIndex !== WAVES.length - 1)) return null;
  const limit = won ? VICTORY : ended;
  if (score < limit.min || score > limit.max || secondsPlayed < limit.seconds * 0.95) return null;
  return ended;
}
