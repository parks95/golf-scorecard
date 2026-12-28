/*!
 * Money Scratch engine v1.0 (pure logic, no DOM, no app state)
 * Works in the browser (window.MoneyScratch) and Node (module.exports).
 *
 * Rules
 *  1. Every player compares money score with every other player; the higher score pays
 *     (stroke difference x hole unit) to the lower score.
 *  2. Base unit is set at game start ($1 ~ $10).
 *  3. Press (press): the NEXT hole's unit goes up $1 when this hole had
 *       - a birdie or better (gross strokes), or
 *       - a triple bogey or worse (gross strokes), or
 *       - all players tied on NET score (gross - handicap strokes, near bonus/penalty NOT included).
 *  4. Consecutive Press stack +$1 each (base $2, two in a row -> $4). A normal or unfinished hole resets.
 *  5. Par 3 near: the near player gets -1 (par or better) or +1 (bogey or worse) for money only.
 *  Handicap: N strokes -> one stroke on holes whose course HCP index <= N
 *            (N > 18 gives a second stroke on HCP index <= N - 18).
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.MoneyScratch = factory();
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const MIN_UNIT = 1, MAX_UNIT = 10;

    function clampUnit(u) {
        return Math.min(MAX_UNIT, Math.max(MIN_UNIT, parseInt(u, 10) || MIN_UNIT));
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

    // Reduce balances to the fewest simple payments (largest debtor pays largest creditor).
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
        return out;
    }

    /**
     * One hole.
     * hole = { number, par, hcpIndex, gross: [int], nearIdx: int|null }   (gross 0/empty = not entered)
     * handicaps = [int], unit = $ per stroke for this hole
     */
    function computeHole(hole, handicaps, unit) {
        const n = handicaps.length;
        const par = parseInt(hole.par, 10) || 4;
        const gross = Array.from({ length: n }, (_, i) => parseInt((hole.gross || [])[i], 10) || 0);
        const complete = gross.every(g => g > 0);
        const nr = hole.nearIdx;
        const nearIdx = (par === 3 && nr !== undefined && nr !== null && nr >= 0 && nr < n) ? nr : null;

        const hcp = handicaps.map(h => hcpStrokes(h, hole.hcpIndex));
        const netScore = gross.map((g, i) => g - hcp[i]);                   // skill-adjusted score
        const nearAdj = gross.map((g, i) => (i === nearIdx && g > 0) ? (g <= par ? -1 : 1) : 0);
        const money = netScore.map((s, i) => s + nearAdj[i]);               // score used for $

        const net = Array(n).fill(0);
        const pairs = [];
        let birdie = [], triple = [], allEqual = false, isPress = false;

        if (complete) {
            for (let i = 0; i < n; i++) {
                for (let j = i + 1; j < n; j++) {
                    const d = money[j] - money[i];
                    if (d === 0) continue;
                    const win = d > 0 ? i : j, lose = d > 0 ? j : i, k = Math.abs(d);
                    pairs.push({ from: lose, to: win, strokes: k, amount: k * unit });
                    net[win] += k * unit;
                    net[lose] -= k * unit;
                }
            }
            birdie = gross.map((g, i) => (g <= par - 1 ? i : -1)).filter(i => i >= 0);
            triple = gross.map((g, i) => (g >= par + 3 ? i : -1)).filter(i => i >= 0);
            allEqual = netScore.every(s => s === netScore[0]);
            isPress = birdie.length > 0 || triple.length > 0 || allEqual;
        }

        return {
            number: hole.number, par, unit, gross, hcp, netScore, nearIdx, nearAdj, money,
            complete, net, pairs, birdie, triple, allEqual, isPress, transfers: simplify(net)
        };
    }

    /**
     * Whole round.
     * input = { unit, handicaps: [int], holes: [hole, ...] }   (holes in play order)
     * returns { holes: [result], totals: [$], played, unit, transfers }
     */
    function computeRound(input) {
        const base = clampUnit(input.unit);
        const handicaps = (input.handicaps || []).map(h => parseInt(h, 10) || 0);
        const n = handicaps.length;
        const totals = Array(n).fill(0);
        const holes = [];
        let streak = 0, played = 0;
        (input.holes || []).forEach(hole => {
            const r = computeHole(hole, handicaps, base + streak);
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
        return { holes, totals, played, unit: base, transfers: simplify(totals) };
    }

    function formatMoney(v) {
        if (v > 0) return `+$${v}`;
        if (v < 0) return `-$${Math.abs(v)}`;
        return '$0';
    }

    return { VERSION: '1.0', MIN_UNIT, MAX_UNIT, clampUnit, hcpStrokes, simplify, computeHole, computeRound, formatMoney };
}));
