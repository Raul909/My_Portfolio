import { AsciiBackground } from './renderers/ascii-background.js';
import { initCovers } from './features/covers.js';
import { initCrowd } from './features/crowd.js';
import { initGallery } from './features/gallery.js';
import { markOnHover } from './features/pencil.js';
import { initSky } from './features/sky.js';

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

const lowEnd = (device.hardwareConcurrency || 4) < 4 || (device.deviceMemory || 8) < 4;
const isTouch = window.matchMedia('(hover: none)').matches;

const backgrounds = [...document.querySelectorAll('.ascii')].map(el => {
    const box = /** @type {HTMLElement} */ (el);
    return new AsciiBackground({
        video: /** @type {HTMLVideoElement} */ (box.querySelector('video')),
        canvas: /** @type {HTMLCanvasElement} */ (box.querySelector('canvas')),
        section: /** @type {HTMLElement} */ (box.parentElement)
    }, {
        playing: motionOn,
        maxDpr: lowEnd ? 1 : isTouch ? 1.5 : 2,
        pointer: !isTouch,
        playbackRate: Number(box.dataset.rate) || 1
    });
});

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
const sky = /** @type {HTMLElement | null} */ (document.querySelector('.sky'));
if (sky) initSky(sky, light => backgrounds[0].setSky(light));

const crowd = /** @type {HTMLCanvasElement | null} */ (document.querySelector('.crowd'));
if (crowd) initCrowd(crowd);

document.querySelectorAll('.film').forEach(film => {
    markOnHover(/** @type {HTMLElement} */ (film), /** @type {HTMLElement} */ (film.querySelector('.film-frame')));
});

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
