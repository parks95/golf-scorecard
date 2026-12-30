/*!
 * Stroke Skins UI adapter for the BirdieBro pilot app.
 * Requires golf-options.js and stroke-skins.js (engine) loaded first.
 * Uses this app's globals: state, saveCurrentGameState, renderLiveTotals, renderHole, saveMatchToHistory, and its DOM ids.
 * Other apps should reuse golf-options.js + stroke-skins.js and write their own adapter like this one.
 */
(function () {
    'use strict';
    const E = window.StrokeSkins;
    if (!E) return;                                   // engine missing: mode stays unavailable
    const fmt = E.formatPoints;                       // signed: +3 pts / -1.5 pts
    const pts = E.formatPts;                          // unsigned: 6 pts
    const colorOf = v => v > 0 ? 'text-emerald-400' : v < 0 ? 'text-rose-400' : 'text-slate-400';
    const name = i => state.players[i];

    function active() { return state.gameType === 'skins'; }

    function getPar(h) {
        if (state.holePars && state.holePars[h]) return state.holePars[h];
        if (state.courseHoles && state.courseHoles[h] && state.courseHoles[h].par) return parseInt(state.courseHoles[h].par, 10) || 4;
        return 4;
    }

    function getHcpIndex(h) {
        return (state.courseHoles && state.courseHoles[h] && state.courseHoles[h].handicapIndex) ? state.courseHoles[h].handicapIndex : h;
    }

    // Build engine input from this app's state.
    function compute() {
        const holes = [];
        for (let h = 1; h <= 18; h++) {
            holes.push({
                number: h,
                par: getPar(h),
                hcpIndex: getHcpIndex(h),
                gross: (state.scratchScores && state.scratchScores[h]) || [],
                nearIdx: state.nearHoles ? state.nearHoles[h] : null,
                eraserIdx: (state.eraserHoles && state.eraserHoles[h]) || [],
                longestIdx: state.longestHoles ? state.longestHoles[h] : null
            });
        }
        const r = E.computeRound({ skin: state.unitSkin, pot: state.potTotal, rules: state.rules, handicaps: state.players.map((_, i) => (state.handicaps && state.handicaps[i]) || 0), holes });
        r.byHole = {};
        r.holes.forEach(x => r.byHole[x.number] = x);
        return r;
    }

    function holeComplete(h) { return compute().byHole[h].complete; }

    const incompleteText = 'Not all scores entered. No skin is awarded for this hole. Move to next hole?';

    // ---------- setup ----------
    // Pot follows skin x 18 until the user types their own pot.
    function onSkinChange() {
        const pot = document.getElementById('potTotalInput');
        if (pot && pot.dataset.custom !== '1') pot.value = E.defaultPot(document.getElementById('unitSkinSelect').value);
        updatePotInfo();
    }

    function onPotInput() {
        const pot = document.getElementById('potTotalInput');
        if (pot) pot.dataset.custom = '1';
        updatePotInfo();
    }

    function updatePotInfo() {
        const el = document.getElementById('potPerPlayer');
        const skinEl = document.getElementById('unitSkinSelect');
        const potEl = document.getElementById('potTotalInput');
        if (!el || !skinEl || !potEl) return;
        const n = state.players.length || 1;
        const pot = E.clampPot(potEl.value, skinEl.value);
        const per = pot / n;
        el.textContent = `Per player: ${Number.isInteger(per) ? per : per.toFixed(1)} pts (${n} players)`;
    }

    function readSetup() {
        const sel = document.querySelector('input[name="gameType"]:checked');
        state.gameType = sel ? sel.value : 'sticks';
        state.unitSkin = E.clampUnit(document.getElementById('unitSkinSelect').value);
        state.potTotal = E.clampPot(document.getElementById('potTotalInput').value, state.unitSkin);
        const val = id => { const el = document.getElementById(id); return el ? el.checked : E.DEFAULT_RULES[id.replace('rule', '').toLowerCase()]; };
        state.rules = E.normalizeRules({ press: val('rulePress'), near: val('ruleNear'), eraser: val('ruleEraser'), longest: val('ruleLongest') });
        state.nearHoles = {};
        state.eraserHoles = {};
        state.longestHoles = {};
        state.holePars = {};
    }

    function ensureDefaults() {
        if (!state.nearHoles) state.nearHoles = {};
        if (!state.eraserHoles) state.eraserHoles = {};
        if (!state.longestHoles) state.longestHoles = {};
        if (!state.holePars) state.holePars = {};
        state.rules = E.normalizeRules(state.rules);
        if (!state.unitSkin) state.unitSkin = 2;
        if (state.potTotal === undefined || state.potTotal === null) state.potTotal = E.defaultPot(state.unitSkin);
    }

    // ---------- hole input ----------
    function setScore(pIdx, val) {
        const h = state.currentHole;
        if (!state.scratchScores[h]) state.scratchScores[h] = state.players.map(() => 0);
        state.scratchScores[h][pIdx] = Math.max(0, parseInt(val, 10) || 0);
        renderHole();
    }

    function stepScore(pIdx, dir) {
        const h = state.currentHole;
        if (!state.scratchScores[h]) state.scratchScores[h] = state.players.map(() => 0);
        const cur = parseInt(state.scratchScores[h][pIdx], 10) || 0;
        state.scratchScores[h][pIdx] = cur === 0 ? getPar(h) : Math.max(1, cur + dir);
        renderHole();
    }

    function toggleNear(pIdx) {
        const h = state.currentHole;
        state.nearHoles[h] = (state.nearHoles[h] === pIdx) ? null : pIdx;
        if (state.nearHoles[h] === pIdx && state.eraserHoles[h]) state.eraserHoles[h] = state.eraserHoles[h].filter(i => i !== pIdx);
        renderHole();
    }

    function toggleEraser(pIdx) {
        const h = state.currentHole;
        const list = state.eraserHoles[h] || [];
        state.eraserHoles[h] = list.includes(pIdx) ? list.filter(i => i !== pIdx) : list.concat(pIdx);
        if (state.nearHoles[h] === pIdx) state.nearHoles[h] = null;
        renderHole();
    }

    function toggleLongest(pIdx) {
        const h = state.currentHole;
        state.longestHoles[h] = (state.longestHoles[h] === pIdx) ? null : pIdx;
        renderHole();
    }

    function setPar(par) {
        const h = state.currentHole;
        state.holePars[h] = par;
        if (par !== 3) { state.nearHoles[h] = null; state.eraserHoles[h] = []; }
        if (par !== 5) state.longestHoles[h] = null;
        renderHole();
    }

    function pressReason(r) {
        const out = [];
        if (r.birdie.length) out.push(`Birdie+: ${r.birdie.map(name).join(', ')}`);
        if (r.triple.length) out.push(`Triple+: ${r.triple.map(name).join(', ')}`);
        if (r.allEqual) out.push('All square (HCP net)');
        return out.join(' · ');
    }

    function valueText(r) {
        const press = r.pressBonus > 0 ? `🔥 Press +${r.pressBonus} · ` : '🏅 ';
        return r.carryIn > 0
            ? `${press}Skin ${pts(r.skin)} + carry ${pts(r.carryIn)} = ${pts(r.value)}`
            : `${press}Skin ${pts(r.skin)}`;
    }

    function potText(potLeft) {
        return potLeft < 0 ? `Pot short by ${pts(-potLeft)}` : `Pot left: ${pts(potLeft)}`;
    }

    function renderHole() {
        const h = state.currentHole;
        const round = compute();
        const r = round.byHole[h];
        const potBefore = round.pot - (r.paidSoFar - r.paid);

        document.getElementById('holeDisplay').innerText = `HOLE ${h} / 18`;
        document.getElementById('displayPar').innerText = `Par: ${r.par}`;
        document.getElementById('displayHcpIndex').innerText = `HCP Index: ${getHcpIndex(h)}`;
        document.getElementById('sticksActionButtons').classList.add('hidden');
        document.getElementById('scoreSectionLabel').innerText = 'Strokes & Skins';

        const banner = document.getElementById('multiplierBanner');
        banner.className = r.pressBonus > 0
            ? "mt-1 py-1 px-3 rounded-lg font-black text-xs bg-rose-500/20 text-rose-400 border border-rose-500/40 flex flex-wrap items-center justify-center gap-x-2"
            : "mt-1 py-1 px-3 rounded-lg font-bold text-xs bg-slate-800 text-slate-300 border border-slate-700 flex flex-wrap items-center justify-center gap-x-2";
        banner.innerHTML = `<span>${valueText(r)}</span><span class="${potBefore < 0 ? 'text-rose-400' : 'text-slate-400'} font-semibold">${potText(potBefore)}</span>`;

        const rules = round.rules;
        const parBtn = p => `<button onclick="SSApp.setPar(${p})" class="px-2.5 py-0.5 rounded-md text-[10px] font-bold ${r.par === p ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-400 border border-slate-700'}">Par ${p}</button>`;
        let html = `<div class="flex items-center justify-between text-[10px] text-slate-400 font-semibold pb-1">
                <span>Hole Par</span><div class="flex gap-1">${parBtn(3)}${parBtn(4)}${parBtn(5)}</div></div>`;

        state.players.forEach((pName, pIdx) => {
            const g = r.gross[pIdx];
            const isNear = r.nearIdx === pIdx;
            const isEraser = r.eraserMarked.includes(pIdx);
            const isLongest = r.longestIdx === pIdx;
            const hcpBadge = r.hcp[pIdx] > 0
                ? `<span class="text-[10px] font-extrabold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-1 rounded">🎯 HCP -${r.hcp[pIdx]}</span>` : '';
            const badge = (cls, txt) => `<span class="text-[10px] font-extrabold ${cls} px-1 rounded">${txt}</span>`;
            let nearBadge = '';
            if (isNear && g > 0) {
                nearBadge = r.nearErased ? badge('text-slate-400 bg-slate-500/10 line-through', 'Near Erased')
                    : r.nearAdj[pIdx] < 0 ? badge('text-sky-400 bg-sky-500/10', 'Near Bonus -1')
                    : badge('text-orange-400 bg-orange-500/10', 'Near Penalty +1');
            }
            if (isEraser && g > 0) {
                nearBadge += r.erasedBy.includes(pIdx) ? badge('text-fuchsia-400 bg-fuchsia-500/10', '🧽 Erased Near')
                    : r.nearIdx === null ? badge('text-slate-500 bg-slate-500/10', '🧽 No near set')
                    : r.nearAdj[r.nearIdx] > 0 ? badge('text-slate-500 bg-slate-500/10', '🧽 Near penalty stays')
                    : badge('text-slate-500 bg-slate-500/10', '🧽 No par, no erase');
            }
            if (isLongest && g > 0) {
                nearBadge += r.longestAdj[pIdx] < 0 ? badge('text-sky-400 bg-sky-500/10', 'Longest Bonus -1')
                    : badge('text-orange-400 bg-orange-500/10', 'Longest Penalty +1');
            }
            if (r.winner === pIdx) nearBadge += badge('text-emerald-400 bg-emerald-500/10', `🏅 +${pts(r.value)}`);
            const adj = r.nearAdj[pIdx] + r.longestAdj[pIdx];
            const scoreInfo = (g > 0 && (r.hcp[pIdx] > 0 || adj !== 0))
                ? `<span class="text-[10px] text-slate-400">${r.hcp[pIdx] > 0 ? `Net ${r.netScore[pIdx]}` : ''}${adj !== 0 ? ` ⭐${r.skinScore[pIdx]}` : ''}</span>` : '';
            const chip = (on, onCls, fn, label) => `<button onclick="SSApp.${fn}(${pIdx})" class="px-1.5 py-0.5 rounded-md text-[10px] font-bold ${on ? onCls : 'bg-slate-800 text-slate-400 border border-slate-700'}">${label}</button>`;
            const nearBtn = (r.par === 3 && rules.near ? chip(isNear, 'bg-sky-500 text-slate-950', 'toggleNear', '📍Near') : '')
                + (r.par === 3 && rules.eraser ? chip(isEraser, 'bg-fuchsia-500 text-slate-950', 'toggleEraser', '🧽Eraser') : '')
                + (r.par === 5 && rules.longest ? chip(isLongest, 'bg-sky-500 text-slate-950', 'toggleLongest', '🚀Longest') : '');
            html += `
                    <div class="flex items-center justify-between bg-slate-950 border ${r.winner === pIdx ? 'border-emerald-500/60' : isNear ? 'border-sky-500/60' : 'border-slate-800'} rounded-lg px-2.5 py-1.5">
                        <div class="flex items-center gap-1 flex-wrap min-w-0">
                            ${nearBtn}
                            <span class="font-bold text-white text-xs truncate max-w-[80px]">${pName}</span>
                            ${hcpBadge}${nearBadge}${scoreInfo}
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            <button onclick="SSApp.stepScore(${pIdx},-1)" class="w-7 h-7 rounded-md bg-slate-800 border border-slate-700 text-white font-bold">−</button>
                            <input type="number" value="${g || ''}" onfocus="this.select()" onchange="SSApp.setScore(${pIdx}, this.value)" placeholder="-"
                                class="w-9 h-7 bg-slate-900 border border-slate-700 rounded-md text-amber-400 text-sm font-black text-center focus:outline-none">
                            <button onclick="SSApp.stepScore(${pIdx},1)" class="w-7 h-7 rounded-md bg-slate-800 border border-slate-700 text-white font-bold">+</button>
                        </div>
                    </div>`;
        });
        document.getElementById('holeScoreInputs').innerHTML = html;

        const box = document.getElementById('inlineTeamResult');
        if (r.complete) {
            const hasHcp = r.hcp.some(x => x > 0);
            const hasAdj = r.nearAdj.some(x => x !== 0) || r.longestAdj.some(x => x !== 0);
            const outcome = r.winner !== null
                ? `<div class="text-[13px] font-black text-white">🏅 ${name(r.winner)} wins <span class="text-emerald-400">${pts(r.value)}</span></div>`
                : `<div class="text-[13px] font-black text-amber-300">🤝 Tie: ${pts(r.value)} carry over</div>
                   <div class="text-[10px] text-slate-400">Tied low: ${r.tied.map(name).join(', ')}</div>`;
            const nextHtml = r.isPress
                ? `<span class="text-rose-400 font-bold">🔥 Next hole: Press (${pressReason(r)})</span>`
                : `<span class="text-slate-400">Next hole: regular</span>`;
            box.innerHTML = `
                    ${hasHcp ? `<div class="text-[10px] text-amber-300">🎯 HCP net: ${r.netScore.map((s, i) => `${name(i)} ${s}`).join(' | ')}</div>` : ''}
                    ${hasAdj ? `<div class="text-[10px] text-sky-400">⭐ Skin score: ${r.skinScore.map((s, i) => `${name(i)} ${s}`).join(' | ')}</div>` : ''}
                    ${r.nearErased ? `<div class="text-[10px] text-fuchsia-400">🧽 Near erased by ${r.erasedBy.map(name).join(', ')}</div>` : ''}
                    <div class="pt-1 text-center">${outcome}</div>
                    <div class="text-[10px] text-center ${r.potLeft < 0 ? 'text-rose-400' : 'text-slate-400'} pt-0.5">${potText(r.potLeft)}</div>
                    <div class="pt-1.5 mt-1 border-t border-slate-800 text-center text-[11px]">${nextHtml}</div>`;
            box.classList.remove('hidden');
        } else {
            box.classList.add('hidden');
        }

        renderLiveTotals();
        saveCurrentGameState();
    }

    function renderLive() {
        const round = compute();
        document.getElementById('completedHolesCount').innerText = `${round.played} / 18 Played`;
        document.getElementById('liveTotalsLabel').innerText = '🏅 Skins Won';
        document.getElementById('liveTotalsList').innerHTML = state.players.map((pName, pIdx) => {
            const v = round.won[pIdx];
            const hcp = (state.handicaps && state.handicaps[pIdx]) || 0;
            return `<div class="bg-slate-950 border border-slate-800 rounded-lg p-2 flex justify-between items-center">
                    <span class="text-xs font-semibold text-slate-300 truncate">${pName}${hcp > 0 ? ` <span class="text-[9px] text-amber-300">HCP ${hcp}</span>` : ''}</span>
                    <span class="text-xs font-bold ${v > 0 ? 'text-emerald-400' : 'text-slate-400'}">${pts(v)}</span>
                </div>`;
        }).join('') + `<div class="col-span-2 bg-slate-950 border border-slate-800 rounded-lg p-2 flex justify-between items-center text-xs">
                    <span class="font-semibold ${round.potLeft < 0 ? 'text-rose-400' : 'text-slate-300'}">${potText(round.potLeft)}</span>
                    <span class="text-slate-400">${round.carry > 0 ? `Carry ${pts(round.carry)}` : `Pot ${pts(round.pot)}`}</span>
                </div>`;
    }

    function transfersHTML(transfers) {
        if (!transfers.length) return `<div class="text-xs text-slate-400">All square. No transfers.</div>`;
        return transfers.map(t => `<div class="flex justify-between text-sm py-1"><span class="text-white font-semibold">${name(t.from)} → ${name(t.to)}</span><span class="text-emerald-400 font-black">${pts(t.amount)}</span></div>`).join('');
    }

    function renderMatrix() {
        const round = compute();
        document.getElementById('modalStandings').innerHTML = state.players.map((n, idx) => ({ n, v: round.net[idx], w: round.won[idx] }))
            .sort((a, b) => b.v - a.v)
            .map((it, rIdx) => `<div class="flex justify-between items-center bg-slate-800/30 border border-slate-800/40 px-2.5 py-1.5 rounded-lg text-xs">
                    <span class="text-slate-300 truncate font-semibold"><strong class="text-slate-500 mr-1">#${rIdx + 1}</strong>${it.n}</span>
                    <span class="font-bold ${colorOf(it.v)}">${fmt(it.v)}</span></div>`).join('') +
            `<div class="col-span-2 bg-slate-950 border border-slate-800 rounded-lg p-2"><div class="text-[10px] text-slate-400 font-bold mb-1">POINT TRANSFERS · ${potText(round.potLeft)}</div>${transfersHTML(round.transfers)}</div>`;

        document.getElementById('matrixHeaderRow').innerHTML = `
                <th class="py-1.5 px-1 font-medium w-10 text-center">Hole</th>
                <th class="py-1.5 px-1 font-medium text-center">Par/HDCP</th>
                <th class="py-1.5 px-1 font-medium text-center">Skin</th>
            ` + state.players.map(p => `<th class="py-1.5 px-1 font-medium text-right truncate max-w-[60px] pr-1">${p}</th>`).join('');

        const grossTotals = state.players.map(() => 0);
        let rows = '';
        round.holes.forEach(r => {
            const h = r.number;
            const cells = state.players.map((_, pIdx) => {
                grossTotals[pIdx] += r.gross[pIdx];
                const marks = (r.hcp[pIdx] > 0 ? '<span class="text-amber-300">•</span>' : '') + (r.nearIdx === pIdx ? (r.nearErased ? '🚫' : r.nearAdj[pIdx] < 0 ? '📍' : '⚠️') : '')
                    + (r.erasedBy.includes(pIdx) ? '🧽' : '')
                    + (r.longestIdx === pIdx ? (r.longestAdj[pIdx] < 0 ? '🚀' : '⚠️') : '');
                return `<td class="py-1 px-0.5 text-center font-mono align-middle"><div class="flex flex-col items-center leading-tight">
                        <span class="text-amber-400 font-extrabold text-[11px]">[${r.gross[pIdx] || '-'}]${marks}</span>
                        <span class="text-[10px] font-black text-emerald-400">${r.winner === pIdx ? `+${E.formatPts(r.value).replace(' pts', '')}` : ''}</span>
                    </div></td>`;
            }).join('');
            const skinCell = !r.complete ? `<span class="text-slate-600">${r.value}</span>`
                : r.winner === null ? `<span class="text-amber-300">${r.value}→</span>` : `<span>${r.value}</span>`;
            rows += `<tr class="${state.currentHole === h ? 'bg-emerald-500/10' : ''}">
                    <td class="py-1.5 px-1 font-medium text-slate-300 text-center">H${h}</td>
                    <td class="py-1.5 px-1 text-center text-slate-400 font-mono text-[10px]"><span class="text-slate-200">P${r.par}</span><span class="text-slate-600 mx-0.5">/</span>${getHcpIndex(h)}</td>
                    <td class="py-1.5 px-1 text-center font-bold ${r.pressBonus > 0 ? 'text-rose-400' : 'text-slate-400'}">${skinCell}</td>
                    ${cells}</tr>`;
        });
        document.getElementById('matrixTableBody').innerHTML = rows;
        const row = (label, vals, cls) => `<tr><td class="py-2 px-1 text-slate-300 font-bold" colspan="3">${label}</td>${vals.map(v => `<td class="py-2 px-1 text-right font-mono ${cls(v)} pr-1">${v.text}</td>`).join('')}</tr>`;
        document.getElementById('matrixTableFooter').innerHTML =
            row('Stroke Total', grossTotals.map(t => ({ text: t })), () => 'text-amber-400') +
            row('Skins Won', round.won.map(t => ({ text: pts(t) })), () => 'text-emerald-400') +
            row(`Share of Paid (${pts(round.paid)} / ${state.players.length})`, round.won.map(() => ({ text: `-${pts(round.share)}` })), () => 'text-slate-400') +
            row('Net', round.net.map(t => ({ text: fmt(t), v: t })), v => colorOf(v.v)) + `
                <tr><td class="py-1 px-1 text-[9px] text-slate-500 font-normal" colspan="${3 + state.players.length}">Skin column: value in play (→ = tie, carried) · <span class="text-amber-300">•</span> HCP stroke received · 📍 near bonus · 🚀 longest bonus · ⚠️ near/longest penalty · 🧽 eraser · 🚫 near erased</td></tr>`;
    }

    function transitionText(targetHole) {
        const r = compute().byHole[targetHole];
        return { info: `Par ${r.par} | HCP Index ${getHcpIndex(targetHole)}`, mult: valueText(r) };
    }

    function showResults() {
        const round = compute();
        const ranked = state.players.map((n, idx) => ({ name: n, points: round.net[idx], won: round.won[idx] })).sort((a, b) => b.points - a.points);
        document.getElementById('finalLeaderboard').innerHTML = ranked.map((it, index) => `
                <div class="bg-slate-900 border ${index === 0 && it.points > 0 ? 'border-amber-500/50 bg-amber-500/5' : 'border-slate-800'} rounded-xl p-3 flex justify-between items-center">
                    <div class="flex items-center space-x-2.5">
                        <span class="text-base font-black ${index === 0 ? 'text-amber-400' : 'text-slate-500'}">#${index + 1}</span>
                        <div><h3 class="font-bold text-white text-sm">${it.name}</h3>
                        <div class="text-[10px] text-slate-400">Won ${pts(it.won)} · Share -${pts(round.share)}</div></div>
                    </div>
                    <span class="text-xl font-black ${colorOf(it.points)}">${fmt(it.points)}</span>
                </div>`).join('') + `
                <div class="bg-slate-900 border border-slate-800 rounded-xl p-3 text-[11px] text-slate-300 space-y-0.5">
                    <div>Pot ${pts(round.pot)} · Skins paid ${pts(round.paid)} · <span class="${round.potLeft < 0 ? 'text-rose-400' : ''}">${potText(round.potLeft)}</span></div>
                    ${round.carry > 0 ? `<div>Unwon carry ${pts(round.carry)} stays in the pot</div>` : ''}
                    <div class="text-slate-500">Pot left is shared equally, so net = skins won - ${pts(round.share)}.</div>
                </div>
                <div class="bg-slate-900 border border-emerald-500/30 rounded-xl p-3">
                    <div class="text-[11px] font-bold text-emerald-400 uppercase mb-1">🏆 Final Point Transfers</div>
                    ${transfersHTML(round.transfers)}
                </div>`;
        saveMatchToHistory(ranked.map(it => ({ name: it.name, points: it.points })), { skins: true, transfers: round.transfers.map(t => `${name(t.from)} → ${name(t.to)} ${pts(t.amount)}`) });
        localStorage.removeItem('tvpc_golf_active_game');
    }

    window.SSApp = {
        active, ensureDefaults, readSetup, holeComplete, compute, incompleteText,
        renderHole, renderLive, renderMatrix, transitionText, showResults,
        setScore, stepScore, toggleNear, toggleEraser, toggleLongest, setPar,
        onSkinChange, onPotInput, updatePotInfo, formatPoints: fmt
    };
})();
