// El lago de exhibición del prado de los patos: el prado encogido unos metros desde su borde (con
// su misma forma), salvo lo de arriba en pantalla (el norte), que se queda de césped con la caseta. Alrededor
// del agua, un borde de piedra, un bancal de flores y tierra; en medio, una isla con un macetero de
// flores y el pato de oro, unida a la orilla de la caseta por un puente arqueado
import { PAL } from '../content/palette.js';
import { groundAt, toUV } from './valley.js';

// M: la orilla (a esa distancia del borde del prado); y desde ella hacia fuera, la piedra, el
// bancal y la tierra. NORTH: la raya del césped del norte (en v, lo vertical de la pantalla)
const BIG = { M: 6, ROCK: 0.7, BED: 2.2, SOIL: 2.8, NORTH: 128 };
const vOf = (x, z) => toUV(x, z)[1];
const BEAK = 0xf08a1e, GOLD_DEF = { body: PAL.gold, head: PAL.gold, wing: 0xe8b830, beak: BEAK, size: 1 };
const FL = [0xff7aa8, 0xffd23f, 0xf6f3ea, 0xc8a0f0];
const chk = (x, z, A, B) => ((Math.floor(x) + Math.floor(z)) & 1 ? A : B);

// Rehace MEADOW para el lago grande: el lago (centro, radio útil y su forma), la caseta en el
// césped del norte y sin escondites en el prado (los escondites son de las islas).
// zone(x, z): si es prado; cells: [x, z] de sus celdas
export function bigLake(MEADOW, zone, cells) {
    if (MEADOW.big) return;
    const L = MEADOW.ponds[0];
    const xs = cells.map((c) => c[0]), zs = cells.map((c) => c[1]);
    const x0 = Math.min(...xs) - 6, x1 = Math.max(...xs) + 6, z0 = Math.min(...zs) - 6, z1 = Math.max(...zs) + 6;
    const out = [];
    for (let x = x0; x <= x1; x += 1) for (let z = z0; z <= z1; z += 1) if (!zone(x, z)) out.push([x, z]);
    const edge = (x, z) => { let d = 1e9; for (const [a, b] of out) { const e = Math.hypot(a - x, b - z); if (e < d) d = e; } return d; };
    // (la misma distancia, suavizada en una rejilla de un metro: así las esquinas de la orilla
    // salen redondas, también las que entran)
    const W = x1 - x0 + 1, H = z1 - z0 + 1;
    let g = new Float32Array(W * H);
    for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) if (zone(x0 + i, z0 + j)) g[i + j * W] = edge(x0 + i, z0 + j);
    const blur = (src, R) => {
        const a = new Float32Array(W * H), b = new Float32Array(W * H);
        for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let t = 0, n = 0; for (let k = -R; k <= R; k++) { const ii = i + k; if (ii >= 0 && ii < W) { t += src[ii + j * W]; n++; } } a[i + j * W] = t / n; }
        for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) { let t = 0, n = 0; for (let k = -R; k <= R; k++) { const jj = j + k; if (jj >= 0 && jj < H) { t += a[i + jj * W]; n++; } } b[i + j * W] = t / n; }
        return b;
    };
    g = blur(blur(g, 5), 5);
    const edgeS = (x, z) => {
        const fx = Math.max(0, Math.min(W - 1.001, x - x0)), fz = Math.max(0, Math.min(H - 1.001, z - z0)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
        const at = (a, b) => g[a + b * W];
        return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
    };
    // La caseta: arriba a la derecha del césped del norte, bien dentro del prado (con prado de
    // sobra delante para llegar); mira hacia arriba en pantalla, de espaldas al agua
    const S2 = Math.SQRT1_2, ox = -S2, oz = -S2;
    let hut = null;
    for (const [x, z] of cells) {
        const v = vOf(x, z);
        if (v > BIG.NORTH - 5 || v < BIG.NORTH - 14) continue;
        const e = edge(x, z), fx = x + ox * 9, fz = z + oz * 9, front = zone(fx, fz) && edge(fx, fz) > 2.5;
        const score = toUV(x, z)[0] + (front ? 100 : 0);
        if (e > 5.5 && (!hut || score > hut.score)) hut = { x, z, score };
    }
    // La forma de la orilla de arriba
    const field = northField(cells, hut);
    // (lo hondo que está un punto: su distancia al borde del prado y a la orilla de arriba; a medio metro)
    const cache = new Map();
    const dist = (x, z) => {
        const key = `${Math.round(x * 2)},${Math.round(z * 2)}`;
        let d = cache.get(key);
        if (d === undefined) cache.set(key, (d = zone(x, z) ? field(x, z, edgeS(x, z)) : -1));
        return d;
    };
    const wet = (x, z) => zone(x, z) && dist(x, z) > BIG.M;
    // (el centro: el punto más hondo; el radio útil: de ahí a la orilla)
    let best = null;
    for (const [x, z] of cells) { const d = dist(x, z); if (!best || d > best.d) best = { x, z, d }; }
    Object.assign(L, { x: best.x, z: best.z, r: best.d - BIG.M, big: { dist, wet } });
    const h = MEADOW.hut;
    Object.assign(h, { x: hut.x, z: hut.z, ry: Math.atan2(ox, oz), out: { x: ox, z: oz } });
    // Donde se baja al prado: en el césped, cerca del agua y de cara a la isla, con la vista
    // despejada: ni la caseta ni el borde del prado (el monte) en el giro de la cámara a su
    // alrededor (del lado del lago, a 10 m: enterDucks) ni entre él y la isla
    const seg = (px, pz, ax, az, bx, bz) => {
        const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
        return Math.hypot(px - ax - dx * t, pz - az - dz * t);
    };
    let entry = null;
    for (const [cx, cz] of cells) for (const [ex, ez] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
        const x = cx + ex, z = cz + ez, d = dist(x, z);
        if (d > -0.5 || edge(x, z) < 4 || Math.hypot(x - hut.x, z - hut.z) < 9) continue;
        if (seg(hut.x, hut.z, x, z, L.x, L.z) < 6) continue;
        const yaw = Math.atan2(x - L.x, z - L.z);
        let ok = true;
        for (let k = 0; k <= 6 && ok; k++) {
            const a = yaw + Math.PI + 1.1 - k * 0.2, r = 7 + (k / 6) * 3, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
            ok = zone(px, pz) && edge(px, pz) > 3 && Math.hypot(px - hut.x, pz - hut.z) > 7;
        }
        if (!ok) continue;
        const score = -Math.hypot(x - L.x, z - L.z); // (cerca del lago, unos metros por detrás de los farolillos)
        if (!entry || score > entry.score) entry = { x, z, score };
    }
    MEADOW.entry = L.entry = entry ? { x: entry.x, z: entry.z } : { x: hut.x + ox * 8, z: hut.z + oz * 8 };
    // Sin escondites (matas, árboles, cuevas) ni el estanque pequeño: el prado, vacío
    Object.assign(MEADOW, { caves: [], trees: [], bushes: [], ponds: [L] });
    const keep = (o) => o === L || o.hut || (dist(o.x, o.z) < BIG.M - BIG.SOIL - 0.6 && Math.hypot(o.x - h.x, o.z - h.z) > 4);
    MEADOW.deco = MEADOW.deco.filter(keep);
    MEADOW.all = [...MEADOW.all.filter((o) => keep(o) && (o === L || o.hut || MEADOW.deco.includes(o))), { x: MEADOW.entry.x, z: MEADOW.entry.z, room: 2.5 }];
    // El puente: de la isla hacia la caseta, hasta salir del agua (se puede subir a él a pie)
    const hd = Math.hypot(h.x - L.x, h.z - L.z), ux = (h.x - L.x) / hd, uz = (h.z - L.z) / hd;
    let BL = 3;
    while (BL < hd && dist(L.x + ux * BL, L.z + uz * BL) > BIG.M - BIG.ROCK) BL += 0.25;
    BL += 0.6 - 3;
    L.bridge = { ux, uz, BL, H: Math.min(2.4, BL * 0.12), y0: groundAt(L.x, L.z) + 0.05 };
    MEADOW.big = true;
}

// Lo alto del puente o de la isla en (x, z) (null: ni lo uno ni lo otro): para andar por ellos
// La orilla de arriba: ondulada, como una orilla natural. Un campo de «hondura» (más de BIG.M:
// agua) a partir de la distancia e al borde del prado (ya suavizada), con las esquinas redondas
const smin = (a, b, k) => -k * Math.log(Math.exp(-a / k) + Math.exp(-b / k));
function northField(cells, hut) {
    const [hu, hv] = toUV(hut.x, hut.z), M = BIG.M;
    return (x, z, e) => {
        const [u, v] = toUV(x, z);
        const D = smin(e, v - (BIG.NORTH - 1 + 3.2 * Math.sin(u * 0.21) + 2 * Math.sin(u * 0.09 + 1.3)), 2.5);
        return Math.min(D, M - BIG.SOIL - 1 + Math.hypot(u - hu, v - hv) - 4); // (la caseta, siempre en seco)
    };
}

export function deckAt(L, x, z) {
    const b = L.bridge;
    if (!b) return null;
    const dx = x - L.x, dz = z - L.z;
    if (Math.abs(dx) < 2.6 && Math.abs(dz) < 2.6) return Math.abs(dx) < 1.3 && Math.abs(dz) < 1.3 ? null : b.y0 + 0.6; // (la isla, sin el macetero)
    const s = dx * b.ux + dz * b.uz, w = -dx * b.uz + dz * b.ux;
    if (Math.abs(w) > 0.95 || s < 2.4 || s > 3 + b.BL + 0.4) return null;
    const t = Math.max(0, Math.min(1, (s - 3) / b.BL));
    return b.y0 + 0.3 + Math.sin(t * Math.PI) * b.H + 0.1;
}

// El suelo del lago y su orilla (undefined: la pradera)
export function bigColor(L, x, z) {
    const d = L.big.dist(x, z), M = BIG.M;
    if (d > M + 7) return 0x2e78c0;
    if (d > M) return chk(x, z, 0x3a8ad0, 0x4a9ad8);
    if (d > M - BIG.ROCK) return 0xb8b2a8;
    if (d > M - BIG.BED) return chk(x, z, 0x3d8a34, 0x4a9a3a); // (el bancal: verde oscuro, con sus flores encima)
    if (d > M - BIG.SOIL) return 0x7a4f2a;
    return undefined;
}

// Lo que hay en el lago y su orilla. care: el PondCare; st: lo que no se mueve; P: el lago; h: la caseta
export function buildLake(care, st, P, h, y0) {
    const pond = care.pond, part = (...a) => pond.part(st, ...a), { dist } = P.big;
    const lantern = (x, y, z) => {
        part(0.24, 1.6, 0.24, PAL.woodDark, x, y + 0.8, z);
        part(0.5, 0.5, 0.5, pond.glowMat(0xffd27a, 1), x, y + 1.85, z);
        part(0.7, 0.16, 0.7, PAL.barn, x, y + 2.18, z);
    };
    // La isla: borde de piedra, tierra con flores y el macetero a escalones con el pato de oro
    part(5.4, 0.4, 5.4, 0xb8b2a8, P.x, y0 + 0.15, P.z);
    part(4.6, 0.3, 4.6, 0x7a4f2a, P.x, y0 + 0.45, P.z);
    for (let i = 0; i < 28; i++) { const a = i * 2.4, r = 0.6 + (i % 7) * 0.3; part(0.4, 0.4, 0.4, FL[i % 4], P.x + Math.cos(a) * r, y0 + 0.75, P.z + Math.sin(a) * r, false); }
    part(2.4, 1, 2.4, 0xa8a398, P.x, y0 + 1.1, P.z);
    part(2, 0.3, 2, 0x4f9e3c, P.x, y0 + 1.7, P.z);
    for (let i = 0; i < 10; i++) part(0.35, 0.35, 0.35, FL[i % 4], P.x + Math.cos(i * 0.63) * 0.8, y0 + 1.95, P.z + Math.sin(i * 0.63) * 0.8, false);
    const gold = pond.model(GOLD_DEF, 2.2);
    gold.g.position.set(P.x, y0 + 1.85, P.z);
    gold.g.rotation.y = Math.atan2(-(h.z - P.z), h.x - P.x); // (mirando a la caseta)
    st.add(gold.g);
    // El puente arqueado: de la isla hacia la caseta, hasta salir del agua
    const { ux, uz, BL, H } = P.bridge;
    const NK = Math.max(8, Math.round(BL * 1.4));
    for (let k = 0; k <= NK; k++) {
        const t = k / NK, s = 3 + t * BL, y = y0 + 0.3 + Math.sin(t * Math.PI) * H;
        const x = P.x + ux * s, z = P.z + uz * s;
        const m = part(0.7, 0.2, 2, k & 1 ? 0xd8b077 : 0xc89c64, x, y, z, false);
        m.rotation.y = Math.atan2(-uz, ux); // (las tablas, de través)
        if (k % 4 === 0) for (const o of [-1, 1]) part(0.18, 0.9, 0.18, PAL.barn, x - uz * o, y + 0.5, z + ux * o);
    }
    // Flores en el bancal, y farolillos y setos por la tierra, siguiendo la orilla
    let n = 0;
    for (let a = 0; a < Math.PI * 2; a += 0.025) {
        const c = Math.cos(a), sn = Math.sin(a);
        let r = P.r;
        while (r < 70 && dist(P.x + c * r, P.z + sn * r) > BIG.M - BIG.ROCK) r += 0.2;
        if (r >= 70) continue;
        n++;
        for (const k of [0.5, 1.2]) {
            const x = P.x + c * (r + k + (n % 3) * 0.12), z = P.z + sn * (r + k);
            if (Math.hypot(x - h.x, z - h.z) < 4.5) continue;
            part(0.36, 0.36, 0.36, FL[(n + (k > 1 ? 2 : 0)) % 4], x, groundAt(x, z) + 0.3, z, false);
        }
        if (n % 16) continue;
        const x = P.x + c * (r + 2.6), z = P.z + sn * (r + 2.6);
        if (Math.hypot(x - h.x, z - h.z) < 6 || (P.entry && Math.hypot(x - P.entry.x, z - P.entry.z) < 7)) continue; // (ni junto a la caseta ni delante de donde se baja)
        if ((n / 16) % 2 < 1) lantern(x, groundAt(x, z), z);
        else part(1, 0.8, 1, 0x3d8a34, x, groundAt(x, z) + 0.4, z);
    }
}
