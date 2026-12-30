/*!
 * Stroke Skins engine v1.0 (pure logic, no DOM, no app state)
 * Works in the browser (window.StrokeSkins) and Node (module.exports).
 * Requires golf-options.js (shared handicap / optional-rule helpers) loaded first.
 *
 * Core rules
 *  1. Every hole is worth a skin (1 ~ 10 pts, set at game start).
 *  2. Hole score = gross - HCP strokes + near adjustment + longest adjustment.
 *  3. The SOLE lowest hole score wins the hole value = skin (+ press) + carried skins.
 *  4. A tie for lowest carries the whole hole value to the next hole (simple addition).
 *  5. An unfinished hole (not all scores entered) awards nothing and adds nothing to the carry;
 *     the existing carry waits for the next finished hole. It also resets the press streak.
 *  6. Pot: a total the group puts in at the start. Pot left = pot - skins paid so far.
 *     Skins still carried after the last hole simply stay in the pot.
 *  7. Settlement: everyone gets back an equal share of what is left in the pot, so
 *     net = skins won - (total skins paid / players). The pot amount cancels out.
 *     Transfers are simplified and sorted by payer.
 *
 * Optional rules are the same as Stroke Points (see golf-options.js). Press here means the
 * NEXT hole's skin goes up 1 pt per consecutive trigger.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./golf-options.js'));
    else if (root.GolfOptions) root.StrokeSkins = factory(root.GolfOptions);
}(typeof self !== 'undefined' ? self : this, function (G) {
    'use strict';

    const { MIN_UNIT, MAX_UNIT, DEFAULT_RULES, normalizeRules, clampUnit, hcpStrokes, simplify, round2 } = G;
    const HOLES = 18;

    function defaultPot(skin) { return clampUnit(skin) * HOLES; }

    function clampPot(p, skin) {
        const v = parseFloat(p);
        return (isFinite(v) && v >= 0) ? round2(v) : defaultPot(skin);
    }

    /**
     * One hole.
     * hole = { number, par, hcpIndex, gross: [int], nearIdx, eraserIdx: [int], longestIdx }
     * skin = skin for this hole including press, carryIn = skins carried into this hole
     */
    function computeHole(hole, handicaps, skin, carryIn, rules) {
        const s = G.scoreHole(hole, handicaps, rules);
        const p = G.pressCheck(s, rules);
        const n = handicaps.length;
        const value = skin + carryIn;
        const won = Array(n).fill(0);
        let winner = null, tied = [], carryOut = carryIn;
        if (s.complete) {
            const low = Math.min(...s.score);
            const best = s.score.map((x, i) => (x === low ? i : -1)).filter(i => i >= 0);
            if (best.length === 1) {
                winner = best[0];
                won[winner] = value;
                carryOut = 0;
            } else {
                tied = best;
                carryOut = value;
            }
        }
        return {
            number: hole.number, par: s.par, skin, carryIn, value, winner, tied, carryOut, won,
            paid: winner === null ? 0 : value,
            gross: s.gross, hcp: s.hcp, netScore: s.netScore, skinScore: s.score,
            nearIdx: s.nearIdx, eraserMarked: s.eraserMarked, erasedBy: s.erasedBy, nearErased: s.nearErased,
            nearAdj: s.nearAdj, longestIdx: s.longestIdx, longestAdj: s.longestAdj,
            complete: s.complete, birdie: p.birdie, triple: p.triple, allEqual: p.allEqual, isPress: p.isPress
        };
    }

    // Exact shares rounded to 2 decimals; the rounding remainder goes to the largest value
    // so the list still sums to zero.
    function zeroSum(values) {
        const r = values.map(round2);
        const diff = round2(r.reduce((a, b) => a + b, 0));
        if (diff !== 0 && r.length) {
            let k = 0;
            r.forEach((v, i) => { if (Math.abs(v) > Math.abs(r[k])) k = i; });
            r[k] = round2(r[k] - diff);
        }
        return r;
    }

    /**
     * Whole round.
     * input = { skin, pot, handicaps: [int], holes: [hole, ...], rules }   (holes in play order)
     * returns { holes: [result], skin, pot, perPlayer, rules, played, won: [pts], paid,
     *           potLeft, potShort, carry, share, net: [pts], transfers }
     */
    function computeRound(input) {
        const base = clampUnit(input.skin);
        const pot = clampPot(input.pot, base);
        const rules = normalizeRules(input.rules);
        const handicaps = (input.handicaps || []).map(h => parseInt(h, 10) || 0);
        const n = handicaps.length;
        const won = Array(n).fill(0);
        const holes = [];
        let streak = 0, carry = 0, paid = 0, played = 0;
        (input.holes || []).forEach(hole => {
            const r = computeHole(hole, handicaps, base + streak, carry, rules);
            r.pressBonus = streak;
            if (r.complete) {
                played++;
                r.won.forEach((v, i) => won[i] += v);
                paid += r.paid;
                carry = r.carryOut;
                streak = r.isPress ? streak + 1 : 0;
            } else {
                streak = 0;
            }
            r.paidSoFar = paid;
            r.potLeft = round2(pot - paid);
            holes.push(r);
        });
        const share = n ? paid / n : 0;
        const net = zeroSum(won.map(w => w - share));
        const potLeft = round2(pot - paid);
        return {
            holes, skin: base, pot, perPlayer: n ? round2(pot / n) : 0, rules, played, won, paid,
            potLeft, potShort: potLeft < 0 ? -potLeft : 0, carry, share: round2(share), net,
            transfers: simplify(net)
        };
    }

    // "6 pts", "3.33 pts" (at most 2 decimals, no sign).
    function formatPts(v) { return `${round2(v)} pts`; }

    return {
        VERSION: '1.0', HOLES, MIN_UNIT, MAX_UNIT, DEFAULT_RULES, normalizeRules, clampUnit, clampPot,
        defaultPot, hcpStrokes, simplify, computeHole, computeRound, formatPoints: G.formatPoints, formatPts
    };
}));
