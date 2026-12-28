/*!
 * Money Scratch UI adapter for TVPC Golf Sticks (pilot app).
 * Requires money-scratch.js (engine) loaded first.
 * Uses this app's globals: state, saveCurrentGameState, renderLiveTotals, saveMatchToHistory, and its DOM ids.
 * Other apps should reuse money-scratch.js and write their own adapter like this one.
 */
(function () {
    'use strict';
    const E = window.MoneyScratch;
    const fmt = E.formatMoney;
    const colorOf = v => v > 0 ? 'text-emerald-400' : v < 0 ? 'text-rose-400' : 'text-slate-400';
    const name = i => state.players[i];

    function active() { return state.gameType === 'money'; }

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
                nearIdx: state.nearHoles ? state.nearHoles[h] : null
            });
        }
        const r = E.computeRound({ unit: state.unitMoney, handicaps: state.players.map((_, i) => (state.handicaps && state.handicaps[i]) || 0), holes });
        r.byHole = {};
        r.holes.forEach(x => r.byHole[x.number] = x);
        return r;
    }

    function holeComplete(h) { return compute().byHole[h].complete; }

    // ---------- setup ----------
    function onGameTypeChange() {
        const sel = document.querySelector('input[name="gameType"]:checked');
        const money = !!sel && sel.value === 'money';
        document.getElementById('moneySettingsBlock').classList.toggle('hidden', !money);
        document.getElementById('carryoverBlock').classList.toggle('hidden', money);
        document.getElementById('doubleHolesBlock').classList.toggle('hidden', money);
    }

    function readSetup() {
        const sel = document.querySelector('input[name="gameType"]:checked');
        state.gameType = sel ? sel.value : 'sticks';
        state.unitMoney = E.clampUnit(document.getElementById('unitMoneySelect').value);
        state.nearHoles = {};
        state.holePars = {};
    }

    function ensureDefaults() {
        if (!state.gameType) state.gameType = 'sticks';
        if (!state.nearHoles) state.nearHoles = {};
        if (!state.holePars) state.holePars = {};
        if (!state.unitMoney) state.unitMoney = 2;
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
        renderHole();
    }

    function setPar(par) {
        const h = state.currentHole;
        state.holePars[h] = par;
        if (par !== 3) state.nearHoles[h] = null;
        renderHole();
    }

    function pressReason(r) {
        const out = [];
        if (r.birdie.length) out.push(`Birdie+: ${r.birdie.map(name).join(', ')}`);
        if (r.triple.length) out.push(`Triple+: ${r.triple.map(name).join(', ')}`);
        if (r.allEqual) out.push('All square (HCP net)');
        return out.join(' · ');
    }

    function unitText(r) {
        return r.pressBonus > 0 ? `🔥 Press +$${r.pressBonus} · $${r.unit} per stroke` : `💵 $${r.unit} per stroke`;
    }

    function renderHole() {
        const h = state.currentHole;
        const r = compute().byHole[h];

        document.getElementById('holeDisplay').innerText = `HOLE ${h} / 18`;
        document.getElementById('displayPar').innerText = `Par: ${r.par}`;
        document.getElementById('displayHcpIndex').innerText = `HCP Index: ${getHcpIndex(h)}`;
        document.getElementById('sticksActionButtons').classList.add('hidden');
        document.getElementById('scoreSectionLabel').innerText = 'Strokes & Money';

        const banner = document.getElementById('multiplierBanner');
        banner.className = r.pressBonus > 0
            ? "mt-1 py-1 px-3 rounded-lg font-black text-xs bg-rose-500/20 text-rose-400 border border-rose-500/40"
            : "mt-1 py-1 px-3 rounded-lg font-bold text-xs bg-slate-800 text-slate-300 border border-slate-700";
        banner.innerHTML = unitText(r);

        const parBtn = p => `<button onclick="MSApp.setPar(${p})" class="px-2.5 py-0.5 rounded-md text-[10px] font-bold ${r.par === p ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-400 border border-slate-700'}">Par ${p}</button>`;
        let html = `<div class="flex items-center justify-between text-[10px] text-slate-400 font-semibold pb-1">
                <span>Hole Par</span><div class="flex gap-1">${parBtn(3)}${parBtn(4)}${parBtn(5)}</div></div>`;

        state.players.forEach((pName, pIdx) => {
            const g = r.gross[pIdx];
            const isNear = r.nearIdx === pIdx;
            const hcpBadge = r.hcp[pIdx] > 0
                ? `<span class="text-[10px] font-extrabold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-1 rounded">🎯 HCP -${r.hcp[pIdx]}</span>` : '';
            let nearBadge = '';
            if (isNear && g > 0) {
                nearBadge = r.nearAdj[pIdx] < 0
                    ? `<span class="text-[10px] font-extrabold text-sky-400 bg-sky-500/10 px-1 rounded">Near Bonus -1</span>`
                    : `<span class="text-[10px] font-extrabold text-orange-400 bg-orange-500/10 px-1 rounded">Near Penalty +1</span>`;
            }
            const scoreInfo = (g > 0 && (r.hcp[pIdx] > 0 || r.nearAdj[pIdx] !== 0))
                ? `<span class="text-[10px] text-slate-400">${r.hcp[pIdx] > 0 ? `Net ${r.netScore[pIdx]}` : ''}${r.nearAdj[pIdx] !== 0 ? ` 💰${r.money[pIdx]}` : ''}</span>` : '';
            const nearBtn = r.par === 3
                ? `<button onclick="MSApp.toggleNear(${pIdx})" class="px-1.5 py-0.5 rounded-md text-[10px] font-bold ${isNear ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-400 border border-slate-700'}">📍Near</button>` : '';
            html += `
                    <div class="flex items-center justify-between bg-slate-950 border ${isNear ? 'border-sky-500/60' : 'border-slate-800'} rounded-lg px-2.5 py-1.5">
                        <div class="flex items-center gap-1.5 flex-wrap min-w-0">
                            ${nearBtn}
                            <span class="font-bold text-white text-xs truncate max-w-[80px]">${pName}</span>
                            ${hcpBadge}${nearBadge}${scoreInfo}
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            <button onclick="MSApp.stepScore(${pIdx},-1)" class="w-7 h-7 rounded-md bg-slate-800 border border-slate-700 text-white font-bold">−</button>
                            <input type="number" value="${g || ''}" onfocus="this.select()" onchange="MSApp.setScore(${pIdx}, this.value)" placeholder="-"
                                class="w-9 h-7 bg-slate-900 border border-slate-700 rounded-md text-amber-400 text-sm font-black text-center focus:outline-none">
                            <button onclick="MSApp.stepScore(${pIdx},1)" class="w-7 h-7 rounded-md bg-slate-800 border border-slate-700 text-white font-bold">+</button>
                        </div>
                    </div>`;
        });
        document.getElementById('holeScoreInputs').innerHTML = html;

        const box = document.getElementById('inlineTeamResult');
        if (r.complete) {
            const transfersHtml = r.transfers.length
                ? r.transfers.map(t => `<div class="text-[12px] font-bold text-white">💸 ${name(t.from)} → ${name(t.to)} <span class="text-emerald-400">$${t.amount}</span></div>`).join('')
                : `<div class="text-[11px] text-slate-400">No money moves on this hole</div>`;
            const netHtml = r.net.map((v, i) => `<span class="${colorOf(v)}">${name(i)} ${fmt(v)}</span>`).join(' | ');
            const pairsHtml = r.pairs.map(p => `<div>${name(p.from)} → ${name(p.to)}: ${p.strokes} stroke${p.strokes > 1 ? 's' : ''} × $${r.unit} = $${p.amount}</div>`).join('') || '<div>All square</div>';
            const hasHcp = r.hcp.some(x => x > 0);
            const hasNear = r.nearAdj.some(x => x !== 0);
            const nextHtml = r.isPress
                ? `<span class="text-rose-400 font-bold">🔥 Next hole Press (${pressReason(r)})</span>`
                : `<span class="text-slate-400">Next hole: regular</span>`;
            box.innerHTML = `
                    ${hasHcp ? `<div class="text-[10px] text-amber-300">🎯 HCP net: ${r.netScore.map((s, i) => `${name(i)} ${s}`).join(' | ')}</div>` : ''}
                    ${hasNear ? `<div class="text-[10px] text-sky-400">💰 Money score: ${r.money.map((s, i) => `${name(i)} ${s}`).join(' | ')}</div>` : ''}
                    <div class="pt-1">${transfersHtml}</div>
                    <div class="text-[10px] pt-1">${netHtml}</div>
                    <details class="text-[10px] text-slate-500 pt-1"><summary class="cursor-pointer">Pair details</summary>${pairsHtml}</details>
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
        document.getElementById('liveTotalsLabel').innerText = '💵 Live Money';
        document.getElementById('liveTotalsList').innerHTML = state.players.map((pName, pIdx) => {
            const v = round.totals[pIdx];
            const hcp = (state.handicaps && state.handicaps[pIdx]) || 0;
            return `<div class="bg-slate-950 border border-slate-800 rounded-lg p-2 flex justify-between items-center">
                    <span class="text-xs font-semibold text-slate-300 truncate">${pName}${hcp > 0 ? ` <span class="text-[9px] text-amber-300">HCP ${hcp}</span>` : ''}</span>
                    <span class="text-xs font-bold ${colorOf(v)}">${fmt(v)}</span>
                </div>`;
        }).join('');
    }

    function transfersHTML(transfers) {
        if (!transfers.length) return `<div class="text-xs text-slate-400">All square. No payments.</div>`;
        return transfers.map(t => `<div class="flex justify-between text-sm py-1"><span class="text-white font-semibold">${name(t.from)} → ${name(t.to)}</span><span class="text-emerald-400 font-black">$${t.amount}</span></div>`).join('');
    }

    function renderMatrix() {
        const round = compute();
        document.getElementById('modalStandings').innerHTML = state.players.map((n, idx) => ({ n, v: round.totals[idx] }))
            .sort((a, b) => b.v - a.v)
            .map((it, rIdx) => `<div class="flex justify-between items-center bg-slate-800/30 border border-slate-800/40 px-2.5 py-1.5 rounded-lg text-xs">
                    <span class="text-slate-300 truncate font-semibold"><strong class="text-slate-500 mr-1">#${rIdx + 1}</strong>${it.n}</span>
                    <span class="font-bold ${colorOf(it.v)}">${fmt(it.v)}</span></div>`).join('') +
            `<div class="col-span-2 bg-slate-950 border border-slate-800 rounded-lg p-2"><div class="text-[10px] text-slate-400 font-bold mb-1">SETTLE NOW</div>${transfersHTML(round.transfers)}</div>`;

        document.getElementById('matrixHeaderRow').innerHTML = `
                <th class="py-1.5 px-1 font-medium w-10 text-center">Hole</th>
                <th class="py-1.5 px-1 font-medium text-center">Par/HDCP</th>
                <th class="py-1.5 px-1 font-medium text-center">$/stk</th>
            ` + state.players.map(p => `<th class="py-1.5 px-1 font-medium text-right truncate max-w-[60px] pr-1">${p}</th>`).join('');

        const grossTotals = state.players.map(() => 0);
        let rows = '';
        round.holes.forEach(r => {
            const h = r.number;
            const cells = state.players.map((_, pIdx) => {
                grossTotals[pIdx] += r.gross[pIdx];
                const v = r.net[pIdx];
                const marks = (r.hcp[pIdx] > 0 ? '<span class="text-amber-300">•</span>' : '') + (r.nearIdx === pIdx ? (r.nearAdj[pIdx] < 0 ? '📍' : '⚠️') : '');
                return `<td class="py-1 px-0.5 text-center font-mono align-middle"><div class="flex flex-col items-center leading-tight">
                        <span class="text-amber-400 font-extrabold text-[11px]">[${r.gross[pIdx] || '-'}]${marks}</span>
                        <span class="text-[10px] font-black ${r.complete ? colorOf(v) : ''}">${r.complete ? fmt(v) : ''}</span>
                    </div></td>`;
            }).join('');
            rows += `<tr class="${state.currentHole === h ? 'bg-emerald-500/10' : ''}">
                    <td class="py-1.5 px-1 font-medium text-slate-300 text-center">H${h}</td>
                    <td class="py-1.5 px-1 text-center text-slate-400 font-mono text-[10px]"><span class="text-slate-200">P${r.par}</span><span class="text-slate-600 mx-0.5">/</span>${getHcpIndex(h)}</td>
                    <td class="py-1.5 px-1 text-center font-bold ${r.pressBonus > 0 ? 'text-rose-400' : 'text-slate-500'}">$${r.unit}</td>
                    ${cells}</tr>`;
        });
        document.getElementById('matrixTableBody').innerHTML = rows;
        document.getElementById('matrixTableFooter').innerHTML = `
                <tr><td class="py-2 px-1 text-slate-300 font-bold" colspan="3">Stroke Total</td>${grossTotals.map(t => `<td class="py-2 px-1 text-right font-mono text-amber-400 pr-1">${t}</td>`).join('')}</tr>
                <tr><td class="py-2 px-1 text-slate-300 font-bold" colspan="3">Money Total</td>${round.totals.map(t => `<td class="py-2 px-1 text-right font-mono ${colorOf(t)} pr-1">${fmt(t)}</td>`).join('')}</tr>
                <tr><td class="py-1 px-1 text-[9px] text-slate-500 font-normal" colspan="${3 + state.players.length}"><span class="text-amber-300">•</span> HCP stroke received · 📍 near bonus · ⚠️ near penalty</td></tr>`;
    }

    function transitionText(targetHole) {
        const r = compute().byHole[targetHole];
        return { info: `Par ${r.par} | HCP Index ${getHcpIndex(targetHole)}`, mult: unitText(r) };
    }

    function showResults() {
        const round = compute();
        const ranked = state.players.map((n, idx) => ({ name: n, points: round.totals[idx] })).sort((a, b) => b.points - a.points);
        document.getElementById('finalLeaderboard').innerHTML = ranked.map((it, index) => `
                <div class="bg-slate-900 border ${index === 0 && it.points > 0 ? 'border-amber-500/50 bg-amber-500/5' : 'border-slate-800'} rounded-xl p-3 flex justify-between items-center">
                    <div class="flex items-center space-x-2.5">
                        <span class="text-base font-black ${index === 0 ? 'text-amber-400' : 'text-slate-500'}">#${index + 1}</span>
                        <h3 class="font-bold text-white text-sm">${it.name}</h3>
                    </div>
                    <span class="text-xl font-black ${colorOf(it.points)}">${fmt(it.points)}</span>
                </div>`).join('') + `
                <div class="bg-slate-900 border border-emerald-500/30 rounded-xl p-3">
                    <div class="text-[11px] font-bold text-emerald-400 uppercase mb-1">💸 Final Settlement</div>
                    ${transfersHTML(round.transfers)}
                </div>`;
        saveMatchToHistory(ranked, { money: true, transfers: round.transfers.map(t => `${name(t.from)} → ${name(t.to)} $${t.amount}`) });
        localStorage.removeItem('tvpc_golf_active_game');
    }

    window.MSApp = {
        active, ensureDefaults, readSetup, onGameTypeChange, holeComplete, compute,
        renderHole, renderLive, renderMatrix, transitionText, showResults,
        setScore, stepScore, toggleNear, setPar, formatMoney: fmt
    };
})();
