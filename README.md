# Lanternlight Curling Club

[![make.fun bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![make.fun rank](https://make.fun/badge/best-curling-game-20261228-2125/zhukaichen007/best-curling-game-20261228-2125/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![make.fun reward](https://make.fun/badge/best-curling-game-20261228-2125/zhukaichen007/best-curling-game-20261228-2125/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A complete curling match under paper lanterns on a mountain rink. You skip
the amber stones of the Lanternlight club against the visiting Frosthaven
skip: four ends, six stones a side per end, hammer rules, sweeping, and a
measurement at the end of every end. Tied after four ends, you play an
extra end.

## Play

Open `game/index.html` in a desktop browser. No build step, no network:
every script is a plain file under `game/`, all art is drawn on a canvas,
and all sound is synthesised with WebAudio.

- **Aim** with the mouse. The dotted line previews the shot, bend included.
- **Turn**: `A` / `D` (or the TURN buttons) choose in-turn or out-turn; the
  stone bends that way as it slows.
- **Call**: keys `1` / `2` / `3` call Draw, Takeout or Guard and move the
  target marker.
- **Weight**: hold the mouse button or `SPACE` while the meter sweeps,
  release to deliver. Guard weight stops short, draw weight reaches the
  button, hit weight removes stones.
- **Sweep**: while your stone slides, hold `SPACE` / the mouse button or
  scrub the mouse fast. Sweeping cuts friction and holds the line
  straighter — the brush and its trail show on the ice.
- `P` pauses, `M` mutes, `H` opens help, `R` restarts the match.

Rules follow the real sheet, with two simplifications stated in the help:
a stone that stops short of the hog line without touching another stone is
removed, stones fully past the back line or across a side line are out,
and the free guard zone is simplified (guards may be played on at any
time). Only the team with the stone closest to the button scores, one
point per stone closer than the opponent's best; the scoring team gives
up the hammer, and a blank end keeps it where it is.

Three opponents — Club Night, League, Master Skip — read the house the
same way and differ in how truly they throw.

## Layout

- `game/index.html` — the page; loads the classic scripts below.
- `game/src/config.js` — sheet geometry, teams, physics and palette.
- `game/src/utils.js` — maths, seedable random, easing.
- `game/src/audio.js` — WebAudio cues: slide rumble, clack, sweep, chimes.
- `game/src/physics.js` — friction, curl, collisions, counting, prediction.
- `game/src/ai.js` — the visiting skip: call choice and shot solving.
- `game/src/render.js` — ice, house, stones, brush, scoreboard, overlays.
- `game/src/input.js` — keyboard, mouse and touch translation.
- `game/src/shots.js` — staged scenes (`?shot=cover|aim|measure|title`).
- `game/src/main.js` — match state and the turn machine.
- `main.ts` — copies `game/` and `screenshots/` to the output directory
  and writes `dossier.json` via `vendor/makefun-game.ts`.
- `screenshots/` — renders of the game itself, cover first.

Run the entry program locally with:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
