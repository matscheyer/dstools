javascript:(function () {
    'use strict';

    const params = new URLSearchParams(window.location.search);
    if (params.get('screen') !== 'ally' || params.get('mode') !== 'members') {
        window.location.assign(game_data.link_base_pure + 'ally&mode=members');
        return;
    }
    document.querySelectorAll('.tc-root, #tc-style').forEach(function (n) { n.remove(); });

    const MIN_WAIT = 200;
    const units = game_data.units;
    const variables = ['x', 'y'].concat(units);
    const operators = ['>', '>=', '<', '<=', '=', '!='];
    const STORAGE_KEY = 'tribeTroopCounterCsv';

    const players = [];
    $('input:radio[name=player]').each(function () {
        players.push({ id: $(this).attr('value'), name: $(this).parent().text().trim() });
    });

    let state = { mode: 'members_troops', filters: [] };
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
        if (saved) state = Object.assign(state, saved);
    } catch (e) { }
    const saveState = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

    const run = { reading: false, abort: false, csv: '', count: 0, playersSeen: 0 };

    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const modeLabel = m => m === 'members_defense' ? 'Zuhause' : 'Insgesamt';

    const css = `
    .tc-root, .tc-root * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
    .tc-backdrop {
        position: fixed; inset: 0; z-index: 99999; display: flex; align-items: center; justify-content: center;
        background: rgba(10,12,18,.62); backdrop-filter: blur(4px); padding: 16px;
        animation: tc-fade .15s ease-out;
    }
    @keyframes tc-fade { from { opacity: 0 } to { opacity: 1 } }
    @keyframes tc-pop { from { opacity: 0; transform: translateY(8px) scale(.98) } to { opacity: 1; transform: none } }
    .tc-card {
        width: 100%; max-width: 620px; max-height: 92vh; display: flex; flex-direction: column;
        background: #181b22; color: #e6e8ee; border: 1px solid #2a2f3a; border-radius: 16px;
        box-shadow: 0 24px 60px rgba(0,0,0,.55); overflow: hidden; animation: tc-pop .18s ease-out;
    }
    .tc-head { display: flex; align-items: center; justify-content: space-between; padding: 18px 22px; border-bottom: 1px solid #262b36; }
    .tc-title { font-size: 17px; font-weight: 700; margin: 0; letter-spacing: .2px; }
    .tc-sub { font-size: 12px; color: #8b93a5; margin-top: 2px; }
    .tc-x { background: transparent; border: 0; color: #8b93a5; font-size: 22px; line-height: 1; cursor: pointer; padding: 4px 8px; border-radius: 8px; }
    .tc-x:hover { background: #262b36; color: #fff; }
    .tc-body { padding: 20px 22px; overflow-y: auto; }
    .tc-section { margin-bottom: 22px; }
    .tc-label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .8px; color: #8b93a5; margin-bottom: 10px; }
    .tc-seg { display: flex; background: #11141a; border: 1px solid #262b36; border-radius: 12px; padding: 4px; gap: 4px; }
    .tc-seg button {
        flex: 1; padding: 10px 12px; border: 0; border-radius: 9px; cursor: pointer; background: transparent; color: #9aa2b4;
        font-size: 13px; font-weight: 600; transition: background .15s, color .15s;
    }
    .tc-seg button small { display: block; font-weight: 400; font-size: 11px; opacity: .75; margin-top: 2px; }
    .tc-seg button:hover { color: #fff; }
    .tc-seg button.tc-on { background: #2b3550; color: #fff; box-shadow: inset 0 0 0 1px #3d4b75; }
    .tc-row { display: flex; gap: 8px; flex-wrap: wrap; }
    .tc-input, .tc-select {
        height: 38px; padding: 0 12px; background: #11141a; color: #e6e8ee; border: 1px solid #2c3240; border-radius: 10px;
        font-size: 13px; outline: none; transition: border-color .15s, box-shadow .15s; margin: 0;
    }
    .tc-input:focus, .tc-select:focus { border-color: #3b82f6; box-shadow: 0 0 0 3px rgba(59,130,246,.22); }
    .tc-select { min-width: 96px; cursor: pointer; }
    .tc-input { flex: 1; min-width: 90px; }
    .tc-btn {
        height: 38px; padding: 0 16px; border: 0; border-radius: 10px; cursor: pointer; font-size: 13px; font-weight: 600;
        background: #262b36; color: #e6e8ee; transition: background .15s, transform .05s;
    }
    .tc-btn:hover { background: #313847; }
    .tc-btn:active { transform: scale(.98); }
    .tc-btn.tc-primary { background: linear-gradient(135deg, #3b82f6, #6366f1); color: #fff; }
    .tc-btn.tc-primary:hover { filter: brightness(1.1); }
    .tc-btn.tc-big { height: 44px; padding: 0 24px; font-size: 14px; }
    .tc-btn.tc-danger { background: #3a1f25; color: #ff8a9a; }
    .tc-btn.tc-danger:hover { background: #4a2530; }
    .tc-btn:disabled { opacity: .5; cursor: not-allowed; }
    .tc-err { color: #ff8a9a; font-size: 12px; margin-top: 8px; min-height: 0; }
    .tc-chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
    .tc-chip {
        display: inline-flex; align-items: center; gap: 8px; padding: 6px 8px 6px 12px; border-radius: 999px;
        background: #1e2a44; border: 1px solid #31426b; font-size: 13px; color: #cfe0ff;
    }
    .tc-chip b { color: #fff; font-weight: 600; }
    .tc-chip button { border: 0; background: #2b3a5e; color: #cfe0ff; width: 20px; height: 20px; border-radius: 50%; cursor: pointer; font-size: 13px; line-height: 1; padding: 0; }
    .tc-chip button:hover { background: #ef4444; color: #fff; }
    .tc-empty { margin-top: 12px; font-size: 12px; color: #6f778a; }
    .tc-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-top: 4px; }
    .tc-meta { font-size: 12px; color: #8b93a5; }
    .tc-progress-wrap { text-align: center; padding: 18px 0 6px; }
    .tc-status { font-size: 14px; margin-bottom: 14px; color: #cfd4e2; }
    .tc-bar { height: 10px; background: #11141a; border: 1px solid #262b36; border-radius: 999px; overflow: hidden; }
    .tc-bar > div { height: 100%; width: 0; background: linear-gradient(90deg, #3b82f6, #6366f1); border-radius: 999px; transition: width .2s; }
    .tc-pct { font-size: 12px; color: #8b93a5; margin: 8px 0 18px; }
    .tc-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 16px; }
    .tc-stat { background: #11141a; border: 1px solid #262b36; border-radius: 12px; padding: 12px 14px; }
    .tc-stat b { display: block; font-size: 20px; color: #fff; }
    .tc-stat span { font-size: 11px; color: #8b93a5; text-transform: uppercase; letter-spacing: .6px; }
    .tc-area {
        width: 100%; height: 240px; resize: vertical; padding: 12px; background: #0e1015; color: #b9f3c8;
        border: 1px solid #262b36; border-radius: 12px; font: 12px/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; outline: none;
        white-space: pre; overflow: auto;
    }
    .tc-actions { display: flex; gap: 8px; margin-top: 14px; flex-wrap: wrap; }
    .tc-actions .tc-spacer { flex: 1; }
    @media (max-width: 520px) { .tc-stats { grid-template-columns: 1fr 1fr 1fr; } .tc-seg { flex-direction: column; } }
    `;
    const styleEl = document.createElement('style');
    styleEl.id = 'tc-style';
    styleEl.textContent = css;
    document.head.appendChild(styleEl);

    let root = null;
    let body = null;

    function open() {
        if (root) return;
        root = document.createElement('div');
        root.className = 'tc-root';
        root.innerHTML = `
        <div class="tc-backdrop" data-act="backdrop">
            <div class="tc-card" role="dialog" aria-modal="true" aria-label="Truppen CSV">
                <div class="tc-head">
                    <div>
                        <h2 class="tc-title">Truppen exportieren</h2>
                        <div class="tc-sub">Stammesmitglieder &rarr; CSV</div>
                    </div>
                    <button class="tc-x" data-act="close" title="Schließen (Esc)">&times;</button>
                </div>
                <div class="tc-body"></div>
            </div>
        </div>`;
        document.body.appendChild(root);
        body = root.querySelector('.tc-body');
        root.addEventListener('click', onClick);
        root.addEventListener('keydown', onKey);
        document.addEventListener('keydown', onEsc);
        renderMain();
    }

    function close() {
        if (!root) return;
        run.abort = true;
        document.removeEventListener('keydown', onEsc);
        root.remove();
        root = body = null;
    }

    const onEsc = e => { if (e.key === 'Escape') close(); };

    function onKey(e) {
        if (e.key === 'Enter' && e.target && e.target.id === 'tc-val') {
            e.preventDefault();
            addFilter();
        }
    }

    function onClick(e) {
        const el = e.target.closest('[data-act]');
        if (!el) return;
        const act = el.getAttribute('data-act');
        if (act === 'backdrop') { if (e.target === el) close(); return; }
        switch (act) {
            case 'close': close(); break;
            case 'mode': state.mode = el.getAttribute('data-mode'); saveState(); renderMain(); break;
            case 'add': addFilter(); break;
            case 'del': state.filters.splice(parseInt(el.getAttribute('data-i'), 10), 1); saveState(); renderMain(); break;
            case 'read': readData(); break;
            case 'cancel': run.abort = true; break;
            case 'back': renderMain(); break;
            case 'copy': copyCsv(el); break;
            case 'download': downloadCsv(); break;
        }
    }

    function renderMain() {
        const chips = state.filters.map((f, i) =>
            `<span class="tc-chip"><b>${esc(f.variable)}</b> ${esc(f.operator)} <b>${esc(f.value)}</b>
             <button data-act="del" data-i="${i}" title="Filter entfernen">&times;</button></span>`
        ).join('');

        body.innerHTML = `
        <div class="tc-section">
            <div class="tc-label">Datenquelle</div>
            <div class="tc-seg">
                <button data-act="mode" data-mode="members_troops" class="${state.mode === 'members_troops' ? 'tc-on' : ''}">
                    Truppen insgesamt<small>alle Truppen des Dorfes</small></button>
                <button data-act="mode" data-mode="members_defense" class="${state.mode === 'members_defense' ? 'tc-on' : ''}">
                    Truppen zuhause<small>nur die im Dorf stationierten</small></button>
            </div>
        </div>
        <div class="tc-section">
            <div class="tc-label">Filter</div>
            <div class="tc-row">
                <select class="tc-select" id="tc-var">${variables.map(v => `<option>${esc(v)}</option>`).join('')}</select>
                <select class="tc-select" id="tc-op" style="min-width:70px">${operators.map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join('')}</select>
                <input class="tc-input" id="tc-val" type="text" inputmode="decimal" placeholder="Wert, z. B. 3000" autocomplete="off">
                <button class="tc-btn" data-act="add">Hinzufügen</button>
            </div>
            <div class="tc-err" id="tc-err"></div>
            ${chips
                ? `<div class="tc-chips">${chips}</div>`
                : `<div class="tc-empty">Keine Filter aktiv. Es werden alle Dörfer ausgegeben.</div>`}
        </div>
        <div class="tc-foot">
            <div class="tc-meta">${players.length} Spieler &middot; ${esc(modeLabel(state.mode))}</div>
            <button class="tc-btn tc-primary tc-big" data-act="read" ${players.length ? '' : 'disabled'}>Daten lesen</button>
        </div>`;
    }

    function renderProgress() {
        body.innerHTML = `
        <div class="tc-progress-wrap">
            <div class="tc-status" id="tc-status">Starte ...</div>
            <div class="tc-bar"><div id="tc-fill"></div></div>
            <div class="tc-pct" id="tc-pct">0 %</div>
            <button class="tc-btn tc-danger" data-act="cancel">Abbrechen</button>
        </div>`;
    }

    function updateProgress(i, name) {
        const pct = Math.round((i / players.length) * 100);
        const st = document.getElementById('tc-status');
        if (!st) return;
        st.textContent = `Spieler ${Math.min(i + 1, players.length)} von ${players.length}: ${name}`;
        document.getElementById('tc-fill').style.width = pct + '%';
        document.getElementById('tc-pct').textContent = pct + ' %';
    }

    function renderResult() {
        body.innerHTML = `
        <div class="tc-stats">
            <div class="tc-stat"><b>${run.count}</b><span>Dörfer</span></div>
            <div class="tc-stat"><b>${run.playersSeen}</b><span>Spieler</span></div>
            <div class="tc-stat"><b>${state.filters.length}</b><span>Filter</span></div>
        </div>
        <textarea class="tc-area" readonly spellcheck="false">${esc(run.csv)}</textarea>
        <div class="tc-actions">
            <button class="tc-btn" data-act="back">&larr; Zurück</button>
            <span class="tc-spacer"></span>
            <button class="tc-btn" data-act="copy">Kopieren</button>
            <button class="tc-btn tc-primary" data-act="download">Als CSV speichern</button>
        </div>`;
    }

    function addFilter() {
        const err = document.getElementById('tc-err');
        const raw = document.getElementById('tc-val').value.trim().replace(',', '.');
        const val = parseFloat(raw);
        if (raw === '' || isNaN(val)) { err.textContent = 'Bitte einen Zahlenwert eingeben.'; return; }
        state.filters.push({
            variable: document.getElementById('tc-var').value,
            operator: document.getElementById('tc-op').value,
            value: val
        });
        saveState();
        renderMain();
    }

    function copyCsv(btn) {
        const done = () => { btn.textContent = 'Kopiert ✓'; setTimeout(() => { if (btn) btn.textContent = 'Kopieren'; }, 1500); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(run.csv).then(done, fallback);
        } else fallback();
        function fallback() {
            const ta = root.querySelector('.tc-area');
            ta.select();
            document.execCommand('copy');
            done();
        }
    }

    function downloadCsv() {
        const blob = new Blob([run.csv], { type: 'text/csv;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'Truppen.csv';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }

    const sleep = ms => new Promise(r => setTimeout(r, ms));
    let lastRequest = 0;
    async function fetchPage(url) {
        const wait = MIN_WAIT - (Date.now() - lastRequest);
        if (wait > 0) await sleep(wait);
        lastRequest = Date.now();
        return $.get(url);
    }

    const formatName = name => encodeURIComponent(name).replace(new RegExp('%' + '20', 'g'), ' ');

    function unitColumns(page) {
        const map = {};
        page.find('.vis.w100 tr').each(function () {
            if (!$(this).children('th').length) return;
            const local = {};
            $(this).children('th, td').each(function (idx) {
                const html = $(this).html() || '';
                const m = html.match(/unit_([a-z]+)\.(?:png|webp|gif)/) || html.match(/unit-item-([a-z]+)/);
                if (m && units.indexOf(m[1]) > -1) local[m[1]] = idx;
            });
            if (Object.keys(local).length > Object.keys(map).length) {
                Object.keys(map).forEach(function (k) { delete map[k]; });
                Object.assign(map, local);
            }
        });
        return map;
    }

    function parseRows(html, villages) {
        const page = $('<div>').append($.parseHTML(html));
        const cols = unitColumns(page);
        const hasHeader = Object.keys(cols).length >= 3;
        page.find('.vis.w100 tr').each(function () {
            const cells = $(this).children('td');
            if (cells.length < 2) return;
            const coords = cells.eq(0).text().match(/\d+\|\d+/g);
            if (!coords) return;
            const coord = coords[coords.length - 1];
            const xy = coord.split('|');
            const values = { x: parseInt(xy[0], 10), y: parseInt(xy[1], 10) };
            units.forEach((unit, i) => {
                const idx = hasHeader ? cols[unit] : cells.length - units.length + i;
                const txt = (idx === undefined || idx < 1) ? '' : cells.eq(idx).text().trim();
                const num = parseInt(txt.replace(/\./g, ''), 10);
                values[unit] = isNaN(num) ? 0 : num;
            });
            villages[coord] = values;
        });
        return page;
    }

    function passesFilters(v) {
        return state.filters.every(f => {
            const a = v[f.variable];
            switch (f.operator) {
                case '>': return a > f.value;
                case '>=': return a >= f.value;
                case '<': return a < f.value;
                case '<=': return a <= f.value;
                case '=': return a === f.value;
                case '!=': return a !== f.value;
            }
            return true;
        });
    }

    async function readData() {
        run.reading = true;
        run.abort = false;
        renderProgress();

        const lines = ['Coords,Player,' + units.join(',') + ','];
        const seen = new Set();
        try {
            for (let i = 0; i < players.length; i++) {
                if (run.abort) break;
                const p = players[i];
                updateProgress(i, p.name);

                const villages = {};
                const firstPage = parseRows(
                    await fetchPage(`game.php?screen=ally&mode=${state.mode}&player_id=${p.id}`), villages);
                const extraUrls = [];
                firstPage.find('.paged-nav-item').each(function () {
                    const href = $(this).attr('href');
                    if (href && extraUrls.indexOf(href) < 0) extraUrls.push(href);
                });
                for (const url of extraUrls) {
                    if (run.abort) break;
                    parseRows(await fetchPage(url), villages);
                }

                Object.keys(villages).forEach(coord => {
                    const v = villages[coord];
                    if (!passesFilters(v)) return;
                    seen.add(p.id);
                    lines.push(coord + ',' + formatName(p.name) + ',' + units.map(u => v[u]).join(',') + ',');
                });
            }
        } catch (e) {
            console.error(e);
            run.reading = false;
            if (root) {
                body.innerHTML = `<div class="tc-progress-wrap">
                    <div class="tc-status" style="color:#ff8a9a">Fehler beim Laden, Details in der Konsole (F12).</div>
                    <button class="tc-btn" data-act="back">&larr; Zurück</button></div>`;
            }
            return;
        }
        run.reading = false;
        if (!root) return;
        if (run.abort) { renderMain(); return; }

        run.csv = lines.join('\n');
        run.count = lines.length - 1;
        run.playersSeen = seen.size;
        renderResult();
    }

    open();
})();
