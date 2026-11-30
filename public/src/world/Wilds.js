import * as THREE from 'three';
import { box, toon } from '../render/materials.js';
import { L } from '../core/I18n.js';
import { VW, VH, toUV, toXZ, G, cellIndex, quant, STEP, hash, sm } from './valley.js';

// Las Tierras Salvajes: el anillo de biomas que rodea todo el valle (se abre con el prado de los
// patos). Hasta entonces no existe: ni se calcula ni se dibuja. Se trabaja como el valle: en el
// boceto de pantalla (u, v) para el reparto y en celdas de 2 m del mundo (alineadas con las del
// valle) para el suelo, que es de columnas de cubos a escalones.
//
// La regla de la cámara: mira desde delante, así que lo alto va al fondo y a los lados (glaciar,
// picos, volcán, selva) y lo de delante es bajo (costa, pantano, desierto): no tapa el valle.

export const RW = 100; // (ancho del anillo, en el boceto)
// El valle, como lo recorta valley.js (lo de dentro es suyo)
const IN = { u0: -16, u1: VW + 16, v0: -34, v1: VH + 14 };
const OUT = { u0: IN.u0 - RW, u1: IN.u1 + RW, v0: IN.v0 - RW, v1: IN.v1 + RW };

// Los biomas del anillo: su semilla (en el boceto) y su nombre. duck: el bioma de los patos que
// viven en él (en content/ducks.js)
export const WILD_BIOMES = [
    { id: 'glacier', name: L('GLACIER', 'GLACIAR'), at: [97, -112], duck: 'snow' },
    { id: 'peaks', name: L('PEAKS & CANYONS', 'PICOS Y CAÑONES'), at: [272, -92], duck: 'peaks' },
    { id: 'volcano', name: L('THE VOLCANO', 'EL VOLCÁN'), at: [268, 96], duck: 'lava' },
    { id: 'desert', name: L('DESERT', 'DESIERTO'), at: [272, 282], duck: 'desert' },
    { id: 'coast', name: L('COAST', 'LA COSTA'), at: [97, 300], duck: 'beach' },
    { id: 'swamp', name: L('SWAMP', 'EL PANTANO'), at: [-82, 282], duck: null },
    { id: 'jungle', name: L('JUNGLE', 'LA SELVA'), at: [-112, 92], duck: null },
    { id: 'shrooms', name: L('MUSHROOM WOODS', 'BOSQUE DE SETAS'), at: [-82, -92], duck: 'flowers' },
].map((b, i) => ({ ...b, i }));
const W = Object.fromEntries(WILD_BIOMES.map((b) => [b.id, b.i]));

// ---------- Ruido (como el del valle) ----------
function vn(x, y, s) {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const a = hash(i, j, s), b = hash(i + 1, j, s), c = hash(i, j + 1, s), d = hash(i + 1, j + 1, s);
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
const fbm = (x, y, s, o = 3) => {
    let t = 0, a = 0.5, f = 1;
    for (let k = 0; k < o; k++) { t += a * vn(x * f, y * f, s + k * 17); a *= 0.5; f *= 2; }
    return t / 0.875;
};
const ridge = (x, y, s) => 1 - Math.abs(fbm(x, y, s) * 2 - 1);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mixHex = (a, b, k) => {
    const c = (s) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
    return (c(16) << 16) | (c(8) << 8) | c(0);
};
// Distancia de un punto al segmento ab
const segD = (u, v, [au, av], [bu, bv]) => {
    const du = bu - au, dv = bv - av, t = clamp(((u - au) * du + (v - av) * dv) / (du * du + dv * dv), 0, 1);
    return Math.hypot(u - au - du * t, v - av - dv * t);
};
const pathD = (u, v, pts) => { let d = 1e9; for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, segD(u, v, pts[i], pts[i + 1])); return d; };

// ---------- Ríos y lugares señalados (en el boceto) ----------
// La desembocadura del río del valle (sale por delante, a la derecha) hasta el mar
const MOUTH = [[177, 200], [180, 226], [170, 252], [176, 290]];
// El cañón de los picos, con su río; el de la selva, que baja de la meseta (cascada) al pantano
const CANYON = [[200, -40], [236, -66], [262, -100], [300, -118], [330, -150]];
const JUNGLE_RIVER = [[-120, 40], [-104, 96], [-120, 150], [-96, 210], [-70, 250]];
const VOLCANO = { u: 262, v: 96, r: 54, top: 48, crater: 7 };
const LAVA_RIVERS = [2.2, 3.0, 3.9]; // (ángulos por los que baja la lava desde el cráter)
const ICE_LAKE = { u: 60, v: -100, ru: 26, rv: 13 };
const OASIS = { u: 250, v: 262, r: 9 };
const BUTTES = [[296, 236, 9, 14], [232, 300, 7, 11], [306, 296, 6, 9]]; // (mesetas del desierto: u, v, radio, alto)
const PLATEAU = { u: -128, v: 40, r: 26, h: 20 }; // (la meseta de la selva, de la que cae su río)
const ISLANDS = [[40, 296, 10], [140, 312, 7], [-6, 318, 6]];

// La altura de cada bioma en (u, v), y si es agua (water: el nivel; lava: es lava). d: lo que se
// aleja del valle (0 en su borde, RW fuera del todo)
function shape(id, u, v, d) {
    const n = fbm(u * 0.035, v * 0.035, 5), n2 = fbm(u * 0.09, v * 0.09, 9);
    switch (id) {
        case 'glacier': {
            let h = 14 + ridge(u * 0.03, v * 0.03, 3) * 22 * sm(0, 60, d) + n2 * 3;
            const e = Math.hypot((u - ICE_LAKE.u) / ICE_LAKE.ru, (v - ICE_LAKE.v) / ICE_LAKE.rv);
            if (e < 1.6) h = Math.min(h, 11 + sm(1, 1.6, e) * (h - 11));
            return { h, ice: e < 1 };
        }
        case 'peaks': {
            const q = 8 + n * 26 + ridge(u * 0.06, v * 0.06, 4) * 10 * sm(10, 70, d);
            let h = Math.floor(q / 4.2) * 4.2; // (mesetas a escalones)
            const c = pathD(u, v, CANYON);
            if (c < 14) h = Math.min(h, 3 + sm(3, 14, c) * (h - 3));
            return { h, water: c < 3.5 ? 2.4 : null };
        }
        case 'volcano': {
            const r = Math.hypot(u - VOLCANO.u, (v - VOLCANO.v) * 1.1), a = Math.atan2(v - VOLCANO.v, u - VOLCANO.u);
            let h = 4 + n * 4;
            if (r < VOLCANO.r) h = Math.max(h, VOLCANO.top * Math.pow(1 - r / VOLCANO.r, 1.25) + n2 * 2);
            if (r < VOLCANO.crater) return { h: VOLCANO.top * Math.pow(1 - VOLCANO.crater / VOLCANO.r, 1.25) - 5, lava: true };
            const river = LAVA_RIVERS.some((ra) => Math.abs(Math.atan2(Math.sin(a - ra), Math.cos(a - ra))) * r < 1.6 + r * 0.02);
            return river && r < VOLCANO.r * 1.15 ? { h: h - 1.2, lava: true } : { h };
        }
        case 'desert': {
            let h = 2.4 + (Math.sin(u * 0.12 + Math.sin(v * 0.05) * 2) * 0.5 + 0.5) * 3.5 * n + n2;
            for (const [bu, bv, br, bh] of BUTTES) if (Math.hypot(u - bu, v - bv) < br + fbm(u * 0.2, v * 0.2, 2) * 3) h = bh;
            const o = Math.hypot(u - OASIS.u, v - OASIS.v);
            if (o < OASIS.r + 4) h = Math.min(h, 1.8);
            return { h, water: o < OASIS.r ? 1.2 : null };
        }
        case 'coast': {
            let h = 4.5 * (1 - sm(10, 62, d)) + n2 * 1.5 - 0.6;
            for (const [iu, iv, ir] of ISLANDS) { const r = Math.hypot(u - iu, v - iv); if (r < ir) h = Math.max(h, 3.5 * (1 - r / ir) + 0.6); }
            if (pathD(u, v, MOUTH) < 5) h = Math.min(h, -0.2);
            return { h, water: h < 0.3 ? 0 : null };
        }
        case 'swamp': {
            const h = 0.9 + n2 * 1.4, pool = fbm(u * 0.07, v * 0.07, 21) < 0.42 || pathD(u, v, JUNGLE_RIVER) < 3;
            return { h: pool ? 0.3 : h, water: pool ? 0.3 : null };
        }
        case 'jungle': {
            let h = 5 + n * 10 + n2 * 2;
            const p = Math.hypot(u - PLATEAU.u, v - PLATEAU.v);
            if (p < PLATEAU.r) h = Math.max(h, PLATEAU.h - sm(PLATEAU.r * 0.7, PLATEAU.r, p) * 8);
            const rd = pathD(u, v, JUNGLE_RIVER);
            if (rd < 9) h = Math.min(h, 1.2 + sm(3, 9, rd) * (h - 1.2));
            return { h, water: rd < 3 ? 1 : null };
        }
        default: // (el bosque de setas: lomas suaves)
            return { h: 4 + n * 7 + n2 * 1.5 };
    }
}

// El color de una columna: su bioma, su altura, su pendiente y si es agua o lava
const pick = (arr, x, z) => arr[Math.floor(hash(Math.floor(x), Math.floor(z), 7) * arr.length)];
function colorOf(id, s, h, slope, x, z) {
    if (s.lava) return hash(Math.floor(x), Math.floor(z), 3) < 0.3 ? 0xffd23f : pick([0xf08a1e, 0xffa02e, 0xe8602e], x, z);
    if (s.ice) return pick([0xcfeaf8, 0xdff2fc, 0xbfe2f4], x, z);
    if (s.water != null) {
        if (id === 'swamp') return pick([0x4a7a5a, 0x527e5a], x, z);
        if (id === 'coast') return s.deep ? pick([0x2a7ac0, 0x2e84c8], x, z) : pick([0x2ec4d0, 0x3ad0d8], x, z);
        if (id === 'desert') return pick([0x2ec4b0, 0x3ad0c0], x, z);
        return pick([0x3a8ad0, 0x4a9ad8], x, z);
    }
    const steep = slope > 2.2;
    switch (id) {
        case 'glacier': return steep ? pick([0x8a96a8, 0x9aa6b8], x, z) : h > 26 ? pick([0xffffff, 0xf2f6fc], x, z) : pick([0xf2f5fa, 0xe4ebf4, 0xd6e0ee], x, z);
        case 'peaks': {
            if (h > 30) return pick([0xf2f5fa, 0xe4ebf4], x, z);
            const band = [0xc87a4a, 0xb8643a, 0xd89a5a, 0xa85a34, 0x9a948a][Math.floor(h / 4.2) % 5]; // (estratos del cañón)
            return steep ? band : pick([0x9ab85a, 0x8aa84a, band], x, z);
        }
        case 'volcano': return h > 40 ? pick([0x8a8286, 0x9a9296], x, z) : h > 26 ? pick([0x6a6266, 0x766e72], x, z) : h > 12 ? pick([0x4a4044, 0x544a4c], x, z) : pick([0x3a3034, 0x2e282c, 0x463a3a], x, z);
        case 'desert': return h > 6 ? pick([0xc0643a, 0xb05a34, 0xd07a48], x, z) : pick([0xe8c47e, 0xdeb46c, 0xf0d292], x, z);
        case 'coast': return h < 1.6 ? pick([0xf4e2b0, 0xecd69c, 0xf8eccc], x, z) : pick([0x9ad45a, 0x8ac44a, 0xa8e070], x, z);
        case 'swamp': return pick([0x4a6a3a, 0x3e5e34, 0x56763e, 0x5a6a34], x, z);
        case 'jungle': return steep ? pick([0x6a5a3a, 0x7a6a44], x, z) : pick([0x2e8a3a, 0x3a9a40, 0x247a32, 0x44a448], x, z);
        default: return steep ? pick([0x7a6a4a, 0x8a7a54], x, z) : pick([0x8ab84a, 0xd8a040, 0x9ac85a, 0xc8803a, 0x7aa83e], x, z); // (setas: hierba otoñal)
    }
}

// ---------- La rejilla del anillo (celdas de 2 m, alineadas con las del valle) ----------
export const WC = 2, WX0 = -340, WN = 340;
const N = WN * WN;
export const wCell = (x, z) => {
    const i = Math.floor((x - WX0) / WC), j = Math.floor((z - WX0) / WC);
    return i < 0 || j < 0 || i >= WN || j >= WN ? -1 : j * WN + i;
};
const wX = (k) => WX0 + (k % WN) * WC + 1, wZ = (k) => WX0 + Math.floor(k / WN) * WC + 1;
// ¿Es del valle? (lo de dentro según valley.js)
const inValley = (x, z) => { const k = cellIndex(x, z); return k >= 0 && G.inside[k] === 1; };

// Todo el anillo: alturas, agua, bioma y color de cada celda. Se calcula una vez, al abrirse
let DATA = null;
export function wildsData() {
    if (DATA) return DATA;
    const h = new Float32Array(N).fill(NaN), water = new Float32Array(N).fill(NaN), bio = new Int8Array(N).fill(-1), col = new Uint32Array(N), lava = new Uint8Array(N);
    const seeds = WILD_BIOMES.map((b) => b.at);
    for (let k = 0; k < N; k++) {
        const x = wX(k), z = wZ(k);
        if (inValley(x, z)) continue;
        const [u, v] = toUV(x, z);
        // (el borde de fuera, irregular: cae al mar de nubes)
        const e = Math.min(u - OUT.u0, OUT.u1 - u, v - OUT.v0, OUT.v1 - v) - fbm(u * 0.03, v * 0.03, 41) * 26;
        if (e < 0) continue;
        const d = Math.max(0, Math.max(IN.u0 - u, u - IN.u1, IN.v0 - v, v - IN.v1)); // (lo lejos que queda del valle)
        // El bioma: la semilla más cercana a un punto algo deformado (bordes irregulares)
        const wu = u + (fbm(u * 0.02, v * 0.02, 11) - 0.5) * 70, wv = v + (fbm(u * 0.02, v * 0.02, 23) - 0.5) * 70;
        let b = 0, bd = 1e9;
        const ws = seeds.map(([su, sv], i) => {
            const dd = (wu - su) ** 2 + (wv - sv) ** 2;
            if (dd < bd) { bd = dd; b = i; }
            return dd;
        });
        // La altura: la de su bioma, mezclada con las de los de al lado cerca de la frontera (sin
        // muros), y con la del borde del valle cerca de él (sin escalón)
        let hs = 0, wsum = 0, own = null;
        WILD_BIOMES.forEach((B, i) => {
            const wgt = Math.exp(-(ws[i] - bd) / 900);
            if (wgt < 0.02) return;
            const s = shape(B.id, u, v, d);
            if (i === b) own = s;
            hs += s.h * wgt;
            wsum += wgt;
        });
        let hh = hs / wsum;
        const [cx, cz] = toXZ(clamp(u, IN.u0 + 2, IN.u1 - 2), clamp(v, IN.v0 + 2, IN.v1 - 2)), kv = cellIndex(cx, cz);
        const h0 = kv >= 0 && G.inside[kv] ? G.h[kv] : hh;
        hh = h0 + (hh - h0) * sm(2, 24, d);
        if (own.lava || own.ice) hh = own.h;
        bio[k] = b;
        if (own.water != null && d > 6) {
            water[k] = quant(own.water);
            hh = water[k] - 0.3;
            if (WILD_BIOMES[b].id === 'coast') own.deep = d > 70;
        }
        if (own.lava) lava[k] = 1;
        h[k] = Math.max(-0.3, quant(hh));
        STATE[k] = own; // (lo de su bioma en la celda: para su color, con la pendiente)
    }
    // Los colores, con la pendiente (lo empinado, de roca)
    for (let k = 0; k < N; k++) {
        if (Number.isNaN(h[k])) continue;
        const i = k % WN;
        let slope = 0;
        for (const q of [i > 0 ? k - 1 : -1, i < WN - 1 ? k + 1 : -1, k - WN, k + WN]) if (q >= 0 && q < N && !Number.isNaN(h[q])) slope = Math.max(slope, Math.abs(h[q] - h[k]));
        const c = colorOf(WILD_BIOMES[bio[k]].id, STATE[k], h[k], slope, wX(k), wZ(k));
        // (bandas de altura cada 2,4 m, algo más claras: el relieve se lee desde arriba)
        col[k] = Number.isNaN(water[k]) && !lava[k] && Math.floor(h[k] / 2.4) % 2 ? mixHex(c, 0xffffff, 0.07) : c;
    }
    STATE.length = 0;
    DATA = { h, water, bio, col, lava };
    return DATA;
}
const STATE = [];

// La altura del suelo en un punto del anillo (o null: no es del anillo)
export function wildGround(x, z) {
    const D = wildsData(), k = wCell(x, z);
    if (k < 0 || Number.isNaN(D.h[k])) return null;
    return Number.isNaN(D.water[k]) ? D.h[k] : D.water[k];
}
export function wildBiomeAt(x, z) {
    const D = wildsData(), k = wCell(x, z);
    return k < 0 ? -1 : D.bio[k];
}

// ---------- El dibujo: columnas de cubos (un solo InstancedMesh) y el agua encima ----------
export class Wilds {
    constructor(parent) {
        this.root = new THREE.Group();
        this.root.visible = false;
        parent.add(this.root);
        this.built = false;
    }

    build() {
        if (this.built) return;
        this.built = true;
        const D = wildsData(), { h, water, col } = D, cols = [];
        const top = (k) => (Number.isNaN(water[k]) ? h[k] : water[k]);
        const done = new Uint8Array(N);
        // (bloques de 2×2 celdas iguales, en una sola columna de 4 m: menos cubos)
        for (let j = 0; j < WN; j++) for (let i = 0; i < WN; i++) {
            const k = j * WN + i;
            if (Number.isNaN(h[k]) || done[k]) continue;
            let s = 1;
            if (!(i & 1) && !(j & 1) && i + 1 < WN && j + 1 < WN) {
                const q = [k, k + 1, k + WN, k + WN + 1];
                if (q.every((p) => !Number.isNaN(h[p]) && !done[p] && top(p) === top(k) && col[p] === col[k])) s = 2;
            }
            // (la columna baja hasta lo más bajo de al lado; en el borde, hasta el mar de nubes)
            let low = top(k);
            for (let dj = -1; dj <= s; dj++) for (let di = -1; di <= s; di++) {
                if (di >= 0 && di < s && dj >= 0 && dj < s) continue;
                const ii = i + di, jj = j + dj, q = jj * WN + ii;
                const other = ii < 0 || jj < 0 || ii >= WN || jj >= WN ? NaN : Number.isNaN(h[q]) ? (inValley(wX(q), wZ(q)) ? top(k) : NaN) : top(q);
                low = Math.min(low, Number.isNaN(other) ? -12 : other);
            }
            for (let dj = 0; dj < s; dj++) for (let di = 0; di < s; di++) done[k + dj * WN + di] = 1;
            const t = top(k), b = Math.min(t - STEP, low - STEP);
            cols.push([wX(k) + (s - 1), (t + b) / 2, wZ(k) + (s - 1), WC * s, t - b, col[k]]);
        }
        const mesh = new THREE.InstancedMesh(box(1, 1, 1), toon(0xffffff), cols.length), o = new THREE.Object3D(), c = new THREE.Color();
        cols.forEach(([x, y, z, w, hh, cc], i) => {
            o.position.set(x, y - 0.15, z);
            o.scale.set(w, hh, w);
            o.updateMatrix();
            mesh.setMatrixAt(i, o.matrix);
            mesh.setColorAt(i, c.setHex(cc));
        });
        mesh.frustumCulled = false;
        this.ground = mesh;
        this.count = cols.length;
        this.root.add(mesh);
    }

    show(on) {
        if (on) this.build();
        this.root.visible = on;
    }
}

// Lo que abarca todo (el valle y el anillo), en el mundo: para la cámara
export const WILD_VIEW = { u0: OUT.u0, u1: OUT.u1, v0: OUT.v0, v1: OUT.v1 };
