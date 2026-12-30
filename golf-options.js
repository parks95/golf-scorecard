/*!
 * Golf Options v1.0: shared pure helpers for BirdieBro game modes (no DOM, no app state).
 * Works in the browser (window.GolfOptions) and Node (module.exports).
 * Used by stroke-points.js and stroke-skins.js so both modes apply the same optional rules.
 *
 * Handicap: N strokes -> one stroke on holes whose course HCP index <= N
 *           (N > 18 gives a second stroke on HCP index <= N - 18).
 *
 * Optional rules (chosen at game start, see DEFAULT_RULES)
 *  press   : a hole with a birdie or better (gross), a triple bogey or worse (gross), or all
 *            players tied on NET score (gross - handicap strokes; near/longest NOT included)
 *            raises the NEXT hole by 1. Consecutive presses stack. The mode decides what
 *            "raise by 1" means (Stroke Points: +1 pt per stroke, Stroke Skins: +1 pt skin).
 *  near    : par 3 closest to the pin. Par or better -> -1, bogey or worse -> +1. Score for the game only.
 *  eraser  : par 3. A player who missed the green and still made par or better (incl. chip-in
 *            birdie) cancels the near BONUS only. A near penalty still applies. Needs `near`.
 *  longest : par 5 longest drive on the fairway. Par or better -> -1, bogey or worse -> +1. Score for the game only.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.GolfOptions = factory();
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const MIN_UNIT = 1, MAX_UNIT = 10;
    const DEFAULT_RULES = Object.freeze({ press: true, near: true, eraser: false, longest: false });
    const EPS = 1e-9;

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

    // Round to 2 decimals (integers are unchanged).
    const round2 = v => Math.round(v * 100) / 100;

    const byPayer = (a, b) => (a.from - b.from) || (a.to - b.to);

    // Reduce balances to the fewest simple transfers (largest debtor pays largest creditor).
    // Works with whole numbers and with fractions (amounts rounded to 2 decimals).
    // Result is sorted by payer, then receiver.
    function simplify(balances) {
        const cred = balances.map((v, i) => ({ i, v: round2(v) })).filter(x => x.v > EPS).sort((a, b) => b.v - a.v);
        const debt = balances.map((v, i) => ({ i, v: round2(-v) })).filter(x => x.v > EPS).sort((a, b) => b.v - a.v);
        const out = [];
        let ci = 0, di = 0;
        while (ci < cred.length && di < debt.length) {
            const amt = round2(Math.min(cred[ci].v, debt[di].v));
            if (amt > EPS) out.push({ from: debt[di].i, to: cred[ci].i, amount: amt });
            cred[ci].v = round2(cred[ci].v - amt);
            debt[di].v = round2(debt[di].v - amt);
            if (cred[ci].v <= EPS) ci++;
            if (debt[di].v <= EPS) di++;
        }
        return out.sort(byPayer);
    }

    const validIdx = (x, n) => x !== undefined && x !== null && x >= 0 && x < n;

    /**
     * Scores for one hole with handicap and optional near / eraser / longest applied.
     * hole = { number, par, hcpIndex, gross: [int], nearIdx, eraserIdx: [int], longestIdx }
     *        (gross 0/empty = not entered)
     * Returns { par, gross, complete, hcp, netScore, nearIdx, eraserMarked, erasedBy, nearErased,
     *           nearAdj, longestIdx, longestAdj, score }
     * score = gross - HCP strokes + near adjustment + longest adjustment (the game score).
     */
    function scoreHole(hole, handicaps, rules) {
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
        const score = netScore.map((s, i) => s + nearAdj[i] + longestAdj[i]);

        return { par, gross, complete, hcp, netScore, nearIdx, eraserMarked, erasedBy, nearErased,
            nearAdj, longestIdx, longestAdj, score };
    }

    /**
     * Press triggers for a completed hole (use the result of scoreHole).
     * Returns { birdie: [idx], triple: [idx], allEqual, isPress }.
     */
    function pressCheck(s, rules) {
        const R = normalizeRules(rules);
        if (!s.complete) return { birdie: [], triple: [], allEqual: false, isPress: false };
        const birdie = s.gross.map((g, i) => (g <= s.par - 1 ? i : -1)).filter(i => i >= 0);
        const triple = s.gross.map((g, i) => (g >= s.par + 3 ? i : -1)).filter(i => i >= 0);
        const allEqual = s.netScore.every(x => x === s.netScore[0]);
        const isPress = R.press && (birdie.length > 0 || triple.length > 0 || allEqual);
        return { birdie, triple, allEqual, isPress };
    }

    // "+3 pts", "-1.33 pts", "0 pts" (at most 2 decimals).
    function formatPoints(v) {
        const x = round2(v);
        if (x > 0) return `+${x} pts`;
        if (x < 0) return `-${Math.abs(x)} pts`;
        return '0 pts';
    }

    return {
        VERSION: '1.0', MIN_UNIT, MAX_UNIT, DEFAULT_RULES, clampUnit, normalizeRules, hcpStrokes,
        round2, byPayer, simplify, validIdx, scoreHole, pressCheck, formatPoints
    };
}));
