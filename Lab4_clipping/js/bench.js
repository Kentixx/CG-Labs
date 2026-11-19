// Сравнение алгоритмов отсечения отрезков на воспроизводимых наборах данных.
// Окно [0, 100] × [0, 100]. Время — быстрые версии, счётчики операций — подробные.

const BENCH_WIN = { xmin: 0, ymin: 0, xmax: 100, ymax: 100 };
const BENCH_N = 20000;
const BENCH_COUNT_N = 1000;
const BENCH_MIN_TIME = 150;

const BENCH_SCENARIOS = [
    { key: 'in', name: 'Целиком внутри окна' },
    { key: 'out', name: 'Целиком снаружи (с одной стороны)' },
    { key: 'rand', name: 'Случайные в окрестности окна' },
    { key: 'cross', name: 'Один конец внутри, другой снаружи' },
];

function mulberry32(a) {
    return () => {
        a |= 0; a = a + 0x6D2B79F5 | 0;
        let t = Math.imul(a ^ a >>> 15, 1 | a);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

function genScenario(key, n) {
    const rnd = mulberry32(11), a = new Float64Array(n * 4);
    const u = (lo, hi) => lo + (hi - lo) * rnd();
    const w = BENCH_WIN;
    for (let i = 0; i < n; i++) {
        let x1, y1, x2, y2;
        if (key === 'in') { x1 = u(10, 90); y1 = u(10, 90); x2 = u(10, 90); y2 = u(10, 90); }
        else if (key === 'out') { x1 = u(-100, -5); y1 = u(-50, 150); x2 = u(-100, -5); y2 = u(-50, 150); }
        else if (key === 'rand') { x1 = u(-100, 200); y1 = u(-100, 200); x2 = u(-100, 200); y2 = u(-100, 200); }
        else {
            x1 = u(10, 90); y1 = u(10, 90);
            do { x2 = u(-100, 200); y2 = u(-100, 200); } while (outcode(x2, y2, w.xmin, w.ymin, w.xmax, w.ymax) === 0);
        }
        a.set([x1, y1, x2, y2], i * 4);
    }
    return a;
}

function timeOne(alg, data) {
    const n = data.length / 4, out = new Float64Array(4), w = BENCH_WIN;
    let sink = 0;
    const pass = () => {
        let acc = 0;
        for (let i = 0; i < n; i++) {
            const j = i * 4;
            acc += alg.fast(data[j], data[j + 1], data[j + 2], data[j + 3], w.xmin, w.ymin, w.xmax, w.ymax, out);
        }
        return acc;
    };
    for (let i = 0; i < 5; i++) sink += pass();
    let passes = 0;
    const t0 = performance.now();
    let t;
    do { for (let i = 0; i < 5; i++) { sink += pass(); passes++; } t = performance.now() - t0; } while (t < BENCH_MIN_TIME);
    return { ns: t * 1e6 / (passes * n), sink };
}

function countOne(alg, data) {
    const n = Math.min(BENCH_COUNT_N, data.length / 4);
    let cmp = 0, div = 0, iter = 0, acc = 0;
    for (let i = 0; i < n; i++) {
        const j = i * 4;
        const r = alg.run(data[j], data[j + 1], data[j + 2], data[j + 3], BENCH_WIN);
        cmp += r.cmp; div += r.div; iter += r.iter; if (r.seg) acc++;
    }
    return { cmp: cmp / n, div: div / n, iter: iter / n, accepted: acc / n };
}

async function runBenchmark(onProgress) {
    const results = [];
    const total = BENCH_SCENARIOS.length * Object.keys(SEG_ALGS).length;
    let done = 0;
    for (const sc of BENCH_SCENARIOS) {
        const data = genScenario(sc.key, BENCH_N);
        const row = { scenario: sc, algs: {} };
        for (const k of Object.keys(SEG_ALGS)) {
            await new Promise(r => setTimeout(r, 0));
            row.algs[k] = { ...timeOne(SEG_ALGS[k], data), ...countOne(SEG_ALGS[k], data) };
            onProgress && onProgress(++done / total, results.concat([row]));
        }
        results.push(row);
    }
    return results;
}
