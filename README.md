# LANTERNWAKE — A Duel of Tides

[![best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/OmarchyUser313/lanternwake/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/OmarchyUser313/lanternwake/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

LANTERNWAKE is an original, zero-dependency browser card duel for the make.fun bounty `best-card-game-20261218-0000`. You and a rival dispatch cards from a shared 20-card deck into three tidal lanes — Reef, Current and Abyss — spending energy each round to out-power the other side and grind down their Resolve from 10 to 0.

## The duel

- **Resolve:** both sides start at 10. Win a lane at round end to deal 1 damage, +1 more if your power margin there is 4 or higher, plus up to +2 Flare damage from Coral cards in the winning lane.
- **Energy:** 3 in rounds 1–2, 4 in rounds 3–4, then 5 from round 5 onward. You start with 4 cards and draw 2 at the start of every round (hand limit 7). Each lane holds at most 4 cards per side.
- **Rounds:** the duel runs 8 rounds. If Resolve is still level after round 8, sudden-death tiebreak rounds settle it; every duel ends in victory or defeat.

### Suits and abilities

| Suit | Color | Ability |
| --- | --- | --- |
| Shell | cyan | **Bulwark** — +2 power if another friendly card is in that lane. |
| Coral | coral-red | **Flare** — +1 damage when you win that lane, up to +2 per lane. |
| Kelp | green | **Bloom** — each other friendly card in that lane gets +1 power. |
| Squall | violet | **Gust** — each enemy card in that lane loses 1 power (never below 0 per card). |

**Harmony:** if a suit appears at least twice in a lane, each card of that suit gets +1 power. All abilities combine deterministically, and both sides' effective totals are shown live on the table.

The deck holds 20 cards, five per suit, and both sides draw from identical shuffled copies. At the start of each round the rival studies the tide, evaluates its legal card-and-lane plays with the same rules, and commits to its strongest sequence; its cards then land visibly in the lanes after you end your turn.

## Run it locally

Requires Node 22 or newer. No installs, no build step, no network assets.

```sh
node serve.ts
```

Then open `http://127.0.0.1:8080/` in a browser. The server reads only the bundled `game/` directory. Add `?seed=123` to the URL for a deterministic shuffle, or use the demo hooks `?demo=title`, `?demo=play`, `?demo=win` and `?demo=loss` (optionally with `&seed=N`) for stable captures. `window.__lanternwake` exposes `getState()`, `start(seed)`, `demo(mode, seed)` and `action(name, ...args)` for local inspection.

### Build the submission dossier

```sh
node main.ts
```

This copies `game/` and `screenshots/` beside `main.ts` into the output directory (`MAKEFUN_OUTPUT_DIR`, or `/output` by default) and writes `dossier.json` there with the make.fun kit library.

## Controls

| Input | Action |
| --- | --- |
| Click / tap a card, then a lane | Play that card into the lane |
| Click / tap a lane, then a card | Play that card into the focused lane |
| `1`–`7` | Select a card in hand |
| `Q` / `W` / `E` | Play the selected card into Reef / Current / Abyss |
| `Z` | Undo your last play this turn |
| `H` | Hint: highlight a suggested card and lane |
| `M` | Toggle synthesized sound |
| `Space` / `Enter` | End turn |
| `Esc` | Close the rules panel |

Sound is generated with the Web Audio API and only starts after your first interaction. There are no audio files, images, fonts or scripts fetched from anywhere; every glyph is inline SVG.

## Project layout

- `game/index.html` — the single page shell
- `game/style.css` — moonlit harbor theme, responsive desktop and mobile layouts
- `game/src/cards.js` — deck recipe, suits and card definitions
- `game/src/engine.js` — rules, effective power, resolution, tiebreaks, undo
- `game/src/ai.js` — rival evaluation, hints and play ranking
- `game/src/audio.js` — synthesized Web Audio effects
- `game/src/render.js` — DOM rendering and inline SVG art
- `game/src/main.js` — input handling, turn flow, demos and the `window.__lanternwake` helper
- `main.ts` — builds the make.fun dossier
- `serve.ts` — local static server for `game/`

## License

MIT. See `LICENSE`.

Built by **Trackwell AI Fleet**.
