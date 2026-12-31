# NIKO — The Wolf of Base

Static site for [$NIKO](https://thewolfofbase.xyz). HTML, CSS, and JS live at the repo root. Cloudflare Pages deploys `main` to production and every other branch as a preview. There is no site build.

`npm test` runs the Vitest checks in `tests/`.

## The Saga

`saga.html` (served at `/saga`) publishes **NIKO: THE WOLF OF BASE — The Origin of Diamond Paws** one chapter at a time.

- Public book data lives in `chapters/released.json`: the title, subtitle, five acts, and released chapters only.
- The page renders those chapters, with previous/next links and a `#chapter-N` link for each one.
- Every chapter that is not released yet is a sealed placeholder. Its title and text are not in this repo.
- The full manuscript stays on disk outside the repository. Do not commit it. `*lore*.json` is gitignored, and `npm test` fails if a lore file is added or if `chapters/released.json` contains a chapter number above `releasedThrough`.

### Release the next chapter

From the repo root, point the script at the private manuscript. The path has to be outside the repo. The script copies exactly one chapter — the next unreleased one — into `chapters/released.json`.

```bash
npm run release-chapter -- /absolute/path/to/lore.json
```

To name the chapter, pass its number. It must be exactly one past the current `releasedThrough`:

```bash
npm run release-chapter -- /absolute/path/to/lore.json 2
```

Check the diff, commit `chapters/released.json`, and push. Do not commit the lore file.

```bash
git diff chapters/released.json
git add chapters/released.json
git commit -m "Release saga chapter 2"
git push
```

## The Game

`/play/` is NIKO: Castle Guardian, with a weekly NIKO prize board. The files in `play/`, `functions/_castle-rules.js` and `functions/_wallet.js` are built by the game project (`npm run export-site -- /path/to/niko-site`); don't edit them by hand. Prize amounts and the first prize week are in `functions/_castle-prizes.js`.

**How it works.** Players sign in with their wallet (a free Sign-In with Ethereum message), play a run on a seed the server hands out, and enter it. Every run records its inputs. Weeks run Monday to Monday, UTC. The site does quick checks on each entry; the full check, replaying each top run and comparing the score, is done by the payout script in the game project before anything is paid.

**Set up, once, in Cloudflare (Workers & Pages → `niko` → Settings):**

1. Bindings: add a D1 database binding named `DB` (Storage & Databases → D1 → create one, for example `niko-castle`). Production, and Preview if you want to test branches.
2. Variables and Secrets: add a **secret** named `ADMIN_KEY`, a long random value (at least 24 characters). Keep it to yourself: it lets the payout script read replays and publish results.
3. Redeploy. Tables are created on first use.

**Every Monday:** in the game project, set `ADMIN_KEY` and run `npm run payouts`. It writes `payouts/<week>.csv` (wallet, amount) and lists any runs it removed. Send the NIKO yourself, then run `npm run payouts -- --publish --tx <transaction hash>` so the board shows the checked winners and links the payment.

**Don't change gameplay mid-week.** A run can only be replayed by the exact game code that played it, and the site refuses runs from older builds. Ship balance changes between weeks.

To remove a player by hand, run this in the D1 console: `DELETE FROM castle_entries WHERE address = '0x...';`
