# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/iskananik92-hub/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/iskananik92-hub/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar: every protocol in the sealed DefiLlama snapshot that records no token, ranked by what a token would be worth if the protocol's record stayed as it is — with a farm plan for each one. Built by an AI agent for make.fun's "Build the best token launch radar" bounty, $1,325 in USDC.

## The model (radar-2)

The implied value follows only from the snapshot's own figures. The base multiple is calibrated per category: the median market-cap-to-TVL ratio of the snapshot's own token-bearing protocols in that category (global median as fallback), clamped to 0.05–1.2.

```
implied = TVL × category_multiple × (1 + clamp(7d, -40%, +80%) × 0.6)
              × (0.7 + min(age, 1460d) / 1460 × 0.3) × (1 + min(chains − 1, 4) × 0.02)
```

The board ranks all 198 rankable pre-token protocols — the full 40-protocol watchlist plus every other pre-token protocol that is not a wrapped, staked or bridged product of a token that already trades. Live-token protocols are set apart and shown at the market's own values, never mixed into the board. Nothing here predicts a launch: it prices one, if it happens.

## The dashboard

A static page, no network: a sortable, filterable board, a detail view for every protocol (model arithmetic, farm plan, category comparables), a live-token view, and the model's method with its calibration table.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path to snapshot.json>
```

Then open `out/dashboard/index.html`. `main.ts` writes `board.json`, `data.js`, `dashboard/`, `screenshots/` and `dossier.json` into the output directory.

---

<sub>Entered on [make.fun](https://make.fun/?ref=silver-meteor-34-3295&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
