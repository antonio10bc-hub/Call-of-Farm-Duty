// El estanque de exhibición, protagonista del prado: farolillos en su orilla, destellos en el agua,
// en medio una isla con su fuente y un pato de oro y, colgados sobre la caseta, dos botones (dar de comer y dar un juguete). Al pulsarlos, a los
// patos del estanque les llega comida (picotean) o una pelota (nadan tras ella y saltan) y les
// salen corazones. Sin menús: se apunta al botón y se hace clic
import * as THREE from 'three';
import { box } from '../render/materials.js';
import { PAL } from '../content/palette.js';
import { groundAt } from './valley.js';

export const FOOD = 'food', TOY = 'toy';
const WOOD = 0x9a6a3a, BEAK = 0xf08a1e;
const T = { food: 3.4, toy: 4.6 }; // (lo que dura cada cosa hasta los corazones; luego, un rato más)
const END = 1; // (de los corazones al final)
const BALL_R = 5; // (la pelota da vueltas a la isla a esta distancia del centro)
// Los iconos de los botones, en píxeles (de arriba abajo): un cuenco con grano y una pelota de playa
const ICON = {
    food: ['.y.y.y.', '..y.y..', 'bbbbbbb', '.bbbbb.', '..bbb..'],
    toy: ['..rwu..', '.rrwuu.', 'rrrwuuu', '.rrwuu.', '..rwu..'],
};
const ICON_C = { y: 0xffd23f, b: WOOD, r: 0xe8402e, w: 0xf6f3ea, u: 0x4aa8e0 };
const CAP = { food: BEAK, toy: 0xff7aa8 };
const step = (k, n) => Math.floor(k * n) / n; // (a saltos, como las animaciones del juego)

export class PondCare {
    constructor(pond) {
        this.pond = pond;
        this.root = new THREE.Group();
        pond.root.add(this.root);
        this.g = null;
        this.btns = [];
        this.aimed = null;
        this.act = null; // { kind, t, done: Set, ball }
        this.bits = []; // migas y pelota en el aire: { m, from, to, t, dur, apex, land }
        this.hearts = []; // { g, t, x, y, z }
        this.onEvent = null; // (main) los sonidos: 'splash', 'eat', 'boing', 'love'
        // El corazón: cinco por cuatro píxeles, de rosa fuerte, con su brillo
        const h = (this.heart = new THREE.Group()), s = 0.17, P = (...a) => pond.part(h, ...a);
        for (const x of [-1.5, 1.5]) P(2 * s, s, s, 0xff4a6a, x * s, 1.5 * s, 0);
        P(5 * s, s, s, 0xff4a6a, 0, 0.5 * s, 0);
        P(3 * s, s, s, 0xff4a6a, 0, -0.5 * s, 0);
        P(s, s, s, 0xff4a6a, 0, -1.5 * s, 0);
        P(s * 0.9, s * 0.9, 0.04, 0xffffff, -1.5 * s, 1.5 * s, s * 0.52, false);
    }

    // Todo lo del estanque (al limpiarse el prado). M: MEADOW
    build(M) {
        if (this.g) return;
        const P = (this.P = M.ponds[0]), h = M.hut, g = (this.g = new THREE.Group()), part = (...a) => this.pond.part(...a);
        const st = new THREE.Group(); // (lo que no se mueve: se junta en pocas mallas)
        g.add(st);
        this.root.add(g);
        const y0 = (this.y0 = groundAt(P.x, P.z) + 0.05);
        // La isla del medio: arena, hierba y la fuente a escalones con el pato de oro encima
        part(st, 5.4, 0.3, 5.4, 0xe8d49a, P.x, y0 + 0.1, P.z);
        part(st, 4.2, 0.5, 4.2, 0x5aae3c, P.x, y0 + 0.3, P.z);
        for (const [x, z] of [[-1.6, 1.5], [1.7, -1.4], [1.5, 1.7]]) part(st, 0.3, 0.3, 0.3, [0xff7aa8, 0xffd23f, 0xffffff][(x > 0) + (z > 0)], P.x + x, y0 + 0.7, P.z + z, false);
        part(st, 2.8, 0.7, 2.8, 0xa8a398, P.x, y0 + 0.9, P.z);
        part(st, 2.3, 0.1, 2.3, this.pond.glowMat(0x7fd0ff, 0.9), P.x, y0 + 1.26, P.z, false);
        part(st, 0.6, 1.4, 0.6, 0xb8b2a8, P.x, y0 + 1.9, P.z);
        part(st, 1.6, 0.35, 1.6, 0xa8a398, P.x, y0 + 2.75, P.z);
        const gold = this.pond.model({ body: PAL.gold, head: PAL.gold, wing: 0xe8b830, beak: BEAK, size: 1 }, 2.4);
        gold.g.position.set(P.x, y0 + 2.92, P.z);
        gold.g.rotation.y = Math.atan2(-(h.z - P.z), h.x - P.x); // (mirando a la caseta)
        st.add(gold.g);
        // (los chorros de la fuente: suben y bajan a saltos)
        this.jets = [0, 1, 2, 3].map((i) => {
            const a = i * Math.PI / 2 + 0.785, m = new THREE.Mesh(box(0.22, 1, 0.22), this.pond.glowMat(0xbfeaff, 0.8));
            m.position.set(P.x + Math.cos(a) * 0.75, y0 + 1.3, P.z + Math.sin(a) * 0.75);
            g.add(m);
            return m;
        });
        // Farolillos alrededor (no delante de la caseta): poste, farol que brilla y tejadillo
        const n = Math.round(P.r * 1.4);
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + 0.2, x = P.x + Math.cos(a) * (P.r + 1.1), z = P.z + Math.sin(a) * (P.r + 1.1);
            if (Math.hypot(x - h.x, z - h.z) < 5) continue;
            const y = groundAt(x, z);
            part(st, 0.24, 1.6, 0.24, PAL.woodDark, x, y + 0.8, z);
            part(st, 0.5, 0.5, 0.5, this.pond.glowMat(0xffd27a, 1), x, y + 1.85, z);
            part(st, 0.7, 0.16, 0.7, PAL.barn, x, y + 2.18, z);
        }
        // Destellos en el agua: rayitas blancas que se encienden y se apagan
        const N = Math.round(P.r * 3.5);
        const OFF = 3.4; // (los destellos, fuera de la isla)
        this.glints = new THREE.InstancedMesh(box(1, 1, 1), this.pond.glowMat(0xffffff, 0.85), N);
        this.glints.frustumCulled = false;
        this.glintAt = Array.from({ length: N }, (_, i) => {
            const a = i * 2.39996, d = OFF + (P.r - OFF - 0.6) * Math.sqrt((i * 0.618) % 1);
            return { x: P.x + Math.cos(a) * d, z: P.z + Math.sin(a) * d, ph: (i * 0.37) % 1, w: 0.3 + (i % 3) * 0.15 };
        });
        g.add(this.glints);
        // Los botones, colgados de un mástil sobre la caseta (giran hacia quien mira)
        const gy = groundAt(h.x, h.z);
        part(st, 0.22, 4.4, 0.22, PAL.woodDark, h.x, gy + 8.6, h.z);
        this.pond.bake([st]);
        const bg = (this.btnG = new THREE.Group());
        this.btnY = gy + 9.4;
        bg.position.set(h.x, this.btnY, h.z);
        g.add(bg);
        part(bg, 6.4, 0.24, 0.24, PAL.woodDark, 0, 1.95, 0); // (el travesaño)
        part(bg, 0.5, 0.5, 0.5, PAL.gold, 0, 2.05, 0); // (y su remate)
        this.btns = [FOOD, TOY].map((kind, i) => {
            const b = new THREE.Group(), P2 = (...a) => part(b, ...a);
            b.position.x = (i ? 1 : -1) * 1.7;
            bg.add(b);
            for (const x of [-0.9, 0.9]) P2(0.08, 0.5, 0.08, 0xc8955a, x, 1.7, 0, false); // (las cuerdas)
            P2(2.6, 3, 0.3, PAL.woodDark, 0, 0, 0); // (el tablero)
            P2(2.2, 1.45, 0.12, PAL.cream, 0, 0.6, 0.2, false);
            ICON[kind].forEach((row, r) => [...row].forEach((ch, c) => {
                if (ch !== '.') P2(0.24, 0.24, 0.1, ICON_C[ch], (c - 3) * 0.24, 0.6 + (2 - r) * 0.24, 0.3, false);
            }));
            P2(1.8, 1.05, 0.24, 0x3a2a22, 0, -0.75, 0.24); // (el aro del botón)
            const cap = new THREE.Group();
            cap.position.set(0, -0.75, 0.42);
            b.add(cap);
            part(cap, 1.4, 0.72, 0.36, CAP[kind], 0, 0, 0);
            part(cap, 0.7, 0.14, 0.06, 0xffffff, -0.18, 0.18, 0.2, false); // (su brillo)
            // (el halo al apuntarle; de paso, lo que se toca: más grande que el tablero)
            const halo = new THREE.Mesh(box(3.1, 3.5, 0.1), this.pond.glowMat(0xfff6b0, 0.6, true));
            halo.position.z = -0.25;
            halo.visible = false;
            b.add(halo);
            return { kind, b, cap, halo, press: 0, shake: 0 };
        });
    }

    clear() {
        if (this.g) this.g.removeFromParent();
        for (const o of [...this.bits, ...this.hearts]) (o.m || o.g).removeFromParent();
        if (this.act?.ball) this.act.ball.removeFromParent();
        Object.assign(this, { g: null, btns: [], aimed: null, act: null, bits: [], hearts: [] });
    }

    // El botón al que apunta el rayo (o null)
    aim(ray) {
        let hit = null;
        let best = 45; // (el más cercano, y no más lejos que esto)
        if (ray && this.g) for (const b of this.btns) {
            const d = ray.intersectObject(b.b, true)[0]?.distance ?? 1e9;
            if (d < best) { best = d; hit = b; }
        }
        this.aimed = hit;
        for (const b of this.btns) b.halo.visible = b === hit;
        return hit;
    }

    // Clic con el rayo: null (no hay botón), 'busy' (aún con lo de antes), 'empty' (no hay patos)
    // o el botón que se ha pulsado
    click(ray) {
        const b = this.aim(ray);
        if (!b) return null;
        if (this.act) { b.shake = 0.3; return 'busy'; }
        b.press = 1;
        this.start(b.kind);
        return this.pond.show.length ? b.kind : 'empty';
    }

    // El sitio de un pato del estanque y hacia dónde mira (lo que hace updateShow)
    spot(s) {
        const P = this.P;
        return { x: P.x + Math.cos(s.a) * s.r, z: P.z + Math.sin(s.a) * s.r, ry: Math.atan2(-Math.cos(s.a) * Math.sign(s.sp), -Math.sin(s.a) * Math.sign(s.sp)) };
    }

    start(kind) {
        const from = new THREE.Vector3(this.btnG.position.x, this.btnY - 1, this.btnG.position.z), P = this.P, y = this.y0;
        this.act = { kind, t: 0, done: new Set(), ball: null };
        const show = this.pond.show;
        if (kind === FOOD) {
            // Tres migas a cada pato, delante del pico (o al agua, si no hay ninguno)
            const to = show.length ? show.map((s) => {
                const p = this.spot(s), f = 0.9 * s.m.g.scale.x;
                s.care = { ry: p.ry, crumbs: [] };
                return { x: p.x + Math.cos(p.ry) * f, z: p.z - Math.sin(p.ry) * f, s };
            }) : [{ x: P.x, z: P.z }];
            to.forEach((o, i) => {
                for (let j = 0; j < 3; j++) {
                    const m = new THREE.Group();
                    this.pond.part(m, 0.24, 0.2, 0.24, j % 2 ? 0xffd23f : 0xe8b830, 0, 0, 0);
                    this.root.add(m);
                    const bit = { m, from, to: new THREE.Vector3(o.x + (j - 1) * 0.28, y + 0.08, o.z + ((j * 7) % 3 - 1) * 0.2), t: -i * 0.1 - j * 0.07, dur: 0.75, apex: 3.5 };
                    m.visible = false;
                    this.bits.push(bit);
                    if (o.s) o.s.care.crumbs.push(bit);
                }
            });
        } else {
            // La pelota de playa: cae en medio del estanque
            const m = new THREE.Group();
            this.pond.part(m, 0.9, 0.9, 0.9, 0xf6f3ea, 0, 0, 0);
            this.pond.part(m, 0.94, 0.94, 0.3, 0xe8402e, 0, 0, 0, false);
            this.pond.part(m, 0.3, 0.94, 0.94, 0x4aa8e0, 0, 0, 0, false);
            this.pond.part(m, 0.5, 0.96, 0.5, 0xffd23f, 0, 0, 0, false);
            this.root.add(m);
            this.act.ball = m;
            const a0 = show.length ? show[0].a + 0.5 * Math.sign(show[0].sp) : 0;
            this.act.ballA = a0;
            this.bits.push({ m, from, to: new THREE.Vector3(P.x + Math.cos(a0) * BALL_R, y + 0.35, P.z + Math.sin(a0) * BALL_R), t: 0, dur: 1, apex: 6, ball: true });
            show.forEach((s, i) => (s.care = { r: BALL_R - 0.4 + (i % 3) * 0.7, hop: (i * 0.23) % 0.7 }));
        }
    }

    // Lo que hace un pato del estanque mientras come o juega (true: ya está colocado)
    pose(s, dt, time) {
        const a = this.act, c = s.care;
        if (!a || !c) return false;
        const { m } = s, t = a.t, y = this.y0;
        if (a.kind === FOOD) {
            const p = this.spot(s), peck = t > 0.95 && t < T.food - 0.2;
            m.g.position.set(p.x, y + (peck ? 0 : Math.sin(time * 2 + s.a) * 0.04), p.z);
            m.g.rotation.set(0, c.ry, 0);
            // (picotea a saltos: abajo, arriba)
            m.body.rotation.z = peck ? (Math.floor((t - 0.95) * 6) % 2 ? -0.6 : -0.15) : 0;
            this.pond.flap(m, t > T.food - 0.2 ? 0.5 : 0, time);
        } else {
            // Nada deprisa hacia la pelota, en corro, y salta de alegría
            s.r += (c.r - s.r) * Math.min(1, dt * 1.5);
            s.a += dt * s.sp * (t > 1 ? 4 : 2);
            const p = this.spot(s), k = ((t + c.hop) % 0.7) / 0.7, hop = t > 1.1 && t < T.toy ? Math.sin(step(k, 6) * Math.PI) : 0;
            m.g.position.set(p.x, y + hop * 0.9, p.z);
            m.g.rotation.set(0, p.ry + (t > T.toy - 0.6 && t < T.toy ? step((t - T.toy + 0.6) / 0.6, 4) * Math.PI * 2 : 0), 0);
            m.body.rotation.z = hop * 0.25;
            this.pond.flap(m, hop > 0.2 ? 0.8 : 0, time);
        }
        return true;
    }

    update(dt, time, eye) {
        if (!this.g) return;
        // Destellos
        const d = this.pond._o3 || (this.pond._o3 = new THREE.Object3D());
        this.glintAt.forEach((o, i) => {
            const on = (time * 0.5 + o.ph) % 1 < 0.14;
            d.position.set(o.x, this.y0 + 0.04, o.z);
            d.scale.set(on ? o.w : 0, 0.04, on ? 0.1 : 0);
            d.rotation.set(0, 0.6, 0);
            d.updateMatrix();
            this.glints.setMatrixAt(i, d.matrix);
        });
        this.glints.instanceMatrix.needsUpdate = true;
        this.jets.forEach((m, i) => {
            const k = 0.6 + step((Math.sin(time * 3 + i * 1.7) + 1) / 2, 3) * 0.8;
            m.scale.y = k;
            m.position.y = this.y0 + 1.3 + k / 2;
        });
        // Los botones: de cara a quien mira, con un leve vaivén; el apuntado, algo más grande
        const bg = this.btnG;
        if (eye) bg.rotation.y = Math.atan2(eye.x - bg.position.x, eye.z - bg.position.z);
        bg.position.y = this.btnY + step((Math.sin(time * 1.6) + 1) / 2, 4) * 0.16;
        for (const b of this.btns) {
            b.press = Math.max(0, b.press - dt * 2.5);
            b.shake = Math.max(0, b.shake - dt);
            b.cap.position.z = 0.42 - (b.press > 0.6 ? 0.22 : 0);
            b.b.scale.setScalar(b === this.aimed ? 1.08 : 1);
            b.b.rotation.z = b.shake ? Math.sin(b.shake * 40) * 0.08 : 0;
            b.cap.scale.setScalar(this.act ? 0.9 : 1); // (mientras tanto, apagado)
        }
        this.updateAct(dt, time);
        // Migas y pelota por el aire (en parábola) y al caer al agua, salpicadura
        for (const b of this.bits) {
            if (b.land) continue;
            b.t += dt;
            if (b.t < 0) continue;
            const k = Math.min(1, b.t / b.dur);
            b.m.visible = true;
            b.m.position.lerpVectors(b.from, b.to, k);
            b.m.position.y += Math.sin(k * Math.PI) * b.apex;
            b.m.rotation.set(k * 7, k * 5, 0);
            if (k >= 1) {
                b.land = true;
                b.m.rotation.set(0, 0.4, 0);
                this.pond.onFx?.('pond', b.to.x, b.to.y, b.to.z);
                this.onEvent?.(b.ball ? 'boing' : 'splash');
            }
        }
        // Corazones: suben dando un bote y se van
        for (const h of this.hearts) {
            h.t += dt;
            const k = h.t / 1.6;
            h.g.position.set(h.x + Math.sin(h.t * 5) * 0.12, h.y + k * 1.8, h.z);
            h.g.scale.setScalar(k < 0.12 ? 0.6 : k > 0.8 ? step(1 - (k - 0.8) / 0.2, 3) : k < 0.2 ? 1.2 : 1);
            if (eye) h.g.rotation.y = Math.atan2(eye.x - h.x, eye.z - h.z);
            if (k >= 1) h.g.removeFromParent();
        }
        this.hearts = this.hearts.filter((h) => h.t < 1.6);
    }

    updateAct(dt, time) {
        const a = this.act;
        if (!a) return;
        a.t += dt;
        const once = (at, key) => a.t >= at && !a.done.has(key) && a.done.add(key), show = this.pond.show;
        if (a.kind === FOOD) {
            // (las migas se van comiendo)
            for (const s of show) for (const [j, b] of (s.care?.crumbs || []).entries()) if (b.land && a.t > 1.4 + j * 0.45) b.m.visible = false;
            if (once(1.4, 'eat')) this.onEvent?.('eat');
        } else if (a.ball && a.t > 1) {
            // La pelota flota, gira y bota cuando los patos la empujan
            const k = ((a.t - 1) % 0.9) / 0.9;
            a.ballA += dt * 0.5;
            a.ball.position.set(this.P.x + Math.cos(a.ballA) * BALL_R, this.y0 + 0.35 + Math.sin(step(k, 6) * Math.PI) * 0.7, this.P.z + Math.sin(a.ballA) * BALL_R);
            a.ball.rotation.y += dt * 2;
            if (once(1.9, 'b1') || once(2.8, 'b2') || once(3.7, 'b3')) this.onEvent?.('boing');
        }
        // Los corazones (dos por pato)
        const Tk = T[a.kind];
        for (const [n, at] of [[0, Tk - 0.2], [1, Tk + 0.15]]) {
            if (!once(at, `h${n}`)) continue;
            if (!n) this.onEvent?.('love');
            for (const s of show) {
                const p = s.m.g.position, sc = s.m.g.scale.x;
                this.addHeart(p.x + (n ? 0.4 : -0.3), p.y + sc * 0.75, p.z);
                if (!n) this.pond.onFx?.('love', p.x, p.y + sc * 0.6, p.z);
            }
        }
        if (a.t > Tk + END) {
            for (const s of show) {
                if (s.care?.crumbs) for (const b of s.care.crumbs) b.m.removeFromParent();
                s.care = null;
                s.m.body.rotation.set(0, 0, 0);
                this.pond.flap(s.m, 0, time);
            }
            for (const b of this.bits) b.m.removeFromParent();
            if (a.ball) this.pond.onFx?.('puff', a.ball.position.x, a.ball.position.y, a.ball.position.z);
            this.bits = [];
            this.act = null;
        }
    }

    addHeart(x, y, z) {
        const g = this.heart.clone();
        this.root.add(g);
        this.hearts.push({ g, t: 0, x, y, z });
    }
}
