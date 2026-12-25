import { createStillPainter } from '../renderers/ascii-background.js';

const CLOUD = 'https://res.cloudinary.com/dgf8kbruq/image/upload/';

/**
 * Photos in the order they appear, one array per row: file, width / height, description.
 * @type {Array<Array<[string, number, string]>>}
 */
const ROWS = [
    [
        ['v1771450020/IMG_20251215_171550148_pxzwqq.jpg', 1.333, 'A monument in silhouette by the water at sunset, under a teal sky'],
        ['v1771450020/IMG_20251228_174643730_v0gsnd.jpg', 1.333, 'The sun slipping behind a hill in an orange sky']
    ],
    [
        ['v1771450025/IMG_20251210_114226713_ciwwux.jpg', 1.231, 'A huge tree standing alone in a field, Chandanpur'],
        ['v1771450023/IMG_20251210_114727148_t1egtw.jpg', 0.812, 'A boy laughing with his hands together, Chandanpur'],
        ['v1771450023/IMG_20251214_131630537_ipiukx.jpg', 0.812, 'Someone looking back in a narrow stone passage, Hyderabad'],
        ['v1771450022/IMG_20251214_135910522_ck8dpz.jpg', 0.812, 'A bright garden seen through a dark doorway, Hyderabad']
    ],
    [
        ['v1771450025/IMG_20251210_113623989_d1ou6a.jpg', 1.333, 'Goats walking a ridge above a field of mustard flowers'],
        ['v1771448410/IMG_20250824_105708145_1_r2mazx.jpg', 0.75, 'A waterfall dropping into a green pool'],
        ['v1771448415/20230905_091920_v97py4.jpg', 1.333, 'Birds on power lines against a blue sky, seen from below']
    ],
    [
        ['v1771448413/IMG_20241008_172749_Greatness_vv8mxz.jpg', 0.75, 'Red light beams crossing a decorated building at dusk'],
        ['v1771450025/IMG_20250929_185616270_wv5pgk.jpg', 1.333, 'An unpainted clay idol in a workshop, blurred by movement'],
        ['v1771450021/IMG_20251215_171143486_ekvo9g.jpg', 0.75, 'A floodlit statue on a carved stone base at night']
    ],
    [
        ['v1771448409/Raul_20250712_133741_lmc_8.4_a7bf9l.jpg', 1.333, 'A green ridge running down into hazy plains'],
        ['v1771450464/IMG20250121130452_resized_under_5MB_o5iili.jpg', 1.333, 'A close-up of an eye in black and white'],
        ['v1771448413/20230503_143837_wz0e0c.jpg', 1.36, 'Broken clouds over a playing field']
    ],
    [
        ['v1771448415/IMG_20231013_212310_Greatness-01_srlgyv.jpg', 1.237, 'A glowing red umbrella lamp above Chinese lettering'],
        ['v1771448414/IMG_20240213_204559_Greatness_nfg6ab.jpg', 0.972, 'An orange firework bursting in the dark'],
        ['v1771448417/IMG_20240101_000125_Greatness-01_lwzgn4.jpg', 1.168, 'A red firework at New Year, over a line of trees'],
        ['v1771450020/IMG_20251214_143411272_hiujue.jpg', 0.75, 'Violet points of light scattered in the dark']
    ]
];

/** @param {string} file @param {number} width */
export const photoUrl = (file, width) => `${CLOUD}f_auto,q_auto,w_${width}/${file}`;

/** @param {string} label @param {string} path */
function iconButton(label, path) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'icon-button';
    button.setAttribute('aria-label', label);
    button.innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="${path}" /></svg>`;
    return button;
}

/** Build the full-screen viewer and return a function that opens it at a photo. */
function createLightbox() {
    const photos = ROWS.flat();
    let current = 0;

    const dialog = document.createElement('dialog');
    dialog.className = 'lightbox';
    dialog.setAttribute('aria-label', 'Photo viewer');
    const figure = document.createElement('div');
    figure.className = 'lightbox-figure';
    const image = document.createElement('img');
    image.crossOrigin = 'anonymous';
    const canvas = document.createElement('canvas');
    canvas.hidden = true;
    figure.append(image, canvas);
    const bar = document.createElement('div');
    bar.className = 'lightbox-bar';
    const caption = document.createElement('p');
    const previous = iconButton('Previous photo', 'M15 5l-7 7 7 7');
    const next = iconButton('Next photo', 'M9 5l7 7-7 7');
    const close = iconButton('Close', 'M6 6l12 12M18 6L6 18');
    const count = document.createElement('span');
    count.className = 'lightbox-count';
    const asText = document.createElement('button');
    asText.type = 'button';
    asText.className = 'lightbox-text';
    asText.textContent = 'Show as text';
    bar.append(count, caption, asText, previous, next, close);
    dialog.append(figure, bar);
    document.body.append(dialog);

    // The same characters as the sky at the top of the page.
    /** @type {ReturnType<typeof createStillPainter> | undefined} */
    let still;
    let textMode = false;
    const drawText = () => {
        if (!textMode || !dialog.open || !image.complete || !image.naturalWidth) return;
        if (still === undefined) still = createStillPainter(canvas);
        if (!still) return;
        const scale = Math.min(image.clientWidth / image.naturalWidth, image.clientHeight / image.naturalHeight);
        still.draw(image, Math.floor(image.naturalWidth * scale), Math.floor(image.naturalHeight * scale));
        still.canvas.hidden = false;
        figure.classList.add('is-text');
    };
    const clearText = () => {
        if (still) still.canvas.hidden = true;
        figure.classList.remove('is-text');
    };
    asText.addEventListener('click', () => {
        textMode = !textMode;
        asText.textContent = textMode ? 'Show as photo' : 'Show as text';
        if (textMode) drawText();
        else clearText();
    });
    image.addEventListener('load', drawText);
    window.addEventListener('resize', drawText);

    /** @param {number} index */
    const show = (index) => {
        current = (index + photos.length) % photos.length;
        const [file, , description] = photos[current];
        clearText();
        image.src = photoUrl(file, 1600);
        image.alt = description;
        caption.textContent = description;
        count.textContent = String(current + 1);
    };

    previous.addEventListener('click', () => show(current - 1));
    next.addEventListener('click', () => show(current + 1));
    close.addEventListener('click', () => dialog.close());
    figure.addEventListener('click', (e) => { if (e.target === figure) dialog.close(); });
    dialog.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') show(current - 1);
        if (e.key === 'ArrowRight') show(current + 1);
    });
    dialog.addEventListener('close', () => {
        image.removeAttribute('src');
        document.documentElement.style.overflow = '';
    });

    /** @param {number} index */
    return (index) => {
        show(index);
        document.documentElement.style.overflow = 'hidden';
        dialog.showModal();
    };
}

/** @param {HTMLElement} container */
export function initGallery(container) {
    /** @type {((index: number) => void) | undefined} */
    let open;
    let index = 0;
    for (const row of ROWS) {
        const line = document.createElement('div');
        line.className = 'gallery-row';
        for (const [file, ratio, description] of row) {
            const position = index++;
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'photo';
            button.style.setProperty('--ratio', String(ratio));
            const image = document.createElement('img');
            image.loading = 'lazy';
            image.decoding = 'async';
            image.width = 800;
            image.height = Math.round(800 / ratio);
            image.sizes = `(max-width: 800px) 60vw, (min-width: 1800px) ${row.length < 3 ? 40 : 28}vw, ${row.length < 3 ? 620 : 420}px`;
            image.srcset = [400, 800, 1200].map(w => `${photoUrl(file, w)} ${w}w`).join(', ');
            image.src = photoUrl(file, 800);
            image.alt = description;
            const frame = document.createElement('span');
            frame.className = 'photo-frame';
            frame.append(image);
            const number = document.createElement('span');
            number.className = 'photo-number';
            number.setAttribute('aria-hidden', 'true');
            const caption = document.createElement('span');
            caption.className = 'photo-caption';
            caption.textContent = description;
            number.append(String(position + 1), caption);
            button.append(frame, number);
            button.addEventListener('click', () => {
                open = open || createLightbox();
                open(position);
            });
            line.append(button);
        }
        container.append(line);
    }
}
