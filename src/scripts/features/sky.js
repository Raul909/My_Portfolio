/**
 * The light in the hero at the visitor's time of day. Each stop is an hour, the colour
 * high in the sky, the colour near the horizon, how strongly they replace the
 * video's own colours, and how bright the scene is.
 * @typedef {{ high: number[], low: number[], amount: number, exposure: number }} Sky
 */

/** @type {Array<[number, number[], number[], number, number]>} */
const STOPS = [
    [0, [92, 118, 214], [58, 76, 158], 0.9, 0.62],
    [4.5, [92, 118, 214], [70, 82, 170], 0.9, 0.62],
    [6, [142, 146, 224], [255, 150, 128], 0.85, 0.85],
    [7.5, [170, 196, 240], [255, 214, 150], 0.6, 1],
    [10, [190, 214, 245], [220, 230, 245], 0, 1],
    [15.5, [190, 214, 245], [255, 225, 180], 0, 1],
    [17.5, [150, 150, 220], [255, 172, 84], 0.85, 1],
    [18.75, [134, 104, 206], [255, 104, 84], 0.95, 0.88],
    [20.25, [92, 118, 214], [58, 76, 158], 0.9, 0.62],
    [24, [92, 118, 214], [58, 76, 158], 0.9, 0.62]
];

/** @param {number} hour @returns {Sky} */
export function skyAt(hour) {
    const after = Math.max(1, STOPS.findIndex(([h]) => h >= hour));
    const a = STOPS[after - 1], b = STOPS[after];
    const k = (hour - a[0]) / (b[0] - a[0]);
    /** @param {number} from @param {number} to */
    const mix = (from, to) => from + (to - from) * k;
    return {
        high: a[1].map((v, i) => mix(v, b[1][i]) / 255),
        low: a[2].map((v, i) => mix(v, b[2][i]) / 255),
        amount: mix(a[3], b[3]),
        exposure: mix(a[4], b[4])
    };
}
