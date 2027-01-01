# PoisonPill

**Tagline** — See which comfort pick to leave open in Game 1 to squeeze your opponent in Game 5.

**Category 2** — LoL Macro Scouting & Draft Management System

## Project description

In Fearless Draft, a ban lasts one game. A pick removes that champion from both teams for the rest of the series. That gives a coach a reason to leave a dangerous champion open. If the opponent takes it now, who can they play when the series reaches 2–2?

PoisonPill turns that question into five ranked moves at each draft turn. An amber pill marks a line where spending a comfort pick early could hurt the opponent later. Open the Series Decision Tree to compare responses, then use the Pool Collapse Matrix to see which player's options are thinning out. The Series Eval bar shows which side the model favors. The AI Stage Copilot turns the leading move into a two-sentence instruction.

Try Cloud9 Kia against T1 in the public demo. Inspect the Lee Sin ban and compare T1 spending Aurora now with picking Ryze instead. The model estimates a 8.01 percentage point drop in T1's Game 3 win chance on the Aurora line. That difference is a forecast under two simulated drafts.

## Methodology

**Data.** We streamed GRID series events and retained the last full snapshot per session. From 745 series, 1,697 games qualified and 44 were excluded. The local aggregate covers 44 teams and 282 players. Missing roles were inferred from player and champion history. The public demo uses six named pro lineups with deterministic synthetic games so the licensed feeds and derived scouting data stay private.

**Player–champion graph.** Players sit on one side of a bipartite graph and champions on the other. For each role we use the team's most-played representative. An observed edge has weight `(wins + 4) / (games + 8)`, pulling small samples toward 50%. A current ban or a shared Fearless lock removes an option from consideration.

**Pool Collapse Score.** How much would a player lose if their strongest remaining options disappeared? We stress-test the pool by removing its top two or three champions. The score combines 70% relative loss in best remaining weight with 30% relative loss in distinct archetypes. Exhaustion scores 100. The team score averages five roles. The matrix tracks best remaining comfort by game, while the meters measure vulnerability to further removals.

**Bo5 search.** A Web Worker explores up to six opening moves and two replies at each subsequent level through three plies. Blue maximizes the evaluation and Red minimizes it. Later games use a smaller two-by-two opening pick search and greedy completion. We convert the difference in summed pick weights adjusted for draft priority into a game estimate with a logistic curve. Future evaluations include the collapse gap and are discounted by 0.85 per step and the chance of reaching that game. Positive scores favor Blue.

**Testing a trap.** We substitute the strongest unused same-role alternative for the projected enemy pick, hold the other current moves fixed and replay the future. A pill requires better future and overall evaluation for the acting side plus higher opponent collapse and lower opponent win chance in a later Game 3–5. Search is bounded and the probabilities are heuristic. Demo wins alternate through Game 4 to expose every draft.

**Stage callout.** A TypeScript function validates the worker snapshot. Gemini can choose among phrasings with placeholders. The server supplies the actual names and values. Missing credentials, timeouts and invalid responses all lead to deterministic wording.

## JetBrains tools used

- **WebStorm** hosted the full-stack TypeScript project and its shared npm run configuration for starting Vite.
- **JetBrains Air** provided the agent workspace where we worked with Codex on the GRID reader, solver and interface, reviewed changes and ran the verification loop.

## YouTube demo script · 2:30

*Recording setup — Use the synthetic demo with Cloud9 Kia on Blue and T1 on Red. Start at Game 1. Keep the local GRID archive and secrets off screen.*

### 0:00–0:20 · Hook

*Show the opening board, then zoom in on Aurora.*

“Would you let their mid laner have a comfort pick on purpose? In Fearless, a ban buys one game. A pick takes that champion away from both teams for the entire series. PoisonPill helps a coach decide when that trade is worth it.”

### 0:20–1:15 · Live draft and trap

*Hover the amber Lee Sin recommendation. Show the comparison in the tree, then return to Draft & Solver.*

“I'm coaching Cloud9 Kia against T1 in our synthetic demo. Look at the Lee Sin ban. The champion I want you to watch is Aurora. If T1 takes her, what happens in Game 3?

“We replay that line with Ryze in the same role. In the Aurora line, T1's projected Game 3 win chance falls by 8.01 percentage points. We also check whether their pool gets more fragile and whether Cloud9 Kia gains across the series.”

*Apply Lee Sin. Simulate four times, pausing on the lock counts.*

“Ten picks disappear. Bans reset. Now twenty, thirty, forty. We alternate demo wins to reach two apiece. Watch the eval bar shift as both teams run out of options.”

### 1:15–1:55 · Decision Tree, Pool Collapse and Copilot

*Start a new series. Select Lee Sin in the tree, inspect a reply, then select Mid in the matrix. Return to Draft & Solver and generate a callout.*

“Here’s the reply T1 can play against us. Select it and the side panel shows how the later games change. In the matrix, follow Mid across all five games. That line tracks the strongest comfort option left. The meter asks how much depth we'd lose if the next few options disappeared.

“Now listen to what the coach gets. Two sentences. The engine supplies the move and numbers. Gemini can choose the wording, and the callout still works without a key.”

### 1:55–2:30 · Architecture and workflow

*Show WebStorm with the streaming reader and worker side by side. Cut to Air's verification output and finish on the draft board.*

“We streamed compressed GRID events into a player–champion graph and checked 1,697 games locally. A Web Worker searches opposing replies while the coach keeps drafting. We used WebStorm for the TypeScript project and JetBrains Air with Codex to build the pipeline, review changes and test all five games in Chrome. The public demo runs the same engine on synthetic data. Before you spend a ban, see what happens if you leave that pick open.”
