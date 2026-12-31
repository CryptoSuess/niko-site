// Shared pieces of the NIKO: Castle Guardian leaderboard (see README, "The Game").
import { GAME_VERSION, VICTORY, WAVES } from './_castle-rules.js';
import { FIRST_PRIZE_SEASON, PRIZES } from './_castle-prizes.js';

export const RUN_HOURS = 12;
export const SESSION_DAYS = 14;
export const BOARD_SIZE = 100;
const DAY = 86_400_000;

export const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

export const fail = (status, error) => json({ error }, status);

export async function ensureTables(db) {
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS castle_nonces (nonce TEXT PRIMARY KEY, created INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS castle_sessions (id TEXT PRIMARY KEY, address TEXT NOT NULL, created INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS castle_players (address TEXT PRIMARY KEY, name TEXT)'),
    db.prepare('CREATE TABLE IF NOT EXISTS castle_tickets (id TEXT PRIMARY KEY, seed INTEGER NOT NULL, started INTEGER NOT NULL)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS castle_entries (
      season TEXT NOT NULL, address TEXT NOT NULL, score INTEGER NOT NULL, castle TEXT NOT NULL, wave INTEGER NOT NULL,
      won INTEGER NOT NULL, ticks INTEGER NOT NULL, seed INTEGER NOT NULL, replay TEXT NOT NULL, version TEXT NOT NULL,
      created INTEGER NOT NULL, PRIMARY KEY (season, address))`),
    db.prepare('CREATE INDEX IF NOT EXISTS castle_entries_rank ON castle_entries (season, score DESC, created)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS castle_results (
      season TEXT PRIMARY KEY, winners TEXT NOT NULL, disqualified TEXT NOT NULL, tx TEXT, finalized INTEGER NOT NULL)`),
  ]);
}

// ---- seasons -------------------------------------------------------------------------

/** Start of the Monday-to-Monday UTC week that contains `ms`. */
export function seasonStart(ms) {
  const day = new Date(ms);
  day.setUTCHours(0, 0, 0, 0);
  const sinceMonday = (day.getUTCDay() + 6) % 7;
  return day.getTime() - sinceMonday * DAY;
}

export const seasonId = (ms) => new Date(seasonStart(ms)).toISOString().slice(0, 10);

export function seasonInfo(id) {
  const start = Date.parse(`${id}T00:00:00Z`);
  const prized = id >= FIRST_PRIZE_SEASON;
  return {
    id,
    start: new Date(start).toISOString(),
    end: new Date(start + 7 * DAY).toISOString(),
    prizes: prized ? PRIZES : [],
    firstPrizeSeason: FIRST_PRIZE_SEASON,
  };
}

export const isSeasonId = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && seasonId(Date.parse(`${value}T00:00:00Z`)) === value;

// ---- players ---------------------------------------------------------------------------

export async function sessionAddress(request, db) {
  const id = /(?:^|;\s*)castle_session=([\w-]+)/.exec(request.headers.get('cookie') ?? '')?.[1];
  if (!id) return null;
  const row = await db.prepare('SELECT address, created FROM castle_sessions WHERE id = ?').bind(id).first();
  if (!row || row.created < Date.now() - SESSION_DAYS * DAY) return null;
  return row.address;
}

export const sessionCookie = (id, maxAge) =>
  `castle_session=${id}; Path=/api/castle; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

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

// ---- checking a run ----------------------------------------------------------------------

/**
 * Quick checks the site can afford on every submission. The full check, replaying the run,
 * happens in the weekly payout script. Returns the wave it ended on, or an error message.
 */
export function checkRun({ score, waveIndex, won, ticks, version }, secondsPlayed) {
  if (version !== GAME_VERSION) return 'This page is out of date. Refresh and play again.';
  if (![score, waveIndex, ticks].every(Number.isInteger) || typeof won !== 'boolean') return 'That run could not be read.';
  const ended = WAVES[waveIndex];
  if (!ended || (won && waveIndex !== WAVES.length - 1)) return 'That run does not add up.';
  const limit = won ? VICTORY : ended;
  if (score < limit.min || score > limit.max) return 'That score does not add up.';
  // Every tick is 1/60 s of play, and the run cannot have been played faster than the clock
  if (ticks < limit.seconds * 60 * 0.95 || ticks / 60 > secondsPlayed + 5) return 'That run does not add up.';
  return ended;
}

/** Unpacks a submitted replay: base64 of deflated JSON. */
export async function readReplay(text) {
  if (typeof text !== 'string' || text.length > 600_000) return null;
  try {
    const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const replay = JSON.parse(await new Response(stream).text());
    if (!Number.isInteger(replay.seed) || !Number.isInteger(replay.ticks) || !Array.isArray(replay.inputs) || !Array.isArray(replay.upgrades)) return null;
    return replay;
  } catch {
    return null;
  }
}

/** Requests to admin routes carry ADMIN_KEY, set as a secret in Cloudflare. */
export function isAdmin(request, env) {
  const key = env.ADMIN_KEY;
  const sent = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!key || key.length < 24 || sent.length !== key.length) return false;
  let diff = 0;
  for (let i = 0; i < key.length; i += 1) diff |= key.charCodeAt(i) ^ sent.charCodeAt(i);
  return diff === 0;
}

export const shortAddress = (address) => `${address.slice(0, 6)}…${address.slice(-4)}`;

/** The board for one season, best run per wallet. */
export async function board(db, id) {
  const info = seasonInfo(id);
  const result = await db.prepare('SELECT winners, disqualified, tx FROM castle_results WHERE season = ?').bind(id).first();
  const out = new Set(result ? JSON.parse(result.disqualified).map((d) => d.address.toLowerCase()) : []);
  const { results } = await db
    .prepare(
      `SELECT e.address, p.name, e.score, e.castle, e.wave, e.won FROM castle_entries e
       LEFT JOIN castle_players p ON p.address = e.address
       WHERE e.season = ? ORDER BY e.score DESC, e.created LIMIT ?`
    )
    .bind(id, BOARD_SIZE + out.size)
    .all();
  const rows = results
    .filter((row) => !out.has(row.address.toLowerCase()))
    .slice(0, BOARD_SIZE)
    .map((row, index) => ({
      rank: index + 1,
      address: row.address,
      name: row.name ?? null,
      score: row.score,
      castle: row.castle,
      wave: row.wave,
      won: row.won === 1,
      prize: info.prizes[index] ?? 0,
    }));
  return {
    season: info,
    finalized: result ? { winners: JSON.parse(result.winners), tx: result.tx ?? null } : null,
    entries: rows,
  };
}
