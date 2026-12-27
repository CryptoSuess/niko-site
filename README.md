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

## Niko World

`/world/` is a 3D world that runs in a browser, on a phone and in VR (WebXR). It is plain JavaScript with no build step; three.js is kept in `world/lib/`. Developer notes, including how to add a gate to another world, are in `world/README.md`.

It reads `chapters/released.json`, so the Saga stones update when a chapter is released, and it shows the Castle Guardian top scores when the leaderboard is on. The token facts on the Vault signs are written in `world/scene.js`; update them there if they change on the home page.

## The Game

`/play/` is NIKO: Castle Guardian. Those files are a build: the source is a separate project, and `npm run export-site -- /path/to/niko-site` there refreshes both `play/` and `functions/_castle-rules.js`. Don't edit either by hand.

The leaderboard runs on Pages Functions in `functions/api/castle/` with a D1 database. To switch it on, once:

1. Cloudflare dashboard → Storage & Databases → D1 → create a database, for example `niko-castle`.
2. Workers & Pages → the `niko` project → Settings → Bindings → add a D1 database binding named `DB` that points to it. Add it for Production, and for Preview too if you want to test branches.
3. Redeploy. Tables are created on first use. Until then the game works and just hides the leaderboard.

The server only accepts a score that came from a run it started, that took long enough, and that falls inside what the game can produce for that wave. That stops casual faking, not a determined cheater, so check the top scores by hand before giving out prizes.

To remove an entry, run this in the D1 console: `DELETE FROM castle_scores WHERE name_key = 'name in lowercase';`
