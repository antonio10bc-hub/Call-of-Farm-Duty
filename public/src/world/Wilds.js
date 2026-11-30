import * as THREE from 'three';
import { VoxelModel } from '../render/VoxelModel.js';
import { box, toon } from '../render/materials.js';
import { L } from '../core/I18n.js';
import { toUV, toXZ, quant, STEP, hash, sm, G, GN, cellX, cellZ, cellIndex, VW, VH } from './valley.js';
import { buildIslandProps } from './wildProps.js';

// Las Tierras Salvajes: islas flotantes alrededor del valle (que es otra isla, en su mar de nubes),
// cada una con su bioma. Se abren con el prado de los patos; hasta entonces no existen: ni se
// calculan ni se dibujan. Se trabaja como el valle: en el boceto de pantalla (u, v) para dónde va
// cada isla y en celdas de 2 m del mundo (alineadas con las del valle) para su suelo, de columnas
// de cubos a escalones.
//
// Cada isla: su tierra arriba (el relieve de su bioma), un acantilado de tierra y roca a estratos
// en el borde y, por debajo, una panza de roca que cuelga, más honda en medio. El agua y la lava
// que llegan al borde caen en cascada al mar de nubes.
//
// Al abrirse, el valle también es una isla flotante: el mar de nubes baja (SEA_Y) y el valle recibe
// su acantilado a estratos, su panza colgando y sus cascadas, como las demás.
export const SEA_Y = -70; // (el mar de nubes, con las islas abiertas; antes, a ras del valle)
const SINK = -120; // (de dónde suben las islas en la revelación: bajo el mar de nubes)
const FALL_TO = -48; // (hasta dónde caen las cascadas: se deshacen antes del mar)

// La regla de la cámara: mira desde delante, así que las islas de detrás flotan más altas y las
// de delante, más bajas (no tapan el valle).

// Las islas: su centro (en el boceto), su radio, a qué altura flota su suelo (E) y su nombre.
// duck: el bioma de los patos que viven en ella (en content/ducks.js)
export const WILD_BIOMES = [
    { id: 'glacier', name: L('GLACIER', 'GLACIAR'), at: [97, -118], R: 52, E: 22, duck: 'snow' },
    { id: 'peaks', name: L('PEAKS & CANYONS', 'PICOS Y CAÑONES'), at: [272, -64], R: 42, E: 18, duck: 'peaks' },
    { id: 'volcano', name: L('THE VOLCANO', 'EL VOLCÁN'), at: [292, 102], R: 46, E: 10, duck: 'lava' },
    { id: 'desert', name: L('DESERT', 'DESIERTO'), at: [262, 264], R: 40, E: 6, duck: 'desert' },
    { id: 'coast', name: L('TROPICAL ISLAND', 'ISLA TROPICAL'), at: [97, 288], R: 44, E: 5, duck: 'beach' },
    { id: 'swamp', name: L('SWAMP', 'EL PANTANO'), at: [-70, 262], R: 38, E: 6, duck: 'swamp' },
    { id: 'jungle', name: L('JUNGLE', 'LA SELVA'), at: [-98, 100], R: 46, E: 12, duck: 'jungle' },
    { id: 'shrooms', name: L('MUSHROOM WOODS', 'BOSQUE DE SETAS'), at: [-72, -68], R: 40, E: 16, duck: 'flowers' },
].map((b, i) => ({ ...b, i }));

// Lo que abarca todo (el valle y las islas), en el boceto: para la cámara
export const WORLD_UV = WILD_BIOMES.reduce((o, I) => ({ u0: Math.min(o.u0, I.at[0] - I.R * 1.15), u1: Math.max(o.u1, I.at[0] + I.R * 1.15), v0: Math.min(o.v0, I.at[1] - I.R * 1.15), v1: Math.max(o.v1, I.at[1] + I.R * 1.15) }), { u0: -16, u1: 211, v0: -34, v1: 209 });

// ---------- Ruido (como el del valle) ----------
function vn(x, y, s) {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const a = hash(i, j, s), b = hash(i + 1, j, s), c = hash(i, j + 1, s), d = hash(i + 1, j + 1, s);
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
export const fbm = (x, y, s, o = 3) => {
    let t = 0, a = 0.5, f = 1;
    for (let k = 0; k < o; k++) { t += a * vn(x * f, y * f, s + k * 17); a *= 0.5; f *= 2; }
    return t / 0.875;
};
const ridge = (x, y, s) => 1 - Math.abs(fbm(x, y, s) * 2 - 1);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const mixHex = (a, b, k) => {
    const c = (s) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
    return (c(16) << 16) | (c(8) << 8) | c(0);
};
const segD = (u, v, [au, av], [bu, bv]) => {
    const du = bu - au, dv = bv - av, t = clamp(((u - au) * du + (v - av) * dv) / (du * du + dv * dv), 0, 1);
    return Math.hypot(u - au - du * t, v - av - dv * t);
};
const pathD = (u, v, pts) => { let d = 1e9; for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, segD(u, v, pts[i], pts[i + 1])); return d; };

// El borde de una isla (irregular): su radio en la dirección a
export const edgeR = (I, a) => I.R * (0.74 + 0.4 * fbm(Math.cos(a) * 1.6 + I.i * 9, Math.sin(a) * 1.6, 31 + I.i));

// ---------- El relieve de cada isla, en sus medidas (lu, lv: desde su centro; e: lo que se mete
// desde el borde). Los ríos (en esas medidas) salen por el borde: ahí, la cascada ----------
export const SPOTS = {
    glacier: { lake: [-12, 6, 15, 8] },
    peaks: { canyon: [[-50, 8], [-14, -2], [6, 10], [50, 0]] },
    volcano: { crater: 6, top: 40, lava: [2.4, 3.3, 4.4] },
    desert: { oasis: [10, 8, 7], buttes: [[-14, -10, 7, 12], [16, -16, 5, 9]] },
    coast: { lagoon: [6, -4, 12] },
    swamp: {},
    jungle: { plateau: [-14, -10, 16, 14], river: [[-14, -10], [-2, 6], [14, 14], [40, 30]] },
    shrooms: {},
};
function shape(id, lu, lv, e, u, v) {
    const n = fbm(u * 0.05, v * 0.05, 5), n2 = fbm(u * 0.11, v * 0.11, 9), S = SPOTS[id], rim = sm(0, 6, e);
    switch (id) {
        case 'glacier': {
            let h = 3 + ridge(u * 0.05, v * 0.05, 3) * 20 * sm(4, 26, e) + n2 * 2;
            const [cu, cv, ru, rv] = S.lake, q = Math.hypot((lu - cu) / ru, (lv - cv) / rv);
            if (q < 1.5) h = Math.min(h, 2.4 + sm(1, 1.5, q) * (h - 2.4));
            return { h, ice: q < 1 };
        }
        case 'peaks': {
            const q = 2 + n * 18 + ridge(u * 0.08, v * 0.08, 4) * 10 * sm(3, 22, e);
            let h = Math.floor(q / 3.6) * 3.6; // (mesetas a escalones)
            const c = pathD(lu, lv, S.canyon);
            if (c < 9) h = Math.min(h, 1.2 + sm(2.5, 9, c) * (h - 1.2));
            return { h, water: c < 2.5 ? 0.6 : null };
        }
        case 'volcano': {
            const r = Math.hypot(lu, lv * 1.1), a = Math.atan2(lv, lu), R = 40;
            let h = 1.5 + n * 3;
            if (r < R) h = Math.max(h, S.top * Math.pow(1 - r / R, 1.2) + n2 * 1.5);
            if (r < S.crater) return { h: S.top * Math.pow(1 - S.crater / R, 1.2) - 4, lava: true };
            const river = S.lava.some((ra) => Math.abs(Math.atan2(Math.sin(a - ra), Math.cos(a - ra))) * r < 1.3 + r * 0.02);
            return river ? { h: h - 0.8, lava: true } : { h };
        }
        case 'desert': {
            let h = 1 + (Math.sin(u * 0.16 + Math.sin(v * 0.06) * 2) * 0.5 + 0.5) * 3 * n + n2 * 0.8;
            for (const [bu, bv, br, bh] of S.buttes) if (Math.hypot(lu - bu, lv - bv) < br + fbm(u * 0.25, v * 0.25, 2) * 2.5) h = bh;
            const [ou, ov, or] = S.oasis, o = Math.hypot(lu - ou, lv - ov);
            if (o < or + 3) h = Math.min(h, 0.6);
            return { h, water: o < or ? 0.4 : null };
        }
        case 'coast': {
            // (isla tropical: arena en el borde, lomas verdes dentro y una laguna turquesa)
            let h = 0.6 + sm(4, 16, e) * (2 + n * 5);
            const [cu, cv, cr] = S.lagoon, q = Math.hypot(lu - cu, lv - cv);
            if (q < cr + 3) h = Math.min(h, 0.6);
            return { h, water: q < cr ? 0.2 : null, sand: e < 7 || q < cr + 3 };
        }
        case 'swamp': {
            const pool = fbm(u * 0.09, v * 0.09, 21) < 0.42 && e > 3;
            return { h: pool ? 0.2 : 0.6 + n2 * 1.2, water: pool ? 0.2 : null };
        }
        case 'jungle': {
            let h = 1.5 + n * 8 * rim + n2 * 1.5;
            const [pu, pv, pr, ph] = S.plateau, p = Math.hypot(lu - pu, lv - pv);
            if (p < pr) h = Math.max(h, ph - sm(pr * 0.6, pr, p) * 7);
            const rd = pathD(lu, lv, S.river);
            if (rd < 6 && p > pr * 0.5) h = Math.min(h, 0.8 + sm(2, 6, rd) * (h - 0.8));
            return { h, water: rd < 2.2 && p > pr * 0.55 ? 0.4 : rd < 2.2 ? ph - 0.6 : null };
        }
        default: // (el bosque de setas: lomas suaves)
            return { h: 1.5 + n * 6 * rim + n2 };
    }
}

// El color de lo de arriba: su bioma, su altura, su pendiente y si es agua, hielo o lava
const pick = (arr, x, z, s = 7) => arr[Math.floor(hash(Math.floor(x), Math.floor(z), s) * arr.length)];
function colorOf(id, s, h, slope, x, z) {
    if (s.lava) return hash(Math.floor(x), Math.floor(z), 3) < 0.3 ? 0xffd23f : pick([0xf08a1e, 0xffa02e, 0xe8602e], x, z);
    if (s.ice) return pick([0xcfeaf8, 0xdff2fc, 0xbfe2f4], x, z);
    if (s.water != null) {
        if (id === 'swamp') return pick([0x4a7a5a, 0x527e5a], x, z);
        if (id === 'coast' || id === 'desert') return pick([0x2ec4d0, 0x3ad0d8, 0x4ad8e0], x, z);
        return pick([0x3a8ad0, 0x4a9ad8], x, z);
    }
    const steep = slope > 2.2;
    switch (id) {
        case 'glacier': return steep ? pick([0x8a96a8, 0x9aa6b8], x, z) : pick([0xf2f5fa, 0xe4ebf4, 0xffffff, 0xd6e0ee], x, z);
        case 'peaks': {
            if (h > 22) return pick([0xf2f5fa, 0xe4ebf4], x, z);
            const band = [0xc87a4a, 0xb8643a, 0xd89a5a, 0xa85a34][Math.floor(h / 3.6) % 4]; // (estratos del cañón)
            return steep ? band : pick([0x9ab85a, 0x8aa84a, band], x, z);
        }
        case 'volcano': {
            const k = h / SPOTS.volcano.top;
            return k > 0.75 ? pick([0x8a8286, 0x9a9296], x, z) : k > 0.45 ? pick([0x6a6266, 0x766e72], x, z) : k > 0.2 ? pick([0x4a4044, 0x544a4c], x, z) : pick([0x3a3034, 0x2e282c, 0x463a3a], x, z);
        }
        case 'desert': return h > 5 ? pick([0xc0643a, 0xb05a34, 0xd07a48], x, z) : pick([0xe8c47e, 0xdeb46c, 0xf0d292], x, z);
        case 'coast': return s.sand ? pick([0xf4e2b0, 0xecd69c, 0xf8eccc], x, z) : pick([0x6ac44a, 0x5ab43e, 0x7ad458], x, z);
        case 'swamp': return pick([0x4a6a3a, 0x3e5e34, 0x56763e, 0x5a6a34], x, z);
        case 'jungle': return steep ? pick([0x6a5a3a, 0x7a6a44], x, z) : pick([0x2e8a3a, 0x3a9a40, 0x247a32, 0x44a448], x, z);
        default: return steep ? pick([0x7a6a4a, 0x8a7a54], x, z) : pick([0x8ab84a, 0xd8a040, 0x9ac85a, 0xc8803a, 0x7aa83e], x, z); // (setas: hierba otoñal)
    }
}
// El acantilado y la panza de cada isla: tierra arriba y roca a estratos
const CLIFF = {
    glacier: { soil: 0xd6e0ee, rock: [0x8a96a8, 0x9aa6b8, 0x7a8698] },
    peaks: { soil: 0x9a6a3a, rock: [0xc87a4a, 0xa85a34, 0xd89a5a] },
    volcano: { soil: 0x2e282c, rock: [0x3a3034, 0x4a4044, 0x2a2226] },
    desert: { soil: 0xd8b070, rock: [0xc0643a, 0xd07a48, 0xb05a34] },
    coast: { soil: 0xe8d090, rock: [0x9a948a, 0x8a857c, 0xa8a398] },
    swamp: { soil: 0x4a3a24, rock: [0x5a5a48, 0x4a4a3a, 0x6a6a54] },
    jungle: { soil: 0x6a4524, rock: [0x7a6a54, 0x6a5a44, 0x8a7a64] },
    shrooms: { soil: 0x7a4f2a, rock: [0x8a7a6a, 0x7a6a5a, 0x9a8a7a] },
};

// Lo que cuelga de la panza de cada isla: raíces (o carámbanos, lianas...) por el borde y
// estalactitas (o goterones de lava, cristales...) por debajo
const UNDER = {
    glacier: { root: 0xcfeaf8, drip: [0xbfe2f4, 0xdff2fc, 0x9fd4ff] },
    peaks: { root: 0x6a4524, drip: [0xc87a4a, 0xa85a34, 0xd89a5a] },
    volcano: { root: 0x2a2226, drip: [0x3a3034, 0xe8602e, 0xff9a2e] },
    desert: { root: 0x8a5a34, drip: [0xc0643a, 0xd07a48, 0xb05a34] },
    coast: { root: 0x6a4524, drip: [0x9a948a, 0x8a857c, 0xa8a398] },
    swamp: { root: 0x4a6a2a, drip: [0x5a5a48, 0x4a4a3a, 0x6a8a3a] },
    jungle: { root: 0x3a8a3a, drip: [0x7a6a54, 0x6a5a44, 0x2e8a3a] },
    shrooms: { root: 0x6a4524, drip: [0x8a7a6a, 0xc890ff, 0x9a5ae8] },
    valley: { root: 0x6a4524, drip: [0x8a7a6a, 0x7a6a5a, 0x9a8a7a] },
};
// (cuelga del punto (x, bot, z) de la celda k: raíz si es borde, estalactita si no; o nada)
function hanging(L, k, x, z, bot, edge, U) {
    const h = hash(k, 7, 91);
    if (edge && h < 0.18) {
        const len = 1.5 + hash(k, 8, 91) * 4.5;
        L.push([x, bot - len / 2, z, len, U.root, 0.22]);
        if (hash(k, 9, 91) < 0.5) L.push([x + 0.3, bot - len * 0.35, z - 0.2, len * 0.6, U.root, 0.16]);
    } else if (!edge && h < 0.06) {
        let y = bot;
        for (const [w, hh] of [[1.5, 1.6], [0.95, 1.6], [0.45, 1.3 + hash(k, 10, 91) * 2]]) {
            L.push([x, y - hh / 2, z, hh, U.drip[Math.floor(hash(k, 11, 91) * 3)], w]);
            y -= hh;
        }
    }
}

// ---------- La rejilla (celdas de 2 m, alineadas con las del valle) ----------
export const WC = 2, WX0 = -340, WN = 340;
const N = WN * WN;
export const wCell = (x, z) => {
    const i = Math.floor((x - WX0) / WC), j = Math.floor((z - WX0) / WC);
    return i < 0 || j < 0 || i >= WN || j >= WN ? -1 : j * WN + i;
};
export const wX = (k) => WX0 + (k % WN) * WC + 1, wZ = (k) => WX0 + Math.floor(k / WN) * WC + 1;

// Todas las islas: lo alto de su suelo (top), el agua (su nivel), la isla (isl), el color de arriba,
// lo bajo de su panza (bot) y si es lava. Se calcula una vez, al abrirse
let DATA = null;
export function wildsData() {
    if (DATA) return DATA;
    const top = new Float32Array(N).fill(NaN), water = new Float32Array(N).fill(NaN), isl = new Int8Array(N).fill(-1);
    const col = new Uint32Array(N), bot = new Float32Array(N), lava = new Uint8Array(N), state = [];
    for (let k = 0; k < N; k++) {
        const x = wX(k), z = wZ(k), [u, v] = toUV(x, z);
        let I = null, r = 0, a = 0;
        for (const B of WILD_BIOMES) {
            const du = u - B.at[0], dv = v - B.at[1], rr = Math.hypot(du, dv);
            if (rr < B.R * 1.15) { a = Math.atan2(dv, du); if (rr < edgeR(B, a)) { I = B; r = rr; break; } }
        }
        if (!I) continue;
        const Re = edgeR(I, a), e = Re - r, lu = u - I.at[0], lv = v - I.at[1];
        const s = shape(I.id, lu, lv, e, u, v);
        isl[k] = I.i;
        top[k] = quant(I.E + Math.max(0, s.h));
        if (s.water != null) { water[k] = quant(I.E + s.water); top[k] = water[k] - STEP; }
        if (s.lava) lava[k] = 1;
        // (la panza: un acantilado en el borde y, hacia dentro, cada vez más honda, con picos)
        const t = r / Re, hang = 6.5 + fbm(u * 0.2, v * 0.2, 13) * 3 + I.R * 0.55 * Math.pow(1 - t, 0.8) + fbm(u * 0.3, v * 0.3, 17) * 8 * (1 - t);
        bot[k] = quant(I.E - hang);
        state[k] = s;
    }
    for (let k = 0; k < N; k++) {
        if (isl[k] < 0) continue;
        const i = k % WN;
        let slope = 0;
        for (const q of [i > 0 ? k - 1 : -1, i < WN - 1 ? k + 1 : -1, k - WN, k + WN]) if (q >= 0 && q < N && isl[q] >= 0) slope = Math.max(slope, Math.abs(top[q] - top[k]));
        const c = colorOf(WILD_BIOMES[isl[k]].id, state[k], top[k] - WILD_BIOMES[isl[k]].E, slope, wX(k), wZ(k));
        // (bandas de altura cada 2,4 m, algo más claras: el relieve se lee desde arriba)
        col[k] = Number.isNaN(water[k]) && !lava[k] && Math.floor(top[k] / 2.4) % 2 ? mixHex(c, 0xffffff, 0.07) : c;
    }
    DATA = { top, water, isl, col, bot, lava };
    return DATA;
}

// La altura del suelo en un punto de las islas (o null: no es de ninguna)
export function wildGround(x, z) {
    const D = wildsData(), k = wCell(x, z);
    if (k < 0 || D.isl[k] < 0) return null;
    return Number.isNaN(D.water[k]) ? D.top[k] : D.water[k];
}
// La isla en un punto (índice en WILD_BIOMES, o -1)
export function wildAt(x, z) {
    const D = wildsData(), k = wCell(x, z);
    return k < 0 ? -1 : D.isl[k];
}
// Se puede pisar: suelo de una isla, sin agua ni lava
export function wildLand(x, z) {
    const D = wildsData(), k = wCell(x, z);
    return k >= 0 && D.isl[k] >= 0 && Number.isNaN(D.water[k]) && !D.lava[k];
}

// ---------- El dibujo ----------
// Las columnas, en un solo InstancedMesh: arriba, una losa del color del suelo (o el agua); debajo,
// la tierra y la roca (en el borde, a estratos de 1,8 m; dentro, de una pieza: no se ve). Las
// cascadas: donde el agua o la lava llegan al borde, una cortina que cae al mar de nubes
export class Wilds extends VoxelModel {
    constructor(parent) {
        super(0x2a1a0e);
        this.root.visible = false;
        parent.add(this.root);
        this.built = false;
    }

    build() {
        if (this.built) return;
        this.built = true;
        const D = wildsData(), { top, water, isl, col, bot, lava } = D, falls = [];
        const cols = WILD_BIOMES.map(() => []);
        const surf = (k) => (Number.isNaN(water[k]) ? top[k] : water[k]);
        const out = (q) => q < 0 || q >= N || isl[q] < 0;
        for (let k = 0; k < N; k++) {
            if (isl[k] < 0) continue;
            const i = k % WN, x = wX(k), z = wZ(k), I = WILD_BIOMES[isl[k]], C = CLIFF[I.id], L = cols[I.i];
            const nb = [i > 0 ? k - 1 : -1, i < WN - 1 ? k + 1 : -1, k - WN, k + WN];
            const edge = nb.some(out);
            // (la losa de arriba; el agua, con su fondo justo debajo)
            const s = surf(k);
            L.push([x, s - STEP / 2, z, STEP, col[k]]);
            hanging(L, k, x, z, bot[k], edge, UNDER[I.id]);
            // (lo de debajo: hasta lo bajo de al lado, o hasta su panza si es borde o la panza asoma)
            let low = s - STEP;
            for (const q of nb) low = Math.min(low, out(q) ? bot[k] : Math.max(bot[k], surf(q) - STEP));
            if (low >= s - STEP) continue;
            const soil = Math.max(low, s - STEP - 1.2);
            L.push([x, (s - STEP + soil) / 2, z, s - STEP - soil, C.soil]);
            if (soil <= low) continue;
            if (!edge) { L.push([x, (soil + low) / 2, z, soil - low, C.rock[0]]); continue; }
            // (el borde: estratos de 1,8 m)
            for (let y = soil, b = 0; y > low; y -= 1.8, b++) {
                const y1 = Math.max(low, y - 1.8);
                L.push([x, (y + y1) / 2, z, y - y1, C.rock[(b + Math.floor(I.E)) % 3]]);
            }
            // (la cascada: el agua o la lava que llega al borde)
            if (!Number.isNaN(water[k]) || lava[k]) for (const q of nb) if (out(q)) falls.push({ x, z, y: s, dx: (wX(q) - x) / 2, dz: (wZ(q) - z) / 2, lava: !!lava[k], isl: I.i });
        }
        // Cada isla, en su grupo (para que suba sola en la cinemática): su suelo y su decorado
        const mat = this.own(toon(0xffffff)), o = new THREE.Object3D(), c = new THREE.Color();
        this.count = 0;
        this.isles = cols.map((list) => {
            const g = new THREE.Group(), mesh = new THREE.InstancedMesh(box(1, 1, 1), mat, list.length);
            list.forEach(([x, y, z, h, cc, w = WC], i) => {
                o.position.set(x, y, z);
                o.scale.set(w, h, w);
                o.updateMatrix();
                mesh.setMatrixAt(i, o.matrix);
                mesh.setColorAt(i, c.setHex(cc));
            });
            mesh.frustumCulled = false;
            g.add(mesh);
            this.root.add(g);
            this.count += list.length;
            return g;
        });
        this.weather = new THREE.Group();
        this.root.add(this.weather);
        this.buildValley(falls);
        this.buildStones();
        this.buildFalls(falls);
        this.props = buildIslandProps(this, D, this.isles, this.weather);
        this.buildCover();
    }

    // ---------- El valle, isla flotante ----------
    // Su acantilado: en cada celda del borde, una funda de estratos un pelo más ancha que su columna
    // (tapa su lado de siempre) desde justo bajo su suelo hasta su panza; dentro, la panza de roca,
    // más honda en medio (con picos). Sus cascadas: donde el río llega al borde
    buildValley(falls) {
        const g = (this.valley = new THREE.Group()), list = [], inside = (k) => k >= 0 && k < GN * GN && G.inside[k] === 1;
        const cu = VW / 2, cv = VH / 2 - 10, hw = VW / 2 + 16, hh = VH / 2 + 34;
        const STRATA = [0x8a7a6a, 0x7a6a5a, 0x9a8a7a], SOIL = 0x7a4f2a;
        for (let k = 0; k < GN * GN; k++) {
            if (!inside(k)) continue;
            const i = k % GN, x = cellX(k), z = cellZ(k), [u, v] = toUV(x, z);
            const nb = [i > 0 ? k - 1 : -1, i < GN - 1 ? k + 1 : -1, k - GN, k + GN], edge = nb.some((q) => !inside(q));
            const t = Math.min(1, Math.pow(Math.abs(u - cu) / hw, 4) + Math.pow(Math.abs(v - cv) / hh, 4)) ** 0.25;
            const bot = quant(-(7 + fbm(u * 0.2, v * 0.2, 13) * 3 + 58 * Math.pow(1 - t, 0.7) + fbm(u * 0.3, v * 0.3, 17) * 10 * (1 - t)));
            const top = G.water[k] ? G.h[k] + 0.3 : G.h[k];
            const hang = [];
            hanging(hang, k, x, z, bot, edge, UNDER.valley);
            for (const [hx, hy, hz, hh, hc, hw] of hang) list.push([hx, hy, hz, hw, hh, hc]);
            if (!edge) { list.push([x, (-0.9 + bot) / 2, z, 2, -0.9 - bot, STRATA[0]]); continue; }
            const y0 = top - 0.5, soil = y0 - 1.2;
            list.push([x, (y0 + soil) / 2, z, 2.06, y0 - soil, SOIL]);
            for (let y = soil, b = 0; y > bot; y -= 1.8, b++) {
                const y1 = Math.max(bot, y - 1.8);
                list.push([x, (y + y1) / 2, z, 2.06, y - y1, STRATA[b % 3]]);
            }
            if (G.water[k]) for (const q of nb) if (q >= 0 && q < GN * GN && !inside(q)) falls.push({ x, z, y: top, dx: (cellX(q) - x) / 2, dz: (cellZ(q) - z) / 2, lava: false, isl: -1 });
        }
        const m = new THREE.InstancedMesh(box(1, 1, 1), this.own(toon(0xffffff)), list.length), o = new THREE.Object3D(), c = new THREE.Color();
        list.forEach(([x, y, z, w, h, cc], i) => {
            o.position.set(x, y, z); o.scale.set(w, h, w); o.updateMatrix();
            m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setHex(cc));
        });
        m.frustumCulled = false;
        g.add(m);
        this.root.add(g);
    }

    // ---------- Las piedras flotantes: del borde del valle a cada isla ----------
    // Islotes diminutos en fila (hierba arriba, tierra y roca en punta debajo), del color del valle al
    // de la isla, que hacen un arco y se mecen: el archipiélago se lee unido
    buildStones() {
        const g = (this.stonesG = new THREE.Group()), VB = { u0: -14, u1: VW + 14, v0: -32, v1: VH + 12 };
        const TOP = { glacier: 0xf2f5fa, peaks: 0x9ab85a, volcano: 0x463a3a, desert: 0xe8c47e, coast: 0xf4e2b0, swamp: 0x4a6a3a, jungle: 0x2e8a3a, shrooms: 0xd8a040 };
        const VALLEY_TOP = 0x6cc04a, cl = (x, a, b) => Math.max(a, Math.min(b, x));
        this.stones = [];
        for (const I of WILD_BIOMES) {
            const pv = [cl(I.at[0], VB.u0, VB.u1), cl(I.at[1], VB.v0, VB.v1)];
            const a = Math.atan2(pv[1] - I.at[1], pv[0] - I.at[0]), r = edgeR(I, a) * 0.96, pi = [I.at[0] + Math.cos(a) * r, I.at[1] + Math.sin(a) * r];
            const [vx, vz] = toXZ(pv[0], pv[1]), kv = cellIndex(vx, vz), hv = kv >= 0 && G.inside[kv] ? G.h[kv] : 0;
            const d = Math.hypot(pi[0] - pv[0], pi[1] - pv[1]), n = Math.max(2, Math.floor(d / 9));
            for (let j = 0; j < n; j++) {
                const t = (j + 0.5) / n, u = pv[0] + (pi[0] - pv[0]) * t + (hash(I.i, j, 71) - 0.5) * 4, v = pv[1] + (pi[1] - pv[1]) * t + (hash(I.i, j, 72) - 0.5) * 4;
                const [x, z] = toXZ(u, v), y = hv + (I.E - hv) * t + Math.sin(t * Math.PI) * 3 - 0.5, w = 2.6 + hash(I.i, j, 73) * 1.6;
                const sg = new THREE.Group();
                sg.position.set(x, y, z);
                sg.rotation.y = hash(I.i, j, 74) * 6;
                const top = mixHex(VALLEY_TOP, TOP[I.id], t), C = CLIFF[I.id];
                this.part(sg, w, 0.5, w * 0.9, top, 0, 0, 0);
                this.part(sg, w * 0.9, 0.8, w * 0.8, C.soil, 0, -0.65, 0);
                this.part(sg, w * 0.6, 1, w * 0.55, C.rock[0], 0.1, -1.55, 0);
                this.part(sg, w * 0.3, 1, w * 0.28, C.rock[1], -0.05, -2.5, 0.05);
                g.add(sg);
                this.stones.push({ g: sg, y, ph: hash(I.i, j, 75) * 6 });
            }
        }
        this.root.add(g);
    }

    // ---------- La revelación (la cinemática) ----------
    // El manto de nubes que tapa donde van las islas: cúmulos grandes sobre cada una (se abren
    // hacia fuera cuando su isla sube)
    buildCover() {
        const list = [];
        for (const I of WILD_BIOMES) for (let j = 0; j < 24; j++) {
            // (un manto: cúmulos anchos y planos que se solapan, más altos y claros los de en medio)
            const a = (j / 24) * 6.283 * 3 + hash(I.i, j, 41), f = Math.sqrt(hash(I.i, j, 42)), r = f * I.R * 1.05, [x, z] = toXZ(I.at[0] + Math.cos(a) * r, I.at[1] + Math.sin(a) * r);
            const w = 18 + hash(I.i, j, 43) * 14;
            list.push({ I, a, x, z, y: 1 + (1 - f) * 5 + hash(I.i, j, 44) * 2, w, c: f > 0.75 ? 0xc4d2e6 : f > 0.4 ? 0xe6eef8 : 0xffffff });
        }
        const m = new THREE.InstancedMesh(box(1, 1, 1), this.own(toon(0xffffff)), list.length), c = new THREE.Color();
        list.forEach((p, i) => m.setColorAt(i, c.setHex(p.c)));
        m.frustumCulled = false;
        m.visible = false;
        this.cover = { mesh: m, list };
        this.root.add(m);
    }

    // Empieza la revelación: las islas, hundidas bajo el mar de nubes y tapadas por el manto; sin
    // cascadas ni clima hasta que salen
    startReveal() {
        this.show(true);
        this.rise = WILD_BIOMES.map(() => -1); // (lo que lleva subido cada isla: -1, aún no empieza)
        for (const g of this.isles) { g.position.y = SINK; g.visible = false; }
        this.fallMesh.visible = this.weather.visible = this.stonesG.visible = false;
        this.cover.mesh.visible = true;
        this.layoutCover();
    }
    // Sube la isla i (en dur s)
    raise(i) { this.rise[i] = 0; this.isles[i].visible = true; }
    get revealed() { return !this.rise || this.rise.every((r) => r >= 1); }
    endReveal() {
        this.rise = null;
        for (const g of this.isles) { g.position.y = 0; g.visible = true; }
        this.fallMesh.visible = this.weather.visible = this.stonesG.visible = true;
        this.cover.mesh.visible = false;
    }
    layoutCover() {
        const { mesh, list } = this.cover, o = _o;
        list.forEach((p, i) => {
            const k = this.rise ? Math.max(0, this.rise[p.I.i]) : 1, e = k * k;
            // (se aparta hacia fuera, baja y se deshace)
            o.position.set(p.x + Math.cos(p.a) * e * 40, p.y - e * 10, p.z + Math.sin(p.a) * e * 40);
            const s = p.w * (1 - e);
            o.scale.set(s, s * 0.28, s * 0.8);
            o.rotation.set(0, p.a, 0);
            o.updateMatrix();
            mesh.setMatrixAt(i, o.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
    }

    // Las cascadas: cortinas de cubitos que caen del borde al mar de nubes (de lava, las del volcán),
    // con su espuma abajo; se mueven en update
    buildFalls(falls) {
        this.falls = falls;
        const n = falls.length * 6;
        const water = new THREE.InstancedMesh(box(1, 1, 1), this.own(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })), Math.max(1, n));
        water.frustumCulled = false;
        this.fallMesh = water;
        const c = new THREE.Color();
        falls.forEach((f, i) => { for (let j = 0; j < 6; j++) water.setColorAt(i * 6 + j, c.setHex(f.lava ? (j % 2 ? 0xffa02e : 0xff7a2e) : j % 2 ? 0xcfeaff : 0x9fd4ff)); });
        this.root.add(water);
    }

    // La subida de las islas (la lleva la cinemática, a su ritmo): cada una sube del mar de nubes
    // con un rebote al llegar
    stepRise(dt) {
        if (!this.rise) return;
        this.rise.forEach((r, i) => {
            if (r < 0 || r >= 1) return;
            const k = (this.rise[i] = Math.min(1, r + dt / 1.7)), e = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; // (sale y se pasa un poco)
            if (r < 0.62 && k >= 0.62 && this.onLand) this.onLand(i); // (ya arriba: el golpe)
            this.isles[i].position.y = SINK * (1 - e);
        });
    }

    update(dt, time, night = 0) {
        if (!this.root.visible || !this.falls) return;
        if (this.rise) {
            this.layoutCover();
            return;
        }
        const o = _o, m = this.fallMesh;
        this.falls.forEach((f, i) => {
            const len = f.y - FALL_TO;
            for (let j = 0; j < 6; j++) {
                // (cada trozo baja y vuelve a empezar arriba: la cortina corre)
                const t = (time * 0.45 + j / 6 + hash(i, j, 5) * 0.2) % 1, y = f.y - t * len;
                o.position.set(f.x + f.dx * (1 + t * 0.6), y, f.z + f.dz * (1 + t * 0.6));
                o.scale.set(1.6 - t * 0.4, len / 5, 1.6 - t * 0.4);
                o.updateMatrix();
                m.setMatrixAt(i * 6 + j, o.matrix);
            }
        });
        m.instanceMatrix.needsUpdate = true;
        for (const S of this.stones) S.g.position.y = S.y + Math.sin(time * 0.7 + S.ph) * 0.35; // (se mecen)
        if (this.props && this.props.update) this.props.update(dt, time, night);
    }

    // Dónde se baja en la isla i (al tocarla en el mapa): suelo llano cerca de su centro, sin nada
    // encima y lejos del borde
    landing(i) {
        this.landings = this.landings || [];
        if (this.landings[i]) return this.landings[i];
        const D = wildsData(), I = WILD_BIOMES[i], [cx, cz] = toXZ(I.at[0], I.at[1]), spots = this.props ? this.props.spots : [];
        let best = null, bd = 1e9;
        for (let k = 0; k < N; k++) {
            if (D.isl[k] !== i) continue;
            const x = wX(k), z = wZ(k);
            if (!wildLand(x, z)) continue;
            const d = Math.hypot(x - cx, z - cz) + Math.abs(I.at[0]) * 0;
            if (d >= bd) continue;
            const g = D.top[k];
            if ([[3, 0], [-3, 0], [0, 3], [0, -3], [6, 0], [-6, 0], [0, 6], [0, -6]].some(([a, b]) => !wildLand(x + a, z + b) || Math.abs((wildGround(x + a, z + b) ?? -99) - g) > 1.3)) continue;
            if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 3.5)) continue;
            best = { x, z, y: g }; bd = d;
        }
        return (this.landings[i] = best || { x: cx, z: cz, y: I.E });
    }

    show(on) {
        if (on) this.build();
        this.root.visible = on;
    }
}
const _o = new THREE.Object3D();
