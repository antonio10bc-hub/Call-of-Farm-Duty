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

// Los biomas del prado de los patos (como las zonas de clima de un juego de bichos): cada uno,
// con su suelo, su decorado y sus patos. En el prado van del fondo hacia delante: nieve y picos
// (junto a la montaña), lava, desierto, pradera de flores y playa (junto al río)
//   colors: los colores de sus patos ([color, en, es]); fly: cómo vuelan sus patos
export const BIOMES = [
    { id: 'snow', name: L('SNOW', 'NIEVE'), fly: { spd: 1, turn: 0.95, climb: 1.25 },
        colors: [[0xf6f3ea, 'WHITE', 'BLANCO'], [0xcfeaf8, 'ICE', 'HIELO'], [0xc8d0d8, 'SILVER', 'PLATA'], [0x9fd4ff, 'FROST', 'ESCARCHA'], [0xc8b8f0, 'LILAC', 'LILA'], [0x3a4880, 'NAVY', 'MARINO'], [0x8a8e98, 'GREY', 'GRIS'], [0xb8f0e0, 'MINT', 'MENTA']] },
    { id: 'peaks', name: L('ROCKY PEAKS', 'PICOS ROCOSOS'), fly: { spd: 0.95, turn: 0.9, climb: 1.35 },
        colors: [[0x4a4a54, 'SLATE', 'PIZARRA'], [0x9a948a, 'STONE', 'PIEDRA'], [0xb0a49a, 'GRANITE', 'GRANITO'], [0x6a6a72, 'FLINT', 'SÍLEX'], [0x6a8a3a, 'MOSS', 'MUSGO'], [0x7a4f2a, 'BROWN', 'PARDO'], [0x8a5a4a, 'IRON', 'HIERRO'], [0xe0ddd2, 'CHALK', 'TIZA']] },
    { id: 'lava', name: L('LAVA', 'LAVA'), fly: { spd: 1.08, turn: 1, climb: 1.1 },
        colors: [[0x5a5258, 'ASH', 'CENIZA'], [0x34373e, 'CHARCOAL', 'CARBÓN'], [0x3a2a4a, 'OBSIDIAN', 'OBSIDIANA'], [0x4a3a36, 'BASALT', 'BASALTO'], [0x8a2a3a, 'MAROON', 'GRANATE'], [0xa84a2a, 'RUST', 'ÓXIDO'], [0xd8402e, 'EMBER', 'ASCUA'], [0x7a7078, 'SMOKE', 'HUMO']] },
    { id: 'desert', name: L('DESERT', 'DESIERTO'), fly: { spd: 1.1, turn: 0.95, climb: 0.9 },
        colors: [[0xe0c890, 'SAND', 'ARENA'], [0xc8903a, 'OCHRE', 'OCRE'], [0xc0643a, 'CLAY', 'TEJA'], [0xa0622e, 'CINNAMON', 'CANELA'], [0xfff0c8, 'CREAM', 'CREMA'], [0xe0a090, 'SALMON', 'SALMÓN'], [0xd0a868, 'CAMEL', 'CAMELLO'], [0xe8b020, 'GOLD', 'ORO']] },
    { id: 'flowers', name: L('FLOWER MEADOW', 'PRADERA DE FLORES'), fly: { spd: 0.95, turn: 1.25, climb: 1 },
        colors: [[0xff9ac0, 'PINK', 'ROSA'], [0xc8a0f0, 'LILAC', 'LILA'], [0xffd23f, 'YELLOW', 'AMARILLO'], [0xa8e04a, 'LIME', 'LIMA'], [0x8a4ad8, 'VIOLET', 'VIOLETA'], [0xffb890, 'PEACH', 'MELOCOTÓN'], [0xe83a9a, 'FUCHSIA', 'FUCSIA'], [0x8ee8c0, 'MINT', 'MENTA']] },
    { id: 'beach', name: L('BEACH', 'PLAYA'), fly: { spd: 1, turn: 1.2, climb: 0.95 },
        colors: [[0x2ec4b0, 'TURQUOISE', 'TURQUESA'], [0xf07a5a, 'CORAL', 'CORAL'], [0x4ad8f0, 'AQUA', 'AGUAMARINA'], [0xffe04a, 'YELLOW', 'AMARILLO'], [0xf08a1e, 'ORANGE', 'NARANJA'], [0x9fdcff, 'SKY', 'CELESTE'], [0xff8fb0, 'PINK', 'ROSA'], [0x3a6ae0, 'BLUE', 'AZUL']] },
    { id: 'swamp', name: L('SWAMP', 'PANTANO'), fly: { spd: 0.95, turn: 1.1, climb: 0.95 },
        colors: [[0x5a7a3a, 'MOSS', 'MUSGO'], [0x7a6a3a, 'MUD', 'BARRO'], [0x3a5a4a, 'BOG', 'CIÉNAGA'], [0x9aa84a, 'OLIVE', 'OLIVA'], [0x4a4a3a, 'PEAT', 'TURBA'], [0x8ab89a, 'SAGE', 'SALVIA'], [0x6a8a7a, 'MIST', 'NIEBLA'], [0x2e4a3a, 'MURK', 'TINIEBLA']] },
    { id: 'jungle', name: L('JUNGLE', 'SELVA'), fly: { spd: 1.05, turn: 1.2, climb: 1.05 },
        colors: [[0x2eb84a, 'EMERALD', 'ESMERALDA'], [0xe8402e, 'SCARLET', 'ESCARLATA'], [0x3a8ae8, 'COBALT', 'COBALTO'], [0xffd23f, 'SUN', 'SOL'], [0xf08a1e, 'MANGO', 'MANGO'], [0x9a4ad8, 'ORCHID', 'ORQUÍDEA'], [0x1e7a5a, 'JADE', 'JADE'], [0xe83a9a, 'HIBISCUS', 'HIBISCO']] },
].map((b, i) => ({ ...b, i }));
export const BIOME_BY_ID = Object.fromEntries(BIOMES.map((b) => [b.id, b]));

// Las especies: una por bioma y rareza (cuanto más rara, menos colores: 6 raros, 4 épicos, 2
// legendarios y 1 mítico por bioma, de los primeros de su lista; 104 en total). colors: índices en los de su bioma; size: de
// s0 a s1; parts: lo que la distingue (DuckPond.model lo dibuja); acc: el color de eso (o null:
// sale del pato); fly: lo que vuela distinto de las demás de su bioma
const KINDS = [
    // Nieve: bufanda, pechera de plumón, cresta de hielo y, el yeti, todo pelo
    { b: 'snow', tier: 0, en: 'SNOW DUCK', es: 'PATO NIVAL', size: [0.6, 1.1], colors: [0, 1, 2, 3, 4, 5, 6, 7], parts: ['scarf'], acc: 0xc8402e },
    { b: 'snow', tier: 1, en: 'POLAR EIDER', es: 'ÉIDER POLAR', size: [0.9, 1.5], colors: [0, 1, 3, 5, 7], parts: ['scarf', 'ruff'], acc: 0x3a6ae0 },
    { b: 'snow', tier: 2, en: 'BLIZZARD DUCK', es: 'PATO VENTISCA', size: [1.2, 1.7], colors: [1, 3, 4], parts: ['ruff', 'ice'], acc: 0xbfeaff },
    { b: 'snow', tier: 3, en: 'YETI DUCK', es: 'PATO YETI', size: [1.9, 2.2], colors: [0], parts: ['fur', 'ice'], acc: 0x9fe4ff, fly: { climb: 1.1 } },
    // Picos: placas de roca en el lomo, cuernos de cabra montés, musgo y, el gólem, runas que brillan
    { b: 'peaks', tier: 0, en: 'PEBBLE DUCK', es: 'PATO GUIJARRO', size: [0.7, 1.2], colors: [0, 1, 2, 3, 4, 5, 6, 7], parts: ['plates'], acc: null },
    { b: 'peaks', tier: 1, en: 'CRAG DUCK', es: 'PATO RISCO', size: [1, 1.5], colors: [0, 1, 3, 5, 7], parts: ['plates', 'horns'], acc: 0xd8ccb0 },
    { b: 'peaks', tier: 2, en: 'GRANITE DUCK', es: 'PATO GRANITO', size: [1.3, 1.8], colors: [1, 2, 4], parts: ['plates', 'horns', 'moss'], acc: 0xe8dcc0 },
    { b: 'peaks', tier: 3, en: 'GOLEM DUCK', es: 'PATO GÓLEM', size: [2, 2.3], colors: [0], parts: ['golem', 'horns'], acc: 0x5af0ff, fly: { spd: 0.95, climb: 1.2 } },
    // Lava: grietas al rojo, cresta de fuego y, el fénix, cola de llamas
    { b: 'lava', tier: 0, en: 'ASH DUCK', es: 'PATO CENIZA', size: [0.6, 1.1], colors: [0, 1, 2, 3, 4, 5, 6, 7], parts: ['cracks'], acc: 0xff8a2e },
    { b: 'lava', tier: 1, en: 'EMBER DUCK', es: 'PATO ASCUA', size: [0.9, 1.4], colors: [0, 1, 2, 3, 7], parts: ['cracks', 'flame'], acc: 0xffa02e },
    { b: 'lava', tier: 2, en: 'MAGMA DUCK', es: 'PATO MAGMA', size: [1.3, 1.8], colors: [1, 2, 4], parts: ['cracks', 'flame', 'embers'], acc: 0xffc83a },
    { b: 'lava', tier: 3, en: 'PHOENIX DUCK', es: 'PATO FÉNIX', size: [1.7, 2.1], colors: [6], parts: ['flame', 'phoenix'], acc: 0xffd23f, fly: { spd: 1.05, climb: 1.2 } },
    // Desierto: manchas de camuflaje, orejas de fénec, gafas de sol y, la esfinge, su tocado
    { b: 'desert', tier: 0, en: 'DUNE DUCK', es: 'PATO DUNA', size: [0.6, 1.1], colors: [0, 1, 2, 3, 4, 5, 6, 7], parts: ['spots'], acc: null },
    { b: 'desert', tier: 1, en: 'FENNEC DUCK', es: 'PATO FÉNEC', size: [0.7, 1.2], colors: [0, 1, 3, 4, 6], parts: ['ears'], acc: 0xff9ac0, fly: { turn: 1.15 } },
    { b: 'desert', tier: 2, en: 'MIRAGE DUCK', es: 'PATO ESPEJISMO', size: [1, 1.6], colors: [0, 5, 7], parts: ['ears', 'shades'], acc: 0xff9ac0 },
    { b: 'desert', tier: 3, en: 'SPHINX DUCK', es: 'PATO ESFINGE', size: [1.8, 2.2], colors: [0], parts: ['nemes'], acc: 0x3a4ab8 },
    // Pradera: una flor en la cabeza, corona de hojas, rayas de abejorro y, el hada, alas de mariposa
    { b: 'flowers', tier: 0, en: 'PETAL DUCK', es: 'PATO PÉTALO', size: [0.55, 1], colors: [0, 1, 2, 3, 4, 5, 6, 7], parts: ['flower'], acc: null },
    { b: 'flowers', tier: 1, en: 'BLOSSOM DUCK', es: 'PATO FLORIDO', size: [0.8, 1.4], colors: [0, 1, 3, 5, 7], parts: ['flower', 'leaves'], acc: null },
    { b: 'flowers', tier: 2, en: 'BUMBLE DUCK', es: 'PATO ABEJORRO', size: [0.9, 1.5], colors: [2, 5], parts: ['bee'], acc: 0x2a1a0e, fly: { turn: 1.15 } },
    { b: 'flowers', tier: 3, en: 'FAIRY DUCK', es: 'PATO HADA', size: [1.5, 1.9], colors: [1], parts: ['fairy', 'flower'], acc: 0xff8fb0, fly: { turn: 1.1 } },
    // Playa: flotador, coco con gafas, ramas de coral y, el tiburón, su aleta
    { b: 'beach', tier: 0, en: 'SURF DUCK', es: 'PATO SURFERO', size: [0.6, 1.1], colors: [0, 1, 2, 3, 4, 5, 6, 7], parts: ['float'], acc: null },
    { b: 'beach', tier: 1, en: 'COCONUT DUCK', es: 'PATO COCO', size: [0.8, 1.3], colors: [0, 2, 3, 4, 6], parts: ['coconut', 'shades'], acc: 0x2a1a0e },
    { b: 'beach', tier: 2, en: 'CORAL DUCK', es: 'PATO CORAL', size: [1.1, 1.6], colors: [1, 6], parts: ['coral'], acc: 0xff6a8a },
    { b: 'beach', tier: 3, en: 'SHARK DUCK', es: 'PATO TIBURÓN', size: [1.9, 2.3], colors: [7], parts: ['fin'], acc: 0x8a9aa8, fly: { spd: 1.1, turn: 1.05 } },
    // Pantano: nenúfar por sombrero, juncos en el lomo, fuegos fatuos y, el caimán, su cresta de escamas
    { b: 'swamp', tier: 0, en: 'MUD DUCK', es: 'PATO DE FANGO', size: [0.6, 1.1], colors: [0, 1, 2, 3, 4, 5, 6, 7], parts: ['lilyhat'], acc: 0x3a8a3a },
    { b: 'swamp', tier: 1, en: 'REED DUCK', es: 'PATO JUNCO', size: [0.9, 1.4], colors: [0, 3, 5, 6], parts: ['lilyhat', 'reeds'], acc: 0x3a8a3a },
    { b: 'swamp', tier: 2, en: 'WISP DUCK', es: 'PATO FUEGO FATUO', size: [1.1, 1.6], colors: [2, 7], parts: ['wisp'], acc: 0x9aff7a },
    { b: 'swamp', tier: 3, en: 'CAIMAN DUCK', es: 'PATO CAIMÁN', size: [1.9, 2.3], colors: [0], parts: ['croc'], acc: 0x3a5a2a, fly: { spd: 1.05, turn: 0.95 } },
    // Selva: plumas largas de loro, pico de tucán, manchas de jaguar y, el quetzal, su cola de luz
    { b: 'jungle', tier: 0, en: 'PARROT DUCK', es: 'PATO LORO', size: [0.6, 1.1], colors: [0, 1, 2, 3, 4, 5, 6, 7], parts: ['parrot'], acc: null },
    { b: 'jungle', tier: 1, en: 'TOUCAN DUCK', es: 'PATO TUCÁN', size: [0.8, 1.3], colors: [0, 2, 5, 6], parts: ['toucan'], acc: 0xf08a1e, fly: { turn: 1.1 } },
    { b: 'jungle', tier: 2, en: 'JAGUAR DUCK', es: 'PATO JAGUAR', size: [1.2, 1.7], colors: [3, 4], parts: ['jaguar'], acc: 0x2a1a0e, fly: { spd: 1.08 } },
    { b: 'jungle', tier: 3, en: 'QUETZAL DUCK', es: 'PATO QUETZAL', size: [1.7, 2.1], colors: [6], parts: ['quetzal'], acc: 0x5aff9a, fly: { spd: 1.08, turn: 1.1 } },
];
export const KIND_NAME = (d) => L(KINDS[d.kind].en, KINDS[d.kind].es);

// Los 104 patos: d0..d103 (los raros de cada bioma, luego los épicos, los legendarios y los míticos)
//   body, head, wing, beak: sus colores; size: escala; biome: su bioma (en BIOMES); parts y acc:
//   lo que lleva su especie y de qué color; glow: brilla (los míticos); kind: su especie (en KINDS)
//   speed, turn, climb: cómo vuela montado (la rareza, el bioma, la especie y el tamaño)
export const DUCKS = [];
const r2 = (x) => Math.round(x * 100) / 100;
const PER_TIER = [6, 4, 2, 1]; // (colores de cada especie, por rareza)
const ORDER = KINDS.map((K, kind) => ({ K, kind })).sort((a, b) => a.K.tier - b.K.tier || BIOME_BY_ID[a.K.b].i - BIOME_BY_ID[b.K.b].i);
for (const { K, kind } of ORDER) {
    const t = K.tier, B = BIOME_BY_ID[K.b], f = { spd: 1, turn: 1, climb: 1, ...K.fly };
    for (const i of K.colors.slice(0, PER_TIER[t])) {
        const [c, en, es] = B.colors[i], n = DUCKS.length, h = hash(n + 1), [s0, s1] = K.size;
        const other = B.colors[(i + 3) % B.colors.length][0], big = s1 > s0 ? h - 0.5 : 0; // (de -0,5 el más pequeño a 0,5 el más grande)
        DUCKS.push({
            id: `d${n}`, n, tier: t, rarity: RARITY[t], kind, biome: B.i, parts: K.parts, acc: K.acc ?? mix(other, 0xffffff, 0.2),
            speed: r2(RARITY[t].speed * B.fly.spd * f.spd * (1 + big * 0.14)),
            turn: r2(B.fly.turn * f.turn * (1 - big * 0.3)),
            climb: r2(B.fly.climb * f.climb),
            name: L(`${en} ${K.en}`, `${K.es} ${es}`),
            body: c,
            head: t === 0 ? mix(c, 0xffffff, 0.15) : t === 1 ? mix(c, other, 0.5) : mix(other, c, 0.3),
            wing: t === 2 ? mix(other, 0xffffff, 0.25) : mix(c, 0x2a1a0e, t === 0 ? 0.25 : 0.35),
            beak: c === 0xf08a1e || c === 0xffd23f || c === 0xffe04a || c === 0xe8b020 ? 0xd86a10 : 0xf0a020,
            size: Math.round((s0 + (s1 - s0) * h) * 100) / 100,
            glow: t === 3,
        });
    }
}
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
// force: la rareza que tiene que salir (la suerte garantizada); only(d): solo de entre esos (los de
// un bioma: los de la isla en la que se está)
export function rollDuck(ok = () => true, rnd = Math.random, has = null, force = null, only = null) {
    let t = force;
    if (t == null || !ok(t)) {
        const tiers = RARITY.map((r, k) => k).filter(ok);
        if (!tiers.length) return null;
        let x = rnd() * tiers.reduce((s, k) => s + RARITY[k].w, 0);
        t = tiers[0];
        for (const k of tiers) if ((x -= RARITY[k].w) <= 0) { t = k; break; }
    }
    let list = only ? TIER_DUCKS[t].filter(only) : TIER_DUCKS[t];
    if (!list.length) return null;
    if (has && rnd() < NEW[t]) {
        const miss = list.filter((d) => !has(d.id));
        if (miss.length) list = miss;
    }
    return list[Math.floor(rnd() * list.length)];
}

// Los 14 circuitos de aros (10 por el valle y 4 entre las islas flotantes): cada uno en su sitio del valle (at: [u, v] del boceto, de 0 a 150), a
// su altura sobre el suelo (h), con su forma (shape), su número de aros (n) y su tamaño (r).
// Cada uno tiene su color; empieza al cruzar su aro de salida (brillante, justo antes del
// primer aro y de cara a él) por el lado bueno.
export const CIRCUITS = [
    { id: 'c0', name: L('LAKE LOOP', 'VUELTA AL LAGO'), at: [74, 40], h: 6, shape: 'loop', n: 8, r: 20, color: 0xff5a5a },
    { id: 'c1', name: L('BARN SLALOM', 'SLALOM DEL GRANERO'), at: [72, 92], h: 5, shape: 'slalom', n: 10, r: 9, color: 0xffa53a },
    { id: 'c2', name: L('WHEAT WAVES', 'OLAS DEL TRIGO'), at: [44, 114], h: 7, shape: 'wave', n: 10, r: 14, color: 0xffe04a },
    { id: 'c3', name: L('VILLAGE EIGHT', 'OCHO DEL PUEBLO'), at: [124, 50], h: 9, shape: 'eight', n: 12, r: 20, vs: 0.8, color: 0x7dff4a },
    { id: 'c4', name: L('RIVER RUN', 'CARRERA DEL RÍO'), at: [112, 104], h: 4, shape: 'river', n: 12, r: 0, color: 0x3ae8c8 },
    { id: 'c5', name: L('PEAK SPIRAL', 'ESPIRAL DEL PICO'), at: [40, 12], h: 12, shape: 'spiral', n: 12, r: 12, color: 0x4ab8ff },
    { id: 'c6', name: L('MEADOW ZIGZAG', 'ZIGZAG DEL PRADO'), at: [24, 68], h: 5, shape: 'zigzag', n: 10, r: 10, color: 0x8a6aff },
    { id: 'c7', name: L('GOAT STAR', 'ESTRELLA DE LAS CABRAS'), at: [16, 138], h: 8, shape: 'star', n: 10, r: 14, color: 0xff6ae0 },
    { id: 'c8', name: L('WATERFALL DIVE', 'PICADO DE LA CASCADA'), at: [77, 8], h: 4, shape: 'dive', n: 9, r: 0, color: 0xf6f3ea },
    { id: 'c9', name: L('GRAND TOUR', 'GRAN VUELTA'), at: [90, 100], h: 10, shape: 'tour', n: 14, r: 0, color: 0xffd23f },
    // Entre las islas flotantes (wild: solo con las Tierras Salvajes abiertas). pts: [u, v, altura
    // extra] del boceto; h, alto: van por encima de todo lo de las islas
    { id: 'c10', name: L('ISLAND HOP', 'SALTO DE ISLAS'), at: [150, 110], h: 24, shape: 'path', wild: true, color: 0xff8a3a,
        pts: [[150, 110, 0], [180, 112, 2], [205, 115, 4], [232, 112, 6], [256, 95, 8], [258, 68, 8], [240, 48, 6], [215, 52, 4], [200, 72, 2], [205, 105, 0], [200, 150, 0], [195, 185, 0], [200, 210, 2], [218, 222, 4]] },
    { id: 'c11', name: L('THE CROWN', 'LA CORONA'), at: [-50, -30], h: 50, shape: 'path', wild: true, color: 0x9fe4ff,
        pts: [[-50, -30, 0], [-62, -55, 2], [-45, -78, 4], [-5, -92, 2], [35, -104, 0], [75, -112, -2], [112, -102, 0], [150, -84, 2], [188, -72, 4], [214, -56, 2], [232, -32, 0], [240, -5, -4]] },
    { id: 'c12', name: L('VOLCANO SPIRAL', 'ESPIRAL DEL VOLCÁN'), at: [224.6, 78.5], h: 22, shape: 'path', wild: true, color: 0xff4a2e,
        pts: Array.from({ length: 12 }, (_, k) => [224.6 + Math.cos(2.6 + k * 0.85) * 35, 78.5 + Math.sin(2.6 + k * 0.85) * 35, k * 3]) },
    { id: 'c13', name: L('ARCHIPELAGO TOUR', 'VUELTA AL ARCHIPIÉLAGO'), at: [75, -58], h: 46, shape: 'path', wild: true, color: 0xc890ff,
        pts: Array.from({ length: 16 }, (_, k) => [75 + Math.cos(-1.57 + k * 0.4) * 125, 67 + Math.sin(-1.57 + k * 0.4) * 125, (k % 3) * 2]) },
].map((c, i) => ({ ...c, i, n: c.pts ? c.pts.length : c.n }));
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
const RIVER_RUN = [[100, 54], [103, 63], [103, 72], [99, 82], [106, 92], [114, 100], [124, 106], [132, 112], [128, 122], [122, 132], [128, 146], [136, 158]];
const DIVE = [[77, 4, 22], [77, 10, 18], [76, 16, 14], [76, 22, 10], [75, 28, 6], [75, 34, 2], [72, 40, 1], [68, 46, 1], [62, 52, 3]];
const TOUR = [[90, 100], [72, 86], [60, 62], [74, 40], [98, 36], [124, 50], [138, 74], [140, 104], [122, 128], [98, 140], [70, 140], [44, 118], [34, 96], [60, 96]];
const SPREAD = 1.35, SPREAD_SKIP = ['path', 'river', 'dive', 'tour']; // (las islas, el río, la cascada y la gran vuelta ya van separados o siguen su sitio)
export function circuitPath(c) {
    const [u0, v0] = c.at, n = c.n, out = [];
    for (let k = 0; k < n; k++) {
        const f = k / n, a = f * Math.PI * 2;
        switch (c.shape) {
            case 'loop': out.push([u0 + Math.cos(a) * c.r * 1.3, v0 + Math.sin(a) * c.r * 0.7, 0]); break;
            case 'slalom': out.push([u0 + (k % 2 ? 1 : -1) * c.r * 0.6, v0 - 30 + k * 6, 0]); break;
            case 'wave': out.push([u0 - 28 + k * 6, v0 + Math.sin(a) * c.r * 0.5, Math.sin(a * 2) * 4 + 4]); break;
            case 'eight': { const b = a + Math.PI / n; out.push([u0 + Math.sin(b) * c.r, v0 + Math.sin(b * 2) * c.r * c.vs, 0]); break; } // (medio paso: ningún aro repetido en el cruce)
            case 'path': out.push(c.pts[k]); break;
            case 'spiral': out.push([u0 + Math.cos(a * 1.5) * c.r, v0 + 10 + Math.sin(a * 1.5) * c.r * 0.7, k * 2.2]); break;
            case 'zigzag': out.push([u0 + (k % 2 ? 10 : -10), v0 - 30 + k * 7, (k % 3) * 2]); break;
            case 'star': { const r = k % 2 ? c.r * 0.7 : c.r; out.push([u0 + 12 + Math.cos(a) * r, v0 - 4 + Math.sin(a) * r, 0]); break; }
            case 'river': out.push([...RIVER_RUN[k], 0]); break;
            case 'dive': out.push(DIVE[k]); break;
            default: out.push([...TOUR[k], (k % 4) * 2]); break;
        }
    }
    // Las formas del valle, más abiertas (SPREAD) alrededor de su centro: aros más separados
    if (!SPREAD_SKIP.includes(c.shape)) {
        const cu = out.reduce((s, p) => s + p[0], 0) / n, cv = out.reduce((s, p) => s + p[1], 0) / n;
        for (const p of out) { p[0] = cu + (p[0] - cu) * SPREAD; p[1] = cv + (p[1] - cv) * SPREAD; }
    }
    return out;
}
