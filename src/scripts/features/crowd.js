/** A thousand dots, one of them lit. */
const TOTAL = 1000;

/** @param {HTMLCanvasElement} canvas */
export function initCrowd(canvas) {
    const draw = () => {
        const width = canvas.clientWidth;
        const ctx = canvas.getContext('2d');
        if (!width || !ctx) return;
        const cols = width > 440 ? 100 : 50;
        const rows = TOTAL / cols;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const pitch = (width * dpr) / cols;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(pitch * rows);
        const styles = window.getComputedStyle(canvas);
        const size = pitch * 0.55;
        ctx.fillStyle = styles.getPropertyValue('--dot');
        for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) ctx.fillRect(x * pitch, y * pitch, size, size);
        }
        // The winner, a little larger so it can be found.
        const x = Math.round(cols * 0.68) * pitch, y = Math.round(rows * 0.38) * pitch, grow = pitch * 0.2;
        ctx.fillStyle = styles.getPropertyValue('--accent');
        ctx.fillRect(x - grow, y - grow, size + grow * 2, size + grow * 2);
    };
    new ResizeObserver(draw).observe(canvas);
    new MutationObserver(draw).observe(document.documentElement, { attributeFilter: ['class'] });
}
