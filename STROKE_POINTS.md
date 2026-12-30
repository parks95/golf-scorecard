# Stroke Points: game mode module

| File | What it is | Reuse in another app? |
|---|---|---|
| `golf-options.js` | Shared pure helpers used by Stroke Points and Stroke Skins: handicap strokes, optional rules (Press / Near / Eraser / Longest), transfer simplification. Global `GolfOptions`. | **Yes, copy as is** |
| `stroke-points.js` | Pure rules engine (no DOM, no app state). Browser global `StrokePoints` or Node `require`. Needs `golf-options.js` loaded first. | **Yes, copy as is** |
| `stroke-points-app.js` | UI adapter for the BirdieBro pilot app (`window.MSApp`). | No, write your own adapter |

`index.html` only has small hooks (`modeApp()` returns `MSApp` for Stroke Points, `SSApp` for Stroke Skins, or null for Golf Sticks). If a mode's files are missing, that mode is hidden on the setup screen and the other modes still work.

Script order: `golf-options.js`, then `stroke-points.js`, then `stroke-points-app.js`.

The optional rules below live in `golf-options.js` (`scoreHole`, `pressCheck`), so Stroke Points and Stroke Skins always apply them the same way. See `STROKE_SKINS.md` for the skins mode.

## Core rules
1. Each player compares point score with every other player. Higher score gives `stroke difference x unit` points to lower score.
2. Unit (points per stroke) is set at game start, 1 to 10.
- Handicap N: one stroke on holes with course HCP index <= N (N > 18 adds a second stroke on index <= N-18).
- Point score = gross - HCP strokes + near adjustment + longest adjustment.

## Optional rules (chosen at game start)
| Key | Default | Rule |
|---|---|---|
| `press` | on | Next hole unit +1 if this hole had a birdie or better (gross), a triple bogey or worse (gross), or all players tied on **HCP net** (near/longest not counted). Consecutive presses stack +1 each (base 2, two in a row -> 4). A normal or unfinished hole resets. |
| `near` | on | Par 3 closest to the pin: par or better -1, bogey or worse +1. Points only. |
| `eraser` | off | Par 3: a player who missed the green but made par or better cancels the near **bonus** (a chip-in birdie counts). A near penalty (near player bogey or worse) still applies. Requires `near`. |
| `longest` | off | Par 5 longest drive on the fairway: par or better -1, bogey or worse +1. Points only. |

## API
```js
const r = StrokePoints.computeRound({
  unit: 2,                                   // points per stroke, clamped 1..10
  rules: { press: true, near: true, eraser: true, longest: true },
  handicaps: [0, 0, 5, 0],
  holes: [                                   // play order; gross 0 = not entered yet
    { number: 1, par: 4, hcpIndex: 7,  gross: [4, 5, 5, 6] },
    { number: 2, par: 3, hcpIndex: 15, gross: [3, 4, 3, 5], nearIdx: 0, eraserIdx: [2] },
    { number: 3, par: 5, hcpIndex: 1,  gross: [5, 5, 6, 6], longestIdx: 1 },
  ]
});
r.totals      // [points] per player for the round
r.transfers   // simplified round point transfers [{from, to, amount}], sorted by payer
r.played      // completed holes
r.rules       // normalized rules
r.holes[i]    // unit, pressBonus, gross, hcp, netScore, pointScore, complete, net[pts],
              // pairs[{from,to,strokes,amount}] sorted by payer, transfers (simplified, by payer),
              // nearIdx, nearAdj, nearErased, erasedBy[], eraserMarked[], longestIdx, longestAdj,
              // birdie[], triple[], allEqual, isPress
```
Also: `computeHole(hole, handicaps, unit, rules)`, `hcpStrokes(handicap, hcpIndex)`, `simplify(balances)`, `normalizeRules(rules)`, `clampUnit(u)`, `formatPoints(v)`, `DEFAULT_RULES`.

Transfer simplification: largest debtor pays largest creditor until all balances are zero.

## Tests
```
node test_engine.js          # Stroke Points + Stroke Skins engine rules incl. spec examples, eraser, longest, payer order
node test_ui.js index.html   # pilot app UI via jsdom (npm i jsdom)
```

## Deploy (GitHub Pages)
Upload `index.html`, `golf-options.js`, `stroke-points.js`, `stroke-points-app.js` to the same folder (plus the two `stroke-skins*.js` files for Stroke Skins).
Remove the old `money-scratch*.js` / `money-stroke*.js` files (no longer used).

Points are neutral units; groups can agree on their own value per point outside the app.
