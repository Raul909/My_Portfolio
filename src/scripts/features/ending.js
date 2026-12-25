import { createStillPainter } from '../renderers/ascii-background.js';
import { photoUrl } from './gallery.js';

/**
 * The page opens on a video drawn in characters and closes on a photograph
 * drawn the same way. It is a still: painted once, and again only when the
 * size or the theme changes.
 * @param {HTMLElement} box
 */
export function initEnding(box) {
    const root = document.documentElement;
    const load = () => {
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.onerror = () => { box.hidden = true; };
        image.onload = () => {
            const still = createStillPainter(/** @type {HTMLCanvasElement} */ (box.querySelector('canvas')));
            if (!still) {
                box.hidden = true;
                return;
            }
            const draw = () => still.draw(image, box.clientWidth, box.clientHeight, root.classList.contains('light-theme'));
            new ResizeObserver(draw).observe(box);
            new MutationObserver(draw).observe(root, { attributeFilter: ['class'] });
        };
        image.src = photoUrl(box.dataset.photo || '', 800);
    };

    const near = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        const font = document.fonts?.load('600 16px "JetBrains Mono"') || Promise.resolve();
        font.then(load, load);
    }, { rootMargin: '600px' });
    near.observe(box);
}
