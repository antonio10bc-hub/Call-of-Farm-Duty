import { L } from '../core/I18n.js';

// El final secreto: con el pueblo al 100 %, los patos del lago se van volando a la margen este
// (la parcela de PRONTO) y allí se cazan con el lazo. Hay 100 patos distintos (de 4 rarezas:
// menos cuanto más alta) y, montado en uno, se vuela por todo el valle; los aros de salida
// (brillantes, del color de su circuito) empiezan cada uno de los 10 circuitos de aros.

// Las rarezas, de la más fácil a la más difícil: raro, épico, legendario y mítico.
//   w: lo que pesa al salir en el prado (de cada 100 patos que salen: 80 raros, 18 épicos, 1,5
//      legendarios y 0,2 míticos: casi siempre raros, algún épico, muy rara vez un legendario
//      y casi nunca un mítico); cap: tope de esa rareza a la vez (por si acaso)
//   speed: lo rápido que huye por el suelo y vuela con jinete (en el pato, además, su especie y
//   su tamaño); sfx: su sonido al atraparlo
export const RARITY = [
//   hp: los lazos que hacen falta (con cada uno que no basta se suelta y huye, más cansado: más lento)
    { id: 'rare', name: L('RARE', 'RARO'), color: '#4fa8e8', w: 80, cap: 10, speed: 1, hp: 1, sfx: 'tierCommon' },
    { id: 'epic', name: L('EPIC', 'ÉPICO'), color: '#b060e0', w: 18, cap: 3, speed: 1.15, hp: 1, sfx: 'tierRare' },
    { id: 'legendary', name: L('LEGENDARY', 'LEGENDARIO'), color: '#ffd23f', w: 1.5, cap: 1, speed: 1.3, hp: 2, sfx: 'tierEpic' },
    { id: 'mythic', name: L('MYTHIC', 'MÍTICO'), color: '#e8402e', w: 0.2, cap: 1, speed: 1.5, hp: 3, sfx: 'achievement' }, // (la más difícil)
];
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
export const sizeName = (s) => (s < 0.9 ? L('SMALL', 'PEQUEÑO') : s < 1.3 ? L('MEDIUM', 'MEDIANO') : s < 1.7 ? L('BIG', 'GRANDE') : L('GIANT', 'GIGANTE'));

// Las especies de cada rareza: su nombre, su tamaño (de s0 a s1) y de qué colores las hay (todos,
// o los de la lista, por su índice en COLORS). Cuanto más rara, menos especies en la colección:
// 50 raras, 30 épicas, 15 legendarias y 5 míticas
const ALL = COLORS.map((c, i) => i);
// fly: cómo vuela la especie (spd: velocidad; turn: giro con A/D; climb: lo que sube y baja con
// espacio y Mayús). Además, dentro de la especie, el grande corre más y gira peor, y el pequeño al revés
const KINDS = [
    { tier: 0, en: 'DUCK', es: 'PATO', size: [0.85, 1.2], colors: ALL, fly: { spd: 1, turn: 1, climb: 1 } },
    { tier: 0, en: 'DUCKLING', es: 'PATITO', size: [0.55, 0.75], colors: ALL, fly: { spd: 0.9, turn: 1.35, climb: 1.15 } },
    { tier: 1, en: 'MALLARD', es: 'ÁNADE', size: [0.8, 1.5], colors: ALL, fly: { spd: 1, turn: 1.1, climb: 1 } },
    { tier: 1, en: 'GOOSE', es: 'GANSO', size: [1.4, 1.7], colors: [20, 21, 22, 16, 18], fly: { spd: 1.1, turn: 0.8, climb: 1.3 } },
    { tier: 2, en: 'EIDER', es: 'ÉIDER', size: [0.7, 1.8], colors: [0, 2, 4, 6, 7, 9, 11, 13, 14, 15, 17, 19, 21, 23, 24], fly: { spd: 1.02, turn: 1.2, climb: 0.9 } },
    { tier: 3, en: 'DRAGON DUCK', es: 'PATO DRAGÓN', size: [1.6, 2.2], colors: [24, 22, 0, 11, 7], fly: { spd: 1.08, turn: 1, climb: 1.25 } },
];
export const KIND_NAME = (d) => L(KINDS[d.kind].en, KINDS[d.kind].es);

// Los 100 patos: d0..d99 (los raros, luego los épicos, los legendarios y los míticos)
//   body, head, wing, beak: sus colores; size: escala; ring: collar blanco; crest: cresta;
//   plume: penacho en la cola; glow: brilla (los míticos); kind: su especie (en KINDS)
//   speed, turn, climb: cómo vuela montado (la rareza, la especie y el tamaño)
export const DUCKS = [];
const r2 = (x) => Math.round(x * 100) / 100;
KINDS.forEach((K, kind) => {
    const t = K.tier;
    for (const i of K.colors) {
        const [c, en, es] = COLORS[i], n = DUCKS.length, h = hash(n + 1), [s0, s1] = K.size;
        const other = COLORS[(i + 7 + t * 5) % 25][0], big = s1 > s0 ? h - 0.5 : 0; // (de -0,5 el más pequeño a 0,5 el más grande)
        DUCKS.push({
            id: `d${n}`, n, tier: t, rarity: RARITY[t], kind,
            speed: r2(RARITY[t].speed * K.fly.spd * (1 + big * 0.14)),
            turn: r2(K.fly.turn * (1 - big * 0.3)),
            climb: r2(K.fly.climb),
            name: L(`${en} ${K.en}`, `${K.es} ${es}`),
            body: c,
            head: t === 0 ? mix(c, 0xffffff, 0.15) : t === 1 ? mix(c, 0x1a5a2a, 0.55) : other,
            wing: t === 0 ? mix(c, 0x2a1a0e, 0.25) : t === 2 ? mix(other, 0xffffff, 0.3) : mix(c, 0x2a1a0e, 0.35),
            beak: c === 0xf08a1e || c === 0xffd23f ? 0xd86a10 : 0xf0a020,
            size: Math.round((s0 + (s1 - s0) * h) * 100) / 100,
            ring: t >= 1, crest: t >= 2, plume: t === 3, glow: t === 3,
        });
    }
});
export const TIER_DUCKS = RARITY.map((r, t) => DUCKS.filter((d) => d.tier === t));
export const DUCK_BY_ID = Object.fromEntries(DUCKS.map((d) => [d.id, d]));
// La suerte garantizada: tras PITY.legendary patos atrapados sin ningún legendario o mítico, el
// siguiente que sale es legendario; tras PITY.mythic sin mítico, mítico. NEW: la probabilidad,
// por rareza, de que salga una especie que aún no se tiene (si queda alguna). Así la colección
// entera cuesta unos 700 patos atrapados (mediana) en vez de unos 5.300 (simulado con estos pesos)
export const PITY = { legendary: 40, mythic: 120 };
const NEW = [0.25, 0.4, 0.6, 0.75];
// Un pato al azar para el prado, por el peso de su rareza
// ok(t): si cabe uno más de esa rareza (null: ninguna cabe); has(id): si ya se tiene esa especie;
// force: la rareza que tiene que salir (la suerte garantizada)
export function rollDuck(ok = () => true, rnd = Math.random, has = null, force = null) {
    let t = force;
    if (t == null || !ok(t)) {
        const tiers = RARITY.map((r, k) => k).filter(ok);
        if (!tiers.length) return null;
        let x = rnd() * tiers.reduce((s, k) => s + RARITY[k].w, 0);
        t = tiers[0];
        for (const k of tiers) if ((x -= RARITY[k].w) <= 0) { t = k; break; }
    }
    let list = TIER_DUCKS[t];
    if (has && rnd() < NEW[t]) {
        const miss = list.filter((d) => !has(d.id));
        if (miss.length) list = miss;
    }
    return list[Math.floor(rnd() * list.length)];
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
// Las medallas de un circuito: el tiempo que hay que bajar para cada una, en múltiplos de lo
// que tarda (su recorrido entre la velocidad punta de un pato raro); se calcula en DuckPond
export const MEDALS = [
    { id: 'gold', name: L('GOLD', 'ORO'), color: '#ffd23f', k: 1.25 },
    { id: 'silver', name: L('SILVER', 'PLATA'), color: '#d8dce4', k: 1.6 },
    { id: 'bronze', name: L('BRONZE', 'BRONCE'), color: '#d0844a', k: 2.2 },
];
// La medalla de un tiempo (índice en MEDALS, o -1: ninguna); par: los tiempos de cada una
export const medalOf = (time, par) => (time ? par.findIndex((p) => time <= p) : -1);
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
