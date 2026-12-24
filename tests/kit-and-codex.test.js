/**
 * Community kit page, sitemap, and the public Lore Codex.
 * Codex entries that are not sealed must not unlock ahead of released.json.
 * Sealed cards stay generic until a chapter is actually released.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { JSDOM } from 'jsdom';

const siteDir = resolve(import.meta.dirname, '..');

function read(name) {
  return readFileSync(resolve(siteDir, name), 'utf8');
}

function dom(name) {
  return new JSDOM(read(name)).window.document;
}

const released = JSON.parse(read('chapters/released.json'));
const codex = JSON.parse(read('chapters/codex.json'));
const kit = dom('kit.html');
const index = dom('index.html');
const saga = dom('saga.html');

describe('meme and PFP kit page', () => {
  it('is a real page with canonical and social tags for /kit', () => {
    expect(kit.querySelector('link[rel="canonical"]')?.getAttribute('href'))
      .toBe('https://thewolfofbase.xyz/kit');
    expect(kit.querySelector('meta[property="og:url"]')?.getAttribute('content'))
      .toBe('https://thewolfofbase.xyz/kit');
    expect(kit.querySelector('meta[property="og:title"]')?.getAttribute('content'))
      .toMatch(/NIKO/);
    expect(kit.querySelector('meta[name="description"]')?.getAttribute('content')).toBeTruthy();
    expect(kit.querySelector('title')?.textContent).toMatch(/NIKO/);
  });

  it('offers the frame generator, badges, crop controls, and a 1024 PNG download', () => {
    const canvas = kit.querySelector('#pfp-canvas');
    expect(canvas?.getAttribute('width')).toBe('1024');
    expect(canvas?.getAttribute('height')).toBe('1024');
    expect(kit.querySelector('#use-mascot')?.textContent).toMatch(/Niko Mascot/);
    expect(kit.querySelector('#photo')?.getAttribute('type')).toBe('file');
    expect(kit.querySelector('#pfp-download')?.textContent).toMatch(/1024/);

    const frames = Array.from(kit.querySelectorAll('input[name="frame"]')).map((input) => input.parentElement.textContent.trim());
    expect(frames).toEqual([
      'Base Blue Halo',
      'Diamond Paws Ring',
      'Alpha Gold Crest',
      'Neon Guardian Frame',
      'Minimal Wolf Corner Badge',
    ]);

    const badges = Array.from(kit.querySelectorAll('input[name="badge"]')).map((input) => input.parentElement.textContent.trim());
    expect(badges).toEqual(['None', '$NIKO', 'DIAMOND PAWS', 'WOLF PACK', 'GUARDIAN OF BASE']);
    expect(kit.querySelector('#zoom')).toBeTruthy();
    expect(kit.querySelector('#pan-x')).toBeTruthy();
    expect(kit.querySelector('#pan-y')).toBeTruthy();
    expect(kit.querySelector('#shape-square')).toBeTruthy();
    expect(kit.querySelector('#shape-circle')).toBeTruthy();
  });

  it('ships local mascot downloads, banners, meme templates, and stylesheet colors', () => {
    const downloads = Array.from(kit.querySelectorAll('a[download]')).map((link) => link.getAttribute('href'));
    expect(downloads).toEqual(expect.arrayContaining([
      '/assets/coin.png',
      '/assets/logo.png',
      '/assets/niko-wolf.svg',
    ]));

    const banners = kit.querySelectorAll('canvas[data-banner]');
    expect(banners.length).toBeGreaterThanOrEqual(2);
    expect(banners.length).toBeLessThanOrEqual(3);
    banners.forEach((canvas) => {
      expect(canvas.getAttribute('width')).toBe('1500');
      expect(canvas.getAttribute('height')).toBe('500');
    });

    const templates = kit.querySelectorAll('.meme-template');
    expect(templates.length).toBeGreaterThanOrEqual(3);
    expect(templates.length).toBeLessThanOrEqual(4);

    const css = read('styles.css');
    const swatches = Array.from(kit.querySelectorAll('.swatch code')).map((node) => node.textContent.trim());
    expect(swatches.length).toBeGreaterThanOrEqual(6);
    swatches.forEach((hex) => {
      expect(css.toLowerCase()).toContain(hex.toLowerCase());
    });
    expect(kit.querySelector('#contractDisplay')?.textContent.trim())
      .toBe('0x422273666d77f504e30e2573c063c7c50cce8453');
  });

  it('draws only local art so the export canvas stays untainted', () => {
    const source = read('kit.js');
    expect(source).toContain("const MASCOT_SRC = '/assets/coin.png'");
    expect(source).toContain("const LOGO_SRC = '/assets/logo.png'");
    expect(source).toContain('toBlob');
    expect(source).toContain('1024');
    expect(source).not.toMatch(/https?:\/\/\S+\.(?:png|jpe?g|webp|gif|svg)/i);
  });

  it('is linked from the home page and listed in the sitemap', () => {
    const homeLinks = Array.from(index.querySelectorAll('a')).map((link) => link.getAttribute('href'));
    expect(homeLinks).toContain('/kit.html');
    expect(index.querySelector('nav.links a[href="/kit.html"]')).toBeTruthy();
    expect(read('sitemap.xml')).toContain('https://thewolfofbase.xyz/kit');
    expect(kit.querySelector('nav.links a[aria-current="page"]')?.getAttribute('href')).toBe('/kit.html');
  });
});

describe('lore codex spoiler safety', () => {
  const entries = codex.entries;

  it('has no unlocked entry ahead of releasedThrough', () => {
    expect(Array.isArray(entries)).toBe(true);
    const unlocked = entries.filter((entry) => entry.sealed !== true);
    expect(unlocked.length).toBeGreaterThanOrEqual(4);
    expect(unlocked.length).toBeLessThanOrEqual(20);
    for (const entry of unlocked) {
      expect(entry.sealed).toBe(false);
      expect(entry.unlockChapter).toBeLessThanOrEqual(released.releasedThrough);
      expect(['Characters', 'Factions', 'Locations', 'Artifacts']).toContain(entry.category);
      expect(entry.title.trim().length).toBeGreaterThan(0);
      expect(entry.summary.trim().length).toBeGreaterThan(40);
    }
  });

  it('keeps sealed cards generic and ahead of the released book', () => {
    const sealed = entries.filter((entry) => entry.sealed === true);
    expect(sealed.length).toBeGreaterThanOrEqual(3);
    expect(sealed.length).toBeLessThanOrEqual(4);
    const allowed = ['category', 'id', 'sealed', 'teaser', 'unlockChapter'];
    for (const entry of sealed) {
      expect(entry.unlockChapter).toBeGreaterThan(released.releasedThrough);
      expect(Object.keys(entry).sort()).toEqual(allowed);
      expect(entry.category).toBe('Classified');
      expect(entry.teaser).toMatch(/^Unlocks when the Alpha drops .+\.$/);
      expect(entry.teaser).not.toMatch(/title|character|plot/i);
    }
  });

  it('does not hide later act titles or chapter prose inside sealed cards', () => {
    const sealedBlob = JSON.stringify(entries.filter((entry) => entry.sealed === true));
    for (const act of released.acts) {
      expect(sealedBlob).not.toContain(act.title);
    }
    const body = released.chapters.map((chapter) => chapter.body.replace(/\s+/g, ' ')).join(' ');
    for (let index = 0; index < body.length - 40; index += 17) {
      expect(sealedBlob.includes(body.slice(index, index + 40))).toBe(false);
    }
    for (const act of released.acts.slice(1)) {
      expect(JSON.stringify(entries)).not.toContain(act.title);
    }
  });

  it('renders from releasedThrough and documents how the next chapter adds entries', () => {
    const sagaJs = read('saga.js');
    expect(sagaJs).toContain("fetch('/chapters/codex.json')");
    expect(sagaJs).toContain('Unlocked · More Sealed');
    expect(sagaJs).toContain('unlockChapter <= through');
    expect(sagaJs).toContain('When a future chapter is released');
    expect(saga.querySelector('#codex')).toBeTruthy();
    expect(saga.querySelector('#codex-progress')).toBeTruthy();
    const tabs = Array.from(saga.querySelectorAll('.codex-tabs [role="tab"]')).map((tab) => tab.textContent.trim());
    expect(tabs).toEqual(['All', 'Characters', 'Factions', 'Locations', 'Artifacts']);
  });

  it('points the chapter alert at the official X, Telegram, and Discord links from the home page', () => {
    const indexHtml = read('index.html');
    const alert = saga.querySelector('#drop-alert-template');
    expect(alert).toBeTruthy();
    expect(alert.innerHTML).toContain('Want the alert when Chapter');
    const links = Array.from(alert.content.querySelectorAll('a'));
    const hrefs = links.map((link) => link.getAttribute('href'));
    expect(hrefs).toEqual([
      'https://x.com/NikoToken',
      'https://t.me/NikoTokenOfficial',
      'https://discord.gg/z5SnBqvSRt',
    ]);
    expect(links.map((link) => link.textContent.trim())).toEqual(['Follow on X', 'Telegram', 'Discord']);
    hrefs.forEach((href) => {
      expect(indexHtml).toContain(href);
    });
    expect(index.querySelector('#discordLink')?.getAttribute('href')).toBe('https://discord.gg/z5SnBqvSRt');
    expect(index.querySelector('#links .links-grid')?.querySelectorAll('.linkcard')).toHaveLength(9);
  });
});
