/*!
 * Stroke Points engine v3.1 (pure logic, no DOM, no app state)
 * Works in the browser (window.StrokePoints) and Node (module.exports).
 * Requires golf-options.js (shared handicap / optional-rule helpers) loaded first.
 *
 * Core rules
 *  1. Every player compares point score with every other player; the higher score pays
 *     (stroke difference x hole unit) to the lower score.
 *  2. Base unit (points per stroke) is set at game start (1 ~ 10).
 *  Handicap: N strokes -> one stroke on holes whose course HCP index <= N
 *            (N > 18 gives a second stroke on HCP index <= N - 18).
 *
 * Optional rules (chosen at game start, see DEFAULT_RULES)
 *  press   : the NEXT hole's unit goes up 1 point when this hole had a birdie or better (gross),
 *            a triple bogey or worse (gross), or all players tied on NET score
 *            (gross - handicap strokes; near/longest bonus or penalty NOT included).
 *            Consecutive presses stack +1 each (base 2, two in a row -> 4).
 *            A normal or unfinished hole resets to base.
 *  near    : par 3 closest to the pin. Par or better -> -1, bogey or worse -> +1. Points only.
 *  eraser  : par 3. A player who missed the green and still made par or better (incl. chip-in
 *            birdie) cancels the near BONUS only. A near penalty still applies. Needs `near`.
 *  longest : par 5 longest drive on the fairway. Par or better -> -1, bogey or worse -> +1. Points only.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./golf-options.js'));
    else if (root.GolfOptions) root.StrokePoints = factory(root.GolfOptions);
}(typeof self !== 'undefined' ? self : this, function (G) {
    'use strict';

    const { MIN_UNIT, MAX_UNIT, DEFAULT_RULES, normalizeRules, clampUnit, hcpStrokes, simplify, byPayer } = G;

    /**
     * One hole.
     * hole = { number, par, hcpIndex, gross: [int], nearIdx, eraserIdx: [int], longestIdx }
     *        (gross 0/empty = not entered)
     * handicaps = [int], unit = points per stroke for this hole, rules = optional rules
     */
    function computeHole(hole, handicaps, unit, rules) {
        const s = G.scoreHole(hole, handicaps, rules);
        const n = handicaps.length;
        const pointScore = s.score;                                         // score used for points
        const net = Array(n).fill(0);
        let pairs = [];
        if (s.complete) {
            for (let i = 0; i < n; i++) {
                for (let j = i + 1; j < n; j++) {
                    const d = pointScore[j] - pointScore[i];
                    if (d === 0) continue;
                    const win = d > 0 ? i : j, lose = d > 0 ? j : i, k = Math.abs(d);
                    pairs.push({ from: lose, to: win, strokes: k, amount: k * unit });
                    net[win] += k * unit;
                    net[lose] -= k * unit;
                }
            }
            pairs = pairs.sort(byPayer);
        }
        const p = G.pressCheck(s, rules);
        return {
            number: hole.number, par: s.par, unit, gross: s.gross, hcp: s.hcp, netScore: s.netScore,
            nearIdx: s.nearIdx, eraserMarked: s.eraserMarked, erasedBy: s.erasedBy, nearErased: s.nearErased,
            nearAdj: s.nearAdj, longestIdx: s.longestIdx, longestAdj: s.longestAdj, pointScore,
            complete: s.complete, net, pairs, birdie: p.birdie, triple: p.triple, allEqual: p.allEqual,
            isPress: p.isPress, transfers: simplify(net)
        };
    }

    /**
     * Whole round.
     * input = { unit, handicaps: [int], holes: [hole, ...], rules }   (holes in play order)
     * returns { holes: [result], totals: [points], played, unit, rules, transfers }
     */
    function computeRound(input) {
        const base = clampUnit(input.unit);
        const rules = normalizeRules(input.rules);
        const handicaps = (input.handicaps || []).map(h => parseInt(h, 10) || 0);
        const n = handicaps.length;
        const totals = Array(n).fill(0);
        const holes = [];
        let streak = 0, played = 0;
        (input.holes || []).forEach(hole => {
            const r = computeHole(hole, handicaps, base + streak, rules);
            r.pressBonus = streak;
            holes.push(r);
            if (r.complete) {
                played++;
                r.net.forEach((v, i) => totals[i] += v);
                streak = r.isPress ? streak + 1 : 0;
            } else {
                streak = 0;
            }
        });
        return { holes, totals, played, unit: base, rules, transfers: simplify(totals) };
    }

    return {
        VERSION: '3.1', MIN_UNIT, MAX_UNIT, DEFAULT_RULES, normalizeRules, clampUnit, hcpStrokes,
        simplify, computeHole, computeRound, formatPoints: G.formatPoints
    };
}));
