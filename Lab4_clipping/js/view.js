// Координатная плоскость с масштабированием и перемещением. Ось Y направлена вверх.

class GridView {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.scale = 24;        // количество пикселей экрана на единицу
        this.ox = 0;
        this.oy = 0;
        this.minScale = 0.05;
        this.maxScale = 3000;
        this.onPaint = null;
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

    fit(minX, minY, maxX, maxY) {
        const mx = Math.max((maxX - minX) * 0.12, 0.5), my = Math.max((maxY - minY) * 0.12, 0.5);
        minX -= mx; maxX += mx; minY -= my; maxY += my;
        this.ox = (minX + maxX) / 2;
        this.oy = (minY + maxY) / 2;
        const s = Math.min(this.w / (maxX - minX), this.h / (maxY - minY));
        this.scale = Math.min(this.maxScale, Math.max(this.minScale, s));
        this.draw();
        this.onChange && this.onChange();
    }

    // Шаг подписей и сетки: 1, 2, 5 · 10ⁿ
    labelStep() {
        for (let e = -3; e <= 6; e++) {
            for (const m of [1, 2, 5]) {
                const s = m * Math.pow(10, e);
                if (s * this.scale >= 48) return s;
            }
        }
        return 1e7;
    }

    decimals(step) {
        return step >= 1 ? 0 : Math.ceil(-Math.log10(step) - 1e-9);
    }

    draw() {
        const { ctx, w, h } = this;
        if (!w || !h) return;
        const css = getComputedStyle(document.documentElement);
        const c = name => css.getPropertyValue(name).trim();
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = c('--canvas');
        ctx.fillRect(0, 0, w, h);

        const [wx0, wy1] = this.toWorld(0, 0);
        const [wx1, wy0] = this.toWorld(w, h);
        const step = this.labelStep();
        const dec = this.decimals(step);

        // сетка
        ctx.strokeStyle = c('--grid');
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = Math.ceil(wx0 / step) * step; x <= wx1; x += step) {
            const [sx] = this.toScreen(x, 0);
            ctx.moveTo(Math.round(sx) + 0.5, 0); ctx.lineTo(Math.round(sx) + 0.5, h);
        }
        for (let y = Math.ceil(wy0 / step) * step; y <= wy1; y += step) {
            const [, sy] = this.toScreen(0, y);
            ctx.moveTo(0, Math.round(sy) + 0.5); ctx.lineTo(w, Math.round(sy) + 0.5);
        }
        ctx.stroke();

        // оси
        const [axX, axY] = this.toScreen(0, 0);
        ctx.strokeStyle = c('--axis');
        ctx.fillStyle = c('--axis');
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, axY); ctx.lineTo(w, axY);
        ctx.moveTo(axX, 0); ctx.lineTo(axX, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(w - 2, axY); ctx.lineTo(w - 12, axY - 5); ctx.lineTo(w - 12, axY + 5);
        ctx.moveTo(axX, 2); ctx.lineTo(axX - 5, 12); ctx.lineTo(axX + 5, 12);
        ctx.fill();

        // деления и подписи
        const ly = Math.min(Math.max(axY, 4), h - 20);
        const lx = Math.min(Math.max(axX, 34), w - 4);
        ctx.font = '11px "IBM Plex Mono", monospace';
        ctx.fillStyle = c('--label');
        ctx.lineWidth = 1;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const fx = v => (Math.abs(v) < step / 2 ? 0 : v).toFixed(dec).replace('-', '−');
        for (let x = Math.ceil(wx0 / step) * step; x <= wx1; x += step) {
            const [sx] = this.toScreen(x, 0);
            ctx.beginPath(); ctx.moveTo(sx, ly - 4); ctx.lineTo(sx, ly + 4); ctx.stroke();
            if (Math.abs(x) > step / 2 && sx < w - 18) ctx.fillText(fx(x), sx, ly + 6);
        }
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        for (let y = Math.ceil(wy0 / step) * step; y <= wy1; y += step) {
            const [, sy] = this.toScreen(0, y);
            ctx.beginPath(); ctx.moveTo(lx - 4, sy); ctx.lineTo(lx + 4, sy); ctx.stroke();
            if (Math.abs(y) > step / 2) ctx.fillText(fx(y), lx - 7, sy);
        }
        ctx.textBaseline = 'top';
        ctx.fillText('0', axX - 5, axY + 5);
        ctx.font = '600 13px "IBM Plex Sans", sans-serif';
        ctx.fillText('X', w - 6, axY - 22);
        ctx.textAlign = 'left';
        ctx.fillText('Y', axX + 8, 4);

        this.onPaint && this.onPaint(ctx, this, c);
    }
}
