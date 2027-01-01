# PoisonPill

**Fearless Draft strategy for League of Legends coaches**  
Sky’s The Limit 2026 · Cloud9 × JetBrains · Category 2

A champion picked today disappears from both teams’ pools for the rest of the Bo5. PoisonPill helps a coach decide when to spend a comfort pick, when to ban it, and when to leave it open so an opponent runs short of answers in Games 3–5.

## Run locally

Use Node.js 24 and npm. From the repository root, run the following commands.

~~~sh
npm ci
npm run dataset
npm run dev
~~~

Open the local URL printed by Vite. The dataset command looks for `../grid-starter-data/lol/`, then `../stl-hackathon-2026-grid-starter/lol/`. For another location, set `STL_DATA_DIR` to the **parent of lol/** before running the command. No API key is required.

For a quick walkthrough without GRID, replace `npm run dataset` with `npm run dataset:demo`. This writes deterministic synthetic fixtures to the frontend data path and preserves any existing raw cache. Run `npm run dataset` to return to local GRID scouting.

## Judge walkthrough

1. Select Blue and Red teams. Click a champion or one of the five engine moves to apply it. Amber highlights a bait and the projected opponent win-rate loss in percentage points.
2. Click **Generate Stage Callout** to get two sentences for the current turn. A new draft move clears the old callout.
3. In **Series Decision Tree**, select a branch to inspect the projected late-game cliff. In **Pool Collapse Matrix**, select a player to compare the lane across five games.
4. Click **Simulate Next Game**. The solver fills empty slots and locks all ten picks for both teams. Bans reset. Demo wins alternate through Game 4 so judges can reach Game 5, where the projected favorite wins. Reopening a previous game discards later drafts. Changing teams starts a new series.

## Architecture and scoring

- **ETL** — `scripts/build-dataset.ts` streams Zstandard JSONL with Node’s native decoder and retains the last complete snapshot per feed session. Complete games with a winner and ten distinct picks contribute to the aggregates unless marked invalid or unfinished. Player history and champion preferences estimate missing roles. A missing ban stays uncounted. An empty import preserves existing data. Use `npm run dataset -- --from-cache` to rebuild from the local archive.
- **Draft state** — `src/engine/fearlessState.ts` enforces the 20-turn order and shared series lockouts. The React and Vite client sends snapshots to a Web Worker. Request IDs prevent stale results from replacing the current analysis.
- **Pool Collapse** — the most-played player per role supplies champion edges weighted by `(wins + 4) / (games + 8)`. Remove the strongest two or three remaining picks and measure the relative losses in best available weight and unique archetype coverage. The role score weights those losses 70% and 30%, respectively. Exhaustion scores 100. Team scores average the five roles.
- **Minimax** — the beam considers up to six initial moves and two replies per turn through three plies. Blue maximizes and Red minimizes. Future games use greedy bans, a two-by-two opening pick search and greedy completion. The estimated Blue win rate is the logistic function of 1.6 times the difference in summed pick weights plus a draft priority term. Priority uses each side?s best observed comfort above 0.5. Picks secure friendly comfort and deny enemy comfort, while bans deny both sides. Its weight starts at 0.25 and decreases linearly over 20 turns.
- **Series Eval** — current value is `20 × (Blue win rate − 0.5)`. Future value is `0.7 × game value + 0.03 × (Red collapse − Blue collapse)`. A weighted average discounts each step by 0.85 and the neutral chance of reaching that game from the current score. Positive favors Blue. Move deltas compare with the mean evaluation of all searched root moves. The amber badge marks the largest verified future gain among displayed traps. These are heuristic estimates, not calibrated probabilities.
- **Poison Pill** — compare a projected enemy comfort pick against its strongest unused same-role replacement while holding the other current moves fixed. A trap must improve both future and overall evaluation for the acting team and produce higher enemy collapse and lower enemy win probability in a later Game 3–5.
- **Views** — React Flow displays worker branches. Recharts compares best remaining comfort weights. Scouting ranks available ban targets by games multiplied by smoothed win rate. Displayed ban percentages are global. Archetypes can overlap.

## AI Stage Copilot

`POST /api/coach-brief` accepts only the worker’s `stageBrief` object. The five fields are `currentGame`, `lockedChampions`, `topMove`, `trap` and `poolCollapseDeltas`. The deltas measure the immediate change in each team’s collapse score after the top move. The trap’s drop compares the opponent’s projected win rate with the alternative pick.

Set `GEMINI_API_KEY` in an ignored `.env.local` file and restart Vite, or set it in Vercel’s server environment. Optionally override `GEMINI_MODEL`. Keep credentials out of client variables.

Gemini chooses a short wording using placeholder examples. The server inserts validated names and exact engine values, rounded for display. No player records, champion names, actual scores or locks are sent to Gemini. If a key is missing, the model times out or its response fails validation, the endpoint returns the deterministic wording. The browser can also render it locally if the endpoint is unavailable.

## Verification and deployment

~~~sh
npm test
npm run build
npm run test:browser
npm run preview
~~~

Vitest covers the engine, worker protocol and Copilot. The latency check measures synchronous solver time only. Browser checks require Google Chrome and a built app. They exercise four viewport sizes and save screenshots in ignored `grid-data/`. After a normal dataset build, `npm run verify` checks the local aggregate against its cache and synthetic fixtures.

The Vercel build command generates **synthetic matches and statistics** for six named pro lineups. The local Vite middleware also exposes `GET /api/series?team=<team-id>` for local archive inspection. Keep local GRID servers and builds private.

## Development workflow

The project was developed in a JetBrains WebStorm workspace using JetBrains Air’s agent environment. Codex inspected local GRID feeds, implemented the TypeScript pipeline, solver, worker and UI, and ran Vitest and headless Chrome checks. The shared WebStorm run configuration starts the Vite dev server after dataset generation. The Air workspace note records the verification workflow.

## Attribution and submission

GRID series events are credited to GRID eSports GmbH and Riot Games. Starter metadata and indexes are credited to Cloud9 Esports. The starter repository’s proprietary `LICENSE.md` governs use during the hackathon. Raw GRID feeds, local archives, derived scouting JSON, screenshots, secrets and builds are excluded from Git. Check `git diff --cached --name-only` before submitting.

The MIT license applies to project code. Champion sprites and coordinates come from Riot’s [Data Dragon](https://developer.riotgames.com/docs/lol) version 16.24.1 and remain Riot’s property. PoisonPill is an independent hackathon project.

