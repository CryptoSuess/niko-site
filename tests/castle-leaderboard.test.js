import { describe, expect, it } from 'vitest';
import { checkRun, cleanName, isAdmin, isSeasonId, seasonId, seasonInfo } from '../functions/_castle.js';
import { GAME_VERSION, VICTORY, WAVES } from '../functions/_castle-rules.js';
import { PRIZES } from '../functions/_castle-prizes.js';

const last = WAVES.length - 1;
const run = (over) => ({ score: WAVES[3].min, waveIndex: 3, won: false, ticks: WAVES[3].seconds * 60 + 600, version: GAME_VERSION, ...over });

describe('Castle Guardian quick run checks', () => {
  it('accepts a plausible run', () => {
    expect(typeof checkRun(run(), 9999)).toBe('object');
    expect(typeof checkRun(run({ score: VICTORY.max, waveIndex: last, won: true, ticks: VICTORY.seconds * 60 + 60 }), 9999)).toBe('object');
  });
  it('rejects impossible scores, old builds and runs faster than the clock', () => {
    expect(typeof checkRun(run({ score: WAVES[3].max + 1 }), 9999)).toBe('string');
    expect(typeof checkRun(run({ version: 'old' }), 9999)).toBe('string');
    expect(typeof checkRun(run({ won: true }), 9999)).toBe('string');
    expect(typeof checkRun(run(), 5)).toBe('string');
    expect(typeof checkRun(run({ ticks: 10 }), 9999)).toBe('string');
    expect(typeof checkRun(run({ score: '500' }), 9999)).toBe('string');
  });
});

describe('Castle Guardian seasons', () => {
  it('runs Monday to Monday in UTC', () => {
    expect(seasonId(Date.parse('2027-01-04T00:00:00Z'))).toBe('2027-01-04');
    expect(seasonId(Date.parse('2027-01-10T23:59:59Z'))).toBe('2027-01-04');
    expect(seasonId(Date.parse('2027-01-11T00:00:00Z'))).toBe('2027-01-11');
    expect(isSeasonId('2027-01-05')).toBe(false);
  });
  it('pays 5,000,000 NIKO from the first prize week on', () => {
    expect(PRIZES.reduce((a, b) => a + b, 0)).toBe(5_000_000);
    expect(seasonInfo('2026-12-28').prizes).toEqual([]);
    expect(seasonInfo('2027-01-04').prizes).toEqual(PRIZES);
  });
});

describe('Castle Guardian names and admin key', () => {
  it('tidies good names and rejects bad ones', () => {
    expect(cleanName('  Wolf   Pack ')).toBe('Wolf Pack');
    for (const name of ['<b>x</b>', 'a', 'Sh1t', null]) expect(cleanName(name)).toBeNull();
  });
  it('only accepts the exact admin key', () => {
    const env = { ADMIN_KEY: 'k'.repeat(32) };
    const req = (auth) => new Request('https://x/', { headers: { authorization: auth } });
    expect(isAdmin(req(`Bearer ${'k'.repeat(32)}`), env)).toBe(true);
    expect(isAdmin(req(`Bearer ${'k'.repeat(31)}x`), env)).toBe(false);
    expect(isAdmin(req(`Bearer ${'k'.repeat(32)}`), {})).toBe(false);
  });
});
