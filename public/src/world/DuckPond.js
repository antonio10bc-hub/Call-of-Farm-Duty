import * as THREE from 'three';
import { VoxelModel } from '../render/VoxelModel.js';
import { box, toon, outline, OUTLINE } from '../render/materials.js';
import { Settings } from '../core/Settings.js';
import { PAL } from '../content/palette.js';
import { PondCare } from './PondCare.js';
import { bigLake, bigColor, deckAt } from './BigLake.js';
// Contorno de cada rareza (art bible §1.3): raro agua, épico violeta, legendario oro, mítico rojo
// granero con un segundo contorno de oro
const RARITY_INK = [PAL.water, PAL.violet, PAL.gold, PAL.barn];
const SPARKLE = [0, 1, 3, 5]; // (destellos por segundo de cada rareza)
import { REGIONS, G, GN, cellX, cellZ, cellIndex, regionAt, groundAt, isWater, toXZ, VW } from './valley.js';
import { CIRCUITS, RARITY, MEDALS, BIOMES, TIER_DUCKS, circuitPath, rollDuck } from '../content/ducks.js';

// El prado de los patos (la margen este, la parcela de PRONTO), en coordenadas del mundo.
// Hasta la bomba es un terreno abandonado; después, un prado idílico: estanques, hierba verde con
// flores y escondites (matas, árboles y cuevas) de los que los patos salen y a los que vuelven,
// como bichos salvajes. Aquí también: la bandada del lago (con la bomba), la seta de la explosión,
// los aros de salida de los circuitos (de su color, orientados) y sus aros (unidos en orden por
// una estela de puntos), el lazo y el pato que se monta.
const K = VW / 150; // (la escala del boceto del valle)
const mixHex = (a, b, k) => {
    const c = (s) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
    return (c(16) << 16) | (c(8) << 8) | c(0);
};
const WHITE = 0xf6f3ea, ORANGE = 0xf08a1e, INK = 0x2a1a0e, GOLD = 0xffd23f;
const FLOCK = { body: WHITE, head: WHITE, wing: 0xd8d4c8, beak: ORANGE, size: 1 };
const MAX = 12; // patos de especie en el prado a la vez (y, por rareza, su cap)
const RING_BOX = new THREE.BoxGeometry(0.4, 0.7, 0.4); // (cada trozo de un aro)
export const RING_R = 3.2, START_R = 4.4; // (radio de los aros y de los de salida)
const FLOW = { n: 8, len: 14, speed: 0.45 }; // (el flujo de los aros de salida: puntos por hilo, largo y velocidad)
const REF = 24; // (la punta de un pato raro con W: BOOST en DuckRide; con ella se miden las medallas)
const SHOW_N = 8; // (patos en el estanque de exhibición)
// Lo que se ve de lejos crece (en el render de pocos píxeles, un aro a 100 m es un punto): de 1 a
// max, a partir de near metros
const farK = (d, near, max) => Math.min(max, Math.max(1, d / near));

export const SE = REGIONS.findIndex((r) => r.place === 'se');
const CELLS = [];
for (let k = 0; k < GN * GN; k++) if (G.reg[k] === SE && !G.water[k]) CELLS.push(k);
const inZone = (x, z) => regionAt(x, z) === SE && !isWater(x, z);
const CX = CELLS.reduce((s, k) => s + cellX(k), 0) / CELLS.length, CZ = CELLS.reduce((s, k) => s + cellZ(k), 0) / CELLS.length;
const nearest = (x, z, ok = () => true) => CELLS.filter((k) => ok(cellX(k), cellZ(k))).reduce((b, k) => (b < 0 || Math.hypot(cellX(k) - x, cellZ(k) - z) < Math.hypot(cellX(b) - x, cellZ(b) - z) ? k : b), -1);
const k0 = nearest(CX, CZ);
export const POND_AT = { x: cellX(k0), z: cellZ(k0) }; // (el centro del prado)

const BX = Object.fromEntries(BIOMES.map((b) => [b.id, b.i])); // (BX.snow, BX.lava...: su índice en BIOMES)

// ---------- El prado limpio: dónde va cada cosa (siempre igual: con su semilla) ----------
const seeded = (a) => () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
// Una pradera con un lago grande en medio (el de exhibición: MEADOW.ponds[0]) y, en su orilla, la
// caseta de los patos, con la puerta hacia donde se llega (MEADOW.entry, delante de ella). Alrededor,
// árboles en flor (en su copa se posan patos), matas de flores (de ellas asoman), troncos huecos
// (sus cuevas) y adornos. Todo, del estilo de la pradera de flores (b: su bioma en BIOMES, para el
// decorado); sus escondites no son de ningún bioma (los patos de todos salen aquí hasta que se
// abran las Tierras Salvajes)
export const MEADOW = (() => {
    const rnd = seeded(4242), b = BX.flowers;
    const all = [], far = (x, z, m) => all.every((o) => Math.hypot(o.x - x, o.z - z) > o.room + m);
    const ring = (x, z, r) => Array.from({ length: 16 }, (_, i) => [x + Math.cos(i * 0.393) * r, z + Math.sin(i * 0.393) * r]).every(([a, c]) => inZone(a, c));
    const add = (o) => { o.b = b; all.push(o); return o; };
    // n cosas a room de lo ya puesto (y lo suyo: room), donde ok(x, z)
    const place = (n, room, ok, make) => {
        const out = [];
        for (let tries = 0; out.length < n && tries < 4000; tries++) {
            const k = CELLS[(rnd() * CELLS.length) | 0], x = cellX(k) + (rnd() - 0.5) * 1.6, z = cellZ(k) + (rnd() - 0.5) * 1.6;
            if (!ok(x, z) || !far(x, z, room)) continue;
            const o = add({ x, z, ...make(x, z) });
            o.room = o.room ?? room;
            out.push(o);
        }
        return out;
    };
    // El lago: el más grande que quepa, lo más cerca del centro del prado
    let lake = null;
    for (let r = 13; r >= 4 && !lake; r -= 0.5) {
        const ks = CELLS.filter((k) => ring(cellX(k), cellZ(k), r + 2.5)).sort((a, c) => Math.hypot(cellX(a) - CX, cellZ(a) - CZ) - Math.hypot(cellX(c) - CX, cellZ(c) - CZ));
        if (ks.length) lake = add({ x: cellX(ks[0]), z: cellZ(ks[0]), r, room: r + 1.5, lake: true });
    }
    // La caseta: en la orilla que mira al centro del prado (con prado de sobra delante); mira hacia
    // fuera del lago
    let hut = null, best = -1e9;
    const toC = Math.atan2(CZ - lake.z, CX - lake.x);
    for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2, d = lake.r + 2.2, x = lake.x + Math.cos(a) * d, z = lake.z + Math.sin(a) * d;
        if (!ring(x, z, 3)) continue;
        let room = 0;
        while (room < 10 && inZone(x + Math.cos(a) * (room + 3), z + Math.sin(a) * (room + 3))) room++;
        const score = (room >= 10 ? 10 : room - 20) + Math.cos(a - toC) * 5;
        if (score > best) { best = score; hut = { x, z, a }; }
    }
    hut = add({ x: hut.x, z: hut.z, ry: Math.atan2(Math.cos(hut.a), Math.sin(hut.a)), out: { x: Math.cos(hut.a), z: Math.sin(hut.a) }, room: 4, hut: true });
    // (el sitio de llegar: delante de la caseta y a un lado, para ver el lago al llegar)
    const side = { x: -hut.out.z, z: hut.out.x }, at = (k) => ({ x: hut.x + hut.out.x * 7.5 + side.x * k, z: hut.z + hut.out.z * 7.5 + side.z * k });
    const entry = [11, -11, 8, -8, 5, -5, 0].map(at).find((p) => ring(p.x, p.z, 1.5)) || at(0);
    all.push({ x: entry.x, z: entry.z, room: 2.5 }); // (el sitio de llegar, despejado)
    const pond2 = place(1, 4, (x, z) => ring(x, z, 4.5), () => ({ r: 2.6, room: 4 }));
    const caves = place(2, 6, (x, z) => ring(x, z, 3.2), (x, z) => ({ ry: Math.atan2(lake.x - x, lake.z - z), room: 3.6 }));
    const trees = place(11, 3.5, (x, z) => ring(x, z, 2.2), () => ({ s: 0.85 + rnd() * 0.35, room: 2.2 }));
    const bushes = place(16, 2, (x, z) => ring(x, z, 1.3), () => ({ s: 1 + rnd() * 0.5, v: rnd(), room: 1.2 }));
    const deco = place(8, 2, (x, z) => ring(x, z, 1), () => ({ s: 0.7 + rnd() * 0.6, v: rnd(), k: (rnd() * 2) | 0, room: 0.9 }));
    return { ponds: [lake, ...pond2], hut, caves, trees, bushes, deco, all, entry };
})();
export const inWater = (x, z) => MEADOW.ponds.some((p) => (p.big ? p.big.wet(x, z) : Math.hypot(x - p.x, z - p.z) < p.r));
// (el lago grande, con la forma del prado: BigLake.js)
bigLake(MEADOW, inZone, CELLS.map((k) => [cellX(k), cellZ(k)]));
// Por dónde andan los patos y a qué altura (main.js lo amplía a las islas al abrirse las Tierras
// Salvajes): ground(x, z), walk(x, z) y biome(x, z): el bioma de los patos que salen ahí (o null:
// de todos, el prado antes de las islas)
export const PW = { ground: groundAt, walk: (x, z) => inPond(x, z), biome: () => null };
// Se puede pisar: el prado, sin el agua de sus estanques
export const inPond = (x, z) => inZone(x, z) && !inWater(x, z);
// Lo alto del puente del lago o de su isla (null: fuera): a pie se sube a ellos
export const onDeck = (x, z) => deckAt(MEADOW.ponds[0], x, z);
// (a pie: el suelo, con el puente; y por dónde se anda, también por él)
export const footGround = (ground) => (x, z) => { const d = onDeck(x, z); return d == null ? ground(x, z) : Math.max(d, ground(x, z)); };
export const footWalk = (walk) => (x, z) => onDeck(x, z) != null || (walk(x, z) && !inWater(x, z));

// El suelo de cada bioma (a manchas grandes, como la hierba del valle) y el de sus estanques:
// agua y orilla (las Tierras Salvajes los usarán; el prado es de pradera)
export const GROUND = {
    snow: [0xf2f5fa, 0xe4ebf4, 0xd6e0ee, 0xfbfcff],
    peaks: [0x9a948a, 0x8a857c, 0xa8a398, 0x7c776f],
    lava: [0x3a3034, 0x2e282c, 0x463a3a, 0x342a2c],
    desert: [0xe8c47e, 0xdeb46c, 0xf0d292, 0xd4a862],
    flowers: [0x6cc04a, 0x78cc52, 0x62b444, 0x86d45a],
    beach: [0xf4e2b0, 0xecd69c, 0xf8eccc, 0xe8d090],
};
export const POOL = {
    snow: { w: [0x5aa8d8, 0x6ab8e4], rim: [0xd8eef8, 0xc4e2f4] },
    peaks: { w: [0x2e6a9a, 0x3a78a8], rim: [0x6a665e, 0x7a766e] },
    lava: { w: [0xf08a1e, 0xffa02e], rim: [0x6a2a1e, 0x1e1a1e] },
    desert: { w: [0x2ec4b0, 0x3ad0c0], rim: [0x8ab84a, 0x9ac85a] },
    flowers: { w: [0x3a9ad8, 0x4aa8e0], rim: [0x4f9e3c, 0x5aae3c] },
    beach: { w: [0x2ec4d0, 0x4ad8e0], rim: [0xf6f3ea, 0xe4f4f6] },
};
// El suelo de un bioma en un punto (sin sus estanques)
export function biomeGround(id, x, z) {
    const c = Math.floor(x), r = Math.floor(z), h = ((c * 7 + r * 3) % 3) * 0.4, G4 = GROUND[id];
    if (id === 'desert') return G4[Math.abs(Math.floor(Math.sin(x * 0.45 + Math.sin(z * 0.2) * 1.5) * 2 + h)) % 4]; // (rizos de duna)
    if (id === 'lava' && Math.abs(Math.sin(x * 0.16 + Math.sin(z * 0.19) * 2.4)) < 0.16) return (c + r) & 1 ? 0xe8502e : 0xff7a2e; // (grietas al rojo)
    if (id === 'peaks' && Math.sin(x * 0.4) + Math.sin(z * 0.37 + x * 0.1) > 1.5) return 0x7a9a4a; // (musgo)
    const n = Math.sin(x * 0.21) + Math.sin(z * 0.17 + x * 0.05) + h;
    return G4[Math.abs(Math.floor(n * 1.3)) % 4];
}
const LAKE_W = [0x3a8ad0, 0x4a9ad8], LAKE_DEEP = 0x2e78c0, SHORE = [0xe8d49a, 0xf0dca8];
// El color del suelo limpio (o null: fuera del prado): la pradera, el lago (más hondo en medio,
// con su playita de arena) y el estanque pequeño
export function lushColor(x, z) {
    if (regionAt(x, z) !== SE) return null;
    const v = bigColor(MEADOW.ponds[0], x, z);
    if (v !== undefined) return v;
    const c = Math.floor(x), r = Math.floor(z);
    for (const p of MEADOW.ponds) {
        const d = Math.hypot(x - p.x, z - p.z), P = POOL.flowers;
        if (p.lake) {
            if (d < p.r * 0.55) return LAKE_DEEP;
            if (d < p.r) return LAKE_W[(c + r) & 1];
            if (d < p.r + 1.8) return SHORE[(c + r) & 1];
            continue;
        }
        if (d < p.r) return P.w[(c + r) & 1];
        if (d < p.r + 1.2) return P.rim[(c + r) & 1];
    }
    return biomeGround('flowers', x, z);
}


// Los aros de un circuito en el mundo: { x, y, z } (por encima del suelo de alrededor). Se suavizan
// para que ningún aro pida un giro de más de TURN_MAX respecto al tramo anterior
const TURN_MAX = (50 * Math.PI) / 180;
const ringFloor = (x, z) => {
    let g = 0;
    for (const [dx, dz] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) g = Math.max(g, groundAt(x + dx, z + dz));
    return g;
};
// El giro en b (radianes) al ir de a a b y de b a c
export function ringTurn(a, b, c) {
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = c.x - b.x, vy = c.y - b.y, vz = c.z - b.z;
    const d = Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz) || 1;
    return Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy + uz * vz) / d)));
}
export function circuitRings(c) {
    const rings = circuitPath(c).map(([u, v, up]) => {
        const [x, z] = toXZ(u * K, v * K);
        return { x, y: ringFloor(x, z) + c.h + up, z };
    });
    // Cada aro con un giro brusco se acerca poco a poco al punto medio de sus vecinos (el primero
    // y el último no se mueven), sin bajar nunca de su altura mínima sobre el suelo
    for (let it = 0; it < 400; it++) {
        let ok = true;
        for (let k = 1; k < rings.length - 1; k++) {
            const a = rings[k - 1], b = rings[k], n = rings[k + 1];
            if (ringTurn(a, b, n) <= TURN_MAX) continue;
            ok = false;
            b.x += ((a.x + n.x) / 2 - b.x) * 0.15;
            b.z += ((a.z + n.z) / 2 - b.z) * 0.15;
            b.y = Math.max(b.y + ((a.y + n.y) / 2 - b.y) * 0.15, ringFloor(b.x, b.z) + c.h * 0.6);
        }
        if (ok) break;
    }
    return rings;
}
// Su aro de salida: un poco antes del primer aro, de cara a él (n: hacia dónde se cruza)
export function circuitStart(c, rings = circuitRings(c)) {
    // (en la línea del primer tramo, también en altura: el primer aro no pide giro)
    const a = rings[0], b = rings[1], d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1;
    const x = a.x - ((b.x - a.x) / d) * 14, z = a.z - ((b.z - a.z) / d) * 14, y = Math.max(a.y - ((b.y - a.y) / d) * 14, groundAt(x, z) + 5);
    const n = new THREE.Vector3(a.x - x, a.y - y, a.z - z).normalize();
    return { x, y, z, n };
}

export class DuckPond extends VoxelModel {
    constructor(outlineColor) {
        super(outlineColor);
        this.open = false;
        this.ducks = []; // los de especie: { def, m, state, spot, x, z, y, ... }
        this.flock = []; // la bandada del lago (no se cazan)
        this.flight = null; // la cinemática: la bandada en el aire
        this.bomb = null;
        this.cloud = null; // la seta de la explosión
        this.glow = new Map();
        this.spawnT = 0;
        this.onFx = null; // (kind, x, y, z): main.js pone las partículas
        this.meadow = null;
        // Los aros de salida de los circuitos (de su color, de cara al primer aro)
        this.rings = CIRCUITS.map((c) => circuitRings(c));
        // Los tiempos de las medallas de cada circuito (oro, plata, bronce): lo largo de su
        // recorrido (del aro de salida a la meta) entre la punta de un pato raro, por su factor
        this.par = CIRCUITS.map((c, i) => {
            const len = this.curve(circuitStart(c, this.rings[i]), this.rings[i]).getLength();
            return MEDALS.map((m) => Math.round((len / REF) * m.k * 2) / 2);
        });
        this.unlocked = () => true; // (main.js: qué circuitos están abiertos)
        this.starts = CIRCUITS.map((c, i) => {
            const at = circuitStart(c, this.rings[i]), g = this.ringModel(c.color, START_R, 40, 0.85);
            const inner = this.ringModel(0xffffff, START_R - 0.7, 28, 0.5);
            g.add(inner);
            // Su flujo: tres hilos de puntos que lo cruzan en el sentido de entrada (girando con él)
            const flow = new THREE.InstancedMesh(box(1, 1, 1), this.glowMat(c.color, 0.6), FLOW.n * 3);
            flow.frustumCulled = false;
            g.add(flow);
            g.position.set(at.x, at.y, at.z);
            g.lookAt(at.x + at.n.x, at.y + at.n.y, at.z + at.n.z);
            g.visible = false;
            this.root.add(g);
            return { g, inner, flow, at, c };
        });
        this.ringGroup = new THREE.Group();
        this.root.add(this.ringGroup);
        this.active = null; // { i, k, t, meshes, rings, trail, ghost }
        this.show = []; // los del estanque de exhibición: { def, m, a, r, sp }
        this.has = null; // (main.js) has(id): si ya se tiene esa especie
        this.force = () => null; // (main.js) la rareza que tiene que salir (la suerte garantizada)
        this.onRare = null; // (main.js) sale un legendario o un mítico
        this.onOpen = null; // (main.js) se abre el prado (y se llena el estanque de exhibición)
        this.pops = []; // aros que revientan al pasarlos
        // El lazo: su lazada (un aro de cubitos) y la cuerda hasta la mano
        this.loop = new THREE.Group();
        for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            this.part(this.loop, 0.16, 0.16, 0.16, 0xc8955a, Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6, false);
        }
        this.loop.visible = false;
        this.root.add(this.loop);
        this.rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), this.own(new THREE.LineBasicMaterial({ color: 0x9a6a3a })));
        this.rope.visible = false;
        this.rope.frustumCulled = false;
        this.root.add(this.rope);
        this.rider = null;
        this.care = new PondCare(this); // (el estanque: farolillos y los botones de comida y juguete)
    }

    glowMat(color, opacity, own = false) {
        const make = () => this.own(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
        if (own) return make();
        const key = `${color}/${opacity}`;
        if (!this.glow.has(key)) this.glow.set(key, make());
        return this.glow.get(key);
    }

    // Los aros de salida: los de los circuitos abiertos, con el prado abierto y sin ningún circuito
    // en marcha
    showStarts() {
        for (const s of this.starts) s.g.visible = this.open && !this.active && this.unlocked(s.c.i);
    }

    // La curva suave del aro de salida por cada aro en orden (la de la estela)
    curve(st, rings) {
        return new THREE.CatmullRomCurve3([st, ...rings].map((r) => new THREE.Vector3(r.x, r.y, r.z)), false, 'centripetal');
    }

    // Un aro de cubitos brillantes en el plano XY (se cruza por su eje z)
    ringModel(color, r, n, opacity, mat = this.glowMat(color, opacity)) {
        const g = new THREE.Group();
        for (let j = 0; j < n; j++) {
            const a = (j / n) * Math.PI * 2, m = new THREE.Mesh(RING_BOX, mat);
            m.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
            m.rotation.z = a;
            g.add(m);
        }
        g.userData.mat = mat;
        return g;
    }

    // Un pato (mira hacia +x): cuerpo, alas (que baten), cola, cabeza con pico y ojos y, según su
    // especie, collar, cresta, penacho y aura. s: la escala
    model(def, s = 1.9 * def.size) {
        // (el contorno, del mismo grosor que el del resto del mundo: si no, crece con el pato y en los
        // grandes se ve tosco; quien pida otro, como la Patodex, pone el suyo en outlineW)
        const own = this.outlineW;
        if (own === undefined) this.outlineW = OUTLINE / s;
        const g = new THREE.Group(), body = new THREE.Group();
        g.add(body);
        this.part(body, 0.62, 0.32, 0.4, def.body, 0, 0.12, 0);
        this.part(body, 0.2, 0.18, 0.26, def.body, -0.34, 0.24, 0);
        const head = new THREE.Group();
        head.position.set(0.26, 0.42, 0);
        this.part(head, 0.26, 0.26, 0.24, def.head, 0, 0, 0);
        this.part(head, 0.16, 0.07, 0.12, def.beak, 0.19, -0.02, 0, false);
        for (const z of [-1, 1]) this.part(head, 0.04, 0.05, 0.03, INK, 0.07, 0.05, z * 0.12, false);
        body.add(head);
        const wings = [-1, 1].map((side) => {
            const w = new THREE.Group();
            w.position.set(-0.02, 0.24, side * 0.2);
            this.part(w, 0.4, 0.08, 0.26, def.wing, -0.04, 0, side * 0.13);
            body.add(w);
            return { w, side };
        });
        for (const p of def.parts || []) this.dress(p, def, body, head, wings);
        if (def.glow) {
            const aura = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.65), this.glowMat(GOLD, 0.22));
            aura.position.set(0, 0.25, 0);
            body.add(aura);
        }
        g.scale.setScalar(s);
        if (Settings.art && Settings.artRarity && RARITY_INK[def.tier] !== undefined) this.rarityInk(g, def.tier); // (los de la cinemática no tienen rareza)
        this.outlineW = own;
        return { g, body, head, wings };
    }

    // Lo que lleva cada especie de su bioma (en las medidas del pato: cuerpo de 0,62 × 0,32 × 0,4,
    // cabeza de 0,26 a (0,26, 0,42); mira hacia +x). Lo que brilla (lava, hielo, runas, alas de
    // hada) va sin contorno y con material que no se apaga de noche
    dress(p, def, body, head, wings) {
        const P = (g, w, h, d, c, x, y, z, o = true) => this.part(g, w, h, d, c, x, y, z, o);
        const acc = def.acc, dark = mixHex(def.body, INK, 0.35), side = [-1, 1];
        switch (p) {
            case 'scarf': // (bufanda: la vuelta al cuello y la punta colgando)
                P(body, 0.24, 0.08, 0.31, acc, 0.24, 0.3, 0);
                P(body, 0.07, 0.2, 0.06, acc, 0.16, 0.2, 0.18);
                P(body, 0.07, 0.04, 0.065, WHITE, 0.16, 0.12, 0.18, false);
                break;
            case 'ruff': // (pechera de plumón y mejillas)
                P(body, 0.14, 0.18, 0.34, WHITE, 0.3, 0.12, 0);
                for (const z of side) P(head, 0.1, 0.08, 0.04, WHITE, 0.02, -0.07, z * 0.13, false);
                break;
            case 'ice': // (cresta de cristales de hielo)
                [[0, 0.24, 0.07], [-0.07, 0.2, 0.06], [0.05, 0.15, 0.05]].forEach(([x, h, w], i) => {
                    const m = P(head, w, h, w, this.glowMat(acc, 0.9), x - 0.02, 0.13 + h / 2, (i - 1) * 0.05, false);
                    m.rotation.z = (i - 1) * -0.3;
                });
                break;
            case 'fur': // (el yeti: mechones de pelo por todo el cuerpo)
                for (const z of side) for (const x of [-0.2, 0, 0.2]) P(body, 0.14, 0.12, 0.05, mixHex(def.body, 0xffffff, 0.3), x, 0.08 + Math.abs(x) * 0.2, z * 0.22, false);
                for (const x of [-0.18, 0.02]) P(body, 0.16, 0.06, 0.3, mixHex(def.body, 0x9fd4ff, 0.25), x, 0.31, 0, false);
                P(head, 0.3, 0.08, 0.28, mixHex(def.body, 0xffffff, 0.3), -0.01, 0.15, 0);
                break;
            case 'plates': // (placas de roca en el lomo, más oscuras)
                for (const [x, w] of [[-0.18, 0.16], [0, 0.18], [0.16, 0.12]]) P(body, w, 0.07, 0.32, dark, x, 0.31, 0);
                break;
            case 'horns': // (cuernos de cabra montés, hacia atrás)
                for (const z of side) {
                    P(head, 0.06, 0.12, 0.06, acc, -0.02, 0.18, z * 0.09);
                    P(head, 0.12, 0.06, 0.06, acc, -0.1, 0.24, z * 0.1);
                    P(head, 0.05, 0.08, 0.05, acc, -0.16, 0.19, z * 0.1, false);
                }
                break;
            case 'moss': // (musgo en el lomo, con una florecilla)
                P(body, 0.24, 0.05, 0.22, 0x6a9a3a, -0.06, 0.37, 0, false);
                P(body, 0.05, 0.05, 0.05, 0xffd23f, -0.02, 0.41, 0.04, false);
                break;
            case 'golem': // (el gólem: rocas en los hombros y runas que brillan)
                for (const z of side) P(body, 0.22, 0.2, 0.16, dark, 0.04, 0.28, z * 0.22);
                P(body, 0.5, 0.035, 0.41, this.glowMat(acc, 0.9), -0.02, 0.06, 0, false);
                P(body, 0.035, 0.2, 0.41, this.glowMat(acc, 0.9), -0.12, 0.14, 0, false);
                for (const z of side) P(head, 0.045, 0.05, 0.03, this.glowMat(acc, 1), 0.075, 0.05, z * 0.125, false);
                break;
            case 'cracks': // (grietas al rojo por el cuerpo y las alas)
                P(body, 0.035, 0.26, 0.41, this.glowMat(acc, 0.95), 0.12, 0.12, 0, false);
                P(body, 0.035, 0.18, 0.41, this.glowMat(acc, 0.95), -0.14, 0.1, 0, false);
                P(body, 0.4, 0.035, 0.41, this.glowMat(acc, 0.95), -0.02, 0.02, 0, false);
                for (const { w, side: z } of wings) P(w, 0.3, 0.02, 0.03, this.glowMat(acc, 0.95), -0.04, 0.045, z * 0.18, false);
                break;
            case 'flame': // (cresta de fuego: naranja abajo, amarilla arriba)
                P(head, 0.1, 0.14, 0.08, this.glowMat(0xff7a2e, 0.95), -0.03, 0.2, 0, false);
                P(head, 0.07, 0.12, 0.06, this.glowMat(0xffb02e, 0.95), -0.06, 0.3, 0, false);
                P(head, 0.04, 0.08, 0.04, this.glowMat(0xffe07a, 0.95), -0.04, 0.38, 0, false);
                break;
            case 'embers': // (brasas que flotan sobre el lomo)
                for (const [x, y, z] of [[-0.2, 0.46, 0.08], [0.04, 0.52, -0.06], [-0.08, 0.6, 0]]) P(body, 0.05, 0.05, 0.05, this.glowMat(acc, 0.9), x, y, z, false);
                break;
            case 'phoenix': // (el fénix: cola de llamas y puntas de las alas de oro)
                for (const [z, h, c] of [[-0.07, 0.32, 0xff7a2e], [0, 0.46, 0xffb02e], [0.07, 0.32, 0xff7a2e]]) P(body, 0.08, h, 0.06, this.glowMat(c, 0.95), -0.44, 0.24 + h / 2, z, false);
                for (const { w, side: z } of wings) P(w, 0.14, 0.09, 0.27, this.glowMat(acc, 0.95), -0.24, 0, z * 0.13, false);
                break;
            case 'spots': // (manchas de camuflaje de arena)
                for (const [x, y] of [[-0.18, 0.18], [0.02, 0.06], [0.16, 0.2], [-0.06, 0.24]]) P(body, 0.08, 0.06, 0.405, dark, x, y, 0, false);
                break;
            case 'ears': // (orejas grandes de fénec, con lo de dentro rosa)
                for (const z of side) {
                    P(head, 0.06, 0.24, 0.1, def.head, -0.04, 0.24, z * 0.08);
                    P(head, 0.02, 0.16, 0.06, acc, -0.005, 0.24, z * 0.08, false);
                }
                break;
            case 'shades': // (gafas de sol)
                P(head, 0.08, 0.07, 0.275, INK, 0.08, 0.05, 0, false);
                for (const z of side) P(head, 0.03, 0.02, 0.02, WHITE, 0.1, 0.07, z * 0.139, false);
                break;
            case 'nemes': // (la esfinge: tocado a rayas de oro y azul)
                P(head, 0.3, 0.08, 0.3, GOLD, -0.02, 0.14, 0);
                for (const z of side) {
                    P(head, 0.14, 0.28, 0.04, GOLD, -0.04, -0.06, z * 0.15);
                    for (const y of [0.02, -0.1]) P(head, 0.145, 0.04, 0.045, acc, -0.04, y, z * 0.15, false);
                }
                P(head, 0.04, 0.1, 0.04, acc, 0.12, 0.2, 0, false);
                break;
            case 'flower': { // (una flor en la cabeza: pétalos y su botón)
                const c = def.parts.includes('fairy') ? 0xffffff : mixHex(acc, 0xffffff, 0.2);
                for (const [x, z] of [[0.06, 0], [-0.06, 0], [0, 0.06], [0, -0.06]]) P(head, 0.07, 0.04, 0.07, c, x - 0.02, 0.15, z + 0.05, false);
                P(head, 0.06, 0.06, 0.06, 0xffd23f, -0.02, 0.17, 0.05, false);
                break;
            }
            case 'leaves': // (corona de hojas)
                for (const z of [-0.1, 0, 0.1]) P(head, 0.1, 0.04, 0.06, 0x5aae3c, -0.08, 0.15, z, false);
                for (const z of side) P(body, 0.22, 0.04, 0.08, 0x4f9e3c, -0.24, 0.3, z * 0.1, false);
                break;
            case 'bee': // (rayas de abejorro y antenas)
                for (const x of [-0.16, 0.06]) P(body, 0.08, 0.33, 0.41, acc, x, 0.12, 0, false);
                for (const z of side) {
                    P(head, 0.03, 0.14, 0.03, acc, 0.02, 0.2, z * 0.06, false);
                    P(head, 0.05, 0.05, 0.05, acc, 0.03, 0.28, z * 0.06, false);
                }
                break;
            case 'fairy': // (alas de mariposa que brillan: baten con las suyas)
                for (const { w, side: z } of wings) {
                    P(w, 0.3, 0.02, 0.36, this.glowMat(acc, 0.55), -0.08, 0.04, z * 0.36, false);
                    P(w, 0.18, 0.02, 0.22, this.glowMat(0xc8a0f0, 0.55), -0.28, 0.04, z * 0.26, false);
                }
                break;
            case 'float': { // (flotador a rayas, por la cintura)
                const c = mixHex(def.acc, 0xc8402e, 0.6);
                for (let i = 0; i < 10; i++) {
                    const a = (i / 10) * Math.PI * 2;
                    P(body, 0.16, 0.12, 0.16, i % 2 ? WHITE : c, Math.cos(a) * 0.38, 0.04, Math.sin(a) * 0.3, false);
                }
                break;
            }
            case 'coconut': // (medio coco por sombrero)
                P(head, 0.3, 0.1, 0.3, 0x6a4524, -0.01, 0.17, 0);
                P(head, 0.31, 0.03, 0.31, 0xfff3d6, -0.01, 0.11, 0, false);
                P(head, 0.05, 0.12, 0.05, 0x4fae4a, -0.01, 0.28, 0, false);
                break;
            case 'coral': // (ramas de coral)
                for (const [x, z, h] of [[0, 0, 0.26], [-0.08, 0.06, 0.18], [-0.06, -0.07, 0.2]]) {
                    P(head, 0.05, h, 0.05, acc, x - 0.02, 0.13 + h / 2, z, false);
                    P(head, 0.08, 0.04, 0.04, acc, x + 0.01, 0.13 + h * 0.7, z, false);
                }
                break;
            case 'fin': // (el tiburón: la aleta en el lomo y la de la cola)
                P(body, 0.22, 0.2, 0.06, acc, -0.06, 0.4, 0);
                P(body, 0.12, 0.14, 0.06, acc, -0.12, 0.56, 0);
                P(body, 0.06, 0.1, 0.06, acc, -0.16, 0.66, 0, false);
                P(body, 0.08, 0.2, 0.05, acc, -0.46, 0.34, 0);
                break;
            case 'lilyhat': // (un nenúfar por sombrero, con su flor)
                P(head, 0.34, 0.04, 0.32, acc, -0.01, 0.15, 0);
                P(head, 0.08, 0.06, 0.08, 0xff9ac0, 0.04, 0.19, 0.05, false);
                break;
            case 'reeds': // (juncos que le salen del lomo)
                for (const [x, z, h] of [[-0.12, 0.08, 0.34], [-0.2, -0.06, 0.26], [-0.04, -0.1, 0.22]]) {
                    P(body, 0.04, h, 0.04, 0x6a8a3a, x, 0.28 + h / 2, z, false);
                    P(body, 0.06, 0.1, 0.06, 0x7a5a34, x, 0.28 + h, z, false);
                }
                break;
            case 'wisp': // (fuegos fatuos: bolitas verdes que flotan alrededor)
                for (const [x, y, z] of [[0.3, 0.55, 0.22], [-0.3, 0.6, -0.2], [0, 0.75, 0.05]]) P(body, 0.09, 0.09, 0.09, this.glowMat(acc, 0.85), x, y, z, false);
                P(head, 0.275, 0.03, 0.275, this.glowMat(acc, 0.6), 0, -0.13, 0, false);
                break;
            case 'croc': // (el caimán: cresta de escamas por el lomo y hocico largo)
                for (let i = 0; i < 5; i++) P(body, 0.07, 0.1 + (i % 2) * 0.05, 0.08, acc, 0.2 - i * 0.12, 0.34, 0);
                P(head, 0.24, 0.08, 0.16, acc, 0.24, -0.06, 0);
                for (const z of side) P(head, 0.04, 0.04, 0.02, 0xfff3d6, 0.3, -0.11, z * 0.07, false);
                break;
            case 'parrot': { // (plumas largas de colores en la cola)
                const C = BIOMES[def.biome].colors.map((c) => c[0]);
                [[-0.06, 0.4, 0], [0, 0.5, 2], [0.06, 0.36, 3]].forEach(([z, h, ci]) => P(body, 0.06, h, 0.05, C[(ci + def.n) % C.length], -0.44, 0.18 + h / 2, z, false));
                P(head, 0.06, 0.1, 0.06, C[(def.n + 1) % C.length], -0.04, 0.17, 0, false);
                break;
            }
            case 'toucan': // (pico enorme de tucán, naranja con la punta negra)
                P(head, 0.3, 0.14, 0.14, acc, 0.26, -0.02, 0);
                P(head, 0.06, 0.12, 0.13, INK, 0.43, -0.03, 0, false);
                P(head, 0.3, 0.03, 0.145, 0xffd23f, 0.26, 0.05, 0, false);
                break;
            case 'jaguar': // (manchas de jaguar)
                for (const [x, y] of [[-0.2, 0.2], [-0.04, 0.08], [0.12, 0.2], [-0.12, 0.02], [0.2, 0.06]]) P(body, 0.06, 0.06, 0.405, acc, x, y, 0, false);
                for (const z of side) P(head, 0.05, 0.05, 0.265, acc, -0.04, 0.06, 0, false);
                break;
            case 'quetzal': // (el quetzal: cola larguísima que brilla y cresta)
                for (const [z, len] of [[-0.05, 0.9], [0.05, 1.1]]) {
                    const m = P(body, len, 0.04, 0.08, this.glowMat(acc, 0.9), -0.3 - len / 2, 0.18, z, false);
                    m.rotation.z = 0.25;
                }
                for (let i = 0; i < 3; i++) P(head, 0.06, 0.12 + i * 0.03, 0.06, this.glowMat(acc, 0.9), -0.02 - i * 0.06, 0.18 + i * 0.02, 0, false);
                break;
        }
    }

    // El contorno, del color de su rareza (cambia el color, no el grosor); el mítico, además, con un
    // segundo contorno de oro por fuera
    rarityInk(g, tier) {
        const R = (this.rarityMats = this.rarityMats || RARITY_INK.map((c) => this.own(outline(c))));
        const gold = (this.goldHull = this.goldHull || this.own(outline(PAL.gold)));
        const hulls = [];
        g.traverse((o) => o.isMesh && o.material === this.outlineMat && hulls.push(o));
        for (const o of hulls) {
            o.material = R[tier];
            if (tier === 3 && o.geometry.parameters) {
                const p = o.geometry.parameters, w = this.outlineW ?? OUTLINE, h = new THREE.Mesh(box(p.width + w * 2, p.height + w * 2, p.depth + w * 2), gold);
                o.add(h);
            }
        }
    }

    // Aleteo: k de 0 (plegadas) a 1 (batiendo); t, el reloj
    flap(m, k, t) {
        const a = k > 0 ? Math.sin(t * 22) * 1.1 * k + 0.3 * k : 0;
        for (const { w, side } of m.wings) w.rotation.x = side * -a;
    }

    // ---------- La cinemática: la bandada (con la bomba), la explosión y el prado ----------
    // La bomba de dibujos: una bola negra de cubos con su mecha encendida (grande: 3 de ancho) y
    // la cuerda que la cuelga de las patas del pato
    bombModel() {
        const g = new THREE.Group();
        for (const [w, h, d] of [[3, 2.2, 2.2], [2.2, 3, 2.2], [2.2, 2.2, 3], [2.6, 2.6, 2.6]]) this.part(g, w, h, d, 0x2e2a30, 0, 0, 0);
        this.part(g, 0.9, 0.5, 0.9, 0x6a6a6a, 0, 1.6, 0);
        this.part(g, 0.18, 0.7, 0.18, 0xc8955a, 0.15, 2.1, 0, false);
        const spark = this.part(g, 0.36, 0.36, 0.36, 0xffd23f, 0.2, 2.5, 0, false);
        this.part(g, 0.5, 0.5, 0.1, 0xffffff, -0.7, 0.6, 1.5, false); // (el brillo)
        const rope = this.part(g, 0.08, 2.2, 0.08, 0x9a6a3a, 0, 3.0, 0, false);
        Object.assign(g.userData, { spark, rope });
        return g;
    }

    // lifeDucks: los patos del lago que se van (se esconden y salen sus copias, con alas); hover:
    // el punto sobre el prado donde dan vueltas. El primero lleva la bomba
    takeOff(lifeDucks, hover) {
        this.hover = hover;
        this.flight = lifeDucks.map((d, i) => {
            const m = this.model(FLOCK), p = d.g.position;
            m.g.position.copy(p);
            this.root.add(m.g);
            d.gone = true;
            d.g.visible = false;
            return { m, from: p.clone(), a: (i / lifeDucks.length) * Math.PI * 2, delay: i * 0.25, t: 0, phase: 'go' };
        });
        this.bomb = { g: this.bombModel(), state: 'carried', vy: 0, carrier: this.flight[0] };
        this.root.add(this.bomb.g);
    }

    // La bandada (dur: lo que dura el viaje hasta el prado). Devuelve su centro (para la cámara),
    // si ya dan vueltas todos, si ya han bajado y dónde cae la bomba (boom) al tocar el suelo
    updateFlight(dt, time, dur) {
        if (!this.flight) return null;
        const c = new THREE.Vector3(), H = this.hover, out = { center: c, circling: true, landed: true, boom: null };
        for (const f of this.flight) {
            f.t += dt;
            f.a += dt * 0.7;
            const cx = H.x + Math.cos(f.a) * 7, cz = H.z + Math.sin(f.a) * 7, cy = H.y + Math.sin(f.a * 2) * 0.8;
            let x, y, z, to;
            if (f.phase === 'go') {
                const k = Math.min(1, Math.max(0, (f.t - f.delay) / dur)), e = k * k * (3 - 2 * k);
                x = f.from.x + (cx - f.from.x) * e; z = f.from.z + (cz - f.from.z) * e;
                y = f.from.y + (cy - f.from.y) * e + Math.sin(k * Math.PI) * 10;
                to = [cx - f.from.x, cz - f.from.z];
                if (k >= 1) f.phase = 'circle';
                out.circling = false;
                f.m.body.rotation.z = k < 0.5 ? 0.35 * (1 - k * 2) : 0; // (sube con el pico arriba)
            } else if (f.phase === 'circle') {
                x = cx; y = cy; z = cz;
                to = [-Math.sin(f.a), Math.cos(f.a)];
                f.m.body.rotation.z = 0;
            } else {
                const k = Math.min(1, f.t / 1.8), e = k * k * (3 - 2 * k);
                x = f.from.x + (f.to.x - f.from.x) * e; z = f.from.z + (f.to.z - f.from.z) * e;
                y = f.from.y + (f.to.y - f.from.y) * e;
                to = [f.to.x - f.from.x, f.to.z - f.from.z];
                if (k < 1) out.landed = false;
                f.m.body.rotation.z = -0.3 * (1 - k); // (baja planeando)
            }
            if (f.phase !== 'down') out.landed = false;
            f.m.g.position.set(x, y, z);
            f.m.g.rotation.y = Math.atan2(-to[1], to[0]);
            this.flap(f.m, f.phase === 'down' && f.t > 1.8 ? 0 : 1, time + f.delay);
            c.add(f.m.g.position);
        }
        c.divideScalar(this.flight.length);
        // La bomba: colgada del primero (balanceándose) o cayendo
        const B = this.bomb;
        if (B) {
            B.g.userData.spark.scale.setScalar(0.7 + Math.random() * 0.8);
            if (B.state === 'carried') {
                const p = B.carrier.m.g.position;
                B.g.position.set(p.x, p.y - 4.3, p.z);
                B.g.rotation.set(Math.sin(time * 3) * 0.12, time * 0.5, Math.cos(time * 2.6) * 0.1);
            } else {
                B.vy -= 26 * dt;
                B.g.position.y += B.vy * dt;
                B.g.rotation.x += dt * 2;
                const g = groundAt(B.g.position.x, B.g.position.z);
                if (B.g.position.y < g + 1.2) {
                    B.g.removeFromParent();
                    out.boom = { x: B.g.position.x, y: g, z: B.g.position.z };
                    this.bomb = null;
                }
            }
        }
        return out;
    }

    // Suelta la bomba (la cuerda se queda con el pato)
    dropBomb() {
        if (!this.bomb) return null;
        this.bomb.state = 'fall';
        this.bomb.vy = 0;
        this.bomb.g.userData.rope.visible = false;
        return this.bomb.g.position;
    }

    // Que bajen: cada uno a un sitio del prado
    landFlock() {
        if (!this.flight) return;
        for (const f of this.flight) {
            const to = this.freeSpot();
            f.from = f.m.g.position.clone();
            f.to = { x: to.x, y: groundAt(to.x, to.z), z: to.z };
            f.phase = 'down';
            f.t = 0;
        }
    }

    // Ya en el suelo: la bandada se queda allí paseando
    land() {
        if (!this.flight) return;
        for (const f of this.flight) this.flock.push(this.walker(null, f.m, f.to.x, f.to.z));
        this.flight = null;
    }

    // La seta: bola de fuego, columna y sombrero que crecen, pasan a humo y se van; y la onda
    // que se abre por el suelo
    boom(at) {
        const g = new THREE.Group(), puffs = [];
        g.position.set(at.x, at.y, at.z);
        g.scale.setScalar(1.6); // (grande: se ve desde lejos)
        const puff = (x, y, z, s, kind) => {
            const mat = this.glowMat(0xffffff, 1, true);
            const m = new THREE.Mesh(box(1, 1, 1), mat);
            m.rotation.y = Math.random() * 3;
            g.add(m);
            puffs.push({ m, mat, s, kind, x, y, z, j: Math.random() });
        };
        for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) puff(Math.cos(k * 2.1 + i) * 1.1, 1 + i * 1.5, Math.sin(k * 2.1 + i) * 1.1, 2.4 - i * 0.08, 'stem');
        for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2;
            puff(Math.cos(a) * 5, 14 + Math.sin(i * 1.7) * 0.6, Math.sin(a) * 5, 4.4, 'cap');
            if (i % 2) puff(Math.cos(a) * 2.6, 16.4, Math.sin(a) * 2.6, 4, 'cap');
        }
        puff(0, 17.4, 0, 4.6, 'cap');
        for (let i = 0; i < 18; i++) {
            const a = (i / 18) * Math.PI * 2;
            puff(Math.cos(a) * 3, 0.8, Math.sin(a) * 3, 2.6, 'skirt');
        }
        const wave = this.ringModel(0xfff0c0, 1, 48, 0.9, this.glowMat(0xfff0c0, 0.9, true));
        wave.rotation.x = Math.PI / 2;
        wave.position.y = 0.6;
        g.add(wave);
        this.root.add(g);
        this.cloud = { g, puffs, wave, t: 0 };
        this.updateCloud(0);
    }

    updateCloud(dt) {
        const C = this.cloud;
        if (!C) return;
        C.t += dt;
        const t = C.t, grow = Math.min(1, t / 1.6), e = 1 - (1 - grow) ** 3, fade = Math.max(0, Math.min(1, (t - 3.4) / 2.2));
        for (const p of C.puffs) {
            // (del blanco ardiendo al naranja y al humo gris; cada bola, a su ritmo)
            const k = Math.min(1, t / (2.2 + p.j * 1.2));
            p.mat.color.copy(FIRE).lerp(MID, Math.min(1, k * 2)).lerp(p.kind === 'stem' ? SMOKE2 : SMOKE, Math.max(0, k * 2 - 1));
            p.mat.opacity = 1 - fade;
            const rise = p.kind === 'skirt' ? 1 : e, sp = p.kind === 'skirt' ? 1 + t * 0.5 : p.kind === 'cap' ? 0.4 + e * 0.6 : 1;
            p.m.position.set(p.x * sp, p.y * rise + fade * 4, p.z * sp);
            p.m.scale.setScalar(p.s * (0.3 + e * 0.7) * (1 + fade * 0.6) * (1 + Math.sin(t * 3 + p.j * 6) * 0.05));
        }
        const w = Math.min(1, t / 1.2);
        C.wave.scale.setScalar(1 + w * 28);
        C.wave.userData.mat.opacity = 0.9 * (1 - w);
        if (fade >= 1) {
            C.g.removeFromParent();
            for (const p of C.puffs) p.mat.dispose();
            this.cloud = null;
        }
    }

    // ---------- El prado limpio: cada bioma con su decorado ----------
    buildMeadow() {
        if (this.meadow) return;
        const M = (this.meadow = new THREE.Group());
        const at = (x, z) => groundAt(x, z), id = (o) => BIOMES[o.b].id;
        const grp = (x, z, ry = 0) => {
            const g = new THREE.Group();
            g.position.set(x, at(x, z), z);
            g.rotation.y = ry;
            M.add(g);
            return g;
        };
        const glow = (c, o = 0.95) => this.glowMat(c, o);
        // Árboles (en su copa se posan patos): top, la altura de la copa
        for (const t of MEADOW.trees) {
            const s = t.s, g = grp(t.x, t.z, t.x), P = (...a) => this.part(g, ...a);
            switch (id(t)) {
                case 'snow': // (pino nevado)
                    P(0.6 * s, 1.4 * s, 0.6 * s, 0x6a4524, 0, 0.7 * s, 0);
                    [[3.2, 1.6], [2.4, 2.9], [1.5, 4.1]].forEach(([w, y]) => {
                        P(w * s, 1.2 * s, w * s, 0x2e6a3a, 0, y * s, 0);
                        P(w * 0.8 * s, 0.35 * s, w * 0.8 * s, 0xf6f8fc, 0, (y + 0.7) * s, 0);
                    });
                    t.top = g.position.y + 4.95 * s;
                    break;
                case 'peaks': // (pico de roca alto, a escalones, con nieve en la punta)
                    [[3, 2.4, 0x7c776f, 0, 0], [2.4, 2.4, 0x8a857c, 0.2, -0.1], [1.8, 2.2, 0x9a948a, 0.1, 0.1], [1.2, 1.8, 0xa8a398, 0.25, 0]].reduce((y, [w, h, col, x, z]) => (P(w * s, h * s, w * s, col, x * s, (y + h / 2) * s, z * s), y + h), 0);
                    P(1.25 * s, 0.5 * s, 1.25 * s, 0xf2f5fa, 0.25 * s, 8.8 * s, 0);
                    P(0.7 * s, 0.5 * s, 0.7 * s, 0xf6f8fc, 0.25 * s, 9.3 * s, 0);
                    P(1.2 * s, 0.3 * s, 0.8 * s, 0x7a9a4a, -0.9 * s, 2.5 * s, 0.6 * s, false);
                    t.top = g.position.y + 9.55 * s;
                    break;
                case 'lava': // (árbol quemado, con brasas en las ramas)
                    P(0.6 * s, 3.6 * s, 0.6 * s, 0x2a2226, 0, 1.8 * s, 0);
                    P(1.8 * s, 0.4 * s, 0.4 * s, 0x2a2226, 0.6 * s, 3 * s, 0);
                    P(0.4 * s, 1.2 * s, 0.4 * s, 0x2a2226, 1.3 * s, 3.6 * s, 0);
                    P(0.4 * s, 0.4 * s, 1.6 * s, 0x2a2226, 0, 2.4 * s, -0.6 * s);
                    for (const [x, y, z] of [[1.3, 4.25, 0], [0, 3.65, 0], [0, 2.4, -1.35]]) P(0.22, 0.22, 0.22, glow(0xff7a2e), x * s, y * s, z * s, false);
                    t.top = g.position.y + 3.65 * s;
                    break;
                case 'desert': // (cactus de brazos)
                    P(0.9 * s, 4 * s, 0.9 * s, 0x4a8a3a, 0, 2 * s, 0);
                    P(1 * s, 0.6 * s, 0.6 * s, 0x4a8a3a, 0.9 * s, 1.8 * s, 0);
                    P(0.6 * s, 1.4 * s, 0.6 * s, 0x4a8a3a, 1.2 * s, 2.6 * s, 0);
                    P(0.6 * s, 0.6 * s, 0.9 * s, 0x4a8a3a, 0, 2.4 * s, -0.8 * s);
                    P(0.6 * s, 1 * s, 0.6 * s, 0x4a8a3a, 0, 3 * s, -1.1 * s);
                    P(0.3, 0.3, 0.3, 0xff9ac0, 1.2 * s, 3.4 * s, 0, false);
                    t.top = g.position.y + 4 * s;
                    break;
                case 'beach': // (palmera inclinada, con cocos)
                    for (let i = 0; i < 5; i++) P(0.55 * s, 1 * s, 0.55 * s, i % 2 ? 0x9a6a3a : 0x8a5a34, i * 0.28 * s, (0.5 + i) * s, 0);
                    for (const [x, z] of [[1.8, 0], [-1, 0], [0.4, 1.6], [0.4, -1.6]]) P(Math.abs(x) > 0.5 ? 2.4 * s : 0.8 * s, 0.25 * s, Math.abs(z) > 0.5 ? 2.4 * s : 0.8 * s, 0x3d9a34, (1.12 + x * 0.6) * s, 5.1 * s, z * 0.6 * s);
                    P(1.2 * s, 0.4 * s, 1.2 * s, 0x4fae4a, 1.12 * s, 5.3 * s, 0);
                    for (const z of [-0.3, 0.3]) P(0.35, 0.35, 0.35, 0x6a4524, 1.12 * s, 4.7 * s, z * s, false);
                    t.top = g.position.y + 5.5 * s;
                    break;
                default: // (la pradera: árbol en flor)
                    P(0.7 * s, 3.2 * s, 0.7 * s, 0x7a4f2a, 0, 1.6 * s, 0);
                    P(4 * s, 1.8 * s, 4 * s, 0xf6a8c8, 0, 3.8 * s, 0);
                    P(3 * s, 1.4 * s, 3 * s, 0xffc0d8, 0.2 * s, 5.2 * s, -0.2 * s);
                    P(1.7 * s, 0.9 * s, 1.7 * s, 0xffd8e8, 0, 6.2 * s, 0);
                    for (let i = 0; i < 6; i++) P(0.3, 0.3, 0.3, i % 2 ? 0xffffff : 0xff7aa8, Math.cos(i) * 2 * s, 4.75 * s, Math.sin(i) * 2 * s, false);
                    t.top = g.position.y + 6.65 * s;
            }
        }
        // Matas (de ellas asoma la cabeza de un pato escondido): top, lo alto de la mata
        for (const o of MEADOW.bushes) {
            const s = o.s, g = grp(o.x, o.z, o.v * 6), P = (...a) => this.part(g, ...a);
            switch (id(o)) {
                case 'snow': // (ventisquero)
                    P(1.8 * s, 0.8 * s, 1.5 * s, 0xf2f5fa, 0, 0.4 * s, 0);
                    P(1.1 * s, 0.6 * s, 1.1 * s, 0xe0e8f2, 0.2 * s, 1 * s, 0);
                    o.top = g.position.y + 1.1 * s;
                    break;
                case 'peaks': // (pedruscos)
                    P(1.6 * s, 0.9 * s, 1.4 * s, 0x8a857c, 0, 0.45 * s, 0);
                    P(1 * s, 0.7 * s, 0.9 * s, 0x9e988e, 0.3 * s, 1.1 * s, -0.1 * s);
                    o.top = g.position.y + 1.1 * s;
                    break;
                case 'lava': // (montón de ceniza que humea por dentro)
                    P(1.7 * s, 0.8 * s, 1.5 * s, 0x4a3c3c, 0, 0.4 * s, 0);
                    P(1 * s, 0.6 * s, 1 * s, 0x5a4a4a, 0.2 * s, 1 * s, 0);
                    P(0.3, 0.12, 0.6, glow(0xff7a2e), 0.86 * s, 0.4 * s, 0, false);
                    o.top = g.position.y + 1.1 * s;
                    break;
                case 'desert': // (matojo seco)
                    P(1.5 * s, 0.9 * s, 1.4 * s, 0xa0784a, 0, 0.45 * s, 0);
                    P(1 * s, 0.6 * s, 1 * s, 0xb88a54, 0.2 * s, 1 * s, 0);
                    for (let i = 0; i < 4; i++) P(0.08, 0.5 * s, 0.08, 0x7a5a34, Math.cos(i * 1.6) * 0.7 * s, 0.9 * s, Math.sin(i * 1.6) * 0.6 * s, false);
                    o.top = g.position.y + 1.1 * s;
                    break;
                case 'beach': // (hierba de duna)
                    P(1.5 * s, 0.7 * s, 1.4 * s, 0x9ab85a, 0, 0.35 * s, 0);
                    for (let i = 0; i < 6; i++) P(0.1, (0.9 + (i % 3) * 0.3) * s, 0.1, i % 2 ? 0xb8c870 : 0x8aa84a, Math.cos(i) * 0.6 * s, 0.9 * s, Math.sin(i) * 0.5 * s, false);
                    o.top = g.position.y + 1.1 * s;
                    break;
                default: { // (mata de flores)
                    const c = [0xff7aa8, 0xffd23f, 0xc8a0f0, 0xffffff][(o.v * 4) | 0];
                    P(1.6 * s, 1.1 * s, 1.4 * s, 0x3d8a34, 0, 0.55 * s, 0);
                    P(1.1 * s, 0.7 * s, 1.2 * s, 0x4f9e3c, 0.3 * s, 1.2 * s, -0.1 * s);
                    for (let i = 0; i < 6; i++) P(0.22, 0.22, 0.22, c, Math.cos(i * 1.1) * 0.8 * s, (0.7 + (i % 2) * 0.6) * s, Math.sin(i * 1.1) * 0.72 * s, false);
                    o.top = g.position.y + 1.1 * s;
                }
            }
        }
        // La caseta de los patos: sobre pilotes en la orilla del lago, con su tejado rojo a escalones,
        // la puerta (y un cartel con un pato) hacia el prado, escalones para subir y, por detrás, una
        // rampa que baja al agua
        {
            const h = MEADOW.hut, g = (h.g = grp(h.x, h.z, h.ry)), P = (...a) => this.part(g, ...a), WOOD = 0x9a6a3a, PLANK = 0xd8b077;
            g.scale.setScalar(1.25);
            for (const [x, z] of [[-2, -1.8], [2, -1.8], [-2, 1.8], [2, 1.8]]) P(0.35, 1, 0.35, PAL.woodDark, x, 0.5, z);
            P(4.8, 0.3, 4.4, WOOD, 0, 1.05, 0);
            P(3.8, 2.4, 3.2, PLANK, 0, 2.4, -0.2);
            for (const y of [1.7, 2.4, 3.1]) P(3.85, 0.06, 3.25, 0xc89c64, 0, y, -0.2, false); // (las tablas)
            [[4.6, 0.5, 4], [3.6, 0.5, 3], [2.4, 0.45, 2], [1.2, 0.4, 1]].reduce((y, [w, hh, d]) => (P(w, hh, d, PAL.barn, 0, y + hh / 2, -0.2), y + hh), 3.6);
            P(0.08, 1.1, 0.08, PAL.woodDark, 0, 5.9, -0.2); // (el mástil, con su banderín)
            P(0.7, 0.4, 0.05, PAL.gold, 0.38, 6.25, -0.2, false);
            P(1.1, 1.5, 0.12, 0x1a120a, 0, 1.95, 1.42, false); // (la puerta)
            P(1.5, 0.2, 0.2, WOOD, 0, 2.8, 1.45);
            P(1.8, 0.7, 0.14, PAL.cream, 0, 3.3, 1.46); // (el cartel, con su pato)
            P(0.5, 0.26, 0.05, PAL.gold, -0.08, 3.22, 1.55, false);
            P(0.24, 0.24, 0.05, PAL.gold, 0.22, 3.42, 1.55, false);
            P(0.14, 0.08, 0.05, PAL.orange, 0.4, 3.4, 1.55, false);
            for (const x of [-1.91, 1.91]) P(0.06, 0.7, 0.8, 0x9fd4ff, x, 2.5, -0.2, false); // (ventanas)
            for (const [y, z] of [[0.75, 2.45], [0.4, 2.85]]) P(1.4, 0.2, 0.45, WOOD, 0, y, z); // (escalones)
            const ramp = P(1.1, 0.14, 3, WOOD, 0, 0.45, -3.3);
            ramp.rotation.x = -0.32;
            for (const x of [-0.6, 0.6]) P(0.12, 0.7, 0.12, PAL.woodDark, x, 1.3, 2.1, false); // (barandilla)
            h.mouth = { x: h.x + h.out.x * 4, z: h.z + h.out.z * 4, ry: Math.atan2(-h.out.z, h.out.x) };
        }
        // Cuevas (los patos se asoman a su boca): iglú, cueva, volcán, pirámide, tronco hueco y
        // cabaña de playa
        for (const c of MEADOW.caves) {
            const g = (c.g = grp(c.x, c.z, c.ry)), P = (...a) => this.part(g, ...a);
            let mouth = 1.9;
            switch (id(c)) {
                case 'snow': // (iglú: cúpula a escalones y su túnel)
                    [[4.4, 0.9], [3.8, 0.9], [3, 0.8], [1.8, 0.6]].reduce((y, [w, h]) => (P(w, h, w, 0xf2f5fa, 0, y + h / 2, -0.4), y + h), 0);
                    P(1.6, 1.4, 1.6, 0xe4ebf4, 0, 0.7, 1.9);
                    P(1, 1, 0.2, 0x1e2a3a, 0, 0.55, 2.72, false);
                    mouth = 3;
                    break;
                case 'lava': // (volcán: cono de roca negra con lava arriba y su boca)
                    [[5.4, 1.2, 0x34282a], [4.2, 1.2, 0x3a3034], [3, 1.2, 0x463a3a], [2.2, 0.8, 0x3a3034]].reduce((y, [w, h, col]) => (P(w, h, w, col, 0, y + h / 2, -0.6), y + h), 0);
                    P(1.5, 0.2, 1.5, glow(0xff8a2e), 0, 4.42, -0.6, false);
                    P(0.9, 0.22, 0.9, glow(0xffd23f), 0, 4.5, -0.6, false);
                    P(0.4, 2.6, 0.24, glow(0xff7a2e), 1.2, 2.2, 1.55, false); // (un reguero de lava por la ladera)
                    P(1.8, 1.6, 0.3, 0x1a120a, 0, 0.8, 2.12, false);
                    c.crater = { x: c.x - Math.sin(c.ry) * 0.6, y: at(c.x, c.z) + 4.5, z: c.z - Math.cos(c.ry) * 0.6 };
                    mouth = 2.5;
                    break;
                case 'desert': // (pirámide de arenisca con su puerta)
                    [[5.6, 0xd8b070], [4.4, 0xe0bc7c], [3.2, 0xd8b070], [2, 0xe0bc7c], [0.9, 0xe8c888]].forEach(([w, col], i) => P(w, 0.95, w, col, 0, 0.475 + i * 0.95, -0.4));
                    P(1.4, 1.7, 0.3, 0x1a120a, 0, 0.85, 2.42, false);
                    P(1.8, 0.3, 0.4, 0xc8a060, 0, 1.85, 2.42);
                    mouth = 2.7;
                    break;
                case 'flowers': // (tronco hueco tumbado, con setas y flores)
                    P(4.6, 2.2, 2.2, 0x7a4f2a, 0, 1.1, -0.4);
                    P(0.3, 1.7, 1.7, 0x1a120a, 2.31, 1.1, -0.4, false);
                    P(4.2, 0.3, 1.8, 0x5aae3c, 0, 2.35, -0.4);
                    for (const [x, col] of [[-1.2, 0xe8402e], [0.6, 0xffd23f]]) { P(0.16, 0.4, 0.16, 0xfff3d6, x, 2.7, -0.2, false); P(0.6, 0.25, 0.6, col, x, 3, -0.2); }
                    g.rotation.y = c.ry - Math.PI / 2; // (la boca, en un extremo: mirando hacia dentro)
                    mouth = 2.6;
                    break;
                case 'beach': // (cabaña de playa con tejado de paja)
                    for (const [x, z] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.2], [1.6, 1.2]]) P(0.3, 2.6, 0.3, 0x9a6a3a, x, 1.3, z - 0.2);
                    P(3.4, 2, 0.2, 0xd8b077, 0, 1, -1.8);
                    for (const x of [-1.7, 1.7]) P(0.2, 2, 2.8, 0xd8b077, x, 1, -0.4);
                    P(4.2, 0.5, 3.8, 0xe8c45a, 0, 2.85, -0.3);
                    P(3, 0.5, 2.6, 0xd8b04a, 0, 3.3, -0.3);
                    P(2.4, 0.1, 1.2, 0xf07a5a, 0, 0.06, 2.2, false); // (la toalla)
                    mouth = 1.5;
                    break;
                default: // (picos: la cueva de siempre, de roca con musgo)
                    P(5.4, 2.6, 4.2, 0x9a948a, 0, 1.3, -0.6);
                    P(4, 1.8, 3.4, 0xa8a49c, 0.3, 3.4, -0.8);
                    P(2.2, 1.2, 2.2, 0xb8b2a8, -0.2, 4.8, -0.9);
                    P(1.6, 0.6, 1.4, 0x7a9a4a, 1.2, 4.4, -1.4);
                    P(2, 1.8, 0.3, 0x1a120a, 0, 0.9, 1.46, false);
            }
            const f = { x: Math.sin(c.ry), z: Math.cos(c.ry) };
            c.mouth = { x: c.x + f.x * mouth, z: c.z + f.z * mouth, ry: Math.atan2(-f.z, f.x) };
        }
        // Estanques: lo de su bioma en el agua y en la orilla
        this.lavaPools = [];
        for (const p of MEADOW.ponds) {
            const y = at(p.x, p.z), P = (...a) => this.part(M, ...a), b = id(p);
            p.y = y + 0.05;
            if (p.lake) continue; // (lo del lago lo pone PondCare)
            const around = (n, d, fn) => { for (let i = 0; i < n; i++) { const a = i * (6.283 / n) + p.r; fn(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, i); } };
            if (b === 'snow') { // (placas de hielo flotando y carámbanos en la orilla)
                around(4, p.r * 0.55, (x, z, i) => P(0.9 + (i % 2) * 0.5, 0.1, 0.8, 0xeaf6fc, x, y + 0.04, z));
                around(6, p.r + 0.9, (x, z, i) => P(0.3, 0.6 + (i % 3) * 0.3, 0.3, 0xbfeaff, x, y + 0.3, z));
            } else if (b === 'lava') { // (rocas de costra y burbujas que revientan)
                around(7, p.r + 0.6, (x, z, i) => P(0.6 + (i % 3) * 0.2, 0.4, 0.6, 0x2a2226, x, y + 0.2, z));
                this.lavaPools.push(p);
            } else if (b === 'peaks') { // (piedras en la orilla)
                around(6, p.r + 0.7, (x, z, i) => P(0.7 + (i % 2) * 0.4, 0.5 + (i % 3) * 0.2, 0.7, i % 2 ? 0x8a857c : 0x6a665e, x, y + 0.25, z));
            } else if (b === 'desert') { // (el oasis: juncos y una palmera pequeña)
                around(8, p.r + 0.4, (x, z, i) => P(0.1, 0.9 + (i % 3) * 0.3, 0.1, 0x5a8a3a, x, y + 0.5, z, false));
            } else if (b === 'beach') { // (estrellas de mar, conchas y una sombrilla)
                around(5, p.r + 1.4, (x, z, i) => (i % 2 ? P(0.3, 0.12, 0.3, 0xfff0e0, x, y + 0.06, z) : (P(0.6, 0.08, 0.16, 0xf07a5a, x, y + 0.04, z, false), P(0.16, 0.08, 0.6, 0xf07a5a, x, y + 0.04, z, false))));
                const ux = p.x + Math.cos(p.r) * (p.r + 2.6), uz = p.z + Math.sin(p.r) * (p.r + 2.6);
                P(0.14, 2.6, 0.14, 0xf6f3ea, ux, y + 1.3, uz);
                [[2.6, 0xe8402e], [1.8, 0xf6f3ea], [1, 0xe8402e]].forEach(([w, col], i) => P(w, 0.22, w, col, ux, y + 2.5 + i * 0.2, uz));
            } else { // (la pradera: nenúfares, alguno con flor, y juncos)
                for (let i = 0; i < Math.round(p.r * 1.2); i++) {
                    const a = i * 2.4, d = p.r * (0.3 + ((i * 37) % 10) / 16);
                    P(0.7, 0.06, 0.7, 0x3a8a3a, p.x + Math.cos(a) * d, y + 0.02, p.z + Math.sin(a) * d, false);
                    if (i % 3 === 0) P(0.18, 0.12, 0.18, 0xff9ac0, p.x + Math.cos(a) * d, y + 0.1, p.z + Math.sin(a) * d, false);
                }
                around(10, p.r + 0.3, (x, z, i) => P(0.1, 0.9 + (i % 3) * 0.3, 0.1, 0x5a8a3a, x, y + 0.5, z, false));
            }
        }
        // Adornos sueltos de cada bioma
        for (const o of MEADOW.deco) {
            const s = o.s, g = grp(o.x, o.z, o.v * 6), P = (...a) => this.part(g, ...a);
            switch (id(o)) {
                case 'snow':
                    if (o.k === 0) for (const [x, h, r] of [[0, 1.4, 0], [0.3, 0.9, 0.4], [-0.3, 1, -0.3]]) { const m = P(0.3 * s, h * s, 0.3 * s, glow(0xbfeaff, 0.85), x * s, h * s * 0.5, 0, false); m.rotation.z = r; } // (cristales de hielo)
                    else P(1.2 * s, 0.5 * s, 1 * s, 0xf6f8fc, 0, 0.25 * s, 0); // (montoncito de nieve)
                    break;
                case 'peaks':
                    if (o.k === 0) [[1.4, 1.8, 0x7c776f], [1, 1.8, 0x8a857c], [0.6, 1.4, 0x9a948a]].reduce((y, [w, h, col]) => (P(w * s, h * s, w * s, col, 0, (y + h / 2) * s, 0), y + h), 0); // (aguja de roca)
                    else if (o.k === 1) { P(0.9 * s, 0.7 * s, 0.8 * s, 0x8a857c, 0, 0.35 * s, 0); P(0.6 * s, 0.5 * s, 0.5 * s, 0x9a948a, 0.05, 0.95 * s, 0); P(0.4 * s, 0.4 * s, 0.4 * s, 0xa8a398, 0, 1.4 * s, 0); } // (un hito de piedras)
                    else { P(1.6 * s, 1.2 * s, 1.3 * s, 0x6a665e, 0, 0.6 * s, 0); P(0.5 * s, 0.25 * s, 0.5 * s, 0xb8e8ff, 0.3 * s, 1.3 * s, 0, false); } // (roca con un cristal)
                    break;
                case 'lava':
                    if (o.k === 0) for (const [x, h] of [[0, 1.6], [0.4, 1], [-0.35, 1.2]]) P(0.35 * s, h * s, 0.35 * s, 0x2a1e3a, x * s, h * s * 0.5, 0); // (agujas de obsidiana)
                    else { P(1 * s, 0.4 * s, 0.9 * s, 0x2a2226, 0, 0.2 * s, 0); P(0.4 * s, 0.1, 0.4 * s, glow(0xff8a2e), 0, 0.42 * s, 0, false); } // (respiradero)
                    break;
                case 'desert':
                    if (o.k === 0) { P(0.5 * s, 1.4 * s, 0.5 * s, 0x4a8a3a, 0, 0.7 * s, 0); P(0.35 * s, 0.6 * s, 0.35 * s, 0x4a8a3a, 0.42 * s, 0.9 * s, 0); } // (cactus pequeño)
                    else if (o.k === 1) for (let i = 0; i < 4; i++) P(0.12, 0.12, 0.7 * s, 0xf6f3ea, (i - 1.5) * 0.25, 0.15 + Math.sin(i) * 0.1, 0, false); // (costillas al sol)
                    else P(1 * s, 0.6 * s, 0.8 * s, 0xc0643a, 0, 0.3 * s, 0); // (roca roja)
                    break;
                case 'beach':
                    if (o.k === 0) { const m = P(0.5, 2.4 * s, 0.14, [0xf07a5a, 0x4ad8f0, 0xffe04a][(o.v * 3) | 0], 0, 1 * s, 0); m.rotation.z = 0.15; } // (tabla de surf clavada)
                    else if (o.k === 1) { P(1.2 * s, 0.5 * s, 1.2 * s, 0xe8d090, 0, 0.25 * s, 0); P(0.6 * s, 0.6 * s, 0.6 * s, 0xf0dca8, 0, 0.8 * s, 0); P(0.2, 0.3, 0.2, 0xe8402e, 0, 1.25 * s, 0, false); } // (castillo de arena)
                    else P(0.4, 0.1, 0.3, 0xffd8e8, 0, 0.05, 0); // (concha)
                    break;
                default: // (la pradera: una colmena o una seta)
                    if (o.k === 0) { P(0.14, 1.4, 0.14, 0x7a4f2a, 0, 0.7, 0); P(0.7, 0.8, 0.7, 0xe8b830, 0, 1.6, 0); P(0.5, 0.2, 0.5, 0xffd23f, 0, 2.1, 0); }
                    else { P(0.2, 0.5 * s, 0.2, 0xfff3d6, 0, 0.25 * s, 0); P(0.7 * s, 0.3 * s, 0.7 * s, 0xe8402e, 0, 0.6 * s, 0); }
            }
        }
        // La pradera: flores (a manchas de un color) y matas de hierba, en dos mallas (muchas y
        // baratas); el resto: matojos de su color, pocos
        const flowers = [], tufts = [], FC = [0xffffff, 0xffd23f, 0xff9ac0, 0xc8a0f0, 0xff6a5a, 0x9fd4ff];
        const TUFT = { flowers: [0x4a9a34, 0x5aae3c, 0x3d8a2c], snow: [0xdfe8f2, 0xeef3f8, 0xd0dcea], peaks: [0x6a8a3a, 0x7a9a4a, 0x5a7a34], lava: [0x2a2226, 0x3a3034, 0x5a4a4a], desert: [0xb89a5a, 0xc8a868, 0xa8884a], beach: [0x9ab85a, 0xb8c870, 0x8aa84a] };
        const rnd = seeded(99), clear = (x, z) => inPond(x, z) && MEADOW.all.every((o) => Math.hypot(o.x - x, o.z - z) > (o.r ? o.r + 1.8 : (o.room || 1) + 0.6));
        for (let i = 0; i < 6000 && flowers.length < 420; i++) {
            const k = CELLS[(rnd() * CELLS.length) | 0], x = cellX(k) + (rnd() - 0.5) * 2, z = cellZ(k) + (rnd() - 0.5) * 2;
            if (!clear(x, z)) continue;
            const b = 'flowers';
            if (b !== 'flowers') { if (b !== 'snow' && rnd() < 0.12) tufts.push([x, at(x, z), z, b]); continue; }
            if (rnd() < 0.25) tufts.push([x, at(x, z), z, b]);
            else flowers.push([x, at(x, z), z, FC[Math.abs(Math.floor(Math.sin(x * 0.15) * 3 + Math.cos(z * 0.13) * 3)) % FC.length]]);
        }
        const d = new THREE.Object3D(), c = new THREE.Color();
        const fm = new THREE.InstancedMesh(box(1, 1, 1), this.own(toon(0xffffff)), Math.max(1, flowers.length * 2));
        flowers.forEach(([x, y, z, col], i) => {
            d.position.set(x, y + 0.2, z); d.scale.set(0.06, 0.4, 0.06); d.rotation.set(0, 0, 0); d.updateMatrix();
            fm.setMatrixAt(i * 2, d.matrix); fm.setColorAt(i * 2, c.setHex(0x3a8a2a));
            d.position.set(x, y + 0.45, z); d.scale.set(0.24, 0.16, 0.24); d.rotation.y = x; d.updateMatrix();
            fm.setMatrixAt(i * 2 + 1, d.matrix); fm.setColorAt(i * 2 + 1, c.setHex(col));
        });
        const tm = new THREE.InstancedMesh(box(1, 1, 1), this.own(toon(0xffffff)), Math.max(1, tufts.length));
        tufts.forEach(([x, y, z, b], i) => {
            d.position.set(x, y + 0.18, z); d.scale.set(0.4, 0.36, 0.4); d.rotation.set(0, x * 3, 0); d.updateMatrix();
            tm.setMatrixAt(i, d.matrix); tm.setColorAt(i, c.setHex(TUFT[b][i % 3]));
        });
        this.root.add(M);
        this.bake([M]);
        M.add(fm, tm);
        this.buildWeather(M);
        this.care.build(MEADOW);
        // Los escondites (cap: cuántos patos caben; b: su bioma, o null: de todos, los del prado). En el
        // lago nadan en su anillo de fuera (los de exhibición, más dentro); de la caseta se asoman por
        // la puerta
        this.spots = [
            ...MEADOW.bushes.map((o) => ({ kind: 'bush', o, b: null, cap: 1, n: 0 })),
            ...MEADOW.trees.map((o) => ({ kind: 'tree', o, b: null, cap: 2, n: 0 })),
            ...[...MEADOW.caves, MEADOW.hut].map((o) => ({ kind: 'cave', o, b: null, cap: 2, n: 0 })),
            ...MEADOW.ponds.map((o) => ({ kind: 'pond', o, b: null, cap: o.lake ? 4 : 3, n: 0 })),
            ...(this.spots || []).filter((s) => s.wild), // (los de las islas, si ya estaban)
        ];
    }

    // El clima de cada bioma, en movimiento: copos que caen en la nieve, chispas que suben del
    // volcán y burbujas que revientan en la lava (pocas piezas en una malla cada cosa)
    // snow: los puntos [x, z] donde nieva
    buildWeather(M, snow = []) {
        const ks = snow, nf = ks.length ? 70 : 0, flakes = new THREE.InstancedMesh(box(1, 1, 1), this.glowMat(0xffffff, 0.9), Math.max(1, nf));
        flakes.frustumCulled = false;
        flakes.count = nf;
        this.flakes = { mesh: flakes, p: Array.from({ length: nf }, (_, i) => { const [x, z] = ks[(i * 7919) % ks.length]; return [x + Math.random() * 2, Math.random() * 12, z + Math.random() * 2, Math.random() * 6]; }) };
        const vents = [...MEADOW.caves.filter((c) => c.crater).map((c) => ({ ...c.crater, r: 0.6 })), ...(this.lavaPools || []).map((p) => ({ x: p.x, y: p.y, z: p.z, r: p.r * 0.7 }))];
        const sparks = new THREE.InstancedMesh(box(1, 1, 1), this.glowMat(0xffa02e, 0.95), 40);
        sparks.frustumCulled = false;
        this.sparks = { mesh: sparks, vents, p: Array.from({ length: 40 }, () => [0, 0, 0, Math.random() * 3, 0, 0]) };
        M.add(flakes, sparks);
    }

    updateWeather(dt, time) {
        if (!this.flakes) return;
        const d = this.flakes.mesh, o = _o3;
        this.flakes.p.forEach((p, i) => {
            p[1] -= dt * 1.4;
            if (p[1] < groundAt(p[0], p[2])) p[1] += 12;
            o.position.set(p[0] + Math.sin(time * 0.8 + p[3]) * 0.5, p[1], p[2] + Math.cos(time * 0.6 + p[3]) * 0.4);
            o.scale.setScalar(0.13);
            o.rotation.set(0, 0, 0);
            o.updateMatrix();
            d.setMatrixAt(i, o.matrix);
        });
        d.instanceMatrix.needsUpdate = true;
        const S = this.sparks;
        if (!S.vents.length) return;
        S.p.forEach((p, i) => {
            p[3] -= dt;
            if (p[3] <= 0) { // (nace en un cráter o en una laguna de lava)
                const v = S.vents[(Math.random() * S.vents.length) | 0], a = Math.random() * 6.283, r = Math.random() * v.r;
                p[0] = v.x + Math.cos(a) * r; p[1] = v.y + 0.1; p[2] = v.z + Math.sin(a) * r;
                p[3] = 1 + Math.random() * 1.6; p[4] = p[3]; p[5] = (Math.random() - 0.5) * 0.6;
            }
            p[1] += dt * (0.8 + p[5] + 0.6);
            p[0] += Math.sin(time * 3 + i) * dt * 0.3;
            o.position.set(p[0], p[1], p[2]);
            o.scale.setScalar(0.18 * Math.min(1, p[3] / p[4] * 2));
            o.updateMatrix();
            S.mesh.setMatrixAt(i, o.matrix);
        });
        S.mesh.instanceMatrix.needsUpdate = true;
    }

    // Un sitio pisable cerca (para salir de un escondite de una isla); si no, uno del prado
    nearFree(x, z) {
        for (let i = 0; i < 12; i++) {
            const a = Math.random() * 6.28, r = 1.5 + Math.random() * 3, p = { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r };
            if (PW.walk(p.x, p.z)) return p;
        }
        return PW.walk(x, z) ? { x, z } : this.freeSpot();
    }

    freeSpot() {
        for (let i = 0; i < 40; i++) {
            const k = CELLS[(Math.random() * CELLS.length) | 0], x = cellX(k) + (Math.random() - 0.5) * 1.6, z = cellZ(k) + (Math.random() - 0.5) * 1.6;
            if (inPond(x, z)) return { x, z };
        }
        return { ...MEADOW.entry };
    }

    // Abre el prado (al cargar una partida, sin cinemática): limpio, con la bandada y sus patos
    setOpen(on, lifeDucks = []) {
        this.open = on;
        if (!on) return;
        this.buildMeadow();
        this.showStarts();
        for (const d of lifeDucks) {
            if (d.gone) continue;
            d.gone = true;
            d.g.visible = false;
            const at = this.freeSpot(), m = this.model(FLOCK);
            this.root.add(m.g);
            this.flock.push(this.walker(null, m, at.x, at.z));
        }
        for (let i = 0; i < 7; i++) this.spawn(); // (unos cuantos de entrada)
        if (this.onOpen) this.onOpen();
    }

    walker(def, m, x, z) {
        // hp: los lazos que le faltan; tired: los que ya se ha soltado (más lento); safe: un rato
        // en que el lazo no lo coge (recién soltado)
        return { def, m, x, z, y: PW.ground(x, z), ry: Math.random() * 6, tx: x, tz: z, wait: Math.random() * 3, flee: 0, t: Math.random() * 10, state: 'out', life: 30 + Math.random() * 30, hp: def ? def.rarity.hp : 1, tired: 0, safe: 0 };
    }

    // Un pato de especie nuevo: aparece en un escondite (asomado en una mata o en la boca de una
    // cueva, posado en un árbol o nadando en un estanque) y, al rato, sale. Cuanto más rara su
    // especie, menos de ella a la vez
    spawn(def) {
        const count = (t) => this.ducks.filter((d) => d.def.tier === t).length;
        // (con las islas abiertas: de los del bioma de la isla en la que se está, o la más cercana)
        const near = this.lastAt, tb = !def && near ? PW.biome(near.x, near.z) : null;
        def = def || rollDuck((t) => count(t) < RARITY[t].cap, Math.random, this.has, this.force(), tb == null ? null : (d) => d.biome === tb);
        const free = (this.spots || []).filter((s) => s.n < s.cap);
        if (!def || !free.length || this.ducks.length >= (this.solo ? 0 : MAX)) return null; // (en el tutorial, solo el suyo: spawnAt)
        // (sale en un escondite de su bioma; si está lleno, sale otro de la misma rareza de un bioma
        // con sitio). Los del prado son de todos, hasta que se abren las islas (y ya no son de nadie)
        const fits = (s, d) => (s.b == null ? !this.wildsOpen : s.b === d.biome);
        let mine = free.filter((s) => fits(s, def));
        if (!mine.length) {
            const alt = TIER_DUCKS[def.tier].filter((d) => free.some((s) => fits(s, d)));
            if (!alt.length) return null;
            def = alt[(Math.random() * alt.length) | 0];
            mine = free.filter((s) => fits(s, def));
        }
        // (de los suyos, uno de los más cercanos al que caza: que se vea salir)
        if (near && mine.length > 6) mine = mine.map((s) => [s, Math.hypot(s.o.x - near.x, s.o.z - near.z)]).sort((a, b) => a[1] - b[1]).slice(0, 6).map((a) => a[0]);
        const spot = mine[(Math.random() * mine.length) | 0], m = this.model(def), w = this.walker(def, m, 0, 0);
        spot.n++;
        w.spot = spot;
        w.state = { bush: 'hide', cave: 'hide', tree: 'perch', pond: 'swim' }[spot.kind];
        w.hideT = 6 + Math.random() * 12;
        w.life = 25 + Math.random() * 35;
        w.a = Math.random() * 6;
        w.off = Math.random() * 2 - 1;
        this.root.add(m.g);
        this.ducks.push(w);
        this.place(w, 0);
        if (this.onFx) this.onFx(spot.kind, w.x, w.y + 0.6, w.z);
        // (un legendario o un mítico: solo suena su aviso; dónde está, hay que buscarlo)
        if (def.tier >= 2 && this.onRare) this.onRare(w);
        return w;
    }

    // Los escondites de las islas (Tierras Salvajes): cada uno, de los patos del bioma de su isla
    // (b: índice en BIOMES). list: los de wildProps ({ kind, x, z, y, top, ry, b })
    addWildSpots(list) {
        this.wildsOpen = true;
        this.spots = (this.spots || []).filter((s) => !s.wild);
        for (const p of list) {
            if (p.duckB == null) continue;
            const o = { x: p.x, z: p.z, top: p.top ?? p.y + 1 };
            if (p.kind === 'cave') o.mouth = { x: p.x, z: p.z, ry: p.ry ?? 0 };
            this.spots.push({ kind: p.kind, o, b: p.duckB, cap: p.kind === 'bush' ? 1 : 2, n: 0, wild: true });
        }
    }

    // La primera vez en el prado (sin ningún pato aún): uno solo, el más cercano a near, y sin la
    // bandada del lago (que no se caza): solo lo que se puede coger. Al atrapar el primero, todo vuelve
    soloMode(on, near = null) {
        this.solo = on;
        for (const w of this.flock) w.m.g.visible = !on;
        if (!on) return;
        for (const w of [...this.ducks]) this.remove(w);
        if (near) this.spawnAt(near.x, near.z);
    }

    // Un pato fuera ya, en (x, z), quieto un buen rato (el del tutorial: delante del que caza)
    spawnAt(x, z, def) {
        const solo = this.solo, wo = this.wildsOpen;
        this.solo = false;
        this.wildsOpen = false; // (cualquier escondite vale: no va a usarlo)
        const w = this.spawn(def);
        this.solo = solo;
        this.wildsOpen = wo;
        if (!w) return null;
        if (w.spot) w.spot.n--;
        w.spot = null;
        Object.assign(w, { state: 'out', x, z, y: PW.ground(x, z), tx: x, tz: z, life: 9999, wait: 99 });
        w.m.g.position.set(w.x, w.y, w.z);
        return w;
    }

    remove(w, fx = false) {
        if (w.spot) w.spot.n--;
        w.spot = null;
        if (fx && this.onFx) this.onFx('puff', w.x, w.y + 0.5, w.z);
        w.m.g.removeFromParent();
        this.ducks = this.ducks.filter((d) => d !== w);
    }

    // ---------- Cada fotograma ----------
    // player: { x, z } del que caza (null: nadie en el prado); eye: la cámara (lo lejano crece)
    update(dt, time, player, eye = null) {
        const far = (p, near, max) => (eye ? farK(eye.distanceTo(p), near, max) : 1);
        if (player || eye) this.lastAt = { x: (player || eye).x, z: (player || eye).z }; // (dónde está el que caza: ahí salen)
        for (const s of this.starts) {
            if (!s.g.visible) continue;
            const k = Math.sin(time * 3 + s.c.i), f = far(s.g.position, 50, 2.6);
            s.g.rotation.z = time * 0.6;
            s.inner.rotation.z = -time * 1.4;
            s.g.scale.setScalar((1 + k * 0.04) * f);
            s.g.userData.mat.opacity = 0.7 + k * 0.15;
            this.updateFlow(s.flow, time + s.c.i);
        }
        if (this.active) {
            const { meshes, k } = this.active;
            this.updateTrail(this.active, time, eye);
            meshes.forEach((r, i) => {
                if (r.userData.popT !== undefined) return;
                r.visible = i >= k;
                r.userData.mat.opacity = i === k ? 0.95 : 0.35;
                // (el siguiente, un poco más grande de lejos; los demás, igual)
                r.scale.setScalar(i === k ? (1 + Math.sin(time * 8) * 0.08) * far(r.position, 40, 1.8) : 0.9);
            });
            this.updateGhost(this.active, time);
        }
        this.updateShow(dt, time);
        this.care.update(dt, time, eye);
        for (const p of this.pops) {
            p.userData.popT += dt;
            const k = p.userData.popT / 0.45;
            p.scale.setScalar(1 + k * 1.2);
            p.userData.mat.opacity = Math.max(0, 0.95 * (1 - k));
            p.rotation.z += dt * 6;
            if (k >= 1) p.visible = false;
        }
        this.pops = this.pops.filter((p) => p.userData.popT < 0.45);
        if (this.open && this.spots) {
            this.spawnT -= dt;
            if (this.spawnT <= 0) {
                this.spawnT = 2.5 + Math.random() * 3;
                this.spawn();
            }
        }
        for (const w of [...this.ducks]) this.tick(w, dt, time, player);
        for (const w of this.flock) this.walk(w, dt, null);
        this.updateFx(dt);
        if (this.meadow) this.updateWeather(dt, time);
    }

    // Un pato de especie según su estado: escondido, posado, nadando, saltando, fuera o volviendo
    // a esconderse (y entonces desaparece)
    tick(w, dt, time, player) {
        // (los épicos o más raros sueltan destellos de su color a su alrededor)
        const sp = w.def && Settings.art && Settings.artRarity ? SPARKLE[w.def.tier] : 0;
        if (sp && this.onSparkle && w.m && w.m.g.visible && Math.random() < dt * sp) this.onSparkle(w.x + (Math.random() - 0.5) * 1.4, w.y + 0.4 + Math.random() * 1.2, w.z + (Math.random() - 0.5) * 1.4, RARITY_INK[w.def.tier]);
        if (w.pull) return;
        w.t += dt;
        w.safe = Math.max(0, w.safe - dt);
        const near = player ? Math.hypot(w.x - player.x, w.z - player.z) : 99, scare = 7 + w.def.tier * 1.5;
        if (w.state === 'hide' || w.state === 'perch') {
            w.hideT -= dt;
            if (near < scare || w.hideT <= 0) this.goOut(w, near < scare ? player : null);
            else this.place(w, time);
            return;
        }
        if (w.state === 'swim') {
            w.a += dt * (0.25 + (near < scare ? 1.2 : 0)) * (w.off > 0 ? 1 : -1);
            w.life -= dt;
            if (w.life <= 0) { // (se zambulle)
                if (this.onFx) this.onFx('pond', w.x, w.y, w.z);
                this.remove(w);
                return;
            }
            this.place(w, time);
            return;
        }
        if (w.state === 'hop') {
            // El salto al salir del escondite (o al bajar del árbol)
            w.hopT += dt / w.hopLen;
            const k = Math.min(1, w.hopT), e = k * k * (3 - 2 * k);
            w.x = w.h0.x + (w.h1.x - w.h0.x) * e; w.z = w.h0.z + (w.h1.z - w.h0.z) * e;
            const g = PW.ground(w.x, w.z);
            w.y = w.h0.y + (g - w.h0.y) * e + Math.sin(k * Math.PI) * 1.2;
            w.m.g.position.set(w.x, w.y, w.z);
            w.m.g.rotation.set(0, w.ry, 0);
            this.flap(w.m, 1, w.t);
            if (k >= 1) { w.state = 'out'; w.y = g; w.tx = w.x; w.tz = w.z; }
            return;
        }
        w.life -= dt;
        if (w.state === 'out' && w.life <= 0 && near > scare) {
            // A esconderse: al escondite libre más cercano de su bioma (mata o cueva); al llegar, desaparece
            const s = this.spots.filter((s) => (s.kind === 'bush' || s.kind === 'cave') && s.n < s.cap && (s.b == null || s.b === w.def.biome)).sort((a, b) => Math.hypot(a.o.x - w.x, a.o.z - w.z) - Math.hypot(b.o.x - w.x, b.o.z - w.z))[0];
            if (s) { w.state = 'leave'; w.home = s.kind === 'cave' ? s.o.mouth : s.o; w.tx = w.home.x; w.tz = w.home.z; } else w.life = 10;
        }
        if (w.state === 'leave' && near < scare) w.state = 'out';
        if (w.state === 'leave' && Math.hypot(w.x - w.home.x, w.z - w.home.z) < 1.2) return this.remove(w, true);
        this.walk(w, dt, player);
    }

    // El del tutorial, al primer lazo: sale corriendo (sin dejarse coger) y se queda quieto más allá
    tutRun(w, from) {
        const dx = w.x - from.x, dz = w.z - from.z, d = Math.hypot(dx, dz) || 1;
        let to = { x: w.x + (dx / d) * 8 + (-dz / d) * (Math.random() - 0.5) * 6, z: w.z + (dz / d) * 8 + (dx / d) * (Math.random() - 0.5) * 6 };
        if (!PW.walk(to.x, to.z)) to = this.nearFree(to.x, to.z);
        Object.assign(w, { tx: to.x, tz: to.z, flee: 1, safe: 1.6, wait: 99 });
        w.y += 0.8;
        if (this.onFx) this.onFx('puff', w.x, w.y, w.z);
    }

    // Un lazo que no basta: se suelta con un salto, huye del que caza y queda más cansado
    escape(w, from) {
        w.tired++;
        w.safe = 0.7;
        if (this.onFx) this.onFx('puff', w.x, w.y + 0.5, w.z);
        if (w.spot || w.state === 'hide' || w.state === 'perch' || w.state === 'swim') return this.goOut(w, from);
        if (w.state === 'leave') w.state = 'out';
        const dx = w.x - from.x, dz = w.z - from.z, d = Math.hypot(dx, dz) || 1;
        w.flee = 1;
        w.tx = w.x + (dx / d) * 8; w.tz = w.z + (dz / d) * 8;
        w.y += 0.8; // (un saltito: el aleteo lo baja)
    }

    // Sale del escondite: un salto hacia fuera (huyendo del que caza, si es por él)
    goOut(w, from) {
        const s = w.spot;
        if (s) s.n--;
        w.spot = null;
        let dx = Math.random() - 0.5, dz = Math.random() - 0.5;
        if (from) { dx = w.x - from.x; dz = w.z - from.z; }
        const d = Math.hypot(dx, dz) || 1, len = s && s.kind === 'tree' ? 4 : 3;
        let to = { x: w.x + (dx / d) * len, z: w.z + (dz / d) * len };
        if (!PW.walk(to.x, to.z)) to = this.nearFree(w.x, w.z);
        Object.assign(w, { state: 'hop', hopT: 0, hopLen: s && s.kind === 'tree' ? 0.9 : 0.5, h0: { x: w.x, y: w.y, z: w.z }, h1: to, ry: Math.atan2(-(to.z - w.z), to.x - w.x), flee: from ? 1 : 0 });
        if (this.onFx && s) this.onFx(s.kind, w.x, w.y + 0.6, w.z);
    }

    // Dónde está un pato en su escondite (y cómo mira)
    place(w, time) {
        const s = w.spot, o = s.o, g = w.m.g, sc = 1.9 * w.def.size;
        if (s.kind === 'bush') {
            // (dentro de la mata: solo asoma la cabeza, mirando a un lado y a otro)
            w.x = o.x + w.off * 0.2; w.z = o.z;
            w.y = o.top - 0.42 * sc;
            w.ry = Math.sin(time * 0.7 + w.off * 3) * 1.4;
        } else if (s.kind === 'cave') {
            w.x = o.mouth.x; w.z = o.mouth.z;
            w.y = PW.ground(w.x, w.z);
            w.ry = o.mouth.ry + Math.sin(time * 0.9 + w.off) * 0.5;
        } else if (s.kind === 'tree') {
            w.x = o.x + w.off * 0.6; w.z = o.z - w.off * 0.4;
            w.y = o.top - 0.05;
            w.ry = time * 0.2 + w.off * 3;
        } else {
            const dir = w.off > 0 ? 1 : -1;
            const rr = o.r * (o.lake ? 0.82 : 0.6);
            w.x = o.x + Math.cos(w.a) * rr; w.z = o.z + Math.sin(w.a) * rr;
            w.y = o.y + Math.sin(time * 2 + w.off) * 0.04;
            w.ry = Math.atan2(-Math.cos(w.a) * dir, -Math.sin(w.a) * dir);
        }
        g.position.set(w.x, w.y, w.z);
        g.rotation.set(0, w.ry, 0);
        w.m.head.rotation.z = s.kind === 'pond' ? 0 : Math.sin(w.t * 1.3) * 0.25;
        this.flap(w.m, 0, 0);
    }

    // Andando por el prado: pasea; si el que caza se acerca, huye aleteando (más rápido cuanto más raro)
    walk(w, dt, player) {
        const g = w.m.g;
        if (!w.def) w.t += dt;
        const rs = w.def ? w.def.rarity.speed : 1;
        if (player && !w.tut) { // (el del tutorial no huye solo: tutRun)
            const dx = w.x - player.x, dz = w.z - player.z, d = Math.hypot(dx, dz);
            if (d < 9 + (w.def ? w.def.tier * 2 : 0)) {
                w.flee = 1;
                w.tx = w.x + (dx / (d || 1)) * 6 + (Math.random() - 0.5) * 4;
                w.tz = w.z + (dz / (d || 1)) * 6 + (Math.random() - 0.5) * 4;
            }
        }
        w.flee = Math.max(0, w.flee - dt * 0.6);
        const dx = w.tx - w.x, dz = w.tz - w.z, d = Math.hypot(dx, dz);
        const sp = (1.1 + w.flee * 3.6) * rs * (w.state === 'leave' ? 1.6 : 1) * (1 - Math.min(0.5, (w.tired || 0) * 0.2)); // (cansado: más lento)
        if (d > 0.3) {
            const nx = w.x + (dx / d) * sp * dt, nz = w.z + (dz / d) * sp * dt;
            if (PW.walk(nx, nz)) { w.x = nx; w.z = nz; } else { w.tx = w.x; w.tz = w.z; w.wait = 0; }
            w.ry = Math.atan2(-dz, dx);
        } else if (!w.tut && (w.wait -= dt) <= 0) {
            const to = { x: w.x + (Math.random() - 0.5) * 10, z: w.z + (Math.random() - 0.5) * 10 };
            if (PW.walk(to.x, to.z)) { w.tx = to.x; w.tz = to.z; }
            w.wait = 1 + Math.random() * 4;
        }
        const ground = PW.ground(w.x, w.z), moving = d > 0.3;
        w.y = w.y > ground + 0.05 ? Math.max(ground, w.y - dt * 6) : ground;
        const hop = moving ? Math.abs(Math.sin(w.t * (8 + w.flee * 6))) * (0.06 + w.flee * 0.35) : 0;
        g.position.set(w.x, w.y + hop, w.z);
        g.rotation.set(moving ? Math.sin(w.t * 9) * 0.15 : 0, w.ry, 0);
        w.m.head.rotation.z = moving ? 0 : Math.sin(w.t * 1.3) * 0.25;
        this.flap(w.m, Math.max(w.flee, w.y > ground + 0.1 ? 1 : 0), w.t);
    }

    // ---------- Los circuitos ----------
    // Los aros de uno, de su color (la meta, blanca con su color dentro); los de salida se apagan
    startCircuit(i, ghost = null) {
        this.stopCircuit();
        const rings = this.rings[i], color = CIRCUITS[i].color;
        const meshes = rings.map((r, k) => {
            const last = k === rings.length - 1, next = rings[k + 1] || rings[k - 1];
            const g = this.ringModel(last ? 0xffffff : color, RING_R, 32, 0.9, this.glowMat(last ? 0xffffff : color, 0.9, true));
            if (last) g.add(this.ringModel(color, RING_R - 0.6, 24, 0.9));
            g.position.set(r.x, r.y, r.z);
            // De cara a la trayectoria: entre la llegada (del aro anterior o el de salida) y la salida
            // hacia el siguiente, así se ve desde lejos por dónde hay que cruzarlo
            const prev = rings[k - 1] || this.starts[i].at;
            const inn = new THREE.Vector3(r.x - prev.x, r.y - prev.y, r.z - prev.z).normalize();
            const n = last ? inn : new THREE.Vector3(next.x - r.x, next.y - r.y, next.z - r.z).normalize().add(inn).normalize();
            g.lookAt(r.x + n.x, r.y + n.y, r.z + n.z);
            g.userData.n = n;
            this.ringGroup.add(g);
            return g;
        });
        this.active = { i, k: 0, t: 0, meshes, rings, trail: this.trail(i, rings, color), ghost: this.ghostOf(ghost) };
        this.showStarts();
        return this.active;
    }

    // La estela: puntos brillantes de su color, casi seguidos, por una curva suave del aro de salida
    // a cada aro en orden (seg: el tramo que lleva al aro seg; d: lo recorrido, para el pulso)
    trail(i, rings, color) {
        const st = this.starts[i].at, pts = [st, ...rings].map((r) => new THREE.Vector3(r.x, r.y, r.z));
        const curve = this.curve(st, rings), n = pts.length - 1, dots = [];
        let d = 0;
        for (let seg = 0; seg < n; seg++) {
            const len = pts[seg].distanceTo(pts[seg + 1]), steps = Math.max(2, Math.ceil(len / 1.5));
            for (let j = 0; j < steps; j++) {
                const p = curve.getPoint((seg + j / steps) / n);
                d += len / steps;
                // (no dentro de los aros: se verían por encima)
                if (pts.some((q) => q.distanceTo(p) < RING_R + 0.6)) continue;
                dots.push({ p, seg, d });
            }
        }
        const mesh = new THREE.InstancedMesh(box(1, 1, 1), this.glowMat(color, 0.45, true), Math.max(1, dots.length));
        mesh.frustumCulled = false;
        this.ringGroup.add(mesh);
        return { mesh, dots };
    }

    // El flujo de un aro de salida: los puntos avanzan por su eje (z local: el sentido de entrada)
    // y se encogen en las puntas, como un trozo de estela que lo atraviesa
    updateFlow(mesh, time) {
        const d = new THREE.Object3D();
        for (let h = 0; h < 3; h++) {
            const a = (h / 3) * Math.PI * 2;
            for (let j = 0; j < FLOW.n; j++) {
                const f = (j / FLOW.n + time * FLOW.speed) % 1, z = (f - 0.5) * FLOW.len;
                d.position.set(Math.cos(a) * 1.6, Math.sin(a) * 1.6, z);
                d.scale.setScalar(0.42 * Math.sin(f * Math.PI));
                d.updateMatrix();
                mesh.setMatrixAt(h * FLOW.n + j, d.matrix);
            }
        }
        mesh.instanceMatrix.needsUpdate = true;
    }

    updateTrail(A, time, eye) {
        const { mesh, dots } = A.trail, d = new THREE.Object3D();
        dots.forEach((t, i) => {
            // (lo ya recorrido, fuera; el tramo al aro siguiente, grande; el resto, más pequeño; y un
            // pulso que corre hacia delante, para que se vea el sentido; de lejos, más gordos)
            const on = t.seg >= A.k, pulse = Math.max(0, Math.sin(t.d * 0.45 - time * 9));
            const s = !on ? 0.0001 : (t.seg === A.k ? 0.42 : 0.26) * (1 + pulse * 0.6) * (eye ? farK(eye.distanceTo(t.p), 30, 3) : 1);
            d.position.copy(t.p);
            d.scale.setScalar(s);
            d.updateMatrix();
            mesh.setMatrixAt(i, d.matrix);
        });
        mesh.count = dots.length;
        mesh.instanceMatrix.needsUpdate = true;
    }

    // El aro k, pasado: revienta
    passRing(k) {
        const r = this.active && this.active.meshes[k];
        if (!r) return;
        r.userData.popT = 0;
        this.pops.push(r);
    }

    // Se acaba (o se cancela): fuera sus aros y vuelven todos los de salida
    stopCircuit() {
        if (!this.active) return;
        const old = this.active.meshes;
        for (const m of old) { m.removeFromParent(); m.userData.mat.dispose(); }
        const T = this.active.trail.mesh;
        T.removeFromParent();
        T.material.dispose();
        T.dispose();
        if (this.active.ghost) this.active.ghost.m.g.removeFromParent();
        this.pops = this.pops.filter((p) => !old.includes(p));
        this.active = null;
        this.showStarts();
    }

    // ---------- El fantasma: la mejor vuelta, repetida ----------
    // ghost: { def, p: [x, y, z, giro, ...] } (GHOST_HZ muestras por segundo)
    ghostOf(ghost) {
        if (!ghost || !ghost.def || !(ghost.p && ghost.p.length >= 8)) return null;
        const m = this.model(ghost.def, 2.8);
        m.g.traverse((o) => {
            if (!o.isMesh) return;
            if (o.material === this.outlineMat || (this.rarityMats || []).includes(o.material) || o.material === this.goldHull) o.visible = false;
            else o.material = this.glowMat(0xffffff, 0.32);
        });
        this.ringGroup.add(m.g);
        return { m, p: ghost.p, hz: ghost.hz || 8 };
    }

    updateGhost(A, time) {
        const G = A.ghost;
        if (!G) return;
        const n = G.p.length / 4, f = A.t * G.hz, i = Math.min(n - 2, Math.floor(f)), k = Math.min(1, f - i), p = G.p, j = i * 4;
        G.m.g.visible = f < n - 1 + 0.5; // (al acabar su vuelta, desaparece)
        const lerp = (a, b) => a + (b - a) * k;
        let dy = p[j + 7] - p[j + 3];
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        G.m.g.position.set(lerp(p[j], p[j + 4]), lerp(p[j + 1], p[j + 5]), lerp(p[j + 2], p[j + 6]));
        G.m.g.rotation.set(0, p[j + 3] + dy * k + Math.PI / 2, 0);
        this.flap(G.m, 1, time);
    }

    // ---------- El estanque de exhibición: los patos elegidos (o los últimos), nadando ----------
    setShow(defs) {
        for (const s of this.show) s.m.g.removeFromParent();
        this.show = [];
        const P = MEADOW.ponds[0];
        if (!this.open || !P) return;
        defs.slice(0, SHOW_N).forEach((def, i) => {
            // (más grandes que los del prado y con un corro del color de su rareza en el agua)
            const m = this.model(def, 2.7 * def.size), r = P.r * (0.3 + (i % 3) * 0.17), c = new THREE.Color(def.rarity.color).getHex();
            for (let j = 0; j < 12; j++) {
                const a = (j / 12) * Math.PI * 2, b = new THREE.Mesh(RING_BOX, this.glowMat(c, 0.75));
                b.position.set(Math.cos(a) * 0.55, 0.02, Math.sin(a) * 0.55);
                b.scale.set(0.25, 0.05, 0.25);
                m.g.add(b);
            }
            this.root.add(m.g);
            const a = (i / SHOW_N) * Math.PI * 2, o = { def, m, a, r, r0: r, sp: (i % 2 ? 1 : -1) * (0.18 + (i % 3) * 0.05) };
            // (cada uno va a su aire por el lago: de un sitio a otro, con paradas)
            const p = this.swimTo(o) || { x: P.x + Math.cos(a) * r, z: P.z + Math.sin(a) * r };
            Object.assign(o, { x: p.x, z: p.z, yaw: Math.random() * 6.28, tx: null, tz: null, wait: Math.random() * 2, v: 1 + Math.random() * 0.8 });
            this.show.push(o);
        });
    }

    // Un sitio del lago al que nadar (lejos de la orilla y de la isla), mejor cerca de donde está
    swimTo(s) {
        const P = MEADOW.ponds[0], ok = (x, z) => inWater(x, z) && Math.hypot(x - P.x, z - P.z) > 4.2 && (!P.big || P.big.dist(x, z) > 7.2);
        for (let k = 0; k < 40; k++) {
            const R = s.x == null || k > 25 ? 45 : 14, cx = s.x ?? P.x, cz = s.z ?? P.z;
            const x = cx + (Math.random() - 0.5) * 2 * R, z = cz + (Math.random() - 0.5) * 2 * R;
            if (ok(x, z)) return { x, z };
        }
        return null;
    }

    // Los del estanque: cada uno nada a su aire de un sitio a otro (gira poco a poco, se para un
    // rato y sigue), sin chocarse; al darles comida o un juguete, lo de PondCare
    updateShow(dt, time) {
        const P = MEADOW.ponds[0], y = P.y ?? groundAt(P.x, P.z);
        for (const s of this.show) {
            if (this.care.pose(s, dt, time)) {
                // (al acabar, sigue desde donde se quedó)
                const p = s.m.g.position;
                Object.assign(s, { x: p.x, z: p.z, yaw: s.m.g.rotation.y, tx: null, wait: 0.5 + Math.random() });
                continue;
            }
            if (s.tx == null || Math.hypot(s.tx - s.x, s.tz - s.z) < 0.6) {
                if (s.tx != null) { s.tx = null; s.wait = Math.random() < 0.35 ? 0.3 : 1 + Math.random() * 3; }
                s.wait -= dt;
                if (s.wait <= 0) { const p = this.swimTo(s); if (p) { s.tx = p.x; s.tz = p.z; s.v = 0.9 + Math.random() * 1; } }
            }
            let spd = 0;
            if (s.tx != null) {
                // (gira hacia donde va y avanza más cuanto más de cara lo tiene)
                const want = Math.atan2(-(s.tz - s.z), s.tx - s.x);
                let d = ((want - s.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
                s.yaw += Math.max(-1, Math.min(1, d)) * Math.min(1, dt * 2.2);
                spd = s.v * Math.max(0, Math.cos(d));
            } else s.yaw += Math.sin(time * 0.7 + s.a * 5) * dt * 0.3; // (parado: se mece y mira alrededor)
            let nx = s.x + Math.cos(s.yaw) * spd * dt, nz = s.z - Math.sin(s.yaw) * spd * dt;
            // (se apartan de los demás)
            for (const o of this.show) {
                if (o === s) continue;
                const ex = nx - o.x, ez = nz - o.z, e = Math.hypot(ex, ez);
                if (e > 0.01 && e < 1.6) { nx += (ex / e) * (1.6 - e) * dt * 2; nz += (ez / e) * (1.6 - e) * dt * 2; }
            }
            if (inWater(nx, nz) && Math.hypot(nx - P.x, nz - P.z) > 3.6) { s.x = nx; s.z = nz; } else s.tx = null;
            s.a = Math.atan2(s.z - P.z, s.x - P.x);
            s.r = Math.hypot(s.x - P.x, s.z - P.z);
            s.sp = Math.abs(s.sp) * (Math.sin(s.yaw + s.a) < 0 ? 1 : -1); // (PondCare: hacia qué lado gira)
            s.m.g.position.set(s.x, y + Math.sin(time * 2 + s.a) * 0.04, s.z);
            s.m.g.rotation.set(0, s.yaw, 0);
            this.flap(s.m, spd > 1.5 ? 0.3 : 0, time);
        }
    }

    // Todo como antes de la bomba (DEBUG): sin prado, sin patos, sin bandada (vuelven al lago) y
    // sin aros
    reset(lifeDucks) {
        this.stopCircuit();
        this.dismount();
        for (const w of [...this.ducks]) this.remove(w);
        for (const w of this.flock) w.m.g.removeFromParent();
        this.setShow([]);
        this.care.clear();
        if (this.flight) for (const f of this.flight) f.m.g.removeFromParent();
        if (this.bomb) this.bomb.g.removeFromParent();
        if (this.cloud) this.cloud.g.removeFromParent();
        if (this.meadow) this.meadow.removeFromParent();
        Object.assign(this, { ducks: [], flock: [], flight: null, bomb: null, cloud: null, meadow: null, spots: null, flakes: null, sparks: null, lavaPools: [], open: false, wildsOpen: false, lastAt: null });
        this.showStarts();
        this.loop.visible = this.rope.visible = false;
        for (const d of lifeDucks) { d.gone = false; d.g.visible = true; }
    }

    // ---------- El pato que se monta ----------
    mount(def) {
        this.dismount();
        const yawG = new THREE.Group(), m = this.model(def, 2.8);
        yawG.add(m.g);
        this.root.add(yawG);
        this.rider = { def, m, yawG };
        return this.rider;
    }

    dismount() {
        if (!this.rider) return;
        this.rider.yawG.removeFromParent();
        this.rider = null;
    }
}
const _o3 = new THREE.Object3D();
const FIRE = new THREE.Color(0xfff6b0), MID = new THREE.Color(0xff8a2e), SMOKE = new THREE.Color(0x8a7a70), SMOKE2 = new THREE.Color(0x6a5a50);
