#!/usr/bin/env node
/**
 * Copy the next saga chapter from a private manuscript into chapters/released.json.
 *
 * The manuscript must live outside this repository. This script never writes it
 * into the repo. Each run adds exactly one chapter: the next unreleased one.
 *
 *   npm run release-chapter -- /absolute/path/to/lore.json
 *   npm run release-chapter -- /absolute/path/to/lore.json 2
 *
 * A chapter number is accepted only when it is exactly the next chapter.
 * SAGA_RELEASED_PATH overrides the output file (used by tests).
 */

import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = realpathSync(resolve(fileURLToPath(new URL('..', import.meta.url))));
const defaultReleasedPath = resolve(repoRoot, 'chapters', 'released.json');

function usage() {
  return `Usage: npm run release-chapter -- <path-to-lore.json> [chapterNumber]

The lore file must live outside this repository. The command adds the next
chapter to chapters/released.json. A chapter number is accepted only when it
is exactly the next unreleased chapter.

Do not commit the lore file. Commit chapters/released.json only.`;
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

function isInsideRepo(targetPath) {
  const rel = relative(repoRoot, targetPath);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

function publicMeta(meta) {
  if (!meta || typeof meta.title !== 'string' || meta.title.trim() === '') {
    fail('Lore meta is missing a title.');
  }
  if (typeof meta.subtitle !== 'string' || meta.subtitle.trim() === '') {
    fail('Lore meta is missing a subtitle.');
  }
  if (!Number.isInteger(meta.totalChapters) || meta.totalChapters < 1) {
    fail('Lore meta is missing totalChapters.');
  }
  return {
    title: meta.title.trim(),
    subtitle: meta.subtitle.trim(),
    totalChapters: meta.totalChapters,
  };
}

function publicAct(act) {
  const number = act?.number;
  if (!Number.isInteger(number)) fail('An act is missing a number.');
  if (typeof act.title !== 'string' || act.title.trim() === '') {
    fail(`Act ${number} is missing a title.`);
  }
  if (typeof act.tagline !== 'string' || act.tagline.trim() === '') {
    fail(`Act ${number} is missing a tagline.`);
  }
  if (!Array.isArray(act.chapterRange) || act.chapterRange.length !== 2
    || !Number.isInteger(act.chapterRange[0]) || !Number.isInteger(act.chapterRange[1])) {
    fail(`Act ${number} is missing a chapter range.`);
  }
  return {
    number,
    title: act.title.trim(),
    tagline: act.tagline.trim(),
    chapterRange: [act.chapterRange[0], act.chapterRange[1]],
  };
}

function publicChapter(chapter) {
  const number = chapter?.number;
  if (!Number.isInteger(number) || number < 1) {
    fail('A chapter is missing a positive number.');
  }
  if (!Number.isInteger(chapter.act) || chapter.act < 1) {
    fail(`Chapter ${number} is missing an act.`);
  }
  if (typeof chapter.title !== 'string' || chapter.title.trim() === '') {
    fail(`Chapter ${number} is missing a title.`);
  }
  if (typeof chapter.body !== 'string' || chapter.body.trim() === '') {
    fail(`Chapter ${number} is missing a body.`);
  }
  return {
    number,
    act: chapter.act,
    title: chapter.title.trim(),
    body: chapter.body.replace(/\r\n/g, '\n').trim(),
  };
}

function assertLoreOutsideRepo(loreArg) {
  const resolved = resolve(loreArg);
  if (isInsideRepo(resolved)) {
    fail(`Refusing to read lore from inside the repo (${resolved}). Keep the book file outside the repository and pass that path.`);
  }
  if (!existsSync(resolved)) fail(`Lore file not found: ${resolved}`);
  const real = realpathSync(resolved);
  if (isInsideRepo(real)) {
    fail(`Refusing to read lore from inside the repo (${real}). Keep the book file outside the repository and pass that path.`);
  }
  return real;
}

function readJson(filePath, label) {
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    fail(`Could not parse ${label}. Expected a JSON object.`);
  }
}

function assertCleanPrefix(released) {
  if (!Number.isInteger(released.releasedThrough) || released.releasedThrough < 0) {
    fail('released.json releasedThrough must be an integer count.');
  }
  if (!Array.isArray(released.chapters)) fail('released.json chapters must be an array.');

  const numbers = released.chapters.map((chapter) => {
    if (!Number.isInteger(chapter?.number)) fail('A released chapter is missing a number.');
    if (chapter.number > released.releasedThrough) {
      fail(`Refusing to continue: chapter ${chapter.number} is above releasedThrough ${released.releasedThrough}.`);
    }
    return chapter.number;
  }).sort((a, b) => a - b);

  for (let i = 0; i < numbers.length; i += 1) {
    if (numbers[i] !== i + 1) {
      fail(`Released chapters must be 1..${released.releasedThrough} with no gaps.`);
    }
  }
  if (numbers.length !== released.releasedThrough) {
    fail(`releasedThrough is ${released.releasedThrough} but ${numbers.length} chapter(s) are saved.`);
  }
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('-h') || args.includes('--help')) {
    console.log(usage());
    process.exit(0);
  }
  if (args.length < 1 || args.length > 2) {
    fail(usage());
  }

  let requested = null;
  if (args[1] !== undefined) {
    if (!/^[1-9]\d*$/.test(args[1])) fail('Chapter number must be a positive integer.');
    requested = Number(args[1]);
  }

  const lorePath = assertLoreOutsideRepo(args[0]);
  const lore = readJson(lorePath, 'the lore file');
  if (!Array.isArray(lore.chapters)) fail('Lore file is missing chapters.');
  if (!Array.isArray(lore.acts) || lore.acts.length === 0) fail('Lore file is missing acts.');

  const releasedPath = process.env.SAGA_RELEASED_PATH
    ? resolve(process.env.SAGA_RELEASED_PATH)
    : defaultReleasedPath;

  let released;
  if (existsSync(releasedPath)) {
    released = readJson(releasedPath, releasedPath);
  } else {
    released = {
      meta: null,
      releasedThrough: 0,
      acts: null,
      chapters: [],
    };
  }

  if (!released.meta) released.meta = publicMeta(lore.meta);
  if (!Array.isArray(released.acts) || released.acts.length === 0) {
    released.acts = lore.acts.map(publicAct);
  }
  assertCleanPrefix(released);

  const next = released.releasedThrough + 1;
  if (requested !== null && requested !== next) {
    fail(`Refusing to release chapter ${requested}. The next chapter is ${next}. Chapters release one at a time.`);
  }
  if (next > released.meta.totalChapters) {
    fail(`All ${released.meta.totalChapters} chapters are already released.`);
  }

  const source = lore.chapters.find((chapter) => chapter && chapter.number === next);
  if (!source) fail(`Chapter ${next} was not found in the lore file.`);
  const safe = publicChapter(source);
  if (safe.number !== next) fail(`Refusing to release chapter ${safe.number}. The next chapter is ${next}.`);

  const act = released.acts.find((item) => item.number === safe.act);
  if (!act) fail(`Chapter ${safe.number} references unknown act ${safe.act}.`);
  const [start, end] = act.chapterRange;
  if (safe.number < start || safe.number > end) {
    fail(`Chapter ${safe.number} is outside act ${act.number} (chapters ${start}–${end}).`);
  }

  const chapters = [...released.chapters, safe].sort((a, b) => a.number - b.number);
  const output = {
    meta: released.meta,
    releasedThrough: safe.number,
    acts: released.acts,
    chapters,
  };

  if (output.chapters.length !== output.releasedThrough) {
    fail('Refusing to write: released chapters are not a complete prefix.');
  }
  for (const chapter of output.chapters) {
    if (chapter.number > output.releasedThrough) {
      fail(`Refusing to write chapter ${chapter.number} past releasedThrough ${output.releasedThrough}.`);
    }
  }

  mkdirSync(dirname(releasedPath), { recursive: true });
  writeFileSync(releasedPath, `${JSON.stringify(output, null, 2)}\n`);
  console.log(`Released chapter ${safe.number}: ${safe.title}`);
  console.log(`Updated ${releasedPath} (releasedThrough: ${output.releasedThrough}).`);
  console.log('Commit chapters/released.json only. Do not commit the lore file.');
}

main();
