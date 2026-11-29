import * as THREE from 'three';
import { groundAt, regionAt, OUT } from '../world/valley.js';
import { inPond, POND_AT } from '../world/DuckPond.js';
import { CIRCUITS } from '../content/ducks.js';
import { damp } from '../core/math.js';

// El jugador en el prado de los patos, en primera persona:
//   'lasso': a pie por el prado (WASD, ratón mira, espacio salta) con el lazo (clic: lanzarlo)
//   'ride':  montado en un pato. En el aire vuela siempre hacia delante, hacia donde se mira (W
//            acelera, S frena, espacio sube, Mayús baja; A/D giran); al bajar hasta el suelo se
//            posa y anda (WASD) por cualquier parte del valle; espacio despega otra vez.
// update() devuelve lo que ha pasado (para los carteles y los sonidos de main.js).
const EYE = 1.6, WALK = 5, RUN = 9, GRAV = 22, JUMP = 7;
const CRUISE = 13, BOOST = 24, SLOW = 6, CLIMB = 9, TOP = 95, EDGE = 160;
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
        this.run = null; // el circuito en marcha: { i, t, k }
        this.cubeWait = 0;
    }

    startLasso(at = null) {
        this.pond.dismount();
        this.stopRun();
        this.mode = 'lasso';
        const p = at && inPond(at.x, at.z) ? at : POND_AT;
        this.x = p.x; this.z = p.z; this.y = groundAt(p.x, p.z); this.vy = 0;
        this.held = true;
        if (!at) { this.yaw = Math.PI * 0.75; this.pitch = -0.15; }
    }

    startRide(def) {
        this.mode = 'ride';
        this.rider = this.pond.mount(def);
        this.speedK = def.rarity.speed;
        this.air = false; this.spd = 0; this.vy = 0; this.held = true;
        this.y = groundAt(this.x, this.z);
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
                if (w.pull) continue;
                const s = w.def.size, gp = w.m.g.position;
                if (Math.hypot(L.p.x - gp.x, L.p.y - (gp.y + 0.35 * s * 1.9), L.p.z - gp.z) < 0.8 + 0.45 * s) {
                    L.hit = w;
                    w.pull = 0.001;
                    w.from = gp.clone();
                    w.s0 = w.m.g.scale.x;
                    ev.push({ type: 'hit', def: w.def });
                    break;
                }
            }
            if (!L.hit && (L.p.y < groundAt(L.p.x, L.p.z) || L.t > 1.3)) {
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
    startRun(i) {
        this.run = { i, t: 0, k: 0 };
        this.pond.startCircuit(i);
    }

    stopRun() {
        this.run = null;
        this.pond.stopCircuit();
    }

    updateRun(dt, ev) {
        const pond = this.pond;
        this.cubeWait = Math.max(0, this.cubeWait - dt);
        if (!this.run) {
            // Un cubo brillante: se atraviesa y empieza su circuito
            if (this.cubeWait > 0) return;
            for (const c of pond.cubes) {
                const p = c.g.position;
                if (Math.abs(this.x - p.x) < 3.2 && Math.abs(this.y - p.y) < 3.6 && Math.abs(this.z - p.z) < 3.2) {
                    this.startRun(c.c.i);
                    ev.push({ type: 'start', c: c.c });
                    return;
                }
            }
            return;
        }
        const r = this.run, ring = pond.active.rings[r.k];
        r.t += dt;
        // (los aros se cruzan con el cuerpo del pato: el centro, a la altura del jinete menos un poco)
        if (Math.hypot(this.x - ring.x, this.y + 0.6 - ring.y, this.z - ring.z) < 3.4) {
            r.k++;
            pond.active.k = r.k;
            if (r.k >= pond.active.rings.length) {
                ev.push({ type: 'finish', c: CIRCUITS[r.i], time: r.t });
                this.stopRun();
                this.cubeWait = 3;
            } else ev.push({ type: 'ring', k: r.k, n: pond.active.rings.length });
        }
    }

    // ---------- Cada fotograma ----------
    update(dt, keys, camera) {
        const ev = [];
        if (this.mode === 'lasso') this.walkLasso(dt, keys, camera);
        else if (this.mode === 'ride') {
            this.ride(dt, keys, camera, ev);
            this.updateRun(dt, ev);
        }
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
        if (inPond(nx, this.z)) this.x = nx;
        if (inPond(this.x, nz)) this.z = nz;
        const g = groundAt(this.x, this.z), grounded = this.y <= g + 0.01;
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

    // Montado: volando o andando por el valle
    ride(dt, keys, camera, ev) {
        const up = keys.has(' '), down = keys.has('shift') || keys.has('control') || keys.has('c');
        const press = up && !this.held;
        this.held = up;
        const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
        const turn = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
        const g = groundAt(this.x, this.z), kS = this.speedK || 1, m = this.rider.m;
        this.flapT += dt;
        if (this.air) {
            this.yaw -= turn * 1.6 * dt;
            const target = (f > 0 ? BOOST : f < 0 ? SLOW : CRUISE) * kS;
            this.spd = damp(this.spd, target, 2, dt);
            const dir = this.forward();
            this.x += dir.x * this.spd * dt;
            this.z += dir.z * this.spd * dt;
            this.y += (dir.y * this.spd + (up ? CLIMB : 0) - (down ? CLIMB : 0)) * dt;
            this.x = Math.max(-EDGE, Math.min(EDGE, this.x));
            this.z = Math.max(-EDGE, Math.min(EDGE, this.z));
            this.y = Math.min(TOP, this.y);
            // Al tocar el suelo, se posa (aunque venga en picado: el pato frena con las patas)
            if (this.y <= g + 0.05) {
                this.y = g;
                this.air = false;
                this.spd = 0;
                ev.push({ type: 'land' });
            }
            this.rider.yawG.rotation.set(0, this.yaw + Math.PI / 2, 0);
            m.body.rotation.set(-turn * 0.35, 0, this.pitch * 0.5);
            this.pond.flap(m, up || f > 0 || this.pitch > 0.2 ? 1 : 0.35, this.flapT);
        } else {
            // Andando (anadeando): WASD, por cualquier parte del valle; espacio despega
            const s = turn, sp = (keys.has('shift') ? 9 : 6) * kS, len = Math.hypot(f, s) || 1;
            const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
            const nx = this.x + ((-sy * f + cy * s) / len) * sp * dt, nz = this.z + ((-cy * f - sy * s) / len) * sp * dt;
            const ok = (x, z) => regionAt(x, z) !== OUT && Math.abs(groundAt(x, z) - this.y) < 2.5;
            if (ok(nx, this.z)) this.x = nx;
            if (ok(this.x, nz)) this.z = nz;
            this.y = damp(this.y, groundAt(this.x, this.z), 14, dt);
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
        const back = _v.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).multiplyScalar(-1.1);
        camera.position.set(this.x + back.x, this.y + wob + 2.4, this.z + back.z);
        camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    }
}
