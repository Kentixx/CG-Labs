// Алгоритмы отсечения. Окно: { xmin, ymin, xmax, ymax }.
// Подробные версии (run) возвращают таблицу шагов и счётчики операций,
// быстрые (fast) ничего не протоколируют и используются только при замере времени.

const fmt = (v, d = 3) => {
    if (typeof v !== 'number') return v;
    if (!Number.isFinite(v)) return v > 0 ? '∞' : '−∞';
    if (Number.isInteger(v)) return String(v);
    return v.toFixed(d).replace(/\.?0+$/, '').replace('-', '−');
};
const pt = (x, y) => `(${fmt(x)}, ${fmt(y)})`;

const MID_EPS = 0.01;

// Код точки: биты В Н П Л (сверху, снизу, справа, слева)
function outcode(x, y, xmin, ymin, xmax, ymax) {
    return (y > ymax ? 8 : 0) | (y < ymin ? 4 : 0) | (x > xmax ? 2 : 0) | (x < xmin ? 1 : 0);
}
const bits = c => c.toString(2).padStart(4, '0');

// ---------------------------------------------------------------------------
// Лианг–Барски
// ---------------------------------------------------------------------------
function liangBarsky(x1, y1, x2, y2, w) {
    const { xmin, ymin, xmax, ymax } = w;
    const dx = x2 - x1, dy = y2 - y1;
    const p = [-dx, dx, -dy, dy];
    const q = [x1 - xmin, xmax - x1, y1 - ymin, ymax - y1];
    const keys = ['L', 'R', 'B', 'T'];
    const names = ['Левая', 'Правая', 'Нижняя', 'Верхняя'];
    const at = t => [x1 + t * dx, y1 + t * dy];
    let t0 = 0, t1 = 1, cmp = 0, div = 0, ok = true;

    const info = [
        `x = x₁ + t·Δx,  y = y₁ + t·Δy,  0 ≤ t ≤ 1;  Δx = ${fmt(dx)}, Δy = ${fmt(dy)}`,
        `p = (−Δx, Δx, −Δy, Δy) = (${p.map(v => fmt(v)).join(', ')})`,
        `q = (x₁−xmin, xmax−x₁, y₁−ymin, ymax−y₁) = (${q.map(v => fmt(v)).join(', ')})`,
        'p < 0: отрезок входит через границу, t₀ = max(t₀, q/p);  p > 0: выходит, t₁ = min(t₁, q/p)',
        'p = 0: отрезок параллелен границе; q < 0 — он вне окна',
    ];
    const columns = [
        { key: 'name', label: 'Граница' }, { key: 'p', label: 'p' }, { key: 'q', label: 'q' },
        { key: 'r', label: 'r = q / p' }, { key: 't0', label: 't₀' }, { key: 't1', label: 't₁' },
        { key: 'note', label: 'Вывод', left: true },
    ];
    const steps = [{
        edge: null, name: 'старт', p: '', q: '', r: '', t0: 0, t1: 1,
        note: 'интервал параметра [0, 1]', seg: [x1, y1, x2, y2], pts: [[x1, y1, 't₀'], [x2, y2, 't₁']],
    }];

    for (let k = 0; k < 4 && ok; k++) {
        const row = { edge: keys[k], name: names[k], p: fmt(p[k]), q: fmt(q[k]), r: '—' };
        cmp++;
        if (p[k] === 0) {
            cmp++;
            if (q[k] < 0) { ok = false; row.note = 'параллельна и снаружи → отрезок отброшен'; }
            else row.note = 'параллельна, внутри полосы → пропуск';
        } else {
            const r = q[k] / p[k];
            div++; cmp += 2;
            row.r = fmt(r);
            if (p[k] < 0) {
                if (r > t0) { t0 = r; row.note = `вход: t₀ = ${fmt(r)}`; } else row.note = 'вход: t₀ не меняется';
            } else {
                if (r < t1) { t1 = r; row.note = `выход: t₁ = ${fmt(r)}`; } else row.note = 'выход: t₁ не меняется';
            }
            cmp++;
            if (t0 > t1) { ok = false; row.note += ' → t₀ > t₁, отрезок отброшен'; }
        }
        row.t0 = fmt(t0); row.t1 = fmt(t1);
        if (ok) {
            const a = at(t0), b = at(t1);
            row.seg = [a[0], a[1], b[0], b[1]];
            row.pts = [[a[0], a[1], 't₀'], [b[0], b[1], 't₁']];
        } else { row.seg = null; row.pts = []; }
        steps.push(row);
    }
    let seg = null;
    if (ok) {
        const a = at(t0), b = at(t1);
        seg = [a[0], a[1], b[0], b[1]];
        info.push(`Итог: t₀ = ${fmt(t0)}, t₁ = ${fmt(t1)} → ${pt(a[0], a[1])} — ${pt(b[0], b[1])}`);
    } else info.push('Итог: отрезок целиком вне окна.');
    return { seg, steps, columns, info, cmp, div, iter: 0 };
}

function liangBarskyFast(x1, y1, x2, y2, xmin, ymin, xmax, ymax, out) {
    const dx = x2 - x1, dy = y2 - y1;
    let t0 = 0, t1 = 1, p, q, r;
    p = -dx; q = x1 - xmin;
    if (p === 0) { if (q < 0) return 0; }
    else { r = q / p; if (p < 0) { if (r > t1) return 0; if (r > t0) t0 = r; } else { if (r < t0) return 0; if (r < t1) t1 = r; } }
    p = dx; q = xmax - x1;
    if (p === 0) { if (q < 0) return 0; }
    else { r = q / p; if (p < 0) { if (r > t1) return 0; if (r > t0) t0 = r; } else { if (r < t0) return 0; if (r < t1) t1 = r; } }
    p = -dy; q = y1 - ymin;
    if (p === 0) { if (q < 0) return 0; }
    else { r = q / p; if (p < 0) { if (r > t1) return 0; if (r > t0) t0 = r; } else { if (r < t0) return 0; if (r < t1) t1 = r; } }
    p = dy; q = ymax - y1;
    if (p === 0) { if (q < 0) return 0; }
    else { r = q / p; if (p < 0) { if (r > t1) return 0; if (r > t0) t0 = r; } else { if (r < t0) return 0; if (r < t1) t1 = r; } }
    out[0] = x1 + t0 * dx; out[1] = y1 + t0 * dy;
    out[2] = x1 + t1 * dx; out[3] = y1 + t1 * dy;
    return 1;
}

// ---------------------------------------------------------------------------
// Сазерленд–Коэн (пересечения через явное уравнение прямой)
// ---------------------------------------------------------------------------
function cohenSutherland(x1, y1, x2, y2, w) {
    const { xmin, ymin, xmax, ymax } = w;
    const dx = x2 - x1, dy = y2 - y1;
    const m = dx !== 0 ? dy / dx : Infinity;
    let ax = x1, ay = y1, bx = x2, by = y2, cmp = 0, div = 0, iter = 0, seg = null;
    const info = [
        'Код точки: В Н П Л (сверху, снизу, справа, слева); бит = 1, если точка за этой границей',
        `Прямая: y = y₁ + m·(x − x₁),  m = Δy/Δx = ${dx !== 0 ? fmt(m, 4) : '∞ (вертикальная)'}`,
        'Оба кода 0 — отрезок виден; код₁ AND код₂ ≠ 0 — отброшен; иначе внешний конец переносится на границу',
        'Порядок границ: верхняя, нижняя, правая, левая',
    ];
    const columns = [
        { key: 'i', label: 'Шаг' }, { key: 'a', label: 'P₁' }, { key: 'ca', label: 'код₁' },
        { key: 'b', label: 'P₂' }, { key: 'cb', label: 'код₂' }, { key: 'note', label: 'Действие', left: true },
    ];
    const steps = [];
    for (let guard = 0; guard < 12; guard++) {
        const ca = outcode(ax, ay, xmin, ymin, xmax, ymax), cb = outcode(bx, by, xmin, ymin, xmax, ymax);
        cmp += 8;
        const row = { i: iter, a: pt(ax, ay), ca: bits(ca), b: pt(bx, by), cb: bits(cb), edge: null, seg: [ax, ay, bx, by], pts: [] };
        if (!(ca | cb)) {
            row.note = 'оба кода 0 → отрезок виден';
            seg = [ax, ay, bx, by];
            steps.push(row);
            break;
        }
        cmp++;
        if (ca & cb) {
            row.note = 'код₁ AND код₂ ≠ 0 → отрезок вне окна';
            row.seg = null;
            steps.push(row);
            break;
        }
        const out = ca || cb;
        let x, y, edge, side;
        cmp += 4;
        if (out & 8) { y = ymax; x = dx === 0 ? x1 : x1 + (y - y1) / m; edge = 'T'; side = `y = ymax = ${fmt(ymax)}`; }
        else if (out & 4) { y = ymin; x = dx === 0 ? x1 : x1 + (y - y1) / m; edge = 'B'; side = `y = ymin = ${fmt(ymin)}`; }
        else if (out & 2) { x = xmax; y = y1 + m * (x - x1); edge = 'R'; side = `x = xmax = ${fmt(xmax)}`; }
        else { x = xmin; y = y1 + m * (x - x1); edge = 'L'; side = `x = xmin = ${fmt(xmin)}`; }
        div++; iter++;
        const first = out === ca;
        if (first) { ax = x; ay = y; } else { bx = x; by = y; }
        row.i = iter;
        row.note = `${first ? 'P₁' : 'P₂'} вне окна: ${side} → ${first ? 'P₁' : 'P₂'} = ${pt(x, y)}`;
        row.edge = edge;
        row.seg = [ax, ay, bx, by];
        row.pts = [[x, y, '']];
        steps.push(row);
    }
    info.push(seg ? `Итог: ${pt(seg[0], seg[1])} — ${pt(seg[2], seg[3])}, итераций ${iter}` : 'Итог: отрезок целиком вне окна.');
    return { seg, steps, columns, info, cmp, div, iter };
}

function cohenSutherlandFast(x1, y1, x2, y2, xmin, ymin, xmax, ymax, out) {
    const dx = x2 - x1, dy = y2 - y1;
    const m = dx !== 0 ? dy / dx : 0;
    let ax = x1, ay = y1, bx = x2, by = y2;
    for (let g = 0; g < 12; g++) {
        const ca = outcode(ax, ay, xmin, ymin, xmax, ymax), cb = outcode(bx, by, xmin, ymin, xmax, ymax);
        if (!(ca | cb)) { out[0] = ax; out[1] = ay; out[2] = bx; out[3] = by; return 1; }
        if (ca & cb) return 0;
        const c = ca || cb;
        let x, y;
        if (c & 8) { y = ymax; x = dx === 0 ? x1 : x1 + (y - y1) / m; }
        else if (c & 4) { y = ymin; x = dx === 0 ? x1 : x1 + (y - y1) / m; }
        else if (c & 2) { x = xmax; y = y1 + m * (x - x1); }
        else { x = xmin; y = y1 + m * (x - x1); }
        if (c === ca) { ax = x; ay = y; } else { bx = x; by = y; }
    }
    return 0;
}

// ---------------------------------------------------------------------------
// Средняя точка (бисекция)
// ---------------------------------------------------------------------------
function midpointClip(x1, y1, x2, y2, w) {
    const { xmin, ymin, xmax, ymax } = w;
    const eps = MID_EPS;
    const code = (x, y) => outcode(x, y, xmin, ymin, xmax, ymax);
    let cmp = 0, iter = 0, seg = null;
    const info = [
        'Если конец вне окна, ищем ближайшую к нему видимую точку делением пополам: M = (A + B) / 2',
        'Если отрезок A–M целиком вне окна (код A AND код M ≠ 0), то A = M, иначе B = M',
        `Деление идёт до |AB| ≤ ε, ε = ${eps}; найденная точка принимается за границу окна`,
    ];
    const columns = [
        { key: 'i', label: 'Шаг' }, { key: 'ph', label: 'Конец' }, { key: 'A', label: 'A' }, { key: 'B', label: 'B' },
        { key: 'M', label: 'M' }, { key: 'cm', label: 'код M' }, { key: 'note', label: 'Решение', left: true },
    ];
    const steps = [];
    const c1 = code(x1, y1), c2 = code(x2, y2);
    cmp += 8;
    const head = { i: '—', ph: '', A: pt(x1, y1), B: pt(x2, y2), M: '', cm: '', edge: null, seg: [x1, y1, x2, y2], pts: [] };
    if (!(c1 | c2)) {
        steps.push({ ...head, note: 'оба кода 0 → отрезок виден' });
        seg = [x1, y1, x2, y2];
    } else if ((cmp++, c1 & c2)) {
        steps.push({ ...head, note: `коды ${bits(c1)} и ${bits(c2)}: AND ≠ 0 → отрезок вне окна`, seg: null });
    } else {
        steps.push({ ...head, note: `коды ${bits(c1)} и ${bits(c2)}: нужен поиск границ` });
        const search = (P, Q, label) => {
            let ca = code(P[0], P[1]);
            cmp += 4;
            if (ca === 0) return P.slice();
            let A = P.slice(), B = Q.slice();
            while (Math.hypot(B[0] - A[0], B[1] - A[1]) > eps) {
                const M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
                const cm = code(M[0], M[1]);
                cmp += 5; iter++;
                const rej = (ca & cm) !== 0;
                steps.push({
                    i: iter, ph: label, A: pt(A[0], A[1]), B: pt(B[0], B[1]), M: pt(M[0], M[1]), cm: bits(cm),
                    note: rej ? 'A–M целиком вне → A = M' : 'иначе → B = M',
                    edge: null, seg: [A[0], A[1], B[0], B[1]], pts: [[M[0], M[1], 'M']],
                });
                if (rej) { A = M; ca = cm; } else B = M;
            }
            return A;
        };
        const A = search([x1, y1], [x2, y2], 'P₁');
        const B = search([x2, y2], [x1, y1], 'P₂');
        const inside = P => { cmp += 4; return outcode(P[0], P[1], xmin - eps, ymin - eps, xmax + eps, ymax + eps) === 0; };
        const forward = (B[0] - A[0]) * (x2 - x1) + (B[1] - A[1]) * (y2 - y1) >= 0;
        if (inside(A) && inside(B) && forward) {
            const cl = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
            seg = [cl(A[0], xmin, xmax), cl(A[1], ymin, ymax), cl(B[0], xmin, xmax), cl(B[1], ymin, ymax)];
            steps.push({ i: '—', ph: '', A: pt(seg[0], seg[1]), B: pt(seg[2], seg[3]), M: '', cm: '', note: 'найдены видимые концы', edge: null, seg, pts: [] });
        } else {
            steps.push({ i: '—', ph: '', A: '', B: '', M: '', cm: '', note: 'точки сходимости вне окна → отрезок отброшен', edge: null, seg: null, pts: [] });
        }
    }
    info.push(seg ? `Итог: ${pt(seg[0], seg[1])} — ${pt(seg[2], seg[3])}, делений ${iter}` : 'Итог: отрезок целиком вне окна.');
    return { seg, steps, columns, info, cmp, div: 0, iter };
}

function midpointFast(x1, y1, x2, y2, xmin, ymin, xmax, ymax, out) {
    const e2 = MID_EPS * MID_EPS;
    const c1 = outcode(x1, y1, xmin, ymin, xmax, ymax), c2 = outcode(x2, y2, xmin, ymin, xmax, ymax);
    if (!(c1 | c2)) { out[0] = x1; out[1] = y1; out[2] = x2; out[3] = y2; return 1; }
    if (c1 & c2) return 0;
    for (let end = 0; end < 2; end++) {
        let ax = end ? x2 : x1, ay = end ? y2 : y1, bx = end ? x1 : x2, by = end ? y1 : y2;
        let ca = outcode(ax, ay, xmin, ymin, xmax, ymax);
        if (ca !== 0) {
            while ((bx - ax) * (bx - ax) + (by - ay) * (by - ay) > e2) {
                const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5;
                const cm = outcode(mx, my, xmin, ymin, xmax, ymax);
                if (ca & cm) { ax = mx; ay = my; ca = cm; } else { bx = mx; by = my; }
            }
            if (outcode(ax, ay, xmin - MID_EPS, ymin - MID_EPS, xmax + MID_EPS, ymax + MID_EPS) !== 0) return 0;
        }
        out[end * 2] = ax; out[end * 2 + 1] = ay;
    }
    return 1;
}

// ---------------------------------------------------------------------------
// Сазерленд–Ходжмен: отсечение выпуклого многоугольника окном
// ---------------------------------------------------------------------------
const POLY_EDGES = [
    { key: 'L', name: 'Левая', cond: 'x ≥ xmin', inside: (p, w) => p[0] >= w.xmin, cross: (s, e, w) => [w.xmin, s[1] + (w.xmin - s[0]) * (e[1] - s[1]) / (e[0] - s[0])] },
    { key: 'R', name: 'Правая', cond: 'x ≤ xmax', inside: (p, w) => p[0] <= w.xmax, cross: (s, e, w) => [w.xmax, s[1] + (w.xmax - s[0]) * (e[1] - s[1]) / (e[0] - s[0])] },
    { key: 'B', name: 'Нижняя', cond: 'y ≥ ymin', inside: (p, w) => p[1] >= w.ymin, cross: (s, e, w) => [s[0] + (w.ymin - s[1]) * (e[0] - s[0]) / (e[1] - s[1]), w.ymin] },
    { key: 'T', name: 'Верхняя', cond: 'y ≤ ymax', inside: (p, w) => p[1] <= w.ymax, cross: (s, e, w) => [s[0] + (w.ymax - s[1]) * (e[0] - s[0]) / (e[1] - s[1]), w.ymax] },
];

function sutherlandHodgman(poly, w) {
    const info = [
        'Многоугольник отсекается последовательно каждой границей окна: левой, правой, нижней, верхней',
        'Для каждого ребра S→E: оба внутри — выводим E; S внутри, E снаружи — выводим I; S снаружи, E внутри — I и E; оба снаружи — ничего',
        'I — пересечение ребра с границей, например для x = xmin:  y = yₛ + (xmin − xₛ)·(yₑ − yₛ)/(xₑ − xₛ)',
    ];
    const columns = [
        { key: 'name', label: 'Граница' }, { key: 'S', label: 'S' }, { key: 'E', label: 'E' },
        { key: 'sIn', label: 'S внутри' }, { key: 'eIn', label: 'E внутри' },
        { key: 'add', label: 'Выводим', left: true }, { key: 'n', label: 'Вершин' },
    ];
    const steps = [{
        edge: null, name: 'исходный', S: '', E: '', sIn: '', eIn: '', add: `${poly.length} вершин`, n: poly.length,
        input: poly.map(p => p.slice()), out: poly.map(p => p.slice()), cur: null, pts: [],
    }];
    let list = poly.map(p => p.slice()), cmp = 0, inter = 0;
    for (const E of POLY_EDGES) {
        if (!list.length) break;
        const out = [], input = list.map(p => p.slice());
        for (let i = 0; i < list.length; i++) {
            const S = list[(i + list.length - 1) % list.length], Pe = list[i];
            const sIn = E.inside(S, w), eIn = E.inside(Pe, w);
            cmp += 2;
            let add = '', pts = [];
            if (sIn && eIn) { out.push(Pe); add = `E ${pt(Pe[0], Pe[1])}`; }
            else if (sIn && !eIn) { const I = E.cross(S, Pe, w); inter++; out.push(I); add = `I ${pt(I[0], I[1])}`; pts = [[I[0], I[1], 'I']]; }
            else if (!sIn && eIn) { const I = E.cross(S, Pe, w); inter++; out.push(I, Pe); add = `I ${pt(I[0], I[1])}, E ${pt(Pe[0], Pe[1])}`; pts = [[I[0], I[1], 'I']]; }
            else add = '—';
            steps.push({
                edge: E.key, name: E.name, S: pt(S[0], S[1]), E: pt(Pe[0], Pe[1]), sIn: sIn ? 'да' : 'нет', eIn: eIn ? 'да' : 'нет',
                add, n: out.length, input, out: out.map(p => p.slice()), cur: [S, Pe], pts,
            });
        }
        list = out;
    }
    steps.push({
        edge: null, name: 'итог', S: '', E: '', sIn: '', eIn: '', add: list.length ? `${list.length} вершин` : 'пусто', n: list.length,
        input: [], out: list.map(p => p.slice()), cur: null, pts: [], final: true,
    });
    info.push(list.length ? `Итог: ${list.length} вершин, пересечений вычислено ${inter}` : 'Итог: многоугольник целиком вне окна.');
    return { poly: list, steps, columns, info, cmp, inter };
}

function isConvex(poly) {
    const n = poly.length;
    if (n < 3) return false;
    let sign = 0;
    for (let i = 0; i < n; i++) {
        const a = poly[i], b = poly[(i + 1) % n], c = poly[(i + 2) % n];
        const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
        if (Math.abs(cr) < 1e-12) continue;
        const s = Math.sign(cr);
        if (sign === 0) sign = s; else if (s !== sign) return false;
    }
    return true;
}

const SEG_ALGS = {
    lb: { name: 'Лианг–Барски', short: 'Л–Б', color: '#2a9d4b', run: liangBarsky, fast: liangBarskyFast },
    cs: { name: 'Сазерленд–Коэн', short: 'С–К', color: '#1f4e9c', run: cohenSutherland, fast: cohenSutherlandFast, extra: true },
    mid: { name: 'Средняя точка', short: 'СТ', color: '#c2410c', run: midpointClip, fast: midpointFast, extra: true },
};
