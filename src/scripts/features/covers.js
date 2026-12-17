/**
 * Dot-matrix covers for the projects. Each one is a small function that says,
 * for a cell and a moment in time, whether the dot is off, lit, coloured or dim.
 * They sit still until the visitor hovers, focuses or (on touch) scrolls to them.
 */

const COLS = 48;
const ROWS = 27;
const FPS = 20;
const OFF = 0, LIT = 1, COLOR = 2, DIM = 3;

/** @typedef {(x: number, y: number, t: number) => number} Cover */

/** A steady pseudo-random number between 0 and 1. @param {number} n */
const noise = (n) => {
    const s = Math.sin(n * 127.1) * 43758.5453;
    return s - Math.floor(s);
};

/** Distance from a point to a line segment. @type {(x: number, y: number, ax: number, ay: number, bx: number, by: number) => number} */
const toLine = (x, y, ax, ay, bx, by) => {
    const dx = bx - ax, dy = by - ay;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - ax - k * dx, y - ay - k * dy);
};

/** @type {{ [name: string]: { color: string, draw: Cover } }} */
const COVERS = {
    // Ten bands, like the real equalizer.
    fxsound: {
        color: '#ffa02e',
        draw(x, y, t) {
            const band = Math.floor((x - 4) / 4);
            if (band < 0 || band > 9 || (x - 4) % 4 === 3) return OFF;
            const level = 0.52 + 0.3 * Math.sin(band * 0.8 + 0.6 + t * 2.4) + 0.18 * Math.sin(band * 2.1 - t * 3.7);
            const top = 23 - Math.round(2 + 17 * Math.max(0, Math.min(1, level)));
            if (y > 23 || y < top) return OFF;
            return y === top ? COLOR : y === top + 1 ? OFF : LIT;
        }
    },
    // A seismograph catching something.
    tayari: {
        color: '#ffd23f',
        draw(x, y, t) {
            const step = x + Math.floor(t * 14);
            const phase = step % 52;
            const burst = Math.exp(-(((phase - 25) / 8) ** 2));
            const swing = (step % 2 ? 1 : -1) * (0.35 + 0.65 * noise(step)) * 12 * burst;
            const value = Math.round(swing);
            const lit = value === 0 ? y === 13 : y >= Math.min(13, 13 + value) && y <= Math.max(13, 13 + value);
            if (lit) return burst > 0.45 ? COLOR : LIT;
            return y === 13 ? DIM : OFF;
        }
    },
    // Rings from the app's own icon, sending outwards.
    airshare: {
        color: '#ff2f2f',
        draw(x, y, t) {
            const d = Math.hypot(x - 23.5, y - 19);
            if (d < 2.9) return COLOR;
            const sparks = [[7, 6, 1], [38, 3, 0], [43, 9, 1], [4, 14, 0]];
            for (const [sx, sy, plus] of sparks) {
                const near = Math.abs(x - sx) + Math.abs(y - sy);
                if (plus && near === 1) return COLOR;
                if (near === 0) return plus ? OFF : LIT;
            }
            if (y > 21) return OFF;
            const ring = Math.round((d - 6) / 3.2);
            if (ring < 0 || ring > 3 || Math.abs(d - (6 + ring * 3.2)) > 0.55) return OFF;
            return ring === Math.floor(t * 4) % 4 ? COLOR : LIT;
        }
    },
    // One prompt, with agents circling it.
    swarm: {
        color: '#4fd6a0',
        draw(x, y, t) {
            if (toLine(x, y, 17, 8, 22.5, 13) < 0.95 || toLine(x, y, 22.5, 13, 17, 18) < 0.95) return LIT;
            if (x >= 25 && x <= 31 && y >= 17 && y <= 18) return Math.floor(t * 2) % 2 ? DIM : COLOR;
            for (let i = 0; i < 7; i++) {
                const a = (i / 7) * Math.PI * 2 + 0.35 + t * 0.7;
                const ax = Math.round(23.5 + Math.cos(a) * 20), ay = Math.round(13 + Math.sin(a) * 11);
                if ((x === ax || x === ax + 1) && (y === ay || y === ay + 1)) return i % 3 === 0 ? COLOR : LIT;
            }
            return OFF;
        }
    },
    // Three in a row, played move by move.
    tictactoe: {
        color: '#a98bff',
        draw(x, y, t) {
            const bx = x - 12, by = y - 2;
            if (bx < 0 || bx > 22 || by < 0 || by > 22) {
                const n = noise(x * 31 + y * 57);
                return n > 0.955 ? (noise(n * 99 + Math.floor(t * 3)) > 0.45 ? DIM : LIT) : OFF;
            }
            if (bx % 8 === 7 || by % 8 === 7) return DIM;
            const moves = ['4o', '0x', '2o', '6x', '3o', '5x', '1x', '7o'];
            const played = t === 0 ? 5 : Math.floor(t * 2.2) % 8 + 1;
            const cell = Math.floor(by / 8) * 3 + Math.floor(bx / 8);
            const move = moves.slice(0, played).find(m => Number(m[0]) === cell);
            if (!move) return OFF;
            const cx = (bx % 8) - 3, cy = (by % 8) - 3;
            if (move[1] === 'x') return Math.abs(cx) === Math.abs(cy) && Math.abs(cx) < 3 ? LIT : OFF;
            const r = Math.hypot(cx, cy);
            return r > 1.9 && r < 2.5 ? COLOR : OFF;
        }
    },
    // The bot, with a message on the way.
    scrumbot: {
        color: '#5fa8ff',
        draw(x, y, t) {
            const inX = x >= 12 && x <= 31, inY = y >= 8 && y <= 22;
            const corner = (x === 12 || x === 31) && (y === 8 || y === 22);
            if (inX && inY && !corner && (x === 12 || x === 31 || y === 8 || y === 22)) return LIT;
            if ((x === 10 || x === 33) && y >= 13 && y <= 17) return LIT;
            if ((x === 21 || x === 22) && y >= 5 && y <= 7) return LIT;
            if (x >= 20 && x <= 23 && y >= 1 && y <= 4 && !((x === 20 || x === 23) && (y === 1 || y === 4))) return COLOR;
            const blink = t > 0 && t % 2.6 > 2.4;
            if (((x >= 16 && x <= 18) || (x >= 25 && x <= 27)) && (blink ? y === 13 : y >= 12 && y <= 14)) return COLOR;
            if ((x >= 19 && x <= 24 && y === 19) || ((x === 18 || x === 25) && y === 18)) return LIT;
            for (let i = 0; i < 3; i++) {
                if (x >= 37 + i * 3 && x <= 38 + i * 3 && y >= 9 && y <= 10) return Math.floor(t * 4) % 3 === i ? COLOR : LIT;
            }
            return OFF;
        }
    },
    // A lens passing over pages of text.
    assistant: {
        color: '#3fcbe0',
        draw(x, y, t) {
            const cx = 27 + 9 * Math.sin(t * 1.1), cy = 11.5 + 3 * Math.sin(t * 1.7);
            const d = Math.hypot(x - cx, y - cy);
            if (Math.abs(d - 8) < 0.75) return LIT;
            if (d > 8 && toLine(x, y, cx + 6.2, cy + 6.2, cx + 11.5, cy + 11.5) < 1) return LIT;
            const line = (y - 2) % 4 === 0 && x >= 5 && x <= 42 && noise(Math.floor(x / 3) + y * 13) > 0.22;
            return line ? (d < 7 ? COLOR : DIM) : OFF;
        }
    },
    // Mail on its way out.
    outreach: {
        color: '#ff8a4c',
        draw(x, y, t) {
            const left = 17 + Math.round(2 * Math.sin(t * 3)), right = left + 23;
            if (x >= left && x <= right && y >= 6 && y <= 21) {
                if (x === left || x === right || y === 6 || y === 21) return LIT;
                const mid = (left + right) / 2;
                return Math.abs(y - (15 - Math.abs(x - mid) * 0.75)) < 0.6 && y < 16 ? COLOR : OFF;
            }
            const trail = [[8, 9], [12, 13], [17, 7]].find(([row]) => row === y);
            if (!trail || x >= left - 2) return OFF;
            const reach = left - 2 - trail[1];
            return x >= reach && (x + Math.floor(t * 16)) % 5 !== 0 ? DIM : OFF;
        }
    }
};

/** @param {HTMLCanvasElement} canvas @param {{ color: string, draw: Cover }} cover @param {number} t */
function paint(canvas, cover, t) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const cell = canvas.width / COLS;
    const size = Math.max(1, Math.round(cell * 0.74));
    const inset = Math.round((cell - size) / 2);
    const styles = ['rgba(255,255,255,0.055)', '#f4f6f8', cover.color, 'rgba(255,255,255,0.3)'];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    /** @type {number[][]} */
    const buckets = [[], [], [], []];
    for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) buckets[cover.draw(x, y, t)].push(x, y);
    }
    buckets.forEach((cells, kind) => {
        ctx.fillStyle = styles[kind];
        for (let i = 0; i < cells.length; i += 2) ctx.fillRect(cells[i] * cell + inset, cells[i + 1] * cell + inset, size, size);
    });
}

/** @param {() => boolean} motionAllowed */
export function initCovers(motionAllowed) {
    const touch = window.matchMedia('(hover: none)').matches;

    document.querySelectorAll('canvas[data-cover]').forEach(el => {
        const canvas = /** @type {HTMLCanvasElement} */ (el);
        const cover = COVERS[canvas.dataset.cover || ''];
        const card = canvas.closest('.project');
        if (!cover || !card) return;
        let time = 0, last = 0, frame = 0;

        const resize = () => {
            const cell = Math.max(4, Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 2) / COLS));
            if (canvas.width === cell * COLS) return;
            canvas.width = cell * COLS;
            canvas.height = cell * ROWS;
            paint(canvas, cover, time);
        };
        new ResizeObserver(resize).observe(canvas);

        /** @param {number} now */
        const tick = (now) => {
            if (!motionAllowed()) {
                frame = 0;
                return;
            }
            frame = requestAnimationFrame(tick);
            if (now - last < 1000 / FPS) return;
            time += Math.min(0.1, (now - last) / 1000);
            last = now;
            paint(canvas, cover, time);
        };
        const play = () => {
            if (frame || !motionAllowed()) return;
            last = performance.now();
            frame = requestAnimationFrame(tick);
        };
        const stop = () => {
            cancelAnimationFrame(frame);
            frame = 0;
        };

        if (touch) {
            new IntersectionObserver(([entry]) => (entry.isIntersecting ? play() : stop()), { rootMargin: '-30% 0px -30% 0px' }).observe(canvas);
        } else {
            card.addEventListener('pointerenter', play);
            card.addEventListener('pointerleave', stop);
            card.addEventListener('focusin', play);
            card.addEventListener('focusout', stop);
        }
    });
}
