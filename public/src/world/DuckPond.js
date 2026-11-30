import * as THREE from 'three';
import { VoxelModel } from '../render/VoxelModel.js';
import { box, toon, outline, OUTLINE } from '../render/materials.js';
import { Settings } from '../core/Settings.js';
import { PAL } from '../content/palette.js';
// Contorno de cada rareza (art bible §1.3): raro agua, épico violeta, legendario oro, mítico rojo
// granero con un segundo contorno de oro
const RARITY_INK = [PAL.water, PAL.violet, PAL.gold, PAL.barn];
const SPARKLE = [0, 1, 3, 5]; // (destellos por segundo de cada rareza)
import { REGIONS, G, GN, cellX, cellZ, regionAt, groundAt, isWater, toXZ, VW } from './valley.js';
import { CIRCUITS, RARITY, MEDALS, circuitPath, rollDuck } from '../content/ducks.js';

// El prado de los patos (la margen este, la parcela de PRONTO), en coordenadas del mundo.
// Hasta la bomba es un terreno abandonado; después, un prado idílico: estanques, hierba verde con
// flores y escondites (matas, árboles y cuevas) de los que los patos salen y a los que vuelven,
// como bichos salvajes. Aquí también: la bandada del lago (con la bomba), la seta de la explosión,
// los aros de salida de los circuitos (de su color, orientados) y sus aros (unidos en orden por
// una estela de puntos), el lazo y el pato que se monta.
const K = VW / 150; // (la escala del boceto del valle)
const WHITE = 0xf6f3ea, ORANGE = 0xf08a1e, INK = 0x2a1a0e, GOLD = 0xffd23f;
const FLOCK = { body: WHITE, head: WHITE, wing: 0xd8d4c8, beak: ORANGE, size: 1 };
const MAX = 12; // patos de especie en el prado a la vez (y, por rareza, su cap)
const RING_BOX = new THREE.BoxGeometry(0.4, 0.7, 0.4); // (cada trozo de un aro)
export const RING_R = 3.2, START_R = 4.4; // (radio de los aros y de los de salida)
const FLOW = { n: 8, len: 14, speed: 0.45 }; // (el flujo de los aros de salida: puntos por hilo, largo y velocidad)
const REF = 24; // (la punta de un pato raro con W: BOOST en DuckRide; con ella se miden las medallas)
const SHOW_N = 6; // (patos en el estanque de exhibición)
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

// ---------- El prado limpio: dónde va cada cosa (siempre igual: con su semilla) ----------
const seeded = (a) => () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const MEADOW = (() => {
    const rnd = seeded(4242), pick = () => CELLS[(rnd() * CELLS.length) | 0];
    const all = [], far = (x, z, m) => all.every((o) => Math.hypot(o.x - x, o.z - z) > o.room + m);
    const ring = (x, z, r) => Array.from({ length: 12 }, (_, i) => [x + Math.cos(i * 0.52) * r, z + Math.sin(i * 0.52) * r]).every(([a, b]) => inZone(a, b));
    // n cosas, a room de lo ya puesto (y lo suyo: room), donde ok(x, z)
    const place = (n, room, ok, make) => {
        const out = [];
        for (let tries = 0; out.length < n && tries < 4000; tries++) {
            const k = pick(), x = cellX(k) + (rnd() - 0.5) * 1.6, z = cellZ(k) + (rnd() - 0.5) * 1.6;
            if (!ok(x, z) || !far(x, z, room)) continue;
            const o = { x, z, ...make(x, z) };
            o.room = o.room ?? room;
            out.push(o);
            all.push(o);
        }
        return out;
    };
    // Estanques (de mayor a menor), lejos del borde
    const ponds = [6, 4.6, 3.6].flatMap((r) => place(1, r + 8, (x, z) => ring(x, z, r + 3), () => ({ r, room: r + 2.5 })));
    // Cuevas: contra el borde (algún lado, a 7 de distancia, ya no es prado), mirando hacia dentro
    const edge = (x, z) => [0, 1, 2, 3, 4, 5, 6, 7].some((i) => !inZone(x + Math.cos(i * 0.785) * 7, z + Math.sin(i * 0.785) * 7)) && ring(x, z, 3);
    const caves = place(3, 16, edge, (x, z) => ({ ry: Math.atan2(CX - x, CZ - z), room: 4 }));
    const trees = place(9, 4.5, (x, z) => ring(x, z, 2.5), () => ({ s: 0.9 + rnd() * 0.35, room: 2.6 }));
    const bushes = place(18, 2.4, (x, z) => ring(x, z, 1.5), () => ({ s: 1.2 + rnd() * 0.6, berry: [0xe8402e, 0x4a6ae0, 0xffffff][(rnd() * 3) | 0], room: 1.4 }));
    const ke = nearest(CX, CZ, (x, z) => far(x, z, 2.5));
    return { ponds, caves, trees, bushes, all, entry: { x: cellX(ke), z: cellZ(ke) } };
})();
export const inWater = (x, z) => MEADOW.ponds.some((p) => Math.hypot(x - p.x, z - p.z) < p.r);
// Se puede pisar: el prado, sin el agua de sus estanques
export const inPond = (x, z) => inZone(x, z) && !inWater(x, z);
// El color del suelo limpio (o null: fuera del prado)
const GRASS = [0x6cc04a, 0x78cc52, 0x62b444, 0x86d45a], WATER = [0x3a9ad8, 0x4aa8e0], SAND = [0xe8d49a, 0xf0dca8];
export function lushColor(x, z) {
    if (regionAt(x, z) !== SE) return null;
    const c = Math.floor(x), r = Math.floor(z);
    for (const p of MEADOW.ponds) {
        const d = Math.hypot(x - p.x, z - p.z);
        if (d < p.r) return WATER[(c + r) & 1];
        if (d < p.r + 1.6) return SAND[(c + r) & 1];
    }
    const n = Math.sin(x * 0.21) + Math.sin(z * 0.17 + x * 0.05) + ((c * 7 + r * 3) % 3) * 0.4;
    return GRASS[Math.abs(Math.floor(n * 1.3)) % GRASS.length];
}

// Los aros de un circuito en el mundo: { x, y, z } (por encima del suelo de alrededor)
export function circuitRings(c) {
    return circuitPath(c).map(([u, v, up]) => {
        const [x, z] = toXZ(u * K, v * K);
        let g = 0;
        for (const [dx, dz] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) g = Math.max(g, groundAt(x + dx, z + dz));
        return { x, y: g + c.h + up, z };
    });
}
// Su aro de salida: un poco antes del primer aro, de cara a él (n: hacia dónde se cruza)
export function circuitStart(c, rings = circuitRings(c)) {
    const a = rings[0], b = rings[1], d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const x = a.x - ((b.x - a.x) / d) * 14, z = a.z - ((b.z - a.z) / d) * 14, y = Math.max(a.y, groundAt(x, z) + 5);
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
        const g = new THREE.Group(), body = new THREE.Group();
        g.add(body);
        this.part(body, 0.62, 0.32, 0.4, def.body, 0, 0.12, 0);
        this.part(body, 0.2, 0.18, 0.26, def.body, -0.34, 0.24, 0);
        const head = new THREE.Group();
        head.position.set(0.26, 0.42, 0);
        this.part(head, 0.26, 0.26, 0.24, def.head, 0, 0, 0);
        this.part(head, 0.16, 0.07, 0.12, def.beak, 0.19, -0.02, 0, false);
        for (const z of [-1, 1]) this.part(head, 0.04, 0.05, 0.03, INK, 0.07, 0.05, z * 0.12, false);
        if (def.ring) this.part(body, 0.2, 0.05, 0.27, WHITE, 0.26, 0.27, 0, false);
        if (def.crest) for (let i = 0; i < 3; i++) this.part(head, 0.06, 0.1 + i * 0.04, 0.06, def.wing, -0.02 - i * 0.06, 0.16 + i * 0.02, 0, false);
        if (def.plume) for (const [z, h] of [[-0.06, 0.3], [0, 0.4], [0.06, 0.3]]) this.part(body, 0.06, h, 0.05, GOLD, -0.44, 0.3 + h / 2, z, false);
        body.add(head);
        const wings = [-1, 1].map((side) => {
            const w = new THREE.Group();
            w.position.set(-0.02, 0.24, side * 0.2);
            this.part(w, 0.4, 0.08, 0.26, def.wing, -0.04, 0, side * 0.13);
            body.add(w);
            return { w, side };
        });
        if (def.glow) {
            const aura = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.65), this.glowMat(GOLD, 0.22));
            aura.position.set(0, 0.25, 0);
            body.add(aura);
        }
        g.scale.setScalar(s);
        if (Settings.art && Settings.artRarity && RARITY_INK[def.tier] !== undefined) this.rarityInk(g, def.tier); // (los de la cinemática no tienen rareza)
        return { g, body, head, wings };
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
                const p = o.geometry.parameters, h = new THREE.Mesh(box(p.width + OUTLINE * 2, p.height + OUTLINE * 2, p.depth + OUTLINE * 2), gold);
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

    // ---------- El prado limpio ----------
    buildMeadow() {
        if (this.meadow) return;
        const M = (this.meadow = new THREE.Group()), P = (...a) => this.part(M, ...a);
        const at = (x, z) => groundAt(x, z);
        // Árboles grandes de copa ancha, con flores (en su copa se posan patos)
        for (const t of MEADOW.trees) {
            const s = t.s, y = at(t.x, t.z), gT = new THREE.Group();
            gT.position.set(t.x, y, t.z);
            gT.rotation.y = t.x;
            this.part(gT, 0.7 * s, 3.2 * s, 0.7 * s, 0x7a4f2a, 0, 1.6 * s, 0);
            this.part(gT, 4.2 * s, 1.8 * s, 4.2 * s, 0x4fae4a, 0, 3.8 * s, 0);
            this.part(gT, 3.2 * s, 1.4 * s, 3.2 * s, 0x5cbc52, 0.2 * s, 5.2 * s, -0.2 * s);
            this.part(gT, 1.8 * s, 0.9 * s, 1.8 * s, 0x6cc85a, 0, 6.2 * s, 0);
            for (let i = 0; i < 6; i++) this.part(gT, 0.3, 0.3, 0.3, i % 2 ? 0xff9ac0 : 0xffffff, Math.cos(i) * 2 * s, 4.75 * s, Math.sin(i) * 2 * s, false);
            M.add(gT);
            t.top = y + 6.65 * s;
        }
        // Matas redondas con bayas (de ellas asoma la cabeza de un pato escondido)
        for (const b of MEADOW.bushes) {
            const s = b.s, y = at(b.x, b.z);
            P(1.6 * s, 1.1 * s, 1.4 * s, 0x3d8a34, b.x, y + 0.55 * s, b.z);
            P(1.1 * s, 0.7 * s, 1.2 * s, 0x4f9e3c, b.x + 0.3 * s, y + 1.2 * s, b.z - 0.1 * s);
            for (let i = 0; i < 4; i++) P(0.16, 0.16, 0.16, b.berry, b.x + Math.cos(i * 1.6) * 0.8 * s, y + 0.8 * s, b.z + Math.sin(i * 1.6) * 0.72 * s, false);
            b.top = y + 1.1 * s;
        }
        // Cuevas: un montón de roca con su boca oscura (los patos se asoman a ella)
        for (const c of MEADOW.caves) {
            const g = new THREE.Group();
            g.position.set(c.x, at(c.x, c.z), c.z);
            g.rotation.y = c.ry;
            this.part(g, 5.4, 2.6, 4.2, 0x9a948a, 0, 1.3, -0.6);
            this.part(g, 4, 1.8, 3.4, 0xa8a49c, 0.3, 3.4, -0.8);
            this.part(g, 2.2, 1.2, 2.2, 0xb8b2a8, -0.2, 4.8, -0.9);
            this.part(g, 1.6, 0.6, 1.4, 0x7a9a4a, 1.2, 4.4, -1.4); // (musgo)
            this.part(g, 2, 1.8, 0.3, 0x1a120a, 0, 0.9, 1.46, false); // (la boca)
            M.add(g);
            const f = { x: Math.sin(c.ry), z: Math.cos(c.ry) };
            c.mouth = { x: c.x + f.x * 1.9, z: c.z + f.z * 1.9, ry: Math.atan2(-f.z, f.x) };
        }
        // Estanques: nenúfares (alguno con flor) y juncos en la orilla
        for (const p of MEADOW.ponds) {
            const y = at(p.x, p.z);
            for (let i = 0; i < Math.round(p.r * 1.2); i++) {
                const a = i * 2.4, d = p.r * (0.3 + ((i * 37) % 10) / 16);
                P(0.7, 0.06, 0.7, 0x3a8a3a, p.x + Math.cos(a) * d, y + 0.02, p.z + Math.sin(a) * d, false);
                if (i % 3 === 0) P(0.18, 0.12, 0.18, 0xff9ac0, p.x + Math.cos(a) * d, y + 0.1, p.z + Math.sin(a) * d, false);
            }
            for (let i = 0; i < 10; i++) {
                const a = i * 0.9 + p.r, d = p.r + 0.3;
                P(0.1, 0.9 + (i % 3) * 0.3, 0.1, 0x5a8a3a, p.x + Math.cos(a) * d, y + 0.5, p.z + Math.sin(a) * d, false);
            }
            p.y = y + 0.05;
        }
        // Flores (a manchas de un color) y matas de hierba: en dos mallas, muchas y baratas
        const flowers = [], tufts = [], FC = [0xffffff, 0xffd23f, 0xff9ac0, 0xc8a0f0, 0xff6a5a, 0x9fd4ff];
        const rnd = seeded(99), clear = (x, z) => inPond(x, z) && MEADOW.all.every((o) => Math.hypot(o.x - x, o.z - z) > (o.r ? o.r + 1.8 : 1.6));
        for (let i = 0; i < 1200 && flowers.length < 520; i++) {
            const k = CELLS[(rnd() * CELLS.length) | 0], x = cellX(k) + (rnd() - 0.5) * 2, z = cellZ(k) + (rnd() - 0.5) * 2;
            if (!clear(x, z)) continue;
            if (rnd() < 0.3) tufts.push([x, at(x, z), z]);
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
        tufts.forEach(([x, y, z], i) => {
            d.position.set(x, y + 0.18, z); d.scale.set(0.4, 0.36, 0.4); d.rotation.set(0, x * 3, 0); d.updateMatrix();
            tm.setMatrixAt(i, d.matrix); tm.setColorAt(i, c.setHex([0x4a9a34, 0x5aae3c, 0x3d8a2c][i % 3]));
        });
        this.root.add(M);
        this.bake([M]);
        M.add(fm, tm);
        // Los escondites (cap: cuántos patos caben)
        this.spots = [
            ...MEADOW.bushes.map((b) => ({ kind: 'bush', o: b, cap: 1, n: 0 })),
            ...MEADOW.trees.map((t) => ({ kind: 'tree', o: t, cap: 2, n: 0 })),
            ...MEADOW.caves.map((c) => ({ kind: 'cave', o: c, cap: 2, n: 0 })),
            ...MEADOW.ponds.slice(1).map((p) => ({ kind: 'pond', o: p, cap: 3, n: 0 })), // (el grande es el de exhibición)
        ];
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
        return { def, m, x, z, y: groundAt(x, z), ry: Math.random() * 6, tx: x, tz: z, wait: Math.random() * 3, flee: 0, t: Math.random() * 10, state: 'out', life: 30 + Math.random() * 30, hp: def ? def.rarity.hp : 1, tired: 0, safe: 0 };
    }

    // Un pato de especie nuevo: aparece en un escondite (asomado en una mata o en la boca de una
    // cueva, posado en un árbol o nadando en un estanque) y, al rato, sale. Cuanto más rara su
    // especie, menos de ella a la vez
    spawn(def) {
        const count = (t) => this.ducks.filter((d) => d.def.tier === t).length;
        def = def || rollDuck((t) => count(t) < RARITY[t].cap, Math.random, this.has, this.force());
        const free = (this.spots || []).filter((s) => s.n < s.cap);
        if (!def || !free.length || this.ducks.length >= MAX) return null;
        const spot = free[(Math.random() * free.length) | 0], m = this.model(def), w = this.walker(def, m, 0, 0);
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
        if (def.tier >= 2) {
            // (un legendario o un mítico: una columna de luz de su color encima, que lo delata aunque
            // esté escondido)
            w.beam = new THREE.Mesh(box(1, 1, 1), this.glowMat(parseInt(def.rarity.color.slice(1), 16), 0.28));
            w.beam.scale.set(0.5, 40, 0.5);
            this.root.add(w.beam);
            if (this.onRare) this.onRare(w);
        }
        return w;
    }

    remove(w, fx = false) {
        if (w.spot) w.spot.n--;
        w.spot = null;
        if (fx && this.onFx) this.onFx('puff', w.x, w.y + 0.5, w.z);
        w.m.g.removeFromParent();
        if (w.beam) w.beam.removeFromParent();
        this.ducks = this.ducks.filter((d) => d !== w);
    }

    // ---------- Cada fotograma ----------
    // player: { x, z } del que caza (null: nadie en el prado); eye: la cámara (lo lejano crece)
    update(dt, time, player, eye = null) {
        const far = (p, near, max) => (eye ? farK(eye.distanceTo(p), near, max) : 1);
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
    }

    // Un pato de especie según su estado: escondido, posado, nadando, saltando, fuera o volviendo
    // a esconderse (y entonces desaparece)
    tick(w, dt, time, player) {
        // (los épicos o más raros sueltan destellos de su color a su alrededor)
        const sp = w.def && Settings.art && Settings.artRarity ? SPARKLE[w.def.tier] : 0;
        if (sp && this.onSparkle && w.m && w.m.g.visible && Math.random() < dt * sp) this.onSparkle(w.x + (Math.random() - 0.5) * 1.4, w.y + 0.4 + Math.random() * 1.2, w.z + (Math.random() - 0.5) * 1.4, RARITY_INK[w.def.tier]);
        if (w.beam) {
            w.beam.visible = !w.pull;
            w.beam.position.set(w.x, w.y + 20.5, w.z);
        }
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
            const g = groundAt(w.x, w.z);
            w.y = w.h0.y + (g - w.h0.y) * e + Math.sin(k * Math.PI) * 1.2;
            w.m.g.position.set(w.x, w.y, w.z);
            w.m.g.rotation.set(0, w.ry, 0);
            this.flap(w.m, 1, w.t);
            if (k >= 1) { w.state = 'out'; w.y = g; w.tx = w.x; w.tz = w.z; }
            return;
        }
        w.life -= dt;
        if (w.state === 'out' && w.life <= 0 && near > scare) {
            // A esconderse: al escondite libre más cercano (mata o cueva); al llegar, desaparece
            const s = this.spots.filter((s) => (s.kind === 'bush' || s.kind === 'cave') && s.n < s.cap).sort((a, b) => Math.hypot(a.o.x - w.x, a.o.z - w.z) - Math.hypot(b.o.x - w.x, b.o.z - w.z))[0];
            if (s) { w.state = 'leave'; w.home = s.kind === 'cave' ? s.o.mouth : s.o; w.tx = w.home.x; w.tz = w.home.z; } else w.life = 10;
        }
        if (w.state === 'leave' && near < scare) w.state = 'out';
        if (w.state === 'leave' && Math.hypot(w.x - w.home.x, w.z - w.home.z) < 1.2) return this.remove(w, true);
        this.walk(w, dt, player);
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
        if (!inPond(to.x, to.z)) to = this.freeSpot();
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
            w.y = groundAt(w.x, w.z);
            w.ry = o.mouth.ry + Math.sin(time * 0.9 + w.off) * 0.5;
        } else if (s.kind === 'tree') {
            w.x = o.x + w.off * 0.6; w.z = o.z - w.off * 0.4;
            w.y = o.top - 0.05;
            w.ry = time * 0.2 + w.off * 3;
        } else {
            const dir = w.off > 0 ? 1 : -1;
            w.x = o.x + Math.cos(w.a) * o.r * 0.6; w.z = o.z + Math.sin(w.a) * o.r * 0.6;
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
        if (player) {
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
            if (inPond(nx, nz)) { w.x = nx; w.z = nz; } else { w.tx = w.x; w.tz = w.z; w.wait = 0; }
            w.ry = Math.atan2(-dz, dx);
        } else if ((w.wait -= dt) <= 0) {
            const to = { x: w.x + (Math.random() - 0.5) * 10, z: w.z + (Math.random() - 0.5) * 10 };
            if (inPond(to.x, to.z)) { w.tx = to.x; w.tz = to.z; }
            w.wait = 1 + Math.random() * 4;
        }
        const ground = groundAt(w.x, w.z), moving = d > 0.3;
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
            g.lookAt(next.x, next.y, next.z);
            g.userData.n = new THREE.Vector3(next.x - r.x, next.y - r.y, next.z - r.z).normalize().multiplyScalar(last ? -1 : 1);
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
            const m = this.model(def);
            this.root.add(m.g);
            this.show.push({ def, m, a: (i / SHOW_N) * Math.PI * 2, r: P.r * (0.35 + (i % 3) * 0.17), sp: (i % 2 ? 1 : -1) * (0.18 + (i % 3) * 0.05) });
        });
    }

    updateShow(dt, time) {
        const P = MEADOW.ponds[0];
        for (const s of this.show) {
            s.a += dt * s.sp;
            const x = P.x + Math.cos(s.a) * s.r, z = P.z + Math.sin(s.a) * s.r, dir = s.sp > 0 ? 1 : -1;
            s.m.g.position.set(x, (P.y ?? groundAt(P.x, P.z)) + Math.sin(time * 2 + s.a) * 0.04, z);
            s.m.g.rotation.set(0, Math.atan2(-Math.cos(s.a) * dir, -Math.sin(s.a) * dir), 0);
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
        if (this.flight) for (const f of this.flight) f.m.g.removeFromParent();
        if (this.bomb) this.bomb.g.removeFromParent();
        if (this.cloud) this.cloud.g.removeFromParent();
        if (this.meadow) this.meadow.removeFromParent();
        Object.assign(this, { ducks: [], flock: [], flight: null, bomb: null, cloud: null, meadow: null, spots: null, open: false });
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
const FIRE = new THREE.Color(0xfff6b0), MID = new THREE.Color(0xff8a2e), SMOKE = new THREE.Color(0x8a7a70), SMOKE2 = new THREE.Color(0x6a5a50);
