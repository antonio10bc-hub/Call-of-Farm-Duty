import * as THREE from 'three';
import { groundAt, regionAt, OUT, toUV, toXZ, VW, VH } from '../world/valley.js';
import { inPond, MEADOW, RING_R, START_R, footGround, footWalk } from '../world/DuckPond.js';
import { CIRCUITS } from '../content/ducks.js';
import { damp } from '../core/math.js';
import { refreshSolids, solidUnder } from '../world/Solids.js';

// El jugador en el prado de los patos, en primera persona:
//   'lasso': a pie por el prado (WASD, ratón mira, espacio salta) con el lazo (clic: lanzarlo)
//   'ride':  montado en un pato. En el aire vuela siempre hacia delante, hacia donde se mira (W
//            acelera, S frena, espacio sube, Mayús baja; A/D giran); al bajar hasta el suelo se
//            posa y anda (WASD) por cualquier parte del valle; espacio despega otra vez.
// update() devuelve lo que ha pasado (para los carteles y los sonidos de main.js).
const EYE = 1.6, WALK = 5, RUN = 9, GRAV = 22, JUMP = 7;
const STEP = 0.45, BODY = 0.35, DUCK_BODY = 0.5; // (a pie: lo que se sube sin saltar y lo ancho del cuerpo)
const CRUISE = 13, SLOW = 6, CLIMB = 9, TURN = 1.6, TOP = 95;
// Hasta dónde se vuela (en u, v del valle): un poco más allá de todos los aros, sin llegar a ver
// el valle por fuera (la cara de atrás de las montañas, los lados cortados). A SOFT del borde el
// pato empieza a girar solo hacia el centro; en el borde, se para ahí
const BOUND = { u0: -14, u1: VW + 14, v0: -26, v1: VH + 26 }, SOFT = 14; // (los aros: u 5-182, v -9-205)
// El mundo por el que se anda y se vuela: el valle (main.js lo amplía a las islas flotantes al
// abrirse las Tierras Salvajes). ground: la altura del suelo; walk: por dónde se anda a pie;
// roam: dónde se posa y anda el pato; bound: los límites del vuelo (en el boceto)
export const RIDE_WORLD = { ground: footGround(groundAt), walk: footWalk(inPond), roam: (x, z) => regionAt(x, z) !== OUT, bound: BOUND };
export const BOOST = 24; // (la punta con W: con ella y un pato raro se calculan las medallas)
export const RUN_IDLE = 15; // (s sin pasar un aro: el circuito se cancela)
export const GHOST_HZ = 8; // (muestras por segundo de la vuelta grabada: el fantasma)
const _f = new THREE.Vector3(), _v = new THREE.Vector3();

export class DuckRide {
    constructor(pond) {
        this.pond = pond;
        this.mode = null;
        this.x = 0; this.y = 0; this.z = 0; this.vy = 0;
        this.yaw = 0; this.pitch = 0; this.bob = 0;
        this.held = false;
        this.throwT = 0; // (lo que falta para poder lanzar otra vez)
        this.lasso = null; // { p, v, t, hit, back }
        this.air = false; this.spd = 0; this.flapT = 0;
        this.run = null; // el circuito en marcha: { i, t, k, idle }
        this.kick = 0; // (el golpe de velocidad al empezar o pasar un aro: la cámara abre el ángulo)
        this.prev = new THREE.Vector3();
        this.ghostFor = null; // (main.js) ghostFor(i): la mejor vuelta guardada de ese circuito
    }

    startLasso(at = null) {
        this.pond.dismount();
        this.stopRun();
        this.mode = 'lasso';
        refreshSolids(); // (casas, edificios y rocas: se choca con ellos y se sube a lo bajo)
        const p = at && RIDE_WORLD.walk(at.x, at.z) ? at : MEADOW.entry;
        this.x = p.x; this.z = p.z; this.y = RIDE_WORLD.ground(p.x, p.z); this.vy = 0;
        this.held = true;
        if (!at) { this.yaw = Math.PI * 0.75; this.pitch = -0.15; }
    }

    startRide(def) {
        this.mode = 'ride';
        refreshSolids();
        this.rider = this.pond.mount(def);
        // (cómo vuela este pato: su rareza, su especie y su tamaño)
        this.speedK = def.speed; this.turnK = def.turn; this.climbK = def.climb;
        this.air = false; this.spd = 0; this.vy = 0; this.held = true;
        this.y = RIDE_WORLD.ground(this.x, this.z);
        this.endLasso();
    }

    stop() {
        this.mode = null;
        this.pond.dismount();
        this.stopRun();
        this.endLasso();
    }

    look(dx, dy) {
        this.yaw -= dx * 0.0025;
        this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch - dy * 0.0025));
    }

    // La dirección de la mirada
    forward(out = _f) {
        const cp = Math.cos(this.pitch);
        return out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    }

    // ---------- El lazo ----------
    throw(camera) {
        if (this.mode !== 'lasso' || this.lasso || this.throwT > 0) return false;
        this.throwT = 0.5;
        const f = this.forward(new THREE.Vector3());
        const p = camera.position.clone().addScaledVector(f, 0.8);
        p.y -= 0.3;
        this.lasso = { p, v: f.multiplyScalar(26).add(new THREE.Vector3(0, 3.5, 0)), t: 0, hit: null, back: 0 };
        this.pond.loop.visible = this.pond.rope.visible = true;
        return true;
    }

    endLasso() {
        this.lasso = null;
        this.pond.loop.visible = this.pond.rope.visible = false;
    }

    updateLasso(dt, camera, ev) {
        const L = this.lasso, pond = this.pond;
        this.throwT = Math.max(0, this.throwT - dt);
        if (!L) return;
        // (la mano: abajo a la derecha de la vista)
        const hand = _v.set(0.35, -0.35, -0.6).applyQuaternion(camera.quaternion).add(camera.position);
        L.t += dt;
        if (L.hit) {
            // Atrapado: el pato vuela hacia el que caza, encogiendo, y entra en la colección
            const w = L.hit;
            w.pull += dt * 1.6;
            const k = Math.min(1, w.pull);
            w.m.g.position.lerpVectors(w.from, hand, k * k);
            w.m.g.scale.setScalar(w.s0 * (1 - k * 0.8));
            w.m.g.rotation.y += dt * 8;
            pond.flap(w.m, 1, L.t);
            L.p.copy(w.m.g.position).y += 0.4 * w.s0 * (1 - k);
            if (k >= 1) {
                pond.remove(w);
                ev.push({ type: 'catch', def: w.def });
                this.endLasso();
                return;
            }
        } else if (L.back) {
            L.back += dt;
            L.p.lerp(hand, Math.min(1, L.back * 6));
            if (L.back > 0.3) return this.endLasso();
        } else {
            L.v.y -= 14 * dt;
            L.p.addScaledVector(L.v, dt);
            for (const w of pond.ducks) {
                if (w.pull || w.safe > 0) continue;
                const s = w.def.size, gp = w.m.g.position;
                if (Math.hypot(L.p.x - gp.x, L.p.y - (gp.y + 0.35 * s * 1.9), L.p.z - gp.z) < 0.8 + 0.45 * s) {
                    if (w.hp > 1) {
                        // (no basta: se suelta, huye y queda más cansado; el lazo vuelve)
                        w.hp--;
                        pond.escape(w, this);
                        L.back = 0.001;
                        ev.push({ type: 'break', def: w.def, left: w.hp });
                        break;
                    }
                    L.hit = w;
                    w.pull = 0.001;
                    w.from = gp.clone();
                    w.s0 = w.m.g.scale.x;
                    ev.push({ type: 'hit', def: w.def });
                    break;
                }
            }
            if (!L.hit && !L.back && (L.p.y < RIDE_WORLD.ground(L.p.x, L.p.z) || L.t > 1.3)) {
                L.back = 0.001;
                ev.push({ type: 'miss' });
            }
        }
        pond.loop.position.copy(L.p);
        pond.loop.rotation.y = L.t * 6;
        const a = pond.rope.geometry.attributes.position;
        a.setXYZ(0, hand.x, hand.y, hand.z);
        a.setXYZ(1, L.p.x, L.p.y, L.p.z);
        a.needsUpdate = true;
    }

    // ---------- Los circuitos ----------
    // ghost: la mejor vuelta grabada ({ d: id del pato, p: [x, y, z, giro, ...] }), para el fantasma
    startRun(i, ghost = null) {
        // path: la vuelta, grabada (GHOST_HZ veces por segundo); splits: cuándo pasa cada aro
        this.run = { i, t: 0, k: 0, idle: 0, path: [], splits: [] };
        this.record();
        this.pond.startCircuit(i, ghost);
        this.kick = 1;
    }

    record() {
        const r = this.run, q = (v) => Math.round(v * 10) / 10;
        r.path.push(q(this.x), q(this.y), q(this.z), Math.round(this.yaw * 100) / 100);
    }

    stopRun() {
        this.run = null;
        this.pond.stopCircuit();
    }

    // ¿Ha cruzado (del fotograma anterior a este) el plano de un aro (centro c, normal n) por
    // dentro de su radio r? side: 1 en el sentido de n, -1 al revés, 0 si no lo cruza
    crossed(c, n, r) {
        const p0 = this.prev, p1 = _v.set(this.x, this.y + 0.6, this.z);
        const d0 = (p0.x - c.x) * n.x + (p0.y - c.y) * n.y + (p0.z - c.z) * n.z, d1 = (p1.x - c.x) * n.x + (p1.y - c.y) * n.y + (p1.z - c.z) * n.z;
        if ((d0 > 0) === (d1 > 0)) {
            // (muy cerca del centro también vale: un fotograma justo encima del plano)
            return Math.abs(d1) < 0.4 && Math.hypot(p1.x - c.x, p1.y - c.y, p1.z - c.z) < r ? Math.sign(d1 - d0 || 1) : 0;
        }
        const k = d0 / (d0 - d1), x = p0.x + (p1.x - p0.x) * k - c.x, y = p0.y + (p1.y - p0.y) * k - c.y, z = p0.z + (p1.z - p0.z) * k - c.z;
        return Math.hypot(x, y, z) < r ? (d1 > d0 ? 1 : -1) : 0;
    }

    updateRun(dt, ev) {
        const pond = this.pond;
        if (!this.run) {
            // Un aro de salida: se cruza por el lado bueno y empieza su circuito (al revés, nada)
            for (const s of pond.starts) {
                if (!s.g.visible) continue;
                const side = this.crossed(s.at, s.at.n, START_R);
                if (side > 0) {
                    this.startRun(s.c.i, this.ghostFor ? this.ghostFor(s.c.i) : null);
                    ev.push({ type: 'start', c: s.c, at: s.at });
                    return;
                }
                if (side < 0) ev.push({ type: 'wrong', c: s.c });
            }
            return;
        }
        const r = this.run, A = pond.active, ring = A.rings[r.k], mesh = A.meshes[r.k];
        r.t += dt;
        r.idle += dt;
        A.t = r.t; // (para el fantasma)
        while (r.path.length / 4 <= r.t * GHOST_HZ) this.record();
        if (this.crossed(ring, mesh.userData.n, RING_R + 0.4)) {
            pond.passRing(r.k);
            r.k++;
            r.idle = 0;
            r.splits.push(Math.round(r.t * 100) / 100);
            A.k = r.k;
            this.kick = Math.max(this.kick, 0.6);
            if (r.k >= A.rings.length) {
                this.record();
                ev.push({ type: 'finish', c: CIRCUITS[r.i], time: r.t, at: ring, path: r.path, splits: r.splits, duck: this.rider && this.rider.def.id });
                this.stopRun();
            } else ev.push({ type: 'ring', k: r.k, n: A.rings.length, at: ring, c: CIRCUITS[r.i], t: r.t });
        } else if (r.idle > RUN_IDLE) {
            ev.push({ type: 'cancel', c: CIRCUITS[r.i] });
            this.stopRun();
        }
    }

    // ---------- Cada fotograma ----------
    update(dt, keys, camera) {
        const ev = [];
        if (this.mode === 'lasso') this.walkLasso(dt, keys, camera);
        else if (this.mode === 'ride') {
            this.prev.set(this.x, this.y + 0.6, this.z);
            this.ride(dt, keys, camera, ev);
            this.updateRun(dt, ev);
        }
        this.kick = Math.max(0, this.kick - dt * 1.8);
        this.updateLasso(dt, camera, ev);
        return ev;
    }

    // A pie por el prado (solo por él: los bordes paran)
    walkLasso(dt, keys, camera) {
        const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
        const s = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
        const sp = keys.has('shift') ? RUN : WALK, len = Math.hypot(f, s) || 1;
        const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
        const vx = ((-sy * f + cy * s) / len) * sp, vz = ((-cy * f - sy * s) / len) * sp;
        const nx = this.x + vx * dt, nz = this.z + vz * dt;
        // (un sólido para si su alto pasa de un paso sobre los pies y del que ya se pisa: si se
        // empieza dentro de uno, se puede salir)
        const here = solidUnder(this.x, this.z, BODY), free = (x, z) => { const t = solidUnder(x, z, BODY); return t <= this.y + STEP || t <= here; };
        if (RIDE_WORLD.walk(nx, this.z) && free(nx, this.z)) this.x = nx;
        if (RIDE_WORLD.walk(this.x, nz) && free(this.x, nz)) this.z = nz;
        const g = Math.max(RIDE_WORLD.ground(this.x, this.z), solidUnder(this.x, this.z, BODY * 0.6)), grounded = this.y <= g + 0.01;
        const press = keys.has(' ') && !this.held;
        this.held = keys.has(' ');
        if (press && grounded) this.vy = JUMP;
        this.vy -= GRAV * dt;
        this.y += this.vy * dt;
        if (this.y < g) { this.y = g; this.vy = 0; } else if (grounded && this.vy <= 0) this.y = damp(this.y, g, 12, dt);
        const moving = (f || s) && grounded;
        this.bob += moving ? dt * sp * 1.6 : 0;
        camera.position.set(this.x, this.y + EYE + (moving ? Math.sin(this.bob) * 0.06 : 0), this.z);
        camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    }

    // Dentro de los límites del vuelo (si se pasa, se le deja en el borde); devuelve si está cerca
    // del borde (para girar hacia dentro)
    bound() {
        const [u, v] = toUV(this.x, this.z), B = RIDE_WORLD.bound;
        const cu = Math.max(B.u0, Math.min(B.u1, u)), cv = Math.max(B.v0, Math.min(B.v1, v));
        if (cu !== u || cv !== v) [this.x, this.z] = toXZ(cu, cv);
        return cu < B.u0 + SOFT || cu > B.u1 - SOFT || cv < B.v0 + SOFT || cv > B.v1 - SOFT;
    }

    // Montado: volando o andando por el valle
    ride(dt, keys, camera, ev) {
        const up = keys.has(' '), down = keys.has('shift') || keys.has('control') || keys.has('c');
        const press = up && !this.held;
        this.held = up;
        const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
        const turn = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
        const g = Math.max(RIDE_WORLD.ground(this.x, this.z), solidUnder(this.x, this.z, BODY * 0.6)), kS = this.speedK || 1, m = this.rider.m;
        this.flapT += dt;
        if (this.air) {
            this.yaw -= turn * TURN * (this.turnK || 1) * dt;
            const target = (f > 0 ? BOOST : f < 0 ? SLOW : CRUISE) * kS;
            this.spd = damp(this.spd, target, 2, dt);
            const dir = this.forward();
            this.x += dir.x * this.spd * dt;
            this.z += dir.z * this.spd * dt;
            const cl = CLIMB * (this.climbK || 1);
            this.y += (dir.y * this.spd + (up ? cl : 0) - (down ? cl : 0)) * dt;
            if (this.bound()) {
                // (gira solo hacia el centro del valle, que está en el origen)
                let d = Math.atan2(this.x, this.z) - this.yaw;
                d = Math.atan2(Math.sin(d), Math.cos(d));
                this.yaw += d * Math.min(1, dt * 1.6);
            }
            this.y = Math.min(TOP, this.y);
            // Al tocar el suelo, se posa (aunque venga en picado: el pato frena con las patas)
            if (this.y <= g + 0.05) {
                if (RIDE_WORLD.roam(this.x, this.z)) {
                    this.y = g;
                    this.air = false;
                    this.spd = 0;
                    ev.push({ type: 'land' });
                } else this.y = g + 0.05; // (entre islas: roza el mar de nubes, sin posarse)
            }
            this.rider.yawG.rotation.set(0, this.yaw + Math.PI / 2, 0);
            m.body.rotation.set(-turn * 0.35, 0, this.pitch * 0.5);
            this.pond.flap(m, up || f > 0 || this.pitch > 0.2 ? 1 : 0.35, this.flapT);
        } else {
            // Andando (anadeando): WASD, por cualquier parte del valle; espacio despega
            const s = turn, sp = (keys.has('shift') ? 9 : 6) * kS, len = Math.hypot(f, s) || 1;
            const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
            const nx = this.x + ((-sy * f + cy * s) / len) * sp * dt, nz = this.z + ((-cy * f - sy * s) / len) * sp * dt;
            // (con los sólidos como a pie: el pato sube lo bajo y lo alto le para)
            const here = solidUnder(this.x, this.z, DUCK_BODY), free = (x, z) => { const t = solidUnder(x, z, DUCK_BODY); return t <= this.y + STEP || t <= here; };
            const ok = (x, z) => RIDE_WORLD.roam(x, z) && Math.abs(RIDE_WORLD.ground(x, z) - this.y) < 2.5 && free(x, z);
            if (ok(nx, this.z)) this.x = nx;
            if (ok(this.x, nz)) this.z = nz;
            this.bound();
            const g2 = Math.max(RIDE_WORLD.ground(this.x, this.z), solidUnder(this.x, this.z, DUCK_BODY * 0.6));
            this.y = g2 > this.y ? g2 : damp(this.y, g2, 14, dt);
            const moving = !!(f || s);
            this.bob += moving ? dt * 9 : 0;
            if (press) {
                this.air = true;
                this.y += 1.2;
                this.spd = CRUISE * kS * 0.7;
                this.pitch = Math.max(this.pitch, 0.25);
                ev.push({ type: 'takeoff' });
            }
            this.rider.yawG.rotation.set(0, this.yaw + Math.PI / 2, 0);
            m.body.rotation.set(moving ? Math.sin(this.bob) * 0.12 : 0, 0, 0);
            this.pond.flap(m, 0, 0);
        }
        // El pato, debajo del jinete; la cámara, sobre su lomo (por detrás de la cabeza)
        const wob = this.air ? 0 : Math.abs(Math.sin(this.bob)) * 0.12;
        this.rider.yawG.position.set(this.x, this.y + wob, this.z);
        // Mirando hacia abajo, la cámara se adelanta por encima de la cabeza y sube un poco: así el
        // pato queda detrás y abajo, y no tapa lo que hay debajo
        const low = Math.max(0, -this.pitch);
        const back = _v.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).multiplyScalar(-1.1 + low * 2.6);
        camera.position.set(this.x + back.x, this.y + wob + 2.4 + low * 1.2, this.z + back.z);
        camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    }
}
