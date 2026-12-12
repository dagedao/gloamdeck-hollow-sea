# Gloamdeck — Lanterns of the Hollow Sea

[![make.fun bounty](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=gloamdeck-hollow-sea&ref=hbm07qwe)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/dagedao/gloamdeck-hollow-sea/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=gloamdeck-hollow-sea&ref=hbm07qwe)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/dagedao/gloamdeck-hollow-sea/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=gloamdeck-hollow-sea&ref=hbm07qwe)

A complete roguelike deckbuilder that runs offline in a desktop browser.
The Hollow Sea drowned nine lighthouses; eight went dark. You carry the
Ninth Lantern up the last stair — thirteen floors of branching rooms,
drafting a deck from whatever the dark throws at you, until you face
what extinguishes lights.

## Play it

Serve the `game/` folder with any static HTTP server and open it:

```sh
npx serve game        # or: python3 -m http.server -d game 8080
```

No build step, no network requests, no dependencies — every script,
style and sound (synthesised with WebAudio) ships inside `game/`.

## What's inside

- **Three keepers** — Mara the Lantern Warden (block and patience), Sef
  the Tidecaller (poison and tempo), Ivo the Ashwright (strength engines),
  each with a starter deck and a signature relic.
- **A branching map** — battles, elites, rest sites, a merchant, strange
  events and treasure across 12 floors, ending at a boss. Seeded runs:
  type a seed on the title screen (or `?seed=...`) and the same sea rises.
- **Real deckbuilding** — 50+ cards (attacks, skills, powers, exhaust,
  upgrades), draft 1-of-3 after every fight, remove cards at the shop,
  smith upgrades at rest sites, 18 relics with combat hooks, 6 potions.
- **Readable combat** — enemies telegraph intents, Block / Vulnerable /
  Weak / Poison / Strength all interact, damage numbers land, cards fan
  and lift under the cursor. Keys `1–9` play cards, `E` ends the turn.
- **A run that remembers** — autosave between rooms (Continue on the
  title screen), score and best score, victory and defeat screens with
  full run statistics.

## Layout

- `game/index.html` — the page shell
- `game/src/data.js` — every card, enemy, relic, potion and event
- `game/src/main.js` — run flow, map generation, combat engine, rendering
- `game/src/art.js` — hand-drawn SVG creatures and icons
- `game/src/audio.js` — WebAudio synth sound effects
- `game/src/style.css` — lantern-lit parchment-and-teal styling
- `main.ts` — the make.fun entry program: copies `game/` and
  `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes
  `dossier.json` via `vendor/makefun-game.ts`, then exits
- `screenshots/` — four real renders of the game

## License

MIT — see `LICENSE`.
