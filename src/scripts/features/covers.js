/**
 * Dot-matrix covers for the projects. Each one is a small function that says,
 * for a cell and a moment in time, whether the dot is off, lit, coloured or dim.
 * On wide screens one large board shows the project being read and redraws itself,
 * dot by dot, for the next. On narrow screens every project keeps its own cover.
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

/**
 * Paint the dots that differ from what is already there.
 * @param {HTMLCanvasElement} canvas
 * @param {string[]} shown the colour of every dot on the canvas, updated here
 * @param {string[]} colors what to fill for each value `sample` returns
 * @param {(x: number, y: number) => number} sample
 */
function paint(canvas, shown, colors, sample) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const cell = canvas.width / COLS;
    const size = Math.max(1, Math.round(cell * 0.74));
    const inset = Math.round((cell - size) / 2);
    for (let y = 0, i = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++, i++) {
            const color = colors[sample(x, y)];
            if (shown[i] === color) continue;
            shown[i] = color;
            ctx.clearRect(x * cell, y * cell, cell, cell);
            ctx.fillStyle = color;
            ctx.fillRect(x * cell + inset, y * cell + inset, size, size);
        }
    }
}

/**
 * A canvas that can show any cover, and sweep from one to another.
 * @param {HTMLCanvasElement} canvas
 * @param {string} first
 * @param {() => boolean} motionAllowed
 */
function createDisplay(canvas, first, motionAllowed) {
    let cover = COVERS[first], previous = cover;
    let time = 0, last = 0, frame = 0, sweep = 1, visible = false, near = false;
    /** @type {string[]} */
    let shown = [];

    const draw = () => {
        const colors = ['rgba(255,255,255,0.055)', '#f4f6f8', cover.color, 'rgba(255,255,255,0.3)', previous.color];
        paint(canvas, shown, colors, (x, y) => {
            // The change runs left to right with a ragged edge that flashes the new colour.
            const edge = sweep * 1.3 - x / COLS - noise(x * 7 + y * 131) * 0.22;
            if (sweep >= 1 || edge > 0.07) return cover.draw(x, y, time);
            if (edge > 0) return COLOR;
            const old = previous.draw(x, y, time);
            return old === COLOR ? 4 : old;
        });
    };

    const fit = () => {
        if (!near) return;
        const cell = Math.max(4, Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 2) / COLS));
        if (canvas.width === cell * COLS) return;
        canvas.width = cell * COLS;
        canvas.height = cell * ROWS;
        shown = [];
        draw();
    };
    new ResizeObserver(fit).observe(canvas);
    // Drawn for the first time shortly before it scrolls into view.
    const approach = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        approach.disconnect();
        near = true;
        fit();
    }, { rootMargin: '600px' });
    approach.observe(canvas);

    /** @param {number} now */
    const tick = (now) => {
        frame = 0;
        if (!visible) return;
        if (!motionAllowed()) {
            if (sweep < 1) {
                sweep = 1;
                draw();
            }
            return;
        }
        frame = requestAnimationFrame(tick);
        if (now - last < 1000 / (sweep < 1 ? 60 : FPS)) return;
        const step = Math.min(0.1, (now - last) / 1000);
        last = now;
        time += step;
        sweep = Math.min(1, sweep + step / 0.6);
        draw();
    };
    const play = () => {
        if (frame || !visible || !motionAllowed()) return;
        last = performance.now();
        frame = requestAnimationFrame(tick);
    };

    return {
        play,
        /** @param {boolean} value */
        setVisible(value) {
            visible = value;
            play();
        },
        /** @param {string} name */
        show(name) {
            if (COVERS[name] === cover) return;
            previous = cover;
            cover = COVERS[name];
            sweep = visible && motionAllowed() ? 0 : 1;
            draw();
            play();
        }
    };
}

/**
 * @param {() => boolean} motionAllowed
 * @returns {() => void} call it when the answer from motionAllowed may have changed
 */
export function initCovers(motionAllowed) {
    const board = /** @type {HTMLAnchorElement} */ (document.querySelector('.board'));
    const list = /** @type {HTMLElement} */ (document.querySelector('.project-list'));
    const projects = [...list.querySelectorAll('.project')].map(el => {
        const canvas = /** @type {HTMLCanvasElement} */ (el.querySelector('canvas'));
        const link = /** @type {HTMLAnchorElement} */ (el.querySelector('.cover'));
        const text = /** @type {HTMLElement} */ (el.querySelector('.project-text'));
        const title = el.querySelector('h3')?.textContent || '';
        return { el: /** @type {HTMLElement} */ (el), text, title, canvas, name: canvas.dataset.cover || '', href: link.href };
    });

    // One cover per project, moving while it is in the middle of the screen.
    // These are hidden, and so never intersect, when the board is showing.
    const displays = projects.map(({ canvas, name }) => {
        const display = createDisplay(canvas, name, motionAllowed);
        new IntersectionObserver(([entry]) => display.setVisible(entry.isIntersecting), { rootMargin: '-30% 0px -30% 0px' }).observe(canvas);
        return display;
    });

    const boardName = /** @type {HTMLElement} */ (board.querySelector('.board-name'));
    const boardCanvas = /** @type {HTMLCanvasElement} */ (board.querySelector('canvas'));
    const boardDisplay = createDisplay(boardCanvas, projects[0].name, motionAllowed);
    new IntersectionObserver(([entry]) => boardDisplay.setVisible(entry.isIntersecting)).observe(boardCanvas);

    /** @param {typeof projects[number]} project */
    const activate = (project) => {
        projects.forEach(({ el }) => el.classList.toggle('is-active', el === project.el));
        board.href = project.href;
        boardName.textContent = project.title;
        boardDisplay.show(project.name);
    };

    // Whichever project is level with the middle of the board is the one it shows.
    const follow = () => {
        if (!board.offsetParent) return;
        const box = board.getBoundingClientRect();
        const middle = box.top + box.height / 2;
        let nearest = projects[0], shortest = Infinity;
        for (const project of projects) {
            const { top, bottom } = project.text.getBoundingClientRect();
            const distance = Math.max(top - middle, middle - bottom, 0);
            if (distance < shortest) {
                shortest = distance;
                nearest = project;
            }
        }
        activate(nearest);
    };
    let waiting = false;
    const onScroll = () => {
        if (waiting) return;
        waiting = true;
        requestAnimationFrame(() => {
            waiting = false;
            follow();
        });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    follow();
    if (!list.querySelector('.is-active')) activate(projects[0]);

    // Pointing at a project, or tabbing to its links, shows it straight away.
    // pointermove, because scrolling under a still pointer also fires pointerenter.
    for (const project of projects) {
        project.el.addEventListener('pointermove', () => activate(project), { passive: true });
        project.el.addEventListener('focusin', () => activate(project));
    }

    return () => [boardDisplay, ...displays].forEach(display => display.play());
}
