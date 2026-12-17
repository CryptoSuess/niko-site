/**
 * Released saga data may only contain chapters up to the declared count.
 * The private manuscript stays outside the repo; the release script copies
 * one next chapter at a time into chapters/released.json.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const siteDir = resolve(import.meta.dirname, '..');
const releasedPath = resolve(siteDir, 'chapters/released.json');
const releaseScript = resolve(siteDir, 'scripts/release-chapter.mjs');
const released = JSON.parse(readFileSync(releasedPath, 'utf8'));

function walk(dir, found = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, found);
    else if (/lore/i.test(name) && name.endsWith('.json')) found.push(path);
  }
  return found;
}

describe('released saga chapters', () => {
  it('does not contain a chapter number above the declared released count', () => {
    const declared = released.releasedThrough;
    expect(Number.isInteger(declared)).toBe(true);
    expect(Array.isArray(released.chapters)).toBe(true);

    for (const chapter of released.chapters) {
      expect(chapter.number).toBeLessThanOrEqual(declared);
    }

    expect(released.chapters.map((chapter) => chapter.number))
      .toEqual(Array.from({ length: declared }, (_, index) => index + 1));
  });

  it('does not commit a lore manuscript', () => {
    expect(walk(siteDir)).toEqual([]);
    expect(released.note).toBeUndefined();
    for (const act of released.acts) {
      expect(act.unlock).toBeUndefined();
    }
  });
});

describe('release-chapter script', () => {
  function loreFile(dir) {
    const path = join(dir, 'lore.json');
    writeFileSync(path, JSON.stringify({
      meta: {
        title: 'Example Book',
        subtitle: 'A subtitle',
        totalChapters: 3,
        note: 'PRIVATE_GATE_NOTE',
      },
      acts: [
        {
          number: 1,
          title: 'Act One',
          tagline: 'A public tagline',
          chapterRange: [1, 3],
          unlock: { type: 'members', value: 9999 },
        },
      ],
      chapters: [
        { number: 1, act: 1, title: 'Opened', body: 'The first page.' },
        { number: 2, act: 1, title: 'Second', body: 'The second page.' },
        { number: 3, act: 1, title: 'UNRELEASED_CHAPTER_THREE', body: 'UNRELEASED_BODY_SENTINEL' },
      ],
    }));
    return path;
  }

  function run(dir, outPath, args) {
    return execFileSync(process.execPath, [releaseScript, ...args], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, SAGA_RELEASED_PATH: outPath },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  }

  it('adds only the next chapter from a lore file outside the repo', () => {
    const dir = mkdtempSync(join(tmpdir(), 'saga-release-'));
    const outPath = join(dir, 'released.json');
    const lorePath = loreFile(dir);

    try {
      const first = run(dir, outPath, [lorePath]);
      expect(first).toMatch(/Released chapter 1: Opened/);

      let saved = JSON.parse(readFileSync(outPath, 'utf8'));
      expect(saved.releasedThrough).toBe(1);
      expect(saved.chapters.map((chapter) => chapter.number)).toEqual([1]);
      expect(JSON.stringify(saved)).not.toContain('UNRELEASED');
      expect(JSON.stringify(saved)).not.toContain('PRIVATE_GATE_NOTE');
      expect(JSON.stringify(saved)).not.toContain('second page');
      expect(saved.acts[0].unlock).toBeUndefined();
      expect(saved.note).toBeUndefined();

      expect(() => run(dir, outPath, [lorePath, '3'])).toThrow();
      saved = JSON.parse(readFileSync(outPath, 'utf8'));
      expect(saved.releasedThrough).toBe(1);
      expect(saved.chapters).toHaveLength(1);

      run(dir, outPath, [lorePath, '2']);
      saved = JSON.parse(readFileSync(outPath, 'utf8'));
      expect(saved.releasedThrough).toBe(2);
      expect(saved.chapters.map((chapter) => chapter.title)).toEqual(['Opened', 'Second']);
      expect(JSON.stringify(saved)).not.toContain('UNRELEASED');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('refuses a lore path inside the repository', () => {
    const inside = resolve(siteDir, 'lore.json');
    let stderr = '';
    try {
      execFileSync(process.execPath, [releaseScript, inside], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      throw new Error('expected the script to refuse an in-repo lore path');
    } catch (err) {
      if (String(err.message).startsWith('expected the script')) throw err;
      stderr = err.stderr?.toString() ?? '';
      expect(err.status).toBe(1);
    }
    expect(stderr).toMatch(/outside the repo/i);
  });
});
