// El lago de exhibición del prado de los patos: el prado encogido unos metros desde su borde (con
// su misma forma), salvo lo de arriba en pantalla (el norte), que se queda de césped con la caseta. Alrededor
// del agua, un borde de piedra, un bancal de flores y tierra; en medio, una isla con un macetero de
// flores y el pato de oro, unida a la orilla de la caseta por un puente arqueado
import { PAL } from '../content/palette.js';
import { groundAt, toUV, toXZ } from './valley.js';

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
    // La forma de la orilla de arriba (propuestas: localStorage cofd.norte, de 0 a 5)
    const field = northField(cells, hut);
    // (lo hondo que está un punto: su distancia al borde del prado y a la orilla de arriba; a medio metro)
    const cache = new Map();
    const dist = (x, z) => {
        const key = `${Math.round(x * 2)},${Math.round(z * 2)}`;
        let d = cache.get(key);
        if (d === undefined) cache.set(key, (d = field(x, z, edge(x, z))));
        return d;
    };
    const wet = (x, z) => zone(x, z) && dist(x, z) > BIG.M;
    // (el centro: el punto más hondo; el radio útil: de ahí a la orilla)
    let best = null;
    for (const [x, z] of cells) { const d = dist(x, z); if (!best || d > best.d) best = { x, z, d }; }
    Object.assign(L, { x: best.x, z: best.z, r: best.d - BIG.M, big: { dist, wet }, islet: northField.islet });
    const h = MEADOW.hut;
    Object.assign(h, { x: hut.x, z: hut.z, ry: Math.atan2(ox, oz), out: { x: ox, z: oz } });
    MEADOW.entry = { x: hut.x + ox * 8, z: hut.z + oz * 8 };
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
// La orilla de arriba: un campo de «hondura» (más de BIG.M: agua) a partir de la distancia e al
// borde del prado. 0: una raya recta (la de ahora); 1: un arco redondo; 2: ondulada; 3: una
// lengua de césped baja desde la caseta; 4: en diagonal;
// 5: una islita de césped arriba
const smin = (a, b, k) => -k * Math.log(Math.exp(-a / k) + Math.exp(-b / k));
const segD = (px, pz, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(px - ax - dx * t, pz - az - dz * t);
};
function northField(cells, hut) {
    let V = 0;
    try { V = +(localStorage.getItem('cofd.norte') || 0); } catch { V = 0; }
    const uv = cells.map(([x, z]) => toUV(x, z)), band = uv.filter(([, v]) => v > 124 && v < 140);
    const u0 = Math.min(...band.map((p) => p[0])), u1 = Math.max(...band.map((p) => p[0])), uc = (u0 + u1) / 2, hw = (u1 - u0) / 2;
    const [hu, hv] = toUV(hut.x, hut.z), M = BIG.M;
    northField.islet = V === 5 ? toXZ(uc - hw * 0.35, BIG.NORTH + 7) : null;
    const dry = (u, v, D) => Math.min(D, M - BIG.SOIL - 1 + Math.hypot(u - hu, v - hv) - 4); // (la caseta, siempre en seco)
    return (x, z, e) => {
        const [u, v] = toUV(x, z);
        let D;
        switch (V) {
            case 1: { // (arco: sube en medio, esquinas redondas)
                const k = Math.max(0, 1 - ((u - uc) / (hw * 1.1)) ** 2);
                D = smin(e, v - (BIG.NORTH + 4 - 12 * Math.sqrt(k)), 3);
                break;
            }
            case 2: // (ondulada, como una orilla natural)
                D = smin(e, v - (BIG.NORTH - 1 + 3.2 * Math.sin(u * 0.21) + 2 * Math.sin(u * 0.09 + 1.3)), 2.5);
                break;
            case 3: { // (el agua sube más, y una lengua de césped baja desde la caseta)
                D = smin(e, v - (BIG.NORTH - 9), 3);
                const t = segD(u, v, hu, hv, hu - 13, hv + 24);
                D = smin(D, M - 1 + (t - 4.5), 2);
                break;
            }
            case 4: // (en diagonal: más alta a la izquierda, junto al río, y baja hacia la caseta)
                D = smin(e, v - (BIG.NORTH - 4 + ((u - uc) / hw) * 9), 3);
                break;
            case 5: { // (el agua sube más, con una islita de césped redonda arriba a la izquierda)
                D = smin(e, v - (BIG.NORTH - 8), 3);
                D = smin(D, M - 1 + (Math.hypot(u - (uc - hw * 0.35), v - (BIG.NORTH + 7)) - 5), 2);
                break;
            }
            default:
                D = Math.min(e, v - BIG.NORTH);
        }
        return dry(u, v, D);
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
    // (la islita de césped de arriba, con un cerezo)
    if (P.islet) {
        const [ix, iz] = P.islet, gy = groundAt(ix, iz), s = 0.9;
        part(0.7 * s, 3.2 * s, 0.7 * s, 0x7a4f2a, ix, gy + 1.6 * s, iz);
        part(4 * s, 1.8 * s, 4 * s, 0xf6a8c8, ix, gy + 3.8 * s, iz);
        part(3 * s, 1.4 * s, 3 * s, 0xffc0d8, ix + 0.2 * s, gy + 5.2 * s, iz - 0.2 * s);
        part(1.7 * s, 0.9 * s, 1.7 * s, 0xffd8e8, ix, gy + 6.2 * s, iz);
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
        if (Math.hypot(x - h.x, z - h.z) < 6) continue;
        if ((n / 16) % 2 < 1) lantern(x, groundAt(x, z), z);
        else part(1, 0.8, 1, 0x3d8a34, x, groundAt(x, z) + 0.4, z);
    }
}
