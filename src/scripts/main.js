import { AsciiBackground } from './renderers/ascii-background.js';
import { initCovers } from './features/covers.js';
import { initCrowd } from './features/crowd.js';
import { initGallery } from './features/gallery.js';
import { initEnding } from './features/ending.js';
import { skyAt } from './features/sky.js';

/** @type {Navigator & { deviceMemory?: number, connection?: { saveData?: boolean } }} */
const device = navigator;
const root = document.documentElement;

/** @param {string} key */
function recall(key) {
    try { return localStorage.getItem(key); } catch { return null; }
}

/** @param {string} key @param {string} value */
function remember(key, value) {
    try { localStorage.setItem(key, value); } catch { /* storage is blocked */ }
}

// ─── Header ────────────────────────────────────────────────────────────────
const header = /** @type {HTMLElement} */ (document.querySelector('.site-header'));
const menuToggle = /** @type {HTMLElement} */ (document.querySelector('.menu-toggle'));
const hero = /** @type {HTMLElement} */ (document.querySelector('.hero'));

new IntersectionObserver(([entry]) => header.classList.toggle('is-solid', !entry.isIntersecting), { rootMargin: '-64px 0px 0px' }).observe(hero);

/** @param {boolean} open */
function setMenu(open) {
    header.classList.toggle('menu-open', open);
    menuToggle.setAttribute('aria-expanded', String(open));
    root.style.overflow = open ? 'hidden' : '';
}

menuToggle.addEventListener('click', () => setMenu(!header.classList.contains('menu-open')));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

const links = [...document.querySelectorAll('#menu a')];
links.forEach(link => link.addEventListener('click', () => setMenu(false)));

const sectionObserver = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
        const link = links.find(a => a.getAttribute('href') === `#${target.id}`);
        if (isIntersecting) link?.setAttribute('aria-current', 'true');
        else link?.removeAttribute('aria-current');
    }
}, { rootMargin: '-45% 0px -55% 0px' });
document.querySelectorAll('main > section').forEach(section => sectionObserver.observe(section));

document.querySelector('.theme-toggle')?.addEventListener('click', () => {
    remember('theme', root.classList.toggle('light-theme') ? 'light' : 'dark');
});

// ─── Motion ────────────────────────────────────────────────────────────────
// The backgrounds play for everyone except data-saver visitors. The button
// stops them, along with the project covers, and the choice is remembered.
const motionToggle = /** @type {HTMLElement} */ (document.querySelector('.motion-toggle'));
const savedMotion = recall('motion');
let motionOn = savedMotion ? savedMotion === 'on' : !device.connection?.saveData;

const isTouch = window.matchMedia('(hover: none)').matches;

// How many characters the backgrounds use. The device decides, and
// it drops a level by itself if frames are being missed.
/** @type {Array<import('./renderers/ascii-background.js').Detail>} */
const LEVELS = ['low', 'medium', 'high'];
const cores = device.hardwareConcurrency || 4, memory = device.deviceMemory || 8;
/** @type {typeof LEVELS[number]} */
let detail = cores < 4 || memory < 4 ? 'low' : cores >= 8 && memory >= 8 ? 'high' : 'medium';

const backgrounds = [...document.querySelectorAll('.ascii')].map(el => {
    const box = /** @type {HTMLElement} */ (el);
    return new AsciiBackground({
        video: /** @type {HTMLVideoElement} */ (box.querySelector('video')),
        canvas: /** @type {HTMLCanvasElement} */ (box.querySelector('canvas')),
        section: /** @type {HTMLElement} */ (box.parentElement)
    }, {
        playing: motionOn,
        detail,
        touch: isTouch,
        onSlow: stepDown,
        playbackRate: Number(box.dataset.rate) || 1,
        focus: Number(box.dataset.focus) || 0.5
    });
});

/** @param {typeof LEVELS[number]} level */
function setDetail(level) {
    detail = level;
    backgrounds.forEach(background => background.setDetail(level));
}

/** Called by a background that can't keep up. Answers whether there was a lower level to go to. */
function stepDown() {
    if (detail === 'low') return false;
    setDetail(LEVELS[LEVELS.indexOf(detail) - 1]);
    return true;
}

function showMotionState() {
    motionToggle.classList.toggle('is-paused', !motionOn);
    motionToggle.setAttribute('aria-label', motionOn ? 'Pause moving backgrounds' : 'Play moving backgrounds');
}

// The project board moves without being asked, so it also waits for people who
// prefer less motion, unless they press play themselves.
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let choseMotion = savedMotion === 'on';
const wakeCovers = initCovers(() => motionOn && (choseMotion || !calm));

showMotionState();
motionToggle.addEventListener('click', () => {
    motionOn = !motionOn;
    choseMotion = motionOn;
    remember('motion', motionOn ? 'on' : 'off');
    showMotionState();
    backgrounds.forEach(background => background.setPlaying(motionOn));
    wakeCovers();
});

// ─── Content ───────────────────────────────────────────────────────────────
const now = new Date();
backgrounds[0].setSky(skyAt(now.getHours() + now.getMinutes() / 60));

const ending = /** @type {HTMLElement | null} */ (document.querySelector('.ending'));
if (ending) initEnding(ending);

const crowd = /** @type {HTMLCanvasElement | null} */ (document.querySelector('.crowd'));
if (crowd) initCrowd(crowd);

const gallery = document.getElementById('photo-gallery');
if (gallery) initGallery(gallery);

// Star counts are written into the page and refreshed when GitHub answers.
fetch('/api/github')
    .then(res => (res.ok ? res.json() : []))
    .then((/** @type {Array<{ name: string, stargazers_count: number }>} */ repos) => {
        document.querySelectorAll('[data-stars]').forEach(el => {
            const repo = repos.find(r => r.name === /** @type {HTMLElement} */ (el).dataset.stars);
            if (repo && repo.stargazers_count > 0) el.textContent = String(repo.stargazers_count);
        });
    })
    .catch(() => {});

// ─── Contact form ──────────────────────────────────────────────────────────
const form = /** @type {HTMLFormElement | null} */ (document.getElementById('contact-form'));
const status = document.getElementById('form-message');

form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const button = /** @type {HTMLButtonElement} */ (form.querySelector('button'));
    /** @param {string} text @param {boolean} [failed] */
    const say = (text, failed = false) => {
        if (!status) return;
        status.textContent = text;
        status.classList.toggle('error', failed);
    };

    button.disabled = true;
    say('Sending…');
    try {
        const res = await fetch('/api/contact', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify(Object.fromEntries(new FormData(form)))
        });
        if (!res.ok) throw new Error(String(res.status));
        form.reset();
        say('Message sent. Thank you, I’ll reply by email.');
    } catch {
        say('That didn’t send. Please try again, or message me on LinkedIn.', true);
    }
    button.disabled = false;
});
