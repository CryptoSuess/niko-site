import { describe, expect, it } from 'vitest';
import { checkScore, cleanName } from '../functions/_castle.js';
import { VICTORY, WAVES } from '../functions/_castle-rules.js';

const last = WAVES.length - 1;

describe('Castle Guardian score checks', () => {
  it('accepts scores at both ends of every wave range', () => {
    WAVES.forEach((wave, waveIndex) => {
      for (const score of [wave.min, wave.max]) {
        expect(checkScore({ score, waveIndex, won: false }, wave.seconds + 1)).toBe(wave);
      }
    });
    expect(checkScore({ score: VICTORY.max, waveIndex: last, won: true }, VICTORY.seconds)).toBe(WAVES[last]);
  });

  it('rejects scores that are too high, too low or too fast', () => {
    expect(checkScore({ score: VICTORY.max + 1, waveIndex: last, won: true }, 9999)).toBeNull();
    expect(checkScore({ score: WAVES[3].min - 1, waveIndex: 3, won: false }, 9999)).toBeNull();
    expect(checkScore({ score: VICTORY.min, waveIndex: last, won: true }, 30)).toBeNull();
    expect(checkScore({ score: VICTORY.min, waveIndex: 0, won: true }, 9999)).toBeNull();
    expect(checkScore({ score: '500', waveIndex: 0, won: false }, 9999)).toBeNull();
    expect(checkScore({ score: 10, waveIndex: 99, won: false }, 9999)).toBeNull();
  });
});

describe('Castle Guardian names', () => {
  it('tidies good names', () => {
    expect(cleanName('  Wolf   Pack ')).toBe('Wolf Pack');
    expect(cleanName('狼王')).toBe('狼王');
  });
  it('rejects markup, junk and swearing', () => {
    for (const name of ['<b>x</b>', 'a', '...', 'x'.repeat(17), 'Sh1t', 'f.u.c.k', null, 5]) expect(cleanName(name)).toBeNull();
  });
});
