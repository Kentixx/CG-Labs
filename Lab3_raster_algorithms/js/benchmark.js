// Замер времени работы "быстрых" (без протоколирования) версий алгоритмов.
// Для отрезков берутся 8 отрезков заданной длины — по одному в каждом октанте,
// для окружности — окружность заданного радиуса.

const BENCH_SIZES = [10, 100, 1000];
const BENCH_MIN_TIME = 200;

function benchCases(shape, L) {
    if (shape === 'circle') return [[0, 0, L]];
    const a = L, b = Math.round(L * 0.37);
    return [[a, b], [b, a], [-b, a], [-a, b], [-a, -b], [-b, -a], [b, -a], [a, -b]].map(([x, y]) => [0, 0, x, y]);
}

function benchOne(alg, L) {
    const cases = benchCases(alg.shape, L);
    const out = new Int32Array(L * 16 + 64);
    let pixels = 0, sink = 0;
    for (let i = 0; i < 200; i++) for (const c of cases) sink += alg.fast(...c, out); // прогрев JIT
    for (const c of cases) pixels += alg.fast(...c, out);
    let calls = 0;
    const t0 = performance.now();
    let t;
    do {
        for (let i = 0; i < 50; i++) for (const c of cases) { sink += alg.fast(...c, out); calls++; }
        t = performance.now() - t0;
    } while (t < BENCH_MIN_TIME);
    const perCall = t / calls;                 // мс
    const pxPerCall = pixels / cases.length;
    return {
        us: perCall * 1000,
        nsPerPixel: perCall * 1e6 / pxPerCall,
        pixels: Math.round(pxPerCall),
        calls,
        sink,
    };
}

async function runBenchmark(keys, onProgress) {
    const results = {};
    const total = keys.length * BENCH_SIZES.length;
    let done = 0;
    for (const key of keys) {
        results[key] = {};
        for (const L of BENCH_SIZES) {
            await new Promise(r => setTimeout(r, 0));
            results[key][L] = benchOne(ALGORITHMS[key], L);
            onProgress && onProgress(++done / total, results);
        }
    }
    return results;
}
