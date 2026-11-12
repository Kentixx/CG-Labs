const $ = id => document.getElementById(id);
const LINE_KEYS = ['step', 'dda', 'bres', 'cp'];
const COORD_LIMIT = 2000;

const state = {
    mode: 'line',
    enabled: { step: true, dda: true, bres: true, cp: true },
    results: {},      // key -> результат алгоритма
    active: null,     // активный алгоритм
    stepIdx: 0,
    playing: false,
    timer: null,
    showIdeal: true,
};

const grid = new GridView($('canvas'));

function readInt(id, min = -COORD_LIMIT, max = COORD_LIMIT) {
    const el = $(id);
    let v = Math.round(Number(el.value));
    if (!Number.isFinite(v)) v = 0;
    v = Math.min(max, Math.max(min, v));
    el.value = v;
    return v;
}

function readLine() {
    return [readInt('x1'), readInt('y1'), readInt('x2'), readInt('y2')];
}

function readCircle() {
    return [readInt('xc'), readInt('yc'), readInt('R', 0, COORD_LIMIT)];
}

function activeKeys() {
    return state.mode === 'circle' ? ['circle'] : LINE_KEYS.filter(k => state.enabled[k]);
}

function build(fit = false) {
    stop();
    state.results = {};
    const keys = activeKeys();
    let ideal;
    if (state.mode === 'line') {
        const args = readLine();
        keys.forEach(k => { state.results[k] = ALGORITHMS[k].run(...args); });
        ideal = { type: 'line', x1: args[0], y1: args[1], x2: args[2], y2: args[3] };
    } else {
        const args = readCircle();
        state.results.circle = ALGORITHMS.circle.run(...args);
        ideal = { type: 'circle', xc: args[0], yc: args[1], R: args[2] };
    }
    grid.ideal = state.showIdeal ? ideal : null;
    grid.idealShape = ideal;
    if (!keys.includes(state.active)) state.active = keys[0] || null;
    state.stepIdx = state.active ? state.results[state.active].steps.length - 1 : 0;
    if (fit) fitShape();
    renderTabs();
    renderTable();
    update();
}

function fitShape() {
    const s = grid.idealShape;
    if (!s) return;
    if (s.type === 'line') grid.fit(Math.min(s.x1, s.x2), Math.min(s.y1, s.y2), Math.max(s.x1, s.x2), Math.max(s.y1, s.y2));
    else grid.fit(s.xc - s.R, s.yc - s.R, s.xc + s.R, s.yc + s.R);
}

// Пиксели, видимые на холсте:
function update() {
    grid.layers = activeKeys().map(k => {
        const res = state.results[k];
        if (!res) return { color: ALGORITHMS[k].color, pixels: [] };
        if (k !== state.active) return { color: ALGORITHMS[k].color, pixels: res.pixels, dim: isAnimating() };
        const visible = [];
        for (let i = 0; i <= state.stepIdx; i++) for (const p of res.steps[i].px) visible.push(res.pixels[p]);
        const cur = res.steps[state.stepIdx];
        return { color: ALGORITHMS[k].color, pixels: visible, highlight: cur ? cur.px.map(p => res.pixels[p]) : [] };
    });
    grid.draw();
    updateStepUI();
}

function isAnimating() {
    const res = state.results[state.active];
    return res && state.stepIdx < res.steps.length - 1;
}

// Таблица шагов
function renderTabs() {
    const box = $('algTabs');
    box.innerHTML = '';
    for (const k of Object.keys(state.results)) {
        const b = document.createElement('button');
        b.className = 'algTab' + (k === state.active ? ' active' : '');
        b.innerHTML = `<span class="swatch" style="background:${ALGORITHMS[k].color}"></span>${ALGORITHMS[k].name}
            <span class="count">${state.results[k].pixels.length} пикс.</span>`;
        b.onclick = () => {
            stop();
            state.active = k;
            state.stepIdx = state.results[k].steps.length - 1;
            renderTabs();
            renderTable();
            update();
        };
        box.appendChild(b);
    }
    if (!box.children.length) box.innerHTML = '<span class="hint">Выберите хотя бы один алгоритм.</span>';
}

function renderTable() {
    const table = $('stepsTable');
    const info = $('algInfo');
    const res = state.results[state.active];
    table.innerHTML = '';
    info.innerHTML = '';
    if (!res) return;
    res.info.forEach(line => {
        const li = document.createElement('li');
        li.textContent = line;
        info.appendChild(li);
    });
    const thead = document.createElement('thead');
    thead.innerHTML = '<tr>' + res.columns.map(c => `<th>${c.label}</th>`).join('') + '</tr>';
    const tbody = document.createElement('tbody');
    const frag = document.createDocumentFragment();
    res.steps.forEach((s, i) => {
        const tr = document.createElement('tr');
        tr.dataset.i = i;
        if (!s.px.length) tr.classList.add('noPixel');
        tr.innerHTML = res.columns.map(c => `<td>${s[c.key] ?? ''}</td>`).join('');
        frag.appendChild(tr);
    });
    tbody.appendChild(frag);
    tbody.onclick = e => {
        const tr = e.target.closest('tr');
        if (!tr) return;
        stop();
        state.stepIdx = Number(tr.dataset.i);
        update();
    };
    table.append(thead, tbody);
}

function updateStepUI() {
    const res = state.results[state.active];
    const n = res ? res.steps.length : 0;
    $('stepInfo').textContent = n ? `Шаг ${state.stepIdx + 1} из ${n}` : '';
    const tbody = $('stepsTable').tBodies[0];
    if (tbody) {
        const prev = tbody.querySelector('tr.current');
        if (prev) prev.classList.remove('current');
        const tr = tbody.rows[state.stepIdx];
        if (tr) {
            tr.classList.add('current');
            const wrap = tr.closest('.tableWrap');
            const top = tr.offsetTop - wrap.clientHeight / 2;
            wrap.scrollTop = Math.max(0, top);
        }
    }
    $('playBtn').textContent = state.playing ? '⏸ Пауза' : '▶ Проиграть';
    ['firstBtn', 'prevBtn', 'nextBtn', 'lastBtn', 'playBtn'].forEach(id => { $(id).disabled = !n; });
}

// Анимация
function goTo(i) {
    const res = state.results[state.active];
    if (!res) return;
    state.stepIdx = Math.min(res.steps.length - 1, Math.max(0, i));
    update();
}

function stop() {
    state.playing = false;
    clearTimeout(state.timer);
}

function tick() {
    const res = state.results[state.active];
    if (!state.playing || !res) return;
    if (state.stepIdx >= res.steps.length - 1) {
        stop();
        update();
        return;
    }
    goTo(state.stepIdx + 1);
    state.timer = setTimeout(tick, 1000 / Number($('speed').value));
}

function play() {
    const res = state.results[state.active];
    if (!res) return;
    if (state.playing) { stop(); update(); return; }
    if (state.stepIdx >= res.steps.length - 1) state.stepIdx = -1;
    state.playing = true;
    tick();
}

$('firstBtn').onclick = () => { stop(); goTo(0); };
$('prevBtn').onclick = () => { stop(); goTo(state.stepIdx - 1); };
$('nextBtn').onclick = () => { stop(); goTo(state.stepIdx + 1); };
$('lastBtn').onclick = () => { stop(); goTo(Infinity); };
$('playBtn').onclick = play;

// Панель
function renderAlgList() {
    const box = $('algList');
    box.innerHTML = '';
    for (const k of LINE_KEYS) {
        const a = ALGORITHMS[k];
        const label = document.createElement('label');
        label.className = 'alg';
        label.innerHTML = `<input type="checkbox" ${state.enabled[k] ? 'checked' : ''}>
            <span class="swatch" style="background:${a.color}"></span>${a.name}${k === 'cp' ? ' <em>доп.</em>' : ''}`;
        label.querySelector('input').onchange = e => {
            state.enabled[k] = e.target.checked;
            if (e.target.checked) state.active = k;
            build();
        };
        box.appendChild(label);
    }
}

function setMode(mode) {
    stop();
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.mode === mode));
    const bench = mode === 'bench';
    $('drawLayout').classList.toggle('hidden', bench);
    $('benchLayout').classList.toggle('hidden', !bench);
    if (bench) return;
    state.mode = mode;
    grid.pending = null;
    $('lineInputs').classList.toggle('hidden', mode !== 'line');
    $('circleInputs').classList.toggle('hidden', mode !== 'circle');
    $('clickHint').textContent = mode === 'line'
        ? 'Мышью: первый клик — начало отрезка, второй — конец. Перетаскивание — сдвиг, колесо — масштаб.'
        : 'Мышью: первый клик — центр, второй — точка на окружности (R округляется). Перетаскивание — сдвиг, колесо — масштаб.';
    grid.resize();
    build(true);
}

document.querySelectorAll('.tab').forEach(t => { t.onclick = () => setMode(t.dataset.mode); });
$('buildBtn').onclick = () => build(true);
$('clearBtn').onclick = () => {
    stop();
    state.results = {};
    grid.layers = [];
    grid.ideal = grid.idealShape = null;
    grid.pending = null;
    renderTabs();
    renderTable();
    grid.draw();
    updateStepUI();
};
$('idealToggle').onchange = e => {
    state.showIdeal = e.target.checked;
    grid.ideal = state.showIdeal ? grid.idealShape : null;
    grid.draw();
};
['x1', 'y1', 'x2', 'y2', 'xc', 'yc', 'R'].forEach(id => {
    $(id).addEventListener('change', () => build());
    $(id).addEventListener('keydown', e => { if (e.key === 'Enter') build(true); });
});

// Масштаб и мышь
function updateScaleInfo() {
    $('scaleInfo').textContent = `Масштаб: ${grid.scale.toFixed(grid.scale < 10 ? 1 : 0)} px / клетка · подписи через ${grid.labelStep()}`;
}
grid.onChange = updateScaleInfo;

$('zoomIn').onclick = () => grid.zoomAt(1.25);
$('zoomOut').onclick = () => grid.zoomAt(0.8);
$('fitBtn').onclick = fitShape;
$('originBtn').onclick = () => { grid.ox = 0; grid.oy = 0; grid.draw(); };

const canvas = $('canvas');
let drag = null;

canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    grid.zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);
}, { passive: false });

canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, moved: false };
});

canvas.addEventListener('pointermove', e => {
    const r = canvas.getBoundingClientRect();
    const [wx, wy] = grid.toWorld(e.clientX - r.left, e.clientY - r.top);
    const cx = Math.round(wx), cy = Math.round(wy);
    grid.hover = { x: cx, y: cy };
    $('cursorInfo').textContent = `Клетка (${cx}, ${cy}) · точно (${wx.toFixed(2)}, ${wy.toFixed(2)})`;
    if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (drag.moved || Math.hypot(dx, dy) > 4) {
            drag.moved = true;
            canvas.classList.add('panning');
            grid.pan(dx, dy);
            drag.x = e.clientX;
            drag.y = e.clientY;
            return;
        }
    }
    grid.draw();
});

canvas.addEventListener('pointerleave', () => {
    grid.hover = null;
    $('cursorInfo').textContent = '';
    grid.draw();
});

canvas.addEventListener('pointerup', e => {
    const wasDrag = drag && drag.moved;
    drag = null;
    canvas.classList.remove('panning');
    if (wasDrag) return;
    const r = canvas.getBoundingClientRect();
    const [wx, wy] = grid.toWorld(e.clientX - r.left, e.clientY - r.top);
    const x = Math.round(wx), y = Math.round(wy);
    if (!grid.pending) {
        grid.pending = { x, y };
        if (state.mode === 'line') { $('x1').value = x; $('y1').value = y; }
        else { $('xc').value = x; $('yc').value = y; }
        grid.draw();
        return;
    }
    if (state.mode === 'line') { $('x2').value = x; $('y2').value = y; }
    else $('R').value = Math.round(Math.hypot(wx - grid.pending.x, wy - grid.pending.y));
    grid.pending = null;
    build();
});

window.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'ArrowRight') { stop(); goTo(state.stepIdx + 1); }
    else if (e.key === 'ArrowLeft') { stop(); goTo(state.stepIdx - 1); }
    else if (e.key === ' ') { e.preventDefault(); play(); }
    else if (e.key === 'Escape') { grid.pending = null; grid.draw(); }
});

// Замеры
const BENCH_KEYS = ['step', 'dda', 'bres', 'cp', 'circle'];

function renderBench(results) {
    const fmtN = v => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2));
    let html = '<thead><tr><th rowspan="2">Алгоритм</th>' +
        BENCH_SIZES.map(L => `<th colspan="3">L = ${L}</th>`).join('') + '</tr><tr>' +
        BENCH_SIZES.map(() => '<th>пикс.</th><th>мкс / вызов</th><th>нс / пикс.</th>').join('') + '</tr></thead><tbody>';
    for (const k of BENCH_KEYS) {
        if (!results[k]) continue;
        html += `<tr><td class="name"><span class="swatch" style="background:${ALGORITHMS[k].color}"></span>${ALGORITHMS[k].name}</td>`;
        for (const L of BENCH_SIZES) {
            const r = results[k][L];
            html += r ? `<td>${r.pixels}</td><td>${fmtN(r.us)}</td><td>${fmtN(r.nsPerPixel)}</td>` : '<td></td><td></td><td></td>';
        }
        html += '</tr>';
    }
    $('benchTable').innerHTML = html + '</tbody>';
    drawBenchChart(results);
}

// Столбчатая диаграмма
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
    const keys = BENCH_KEYS.filter(k => results[k]);
    const vals = keys.flatMap(k => BENCH_SIZES.map(L => results[k][L] ? results[k][L].nsPerPixel : 0));
    const max = Math.max(...vals, 1e-9) * 1.1;
    const gw = (W - pad.l - pad.r) / BENCH_SIZES.length;
    const bw = Math.min(36, (gw - 24) / Math.max(keys.length, 1));
    ctx.font = '12px "IBM Plex Sans", sans-serif';
    ctx.fillStyle = css.getPropertyValue('--muted');
    ctx.textAlign = 'left';
    ctx.fillText('Время на один пиксель, нс (меньше — быстрее)', pad.l, 16);
    ctx.strokeStyle = css.getPropertyValue('--line');
    ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++) {
        const v = max * i / 4, y = H - pad.b - (H - pad.t - pad.b) * i / 4;
        ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke();
        ctx.fillText(v.toFixed(v < 10 ? 1 : 0), pad.l - 6, y + 4);
    }
    BENCH_SIZES.forEach((L, gi) => {
        const gx = pad.l + gi * gw + (gw - bw * keys.length) / 2;
        keys.forEach((k, ki) => {
            const res = results[k][L];
            if (!res) return;
            const h = (H - pad.t - pad.b) * res.nsPerPixel / max;
            ctx.fillStyle = ALGORITHMS[k].color;
            ctx.fillRect(gx + ki * bw + 2, H - pad.b - h, bw - 4, h);
        });
        ctx.fillStyle = css.getPropertyValue('--muted');
        ctx.textAlign = 'center';
        ctx.fillText(`L = ${L}`, pad.l + gi * gw + gw / 2, H - pad.b + 18);
    });
}

$('benchBtn').onclick = async () => {
    $('benchBtn').disabled = true;
    $('benchStatus').textContent = 'Идёт замер…';
    const results = await runBenchmark(BENCH_KEYS, (p, partial) => {
        $('benchStatus').textContent = `Идёт замер… ${Math.round(p * 100)}%`;
        renderBench(partial);
    });
    window.lastBenchmark = results;
    $('benchStatus').textContent = `Готово (${navigator.userAgent.match(/(Firefox|Chrome|Safari)\/[\d.]+/)?.[0] || 'браузер'}).`;
    $('benchBtn').disabled = false;
};

renderAlgList();
updateScaleInfo();
const startMode = location.hash.slice(1);
setMode(['circle', 'bench'].includes(startMode) ? startMode : 'line');
