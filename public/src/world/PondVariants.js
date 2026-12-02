// Propuestas de rediseño del estanque de exhibición (solo para verlas: ?pond=1..5 o
// globalThis.POND_V). 0: el de siempre. Cada una cambia la orilla (lushVariant) y lo de dentro
// (buildVariant: isla, adornos y el pato de oro)
import { PAL } from '../content/palette.js';
import { groundAt } from './valley.js';

export const pondVariant = () => {
    if (globalThis.POND_V != null) return +globalThis.POND_V;
    try { return +(new URLSearchParams(location.search).get('pond') || 0); } catch { return 0; }
};
const BEAK = 0xf08a1e, GOLD_DEF = { body: PAL.gold, head: PAL.gold, wing: 0xe8b830, beak: BEAK, size: 1 };
// La orilla ondulada (no un círculo): el radio del agua en el ángulo a
const wob = (p, a, k = 1) => p.r * (1 + k * (0.09 * Math.sin(3 * a + 0.7) + 0.05 * Math.sin(5 * a + 2.1)));
const chk = (x, z, A, B) => ((Math.floor(x) + Math.floor(z)) & 1 ? A : B);

// El color del suelo del lago en (x, z) (undefined: fuera de lo suyo, que siga la pradera)
export function lushVariant(V, x, z, p) {
    const d = Math.hypot(x - p.x, z - p.z), a = Math.atan2(z - p.z, x - p.x);
    switch (V) {
        case 1: { // (orilla natural: hierba hasta el agua, cantos rodados y agua de dos hondos)
            const R = wob(p, a);
            if (d < R * 0.5) return 0x2e78c0;
            if (d < R - 0.6) return chk(x, z, 0x3a8ad0, 0x4a9ad8);
            if (d < R) return 0x6ab4e0; // (lo poco hondo, más claro)
            if (d < R + 1.2) return chk(x, z, 0x4f9e3c, 0x3d8a34);
            return undefined;
        }
        case 2: { // (tablones alrededor, como el suelo de la caseta)
            if (d < p.r * 0.55) return 0x2e78c0;
            if (d < p.r) return chk(x, z, 0x3a8ad0, 0x4a9ad8);
            if (d < p.r + 1.6) return (Math.floor(a * 14) & 1) ? 0xd8b077 : 0xc89c64;
            return undefined;
        }
        case 3: { // (bancal de flores de tres colores y borde de piedra)
            if (d < p.r * 0.55) return 0x2e78c0;
            if (d < p.r) return chk(x, z, 0x3a8ad0, 0x4a9ad8);
            if (d < p.r + 0.7) return 0xb8b2a8;
            if (d < p.r + 2.4) return [0xff9ac0, 0xffd23f, 0xf6f3ea][Math.floor((a + Math.PI) * 4) % 3];
            if (d < p.r + 3) return 0x7a4f2a;
            return undefined;
        }
        case 4: { // (cantos grises a manchas, con musgo)
            const R = wob(p, a, 0.7);
            if (d < R * 0.55) return 0x2a6aa8;
            if (d < R) return chk(x, z, 0x3a8ad0, 0x4a9ad8);
            if (d < R + 1.6) return [0x9a948a, 0xa8a398, 0x7a9a4a, 0x8a857c][(Math.floor(x * 1.7) + Math.floor(z * 1.3) * 3) & 3];
            return undefined;
        }
        case 5: { // (agua verde de estanque de nenúfares y orilla de hierba alta)
            const R = wob(p, a, 0.6);
            if (d < R * 0.55) return 0x2a8a9a;
            if (d < R) return chk(x, z, 0x3aa0b0, 0x46acb8);
            if (d < R + 1) return chk(x, z, 0x3d8a34, 0x4f9e3c);
            return undefined;
        }
    }
    return undefined;
}

// Lo de dentro del lago. care: el PondCare; st: lo que no se mueve; P: el lago; h: la caseta
export function buildVariant(V, care, st, P, h, y0) {
    const pond = care.pond, part = (...a) => pond.part(st, ...a);
    const face = Math.atan2(-(h.z - P.z), h.x - P.x); // (el pato de oro mira a la caseta)
    const gold = (x, y, z, s = 2.4) => { const m = pond.model(GOLD_DEF, s); m.g.position.set(x, y, z); m.g.rotation.y = face; st.add(m.g); };
    const ring = (n, dist, fn, skipHut = true) => {
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + 0.2, x = P.x + Math.cos(a) * dist(a), z = P.z + Math.sin(a) * dist(a);
            if (skipHut && Math.hypot(x - h.x, z - h.z) < 5) continue;
            fn(x, groundAt(x, z), z, i, a);
        }
    };
    const blossom = (x, y, z, s) => { // (el árbol en flor de la pradera)
        part(0.7 * s, 3.2 * s, 0.7 * s, 0x7a4f2a, x, y + 1.6 * s, z);
        part(4 * s, 1.8 * s, 4 * s, 0xf6a8c8, x, y + 3.8 * s, z);
        part(3 * s, 1.4 * s, 3 * s, 0xffc0d8, x + 0.2 * s, y + 5.2 * s, z - 0.2 * s);
        part(1.7 * s, 0.9 * s, 1.7 * s, 0xffd8e8, x, y + 6.2 * s, z);
    };
    const reeds = (x, y, z, i, top = false) => {
        for (let k = 0; k < 3; k++) {
            const hh = 0.9 + ((i + k) % 3) * 0.35, ox = (k - 1) * 0.25;
            part(0.1, hh, 0.1, 0x5a8a3a, x + ox, y + hh / 2, z + (k % 2) * 0.2, false);
            if (top) part(0.2, 0.45, 0.2, 0x7a4f2a, x + ox, y + hh, z + (k % 2) * 0.2, false);
        }
    };
    const lantern = (x, y, z) => {
        part(0.24, 1.6, 0.24, PAL.woodDark, x, y + 0.8, z);
        part(0.5, 0.5, 0.5, pond.glowMat(0xffd27a, 1), x, y + 1.85, z);
        part(0.7, 0.16, 0.7, PAL.barn, x, y + 2.18, z);
    };
    switch (V) {
        case 1: { // Orilla natural: isla de hierba con un cerezo, piedras y juncos
            part(5.6, 0.4, 5, 0x4f9e3c, P.x, y0 + 0.15, P.z);
            part(4, 0.4, 4.4, 0x5aae3c, P.x + 0.3, y0 + 0.5, P.z - 0.2);
            for (const [x, z, s] of [[-2.6, 1.8, 1], [2.4, 2.2, 0.8], [2.8, -1.6, 1.1]]) part(0.9 * s, 0.6 * s, 0.8 * s, 0x9a948a, P.x + x, y0 + 0.3, P.z + z);
            blossom(P.x + 0.8, y0 + 0.7, P.z - 0.8, 0.8);
            gold(P.x - 1.2, y0 + 0.75, P.z + 0.6, 2);
            ring(22, (a) => wob(P, a) + 0.2, (x, y, z, i) => (i % 3 ? reeds(x, y0, z, i, i % 2 === 0) : part(0.8 + (i % 2) * 0.4, 0.5, 0.7, i % 2 ? 0x8a857c : 0xa8a398, x, y + 0.2, z)));
            ring(5, (a) => wob(P, a) + 3.5, (x, y, z) => lantern(x, y, z));
            break;
        }
        case 2: { // Muelle de granja: pasarela desde la caseta a un cenador de tejado rojo
            const WOOD = 0x9a6a3a, PLANK = 0xd8b077;
            part(6, 0.3, 6, WOOD, P.x, y0 + 0.5, P.z);
            for (const [x, z] of [[-2.7, -2.7], [2.7, -2.7], [-2.7, 2.7], [2.7, 2.7]]) {
                part(0.35, 1, 0.35, PAL.woodDark, P.x + x, y0 + 0.1, P.z + z);
                part(0.3, 3, 0.3, WOOD, P.x + x * 0.8, y0 + 2.1, P.z + z * 0.8);
            }
            [[6.4, 0.5], [5, 0.5], [3.4, 0.45], [1.8, 0.4]].reduce((y, [w, hh]) => (part(w, hh, w, PAL.barn, P.x, y + hh / 2, P.z), y + hh), y0 + 3.5);
            gold(P.x, y0 + 0.7, P.z);
            // (la pasarela, de la caseta al cenador)
            const dx = P.x - h.x, dz = P.z - h.z, L = Math.hypot(dx, dz) - 3, ux = dx / Math.hypot(dx, dz), uz = dz / Math.hypot(dx, dz);
            for (let k = 2; k < L; k += 0.6) part(Math.abs(ux) > 0.5 ? 0.5 : 1.6, 0.14, Math.abs(ux) > 0.5 ? 1.6 : 0.5, (k * 5) & 1 ? PLANK : 0xc89c64, h.x + ux * k, y0 + 0.5, h.z + uz * k, false);
            for (let k = 3; k < L; k += 2.4) for (const s of [-0.9, 0.9]) part(0.2, 1.2, 0.2, PAL.woodDark, h.x + ux * k - uz * s, y0 + 0.4, h.z + uz * k + ux * s);
            ring(30, () => P.r + 1.4, (x, y, z, i) => (i % 3 ? part(0.22, 0.8, 0.22, PAL.woodDark, x, y + 0.4, z) : lantern(x, y, z)));
            // (una barquita amarrada)
            const bx = P.x + 6, bz = P.z + 6;
            part(2.6, 0.5, 1.2, 0xe8402e, bx, y0 + 0.2, bz); part(2.2, 0.15, 0.8, PLANK, bx, y0 + 0.45, bz, false);
            break;
        }
        case 6:
        case 3: { // Jardín: macetero de piedra a escalones lleno de flores y un puente arqueado
            part(5.4, 0.4, 5.4, 0xb8b2a8, P.x, y0 + 0.15, P.z);
            part(4.6, 0.3, 4.6, 0x7a4f2a, P.x, y0 + 0.45, P.z);
            const FL = [0xff7aa8, 0xffd23f, 0xf6f3ea, 0xc8a0f0];
            for (let i = 0; i < 28; i++) { const a = i * 2.4, r = 0.6 + (i % 7) * 0.3; part(0.4, 0.4, 0.4, FL[i % 4], P.x + Math.cos(a) * r, y0 + 0.75, P.z + Math.sin(a) * r, false); }
            part(2.4, 1, 2.4, 0xa8a398, P.x, y0 + 1.1, P.z);
            part(2, 0.3, 2, 0x4f9e3c, P.x, y0 + 1.7, P.z);
            for (let i = 0; i < 10; i++) part(0.35, 0.35, 0.35, FL[i % 4], P.x + Math.cos(i * 0.63) * 0.8, y0 + 1.95, P.z + Math.sin(i * 0.63) * 0.8, false);
            gold(P.x, y0 + 1.85, P.z, 2.2);
            // (el puente arqueado: de la orilla de enfrente de la caseta a la isla; en la 6, hacia la caseta)
            const big = V === 6, sg = big ? -1 : 1, hd = Math.hypot(P.x - h.x, P.z - h.z);
            const ux = (sg * (P.x - h.x)) / hd, uz = (sg * (P.z - h.z)) / hd, BL = big ? hd - 4 : P.r - 1.5, NK = big ? Math.round(BL * 1.4) : 16;
            for (let k = 0; k <= NK; k++) {
                const t = k / NK, s = 3 + t * BL, y = y0 + 0.3 + Math.sin(t * Math.PI) * (big ? 2.4 : 1.6);
                const x = P.x + ux * s, z = P.z + uz * s;
                part(0.7, 0.2, 2, k & 1 ? 0xd8b077 : 0xc89c64, x, y, z, false);
                if (k % 4 === 0) for (const o of [-1, 1]) part(0.18, 0.9, 0.18, PAL.barn, x - uz * o, y + 0.5, z + ux * o);
            }
            if (big) {
                // (flores en el bancal, y farolillos y setos por el borde de tierra, siguiendo la orilla)
                const { dist } = P.big, FL = [0xff7aa8, 0xffd23f, 0xf6f3ea, 0xc8a0f0];
                let n = 0;
                for (let a = 0; a < Math.PI * 2; a += 0.025) {
                    let r = P.r;
                    while (r < 70 && dist(P.x + Math.cos(a) * r, P.z + Math.sin(a) * r) > 8 - 0.7) r += 0.2;
                    if (r >= 70) continue;
                    const c = Math.cos(a), sn = Math.sin(a);
                    n++;
                    for (const k of [0.5, 1.2]) {
                        const x = P.x + c * (r + k + (n % 3) * 0.12), z = P.z + sn * (r + k);
                        if (Math.hypot(x - h.x, z - h.z) < 4.5) continue;
                        part(0.36, 0.36, 0.36, FL[(n + (k > 1 ? 2 : 0)) % 4], x, groundAt(x, z) + 0.3, z, false);
                    }
                    if (n % 16) continue;
                    const x = P.x + c * (r + 2.6), z = P.z + sn * (r + 2.6);
                    if (Math.hypot(x - h.x, z - h.z) < 6) continue;
                    if ((n / 16) % 2 < 1) lantern(x, groundAt(x, z), z); else part(1, 0.8, 1, 0x3d8a34, x, groundAt(x, z) + 0.4, z);
                }
            } else ring(16, () => P.r + 3.4, (x, y, z, i) => (i % 2 ? part(1, 0.8, 1, 0x3d8a34, x, y + 0.4, z) : lantern(x, y, z)));
            break;
        }
        case 4: { // Rocas y cascada: un risco a un lado con su salto de agua; isla de piedra
            const vx = (P.x - h.x) / Math.hypot(P.x - h.x, P.z - h.z), vz = (P.z - h.z) / Math.hypot(P.x - h.x, P.z - h.z), ux = -vz, uz = vx;
            const cx = P.x + ux * (P.r + 1.5), cz = P.z + uz * (P.r + 1.5), gy = groundAt(cx, cz);
            const side = (o) => [-uz * o, ux * o];
            [[9, 2.2, 0x8a857c], [7.6, 2, 0x9a948a], [6, 1.8, 0xa8a398], [4.2, 1.4, 0x9a948a]].reduce((y, [w, hh, col], i) => {
                const [sx, sz] = side(i % 2 ? 0.6 : -0.4);
                part(4.5 - i * 0.6, hh, w, col, cx + ux * (1 + i * 0.4) + sx, y + hh / 2, cz + uz * (1 + i * 0.4) + sz);
                return y + hh;
            }, gy);
            for (const o of [-3, 2.6]) { const [sx, sz] = side(o); part(1.6, 0.5, 1.4, 0x7a9a4a, cx + ux * 1.4 + sx, gy + 4.4, cz + uz * 1.4 + sz); }
            blossom(cx + ux * 2 + side(3.6)[0], gy + 7.4, cz + uz * 2 + side(3.6)[1], 0.6);
            // (el salto de agua y su espuma)
            const W = pond.glowMat(0x9fd4ff, 0.85), F = pond.glowMat(0xffffff, 0.9);
            for (let k = 0; k < 3; k++) part(2.4 - k * 0.4, gy + 7 - y0 - k * 0.2, 0.3, W, cx - ux * (0.2 + k * 0.15), (gy + 7 + y0) / 2, cz - uz * (0.2 + k * 0.15), false);
            for (let k = 0; k < 7; k++) part(0.5, 0.3, 0.5, F, cx - ux * (0.8 + (k % 3) * 0.5) + side(k - 3)[0] * 0.5, y0 + 0.15, cz - uz * (0.8 + (k % 3) * 0.5) + side(k - 3)[1] * 0.5, false);
            // (la isla: rocas apiladas y el pato de oro arriba)
            part(4.4, 0.8, 3.8, 0x8a857c, P.x, y0 + 0.3, P.z);
            part(3, 0.9, 2.8, 0x9a948a, P.x + 0.3, y0 + 1.1, P.z - 0.2);
            part(1.6, 0.6, 1.6, 0x7a9a4a, P.x + 0.3, y0 + 1.8, P.z - 0.2);
            gold(P.x + 0.3, y0 + 2.1, P.z - 0.2);
            ring(20, (a) => wob(P, a, 0.7) + 0.6, (x, y, z, i) => part(0.9 + (i % 3) * 0.4, 0.5 + (i % 2) * 0.4, 0.9, i % 2 ? 0x8a857c : 0xa8a398, x, y + 0.25, z));
            ring(4, (a) => wob(P, a, 0.7) + 3, (x, y, z) => lantern(x, y, z));
            break;
        }
        case 5: { // Nenúfar gigante: la isla es un nenúfar con una flor de loto y el pato dentro
            const LEAF = 0x3a9a3a, LEAF2 = 0x4fae4a;
            for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; if (i === 3) continue; part(2.6, 0.2, 1.4, i & 1 ? LEAF : LEAF2, P.x + Math.cos(a) * 2, y0 + 0.12, P.z + Math.sin(a) * 2, false).rotation.y = -a; }
            part(3.4, 0.24, 3.4, LEAF2, P.x, y0 + 0.14, P.z);
            const PET = [0xffc0d8, 0xff9ac0, 0xf6a8c8];
            for (let l = 0; l < 3; l++) for (let i = 0; i < 8; i++) {
                const a = (i / 8) * Math.PI * 2 + l * 0.4, r = 1.9 - l * 0.55;
                const m = part(1.1, 1.8 - l * 0.2, 0.4, PET[l], P.x + Math.cos(a) * r, y0 + 1 + l * 0.35, P.z + Math.sin(a) * r);
                m.rotation.y = -a + Math.PI / 2; m.rotation.x = 0.35;
            }
            part(1, 0.3, 1, 0xffd23f, P.x, y0 + 0.55, P.z, false);
            gold(P.x, y0 + 0.9, P.z, 2);
            // (muchos nenúfares, alguno con flor, y eneas en la orilla)
            for (let i = 0; i < 26; i++) {
                const a = i * 2.39996, d = 4.2 + (P.r - 5.5) * Math.sqrt((i * 0.618) % 1), x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d;
                part(1 + (i % 3) * 0.3, 0.06, 1 + (i % 3) * 0.3, i & 1 ? LEAF : LEAF2, x, y0 + 0.03, z, false);
                if (i % 3 === 0) part(0.35, 0.25, 0.35, PET[i % 3], x, y0 + 0.16, z, false);
            }
            ring(26, (a) => wob(P, a, 0.6) + 0.3, (x, y, z, i) => reeds(x, y0, z, i, true));
            ring(6, (a) => wob(P, a, 0.6) + 3, (x, y, z) => lantern(x, y, z));
            break;
        }
    }
}

// ---------- Propuesta 6: el lago grande, con la forma del prado (la 3, a lo grande) ----------
// El agua es el prado encogido unos metros desde su borde (concéntrico a su forma); la punta norte
// (menor z) se queda de césped, con la caseta en su orilla
const BIG = { M: 8, ROCK: 0.7, BED: 2.2, SOIL: 2.8, NORTH: -40 };
export function bigLake(MEADOW, zone, cells) {
    if (MEADOW.big) return;
    const L = MEADOW.ponds[0];
    // (los obstáculos: lo que no es prado alrededor, y la raya del norte)
    const xs = cells.map((c) => c[0]), zs = cells.map((c) => c[1]);
    const x0 = Math.min(...xs) - 6, x1 = Math.max(...xs) + 6, z0 = Math.min(...zs) - 6, z1 = Math.max(...zs) + 6;
    const out = [];
    for (let x = x0; x <= x1; x += 1) for (let z = z0; z <= z1; z += 1) if (!zone(x, z)) out.push([x, z]);
    const cache = new Map();
    const dist = (x, z) => {
        const key = `${Math.round(x * 2)},${Math.round(z * 2)}`;
        let d = cache.get(key);
        if (d === undefined) {
            d = z - BIG.NORTH;
            for (const [a, b] of out) { const e = Math.hypot(a - x, b - z); if (e < d) d = e; }
            cache.set(key, d);
        }
        return d;
    };
    const wet = (x, z) => zone(x, z) && dist(x, z) > BIG.M;
    // (el centro y el radio útil: el punto más hondo y su distancia a la orilla)
    let best = null;
    for (const [x, z] of cells) { const d = dist(x, z); if (!best || d > best.d) best = { x, z, d }; }
    Object.assign(L, { x: best.x, z: best.z, r: best.d - BIG.M, big: { dist, wet } });
    // La caseta: en el césped del norte, en la orilla, mirando al norte (de espaldas al agua)
    let hx = L.x, hz = BIG.NORTH - 3;
    for (let k = 0; k < 40 && !zone(hx, hz); k++) hz -= 1;
    const h = MEADOW.hut;
    Object.assign(h, { x: hx, z: hz - 1, ry: Math.PI, out: { x: 0, z: -1 } });
    MEADOW.entry = { x: hx + 6, z: hz - 8 };
    // Fuera lo que quedaba en el agua o en el bancal
    const dry = (o) => !zone(o.x, o.z) || dist(o.x, o.z) < BIG.M - BIG.SOIL - 0.6 || o.z < BIG.NORTH - 1;
    for (const k of ['caves', 'trees', 'bushes', 'deco']) MEADOW[k] = MEADOW[k].filter(dry);
    MEADOW.ponds = [L];
    MEADOW.all = MEADOW.all.filter((o) => o === L || o.hut || dry(o));
    MEADOW.big = true;
}
// Su suelo: agua (más honda lejos de la orilla), borde de piedra, bancal de flores y tierra
export function bigColor(L, x, z) {
    const d = L.big.dist(x, z), M = BIG.M, a = Math.atan2(z - L.z, x - L.x);
    if (d > M + 7) return 0x2e78c0;
    if (d > M) return chk(x, z, 0x3a8ad0, 0x4a9ad8);
    if (d > M - BIG.ROCK) return 0xb8b2a8;
    if (d > M - BIG.BED) return chk(x, z, 0x3d8a34, 0x4a9a3a); // (el bancal: verde oscuro, con sus flores encima)
    if (d > M - BIG.SOIL) return 0x7a4f2a;
    return undefined;
}
