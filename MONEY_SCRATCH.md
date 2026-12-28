# Money Scratch: game mode module

Two files:

| File | What it is | Reuse in another app? |
|---|---|---|
| `money-scratch.js` | Pure rules engine (no DOM, no app state). Browser global `MoneyScratch` or Node `require`. | **Yes, copy as is** |
| `money-scratch-app.js` | UI adapter for the TVPC Golf Sticks pilot app (`window.MSApp`). | No, write your own adapter |

`index.html` only has small hooks (`isMoneyMode()` → `MSApp.*`). If the two files are missing, the original Golf Sticks mode still works.

## Rules
1. Each player compares money score with every other player. Higher score pays `stroke difference × unit` to lower score.
2. Unit is set at game start, $1 to $10.
3. Press (press): the **next** hole's unit goes +$1 if this hole had a birdie or better (gross), a triple bogey or worse (gross), or all players tied on **HCP net** score (near bonus/penalty not counted).
4. Consecutive presses stack +$1 each (base $2, two in a row → $4). A normal or unfinished hole resets to base.
5. Par 3 near: near player gets -1 if par or better, +1 if bogey or worse. **Money only**, stroke score unchanged.
- Handicap N: one stroke on holes with course HCP index ≤ N (N > 18 adds a second stroke on index ≤ N−18).
- Money score = gross − HCP strokes + near adjustment.

## API
```js
const r = MoneyScratch.computeRound({
  unit: 2,                       // $ per stroke, clamped 1..10
  handicaps: [0, 0, 5, 0],       // per player
  holes: [                       // play order; gross 0 = not entered yet
    { number: 1, par: 4, hcpIndex: 7, gross: [4, 5, 5, 6], nearIdx: null },
    { number: 2, par: 3, hcpIndex: 15, gross: [3, 3, 4, 5], nearIdx: 0 },
  ]
});
r.totals      // [$] per player for the round
r.transfers   // simplified round settlement: [{from, to, amount}] (player indexes)
r.played      // completed holes
r.holes[i]    // per hole: unit, pressBonus, gross, hcp, netScore, nearAdj, money,
              // complete, net[$], pairs[{from,to,strokes,amount}], transfers (simplified),
              // birdie[], triple[], allEqual, isPress
```
Also: `MoneyScratch.computeHole(hole, handicaps, unit)`, `hcpStrokes(handicap, hcpIndex)`, `simplify(balances)`, `clampUnit(u)`, `formatMoney(v)`.

Settlement simplification: largest debtor pays largest creditor until all balances are zero.

## Tests
```
node test_engine.js          # engine rules incl. both examples from the spec
node test_ui.js index.html   # pilot app UI via jsdom (npm i jsdom)
```

## Deploy (GitHub Pages)
Upload `index.html`, `money-scratch.js`, `money-scratch-app.js` to the same folder.
