/**
 * The Howl page. Until a bot launches, the page has to say so,
 * and it must never ask a visitor for a wallet, a key, or a payment.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { JSDOM } from 'jsdom';

const siteDir = resolve(import.meta.dirname, '..');
const read = (name) => readFileSync(resolve(siteDir, name), 'utf8');
const dom = (name) => new JSDOM(read(name)).window.document;
const howl = dom('howl.html');
const index = dom('index.html');
const text = howl.body.textContent.replace(/\s+/g, ' ');

describe('the Howl page', () => {
  it('has canonical tags, a sitemap entry, and links from the home page', () => {
    expect(howl.querySelector('link[rel="canonical"]').getAttribute('href')).toBe('https://thewolfofbase.xyz/howl');
    expect(read('sitemap.xml')).toContain('https://thewolfofbase.xyz/howl');
    expect(index.querySelector('nav.links a[href="/howl.html"]')).toBeTruthy();
    expect(index.querySelector('#howl a[href="/howl.html"]')).toBeTruthy();
    expect(index.querySelector('#projects a[href="/howl.html"]')).toBeTruthy();
  });

  it('says it is not live and labels the sample alarm', () => {
    expect(text).toContain('Not protecting wallets yet');
    expect(text).toContain('There is no Howl bot yet');
    expect(howl.querySelector('.siren figcaption').textContent).toMatch(/made up/);
  });

  it('collects nothing from visitors', () => {
    expect(howl.querySelectorAll('form, input, textarea').length).toBe(0);
    expect(read('howl.js')).not.toMatch(/fetch\(|ethereum|localStorage/);
  });

  it('has a target for every in-page link', () => {
    howl.querySelectorAll('a[href^="#"]').forEach((link) => {
      expect(howl.querySelector(link.getAttribute('href')), link.getAttribute('href')).toBeTruthy();
    });
  });
});
