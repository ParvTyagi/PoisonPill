# Best AI-Powered Workflow Story: Building PoisonPill with WebStorm, JetBrains Air & Codex

Our hardest deadline decision was where to spend time. A coach needs an answer before the next pick. We needed to prove that the answer survived five games. We used WebStorm as the shared project, JetBrains Air as the agent workspace, and Codex to turn each assumption into a check we could rerun.

## Make one pass through the feeds count

Codex inspected the GRID feed structure and implemented a Node 24 pipeline in `scripts/build-dataset.ts`. We streamed four `.jsonl.zst` files at a time through native Zstandard decompression, reading one line at a time and keeping the last full state per session. That distinction matters when a feed restarts. Counting every snapshot would count the same picks repeatedly.

The local cache let us change aggregation rules without decoding the archive again. We checked the result against the cache and counted ten picks per accepted game. The audit found 1,697 usable games out of 1,741, with 18 missing bans left uncounted.

## Give the solver a contract

We separated legal moves, player pools and search into TypeScript modules. Codex implemented a bounded minimax search and moved it into a Web Worker. A request ID ties each reply to a draft position, so an old result cannot replace a newer move. We could test Blue maximizing, Red minimizing and both teams losing access to a pick before connecting the same result to the tree, meters and Copilot.

## Review the diff against the screen

In Air, we asked Codex to check the production build in Chrome as well as run Vitest. A new assertion caught a meter whose width read 2.5% while its label read 2%. We traced it to rounding and made the tooltip, width and label share one precision step. We also checked rendered tree rectangles for intersections. These checks now run in `npm run test:browser`.

WebStorm's shared [run configuration](.idea/runConfigurations/PoisonPill.xml) starts Vite. Our [Air notes](.air/README.md) record the verification loop. For final review we checked the changed files and staged paths against the data boundary. The public build generates synthetic fixtures. The GRID cache and credentials stay local. Even without a Gemini key, the TypeScript endpoint returns the solver's move and numbers in two sentences.
