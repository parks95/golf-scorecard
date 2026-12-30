# Stroke Skins: game mode module

| File | What it is | Reuse in another app? |
|---|---|---|
| `golf-options.js` | Shared pure helpers (handicap strokes, optional rules, transfer simplification). Global `GolfOptions`. Also used by Stroke Points. | **Yes, copy as is** |
| `stroke-skins.js` | Pure rules engine (no DOM, no app state). Browser global `StrokeSkins` or Node `require`. | **Yes, copy as is** |
| `stroke-skins-app.js` | UI adapter for the BirdieBro pilot app (`window.SSApp`). | No, write your own adapter |

Script order: `golf-options.js`, then `stroke-skins.js`, then `stroke-skins-app.js`.
`index.html` dispatches through `modeApp()` (`SSApp` when `state.gameType === 'skins'`). If these files are missing, the Stroke Skins option is hidden and the other modes still work.

## Core rules
1. Every hole is worth a skin, 1 to 10 points, set at game start (default 2).
2. Hole score = gross - HCP strokes + near adjustment + longest adjustment.
   Handicap N: one stroke on holes with course HCP index <= N (N > 18 adds a second stroke on index <= N-18).
3. The **sole** lowest hole score wins the hole value: skin (+ press) + carried skins.
4. A tie for lowest carries the whole hole value to the next hole (simple addition: 2 -> 4 -> 6).
5. Unfinished hole (not all scores entered): no skin is awarded, nothing is added to the carry, the existing carry waits for the next finished hole, and the press streak resets.
6. Pot: total points the group puts in at the start (default skin x 18). Per player = pot / players.
   Pot left = pot - skins paid so far. If skins paid exceed the pot, the app shows "Pot short by X pts".
7. Skins still carried after the last hole stay in the pot.
8. Settlement: the pot left is shared equally, so **net = skins won - (total skins paid / players)**. The pot amount cancels out, so the final transfers do not depend on it. Transfers are simplified and sorted by payer.
   Fractions are rounded to 2 decimals; any rounding remainder goes to the largest balance so the net still sums to zero.

## Optional rules (same as Stroke Points, chosen at game start)
| Key | Default | Rule |
|---|---|---|
| `press` | on | Next hole skin +1 if this hole had a birdie or better (gross), a triple bogey or worse (gross), or all players tied on **HCP net** (near/longest not counted). Consecutive presses stack +1 each. A normal or unfinished hole resets. |
| `near` | on | Par 3 closest to the pin: par or better -1, bogey or worse +1. Hole score only, not strokes. |
| `eraser` | off | Par 3: a player who missed the green but made par or better (a chip-in birdie counts) cancels the near **bonus**. A near penalty still applies. Requires `near`. |
| `longest` | off | Par 5 longest drive on the fairway: par or better -1, bogey or worse +1. Hole score only. |

## API
```js
const r = StrokeSkins.computeRound({
  skin: 2,                                   // points per hole, clamped 1..10
  pot: 36,                                   // optional, default skin x 18
  rules: { press: true, near: true, eraser: false, longest: false },
  handicaps: [0, 0, 5, 0],
  holes: [                                   // play order; gross 0 = not entered yet
    { number: 1, par: 4, hcpIndex: 7,  gross: [4, 4, 5, 5] },               // tie -> carry 2
    { number: 2, par: 3, hcpIndex: 15, gross: [3, 4, 3, 5], nearIdx: 0 },   // P1 wins 2 + 2
  ]
});
r.won         // [points] skins won per player
r.paid        // total skins paid out
r.carry       // skins still carried (unwon)
r.pot, r.perPlayer, r.potLeft, r.potShort
r.share       // paid / players
r.net         // won - share, zero-sum
r.transfers   // simplified [{from, to, amount}], sorted by payer
r.played      // completed holes
r.holes[i]    // skin, pressBonus, carryIn, value, winner (index or null), tied[], carryOut, won[], paid,
              // paidSoFar, potLeft, gross, hcp, netScore, skinScore, complete,
              // nearIdx, nearAdj, nearErased, erasedBy[], eraserMarked[], longestIdx, longestAdj,
              // birdie[], triple[], allEqual, isPress
```
Also: `computeHole(hole, handicaps, skin, carryIn, rules)`, `defaultPot(skin)`, `clampPot(p, skin)`, `clampUnit(u)`, `normalizeRules(rules)`, `hcpStrokes`, `simplify`, `formatPoints(v)` (signed), `formatPts(v)` (unsigned), `DEFAULT_RULES`.

## Tests
```
node test_engine.js          # Stroke Points + Stroke Skins engine rules
node test_ui.js index.html   # pilot app UI via jsdom (npm i jsdom)
```

## Deploy (GitHub Pages)
Upload `index.html`, `golf-options.js`, `stroke-points.js`, `stroke-points-app.js`, `stroke-skins.js`, `stroke-skins-app.js` to the same folder.

Points are neutral units; groups can agree on their own value per point outside the app.
