// Базовые растровые алгоритмы.

const fmt = (v, d = 3) => {
    if (typeof v !== 'number') return v;
    if (Number.isInteger(v)) return String(v);
    return v.toFixed(d).replace(/\.?0+$/, '');
};

class Trace {
    constructor() {
        this.pixels = [];
        this.steps = [];
        this.seen = new Set();
    }
    plot(x, y) {
        const key = x + ',' + y;
        if (this.seen.has(key)) return -1;
        this.seen.add(key);
        this.pixels.push({ x, y });
        return this.pixels.length - 1;
    }
    step(row, points = []) {
        row.px = points.map(([x, y]) => this.plot(x, y)).filter(i => i >= 0);
        this.steps.push(row);
    }
}

// Пошаговый алгоритм
function stepByStep(x1, y1, x2, y2) {
    const t = new Trace();
    const dx = x2 - x1, dy = y2 - y1;
    const info = [];
    let columns;
    if (dx === 0 && dy === 0) {
        info.push('Начало и конец совпадают — рисуется одна точка.');
        columns = [{ key: 'i', label: 'Шаг' }, { key: 'x', label: 'x' }, { key: 'y', label: 'y' }];
        t.step({ i: 0, x: x1, y: y1 }, [[x1, y1]]);
    } else if (Math.abs(dx) >= Math.abs(dy)) {
        const k = dy / dx, b = y1 - k * x1, sx = Math.sign(dx);
        info.push(`Δx = ${dx}, Δy = ${dy}; |Δx| ≥ |Δy| → шагаем по x с шагом ${sx}.`);
        info.push(`k = Δy / Δx = ${dy}/${dx} = ${fmt(k, 4)};  b = y₁ − k·x₁ = ${y1} − ${fmt(k, 4)}·${x1} = ${fmt(b, 4)}`);
        info.push('y = k·x + b,  пиксель = (x, round(y))');
        columns = [{ key: 'i', label: 'Шаг' }, { key: 'x', label: 'x' }, { key: 'yf', label: 'y = kx + b' }, { key: 'y', label: 'round(y)' }];
        for (let i = 0, x = x1; i <= Math.abs(dx); i++, x += sx) {
            const yf = k * x + b, y = Math.round(yf);
            t.step({ i, x, yf: fmt(yf), y }, [[x, y]]);
        }
    } else {
        const k = dx / dy, b = x1 - k * y1, sy = Math.sign(dy);
        info.push(`Δx = ${dx}, Δy = ${dy}; |Δy| > |Δx| → шагаем по y с шагом ${sy}, x выражаем через y.`);
        info.push(`k' = Δx / Δy = ${dx}/${dy} = ${fmt(k, 4)};  b' = x₁ − k'·y₁ = ${fmt(b, 4)}`);
        info.push("x = k'·y + b',  пиксель = (round(x), y)");
        columns = [{ key: 'i', label: 'Шаг' }, { key: 'y', label: 'y' }, { key: 'xf', label: "x = k'y + b'" }, { key: 'x', label: 'round(x)' }];
        for (let i = 0, y = y1; i <= Math.abs(dy); i++, y += sy) {
            const xf = k * y + b, x = Math.round(xf);
            t.step({ i, y, xf: fmt(xf), x }, [[x, y]]);
        }
    }
    return { pixels: t.pixels, steps: t.steps, columns, info };
}

// ЦДА
function dda(x1, y1, x2, y2) {
    const t = new Trace();
    const dx = x2 - x1, dy = y2 - y1;
    const L = Math.max(Math.abs(dx), Math.abs(dy));
    const info = [];
    const columns = [{ key: 'i', label: 'Шаг' }, { key: 'xf', label: 'x' }, { key: 'yf', label: 'y' },
    { key: 'x', label: 'round(x)' }, { key: 'y', label: 'round(y)' }];
    if (L === 0) {
        info.push('Начало и конец совпадают — рисуется одна точка.');
        t.step({ i: 0, xf: x1, yf: y1, x: x1, y: y1 }, [[x1, y1]]);
        return { pixels: t.pixels, steps: t.steps, columns, info };
    }
    const ix = dx / L, iy = dy / L;
    info.push(`L = max(|Δx|, |Δy|) = max(${Math.abs(dx)}, ${Math.abs(dy)}) = ${L}`);
    info.push(`Приращения: δx = Δx / L = ${fmt(ix, 4)},  δy = Δy / L = ${fmt(iy, 4)}`);
    info.push('xᵢ₊₁ = xᵢ + δx,  yᵢ₊₁ = yᵢ + δy,  пиксель = (round(xᵢ), round(yᵢ))');
    let x = x1, y = y1;
    for (let i = 0; i <= L; i++) {
        const rx = Math.round(x), ry = Math.round(y);
        t.step({ i, xf: fmt(x), yf: fmt(y), x: rx, y: ry }, [[rx, ry]]);
        x += ix;
        y += iy;
    }
    return { pixels: t.pixels, steps: t.steps, columns, info };
}

// Брезенхем (отрезок)
function bresenhamLine(x1, y1, x2, y2) {
    const t = new Trace();
    let dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1);
    const sx = Math.sign(x2 - x1) || 1, sy = Math.sign(y2 - y1) || 1;
    const steep = dy > dx;
    if (steep) [dx, dy] = [dy, dx];
    const main = steep ? 'y' : 'x', minor = steep ? 'x' : 'y';
    const info = [
        `Δx = ${x2 - x1}, Δy = ${y2 - y1};  sx = ${sx}, sy = ${sy}`,
        steep ? '|Δy| > |Δx| — главная ось y (оси меняются ролями).' : '|Δx| ≥ |Δy| — главная ось x.',
        `Обозначим: A = ${dx} (по главной оси), B = ${dy} (по второй).`,
        `e₀ = 2B − A = ${2 * dy - dx}.  Если e ≥ 0: шаг по ${minor}, e −= 2A (${2 * dx}).  Всегда: шаг по ${main}, e += 2B (${2 * dy}).`,
    ];
    const columns = [{ key: 'i', label: 'Шаг' }, { key: 'x', label: 'x' }, { key: 'y', label: 'y' },
    { key: 'e', label: 'e' }, { key: 'act', label: 'Решение' }, { key: 'en', label: 'e следующее' }];
    let x = x1, y = y1, e = 2 * dy - dx;
    for (let i = 0; i <= dx; i++) {
        const row = { i, x, y, e };
        const pt = [x, y];
        if (i < dx) {
            if (e >= 0) {
                if (steep) x += sx; else y += sy;
                e -= 2 * dx;
                row.act = `e ≥ 0 → диагональ (${minor} ${steep ? (sx > 0 ? '+1' : '−1') : (sy > 0 ? '+1' : '−1')})`;
            } else {
                row.act = `e < 0 → только по ${main}`;
            }
            if (steep) y += sy; else x += sx;
            e += 2 * dy;
            row.en = e;
        } else {
            row.act = 'конец';
            row.en = '—';
        }
        t.step(row, [pt]);
    }
    return { pixels: t.pixels, steps: t.steps, columns, info };
}

// Брезенхем (окружность)
function bresenhamCircle(xc, yc, R) {
    const t = new Trace();
    const info = [
        `Центр (${xc}, ${yc}), R = ${R}. Строим дугу от (0, R) по часовой стрелке до x = y.`,
        `d₀ = 3 − 2R = ${3 - 2 * R}`,
        'Если d < 0: следующий пиксель (x+1, y),  d += 4x + 6',
        'Иначе: следующий пиксель (x+1, y−1),  d += 4(x − y) + 10',
        'Каждая точка (x, y) отражается в 8 октантов: (±x, ±y), (±y, ±x) и сдвигается на центр.',
    ];
    const columns = [{ key: 'i', label: 'Шаг' }, { key: 'x', label: 'x' }, { key: 'y', label: 'y' },
    { key: 'd', label: 'd' }, { key: 'act', label: 'Решение' }, { key: 'dn', label: 'd следующее' },
    { key: 'pts', label: 'Пиксели (8 октантов)' }];
    let x = 0, y = R, d = 3 - 2 * R, i = 0;
    while (x <= y) {
        const pts = [[x, y], [y, x], [y, -x], [x, -y], [-x, -y], [-y, -x], [-y, x], [-x, y]]
            .map(([px, py]) => [xc + px, yc + py]);
        const row = { i, x, y, d };
        if (d < 0) {
            d += 4 * x + 6;
            row.act = 'd < 0 → (x+1, y)';
        } else {
            d += 4 * (x - y) + 10;
            y--;
            row.act = 'd ≥ 0 → (x+1, y−1)';
        }
        x++;
        row.dn = x <= y ? d : '—';
        if (x > y) row.act += ', конец (x > y)';
        const uniq = [...new Set(pts.map(p => p.join(',')))];
        row.pts = uniq.map(s => `(${s})`).join(' ');
        t.step(row, uniq.map(s => s.split(',').map(Number)));
        i++;
    }
    return { pixels: t.pixels, steps: t.steps, columns, info };
}

// Кастл-Питвей
const reverse = s => s.split('').reverse().join('');

function castlePittewayMoves(A, B, log) {
    if (B === 0) return 's'.repeat(A);
    if (B === A) return 'd'.repeat(A);
    let x = A - B, y = B, m1 = 's', m2 = 'd';
    log && log({ x, y, m1, m2, act: 'начальные значения' });
    while (x !== y) {
        if (x > y) {
            x -= y;
            m2 = m1 + reverse(m2);
            log && log({ x, y, m1, m2, act: 'x > y: x −= y, m2 = m1 + rev(m2)' });
        } else {
            y -= x;
            m1 = m2 + reverse(m1);
            log && log({ x, y, m1, m2, act: 'x < y: y −= x, m1 = m2 + rev(m1)' });
        }
    }
    const moves = (m2 + reverse(m1)).repeat(x);
    log && log({ x, y, m1, m2, act: `x = y = ${x}: итог = (m2 + rev(m1)) × ${x}` });
    return moves;
}

function castlePitteway(x1, y1, x2, y2) {
    const t = new Trace();
    let A = Math.abs(x2 - x1), B = Math.abs(y2 - y1);
    const sx = Math.sign(x2 - x1) || 1, sy = Math.sign(y2 - y1) || 1;
    const steep = B > A;
    if (steep) [A, B] = [B, A];
    const main = steep ? 'y' : 'x';
    const short = s => (s.length > 40 ? s.slice(0, 40) + `… (${s.length})` : s);
    const info = [
        `Приводим к первому октанту: A = ${A} (главная ось ${main}), B = ${B}.`,
        `Ход s — шаг только по ${main}, ход d — шаг по обеим осям. Всего ходов A = ${A}, из них d — B = ${B}.`,
        `Начало: x = A − B = ${A - B}, y = B = ${B}, m1 = "s", m2 = "d"; повторяем, пока x ≠ y (это алгоритм Евклида для НОД).`,
    ];
    const columns = [{ key: 'i', label: 'Шаг' }, { key: 'stage', label: 'Этап' }, { key: 'xv', label: 'x / ход' },
    { key: 'yv', label: 'y' }, { key: 'm1', label: 'm1' }, { key: 'm2', label: 'm2' },
    { key: 'act', label: 'Действие' }, { key: 'pt', label: 'Пиксель' }];
    let i = 0;
    const moves = castlePittewayMoves(A, B, r => t.step({
        i: i++, stage: 'строка', xv: r.x, yv: r.y, m1: short(r.m1), m2: short(r.m2), act: r.act, pt: '',
    }));
    if (B === 0 || B === A) info.push(`B = ${B === 0 ? '0' : 'A'} — строка из одинаковых ходов "${B === 0 ? 's' : 'd'}".`);
    info.push(`Итоговая строка ходов: ${short(moves)}`);

    let x = x1, y = y1;
    t.step({ i: i++, stage: 'рисование', xv: '—', yv: '', m1: '', m2: '', act: 'начальная точка', pt: `(${x}, ${y})` }, [[x, y]]);
    for (const m of moves) {
        if (steep) { y += sy; if (m === 'd') x += sx; } else { x += sx; if (m === 'd') y += sy; }
        t.step({ i: i++, stage: 'рисование', xv: m, yv: '', m1: '', m2: '', act: m === 'd' ? 'диагональ' : `по ${main}`, pt: `(${x}, ${y})` }, [[x, y]]);
    }
    return { pixels: t.pixels, steps: t.steps, columns, info };
}

// Быстрые версии для замера
// out — Int32Array, в который пишутся пары (x, y); функция возвращает число точек.
function fastStepByStep(x1, y1, x2, y2, out) {
    const dx = x2 - x1, dy = y2 - y1;
    let n = 0;
    if (Math.abs(dx) >= Math.abs(dy)) {
        if (dx === 0) { out[0] = x1; out[1] = y1; return 1; }
        const k = dy / dx, b = y1 - k * x1, sx = dx > 0 ? 1 : -1;
        for (let x = x1, c = Math.abs(dx); c >= 0; c--, x += sx) { out[n++] = x; out[n++] = Math.round(k * x + b); }
    } else {
        const k = dx / dy, b = x1 - k * y1, sy = dy > 0 ? 1 : -1;
        for (let y = y1, c = Math.abs(dy); c >= 0; c--, y += sy) { out[n++] = Math.round(k * y + b); out[n++] = y; }
    }
    return n >> 1;
}

function fastDDA(x1, y1, x2, y2, out) {
    const dx = x2 - x1, dy = y2 - y1;
    const L = Math.max(Math.abs(dx), Math.abs(dy));
    if (L === 0) { out[0] = x1; out[1] = y1; return 1; }
    const ix = dx / L, iy = dy / L;
    let x = x1, y = y1, n = 0;
    for (let i = 0; i <= L; i++) { out[n++] = Math.round(x); out[n++] = Math.round(y); x += ix; y += iy; }
    return n >> 1;
}

function fastBresenhamLine(x1, y1, x2, y2, out) {
    let dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1);
    const sx = x2 >= x1 ? 1 : -1, sy = y2 >= y1 ? 1 : -1;
    let x = x1, y = y1, n = 0;
    if (dx >= dy) {
        let e = 2 * dy - dx;
        for (let i = 0; i <= dx; i++) {
            out[n++] = x; out[n++] = y;
            if (e >= 0) { y += sy; e -= 2 * dx; }
            x += sx; e += 2 * dy;
        }
    } else {
        let e = 2 * dx - dy;
        for (let i = 0; i <= dy; i++) {
            out[n++] = x; out[n++] = y;
            if (e >= 0) { x += sx; e -= 2 * dy; }
            y += sy; e += 2 * dx;
        }
    }
    return n >> 1;
}

function fastCastlePitteway(x1, y1, x2, y2, out) {
    let A = Math.abs(x2 - x1), B = Math.abs(y2 - y1);
    const sx = x2 >= x1 ? 1 : -1, sy = y2 >= y1 ? 1 : -1;
    const steep = B > A;
    if (steep) { const t = A; A = B; B = t; }
    const moves = castlePittewayMoves(A, B);
    let x = x1, y = y1, n = 0;
    out[n++] = x; out[n++] = y;
    for (let i = 0; i < moves.length; i++) {
        const d = moves.charCodeAt(i) === 100; // 'd'
        if (steep) { y += sy; if (d) x += sx; } else { x += sx; if (d) y += sy; }
        out[n++] = x; out[n++] = y;
    }
    return n >> 1;
}

function fastBresenhamCircle(xc, yc, R, out) {
    let x = 0, y = R, d = 3 - 2 * R, n = 0;
    while (x <= y) {
        out[n++] = xc + x; out[n++] = yc + y; out[n++] = xc + y; out[n++] = yc + x;
        out[n++] = xc + y; out[n++] = yc - x; out[n++] = xc + x; out[n++] = yc - y;
        out[n++] = xc - x; out[n++] = yc - y; out[n++] = xc - y; out[n++] = yc - x;
        out[n++] = xc - y; out[n++] = yc + x; out[n++] = xc - x; out[n++] = yc + y;
        if (d < 0) d += 4 * x + 6;
        else { d += 4 * (x - y) + 10; y--; }
        x++;
    }
    return n >> 1;
}

const ALGORITHMS = {
    step: { name: 'Пошаговый', shape: 'line', color: '#f28e2b', run: stepByStep, fast: fastStepByStep },
    dda: { name: 'ЦДА', shape: 'line', color: '#4e9fd8', run: dda, fast: fastDDA },
    bres: { name: 'Брезенхем', shape: 'line', color: '#59a14f', run: bresenhamLine, fast: fastBresenhamLine },
    cp: { name: 'Кастл-Питвей', shape: 'line', color: '#b07aa1', run: castlePitteway, fast: fastCastlePitteway },
    circle: { name: 'Брезенхем (окружность)', shape: 'circle', color: '#59a14f', run: bresenhamCircle, fast: fastBresenhamCircle },
};

if (typeof module !== 'undefined') module.exports = { ALGORITHMS, castlePittewayMoves };
