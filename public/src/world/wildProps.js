import * as THREE from 'three';
import { box } from '../render/materials.js';
import { toXZ, hash } from './valley.js';
import { WILD_BIOMES, SPOTS, wildGround, wildLand, wCell, wX, wZ, edgeR } from './Wilds.js';

// El decorado de las islas flotantes: lo de cada bioma por su suelo (árboles, rocas, matas...), un
// sitio señalado en cada una (la cueva de hielo, el puente colgante, el humo del volcán, la
// pirámide, el barco varado, la cabaña del pantano, el templo y la seta gigante) y su clima en
// movimiento (nieve, humo, niebla y esporas). Devuelve los escondites para los patos (spots).

// Cuánto de cada cosa por isla: [cosa, cuántas, separación]
const SCATTER = {
    glacier: [['pine', 34, 4], ['crystal', 14, 3], ['drift', 14, 3]],
    peaks: [['spire', 16, 6], ['pine', 18, 4], ['boulder', 16, 3]],
    volcano: [['charred', 16, 4], ['obsidian', 16, 3], ['vent', 10, 4]],
    desert: [['cactus', 22, 4], ['rock', 12, 3], ['bones', 6, 4], ['dry', 14, 3]],
    coast: [['palm', 26, 4], ['bush', 14, 3], ['shell', 14, 2]],
    swamp: [['mangrove', 20, 5], ['dead', 8, 4], ['reeds', 26, 2], ['lily', 30, 2]],
    jungle: [['jtree', 30, 5], ['fern', 40, 2.5], ['bush', 16, 3]],
    shrooms: [['mush', 30, 4], ['autumn', 16, 5], ['mini', 30, 2]],
};

export function buildIslandProps(vm, D, isles, weather) {
    const spots = [], glows = new Map(), lights = []; // (lights: las luces de noche { x, y, z, c, s })
    const light = (x, y, z, c, s = 1) => lights.push({ x, y, z, c, s });
    let G = isles[0]; // (el grupo de la isla en la que se está poniendo: cada cosa va con su isla)
    const glow = (c, o = 0.9) => {
        const k = `${c}/${o}`;
        if (!glows.has(k)) glows.set(k, vm.own(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })));
        return glows.get(k);
    };
    const grp = (x, y, z, ry = 0, s = 1) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); G.add(g); return g; };
    const P = (g, ...a) => vm.part(g, ...a);
    // (de las medidas de una isla al mundo)
    const at = (I, lu, lv) => toXZ(I.at[0] + lu, I.at[1] + lv);

    // ---------- Las piezas: cada una en su grupo (en el suelo, en x, z) ----------
    const make = {
        pine(g, r) { // (pino nevado)
            P(g, 0.6, 1.4, 0.6, 0x6a4524, 0, 0.7, 0);
            [[3, 1.6], [2.2, 2.8], [1.4, 3.9]].forEach(([w, y]) => { P(g, w, 1.1, w, 0x2e6a3a, 0, y, 0); P(g, w * 0.8, 0.3, w * 0.8, 0xf6f8fc, 0, y + 0.65, 0); });
            return { kind: 'tree', top: 4.4 };
        },
        crystal(g, r) { // (cristales de hielo que brillan)
            for (const [x, h, a] of [[0, 2.2, 0], [0.5, 1.4, 0.4], [-0.45, 1.6, -0.35]]) { const m = P(g, 0.4, h, 0.4, glow(0xbfeaff, 0.85), x, h / 2, 0, false); m.rotation.z = a; }
        },
        drift(g, r) { P(g, 2, 0.8, 1.6, 0xf2f5fa, 0, 0.4, 0); P(g, 1.2, 0.6, 1.1, 0xe0e8f2, 0.2, 1, 0); return { kind: 'bush', top: 1.1 }; },
        spire(g, r) { // (aguja de roca con nieve en la punta)
            const h = 1 + r * 0.6;
            [[2.6, 2.4, 0xb8643a], [2, 2.4, 0xc87a4a], [1.4, 2, 0xd89a5a], [0.9, 1.6, 0x9a948a]].reduce((y, [w, hh, c]) => (P(g, w, hh * h, w, c, 0, y + (hh * h) / 2, 0), y + hh * h), 0);
            P(g, 0.95, 0.4, 0.95, 0xf2f5fa, 0, 8.4 * h + 0.2, 0);
            return { kind: 'tree', top: 8.4 * h + 0.4 };
        },
        boulder(g, r) { P(g, 1.8, 1, 1.5, 0x9a948a, 0, 0.5, 0); P(g, 1.1, 0.8, 1, 0xa8a398, 0.3, 1.3, 0); return { kind: 'bush', top: 1.4 }; },
        charred(g, r) { // (árbol quemado, con brasas)
            P(g, 0.6, 3.6, 0.6, 0x2a2226, 0, 1.8, 0);
            P(g, 1.8, 0.4, 0.4, 0x2a2226, 0.6, 3, 0);
            P(g, 0.4, 1.2, 0.4, 0x2a2226, 1.3, 3.6, 0);
            for (const [x, y] of [[1.3, 4.25], [0, 3.65]]) P(g, 0.24, 0.24, 0.24, glow(0xff7a2e), x, y, 0, false);
            return { kind: 'tree', top: 3.7 };
        },
        obsidian(g, r) { for (const [x, h] of [[0, 2.4], [0.5, 1.4], [-0.45, 1.8]]) P(g, 0.45, h, 0.45, 0x2a1e3a, x, h / 2, 0); },
        vent(g, r) { P(g, 1.4, 0.5, 1.2, 0x2a2226, 0, 0.25, 0); P(g, 0.6, 0.12, 0.6, glow(0xff8a2e), 0, 0.52, 0, false); return { kind: 'bush', top: 0.9, smoke: true }; },
        cactus(g, r) {
            const s = 0.8 + r * 0.5;
            P(g, 0.9 * s, 4 * s, 0.9 * s, 0x4a8a3a, 0, 2 * s, 0);
            P(g, 1 * s, 0.6 * s, 0.6 * s, 0x4a8a3a, 0.9 * s, 1.8 * s, 0);
            P(g, 0.6 * s, 1.4 * s, 0.6 * s, 0x4a8a3a, 1.2 * s, 2.6 * s, 0);
            P(g, 0.6 * s, 1 * s, 0.6 * s, 0x4a8a3a, -0.8 * s, 2.8 * s, 0);
            P(g, 0.3, 0.3, 0.3, 0xff9ac0, 0, 4.1 * s, 0, false);
            return { kind: 'tree', top: 4 * s };
        },
        rock(g, r) { P(g, 1.6, 1, 1.3, 0xc0643a, 0, 0.5, 0); P(g, 0.9, 0.6, 0.8, 0xd07a48, 0.2, 1.2, 0); },
        bones(g, r) { for (let i = 0; i < 4; i++) P(g, 0.14, 0.14, 1, 0xf6f3ea, (i - 1.5) * 0.3, 0.2 + Math.sin(i) * 0.12, 0, false); },
        dry(g, r) { P(g, 1.4, 0.8, 1.3, 0xa0784a, 0, 0.4, 0); for (let i = 0; i < 4; i++) P(g, 0.08, 0.6, 0.08, 0x7a5a34, Math.cos(i * 1.6) * 0.6, 0.9, Math.sin(i * 1.6) * 0.5, false); return { kind: 'bush', top: 1 }; },
        palm(g, r) {
            for (let i = 0; i < 5; i++) P(g, 0.55, 1, 0.55, i % 2 ? 0x9a6a3a : 0x8a5a34, i * 0.26, 0.5 + i, 0);
            for (const [x, z] of [[1.8, 0], [-1, 0], [0.4, 1.6], [0.4, -1.6]]) P(g, Math.abs(x) > 0.5 ? 2.4 : 0.8, 0.25, Math.abs(z) > 0.5 ? 2.4 : 0.8, 0x3d9a34, 1.04 + x * 0.6, 5.1, z * 0.6);
            P(g, 1.2, 0.4, 1.2, 0x4fae4a, 1.04, 5.3, 0);
            for (const z of [-0.3, 0.3]) P(g, 0.35, 0.35, 0.35, 0x6a4524, 1.04, 4.7, z, false);
            return { kind: 'tree', top: 5.5 };
        },
        bush(g, r) {
            const c = [0xff7aa8, 0xffd23f, 0xe8402e][(r * 3) | 0];
            P(g, 1.6, 1, 1.4, 0x2e7a2c, 0, 0.5, 0); P(g, 1, 0.6, 1, 0x3d8a34, 0.2, 1.1, 0);
            for (let i = 0; i < 4; i++) P(g, 0.2, 0.2, 0.2, c, Math.cos(i * 1.6) * 0.8, 0.8, Math.sin(i * 1.6) * 0.7, false);
            return { kind: 'bush', top: 1.1 };
        },
        shell(g, r) { P(g, 0.4, 0.12, 0.3, [0xffd8e8, 0xfff0e0, 0xf07a5a][(r * 3) | 0], 0, 0.06, 0); },
        mangrove(g, r) { // (manglar: raíces en arco y copa ancha)
            for (let i = 0; i < 4; i++) { const a = i * 1.57, m = P(g, 0.25, 2, 0.25, 0x5a4a34, Math.cos(a) * 0.9, 0.9, Math.sin(a) * 0.9); m.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); }
            P(g, 0.5, 2.4, 0.5, 0x5a4a34, 0, 2.6, 0);
            P(g, 4, 1.2, 3.6, 0x3a6a2e, 0, 4.2, 0); P(g, 2.8, 0.9, 2.6, 0x4a7a36, 0.2, 5, 0);
            for (let i = 0; i < 4; i++) P(g, 0.1, 1.4, 0.1, 0x4a6a2a, Math.cos(i * 1.7) * 1.6, 3.1, Math.sin(i * 1.7) * 1.4, false); // (musgo colgando)
            return { kind: 'tree', top: 5.5 };
        },
        dead(g, r) { P(g, 0.4, 3, 0.4, 0x6a6a5a, 0, 1.5, 0); P(g, 1.4, 0.3, 0.3, 0x6a6a5a, 0.5, 2.6, 0); P(g, 0.3, 0.3, 1.2, 0x6a6a5a, 0, 2, 0.4); },
        reeds(g, r) { for (let i = 0; i < 5; i++) P(g, 0.1, 0.9 + (i % 3) * 0.3, 0.1, i % 2 ? 0x7a8a3a : 0x5a7a2e, Math.cos(i) * 0.4, 0.5, Math.sin(i * 2) * 0.4, false); },
        lily(g, r) { P(g, 0.9, 0.06, 0.9, 0x3a8a3a, 0, 0.03, 0, false); if (r < 0.3) P(g, 0.2, 0.14, 0.2, 0xff9ac0, 0, 0.12, 0, false); },
        jtree(g, r) { // (árbol de la selva: tronco alto con raíces y copas a pisos, con lianas)
            const h = 7 + r * 4;
            P(g, 0.9, h, 0.9, 0x6a4a2a, 0, h / 2, 0);
            for (const a of [0, 2.1, 4.2]) P(g, 1.2, 0.5, 0.4, 0x6a4a2a, Math.cos(a) * 0.7, 0.25, Math.sin(a) * 0.7);
            P(g, 5, 1.2, 5, 0x1e6a2a, 0, h, 0); P(g, 3.6, 1, 3.6, 0x2a7a32, 0.3, h + 1, -0.2); P(g, 2, 0.8, 2, 0x3a8a3a, 0, h + 1.8, 0);
            for (let i = 0; i < 3; i++) P(g, 0.12, 3, 0.12, 0x3a7a2a, Math.cos(i * 2) * 2.2, h - 2, Math.sin(i * 2) * 2.2, false);
            return { kind: 'tree', top: h + 2.2 };
        },
        fern(g, r) { for (let i = 0; i < 4; i++) { const m = P(g, 1.2, 0.12, 0.35, i % 2 ? 0x3a9a40 : 0x2e8a3a, Math.cos(i * 1.57) * 0.5, 0.35, Math.sin(i * 1.57) * 0.5, false); m.rotation.y = i * 1.57; m.rotation.z = 0.3; } },
        mush(g, r) { // (seta grande: roja con motas, azul o morada)
            const s = 1 + r * 1.4, c = [0xe8402e, 0x4a6ae0, 0x9a5ae8, 0xe8b830][(r * 4) | 0];
            P(g, 0.6 * s, 2 * s, 0.6 * s, 0xfff3d6, 0, s, 0);
            P(g, 2.8 * s, 0.8 * s, 2.8 * s, c, 0, 2.3 * s, 0); P(g, 1.8 * s, 0.5 * s, 1.8 * s, c, 0, 2.9 * s, 0);
            for (let i = 0; i < 4; i++) P(g, 0.3 * s, 0.1, 0.3 * s, 0xffffff, Math.cos(i * 1.6) * 0.9 * s, 2.72 * s, Math.sin(i * 1.6) * 0.9 * s, false);
            return { kind: 'tree', top: 3.2 * s };
        },
        autumn(g, r) {
            const c = [0xe8902a, 0xc8402e, 0xe8b830][(r * 3) | 0];
            P(g, 0.7, 3.2, 0.7, 0x6a4524, 0, 1.6, 0);
            P(g, 4, 1.8, 4, c, 0, 3.8, 0); P(g, 3, 1.4, 3, mixC(c), 0.2, 5.2, -0.2); P(g, 1.6, 0.9, 1.6, c, 0, 6.2, 0);
            return { kind: 'tree', top: 6.6 };
        },
        mini(g, r) { P(g, 0.2, 0.5, 0.2, 0xfff3d6, 0, 0.25, 0, false); P(g, 0.6, 0.25, 0.6, [0xe8402e, 0x9a5ae8, 0xffd23f][(r * 3) | 0], 0, 0.6, 0); },
    };
    const mixC = (c) => ((c >> 1) & 0x7f7f7f) + 0x404040;

    // ---------- Lo esparcido por cada isla ----------
    const taken = new Set(), free = (x, z, sp) => {
        const k = `${Math.round(x / sp)},${Math.round(z / sp)}`;
        if (taken.has(k)) return false;
        taken.add(k);
        return true;
    };
    const cells = WILD_BIOMES.map(() => []);
    for (let k = 0; k < D.isl.length; k++) if (D.isl[k] >= 0) cells[D.isl[k]].push(k);
    for (const I of WILD_BIOMES) {
        G = isles[I.i];
        const ks = cells[I.i];
        let seed = I.i * 1000;
        for (const [kind, n, sp] of SCATTER[I.id]) {
            const onWater = kind === 'lily';
            let placed = 0;
            for (let t = 0; t < n * 30 && placed < n; t++) {
                const k = ks[Math.floor(hash(seed++, 1, 77) * ks.length)], x = wX(k) + (hash(seed, 2, 77) - 0.5) * 1.4, z = wZ(k) + (hash(seed, 3, 77) - 0.5) * 1.4;
                const land = wildLand(x, z), wet = !Number.isNaN(D.water[wCell(x, z)]);
                if (onWater ? !wet : !land) continue;
                if (kind === 'reeds' && !nearWater(D, x, z)) continue;
                if (!free(x, z, onWater ? 1.5 : sp * 0.7)) continue;
                const y = wildGround(x, z), r = hash(seed, 4, 77);
                const res = make[kind](grp(x, y, z, r * 6.28), r);
                if (res && res.kind) spots.push({ ...res, x, z, y, top: y + res.top, b: I.i });
                // (de noche: las setas brillan bajo el sombrero; los respiraderos, rojos)
                if (kind === 'mush') {
                    const ms = 1 + r * 1.4, c = [0x5af0ff, 0xc890ff, 0xffe07a, 0x7dff9a][(r * 4) | 0];
                    for (let q = 0; q < 3; q++) light(x + Math.cos(q * 2.1 + r * 6) * 1.25 * ms, y + 1.85 * ms, z + Math.sin(q * 2.1 + r * 6) * 1.25 * ms, c, 0.7 + r * 0.5); // (bajo el ala del sombrero)
                }
                if (kind === 'mini' && r < 0.5) light(x, y + 0.5, z, 0x9affd0, 0.4);
                if (kind === 'vent') light(x, y + 0.6, z, 0xff6a2e, 0.8);
                placed++;
            }
        }
    }

    // ---------- Los sitios señalados ----------
    const landmark = (I, lu, lv, fn) => { G = isles[I.i]; const [x, z] = at(I, lu, lv), y = wildGround(x, z) ?? I.E; return fn(x, y, z); };
    const B = Object.fromEntries(WILD_BIOMES.map((b) => [b.id, b]));
    const smokeAt = [];
    // La cueva de hielo: un arco de bloques de hielo junto al lago helado
    landmark(B.glacier, -12, -10, (x, y, z) => {
        const g = grp(x, y, z, 0.6);
        [[-2, 0], [2, 0]].forEach(([dx]) => P(g, 1.4, 4, 2, 0xbfe2f4, dx, 2, 0));
        P(g, 5.4, 1.4, 2, 0xcfeaf8, 0, 4.7, 0);
        P(g, 2.6, 3, 0.3, 0x2a4a6a, 0, 1.5, -0.6, false);
        for (const dx of [-1.6, 0, 1.6]) P(g, 0.3, 0.9, 0.3, glow(0xdff2fc, 0.8), dx, 3.6, 1, false);
        light(x, y + 1.6, z, 0x7fdcff, 1.6); // (la cueva, iluminada por dentro)
        spots.push({ kind: 'cave', x: x + Math.sin(0.6) * 1.5, z: z + Math.cos(0.6) * 1.5, y, ry: 0.6, b: B.glacier.i });
    });
    // El puente colgante sobre el cañón
    {
        G = isles[B.peaks.i];
        const I = B.peaks, [a, b2] = [SPOTS.peaks.canyon[1], SPOTS.peaks.canyon[2]], mu = (a[0] + b2[0]) / 2, mv = (a[1] + b2[1]) / 2;
        const [x0, z0] = at(I, mu - 4, mv - 8), [x1, z1] = at(I, mu + 4, mv + 8), y0 = wildGround(x0, z0) ?? I.E, y1 = wildGround(x1, z1) ?? I.E;
        const n = 12, yTop = Math.max(y0, y1);
        for (let i = 0; i <= n; i++) {
            const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, sag = Math.sin(t * Math.PI) * 1.2;
            const g = grp(x, yTop - sag, z, Math.atan2(x1 - x0, z1 - z0));
            P(g, 1.6, 0.15, 0.6, 0x9a6a3a, 0, 0, 0);
            if (i % 3 === 0) for (const s of [-0.8, 0.8]) P(g, 0.12, 1, 0.12, 0x6a4524, s, 0.5, 0, false);
            if (i % 6 === 0) light(x, yTop - sag + 1.1, z, 0xffc84a, 0.7); // (faroles)
        }
    }
    // El volcán: humo que sale del cráter (se mueve)
    { const [x, z] = at(B.volcano, 0, 0); smokeAt.push({ x, y: B.volcano.E + SPOTS.volcano.top - 3, z, r: 2.5, big: true }); }
    // La pirámide del desierto, con su puerta (escondite)
    landmark(B.desert, -2, 12, (x, y, z) => {
        const g = grp(x, y, z, 0.3);
        [[9, 0xd8b070], [7.2, 0xe0bc7c], [5.4, 0xd8b070], [3.6, 0xe0bc7c], [1.8, 0xe8c888]].forEach(([w, c], i) => P(g, w, 1.6, w, c, 0, 0.8 + i * 1.6, 0));
        P(g, 1.6, 2.2, 0.3, 0x1a120a, 0, 1.1, 4.42, false);
        P(g, 0.6, 0.6, 0.06, glow(0xffd23f, 0.9), 0, 6.2, 2.5, false);
        light(x, y + 8.6, z, 0xffd23f, 1.6); // (la baliza de la cima)
        spots.push({ kind: 'cave', x: x + Math.sin(0.3) * 5.4, z: z + Math.cos(0.3) * 5.4, y, ry: 0.3, b: B.desert.i });
    });
    // La fogata junto al oasis (de noche, la luz de los que acampan)
    landmark(B.desert, SPOTS.desert.oasis[0] + SPOTS.desert.oasis[2] + 4, SPOTS.desert.oasis[1], (x, y, z) => {
        const g = grp(x, y, z);
        for (let i = 0; i < 6; i++) P(g, 0.35, 0.3, 0.35, 0x8a857c, Math.cos(i) * 0.8, 0.15, Math.sin(i) * 0.8);
        for (const a of [0, 1.2, 2.4]) { const m = P(g, 0.18, 0.18, 1.2, 0x6a4524, 0, 0.25, 0); m.rotation.y = a; }
        P(g, 0.4, 0.5, 0.4, glow(0xff8a2e, 0.9), 0, 0.5, 0, false);
        light(x, y + 0.8, z, 0xff8a2e, 1.4);
        smokeAt.push({ x, y: y + 1, z, r: 0.2 });
    });
    // El barco varado en la playa de la isla tropical
    landmark(B.coast, -26, 10, (x, y, z) => {
        const g = grp(x, y, z, 1.1);
        P(g, 8, 1.6, 3, 0x7a4f2a, 0, 0.8, 0); P(g, 6.4, 1, 2.4, 0x9a6a3a, 0.4, 2.1, 0); P(g, 1.6, 1.2, 1.6, 0x7a4f2a, 4.2, 1.2, 0);
        const mast = P(g, 0.3, 6, 0.3, 0x6a4524, -0.6, 4.6, 0); mast.rotation.z = 0.25;
        const sail = P(g, 0.1, 3, 2.6, 0xfff3d6, -0.2, 5, 0); sail.rotation.z = 0.25;
        P(g, 1.2, 0.8, 0.1, 0x1a120a, -1.6, 0.9, 1.52, false); // (el boquete)
        P(g, 0.4, 0.5, 0.4, 0x6a4524, 4.2, 2.1, 0); light(x + Math.cos(1.1) * 4.2, y + 2.3, z - Math.sin(1.1) * 4.2, 0xffb84a, 1); // (el farolillo de popa)
        spots.push({ kind: 'cave', x: x + Math.sin(1.1) * 2.5, z: z + Math.cos(1.1) * 2.5, y, ry: 1.1, b: B.coast.i });
    });
    // La cabaña del pantano, sobre pilotes
    landmark(B.swamp, 4, -4, (x, y, z) => {
        const g = grp(x, y, z, 2.2);
        for (const [dx, dz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) P(g, 0.3, 1.6, 0.3, 0x4a3a24, dx, 0.8, dz);
        P(g, 4, 0.3, 4, 0x6a5a3a, 0, 1.7, 0); P(g, 3.2, 2.2, 3.2, 0x7a6a44, 0, 2.95, 0);
        [[4, 0.5], [3, 0.5], [1.6, 0.5]].reduce((yy, [w, h]) => (P(g, w, h, w, 0x8a7a3a, 0, yy + h / 2, 0), yy + h), 4.05);
        P(g, 0.9, 1.3, 0.12, 0x1a120a, 0, 2.5, 1.62, false); P(g, 0.6, 0.5, 0.06, glow(0xffd23f, 0.9), 1, 3.1, 1.62, false);
        P(g, 0.3, 1, 0.3, 0x5a5a5a, 1, 5.2, -0.8); // (chimenea)
        smokeAt.push({ x: x + 1, y: y + 5.8, z: z - 0.8, r: 0.4 });
        light(x + Math.cos(2.2) * 1.62, y + 3.1, z - Math.sin(2.2) * 1.62, 0xffd23f, 1.1); // (su ventana)
        spots.push({ kind: 'cave', x: x + Math.sin(2.2) * 2.6, z: z + Math.cos(2.2) * 2.6, y, ry: 2.2, b: B.swamp.i });
    });
    // El templo de la selva, en lo alto de la meseta: a escalones, con escalera, musgo y su puerta
    landmark(B.jungle, SPOTS.jungle.plateau[0] + 2, SPOTS.jungle.plateau[1] + 2, (x, y, z) => {
        const g = grp(x, y, z, 0.8);
        [[10, 0x8a8a6a], [8, 0x9a9a7a], [6, 0x8a8a6a], [4, 0x9a9a7a]].forEach(([w, c], i) => P(g, w, 1.8, w, c, 0, 0.9 + i * 1.8, 0));
        P(g, 2.4, 2.2, 2.4, 0x7a7a5a, 0, 8.3, 0);
        for (let i = 0; i < 4; i++) P(g, 2, 0.4, 1, 0xa8a888, 0, 0.6 + i * 1.8, 5 - i);
        for (const [dx, dz] of [[-4.6, -2], [3.2, 4.2], [-2.8, 3.6]]) P(g, 1.6, 0.3, 1.2, 0x4a8a3a, dx, 1.95, dz, false);
        P(g, 1.2, 1.6, 0.1, 0x1a120a, 0, 8.1, 1.25, false);
        // (antorchas en las esquinas de arriba y a los lados de la escalera)
        for (const [dx, dz, h] of [[-4.6, -4.6, 7.4], [4.6, -4.6, 7.4], [-4.6, 4.6, 7.4], [4.6, 4.6, 7.4], [-1.4, 5.4, 1.2], [1.4, 5.4, 1.2]]) {
            P(g, 0.2, 0.9, 0.2, 0x5a3a24, dx, h, dz, false);
            const c = Math.cos(0.8), sn = Math.sin(0.8);
            light(x + dx * c + dz * sn, y + h + 0.7, z - dx * sn + dz * c, 0xff9a2e, 1);
        }
        spots.push({ kind: 'cave', x: x + Math.sin(0.8) * 6, z: z + Math.cos(0.8) * 6, y, ry: 0.8, b: B.jungle.i });
    });
    // La seta gigante del bosque, con un corro de setas alrededor y una puerta en el pie
    landmark(B.shrooms, 0, 0, (x, y, z) => {
        const g = grp(x, y, z, 0);
        P(g, 2.4, 8, 2.4, 0xfff3d6, 0, 4, 0);
        P(g, 10, 2, 10, 0xe8402e, 0, 8.6, 0); P(g, 7, 1.4, 7, 0xe8402e, 0, 10.2, 0); P(g, 3.6, 0.8, 3.6, 0xe8402e, 0, 11.2, 0);
        for (let i = 0; i < 8; i++) P(g, 1, 0.2, 1, 0xffffff, Math.cos(i * 0.8) * 3.6, 9.65, Math.sin(i * 0.8) * 3.6, false);
        P(g, 1, 1.6, 0.1, 0x6a4524, 0, 0.8, 1.22, false); P(g, 0.4, 0.4, 0.06, glow(0xffd23f, 0.9), 0.6, 2.2, 1.22, false);
        for (let i = 0; i < 6; i++) light(x + Math.cos(i * 1.05) * 4.2, y + 7.4, z + Math.sin(i * 1.05) * 4.2, 0x7dfff0, 1.2); // (bajo el sombrero, a la redonda)
        for (let i = 0; i < 9; i++) { const a = i * 0.7, gg = grp(x + Math.cos(a) * 9, y, z + Math.sin(a) * 9, a); make.mini(gg, (i % 3) / 3); gg.scale.setScalar(2); }
        spots.push({ kind: 'cave', x, z: z + 1.6, y, ry: 0, b: B.shrooms.i });
    });

    vm.bake(isles);

    // ---------- El clima, en movimiento ----------
    const o = new THREE.Object3D();
    // (la nieve del glaciar)
    const gl = B.glacier, flakes = new THREE.InstancedMesh(box(1, 1, 1), glow(0xffffff, 0.9), 90);
    flakes.frustumCulled = false;
    const fl = Array.from({ length: 90 }, (_, i) => { const a = hash(i, 1, 3) * 6.28, r = Math.sqrt(hash(i, 2, 3)) * gl.R * 0.9, [x, z] = at(gl, Math.cos(a) * r, Math.sin(a) * r); return [x, gl.E + hash(i, 3, 3) * 20, z, hash(i, 4, 3) * 6]; });
    // (el humo: del volcán, de los respiraderos y de la chimenea del pantano)
    for (const s of spots) if (s.smoke) smokeAt.push({ x: s.x, y: s.top, z: s.z, r: 0.3 });
    const NS = 70, smoke = new THREE.InstancedMesh(box(1, 1, 1), vm.own(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false })), NS);
    smoke.frustumCulled = false;
    const sm = Array.from({ length: NS }, (_, i) => ({ src: smokeAt[i % smokeAt.length], t: hash(i, 5, 3) }));
    const cs = new THREE.Color();
    sm.forEach((p, i) => smoke.setColorAt(i, cs.setHex(p.src.big ? (i % 2 ? 0x8a8286 : 0x6a6266) : 0xd8d4cc)));
    // (la niebla del pantano: losas planas y claras que van a la deriva)
    const sw = B.swamp, fog = new THREE.InstancedMesh(box(1, 1, 1), vm.own(new THREE.MeshBasicMaterial({ color: 0xe8f0e0, transparent: true, opacity: 0.28, depthWrite: false })), 14);
    fog.frustumCulled = false;
    const fg = Array.from({ length: 14 }, (_, i) => ({ lu: (hash(i, 6, 3) - 0.5) * sw.R * 1.2, lv: (hash(i, 7, 3) - 0.5) * sw.R * 1.2, w: 6 + hash(i, 8, 3) * 6 }));
    // (las esporas del bosque de setas: motas que suben brillando)
    const sh = B.shrooms, spores = new THREE.InstancedMesh(box(1, 1, 1), glow(0xffe07a, 0.85), 50);
    spores.frustumCulled = false;
    const sp = Array.from({ length: 50 }, (_, i) => { const a = hash(i, 9, 3) * 6.28, r = Math.sqrt(hash(i, 10, 3)) * sh.R * 0.8, [x, z] = at(sh, Math.cos(a) * r, Math.sin(a) * r); return [x, z, hash(i, 11, 3) * 8, hash(i, 12, 3) * 6]; });
    // (la arena del desierto: ráfagas que barren el suelo)
    const de = B.desert, sand = new THREE.InstancedMesh(box(1, 1, 1), glow(0xf0d292, 0.8), 70);
    sand.frustumCulled = false;
    const sd = Array.from({ length: 70 }, (_, i) => ({ lv: (hash(i, 13, 3) - 0.5) * de.R * 1.4, t: hash(i, 14, 3), y: 0.3 + hash(i, 15, 3) * 2.2, sp: 0.12 + hash(i, 16, 3) * 0.1 }));
    // (las hojas de la selva: caen dando vueltas)
    const ju = B.jungle, leaves = new THREE.InstancedMesh(box(1, 1, 1), vm.own(new THREE.MeshBasicMaterial({ color: 0xffffff })), 50);
    leaves.frustumCulled = false;
    const lf = Array.from({ length: 50 }, (_, i) => { const a = hash(i, 17, 3) * 6.28, r = Math.sqrt(hash(i, 18, 3)) * ju.R * 0.85, [x, z] = at(ju, Math.cos(a) * r, Math.sin(a) * r); leaves.setColorAt(i, cs.setHex([0x3a9a40, 0x7ac83a, 0xc8b83a][i % 3])); return [x, z, hash(i, 19, 3) * 10, hash(i, 20, 3) * 6]; });
    // (la espuma alrededor de la isla tropical: salpica por su borde)
    const co = B.coast, spray = new THREE.InstancedMesh(box(1, 1, 1), glow(0xffffff, 0.85), 60);
    spray.frustumCulled = false;
    const spr = Array.from({ length: 60 }, (_, i) => ({ a: (i / 60) * 6.283, t: hash(i, 21, 3) }));
    // ---------- De noche ----------
    // Las luces (un núcleo y su halo, que tiembla) y, sobre el glaciar, la aurora; en el pantano,
    // luciérnagas
    const core = new THREE.InstancedMesh(box(1, 1, 1), vm.own(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })), Math.max(1, lights.length));
    const halo = new THREE.InstancedMesh(box(1, 1, 1), vm.own(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })), Math.max(1, lights.length));
    core.frustumCulled = halo.frustumCulled = false;
    lights.forEach((L, i) => {
        core.setColorAt(i, cs.setHex(L.c)); halo.setColorAt(i, cs.setHex(L.c));
        o.position.set(L.x, L.y, L.z); o.scale.setScalar(0.42 * L.s); o.rotation.set(0, 0, 0); o.updateMatrix(); core.setMatrixAt(i, o.matrix);
    });
    const AUR = [0x5aff9a, 0x5af0ff, 0x9a7aff], aurora = new THREE.InstancedMesh(box(1, 1, 1), vm.own(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })), 72);
    aurora.frustumCulled = false;
    for (let i = 0; i < 72; i++) aurora.setColorAt(i, cs.setHex(AUR[Math.floor(i / 24)]));
    const NF = 40, flies = new THREE.InstancedMesh(box(1, 1, 1), vm.own(new THREE.MeshBasicMaterial({ color: 0xd8ff7a, transparent: true, opacity: 0, depthWrite: false })), NF);
    flies.frustumCulled = false;
    const ff = Array.from({ length: NF }, (_, i) => { const a = hash(i, 22, 3) * 6.28, r = Math.sqrt(hash(i, 23, 3)) * sw.R * 0.85, [x, z] = at(sw, Math.cos(a) * r, Math.sin(a) * r); return [x, z, hash(i, 24, 3) * 6]; });
    weather.add(flakes, smoke, fog, spores, sand, leaves, spray, core, halo, aurora, flies);

    function update(dt, time, night = 0) {
        // (la arena, a ráfagas: va y viene de un lado a otro de la isla)
        const gust = 0.5 + 0.5 * Math.sin(time * 0.4);
        sd.forEach((p, i) => {
            p.t = (p.t + dt * p.sp * (0.5 + gust)) % 1;
            const [x, z] = at(de, (p.t - 0.5) * de.R * 1.6, p.lv + Math.sin(time * 2 + i) * 0.6), g = wildGround(x, z);
            o.position.set(x, (g ?? de.E) + p.y, z); o.scale.set(0.5 + gust * 0.6, 0.08, 0.1); o.rotation.set(0, 0.785, 0); o.updateMatrix();
            if (g == null) o.scale.setScalar(0), o.updateMatrix();
            sand.setMatrixAt(i, o.matrix);
        });
        sand.instanceMatrix.needsUpdate = true;
        lf.forEach((p, i) => {
            p[2] -= dt * 1.1;
            if (p[2] < 0) p[2] += 10;
            const g = wildGround(p[0], p[1]) ?? ju.E;
            o.position.set(p[0] + Math.sin(time * 0.9 + p[3]) * 1.2, g + 1 + p[2], p[1] + Math.cos(time * 0.7 + p[3]) * 1.2);
            o.scale.set(0.4, 0.04, 0.25); o.rotation.set(time * 2 + p[3], time + i, 0); o.updateMatrix(); leaves.setMatrixAt(i, o.matrix);
        });
        leaves.instanceMatrix.needsUpdate = true;
        spr.forEach((p, i) => {
            const t = (time * 0.5 + p.t) % 1, r = edgeR(co, p.a) + 0.5 + t * 1.5, [x, z] = at(co, Math.cos(p.a) * r, Math.sin(p.a) * r);
            o.position.set(x, co.E - 0.2 + Math.sin(t * Math.PI) * 1.6, z); o.scale.setScalar(0.35 * (1 - t) + 0.05); o.rotation.set(0, 0, 0); o.updateMatrix(); spray.setMatrixAt(i, o.matrix);
        });
        spray.instanceMatrix.needsUpdate = true;
        // (de noche: las luces, que tiemblan; la aurora, ondeando; las luciérnagas; el humo, teñido)
        core.material.opacity = night;
        halo.material.opacity = night * 0.45;
        core.visible = halo.visible = aurora.visible = flies.visible = night > 0.02;
        smoke.material.color.setRGB(1, 1 - night * 0.35, 1 - night * 0.55);
        if (night > 0.02) {
            lights.forEach((L, i) => {
                o.position.set(L.x, L.y, L.z); o.scale.setScalar(L.s * (1.5 + Math.sin(time * 9 + i * 1.7) * 0.15 + Math.sin(time * 23 + i) * 0.08)); o.rotation.set(0, 0, 0); o.updateMatrix(); halo.setMatrixAt(i, o.matrix);
            });
            halo.instanceMatrix.needsUpdate = true;
            aurora.material.opacity = night * 0.32;
            for (let i = 0; i < 72; i++) {
                const band = Math.floor(i / 24), k = (i % 24) / 23, [x, z] = at(gl, (k - 0.5) * gl.R * 2.4, -gl.R * 0.6 + band * 9 + Math.sin(k * 5 + time * 0.35 + band) * 7);
                o.position.set(x, gl.E + 40 + band * 3 + Math.sin(k * 7 + time * 0.6) * 2, z); o.scale.set(gl.R * 0.11, 9 + Math.sin(k * 9 + time + band) * 3, 0.4); o.rotation.set(0, 0.785, 0); o.updateMatrix(); aurora.setMatrixAt(i, o.matrix);
            }
            aurora.instanceMatrix.needsUpdate = true;
            flies.material.opacity = night;
            ff.forEach((p, i) => {
                const on = Math.sin(time * 2.4 + p[2] * 3) > 0.2, g = wildGround(p[0], p[1]) ?? sw.E;
                o.position.set(p[0] + Math.sin(time * 0.5 + p[2]) * 2, g + 0.8 + Math.sin(time * 1.3 + i) * 0.5, p[1] + Math.cos(time * 0.4 + p[2]) * 2); o.scale.setScalar(on ? 0.16 : 0); o.rotation.set(0, 0, 0); o.updateMatrix(); flies.setMatrixAt(i, o.matrix);
            });
            flies.instanceMatrix.needsUpdate = true;
        }
        fl.forEach((p, i) => {
            p[1] -= dt * 1.6;
            if (p[1] < gl.E) p[1] += 22;
            o.position.set(p[0] + Math.sin(time * 0.8 + p[3]) * 0.6, p[1], p[2] + Math.cos(time * 0.6 + p[3]) * 0.5);
            o.scale.setScalar(0.18); o.rotation.set(0, 0, 0); o.updateMatrix(); flakes.setMatrixAt(i, o.matrix);
        });
        flakes.instanceMatrix.needsUpdate = true;
        sm.forEach((p, i) => {
            const S = p.src, life = S.big ? 9 : 4, t = ((time / life + p.t) % 1);
            o.position.set(S.x + Math.sin(i * 2.3) * S.r * (1 + t) + t * (S.big ? 10 : 2), S.y + t * (S.big ? 26 : 5), S.z + Math.cos(i * 1.7) * S.r * (1 + t));
            o.scale.setScalar((S.big ? 2.2 + t * 6 : 0.4 + t * 1.2) * Math.min(1, (1 - t) * 3)); o.rotation.set(0, i, 0); o.updateMatrix(); smoke.setMatrixAt(i, o.matrix);
        });
        smoke.instanceMatrix.needsUpdate = true;
        fg.forEach((p, i) => {
            const [x, z] = at(sw, p.lu + Math.sin(time * 0.05 + i) * 6, p.lv + Math.cos(time * 0.04 + i * 2) * 6);
            o.position.set(x, sw.E + 1.2 + (i % 3) * 0.5, z); o.scale.set(p.w, 0.4, p.w * 0.7); o.rotation.set(0, i, 0); o.updateMatrix(); fog.setMatrixAt(i, o.matrix);
        });
        fog.instanceMatrix.needsUpdate = true;
        sp.forEach((p, i) => {
            const t = (time * 0.08 + p[3]) % 1, y = (wildGround(p[0], p[1]) ?? sh.E) + 0.5 + t * 8;
            o.position.set(p[0] + Math.sin(time + i) * 0.6, y, p[1] + Math.cos(time * 0.7 + i) * 0.6); o.scale.setScalar(0.14 * Math.min(1, (1 - t) * 4)); o.updateMatrix(); spores.setMatrixAt(i, o.matrix);
        });
        spores.instanceMatrix.needsUpdate = true;
    }
    return { spots, update };
}

function nearWater(D, x, z) {
    for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) { const k = wCell(x + dx, z + dz); if (k >= 0 && !Number.isNaN(D.water[k])) return true; }
    return false;
}
