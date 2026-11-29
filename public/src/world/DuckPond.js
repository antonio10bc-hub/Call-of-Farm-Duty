import * as THREE from 'three';
import { VoxelModel } from '../render/VoxelModel.js';
import { REGIONS, G, GN, cellX, cellZ, regionAt, groundAt, isWater, toXZ, VW } from './valley.js';
import { CIRCUITS, circuitPath, rollDuck } from '../content/ducks.js';

// El prado de los patos (la margen este, la parcela de PRONTO), en coordenadas del mundo: la
// interrogación que flota sobre ella, los patos que se cazan con el lazo (de su especie, color y
// tamaño), la bandada del lago que se mudó allí, los cubos brillantes que empiezan los circuitos,
// los aros del circuito en marcha, el lazo y el pato que se monta.
const K = VW / 150; // (la escala del boceto del valle)
const WHITE = 0xf6f3ea, ORANGE = 0xf08a1e, INK = 0x2a1a0e, GOLD = 0xffd23f;
const FLOCK = { body: WHITE, head: WHITE, wing: 0xd8d4c8, beak: ORANGE, size: 1 };
const POP = 14;
const RING_BOX = new THREE.BoxGeometry(0.4, 0.7, 0.4); // (cada trozo de un aro) // patos de especie en el prado a la vez
const Q = ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..']; // (la interrogación, en píxeles)

export const SE = REGIONS.findIndex((r) => r.place === 'se');
// Las celdas del prado (sin agua): para repartir a los patos y saber su centro
const CELLS = [];
for (let k = 0; k < GN * GN; k++) if (G.reg[k] === SE && !G.water[k]) CELLS.push(k);
export const POND_AT = (() => {
    const x = CELLS.reduce((s, k) => s + cellX(k), 0) / CELLS.length, z = CELLS.reduce((s, k) => s + cellZ(k), 0) / CELLS.length;
    // (el centro puede caer fuera si la zona es curva: la celda más cercana a él)
    const k = CELLS.reduce((b, k) => (Math.hypot(cellX(k) - x, cellZ(k) - z) < Math.hypot(cellX(b) - x, cellZ(b) - z) ? k : b), CELLS[0]);
    return { x: cellX(k), z: cellZ(k) };
})();
export const inPond = (x, z) => regionAt(x, z) === SE && !isWater(x, z);
const randomCell = () => {
    const k = CELLS[(Math.random() * CELLS.length) | 0];
    return { x: cellX(k) + (Math.random() - 0.5) * 1.6, z: cellZ(k) + (Math.random() - 0.5) * 1.6 };
};

// Los aros de un circuito en el mundo: { x, y, z } (por encima del suelo de alrededor)
export function circuitRings(c) {
    return circuitPath(c).map(([u, v, up]) => {
        const [x, z] = toXZ(u * K, v * K);
        let g = 0;
        for (const [dx, dz] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) g = Math.max(g, groundAt(x + dx, z + dz));
        return { x, y: g + c.h + up, z };
    });
}
// Dónde está su cubo: un poco antes del primer aro (hacia atrás desde el segundo)
export function circuitCube(c, rings = circuitRings(c)) {
    const a = rings[0], b = rings[1], d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const x = a.x - ((b.x - a.x) / d) * 12, z = a.z - ((b.z - a.z) / d) * 12;
    return { x, y: Math.max(a.y, groundAt(x, z) + 4), z };
}

export class DuckPond extends VoxelModel {
    constructor(outlineColor) {
        super(outlineColor);
        this.open = false;
        this.ducks = []; // los de especie: { def, m, x, z, y, ry, tx, tz, wait, flee, t, pull }
        this.flock = []; // la bandada del lago (no se cazan): { m, ... }
        this.flight = null; // la cinemática: la bandada en el aire
        this.glow = new Map(); // (materiales que brillan, por color)
        // La interrogación sobre el prado
        this.sign = new THREE.Group();
        Q.forEach((row, j) => [...row].forEach((ch, i) => ch === '#' && this.part(this.sign, 0.7, 0.7, 0.7, GOLD, (i - 2) * 0.7, (6 - j) * 0.7, 0)));
        this.sign.position.set(POND_AT.x, groundAt(POND_AT.x, POND_AT.z) + 5, POND_AT.z);
        this.sign.visible = false;
        this.root.add(this.sign);
        // Los cubos brillantes de los circuitos y sus aros
        this.rings = CIRCUITS.map((c) => circuitRings(c));
        this.cubes = CIRCUITS.map((c, i) => {
            const at = circuitCube(c, this.rings[i]), g = new THREE.Group();
            const shell = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), this.glowMat(0x7dffe8, 0.35));
            const core = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 2.4), this.glowMat(0xfff6b0, 0.85));
            g.add(shell, core);
            g.position.set(at.x, at.y, at.z);
            g.visible = false;
            this.root.add(g);
            return { g, shell, core, at, c };
        });
        this.ringGroup = new THREE.Group();
        this.root.add(this.ringGroup);
        this.active = null; // { c, k, meshes }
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
        this.rider = null; // el pato que se monta: { def, m, yawG }
    }

    glowMat(color, opacity) {
        const key = `${color}/${opacity}`;
        if (!this.glow.has(key)) this.glow.set(key, this.own(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })));
        return this.glow.get(key);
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
        return { g, body, head, wings };
    }

    // Aleteo: k de 0 (plegadas) a 1 (batiendo); t, el reloj
    flap(m, k, t) {
        const a = k > 0 ? Math.sin(t * 22) * 1.1 * k + 0.3 * k : 0;
        for (const { w, side } of m.wings) w.rotation.x = side * -a;
    }

    // ---------- La cinemática: la bandada del lago se va al prado ----------
    // lifeDucks: los patos del lago que se van (se esconden y salen sus copias, con alas)
    takeOff(lifeDucks) {
        this.flight = lifeDucks.map((d, i) => {
            const m = this.model(FLOCK), p = d.g.position, to = randomCell();
            m.g.position.copy(p);
            this.root.add(m.g);
            d.gone = true;
            d.g.visible = false;
            return { m, from: p.clone(), to: { x: to.x, y: groundAt(to.x, to.z), z: to.z }, delay: i * 0.25, t: 0 };
        });
    }

    // La bandada en vuelo (dur: lo que dura el viaje); el centro de la bandada, para la cámara
    updateFlight(dt, time, dur) {
        if (!this.flight) return null;
        const c = new THREE.Vector3();
        let landed = 0;
        for (const f of this.flight) {
            f.t += dt;
            const k = Math.min(1, Math.max(0, (f.t - f.delay) / dur)), e = k * k * (3 - 2 * k);
            const x = f.from.x + (f.to.x - f.from.x) * e, z = f.from.z + (f.to.z - f.from.z) * e;
            const y = f.from.y + (f.to.y - f.from.y) * e + Math.sin(k * Math.PI) * 18;
            f.m.g.position.set(x, y, z);
            f.m.g.rotation.y = Math.atan2(-(f.to.z - f.from.z), f.to.x - f.from.x);
            f.m.body.rotation.z = k < 0.5 ? 0.35 * (1 - k * 2) : -0.25 * (k - 0.5) * 2; // (sube con el pico arriba y baja planeando)
            this.flap(f.m, k > 0 && k < 1 ? 1 : 0, time + f.delay);
            if (k >= 1) landed++;
            c.add(f.m.g.position);
        }
        c.divideScalar(this.flight.length);
        return { center: c, landed: landed === this.flight.length };
    }

    // Ya en el prado: la bandada se queda allí paseando
    land() {
        if (!this.flight) return;
        for (const f of this.flight) this.flock.push(this.walker(null, f.m, f.to.x, f.to.z));
        this.flight = null;
    }

    // Abre el prado (sin cinemática, al cargar una partida): la bandada ya está allí
    setOpen(on, lifeDucks = []) {
        this.open = on;
        this.sign.visible = on;
        for (const c of this.cubes) c.g.visible = on;
        if (!on) return;
        for (const d of lifeDucks) {
            if (d.gone) continue;
            d.gone = true;
            d.g.visible = false;
            const at = randomCell(), m = this.model(FLOCK);
            this.root.add(m.g);
            this.flock.push(this.walker(null, m, at.x, at.z));
        }
        while (this.ducks.length < POP) this.spawn();
    }

    walker(def, m, x, z) {
        return { def, m, x, z, y: groundAt(x, z), ry: Math.random() * 6, tx: x, tz: z, wait: Math.random() * 3, flee: 0, t: Math.random() * 10, hop: 0 };
    }

    // Un pato de especie nuevo en el prado (a veces llega volando desde arriba)
    spawn(def = rollDuck(), fly = false) {
        const at = randomCell(), m = this.model(def), w = this.walker(def, m, at.x, at.z);
        if (fly) w.y += 14;
        this.root.add(m.g);
        this.ducks.push(w);
        return w;
    }

    remove(w) {
        w.m.g.removeFromParent();
        this.ducks = this.ducks.filter((d) => d !== w);
    }

    // ---------- Cada fotograma ----------
    // player: { x, z } del que caza (null: nadie en el prado)
    update(dt, time, player) {
        this.t += dt;
        if (this.sign.visible) {
            this.sign.rotation.y = time * 1.4;
            this.sign.position.y = groundAt(POND_AT.x, POND_AT.z) + 5 + Math.sin(time * 2) * 0.4;
        }
        for (const c of this.cubes) {
            if (!c.g.visible) continue;
            c.core.rotation.set(time * 0.9, time * 1.3, 0);
            c.shell.rotation.y = -time * 0.4;
            c.g.position.y = c.at.y + Math.sin(time * 1.5 + c.c.i) * 0.5;
            c.shell.material.opacity = 0.25 + Math.sin(time * 3) * 0.08;
        }
        if (this.active) {
            const { meshes, k } = this.active;
            meshes.forEach((r, i) => {
                r.visible = i >= k;
                r.scale.setScalar(i === k ? 1 + Math.sin(time * 6) * 0.06 : 1);
            });
        }
        for (const w of this.ducks) this.walk(w, dt, time, player);
        for (const w of this.flock) this.walk(w, dt, time, null);
        this.updateFx(dt);
    }

    // Un pato del prado: pasea; si el que caza se acerca, huye aleteando (más rápido cuanto más raro)
    walk(w, dt, time, player) {
        const g = w.m.g;
        w.t += dt;
        if (w.pull) return; // (lo lleva el lazo)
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
        const sp = (1.1 + w.flee * 3.6) * rs;
        if (d > 0.3) {
            const nx = w.x + (dx / d) * sp * dt, nz = w.z + (dz / d) * sp * dt;
            if (inPond(nx, nz)) { w.x = nx; w.z = nz; } else { w.tx = w.x; w.tz = w.z; w.wait = 0; }
            w.ry = Math.atan2(-dz, dx);
        } else if ((w.wait -= dt) <= 0) {
            const to = Math.random() < 0.7 ? { x: w.x + (Math.random() - 0.5) * 10, z: w.z + (Math.random() - 0.5) * 10 } : randomCell();
            if (inPond(to.x, to.z)) { w.tx = to.x; w.tz = to.z; }
            w.wait = 1 + Math.random() * 4;
        }
        const ground = groundAt(w.x, w.z), moving = d > 0.3;
        // (al llegar volando, baja poco a poco; al huir, saltitos con las alas abiertas)
        w.y = w.y > ground + 0.05 ? Math.max(ground, w.y - dt * 6) : ground;
        const hop = moving ? Math.abs(Math.sin(w.t * (8 + w.flee * 6))) * (0.06 + w.flee * 0.35) : 0;
        g.position.set(w.x, w.y + hop, w.z);
        g.rotation.set(moving ? Math.sin(w.t * 9) * 0.15 : 0, w.ry, 0);
        w.m.head.rotation.z = moving ? 0 : Math.sin(w.t * 1.3) * 0.25;
        this.flap(w.m, Math.max(w.flee, w.y > ground + 0.1 ? 1 : 0), w.t);
    }

    // ---------- Los circuitos ----------
    startCircuit(i) {
        this.stopCircuit();
        const rings = this.rings[i];
        const meshes = rings.map((r, k) => {
            const g = new THREE.Group(), next = rings[k + 1] || rings[k - 1], last = k === rings.length - 1;
            for (let j = 0; j < 32; j++) {
                const a = (j / 32) * Math.PI * 2;
                const m = new THREE.Mesh(RING_BOX, this.glowMat(last ? 0xff5a3a : (j >> 2) % 2 ? GOLD : 0xfff6b0, 0.9));
                m.rotation.z = a;
                m.position.set(Math.cos(a) * 3.2, Math.sin(a) * 3.2, 0);
                g.add(m);
            }
            g.position.set(r.x, r.y, r.z);
            g.lookAt(next.x, next.y, next.z); // (de cara al siguiente: se cruza de frente)
            this.ringGroup.add(g);
            return g;
        });
        this.active = { i, k: 0, meshes, rings };
        return this.active;
    }

    stopCircuit() {
        if (!this.active) return;
        for (const m of this.active.meshes) m.removeFromParent();
        this.active = null;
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
