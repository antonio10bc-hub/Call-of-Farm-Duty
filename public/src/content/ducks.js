import { L } from '../core/I18n.js';

// El final secreto: con el pueblo al 100 %, los patos del lago se van volando a la margen este
// (la parcela de PRONTO) y allí se cazan con el lazo. Hay 100 patos distintos (25 colores × 4
// rarezas) y, montado en uno, se vuela por todo el valle; los aros de salida (brillantes, del
// color de su circuito) empiezan cada uno de los 10 circuitos de aros.

// Las rarezas: de raro a legendario. w: lo que pesa al salir en el prado; speed: lo rápido que
// huye por el suelo y vuela con jinete; sfx: su sonido al atraparlo; cap: cuántos de esa rareza
// puede haber a la vez en el prado (menos cuanto más alta)
export const RARITY = [
    { id: 'rare', name: L('RARE', 'RARO'), color: '#4fa8e8', w: 60, cap: 7, speed: 1, sfx: 'tierCommon' },
    { id: 'epic', name: L('EPIC', 'ÉPICO'), color: '#b060e0', w: 28, cap: 4, speed: 1.15, sfx: 'tierRare' },
    { id: 'mythic', name: L('MYTHIC', 'MÍTICO'), color: '#e8402e', w: 10, cap: 2, speed: 1.3, sfx: 'tierEpic' },
    { id: 'legendary', name: L('LEGENDARY', 'LEGENDARIO'), color: '#ffd23f', w: 2, cap: 1, speed: 1.5, sfx: 'achievement' },
];
const NOUN = [['DUCK', 'PATO'], ['MALLARD', 'ÁNADE'], ['EIDER', 'ÉIDER'], ['DRAGON DUCK', 'PATO DRAGÓN']];
const COLORS = [
    [0xd8402e, 'RED', 'ROJO'], [0xf08a1e, 'ORANGE', 'NARANJA'], [0xffd23f, 'YELLOW', 'AMARILLO'], [0xa8e04a, 'LIME', 'LIMA'],
    [0x4fae4a, 'GREEN', 'VERDE'], [0x8ee8c0, 'MINT', 'MENTA'], [0x2ec4b0, 'TURQUOISE', 'TURQUESA'], [0x4ad8f0, 'CYAN', 'CIAN'],
    [0x9fd4ff, 'SKY', 'CELESTE'], [0x3a6ae0, 'BLUE', 'AZUL'], [0x4a3aa8, 'INDIGO', 'AÑIL'], [0x8a4ad8, 'VIOLET', 'VIOLETA'],
    [0xc8a0f0, 'LILAC', 'LILA'], [0xff9ac0, 'PINK', 'ROSA'], [0xe83a9a, 'FUCHSIA', 'FUCSIA'], [0x8a2a3a, 'MAROON', 'GRANATE'],
    [0x7a4f2a, 'BROWN', 'MARRÓN'], [0xc8803a, 'CINNAMON', 'CANELA'], [0xe0c890, 'SAND', 'ARENA'], [0xfff0c8, 'CREAM', 'CREMA'],
    [0xf6f3ea, 'WHITE', 'BLANCO'], [0x8a8a8a, 'GREY', 'GRIS'], [0x2e2a30, 'BLACK', 'NEGRO'], [0xc8d0d8, 'SILVER', 'PLATA'],
    [0xe8b020, 'GOLD', 'ORO'],
];
// (un número fijo por pato: su tamaño y sus detalles salen siempre iguales)
const hash = (n) => {
    let h = Math.imul(n ^ 0x9e3779b9, 2654435761);
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
const mix = (a, b, k) => {
    const c = (s) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
    return (c(16) << 16) | (c(8) << 8) | c(0);
};
const SIZES = [[0.75, 1.2], [0.7, 1.5], [0.6, 1.8], [1.4, 2.2]];
export const sizeName = (s) => (s < 0.9 ? L('SMALL', 'PEQUEÑO') : s < 1.3 ? L('MEDIUM', 'MEDIANO') : s < 1.7 ? L('BIG', 'GRANDE') : L('GIANT', 'GIGANTE'));

// Los 100 patos: d0..d99 (los 25 raros, luego los épicos, los míticos y los legendarios)
//   body, head, wing, beak: sus colores; size: escala; ring: collar blanco; crest: cresta;
//   plume: penacho en la cola; glow: brilla (los legendarios)
export const DUCKS = [];
for (let t = 0; t < 4; t++) {
    COLORS.forEach(([c, en, es], i) => {
        const n = t * 25 + i, h = hash(n + 1), [s0, s1] = SIZES[t];
        const other = COLORS[(i + 7 + t * 5) % 25][0];
        DUCKS.push({
            id: `d${n}`, n, tier: t, rarity: RARITY[t],
            name: L(`${en} ${NOUN[t][0]}`, `${NOUN[t][1]} ${es}`),
            body: c,
            head: t === 0 ? mix(c, 0xffffff, 0.15) : t === 1 ? mix(c, 0x1a5a2a, 0.55) : other,
            wing: t === 0 ? mix(c, 0x2a1a0e, 0.25) : t === 2 ? mix(other, 0xffffff, 0.3) : mix(c, 0x2a1a0e, 0.35),
            beak: c === 0xf08a1e || c === 0xffd23f ? 0xd86a10 : 0xf0a020,
            size: Math.round((s0 + (s1 - s0) * h) * 100) / 100,
            ring: t >= 1, crest: t >= 2, plume: t === 3, glow: t === 3,
        });
    });
}
export const DUCK_BY_ID = Object.fromEntries(DUCKS.map((d) => [d.id, d]));
// Un pato al azar para el prado, por el peso de su rareza
// ok(t): si cabe uno más de esa rareza (null: ninguna cabe)
export function rollDuck(ok = () => true, rnd = Math.random) {
    const tiers = RARITY.map((r, t) => t).filter(ok);
    if (!tiers.length) return null;
    let x = rnd() * tiers.reduce((s, t) => s + RARITY[t].w, 0), t = tiers[0];
    for (const k of tiers) if ((x -= RARITY[k].w) <= 0) { t = k; break; }
    return DUCKS[t * 25 + Math.floor(rnd() * 25)];
}

// Los 10 circuitos de aros: cada uno en su sitio del valle (at: [u, v] del boceto, de 0 a 150), a
// su altura sobre el suelo (h), con su forma (shape), su número de aros (n) y su tamaño (r).
// Cada uno tiene su color; empieza al cruzar su aro de salida (brillante, justo antes del
// primer aro y de cara a él) por el lado bueno.
export const CIRCUITS = [
    { id: 'c0', name: L('LAKE LOOP', 'VUELTA AL LAGO'), at: [74, 40], h: 6, shape: 'loop', n: 8, r: 20, color: 0xff5a5a },
    { id: 'c1', name: L('BARN SLALOM', 'SLALOM DEL GRANERO'), at: [72, 92], h: 5, shape: 'slalom', n: 10, r: 9, color: 0xffa53a },
    { id: 'c2', name: L('WHEAT WAVES', 'OLAS DEL TRIGO'), at: [44, 114], h: 7, shape: 'wave', n: 10, r: 14, color: 0xffe04a },
    { id: 'c3', name: L('VILLAGE EIGHT', 'OCHO DEL PUEBLO'), at: [124, 50], h: 9, shape: 'eight', n: 12, r: 14, color: 0x7dff4a },
    { id: 'c4', name: L('RIVER RUN', 'CARRERA DEL RÍO'), at: [112, 104], h: 4, shape: 'river', n: 12, r: 0, color: 0x3ae8c8 },
    { id: 'c5', name: L('PEAK SPIRAL', 'ESPIRAL DEL PICO'), at: [40, 12], h: 6, shape: 'spiral', n: 12, r: 12, color: 0x4ab8ff },
    { id: 'c6', name: L('MEADOW ZIGZAG', 'ZIGZAG DEL PRADO'), at: [24, 60], h: 5, shape: 'zigzag', n: 10, r: 10, color: 0x8a6aff },
    { id: 'c7', name: L('GOAT STAR', 'ESTRELLA DE LAS CABRAS'), at: [16, 138], h: 8, shape: 'star', n: 10, r: 14, color: 0xff6ae0 },
    { id: 'c8', name: L('WATERFALL DIVE', 'PICADO DE LA CASCADA'), at: [77, 8], h: 4, shape: 'dive', n: 9, r: 0, color: 0xf6f3ea },
    { id: 'c9', name: L('GRAND TOUR', 'GRAN VUELTA'), at: [90, 100], h: 10, shape: 'tour', n: 14, r: 0, color: 0xffd23f },
].map((c, i) => ({ ...c, i }));
export const CIRCUIT_BY_ID = Object.fromEntries(CIRCUITS.map((c) => [c.id, c]));

// Los aros de un circuito en el boceto: [u, v, altura extra] por aro (shapes fijas: siempre igual)
const RIVER_RUN = [[100, 70], [106, 62], [104, 72], [98, 82], [106, 92], [114, 100], [124, 106], [132, 112], [128, 122], [122, 132], [128, 146], [136, 158]];
const DIVE = [[77, 4, 22], [77, 10, 18], [76, 16, 14], [76, 22, 10], [75, 28, 6], [75, 34, 2], [72, 40, 1], [68, 46, 1], [62, 52, 3]];
const TOUR = [[90, 100], [72, 86], [60, 62], [74, 40], [98, 36], [124, 50], [138, 74], [140, 104], [122, 128], [98, 140], [70, 140], [44, 118], [34, 96], [60, 96]];
export function circuitPath(c) {
    const [u0, v0] = c.at, n = c.n, out = [];
    for (let k = 0; k < n; k++) {
        const f = k / n, a = f * Math.PI * 2;
        switch (c.shape) {
            case 'loop': out.push([u0 + Math.cos(a) * c.r * 1.3, v0 + Math.sin(a) * c.r * 0.7, 0]); break;
            case 'slalom': out.push([u0 + (k % 2 ? 1 : -1) * c.r * 0.6, v0 - 30 + k * 6, 0]); break;
            case 'wave': out.push([u0 - 28 + k * 6, v0 + Math.sin(a) * c.r * 0.5, Math.sin(a * 2) * 4 + 4]); break;
            case 'eight': out.push([u0 + Math.sin(a) * c.r, v0 + Math.sin(a * 2) * c.r * 0.6, 0]); break;
            case 'spiral': out.push([u0 + Math.cos(a * 1.5) * c.r, v0 + 10 + Math.sin(a * 1.5) * c.r * 0.7, k * 2.2]); break;
            case 'zigzag': out.push([u0 + (k % 2 ? 10 : -10), v0 - 30 + k * 7, (k % 3) * 2]); break;
            case 'star': { const r = k % 2 ? c.r * 0.45 : c.r; out.push([u0 + 12 + Math.cos(a) * r, v0 - 4 + Math.sin(a) * r, 0]); break; }
            case 'river': out.push([...RIVER_RUN[k], 0]); break;
            case 'dive': out.push(DIVE[k]); break;
            default: out.push([...TOUR[k], (k % 4) * 2]); break;
        }
    }
    return out;
}
