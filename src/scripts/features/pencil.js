/**
 * The grease pencil: a rough loop drawn around a frame, the way a photographer
 * marks the good ones on a contact sheet. It follows the pointer and the keyboard.
 */

const SVG = 'http://www.w3.org/2000/svg';

/** A loop just inside the box that overshoots where it began. @param {number} w @param {number} h */
function loop(w, h) {
    const wobble = (/** @type {number} */ size) => (Math.random() - 0.5) * size;
    const i = 11, r = Math.min(w, h) * 0.16;
    const l = i + wobble(5), t = i + wobble(5), right = w - i + wobble(5), b = h - i + wobble(5);
    return `M${l + r * 1.6} ${t + 5 + wobble(4)}`
        + `Q${w / 2} ${t + wobble(9)} ${right - r} ${t + wobble(5)}`
        + `Q${right} ${t} ${right + wobble(4)} ${t + r}`
        + `Q${right + wobble(8)} ${h / 2} ${right + wobble(4)} ${b - r}`
        + `Q${right} ${b} ${right - r} ${b + wobble(5)}`
        + `Q${w / 2} ${b + wobble(9)} ${l + r} ${b + wobble(5)}`
        + `Q${l} ${b} ${l + wobble(4)} ${b - r}`
        + `Q${l + wobble(8)} ${h / 2} ${l + 3} ${t + r}`
        + `Q${l + 5} ${t - 2} ${l + r * 2.6} ${t - 3 + wobble(3)}`;
}

/** @param {HTMLElement} trigger what is pointed at @param {HTMLElement} frame what gets marked */
export function markOnHover(trigger, frame) {
    /** @type {SVGSVGElement | null} */
    let mark = null;

    const draw = () => {
        if (mark) return;
        const { clientWidth: w, clientHeight: h } = frame;
        mark = document.createElementNS(SVG, 'svg');
        mark.setAttribute('class', 'pencil');
        mark.setAttribute('viewBox', `0 0 ${w} ${h}`);
        mark.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS(SVG, 'path');
        path.setAttribute('d', loop(w, h));
        mark.append(path);
        frame.append(mark);
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const length = path.getTotalLength();
        path.style.strokeDasharray = `${length}`;
        path.animate([{ strokeDashoffset: length }, { strokeDashoffset: 0 }], { duration: 420, easing: 'cubic-bezier(0.4, 0, 0.3, 1)' });
    };
    const erase = () => {
        if (trigger.matches(':focus-visible')) return;
        mark?.remove();
        mark = null;
    };

    trigger.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') draw(); });
    trigger.addEventListener('pointerleave', erase);
    trigger.addEventListener('focus', () => { if (trigger.matches(':focus-visible')) draw(); });
    trigger.addEventListener('blur', erase);
}
