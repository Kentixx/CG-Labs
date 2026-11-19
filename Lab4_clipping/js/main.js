const $ = id => document.getElementById(id);

const EXAMPLE_WIN = { xmin: -5, ymin: -3, xmax: 6, ymax: 4 };
const EXAMPLE_SEGS = [
    [-2, -1, 4, 2], [-9, 1, -7, 3], [-8, -1, 2, 5], [-8, 3, -3, 8],
    [0, -6, 0, 7], [-7, -2, 9, -2], [3, 5, 9, 1], [7, -4, 9, -1],
];
const EXAMPLE_POLY = [[-8, 0], [-2, 6], [5, 5], [8, -1], [1, -6]];

const state = {
    mode: 'seg',
    alg: 'lb',
    segs: [],
    poly: [],
    win: { ...EXAMPLE_WIN },
    sel: 0,
    results: {},
    polyRes: null,
    stepIdx: 0,
    playing: false,
    timer: null,
    draw: false,
    snap: true,
    pending: null,
    hover: null,
};

const grid = new GridView($('canvas'));
const SEG_KEYS = Object.keys(SEG_ALGS);

// ---------- ввод / вывод данных ----------

const numRe = /[-+−]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
const parseNums = text => (text.replace(/,/g, '.').match(numRe) || []).map(s => Number(s.replace('−', '-')));

function readWin() {
    const g = id => { const v = Number($(id).value); return Number.isFinite(v) ? v : 0; };
    let a = g('xmin'), b = g('xmax'), c = g('ymin'), d = g('ymax');
    state.win = { xmin: Math.min(a, b), xmax: Math.max(a, b), ymin: Math.min(c, d), ymax: Math.max(c, d) };
}

function writeWin() {
    for (const k of ['xmin', 'ymin', 'xmax', 'ymax']) $(k).value = fmt(state.win[k]).replace('−', '-');
}

function readData() {
    readWin();
    let extra = 0;
    if (state.mode === 'seg') {
        const n = parseNums($('segText').value);
        state.segs = [];
        for (let i = 0; i + 3 < n.length; i += 4) state.segs.push(n.slice(i, i + 4));
        extra = n.length % 4;
    } else if (state.mode === 'poly') {
        const n = parseNums($('polyText').value);
        state.poly = [];
        for (let i = 0; i + 1 < n.length; i += 2) state.poly.push(n.slice(i, i + 2));
        extra = n.length % 2;
    }
    return extra;
}

const num = v => fmt(v, 4).replace('−', '-');

function writeText() {
    $('segText').value = state.segs.map(s => s.map(num).join(' ')).join('\n');
    $('polyText').value = state.poly.map(p => p.map(num).join(' ')).join('\n');
}

function setStatus(text, bad = false) {
    const el = $('status');
    el.textContent = text;
    el.classList.toggle('bad', bad);
}

// ---------- построение ----------

const cur = () => state.mode === 'seg' ? (state.results[state.alg] || [])[state.sel] : state.polyRes;

function build(fit = false) {
    stop();
    const extra = readData();
    let msg = extra ? 'Лишние числа в конце списка пропущены.' : '';
    let bad = false;
    if (state.mode === 'seg') {
        state.results = {};
        for (const k of SEG_KEYS) state.results[k] = state.segs.map(s => SEG_ALGS[k].run(...s, state.win));
        if (state.sel >= state.segs.length) state.sel = Math.max(0, state.segs.length - 1);
    } else {
        state.polyRes = state.poly.length ? sutherlandHodgman(state.poly, state.win) : null;
        if (state.poly.length && !isConvex(state.poly)) { msg = 'Многоугольник невыпуклый — алгоритм рассчитан на выпуклые.'; bad = true; }
    }
    const res = cur();
    state.stepIdx = res ? res.steps.length - 1 : 0;
    setStatus(msg, bad);
    if (fit) fitView();
    renderTabs();
    renderPick();
    renderTable();
    renderResults();
    update();
}

function fitView() {
    readWin();
    const w = state.win;
    let x0 = w.xmin, y0 = w.ymin, x1 = w.xmax, y1 = w.ymax;
    const pts = state.mode === 'seg' ? state.segs.flatMap(s => [[s[0], s[1]], [s[2], s[3]]]) : state.poly;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    grid.fit(x0, y0, x1, y1);
}

// ---------- рисование сцены ----------

function paintScene(ctx, view, c) {
    const S = (x, y) => view.toScreen(x, y);
    const res = cur();
    const step = res ? res.steps[state.stepIdx] : null;
    const animating = res && state.stepIdx < res.steps.length - 1;
    const win = state.win;
    const colWin = c('--win'), colOrig = c('--orig'), colVis = c('--vis'), colHl = c('--hl'), colGhost = c('--ghost');

    const path = (pts, close) => {
        ctx.beginPath();
        pts.forEach((p, i) => { const [sx, sy] = S(p[0], p[1]); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
        if (close) ctx.closePath();
    };
    const seg = (a, b) => { const [x1, y1] = S(a[0], a[1]), [x2, y2] = S(b[0], b[1]); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
    const dot = (x, y, r, fill) => { const [sx, sy] = S(x, y); ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill(); };
    const label = (x, y, text, color, dx = 7, dy = -7) => {
        const [sx, sy] = S(x, y);
        ctx.font = '600 12px "IBM Plex Sans", sans-serif';
        ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillText(text, sx + dx, sy + dy);
    };

    // окно
    const [wx0, wy0] = S(win.xmin, win.ymax), [wx1, wy1] = S(win.xmax, win.ymin);
    ctx.fillStyle = colWin; ctx.globalAlpha = 0.07;
    ctx.fillRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = colWin; ctx.lineWidth = 2;
    ctx.strokeRect(wx0, wy0, wx1 - wx0, wy1 - wy0);

    // подсвеченная граница окна (бесконечная прямая)
    const edge = step && animating ? step.edge : null;
    if (edge) {
        ctx.strokeStyle = colHl; ctx.lineWidth = 2; ctx.setLineDash([7, 4]);
        if (edge === 'L' || edge === 'R') { const [sx] = S(edge === 'L' ? win.xmin : win.xmax, 0); ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, view.h); ctx.stroke(); }
        else { const [, sy] = S(0, edge === 'B' ? win.ymin : win.ymax); ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(view.w, sy); ctx.stroke(); }
        ctx.setLineDash([]);
    }

    if (state.mode === 'seg') {
        state.segs.forEach((s, i) => {
            const r = (state.results[state.alg] || [])[i];
            if (!r) return;
            const isSel = i === state.sel;
            const live = isSel && animating;
            ctx.lineCap = 'round';
            // исходный отрезок
            ctx.strokeStyle = colOrig; ctx.lineWidth = isSel ? 2.2 : 1.4;
            if (live) ctx.globalAlpha = 0.55;
            seg([s[0], s[1]], [s[2], s[3]]);
            ctx.globalAlpha = 1;
            // видимая часть
            const vis = live ? step.seg : r.seg;
            if (vis) { ctx.strokeStyle = colVis; ctx.lineWidth = 4; seg([vis[0], vis[1]], [vis[2], vis[3]]); }
            ctx.lineCap = 'butt';
            dot(s[0], s[1], 3.5, colOrig); dot(s[2], s[3], 3.5, colOrig);
            label(s[0], s[1], String(i + 1), isSel ? colHl : colOrig);
            if (live) for (const p of step.pts) { dot(p[0], p[1], 5, colHl); if (p[2]) label(p[0], p[1], p[2], colHl, 8, -8); }
        });
    } else if (state.poly.length) {
        const poly = state.poly;
        ctx.strokeStyle = colOrig; ctx.lineWidth = 1.6;
        ctx.fillStyle = colOrig; ctx.globalAlpha = 0.07;
        path(poly, true); ctx.fill(); ctx.globalAlpha = 1;
        path(poly, true); ctx.stroke();
        poly.forEach((p, i) => { dot(p[0], p[1], 3.5, colOrig); label(p[0], p[1], String(i + 1), colOrig); });

        if (step && animating && step.edge) {
            // вход текущей стадии
            ctx.strokeStyle = colGhost; ctx.lineWidth = 2; ctx.setLineDash([3, 4]);
            path(step.input, true); ctx.stroke(); ctx.setLineDash([]);
            // выход, накопленный на этой стадии
            if (step.out.length) {
                ctx.strokeStyle = colVis; ctx.lineWidth = 4; ctx.lineJoin = 'round';
                path(step.out, step.out.length > 2 && step.cur && step.cur[1] === step.input[step.input.length - 1]); ctx.stroke();
                for (const p of step.out) dot(p[0], p[1], 4, colVis);
            }
            if (step.cur) { ctx.strokeStyle = colHl; ctx.lineWidth = 2.5; seg(step.cur[0], step.cur[1]); }
            for (const p of step.pts) { dot(p[0], p[1], 5, colHl); label(p[0], p[1], p[2], colHl, 8, -8); }
        } else if (res && res.poly.length) {
            ctx.fillStyle = colVis; ctx.globalAlpha = 0.28;
            path(res.poly, true); ctx.fill(); ctx.globalAlpha = 1;
            ctx.strokeStyle = colVis; ctx.lineWidth = 4; ctx.lineJoin = 'round';
            path(res.poly, true); ctx.stroke();
            for (const p of res.poly) dot(p[0], p[1], 4, colVis);
        }
    }

    // углы окна
    ctx.fillStyle = colWin;
    for (const [x, y] of [[win.xmin, win.ymin], [win.xmax, win.ymin], [win.xmax, win.ymax], [win.xmin, win.ymax]]) {
        const [sx, sy] = S(x, y); ctx.fillRect(sx - 4, sy - 4, 8, 8);
    }

    // построение мышью
    if (state.draw && state.hover) {
        const h = state.hover;
        if (state.pending) {
            ctx.strokeStyle = colOrig; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
            seg(state.pending, h); ctx.setLineDash([]);
            dot(state.pending[0], state.pending[1], 5, colHl);
        }
        dot(h[0], h[1], 3, colHl);
    }
}

grid.onPaint = paintScene;

// ---------- таблицы и панель шагов ----------

function algList() {
    return state.mode === 'seg'
        ? SEG_KEYS.map(k => ({ key: k, name: SEG_ALGS[k].name, extra: SEG_ALGS[k].extra }))
        : [{ key: 'sh', name: 'Сазерленд–Ходжмен' }];
}

function renderTabs() {
    const box = $('algTabs');
    box.innerHTML = '';
    for (const a of algList()) {
        const b = document.createElement('button');
        b.className = 'algTab' + (a.key === state.alg || state.mode === 'poly' ? ' active' : '');
        b.textContent = a.name + (a.extra ? ' (доп.)' : '');
        b.onclick = () => {
            if (state.mode === 'poly') return;
            stop();
            state.alg = a.key;
            const r = cur();
            state.stepIdx = r ? r.steps.length - 1 : 0;
            renderTabs(); renderPick(); renderTable(); renderResults(); update();
        };
        box.appendChild(b);
    }
}

function renderPick() {
    const box = $('pickBox');
    box.classList.toggle('hidden', state.mode !== 'seg' || !state.segs.length);
    if (state.mode !== 'seg') return;
    const sel = $('segSelect');
    sel.innerHTML = state.segs.map((s, i) => `<option value="${i}">${i + 1}:  ${pt(s[0], s[1])} — ${pt(s[2], s[3])}</option>`).join('');
    sel.value = state.sel;
    const r = cur();
    $('pickStatus').textContent = r ? (r.seg ? 'виден' : 'отброшен') : '';
}

function renderTable() {
    const table = $('stepsTable'), info = $('algInfo'), res = cur();
    table.innerHTML = '';
    info.innerHTML = '';
    if (!res) return;
    res.info.forEach(line => { const li = document.createElement('li'); li.textContent = line; info.appendChild(li); });
    const thead = document.createElement('thead');
    thead.innerHTML = '<tr>' + res.columns.map(c => `<th>${c.label}</th>`).join('') + '</tr>';
    const tbody = document.createElement('tbody');
    res.steps.forEach((s, i) => {
        const tr = document.createElement('tr');
        tr.dataset.i = i;
        tr.innerHTML = res.columns.map(c => `<td${c.left ? ' class="l"' : ''}>${s[c.key] ?? ''}</td>`).join('');
        tbody.appendChild(tr);
    });
    tbody.onclick = e => {
        const tr = e.target.closest('tr');
        if (!tr) return;
        stop();
        state.stepIdx = Number(tr.dataset.i);
        update();
    };
    table.append(thead, tbody);
}

function renderResults() {
    const t = $('resTable');
    if (state.mode === 'seg') {
        const rs = state.results[state.alg] || [];
        let html = '<thead><tr><th>№</th><th>Исходный отрезок</th><th>Видимая часть</th><th>Сравнений</th><th>Делений</th><th>Итераций</th></tr></thead><tbody>';
        rs.forEach((r, i) => {
            const s = state.segs[i];
            html += `<tr data-i="${i}"${i === state.sel ? ' class="current"' : ''}><td>${i + 1}</td><td>${pt(s[0], s[1])} — ${pt(s[2], s[3])}</td>`
                + `<td>${r.seg ? `${pt(r.seg[0], r.seg[1])} — ${pt(r.seg[2], r.seg[3])}` : 'вне окна'}</td><td>${r.cmp}</td><td>${r.div}</td><td>${r.iter}</td></tr>`;
        });
        t.innerHTML = html + '</tbody>';
        t.tBodies[0].onclick = e => {
            const tr = e.target.closest('tr');
            if (!tr) return;
            stop();
            state.sel = Number(tr.dataset.i);
            const r = cur();
            state.stepIdx = r.steps.length - 1;
            renderPick(); renderTable(); renderResults(); update();
        };
    } else {
        const r = state.polyRes;
        let html = '<thead><tr><th>№</th><th>x</th><th>y</th></tr></thead><tbody>';
        if (r) r.poly.forEach((p, i) => { html += `<tr><td>${i + 1}</td><td>${fmt(p[0])}</td><td>${fmt(p[1])}</td></tr>`; });
        if (r && !r.poly.length) html += '<tr><td colspan="3">многоугольник вне окна</td></tr>';
        t.innerHTML = html + '</tbody>';
        t.tBodies[0].onclick = null;
    }
}

function update() {
    grid.draw();
    updateStepUI();
}

function updateStepUI() {
    const res = cur(), n = res ? res.steps.length : 0;
    $('stepInfo').textContent = n ? `Шаг ${state.stepIdx + 1} из ${n}` : '';
    const tbody = $('stepsTable').tBodies[0];
    if (tbody) {
        const prev = tbody.querySelector('tr.current');
        if (prev) prev.classList.remove('current');
        const tr = tbody.rows[state.stepIdx];
        if (tr) {
            tr.classList.add('current');
            const wrap = tr.closest('.tableWrap');
            wrap.scrollTop = Math.max(0, tr.offsetTop - wrap.clientHeight / 2);
        }
    }
    $('playBtn').textContent = state.playing ? '⏸ Пауза' : '▶ Проиграть';
    ['firstBtn', 'prevBtn', 'nextBtn', 'lastBtn', 'playBtn'].forEach(id => { $(id).disabled = !n; });
}

// ---------- анимация ----------

function goTo(i) {
    const res = cur();
    if (!res) return;
    state.stepIdx = Math.min(res.steps.length - 1, Math.max(0, i));
    update();
}

function stop() {
    state.playing = false;
    clearTimeout(state.timer);
}

function tick() {
    const res = cur();
    if (!state.playing || !res) return;
    if (state.stepIdx >= res.steps.length - 1) { stop(); update(); return; }
    goTo(state.stepIdx + 1);
    state.timer = setTimeout(tick, 1000 / Number($('speed').value) * 1.6);
}

function play() {
    const res = cur();
    if (!res) return;
    if (state.playing) { stop(); update(); return; }
    if (state.stepIdx >= res.steps.length - 1) state.stepIdx = 0;
    state.playing = true;
    update();
    state.timer = setTimeout(tick, 1000 / Number($('speed').value) * 1.6);
}

$('firstBtn').onclick = () => { stop(); goTo(0); };
$('prevBtn').onclick = () => { stop(); goTo(state.stepIdx - 1); };
$('nextBtn').onclick = () => { stop(); goTo(state.stepIdx + 1); };
$('lastBtn').onclick = () => { stop(); goTo(Infinity); };
$('playBtn').onclick = play;
$('segSelect').onchange = e => {
    stop();
    state.sel = Number(e.target.value);
    const r = cur();
    state.stepIdx = r.steps.length - 1;
    renderPick(); renderTable(); renderResults(); update();
};

// ---------- панель ----------

function updateDrawBtn() {
    const b = $('drawBtn');
    b.textContent = state.mode === 'seg' ? '✎ Отрезки мышью' : '✎ Вершины мышью';
    b.classList.toggle('on', state.draw);
}

function setMode(mode) {
    stop();
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.mode === mode));
    const bench = mode === 'bench';
    $('drawLayout').classList.toggle('hidden', bench);
    $('benchLayout').classList.toggle('hidden', !bench);
    if (bench) return;
    state.mode = mode;
    state.alg = mode === 'seg' ? (SEG_ALGS[state.alg] ? state.alg : 'lb') : 'sh';
    state.pending = null;
    $('segBox').classList.toggle('hidden', mode !== 'seg');
    $('polyBox').classList.toggle('hidden', mode !== 'poly');
    updateDrawBtn();
    grid.resize();
    build(true);
}

document.querySelectorAll('.tab').forEach(t => { t.onclick = () => setMode(t.dataset.mode); });
$('buildBtn').onclick = () => build(true);
$('exampleBtn').onclick = () => {
    state.win = { ...EXAMPLE_WIN };
    state.segs = EXAMPLE_SEGS.map(s => s.slice());
    state.poly = EXAMPLE_POLY.map(p => p.slice());
    state.sel = 0;
    writeWin(); writeText(); build(true);
};
$('clearBtn').onclick = () => {
    if (state.mode === 'seg') state.segs = []; else state.poly = [];
    state.pending = null;
    writeText(); build();
};
$('snapToggle').onchange = e => { state.snap = e.target.checked; };
$('drawBtn').onclick = () => { state.draw = !state.draw; state.pending = null; updateDrawBtn(); grid.draw(); };

for (const id of ['xmin', 'ymin', 'xmax', 'ymax']) {
    $(id).addEventListener('change', () => build());
    $(id).addEventListener('keydown', e => { if (e.key === 'Enter') build(true); });
}
for (const id of ['segText', 'polyText']) $(id).addEventListener('change', () => build());

$('fileBtn').onclick = () => $('fileInput').click();
$('fileInput').onchange = async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const nums = parseNums(await f.text());
    const per = state.mode === 'seg' ? 4 : 2;
    const n = nums[0];
    if (!Number.isInteger(n) || n < 0 || nums.length < 1 + n * per) { setStatus('Файл не соответствует формату: n, затем координаты.', true); return; }
    const body = nums.slice(1, 1 + n * per);
    const items = [];
    for (let i = 0; i < n; i++) items.push(body.slice(i * per, (i + 1) * per));
    if (state.mode === 'seg') state.segs = items; else state.poly = items;
    const w = nums.slice(1 + n * per, 5 + n * per);
    if (w.length === 4) state.win = { xmin: Math.min(w[0], w[2]), ymin: Math.min(w[1], w[3]), xmax: Math.max(w[0], w[2]), ymax: Math.max(w[1], w[3]) };
    state.sel = 0;
    writeWin(); writeText(); build(true);
    if (w.length < 4) setStatus('В файле нет строки окна — оставлено прежнее окно.');
};

// ---------- масштаб и мышь ----------

function updateScaleInfo() {
    const s = grid.scale;
    $('scaleInfo').textContent = `Масштаб: ${s < 10 ? s.toFixed(2) : s.toFixed(0)} px/ед.`;
}
grid.onChange = updateScaleInfo;
$('zoomIn').onclick = () => grid.zoomAt(1.25);
$('zoomOut').onclick = () => grid.zoomAt(0.8);
$('fitBtn').onclick = fitView;
$('originBtn').onclick = () => { grid.ox = 0; grid.oy = 0; grid.draw(); };

const canvas = $('canvas');
let drag = null;

function snapPt(x, y) {
    return state.snap ? [Math.round(x), Math.round(y)] : [Number(x.toFixed(3)), Number(y.toFixed(3))];
}

function handles() {
    const w = state.win, hs = [];
    [[w.xmin, w.ymin], [w.xmax, w.ymin], [w.xmax, w.ymax], [w.xmin, w.ymax]].forEach(([x, y], i) => hs.push({ t: 'win', i, x, y }));
    if (state.mode === 'seg') state.segs.forEach((s, i) => { hs.push({ t: 'seg', i, e: 0, x: s[0], y: s[1] }); hs.push({ t: 'seg', i, e: 1, x: s[2], y: s[3] }); });
    else state.poly.forEach((p, i) => hs.push({ t: 'poly', i, x: p[0], y: p[1] }));
    return hs;
}

function hitHandle(sx, sy) {
    let best = null, bd = 10;
    for (const h of handles()) {
        const [px, py] = grid.toScreen(h.x, h.y), d = Math.hypot(px - sx, py - sy);
        if (d < bd) { bd = d; best = h; }
    }
    return best;
}

function moveHandle(h, x, y) {
    if (h.t === 'win') {
        const w = state.win;
        if (h.i === 0 || h.i === 3) w.xmin = x; else w.xmax = x;
        if (h.i === 0 || h.i === 1) w.ymin = y; else w.ymax = y;
        writeWin();
    } else if (h.t === 'seg') {
        state.segs[h.i][h.e * 2] = x; state.segs[h.i][h.e * 2 + 1] = y;
        writeText();
    } else { state.poly[h.i] = [x, y]; writeText(); }
    build();
}

function distToSeg(px, py, s) {
    const [x1, y1] = grid.toScreen(s[0], s[1]), [x2, y2] = grid.toScreen(s[2], s[3]);
    const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2)) : 0;
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    grid.zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);
}, { passive: false });

canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    const r = canvas.getBoundingClientRect();
    const h = state.draw ? null : hitHandle(e.clientX - r.left, e.clientY - r.top);
    drag = { x: e.clientX, y: e.clientY, moved: false, handle: h };
});

canvas.addEventListener('pointermove', e => {
    const r = canvas.getBoundingClientRect();
    const sx = e.clientX - r.left, sy = e.clientY - r.top;
    const [wx, wy] = grid.toWorld(sx, sy);
    $('cursorInfo').textContent = `(${wx.toFixed(2)}, ${wy.toFixed(2)})`;
    state.hover = snapPt(wx, wy);
    if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (drag.moved || Math.hypot(dx, dy) > 4) {
            drag.moved = true;
            if (drag.handle) { const [x, y] = snapPt(wx, wy); moveHandle(drag.handle, x, y); return; }
            canvas.classList.add('panning');
            grid.pan(dx, dy);
            drag.x = e.clientX; drag.y = e.clientY;
            return;
        }
    }
    canvas.style.cursor = !state.draw && hitHandle(sx, sy) ? 'move' : '';
    grid.draw();
});

canvas.addEventListener('pointerleave', () => {
    state.hover = null;
    $('cursorInfo').textContent = '';
    grid.draw();
});

canvas.addEventListener('pointerup', e => {
    const moved = drag && drag.moved;
    drag = null;
    canvas.classList.remove('panning');
    if (moved) return;
    const r = canvas.getBoundingClientRect();
    const sx = e.clientX - r.left, sy = e.clientY - r.top;
    const [wx, wy] = grid.toWorld(sx, sy);
    const p = snapPt(wx, wy);
    if (state.draw) {
        if (state.mode === 'poly') { state.poly.push(p); writeText(); build(); return; }
        if (!state.pending) { state.pending = p; grid.draw(); return; }
        state.segs.push([...state.pending, ...p]);
        state.pending = null;
        state.sel = state.segs.length - 1;
        writeText(); build();
        return;
    }
    if (state.mode === 'seg') {
        let best = -1, bd = 8;
        state.segs.forEach((s, i) => { const d = distToSeg(sx, sy, s); if (d < bd) { bd = d; best = i; } });
        if (best >= 0) {
            stop();
            state.sel = best;
            state.stepIdx = cur().steps.length - 1;
            renderPick(); renderTable(); renderResults(); update();
        }
    }
});

window.addEventListener('keydown', e => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (e.key === 'ArrowRight') { stop(); goTo(state.stepIdx + 1); }
    else if (e.key === 'ArrowLeft') { stop(); goTo(state.stepIdx - 1); }
    else if (e.key === ' ') { e.preventDefault(); play(); }
    else if (e.key === 'Escape') { state.pending = null; state.draw = false; updateDrawBtn(); grid.draw(); }
});

// ---------- сравнение ----------

function renderBench(results) {
    const f = v => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2));
    let html = '<thead><tr><th>Набор отрезков</th><th>Алгоритм</th><th>Видимых, %</th><th>нс / отрезок</th>'
        + '<th>Сравнений</th><th>Делений</th><th>Итераций</th></tr></thead><tbody>';
    for (const row of results) {
        const keys = Object.keys(row.algs);
        keys.forEach((k, i) => {
            const r = row.algs[k];
            html += '<tr>' + (i === 0 ? `<td class="l" rowspan="${keys.length}">${row.scenario.name}</td>` : '')
                + `<td class="l"><span class="swatch" style="background:${SEG_ALGS[k].color}"></span>${SEG_ALGS[k].name}</td>`
                + `<td>${(r.accepted * 100).toFixed(0)}</td><td>${f(r.ns)}</td><td>${f(r.cmp)}</td><td>${f(r.div)}</td><td>${f(r.iter)}</td></tr>`;
        });
    }
    $('benchTable').innerHTML = html + '</tbody>';
    drawBenchChart(results);
}

function drawBenchChart(results) {
    const cv = $('benchChart');
    const r = cv.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    cv.width = r.width * dpr;
    cv.height = r.height * dpr;
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const css = getComputedStyle(document.documentElement);
    const W = r.width, H = r.height, pad = { l: 56, r: 16, t: 28, b: 40 };
    ctx.clearRect(0, 0, W, H);
    const keys = Object.keys(SEG_ALGS);
    const vals = results.flatMap(row => keys.map(k => row.algs[k] ? row.algs[k].ns : 0));
    const max = Math.max(...vals, 1e-9) * 1.1;
    const gw = (W - pad.l - pad.r) / BENCH_SCENARIOS.length;
    const bw = Math.min(40, (gw - 24) / keys.length);
    ctx.font = '12px "IBM Plex Sans", sans-serif';
    ctx.fillStyle = css.getPropertyValue('--muted');
    ctx.textAlign = 'left';
    ctx.fillText('Время обработки одного отрезка, нс (меньше — быстрее)', pad.l, 16);
    ctx.strokeStyle = css.getPropertyValue('--line');
    ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++) {
        const v = max * i / 4, y = H - pad.b - (H - pad.t - pad.b) * i / 4;
        ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke();
        ctx.fillText(v.toFixed(v < 10 ? 1 : 0), pad.l - 6, y + 4);
    }
    BENCH_SCENARIOS.forEach((sc, gi) => {
        const row = results[gi];
        const gx = pad.l + gi * gw + (gw - bw * keys.length) / 2;
        keys.forEach((k, ki) => {
            if (!row || !row.algs[k]) return;
            const h = (H - pad.t - pad.b) * row.algs[k].ns / max;
            ctx.fillStyle = SEG_ALGS[k].color;
            ctx.fillRect(gx + ki * bw + 2, H - pad.b - h, bw - 4, h);
        });
        ctx.fillStyle = css.getPropertyValue('--muted');
        ctx.textAlign = 'center';
        const words = sc.name.split(' ');
        const mid = Math.ceil(words.length / 2);
        ctx.fillText(words.slice(0, mid).join(' '), pad.l + gi * gw + gw / 2, H - pad.b + 16);
        ctx.fillText(words.slice(mid).join(' '), pad.l + gi * gw + gw / 2, H - pad.b + 30);
    });
}

$('benchBtn').onclick = async () => {
    $('benchBtn').disabled = true;
    $('benchStatus').textContent = 'Идёт замер…';
    const results = await runBenchmark((p, partial) => {
        $('benchStatus').textContent = `Идёт замер… ${Math.round(p * 100)}%`;
        renderBench(partial);
    });
    window.lastBenchmark = results;
    $('benchStatus').textContent = `Готово (${navigator.userAgent.match(/(Firefox|Chrome|Safari)\/[\d.]+/)?.[0] || 'браузер'}).`;
    $('benchBtn').disabled = false;
};

// ---------- старт ----------

state.segs = EXAMPLE_SEGS.map(s => s.slice());
state.poly = EXAMPLE_POLY.map(p => p.slice());
writeWin();
writeText();
updateScaleInfo();
const startMode = location.hash.slice(1);
setMode(['poly', 'bench'].includes(startMode) ? startMode : 'seg');
