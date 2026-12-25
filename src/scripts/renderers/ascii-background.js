/**
 * Plays a small video as coloured ASCII characters.
 *
 * The GPU does the work in two passes. The first runs once per character: it
 * reads the video, sharpens it, applies the light of the day and picks a tone.
 * The second runs once per pixel and only looks up that result and a glyph, so
 * more characters cost almost nothing and weak GPUs keep up. Without a usable
 * GPU it falls back to a coarser 2D canvas. A poster image is drawn first, so
 * there is a picture before, or instead of, the video.
 */

const CHARS = ' .`-,:;_~=+!?cbairoxzsnue0123456789ABDEGHKNQRSUWXZ$#%&@';
const TONES = 40;
const FONT = '"JetBrains Mono", monospace';

/**
 * How finely the picture is drawn. `cell` is the height of a character on the
 * page and `min` its height in real pixels, below which it stops being a
 * character. `dpr` caps the resolution (the second number is for touch screens)
 * and `fallback` caps the number of characters when there is no GPU.
 * @typedef {'low' | 'medium' | 'high'} Detail
 * @type {{ [detail in Detail]: { cell: number, min: number, dpr: [number, number], fallback: number } }}
 */
const DETAIL = {
    low: { cell: 11, min: 11, dpr: [1, 1.25], fallback: 2000 },
    medium: { cell: 7, min: 9, dpr: [2, 1.5], fallback: 3200 },
    high: { cell: 5.5, min: 7, dpr: [2, 2], fallback: 5000 }
};

/** @param {Detail} detail @param {number} dpr */
const cellSize = (detail, dpr) => Math.round(Math.max(DETAIL[detail].min, DETAIL[detail].cell * dpr));

// Enough for a sharp picture on a 4K screen without filling every one of its pixels.
const MAX_PIXELS = 6e6;
// How strongly each cell's colour shows behind its character, on dark and light pages.
const FILL_DARK = 0.3, FILL_LIGHT = 0.16;

const VERTEX = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const PRECISION = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;
const CELL_PASS = `${PRECISION}
uniform sampler2D uVideo;
uniform vec2 uRes, uCell, uCover;
uniform float uLight, uAmount, uExposure, uFocus;
uniform vec3 uHigh, uLow;
vec3 around(vec2 uv, vec2 o) {
    return .25 * (texture2D(uVideo, uv + o).rgb + texture2D(uVideo, uv - o).rgb
        + texture2D(uVideo, uv + vec2(o.x, -o.y)).rgb + texture2D(uVideo, uv + vec2(-o.x, o.y)).rgb);
}
void main() {
    vec2 at = gl_FragCoord.xy * uCell / uRes;
    vec2 uv = (at - .5) * uCover + .5 + vec2((uFocus - .5) * (1. - uCover.x), 0.);
    vec2 cell = uCell / uRes * uCover;
    vec3 near = around(uv, cell * .25);
    vec3 luma = vec3(.2126, .7152, .0722);
    float light = dot(near, luma);
    float sharp = clamp(light + (light - dot(around(uv, cell * 2.), luma)) * .9, 0., 1.);
    vec3 c = near * (sharp + .02) / (light + .02);
    vec3 tint = mix(uHigh, uLow, smoothstep(.1, .65, at.y));
    vec3 onDark = mix(c, tint * sharp * 1.45, uAmount) * uExposure;
    vec3 onLight = mix(c * .8, tint * tint * (.5 + .4 * sharp), uAmount) * uExposure;
    float ink = mix(sharp, 1. - sharp * uExposure, uLight);
    ink = mix(ink * uExposure, ink, uLight);
    // The amount of ink carries the brightness, so dark cells can keep their colour.
    float peak = max(max(onDark.r, onDark.g), max(onDark.b, .001));
    onDark *= (.25 + .75 * sqrt(min(peak, 1.))) / peak;
    gl_FragColor = vec4(min(mix(onDark, onLight, uLight), 1.), clamp(ink, 0., 1.));
}`;
const GLYPH_PASS = `${PRECISION}
uniform sampler2D uCells, uGlyphs;
uniform vec2 uRes, uCell, uGrid, uMouse;
uniform float uTones, uRadius, uFill;
void main() {
    vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
    vec2 away = px - uMouse;
    float dist = length(away);
    if (dist < uRadius && dist > 0.) px -= away / dist * (1. - dist / uRadius) * uRadius * .25;
    vec2 cell = floor(px / uCell), inCell = fract(px / uCell);
    vec4 tone = texture2D(uCells, (cell + .5) / uGrid);
    float index = floor(min(tone.a, .999) * uTones);
    float a = texture2D(uGlyphs, vec2((index + inCell.x) / uTones, inCell.y)).a;
    a = mix(uFill * tone.a, 1., a);
    gl_FragColor = vec4(tone.rgb * a, a);
}`;

/** Strips already drawn, by size. @type {Map<string, HTMLCanvasElement>} */
const strips = new Map();

/** @param {number} w @param {number} h */
function glyphStrip(w, h) {
    const key = `${w}x${h}`;
    const strip = strips.get(key) || buildGlyphs(w, h);
    strips.set(key, strip);
    return strip;
}

/**
 * A strip with one character per tone, light to dense. Each character's ink is
 * measured at this size and the closest match wins, so tones come out true.
 * @param {number} w
 * @param {number} h
 * @returns {HTMLCanvasElement}
 */
function buildGlyphs(w, h) {
    /** @param {number} count */
    const strip = (count) => {
        const canvas = document.createElement('canvas');
        canvas.width = count * w;
        canvas.height = h;
        return /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', { willReadFrequently: true }));
    };
    const all = strip(CHARS.length);
    all.fillStyle = '#fff';
    all.font = `600 ${Math.round(h * 0.98)}px ${FONT}`;
    all.textAlign = 'center';
    all.textBaseline = 'middle';
    for (let i = 0; i < CHARS.length; i++) {
        all.save();
        all.beginPath();
        all.rect(i * w, 0, w, h);
        all.clip();
        all.fillText(CHARS[i], (i + 0.5) * w, h * 0.54);
        all.restore();
    }

    const { data } = all.getImageData(0, 0, all.canvas.width, h);
    const ink = new Array(CHARS.length).fill(0);
    for (let i = 3, n = 0; i < data.length; i += 4, n++) ink[Math.floor((n % all.canvas.width) / w)] += data[i];
    const most = Math.max(...ink);

    const tones = strip(TONES);
    for (let tone = 0; tone < TONES; tone++) {
        const wanted = most * tone / (TONES - 1);
        let best = 0;
        ink.forEach((amount, i) => { if (Math.abs(amount - wanted) < Math.abs(ink[best] - wanted)) best = i; });
        tones.drawImage(all.canvas, best * w, 0, w, h, tone * w, 0, w, h);
    }
    return tones.canvas;
}

/** The video's own colours, untouched. @type {import('../features/sky.js').Sky} */
const PLAIN = { high: [1, 1, 1], low: [1, 1, 1], amount: 0, exposure: 1 };

/**
 * @typedef {{ resize: (w: number, h: number, cw: number, ch: number, maxCells: number) => void, draw: (source: HTMLVideoElement | HTMLImageElement, sw: number, sh: number, mouse: { x: number, y: number, r: number }, light: boolean, sky?: import('../features/sky.js').Sky, focus?: number) => void }} Painter
 */

/**
 * @param {HTMLCanvasElement} canvas
 * @returns {Painter | null}
 */
function createGpuPainter(canvas) {
    const gl = canvas.getContext('webgl', {
        alpha: true, antialias: false, depth: false, stencil: false,
        powerPreference: 'low-power', failIfMajorPerformanceCaveat: true
    });
    if (!gl) return null;

    /** @param {string} fragment @param {string[]} names */
    const build = (fragment, names) => {
        const program = /** @type {WebGLProgram} */ (gl.createProgram());
        for (const [type, source] of /** @type {Array<[number, string]>} */ ([[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]])) {
            const shader = /** @type {WebGLShader} */ (gl.createShader(type));
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            gl.attachShader(program, shader);
        }
        gl.bindAttribLocation(program, 0, 'p');
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
        gl.useProgram(program);
        /** @type {{ [name: string]: WebGLUniformLocation | null }} */
        const at = {};
        for (const name of names) at[name] = gl.getUniformLocation(program, name);
        return { program, at };
    };
    const cells = build(CELL_PASS, ['uVideo', 'uRes', 'uCell', 'uCover', 'uLight', 'uAmount', 'uExposure', 'uHigh', 'uLow', 'uFocus']);
    if (!cells) return null;
    gl.uniform1i(cells.at.uVideo, 0);
    const glyphs = build(GLYPH_PASS, ['uCells', 'uGlyphs', 'uRes', 'uCell', 'uGrid', 'uMouse', 'uTones', 'uRadius', 'uFill']);
    if (!glyphs) return null;
    gl.uniform1i(glyphs.at.uGlyphs, 1);
    gl.uniform1i(glyphs.at.uCells, 2);
    gl.uniform1f(glyphs.at.uTones, TONES);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // The video, the characters, and the result of the first pass.
    const textures = [gl.LINEAR, gl.NEAREST, gl.NEAREST].map((filter, unit) => {
        const texture = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
        return texture;
    });
    const buffer = gl.createFramebuffer();
    let cols = 0, rows = 0;

    return {
        resize(w, h, cw, ch) {
            canvas.width = w;
            canvas.height = h;
            cols = Math.ceil(w / cw);
            rows = Math.ceil(h / ch);
            gl.activeTexture(gl.TEXTURE1);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, glyphStrip(cw, ch));
            gl.activeTexture(gl.TEXTURE2);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
            gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, textures[2], 0);
            for (const { program, at } of [cells, glyphs]) {
                gl.useProgram(program);
                gl.uniform2f(at.uRes, w, h);
                gl.uniform2f(at.uCell, cw, ch);
            }
            gl.uniform2f(glyphs.at.uGrid, cols, rows);
        },
        draw(source, sw, sh, mouse, light, sky = PLAIN, focus = 0.5) {
            gl.useProgram(cells.program);
            // The cell texture can't be read while it is being written.
            gl.activeTexture(gl.TEXTURE2);
            gl.bindTexture(gl.TEXTURE_2D, null);
            gl.activeTexture(gl.TEXTURE0);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
            const ratio = (canvas.width / canvas.height) / (sw / sh);
            gl.uniform2f(cells.at.uCover, Math.min(1, ratio), Math.min(1, 1 / ratio));
            gl.uniform1f(cells.at.uFocus, focus);
            gl.uniform1f(cells.at.uLight, light ? 1 : 0);
            gl.uniform3fv(cells.at.uHigh, sky.high);
            gl.uniform3fv(cells.at.uLow, sky.low);
            gl.uniform1f(cells.at.uAmount, sky.amount);
            gl.uniform1f(cells.at.uExposure, sky.exposure);
            gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
            gl.viewport(0, 0, cols, rows);
            gl.drawArrays(gl.TRIANGLES, 0, 3);

            gl.useProgram(glyphs.program);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.activeTexture(gl.TEXTURE2);
            gl.bindTexture(gl.TEXTURE_2D, textures[2]);
            gl.uniform2f(glyphs.at.uMouse, mouse.x, mouse.y);
            gl.uniform1f(glyphs.at.uRadius, mouse.r);
            gl.uniform1f(glyphs.at.uFill, light ? FILL_LIGHT : FILL_DARK);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
    };
}

/**
 * @param {HTMLCanvasElement} canvas
 * @returns {Painter | null}
 */
function createCpuPainter(canvas) {
    const ctx = canvas.getContext('2d');
    const small = document.createElement('canvas');
    const smallCtx = small.getContext('2d', { willReadFrequently: true });
    if (!ctx || !smallCtx) return null;
    /** @type {HTMLCanvasElement} */
    let glyphs;
    let cw = 0, ch = 0;

    /** Lay the time of day over the small copy of the picture. @param {import('../features/sky.js').Sky} sky */
    const tintSmall = (sky) => {
        const css = (/** @type {number[]} */ rgb) => `rgb(${rgb.map(v => Math.round(v * 255)).join(',')})`;
        const gradient = smallCtx.createLinearGradient(0, small.height * 0.1, 0, small.height * 0.65);
        gradient.addColorStop(0, css(sky.high));
        gradient.addColorStop(1, css(sky.low));
        smallCtx.globalCompositeOperation = 'color';
        smallCtx.globalAlpha = sky.amount;
        smallCtx.fillStyle = gradient;
        smallCtx.fillRect(0, 0, small.width, small.height);
        smallCtx.globalCompositeOperation = 'source-over';
        smallCtx.globalAlpha = 1 - sky.exposure;
        smallCtx.fillStyle = '#000';
        smallCtx.fillRect(0, 0, small.width, small.height);
        smallCtx.globalAlpha = 1;
    };

    return {
        resize(w, h, cellW, cellH, maxCells) {
            const grow = Math.max(1, Math.sqrt((w * h) / (cellW * cellH) / maxCells));
            cw = Math.ceil(cellW * grow);
            ch = Math.ceil(cellH * grow);
            canvas.width = w;
            canvas.height = h;
            small.width = Math.ceil(w / cw);
            small.height = Math.ceil(h / ch);
            glyphs = glyphStrip(cw, ch);
        },
        draw(source, sw, sh, _mouse, light, sky = PLAIN, focus = 0.5) {
            if (!glyphs) return;
            const { width: cols, height: rows } = small;
            const ratio = (canvas.width / canvas.height) / (sw / sh);
            const w = sw * Math.min(1, ratio), h = sh * Math.min(1, 1 / ratio);
            smallCtx.drawImage(source, (sw - w) * focus, (sh - h) / 2, w, h, 0, 0, cols, rows);
            const data = smallCtx.getImageData(0, 0, cols, rows).data;
            ctx.globalCompositeOperation = 'source-over';
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            for (let y = 0, i = 0; y < rows; y++) {
                for (let x = 0; x < cols; x++, i += 4) {
                    let ink = (data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722) / 256 * sky.exposure;
                    if (light) ink = 1 - ink;
                    const index = Math.min(TONES - 1, Math.floor(ink * TONES));
                    if (index > 0) ctx.drawImage(glyphs, index * cw, 0, cw, ch, x * cw, y * ch, cw, ch);
                }
            }
            if (sky.amount > 0) tintSmall(sky);
            // Tint the white characters with the video's colours in one pass.
            ctx.globalCompositeOperation = 'source-in';
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(small, 0, 0, cols * cw, rows * ch);
            ctx.globalCompositeOperation = 'destination-over';
            ctx.globalAlpha = light ? FILL_LIGHT : FILL_DARK;
            ctx.drawImage(small, 0, 0, cols * cw, rows * ch);
            ctx.globalAlpha = 1;
        }
    };
}

/**
 * Draw one still picture as characters, filling the canvas.
 * @param {HTMLCanvasElement} canvas
 * @returns {{ canvas: HTMLCanvasElement, draw: (image: HTMLImageElement, w: number, h: number, light?: boolean) => void } | null}
 */
export function createStillPainter(canvas) {
    let painter = createGpuPainter(canvas);
    if (!painter) {
        const fresh = /** @type {HTMLCanvasElement} */ (canvas.cloneNode(false));
        canvas.replaceWith(fresh);
        canvas = fresh;
        painter = createCpuPainter(canvas);
    }
    if (!painter) return null;
    const { resize, draw } = painter;
    return {
        canvas,
        draw(image, w, h, light = false) {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const size = cellSize('high', dpr);
            canvas.style.width = `${w}px`;
            canvas.style.height = `${h}px`;
            resize(Math.round(w * dpr), Math.round(h * dpr), Math.round(size * 0.6), size, DETAIL.high.fallback);
            draw(image, image.naturalWidth, image.naturalHeight, { x: -9999, y: -9999, r: 0 }, light);
        }
    };
}

export class AsciiBackground {
    /**
     * @param {{ video: HTMLVideoElement, canvas: HTMLCanvasElement, section: HTMLElement }} elements
     * @param {{ playing: boolean, detail: Detail, touch: boolean, onSlow: () => boolean, playbackRate?: number, focus?: number }} options
     */
    constructor({ video, canvas, section }, { playing, detail, touch, onSlow, playbackRate = 1, focus = 0.5 }) {
        this.video = video;
        this.canvas = canvas;
        this.section = section;
        this.playing = playing;
        this.detail = detail;
        this.touch = touch;
        this.onSlow = onSlow;
        this.playbackRate = playbackRate;
        // Which part of the width to keep when a narrow screen crops the video, 0 to 1.
        this.focus = focus;
        this.visible = false;
        this.looping = false;
        this.slowdowns = 0;
        this.frames = 0;
        this.drawTime = 0;
        this.missed = 0;
        this.presented = 0;
        this.lastDraw = 0;
        this.lastVideoTime = -1;
        this.scale = 1;
        this.mouse = { x: -9999, y: -9999, r: 0 };
        this.sky = PLAIN;
        this.poster = new Image();
        this.poster.decoding = 'async';

        /** @type {Painter | null} */
        this.painter = null;
        this.usesGpu = false;
        this.tick = this.tick.bind(this);

        // Nothing is set up until the section is about to be seen and its
        // characters have loaded, which keeps the start of the page quick.
        const near = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return;
            near.disconnect();
            const begin = () => setTimeout(() => this.begin(), 0);
            if (document.fonts) document.fonts.load(`600 16px ${FONT}`).then(begin, begin);
            else begin();
        }, { rootMargin: '600px' });
        near.observe(section);
    }

    begin() {
        const { section, video, touch } = this;
        this.painter = createGpuPainter(this.canvas);
        this.usesGpu = !!this.painter;
        if (!this.painter) this.painter = createCpuPainter(this.replaceCanvas());
        if (!this.painter) return;
        this.canvas.dataset.renderer = this.usesGpu ? 'gpu' : 'cpu';

        this.poster.onload = () => this.redraw();
        this.poster.src = video.dataset.poster || '';

        new ResizeObserver(() => this.resize()).observe(this.canvas);
        new IntersectionObserver(([entry]) => {
            this.visible = entry.isIntersecting;
            this.update();
        }, { rootMargin: '100px' }).observe(section);
        document.addEventListener('visibilitychange', () => this.update());
        new MutationObserver(() => this.redraw()).observe(document.documentElement, { attributeFilter: ['class'] });

        this.canvas.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            this.painter = null;
            this.update();
        });
        this.canvas.addEventListener('webglcontextrestored', () => {
            this.painter = createGpuPainter(this.canvas);
            this.resize();
            this.update();
        });

        if (!touch && this.usesGpu) {
            section.addEventListener('pointermove', (e) => {
                const box = this.canvas.getBoundingClientRect();
                this.mouse = { x: (e.clientX - box.left) * this.scale, y: (e.clientY - box.top) * this.scale, r: 140 * this.scale };
            }, { passive: true });
            section.addEventListener('pointerleave', () => { this.mouse.r = 0; });
        }
    }

    /** A canvas that has tried WebGL can't be relied on for 2D, so swap in a fresh one. */
    replaceCanvas() {
        const fresh = /** @type {HTMLCanvasElement} */ (this.canvas.cloneNode(false));
        this.canvas.replaceWith(fresh);
        this.canvas = fresh;
        return fresh;
    }

    /** @param {boolean} playing */
    setPlaying(playing) {
        this.playing = playing;
        this.slowdowns = 0;
        this.resize();
        this.update();
    }

    /** @param {Detail} detail */
    setDetail(detail) {
        this.detail = detail;
        this.slowdowns = 0;
        this.frames = -20;
        this.resize();
        this.update();
    }

    /** @param {import('../features/sky.js').Sky} sky */
    setSky(sky) {
        this.sky = sky;
        this.redraw();
    }

    resize() {
        const { clientWidth: w, clientHeight: h } = this.canvas;
        if (!this.painter || !w || !h) return;
        const dpr = Math.min(window.devicePixelRatio || 1, !this.usesGpu ? 1 : DETAIL[this.detail].dpr[this.touch ? 1 : 0], Math.sqrt(MAX_PIXELS / (w * h)));
        this.scale = dpr;
        // On very large screens the characters grow with everything else.
        const size = cellSize(this.detail, dpr * Math.max(1, w / 1800));
        this.painter.resize(Math.round(w * dpr), Math.round(h * dpr), Math.round(size * 0.6), size, DETAIL[this.detail].fallback);
        this.redraw();
    }

    /** Draw the current video frame, or the poster if the video hasn't started. */
    redraw() {
        if (!this.painter || !this.canvas.width) return;
        const light = document.documentElement.classList.contains('light-theme');
        const { video, poster } = this;
        if (video.readyState >= 2 && video.currentTime > 0) {
            this.painter.draw(video, video.videoWidth, video.videoHeight, this.mouse, light, this.sky, this.focus);
        } else if (poster.complete && poster.naturalWidth) {
            this.painter.draw(poster, poster.naturalWidth, poster.naturalHeight, this.mouse, light, this.sky, this.focus);
        }
    }

    update() {
        const run = this.playing && this.visible && !document.hidden && !!this.painter && this.slowdowns < 2;
        if (!run) {
            this.video.pause();
            return;
        }
        this.video.playbackRate = this.playbackRate;
        // Autoplay can be refused, for example in iOS Low Power Mode. The still picture stays up until a tap.
        this.video.play().then(() => this.start()).catch(() => {
            window.addEventListener('pointerdown', () => this.update(), { once: true });
        });
    }

    start() {
        if (this.looping) return;
        this.looping = true;
        // The first round includes start-up work, so it doesn't count.
        this.frames = -20;
        this.drawTime = 0;
        this.missed = 0;
        this.presented = 0;
        this.next();
    }

    next() {
        if (this.video.requestVideoFrameCallback) this.video.requestVideoFrameCallback(this.tick);
        else requestAnimationFrame(this.tick);
    }

    /** @param {number} now @param {VideoFrameCallbackMetadata} [frame] */
    tick(now, frame) {
        if (this.video.paused) {
            this.looping = false;
            return;
        }
        this.next();
        // Frames the browser showed without us getting a turn mean the device is struggling.
        if (frame) {
            if (this.presented && this.frames >= 0) this.missed += Math.max(0, frame.presentedFrames - this.presented - 1);
            this.presented = frame.presentedFrames;
        }
        // Without a GPU, 12 frames a second is enough for drifting clouds.
        const minGap = this.usesGpu ? (this.slowdowns > 0 ? 80 : 0) : 80;
        if (this.video.currentTime === this.lastVideoTime || now - this.lastDraw < minGap) return;
        this.lastVideoTime = this.video.currentTime;
        this.lastDraw = now;
        const start = performance.now();
        this.redraw();
        if (this.frames >= 0) this.drawTime += performance.now() - start;
        if (++this.frames === 40) this.checkSpeed();
    }

    /** Step the quality down if drawing is slow: less detail, then fewer frames, then a still picture. */
    checkSpeed() {
        const average = this.drawTime / this.frames;
        this.frames = 0;
        this.drawTime = 0;
        const dropping = this.missed > 20;
        this.missed = 0;
        if (average < (this.usesGpu ? 8 : 24) && !dropping) return;
        if (this.onSlow()) return;
        this.slowdowns++;
        this.update();
    }
}
