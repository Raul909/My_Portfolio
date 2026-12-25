/**
 * Plays a small video as coloured ASCII characters.
 *
 * The GPU does the work: one shader looks up a video pixel and a character for
 * every cell, so the cost hardly depends on how many characters are on screen.
 * Without a usable GPU it falls back to a coarser 2D canvas. A poster image is
 * drawn first, so there is a picture before, or instead of, the video.
 */

// Light to dense.
const CHARS = ' _.,-=+:;cba!?0123456789$W#@Ñ';
const FONT = '"JetBrains Mono", monospace';
const FALLBACK_MAX_CELLS = 3200;

const VERTEX = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uVideo, uGlyphs;
uniform vec2 uRes, uCell, uCover, uMouse;
uniform float uCount, uRadius, uLight, uAmount, uExposure;
uniform vec3 uHigh, uLow;
void main() {
    vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
    vec2 away = px - uMouse;
    float dist = length(away);
    if (dist < uRadius && dist > 0.) px -= away / dist * (1. - dist / uRadius) * uRadius * .25;
    vec2 cell = floor(px / uCell), inCell = fract(px / uCell);
    vec2 uv = ((cell + .5) * uCell / uRes - .5) * uCover + .5;
    vec2 o = uCell / uRes * uCover * .25;
    vec3 c = .25 * (texture2D(uVideo, uv + o).rgb + texture2D(uVideo, uv - o).rgb
        + texture2D(uVideo, uv + vec2(o.x, -o.y)).rgb + texture2D(uVideo, uv + vec2(-o.x, o.y)).rgb);
    float light = dot(c, vec3(.2126, .7152, .0722));
    vec3 tint = mix(uHigh, uLow, smoothstep(.1, .65, px.y / uRes.y));
    vec3 onDark = mix(c, tint * light * 1.45, uAmount) * uExposure;
    vec3 onLight = mix(c * .8, tint * tint * (.5 + .4 * light), uAmount) * uExposure;
    light *= uExposure;
    float ink = mix(light, 1. - light, uLight);
    float index = floor(clamp(ink, 0., .999) * uCount);
    float a = texture2D(uGlyphs, vec2((index + inCell.x) / uCount, inCell.y)).a;
    vec3 color = mix(min(onDark * 1.25 + .04, 1.), onLight, uLight);
    gl_FragColor = vec4(color * a, a);
}`;

/**
 * Draw every character into one strip.
 * @param {number} w
 * @param {number} h
 * @returns {HTMLCanvasElement}
 */
function buildGlyphs(w, h) {
    const strip = document.createElement('canvas');
    strip.width = CHARS.length * w;
    strip.height = h;
    const ctx = /** @type {CanvasRenderingContext2D} */ (strip.getContext('2d'));
    ctx.fillStyle = '#fff';
    ctx.font = `600 ${Math.round(h * 0.95)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < CHARS.length; i++) ctx.fillText(CHARS[i], (i + 0.5) * w, h * 0.54);
    return strip;
}

/** The video's own colours, untouched. @type {import('../features/sky.js').Sky} */
const PLAIN = { high: [1, 1, 1], low: [1, 1, 1], amount: 0, exposure: 1 };

/**
 * @typedef {{ resize: (w: number, h: number, cw: number, ch: number) => void, draw: (source: HTMLVideoElement | HTMLImageElement, sw: number, sh: number, mouse: { x: number, y: number, r: number }, light: boolean, sky?: import('../features/sky.js').Sky) => void }} Painter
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

    const program = /** @type {WebGLProgram} */ (gl.createProgram());
    for (const [type, source] of /** @type {Array<[number, string]>} */ ([[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]])) {
        const shader = /** @type {WebGLShader} */ (gl.createShader(type));
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

    /** @param {string} name */
    const at = (name) => gl.getUniformLocation(program, name);
    const uniforms = {
        res: at('uRes'), cell: at('uCell'), cover: at('uCover'), mouse: at('uMouse'),
        count: at('uCount'), radius: at('uRadius'), light: at('uLight'),
            high: at('uHigh'), low: at('uLow'), amount: at('uAmount'), exposure: at('uExposure')
    };
    gl.uniform1i(at('uVideo'), 0);
    gl.uniform1i(at('uGlyphs'), 1);

    const textures = [gl.LINEAR, gl.NEAREST].map((filter, unit) => {
        const texture = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
        return texture;
    });

    return {
        resize(w, h, cw, ch) {
            canvas.width = w;
            canvas.height = h;
            gl.viewport(0, 0, w, h);
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, textures[1]);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, buildGlyphs(cw, ch));
            gl.uniform2f(uniforms.res, w, h);
            gl.uniform2f(uniforms.cell, cw, ch);
            gl.uniform1f(uniforms.count, CHARS.length);
        },
        draw(source, sw, sh, mouse, light, sky = PLAIN) {
            gl.activeTexture(gl.TEXTURE0);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
            const ratio = (canvas.width / canvas.height) / (sw / sh);
            gl.uniform2f(uniforms.cover, Math.min(1, ratio), Math.min(1, 1 / ratio));
            gl.uniform2f(uniforms.mouse, mouse.x, mouse.y);
            gl.uniform1f(uniforms.radius, mouse.r);
            gl.uniform1f(uniforms.light, light ? 1 : 0);
            gl.uniform3fv(uniforms.high, sky.high);
            gl.uniform3fv(uniforms.low, sky.low);
            gl.uniform1f(uniforms.amount, sky.amount);
            gl.uniform1f(uniforms.exposure, sky.exposure);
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
        resize(w, h, cellW, cellH) {
            const grow = Math.max(1, Math.sqrt((w * h) / (cellW * cellH) / FALLBACK_MAX_CELLS));
            cw = Math.ceil(cellW * grow);
            ch = Math.ceil(cellH * grow);
            canvas.width = w;
            canvas.height = h;
            small.width = Math.ceil(w / cw);
            small.height = Math.ceil(h / ch);
            glyphs = buildGlyphs(cw, ch);
        },
        draw(source, sw, sh, _mouse, light, sky = PLAIN) {
            if (!glyphs) return;
            const { width: cols, height: rows } = small;
            const ratio = (canvas.width / canvas.height) / (sw / sh);
            const w = sw * Math.min(1, ratio), h = sh * Math.min(1, 1 / ratio);
            smallCtx.drawImage(source, (sw - w) / 2, (sh - h) / 2, w, h, 0, 0, cols, rows);
            const data = smallCtx.getImageData(0, 0, cols, rows).data;
            ctx.globalCompositeOperation = 'source-over';
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            for (let y = 0, i = 0; y < rows; y++) {
                for (let x = 0; x < cols; x++, i += 4) {
                    let ink = (data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722) / 256 * sky.exposure;
                    if (light) ink = 1 - ink;
                    const index = Math.min(CHARS.length - 1, Math.floor(ink * CHARS.length));
                    if (index > 0) ctx.drawImage(glyphs, index * cw, 0, cw, ch, x * cw, y * ch, cw, ch);
                }
            }
            if (sky.amount > 0) tintSmall(sky);
            // Tint the white characters with the video's colours in one pass.
            ctx.globalCompositeOperation = 'source-in';
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(small, 0, 0, cols * cw, rows * ch);
        }
    };
}

/**
 * Draw one still picture as characters, filling the canvas.
 * @param {HTMLCanvasElement} canvas
 * @returns {{ canvas: HTMLCanvasElement, draw: (image: HTMLImageElement, w: number, h: number) => void } | null}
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
        draw(image, w, h) {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const size = 9 * dpr;
            canvas.style.width = `${w}px`;
            canvas.style.height = `${h}px`;
            resize(Math.round(w * dpr), Math.round(h * dpr), Math.round(size * 0.6), Math.round(size));
            draw(image, image.naturalWidth, image.naturalHeight, { x: -9999, y: -9999, r: 0 }, false);
        }
    };
}

export class AsciiBackground {
    /**
     * @param {{ video: HTMLVideoElement, canvas: HTMLCanvasElement, section: HTMLElement }} elements
     * @param {{ playing: boolean, maxDpr: number, pointer: boolean, playbackRate?: number }} options
     */
    constructor({ video, canvas, section }, { playing, maxDpr, pointer, playbackRate = 1 }) {
        this.video = video;
        this.canvas = canvas;
        this.section = section;
        this.playing = playing;
        this.maxDpr = maxDpr;
        this.playbackRate = playbackRate;
        this.visible = false;
        this.looping = false;
        this.slowdowns = 0;
        this.frames = 0;
        this.drawTime = 0;
        this.lastDraw = 0;
        this.lastVideoTime = -1;
        this.scale = 1;
        this.mouse = { x: -9999, y: -9999, r: 0 };
        this.sky = PLAIN;
        this.poster = new Image();
        this.poster.decoding = 'async';

        this.painter = createGpuPainter(canvas);
        this.usesGpu = !!this.painter;
        if (!this.painter) this.painter = createCpuPainter(this.replaceCanvas());
        if (!this.painter) return;
        this.canvas.dataset.renderer = this.usesGpu ? 'gpu' : 'cpu';

        this.tick = this.tick.bind(this);
        this.poster.onload = () => this.redraw();
        this.poster.src = video.dataset.poster || '';
        document.fonts?.load(`600 16px ${FONT}`).then(() => this.resize()).catch(() => {});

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

        if (pointer && this.usesGpu) {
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

    /** @param {import('../features/sky.js').Sky} sky */
    setSky(sky) {
        this.sky = sky;
        this.redraw();
    }

    resize() {
        const { clientWidth: w, clientHeight: h } = this.canvas;
        if (!this.painter || !w || !h) return;
        const dpr = Math.min(window.devicePixelRatio || 1, this.slowdowns > 0 || !this.usesGpu ? 1 : this.maxDpr);
        this.scale = dpr;
        const size = (w < 768 ? 11 : 12) * dpr;
        this.painter.resize(Math.round(w * dpr), Math.round(h * dpr), Math.round(size * 0.6), Math.round(size));
        this.redraw();
    }

    /** Draw the current video frame, or the poster if the video hasn't started. */
    redraw() {
        if (!this.painter || !this.canvas.width) return;
        const light = document.documentElement.classList.contains('light-theme');
        const { video, poster } = this;
        if (video.readyState >= 2 && video.currentTime > 0) {
            this.painter.draw(video, video.videoWidth, video.videoHeight, this.mouse, light, this.sky);
        } else if (poster.complete && poster.naturalWidth) {
            this.painter.draw(poster, poster.naturalWidth, poster.naturalHeight, this.mouse, light, this.sky);
        }
    }

    update() {
        const run = this.playing && this.visible && !document.hidden && !!this.painter && this.slowdowns < 3;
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
        this.frames = 0;
        this.drawTime = 0;
        this.next();
    }

    next() {
        if (this.video.requestVideoFrameCallback) this.video.requestVideoFrameCallback(this.tick);
        else requestAnimationFrame(this.tick);
    }

    /** @param {number} now */
    tick(now) {
        if (this.video.paused) {
            this.looping = false;
            return;
        }
        this.next();
        // Without a GPU, 12 frames a second is enough for drifting clouds.
        const minGap = this.usesGpu ? (this.slowdowns > 1 ? 80 : 0) : 80;
        if (this.video.currentTime === this.lastVideoTime || now - this.lastDraw < minGap) return;
        this.lastVideoTime = this.video.currentTime;
        this.lastDraw = now;
        const start = performance.now();
        this.redraw();
        this.drawTime += performance.now() - start;
        if (++this.frames === 40) this.checkSpeed();
    }

    /** Step the quality down if drawing is slow: lower resolution, then fewer frames, then a still picture. */
    checkSpeed() {
        const average = this.drawTime / this.frames;
        this.frames = 0;
        this.drawTime = 0;
        if (average < (this.usesGpu ? 8 : 24)) return;
        this.slowdowns++;
        this.resize();
        this.update();
    }
}
