/** @type {{ [key: number]: { name: string; label: string; ascii: { maxDpr: number; }; tilt: { enabled: boolean; throttle?: number; }; reveal: { threshold: number; stagger: boolean; }; typing: { animated: boolean; }; }; }} */
export const TIER_CONFIG = {
    1: {
        name: 'low',
        label: 'Efficiency',
        ascii: { maxDpr: 1 },
        tilt: { enabled: false },
        reveal: { threshold: 0.2, stagger: false },
        typing: { animated: false }
    },
    2: {
        name: 'mid',
        label: 'Balanced',
        ascii: { maxDpr: 1.5 },
        tilt: { enabled: true, throttle: 16 },
        reveal: { threshold: 0.1, stagger: true },
        typing: { animated: true }
    },
    3: {
        name: 'high',
        label: 'Performance',
        ascii: { maxDpr: 2 },
        tilt: { enabled: true, throttle: 0 },
        reveal: { threshold: 0.05, stagger: true },
        typing: { animated: true }
    }
};

/**
 * @param {number} tier
 * @returns {{ name: string; label: string; ascii: { maxDpr: number; }; tilt: { enabled: boolean; throttle?: number; }; reveal: { threshold: number; stagger: boolean; }; typing: { animated: boolean; }; }}
 */
export function getTierConfig(tier) {
    return TIER_CONFIG[tier] || TIER_CONFIG[1];
}
