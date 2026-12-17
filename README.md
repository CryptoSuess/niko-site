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
