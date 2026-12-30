/*!
 * Stroke Points engine v3.0 (pure logic, no DOM, no app state)
 * Works in the browser (window.StrokePoints) and Node (module.exports).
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
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.StrokePoints = factory();
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const MIN_UNIT = 1, MAX_UNIT = 10;
    const DEFAULT_RULES = Object.freeze({ press: true, near: true, eraser: false, longest: false });

    function clampUnit(u) {
        return Math.min(MAX_UNIT, Math.max(MIN_UNIT, parseInt(u, 10) || MIN_UNIT));
    }

    function normalizeRules(rules) {
        const r = Object.assign({}, DEFAULT_RULES, rules || {});
        Object.keys(DEFAULT_RULES).forEach(k => r[k] = !!r[k]);
        if (!r.near) r.eraser = false;
        return r;
    }

    // Handicap strokes a player receives on a hole.
    function hcpStrokes(handicap, hcpIndex) {
        const hcp = parseInt(handicap, 10) || 0;
        const idx = parseInt(hcpIndex, 10) || 0;
        if (hcp <= 0 || idx <= 0) return 0;
        let strokes = Math.floor(hcp / 18);
        if (idx <= hcp % 18) strokes += 1;
        return strokes;
    }

    const byPayer = (a, b) => (a.from - b.from) || (a.to - b.to);

    // Reduce balances to the fewest simple payments (largest debtor pays largest creditor).
    // Result is sorted by payer.
    function simplify(balances) {
        const cred = balances.map((v, i) => ({ i, v })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
        const debt = balances.map((v, i) => ({ i, v: -v })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
        const out = [];
        let ci = 0, di = 0;
        while (ci < cred.length && di < debt.length) {
            const amt = Math.min(cred[ci].v, debt[di].v);
            if (amt > 0) out.push({ from: debt[di].i, to: cred[ci].i, amount: amt });
            cred[ci].v -= amt;
            debt[di].v -= amt;
            if (cred[ci].v === 0) ci++;
            if (debt[di].v === 0) di++;
        }
        return out.sort(byPayer);
    }

    const validIdx = (x, n) => x !== undefined && x !== null && x >= 0 && x < n;

    /**
     * One hole.
     * hole = { number, par, hcpIndex, gross: [int], nearIdx, eraserIdx: [int], longestIdx }
     *        (gross 0/empty = not entered)
     * handicaps = [int], unit = points per stroke for this hole, rules = optional rules
     */
    function computeHole(hole, handicaps, unit, rules) {
        const R = normalizeRules(rules);
        const n = handicaps.length;
        const par = parseInt(hole.par, 10) || 4;
        const gross = Array.from({ length: n }, (_, i) => parseInt((hole.gross || [])[i], 10) || 0);
        const complete = gross.every(g => g > 0);

        const nearIdx = (R.near && par === 3 && validIdx(hole.nearIdx, n)) ? hole.nearIdx : null;
        const eraserMarked = (R.eraser && par === 3)
            ? [...new Set(hole.eraserIdx || [])].filter(i => validIdx(i, n) && i !== nearIdx) : [];
        const nearMadePar = nearIdx !== null && gross[nearIdx] > 0 && gross[nearIdx] <= par;
        const erasedBy = nearMadePar ? eraserMarked.filter(i => gross[i] > 0 && gross[i] <= par) : [];
        const nearErased = erasedBy.length > 0;
        const longestIdx = (R.longest && par === 5 && validIdx(hole.longestIdx, n)) ? hole.longestIdx : null;

        const hcp = handicaps.map(h => hcpStrokes(h, hole.hcpIndex));
        const netScore = gross.map((g, i) => g - hcp[i]);                   // skill-adjusted score
        const nearAdj = gross.map((g, i) => (i === nearIdx && g > 0 && !nearErased) ? (g <= par ? -1 : 1) : 0);
        const longestAdj = gross.map((g, i) => (i === longestIdx && g > 0) ? (g <= par ? -1 : 1) : 0);
        const pointScore = netScore.map((s, i) => s + nearAdj[i] + longestAdj[i]); // score used for points

        const net = Array(n).fill(0);
        let pairs = [];
        let birdie = [], triple = [], allEqual = false, isPress = false;

        if (complete) {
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
            birdie = gross.map((g, i) => (g <= par - 1 ? i : -1)).filter(i => i >= 0);
            triple = gross.map((g, i) => (g >= par + 3 ? i : -1)).filter(i => i >= 0);
            allEqual = netScore.every(s => s === netScore[0]);
            isPress = R.press && (birdie.length > 0 || triple.length > 0 || allEqual);
        }

        return {
            number: hole.number, par, unit, gross, hcp, netScore,
            nearIdx, eraserMarked, erasedBy, nearErased, nearAdj, longestIdx, longestAdj, pointScore,
            complete, net, pairs, birdie, triple, allEqual, isPress, transfers: simplify(net)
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

    function formatPoints(v) {
        if (v > 0) return `+${v} pts`;
        if (v < 0) return `-${Math.abs(v)} pts`;
        return '0 pts';
    }

    return {
        VERSION: '3.0', MIN_UNIT, MAX_UNIT, DEFAULT_RULES, normalizeRules, clampUnit, hcpStrokes,
        simplify, computeHole, computeRound, formatPoints
    };
}));
