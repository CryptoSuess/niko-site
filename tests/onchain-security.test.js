import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { JSDOM } from 'jsdom';

const siteDir = resolve(import.meta.dirname, '..');
const html = readFileSync(resolve(siteDir, 'index.html'), 'utf-8');
const dom = new JSDOM(html);
const { document, Node } = dom.window;

const PROOFS = [
  {
    label: 'BaseScan contract',
    href: 'https://basescan.org/token/0x422273666d77f504e30e2573c063c7c50cce8453',
  },
  {
    label: 'GoPlus lock proof',
    href: 'https://lock.gopluslabs.io/legacy/lock/detail/v3/8453/2609',
  },
  {
    label: 'UNCX vesting',
    href: 'https://basescan.org/address/0xa82685520c463a752d5319e6616e4e5fd0215e33',
  },
  {
    label: 'burn address',
    href: 'https://basescan.org/token/0x422273666d77f504e30e2573c063c7c50cce8453?a=0x000000000000000000000000000000000000dEaD',
  },
  {
    label: 'GoPlus Security',
    href: 'https://gopluslabs.io/token-security/8453/0x422273666d77f504e30e2573c063c7c50cce8453',
  },
  {
    label: 'Honeypot.is',
    href: 'https://honeypot.is/base?address=0x422273666d77f504e30e2573c063c7c50cce8453',
  },
  {
    label: 'Live Utility Hub',
    href: 'https://nikospire.com',
  },
  {
    label: 'Official X',
    href: 'https://x.com/NikoToken',
  },
  {
    label: 'Official Telegram',
    href: 'https://t.me/NikoTokenOfficial',
  },
  {
    label: 'Official Discord',
    href: 'https://discord.gg/z5SnBqvSRt',
  },
];

const ORACLE_SHA256 = {
  'oracle/oracle-widget.js': '14a757e48ac8fb18e071b29d69868e1a5678bf7e906290eacee825dee9a51c72',
  'oracle/oracle-widget.css': 'b4592f096a0819ea2cec7851ff8743b7f4ae3339798fabf48396724a61269c9b',
  'oracle/oracle-snapshot.json': 'edd6d5712ebfa4a1d16e1d503f2f0dd825194ccde4e6fe4b6129acf14fe75484',
};

describe('On-chain transparency and security', () => {
  const section = document.querySelector('#security');

  it('sits immediately after the token section', () => {
    const token = document.querySelector('#token');
    expect(token).not.toBeNull();
    expect(section).not.toBeNull();
    expect(section.compareDocumentPosition(token) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(section.querySelector('h2').textContent).toBe('On-Chain Transparency & Security');
  });

  it('states the verified contract, lock, vesting, and burn facts', () => {
    const text = section.textContent.replace(/\s+/g, ' ');
    expect(text).toContain('0x422273666d77f504e30e2573c063c7c50cce8453');
    expect(text).toContain('Base, Chain ID 8453');
    expect(text).toContain('ownership renounced (0x0000...0000)');
    expect(text).toContain('0% buy/sell/transfer tax');
    expect(text).toContain('no mint, blacklist, pause, or proxy functions');
    expect(text).toContain('99.94% of the Uniswap V3 NIKO/WETH LP');
    expect(text).toContain('0xa800f8f40afe96c15eab496c7194f84cae486990');
    expect(text).toContain('9999-01-01');
    expect(text).toContain('GoPlus SafeToken Locker');
    expect(text).toContain('0xa82685520c463a752d5319e6616e4e5fd0215e33');
    expect(text).toContain('~25.5% of supply permanently burned (0x...dEaD)');
    expect(text).toContain('0x000000000000000000000000000000000000dEaD');
    expect(text).toContain('@NikoToken');
  });

  it('gives every proof a new-tab link with noopener and noreferrer', () => {
    for (const proof of PROOFS) {
      const link = section.querySelector(`a[href="${proof.href}"]`);
      expect(link, proof.label).not.toBeNull();
      expect(link.getAttribute('target'), proof.label).toBe('_blank');
      const rel = link.getAttribute('rel') || '';
      expect(rel, proof.label).toContain('noopener');
      expect(rel, proof.label).toContain('noreferrer');
    }
  });

  it('copies each address with the existing copy-button pattern', () => {
    const copies = [
      ['#securityContract', '0x422273666d77f504e30e2573c063c7c50cce8453'],
      ['#securityLp', '0xa800f8f40afe96c15eab496c7194f84cae486990'],
      ['#securityVesting', '0xa82685520c463a752d5319e6616e4e5fd0215e33'],
      ['#securityBurn', '0x000000000000000000000000000000000000dEaD'],
    ];
    for (const [selector, address] of copies) {
      const button = section.querySelector(`.copy[data-copy="${selector}"]`);
      expect(button, selector).not.toBeNull();
      expect(section.querySelector(selector).textContent.trim()).toBe(address);
    }
  });

  it('leaves the oracle widget files unchanged', () => {
    for (const [file, expected] of Object.entries(ORACLE_SHA256)) {
      const bytes = readFileSync(resolve(siteDir, file));
      const hash = createHash('sha256').update(bytes).digest('hex');
      expect(hash, file).toBe(expected);
    }
  });
});
