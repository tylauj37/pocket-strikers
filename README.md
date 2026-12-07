[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600) [![rank](https://make.fun/badge/best-soccer-game-20261207-1600/tylauj37/pocket-strikers/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600) [![reward](https://make.fun/badge/best-soccer-game-20261207-1600/tylauj37/pocket-strikers/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

# pocket-strikers — Pocket Strikers: a two-minute street soccer match

Entry for the make.fun bounty "Make the best soccer game".

A complete 5-a-side soccer game in static files: a marked pitch, two goals,
two teams, a ball, a scoreboard and a two-minute clock, with a match that
ends. You play the Ember Foxes against the Harbor Gulls.

## How it plays

- Move with WASD or the arrow keys. Shift sprints — and drains stamina.
- Tap Space to pass to the best-placed teammate; click a teammate to pass
  straight to them. Teammates make support runs and call for the ball.
- Hold Space to charge a shot, release to strike: a charged shot rises over
  the keeper. Aim for the corner away from them.
- Opponents press, tackle and shoot; keepers hold their line and dive at
  shots. A goal brings a celebration, a roaring crowd and confetti.

## How it runs

Node 22, standard library only for the hand-in program; the game itself is
plain ES modules with no library and no network request. Serve it locally
with `node serve.ts`, then open http://localhost:8080.

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`?shot=start|play|goal|end&seed=N` stages one screenshot scene;
`?selftest=1` runs the rules checks and writes them on the page.
