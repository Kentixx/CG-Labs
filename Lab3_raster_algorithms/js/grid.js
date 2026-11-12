// Привязка координат: целая точка (x, y) — центр клетки,
// Ось Y направлена вверх, как в математике.

class GridView {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.scale = 28;        // пикселей экрана на клетку
        this.ox = 0;
        this.oy = 0;
        this.minScale = 2;
        this.maxScale = 120;
        this.layers = [];
        this.ideal = null
        this.pending = null;    // первая точка, выбранная кликом
        this.hover = null;
        this.onChange = null;
        this.resize();
        new ResizeObserver(() => this.resize()).observe(canvas);
    }

    resize() {
        const r = this.canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        this.w = r.width;
        this.h = r.height;
        this.canvas.width = Math.round(r.width * dpr);
        this.canvas.height = Math.round(r.height * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.draw();
    }

    toScreen(x, y) {
        return [this.w / 2 + (x - this.ox) * this.scale, this.h / 2 - (y - this.oy) * this.scale];
    }

    toWorld(sx, sy) {
        return [this.ox + (sx - this.w / 2) / this.scale, this.oy - (sy - this.h / 2) / this.scale];
    }

    zoomAt(factor, sx = this.w / 2, sy = this.h / 2) {
        const [wx, wy] = this.toWorld(sx, sy);
        this.scale = Math.min(this.maxScale, Math.max(this.minScale, this.scale * factor));
        // точка под курсором остаётся на месте
        this.ox = wx - (sx - this.w / 2) / this.scale;
        this.oy = wy + (sy - this.h / 2) / this.scale;
        this.draw();
        this.onChange && this.onChange();
    }

    pan(dsx, dsy) {
        this.ox -= dsx / this.scale;
        this.oy += dsy / this.scale;
        this.draw();
    }

    // Подгонка вида под прямоугольник мировых координат
    fit(minX, minY, maxX, maxY, margin = 3) {
        minX -= margin; minY -= margin; maxX += margin; maxY += margin;
        this.ox = (minX + maxX) / 2;
        this.oy = (minY + maxY) / 2;
        const s = Math.min(this.w / (maxX - minX + 1), this.h / (maxY - minY + 1));
        this.scale = Math.min(this.maxScale, Math.max(this.minScale, s));
        this.draw();
        this.onChange && this.onChange();
    }

    // Шаг подписей: 1, 2, 5, 10, 20, 50 ...
    labelStep() {
        const minPx = 34;
        for (const base of [1, 10, 100, 1000]) {
            for (const m of [1, 2, 5]) {
                if (base * m * this.scale >= minPx) return base * m;
            }
        }
        return 10000;
    }

    draw() {
        const { ctx, w, h, scale } = this;
        if (!w || !h) return;
        const css = getComputedStyle(document.documentElement);
        const c = name => css.getPropertyValue(name).trim();
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = c('--canvas');
        ctx.fillRect(0, 0, w, h);

        const [wx0, wy1] = this.toWorld(0, 0);
        const [wx1, wy0] = this.toWorld(w, h);
        const ix0 = Math.floor(wx0) - 1, ix1 = Math.ceil(wx1) + 1;
        const iy0 = Math.floor(wy0) - 1, iy1 = Math.ceil(wy1) + 1;

        // 1. Пиксели алгоритмов.
        const visible = this.layers.filter(l => l.pixels.length);
        visible.forEach((layer, li) => {
            const n = visible.length;
            ctx.fillStyle = layer.color;
            ctx.globalAlpha = layer.dim ? 0.35 : 0.9;
            for (const p of layer.pixels) {
                if (p.x < ix0 || p.x > ix1 || p.y < iy0 || p.y > iy1) continue;
                const [sx, sy] = this.toScreen(p.x - 0.5, p.y + 0.5);
                const bh = scale / n;
                ctx.fillRect(sx, sy + li * bh, scale, Math.max(bh, 0.6));
            }
        });
        ctx.globalAlpha = 1;

        // 2. Линии сетки — границы клеток
        if (scale >= 6) {
            ctx.strokeStyle = c('--grid');
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let x = ix0; x <= ix1; x++) {
                const [sx] = this.toScreen(x - 0.5, 0);
                ctx.moveTo(Math.round(sx) + 0.5, 0);
                ctx.lineTo(Math.round(sx) + 0.5, h);
            }
            for (let y = iy0; y <= iy1; y++) {
                const [, sy] = this.toScreen(0, y - 0.5);
                ctx.moveTo(0, Math.round(sy) + 0.5);
                ctx.lineTo(w, Math.round(sy) + 0.5);
            }
            ctx.stroke();
        }

        // 3. Центры клеток — точки с целыми координатами
        if (scale >= 18) {
            ctx.fillStyle = c('--grid-dot');
            for (let x = ix0; x <= ix1; x++) {
                for (let y = iy0; y <= iy1; y++) {
                    const [sx, sy] = this.toScreen(x, y);
                    ctx.fillRect(sx - 1, sy - 1, 2, 2);
                }
            }
        }

        // 4. Оси координат проходят через центры клеток x = 0 и y = 0
        const [axX, axY] = this.toScreen(0, 0);
        ctx.strokeStyle = c('--axis');
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, axY); ctx.lineTo(w, axY);
        ctx.moveTo(axX, 0); ctx.lineTo(axX, h);
        ctx.stroke();
        // стрелки
        ctx.fillStyle = c('--axis');
        ctx.beginPath();
        ctx.moveTo(w - 2, axY); ctx.lineTo(w - 12, axY - 5); ctx.lineTo(w - 12, axY + 5);
        ctx.moveTo(axX, 2); ctx.lineTo(axX - 5, 12); ctx.lineTo(axX + 5, 12);
        ctx.fill();

        // 5. Деления и подписи
        const step = this.labelStep();
        const ly = Math.min(Math.max(axY, 4), h - 20);
        const lx = Math.min(Math.max(axX, 30), w - 4);
        ctx.font = '11px "IBM Plex Mono", monospace';
        ctx.fillStyle = c('--label');
        ctx.strokeStyle = c('--axis');
        ctx.lineWidth = 1;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        for (let x = Math.ceil(wx0 / step) * step; x <= wx1; x += step) {
            const [sx] = this.toScreen(x, 0);
            ctx.beginPath(); ctx.moveTo(sx, ly - 4); ctx.lineTo(sx, ly + 4); ctx.stroke();
            if (x !== 0 && sx < w - 18) ctx.fillText(x, sx, ly + 6);
        }
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        for (let y = Math.ceil(wy0 / step) * step; y <= wy1; y += step) {
            const [, sy] = this.toScreen(0, y);
            ctx.beginPath(); ctx.moveTo(lx - 4, sy); ctx.lineTo(lx + 4, sy); ctx.stroke();
            if (y !== 0) ctx.fillText(y, lx - 7, sy);
        }
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillText('0', axX - 5, axY + 5);
        ctx.font = '600 13px "IBM Plex Sans", sans-serif';
        ctx.fillText('X', w - 6, axY - 22);
        ctx.textAlign = 'left';
        ctx.fillText('Y', axX + 8, 4);

        // 6. Идеальная (непрерывная) фигура поверх пикселей
        if (this.ideal) {
            ctx.strokeStyle = c('--ideal');
            ctx.lineWidth = 1.5;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            if (this.ideal.type === 'line') {
                const a = this.toScreen(this.ideal.x1, this.ideal.y1);
                const b = this.toScreen(this.ideal.x2, this.ideal.y2);
                ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
            } else {
                const [cx, cy] = this.toScreen(this.ideal.xc, this.ideal.yc);
                ctx.arc(cx, cy, this.ideal.R * scale, 0, Math.PI * 2);
            }
            ctx.stroke();
            ctx.setLineDash([]);
        }

        // 7. Подсветка пикселей текущего шага анимации
        for (const layer of visible) {
            if (!layer.highlight) continue;
            ctx.strokeStyle = c('--highlight');
            ctx.lineWidth = 2.5;
            for (const p of layer.highlight) {
                const [sx, sy] = this.toScreen(p.x - 0.5, p.y + 0.5);
                ctx.strokeRect(sx + 1, sy + 1, scale - 2, scale - 2);
            }
        }

        // 8. Первая точка, выбранная мышью, и клетка под курсором
        if (this.pending) {
            const [sx, sy] = this.toScreen(this.pending.x, this.pending.y);
            ctx.fillStyle = c('--highlight');
            ctx.beginPath(); ctx.arc(sx, sy, Math.max(4, scale * 0.25), 0, Math.PI * 2); ctx.fill();
        }
        if (this.hover && scale >= 6) {
            const [sx, sy] = this.toScreen(this.hover.x - 0.5, this.hover.y + 0.5);
            ctx.strokeStyle = c('--hover');
            ctx.lineWidth = 1;
            ctx.strokeRect(sx + 0.5, sy + 0.5, scale - 1, scale - 1);
        }
    }
}
