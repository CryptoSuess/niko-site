# Niko World: notes for developers

A WebXR world served at `/world/`. Plain JavaScript modules, three.js r170 vendored in `lib/`, no build step.

## Who does what

The idea: this world is the fun side (story, games, memes, community). NikoSpire is the professional side (research, radar, holder tools). Gates connect the two, and each stays in its own codebase.

## Run it

From the repo root: `python3 -m http.server 8000`, then open `http://localhost:8000/world/`.
The Castle Guardian score board stays hidden locally because it needs the Cloudflare functions.

Headsets need HTTPS, so test VR on the Cloudflare preview link for your branch.

## Files

| File | What is in it |
| --- | --- |
| `main.js` | Desktop, phone and headset controls, sound, render loop |
| `scene.js` | Every place in the world and the three-mark quest |
| `kit.js` | Materials, mesh merging, signs, the wolf character |
| `booth.js` | Photo booth: places, poses, hoodie colours and meme lines |
| `rugs.js` | Rug Blaster, the 60 second game |
| `paws.js` | The 12 hidden Diamond Paws |
| `pack.js` | Shows other players (no names, no chat) |
| `music.js`, `store.js` | Background loop and saves in the browser |
| `portals.json` | Gates to other sites and worlds |

## The server side

`functions/api/world/` holds the Rug Blaster board (`rugs`) and the shared world (`pack`). Both use the D1 binding `DB` described in the main README. Without it the game still works, and other players and the board stay hidden.

Each visible player sends one request every 3 seconds, and each request writes to D1. Check the daily write limit of your Cloudflare plan before a big promotion.

## Add a gate to your own VR space

Add an entry to `portals.json`: `name`, `text`, `url` (https only), `x`, `z` and `color`.
The north-west spot (`x: -12.5, z: -12.5`) is free. No code changes are needed.

A gate is a link: the visitor leaves this world and opens yours, and in a headset enters VR again there.

## Add a new area

In `scene.js`, copy one of the blocks inside `buildWorld`. Useful helpers:

- `sign(options, x, y, z, faceX, faceZ)` places a readable sign.
- `use(mesh, hint, run)` makes something clickable on every device.
- `block(x, z, radius)` stops players walking through it.
- `batch.add(geometry, material, ...)` adds still scenery. Use it where you can, to keep the headset frame rate up.

## Rules we keep

- No wallet connection, signing or private keys in the world.
- Show only released Saga chapters.
- Work on a branch. `main` deploys straight to the live site.
