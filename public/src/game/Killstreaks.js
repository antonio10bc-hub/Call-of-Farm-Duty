import * as THREE from 'three';
import { box, toon, outline, OUTLINE } from '../render/materials.js';
import { KS } from '../content/killstreaks.js';
import { SHAPE } from '../render/Particles.js';
import { Settings } from '../core/Settings.js';
import { Mushroom } from '../render/Mushroom.js';

const FIRE = [0xffffff, 0xffe03a, 0xff9a1f, 0xff3e1a];
const SMOKE = [0x5a5048, 0x7a7068, 0x3a302a, 0x9a9088];
const ASH = [0x9a948a, 0xf6f3ea, 0x4a4a54]; // (stone, white y slate de la paleta)

// Materiales por color, compartidos (las bombas salen a decenas)
const MATS = new Map();
const mat = (c) => MATS.get(c) || MATS.set(c, toon(c)).get(c);

// Caja con su contorno de tinta (las piezas de la granada, las bombas y el avión)
function hulled(parent, ink, w, h, d, color, x = 0, y = 0, z = 0) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(box(1, 1, 1), mat(color));
    m.scale.set(w, h, d);
    const o = new THREE.Mesh(box(1, 1, 1), ink);
    o.scale.set(w + OUTLINE * 2, h + OUTLINE * 2, d + OUTLINE * 2);
    g.add(m, o);
    g.position.set(x, y, z);
    parent.add(g);
    return g;
}

// Recompensas de las rachas de bajas, en el campo de tiro:
//   granadas   (racha de granadas) salen de la torre en arco hacia el montón de blancos más
//              gordo: la de fragmentación revienta; la de racimo suelta mini granadas que
//              saltan hacia fuera; la incendiaria deja un fuego que quema lo de alrededor
//   predator   la vista pasa a ser cenital: el misil baja solo, se guía mirando y se acelera
//              con el gatillo; al tocar el suelo explota (el francotirador no responde mientras)
//   bombardero un avión enorme cruza el campo soltando bombas; se sigue disparando a la vez
//   nuke       cuenta atrás de 5 s y una explosión que lo recoge todo
export class Killstreaks {
    constructor(sniper) {
        this.sn = sniper;
        this.root = new THREE.Group();
        sniper.scene.add(this.root);
        this.ink = outline(sniper.theme.outline);
        this.grenades = [];
        this.bomblets = [];
        this.fires = [];
        this.made = { bomblets: 0, fires: 0 }; // (cuántas mini granadas y fuegos ha habido: para las pruebas)
        this.bombs = [];
        this.plane = null;
        this.predator = null;
        this.nuke = null;
    }

    // La barra de la racha no baja mientras se guía el misil o cuenta la bomba nuclear
    get paused() {
        return !!this.predator || (!!this.nuke && this.nuke.boom < 0);
    }

    // Con la bomba nuclear (de la cuenta atrás hasta salir del campo) el jugador no maneja nada: la
    // vista la lleva la bomba
    get locked() {
        return !!this.nuke;
    }

    // Con la bomba nuclear en cuenta atrás el campo no se da por terminado aunque se vacíe
    get holdsEnd() {
        return !!this.nuke && this.nuke.boom < 0;
    }

    trigger(id) {
        const { hooks } = this.sn;
        if (hooks.onMedal) hooks.onMedal({ reward: id });
        if (id === 'nuke') return this.startNuke();
        if (this.sn.field.remaining === 0) return; // ya no queda nada que recoger
        if (id === 'frag' || id === 'cluster' || id === 'fire') this.throwGrenade(id);
        else if (id === 'predator') this.startPredator();
        else if (id === 'bomber') this.callBomber();
    }

    // El blanco vivo con más vecinos a menos de r (donde más se recoge de una vez). inView: si hay
    // alguno dentro de la vista, solo entre esos (la granada se ve volar hasta él)
    sideSpot(side) {
        const cam = this.sn.camera, v = new THREE.Vector3(), want = { left: -0.45, right: 0.45, center: 0 }[side];
        cam.updateMatrixWorld();
        let best = null, bestD = Infinity;
        for (const s of this.sn.field.targets) {
            if (!s.alive || !s.landed) continue;
            v.set(s.x, s.y, s.z).project(cam);
            if (v.z >= 1 || Math.abs(v.y) > 0.8) continue;
            const d = Math.abs(v.x - want);
            if (d < bestD) {
                bestD = d;
                best = s;
            }
        }
        return best;
    }

    bestSpot(r, inView = false) {
        const alive = this.sn.field.targets.filter((s) => s.alive && s.landed);
        let pool = alive;
        if (inView) {
            const cam = this.sn.camera, v = new THREE.Vector3();
            cam.updateMatrixWorld();
            const seen = alive.filter((s) => {
                v.set(s.x, s.y, s.z).project(cam);
                return v.z < 1 && Math.abs(v.x) < 0.8 && Math.abs(v.y) < 0.8;
            });
            if (seen.length) pool = seen;
        }
        let best = null, bestN = -1;
        for (const s of pool) {
            const n = alive.reduce((k, o) => k + (Math.hypot(o.x - s.x, o.z - s.z) <= r ? 1 : 0), 0);
            if (n > bestN) [best, bestN] = [s, n];
        }
        return best;
    }

    // ---------- Granadas ----------
    // Salen de delante de la cámara, abajo a la derecha (como lanzadas con la mano) para que se
    // vean salir; son gordas, brillan y dejan estela de humo y chispas. Cada tipo con su color:
    // fragmentación verde, racimo gris con bandas amarillas, incendiaria roja con brillo naranja
    // side: 'left', 'right' o 'center': a lo que se ve en ese lado de la pantalla (el prólogo:
    // una a cada lado y la última al centro)
    throwGrenade(type = 'frag', side = null) {
        const t = (side && this.sideSpot(side)) || this.bestSpot(type === 'fire' ? KS.fire.radius : KS.grenade.radius, true);
        if (!t) return;
        const [body, band, shine] = { frag: [0x5a7a3a, 0x3a5a2a, 0xffe03a], cluster: [0x7a7a6a, 0xffd23f, 0xffe03a], fire: [0xc8402e, 0x8a2a1e, 0xff9a1f] }[type];
        const g = new THREE.Group();
        hulled(g, this.ink, 0.42, 0.52, 0.42, body);
        hulled(g, this.ink, 0.44, 0.08, 0.44, band, 0, -0.06, 0);
        if (type === 'cluster') hulled(g, this.ink, 0.44, 0.08, 0.44, band, 0, 0.14, 0);
        hulled(g, this.ink, 0.16, 0.12, 0.22, 0xc8c0b0, 0, 0.32, 0.05);
        const glow = new THREE.Mesh(box(1, 1, 1), new THREE.MeshBasicMaterial({ color: shine, side: THREE.BackSide }));
        glow.scale.set(0.62, 0.72, 0.62);
        g.add(glow);
        this.root.add(g);
        const cam = this.sn.camera;
        cam.updateMatrixWorld();
        const from = cam.getWorldPosition(new THREE.Vector3())
            .addScaledVector(cam.getWorldDirection(new THREE.Vector3()), 2.4)
            .addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), 0.2)
            .addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion), -0.4);
        // Arco bajo: así no se sale por arriba de la pantalla
        const arc = Math.min(KS.grenade.arc, 1.2 + Math.hypot(t.x - from.x, t.z - from.z) * 0.08);
        this.grenades.push({ obj: g, glow, from, x: t.x, z: t.z, t: 0, arc, trail: 0, type });
        this.sn.hooks.sfx.play('grenade');
    }

    // Racimo: revienta pequeña y suelta las mini granadas en corona (cada una a su aire)
    burstCluster(x, z) {
        const C = KS.cluster;
        this.sn.blast(x, z, C.radius, 0.5);
        for (let k = 0; k < C.bombs; k++) {
            const a = (k / C.bombs) * Math.PI * 2 + Math.random() * 0.6, v = C.spread * (0.6 + Math.random() * 0.6);
            const b = new THREE.Group();
            hulled(b, this.ink, 0.2, 0.24, 0.2, 0x7a7a6a);
            hulled(b, this.ink, 0.22, 0.05, 0.22, 0xffd23f);
            b.position.set(x, 0.5, z);
            this.root.add(b);
            this.made.bomblets++;
            this.bomblets.push({ obj: b, vx: Math.sin(a) * v, vz: Math.cos(a) * v, vy: 5 + Math.random() * 2, trail: 0 });
        }
    }

    // Incendiaria: fogonazo pequeño y queda un fuego en el suelo (mancha quemada y brillo naranja)
    startFire(x, z) {
        const r = KS.fire.radius, sn = this.sn;
        sn.blast(x, z, 1.2, 0.6);
        const scorch = new THREE.Mesh(box(1, 1, 1), mat(0x3a2a1e));
        scorch.scale.set(r * 1.7, 0.03, r * 1.7);
        scorch.position.set(x, 0.02, z);
        scorch.rotation.y = Math.PI / 4;
        const glow = new THREE.Mesh(box(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.35, depthWrite: false }));
        glow.scale.set(r * 2, 0.05, r * 2);
        glow.position.set(x, 0.06, z);
        this.root.add(scorch, glow);
        this.made.fires++;
        this.fires.push({ x, z, t: KS.fire.time, tick: 0, scorch, glow });
        sn.waves.spawn(x, z, 0xff9a1f, r * 1.4, 0.5);
        sn.hooks.sfx.play('boom');
    }

    // ---------- Misil Predator ----------
    startPredator() {
        if (this.predator) return;
        const sn = this.sn, c = this.bestSpot(KS.predator.radius) || { x: sn.field.cx, z: sn.field.cz };
        sn.setAds(false);
        sn.pending = false;
        this.predator = { x: c.x, z: c.z, y: KS.predator.height, boost: false, yaw: sn.lookYaw };
        sn.hooks.sfx.play('missile');
        if (sn.hooks.onPredator) sn.hooks.onPredator(true);
    }

    // Guiar el misil: lo que se gira la vista mueve el punto de impacto (más fino al acercarse)
    steer(dx, dy, rate) {
        const p = this.predator;
        if (!p) return;
        const k = rate * KS.predator.steer * (0.35 + 0.65 * (p.y / KS.predator.height));
        const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw), fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
        const f = this.sn.field, xs = f.poly.map((q) => q.x), zs = f.poly.map((q) => q.z);
        p.x = Math.min(Math.max(...xs) + 4, Math.max(Math.min(...xs) - 4, p.x + (rx * dx - fx * dy) * k));
        p.z = Math.min(Math.max(...zs) + 4, Math.max(Math.min(...zs) - 4, p.z + (rz * dx - fz * dy) * k));
    }

    boost() {
        const p = this.predator;
        if (!p || p.boost) return;
        p.boost = true;
        this.sn.hooks.sfx.play('boost');
    }

    endPredator() {
        if (!this.predator) return;
        this.predator = null;
        if (this.sn.hooks.onPredator) this.sn.hooks.onPredator(false);
    }

    // Cámara del misil: mirando hacia abajo, con el norte de la vista hacia donde miraba el tirador
    aimCamera(camera) {
        const p = this.predator;
        camera.position.set(p.x, Math.max(5, p.y), p.z); // sin meterse entre las matas
        camera.rotation.set(-Math.PI / 2 + 0.001, p.yaw, 0);
        camera.fov = 70;
        camera.updateProjectionMatrix();
    }

    // ---------- Bombardero ----------
    buildPlane() {
        const g = new THREE.Group(), ink = this.ink, OL = 0x6a7a5a, DK = 0x4a5a3e;
        hulled(g, ink, 1.6, 1.5, 9.5, OL);
        hulled(g, ink, 1.2, 1.0, 1.2, 0x9fdcff, 0, 0.35, 5.0);   // morro acristalado
        hulled(g, ink, 14, 0.28, 2.3, OL, 0, 0.1, 0.8);          // alas
        hulled(g, ink, 4.8, 0.22, 1.3, DK, 0, 0.3, -4.3);        // estabilizador
        hulled(g, ink, 0.24, 2.2, 1.5, DK, 0, 1.4, -4.2);        // deriva
        hulled(g, ink, 1.0, 0.5, 2.4, DK, 0, -0.85, 0.6);        // compuerta de bombas
        g.userData.props = [];
        for (const x of [-4.8, -2.5, 2.5, 4.8]) {
            hulled(g, ink, 0.75, 0.75, 1.6, DK, x, -0.1, 1.3);
            const prop = hulled(g, ink, 2.0, 0.14, 0.08, 0x2a2a2a, x, -0.1, 2.2);
            g.userData.props.push(prop);
        }
        // Escarapelas en las alas
        for (const x of [-5.5, 5.5]) hulled(g, ink, 1.0, 0.04, 1.0, 0xffffff, x, 0.26, 0.8).add(new THREE.Mesh(box(0.55, 0.06, 0.55), mat(0xc8402e)));
        g.scale.setScalar(1.875); // 1.5 veces más grande que antes (las bombas no)
        return g;
    }

    // (dir: por dónde entra; sin él, por cualquier lado)
    callBomber(dir = null) {
        if (this.plane) return;
        const f = this.sn.field, a = dir ? Math.atan2(dir.x, dir.z) : Math.random() * Math.PI * 2;
        dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
        const model = this.buildPlane();
        model.rotation.y = a;
        this.root.add(model);
        const half = 40 + f.radius;
        this.plane = { model, dir, x0: f.cx - dir.x * half, z0: f.cz - dir.z * half, dist: 0, len: half * 2, drop: 0 };
        this.sn.hooks.sfx.play('plane');
    }

    // ---------- Bomba nuclear ----------
    // La bomba cae desde lo alto del cielo sobre el centro del campo durante la cuenta atrás (cada
    // vez más deprisa) y la vista la sigue; explota al tocar el suelo
    startNuke() {
        if (this.nuke) return;
        const sn = this.sn, f = sn.field, ink = this.ink;
        if (sn.scoped) sn.setAds(false); // (se baja el arma: la vista sigue a la bomba)
        const bomb = new THREE.Group();
        const BODY = 0x6a7a5a, DARK = 0x3a4a32;
        hulled(bomb, ink, 1.6, 3.2, 1.6, BODY);                    // cuerpo
        hulled(bomb, ink, 1.2, 0.7, 1.2, BODY, 0, -1.9, 0);        // morro
        hulled(bomb, ink, 0.7, 0.4, 0.7, DARK, 0, -2.4, 0);
        hulled(bomb, ink, 1.7, 0.5, 1.7, 0xffcc33, 0, 0.3, 0);     // banda amarilla
        for (const r of [0, Math.PI / 2]) {
            const fin = hulled(bomb, ink, 2.6, 1.1, 0.12, DARK, 0, 2.1, 0); // aletas de cola
            fin.rotation.y = r;
        }
        hulled(bomb, ink, 1.0, 0.3, 1.0, DARK, 0, 1.75, 0);
        // Símbolo de radiación (negro sobre la banda) y luz roja que parpadea en la cola
        for (const r of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
            const s = new THREE.Mesh(box(0.38, 0.32, 0.04), mat(0x2a1a0e));
            s.position.set(Math.sin(r) * 0.87, 0.3, Math.cos(r) * 0.87);
            s.rotation.y = r;
            bomb.add(s);
        }
        const light = hulled(bomb, ink, 0.3, 0.3, 0.3, 0xff2a1a, 0, 2.75, 0);
        bomb.scale.setScalar(1.95); // 1.5 veces más grande que antes
        bomb.position.set(f.cx, KS.nuke.height, f.cz);
        this.root.add(bomb);
        sn.setAds(false);
        this.nuke = { t: KS.nuke.countdown, boom: -1, sec: 0, bomb, light, trail: 0 };
        sn.hooks.sfx.play('nukeFall');
    }

    detonate() {
        const sn = this.sn, f = sn.field, N = this.nuke;
        N.boom = 0;
        this.root.remove(N.bomb);
        // Bola de fuego gigante en el centro del campo: cubos anidados, de blanco a rojo
        N.ball = [0xffffff, 0xffe03a, 0xff9a1f, 0xff3e1a].map((c, i) => {
            const m = new THREE.Mesh(box(1, 1, 1), new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false }));
            m.position.set(f.cx, 2, f.cz);
            m.renderOrder = 10 - i;
            this.root.add(m);
            return m;
        });
        // y la seta (la de la bomba de los patos), a la escala del campo
        N.mush = new Mushroom(this.root, { x: f.cx, y: 0, z: f.cz }, Math.max(1.8, f.radius / 7), { life: 1.15 });
        const P = sn.particles;
        P.burst(f.cx, 2, f.cz, 500, FIRE, { speed: 40, up: 20, size: 1.2, ttl: 1.6, grav: 2, shape: SHAPE.puff });
        P.burst(f.cx, 4, f.cz, 400, SMOKE, { speed: 10, up: 22, size: 2.6, ttl: 5, grav: -3, shape: SHAPE.puff });
        P.burst(f.cx, 0.5, f.cz, 400, [sn.theme.dust, 0x8a5a34], { speed: 45, up: 2, size: 0.9, ttl: 2, grav: 1, shape: SHAPE.puff });
        for (const [r, ttl, col] of [[20, 0.5, 0xffffff], [40, 1, 0xffe03a], [70, 1.6, 0xff9a1f], [100, 2.4, 0xfff3d6]]) sn.waves.spawn(f.cx, f.cz, col, r, ttl);
        sn.trauma = 1;
        sn.hooks.sfx.play('nuke');
        if (sn.hooks.onNuke) sn.hooks.onNuke();
        // Los alienígenas que anden por el campo y los ovnis pequeños del cielo, abatidos, y todo lo
        // que queda, recogido
        for (const w of sn.walkers.list.filter((x) => x.alive)) sn.walkers.shoot(w);
        for (const fl of sn.flyers.list.filter((x) => !x.falling)) sn.flyers.shoot(fl);
        const all = f.targets.filter((s) => s.alive);
        for (const s of all) s.landed = true;
        if (all.length) sn.harvest(all);
        sn.checkEnd();
    }

    update(dt, rawDt) {
        const sn = this.sn;
        // Granadas en vuelo: arco, giro, brillo que late y estela
        this.grenades = this.grenades.filter((g) => {
            g.t += dt;
            const k = Math.min(1, g.t / KS.grenade.flight);
            const o = g.obj.position;
            o.set(g.from.x + (g.x - g.from.x) * k, g.from.y + (0.25 - g.from.y) * k + Math.sin(k * Math.PI) * g.arc, g.from.z + (g.z - g.from.z) * k);
            g.obj.rotation.set(g.t * 9, g.t * 4, 0);
            g.glow.scale.setScalar(0.62 + Math.abs(Math.sin(g.t * 14)) * 0.18);
            if ((g.trail -= dt) <= 0) {
                g.trail = 0.025;
                sn.particles.spawn(o.x, o.y, o.z, (Math.random() - 0.5) * 0.3, 0.4, (Math.random() - 0.5) * 0.3, 0.16 + Math.random() * 0.1, 0.7, Math.random() < 0.65 ? SMOKE[(Math.random() * 3) | 0] : 0xffe03a, -0.5);
            }
            if (k < 1) return true;
            g.glow.material.dispose();
            this.root.remove(g.obj);
            if (g.type === 'cluster') this.burstCluster(g.x, g.z);
            else if (g.type === 'fire') this.startFire(g.x, g.z);
            else sn.blast(g.x, g.z, KS.grenade.radius, 0.7);
            return false;
        });
        // Mini granadas del racimo: saltan hacia fuera y revientan al caer
        this.bomblets = this.bomblets.filter((b) => {
            b.vy -= 18 * dt;
            const o = b.obj.position;
            o.x += b.vx * dt;
            o.y += b.vy * dt;
            o.z += b.vz * dt;
            b.obj.rotation.x += dt * 10;
            b.obj.rotation.z += dt * 7;
            if ((b.trail -= dt) <= 0) {
                b.trail = 0.04;
                sn.particles.spawn(o.x, o.y, o.z, 0, 0.3, 0, 0.1, 0.4, Math.random() < 0.5 ? 0xffe03a : SMOKE[1], -0.5);
            }
            if (o.y > 0.15 || b.vy > 0) return true;
            this.root.remove(b.obj);
            sn.blast(o.x, o.z, KS.cluster.bombRadius, 0.5);
            return false;
        });
        // Fuegos de la incendiaria: llamas que suben y, cada poco, quema lo que haya dentro
        this.fires = this.fires.filter((f) => {
            f.t -= dt;
            const r = KS.fire.radius, live = Math.min(1, f.t / 0.8);
            for (let k = 0; k < 3; k++) {
                if (Math.random() > live) continue;
                const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r;
                sn.particles.spawn(f.x + Math.sin(a) * d, 0.15, f.z + Math.cos(a) * d, (Math.random() - 0.5) * 0.4, 1.6 + Math.random() * 1.6, (Math.random() - 0.5) * 0.4, 0.16 + Math.random() * 0.16, 0.45 + Math.random() * 0.3, FIRE[1 + ((Math.random() * 3) | 0)], -2);
            }
            if (Math.random() < dt * 4) sn.particles.spawn(f.x + (Math.random() - 0.5) * r, 1.2, f.z + (Math.random() - 0.5) * r, 0, 1.4, 0, 0.5 + Math.random() * 0.4, 1.6, SMOKE[(Math.random() * 3) | 0], -1);
            f.glow.material.opacity = 0.35 + Math.sin(f.t * 18) * 0.08;
            if ((f.tick -= dt) <= 0 && f.t > 0) {
                f.tick = KS.fire.tick;
                sn.catchAt(f.x, f.z, r);
            }
            if (f.t > 0) return true;
            this.root.remove(f.scorch, f.glow);
            f.glow.material.dispose();
            return false;
        });
        // Misil: baja, y al llegar al suelo, ¡boom! y la vista del misil se corta en seco (vuelve
        // a la del tirador, que ve la explosión)
        const p = this.predator;
        if (p) {
            p.y -= (p.boost ? KS.predator.boost : KS.predator.speed) * rawDt;
            if (p.y <= 0.6) {
                this.endPredator();
                sn.blast(p.x, p.z, KS.predator.radius, 1.8);
            }
        }
        // Bombardero y sus bombas
        const pl = this.plane;
        if (pl) {
            pl.dist += KS.bomber.speed * dt;
            const x = pl.x0 + pl.dir.x * pl.dist, z = pl.z0 + pl.dir.z * pl.dist;
            pl.model.position.set(x, KS.bomber.height, z);
            for (const pr of pl.model.userData.props) pr.rotation.z += rawDt * 40;
            // Suelta bombas mientras pasa por encima del campo (contando lo que avanzan al caer)
            const f = sn.field, ahead = KS.bomber.speed * 0.55;
            const over = Math.hypot(x + pl.dir.x * ahead - f.cx, z + pl.dir.z * ahead - f.cz) < f.radius * 0.95;
            if (over && (pl.drop -= dt) <= 0) {
                pl.drop = KS.bomber.every;
                const b = new THREE.Group();
                hulled(b, this.ink, 0.35, 0.35, 0.8, 0x3a3a34);
                b.position.set(x + (Math.random() - 0.5) * 1.5, KS.bomber.height - 1.2, z + (Math.random() - 0.5) * 1.5);
                b.rotation.y = pl.model.rotation.y;
                this.root.add(b);
                this.bombs.push({ obj: b, vx: pl.dir.x * KS.bomber.speed * 0.8, vz: pl.dir.z * KS.bomber.speed * 0.8, vy: 0 });
            }
            if (pl.dist >= pl.len) {
                this.root.remove(pl.model);
                this.plane = null;
            }
        }
        this.bombs = this.bombs.filter((b) => {
            b.vy -= 24 * dt;
            b.obj.position.x += b.vx * dt;
            b.obj.position.y += b.vy * dt;
            b.obj.position.z += b.vz * dt;
            b.obj.rotation.x = Math.min(1.4, b.obj.rotation.x + dt * 1.6); // el morro cae hacia abajo
            if (b.obj.position.y > 0.2) return true;
            this.root.remove(b.obj);
            sn.blast(b.obj.position.x, b.obj.position.z, KS.bomber.radius, 0.9);
            return false;
        });
        // Bomba nuclear: cuenta atrás, explosión y bola de fuego que lo llena todo
        const N = this.nuke;
        if (N) {
            if (N.boom < 0) {
                N.t -= rawDt;
                const sec = Math.max(0, Math.ceil(N.t));
                if (sec !== N.sec) {
                    N.sec = sec;
                    if (sn.hooks.onNukeCount) sn.hooks.onNukeCount(sec);
                    if (sec > 0) sn.hooks.sfx.play('siren');
                }
                // La bomba: cae acelerando (llega al suelo justo a cero), se bambolea, deja humo y
                // la vista la sigue
                const k = 1 - Math.max(0, N.t) / KS.nuke.countdown, f = sn.field, B = N.bomb;
                B.position.y = 3.6 + (KS.nuke.height - 3.6) * (1 - k * k);
                B.rotation.set(Math.sin(N.t * 3) * 0.06, N.t * 0.8, Math.cos(N.t * 2.6) * 0.06);
                N.light.visible = Math.sin(N.t * 14) > 0;
                if ((N.trail -= rawDt) <= 0) {
                    N.trail = 0.03;
                    sn.particles.spawn(f.cx + (Math.random() - 0.5), B.position.y + 6, f.cz + (Math.random() - 0.5), 0, 1, 0, 0.5 + Math.random() * 0.5, 1.4, SMOKE[(Math.random() * 4) | 0], -1);
                }
                if (!sn.ks.predator) {
                    const dx = f.cx - sn.pos.x, dz = f.cz - sn.pos.z, dy = B.position.y - sn.pos.y;
                    const yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(dy, Math.hypot(dx, dz));
                    const a = 1 - Math.exp(-rawDt * 5);
                    sn.lookYaw += Math.atan2(Math.sin(yaw - sn.lookYaw), Math.cos(yaw - sn.lookYaw)) * a;
                    sn.lookPitch += (Math.min(1.45, pitch) - sn.lookPitch) * a;
                }
                if (N.t <= 0) this.detonate();
            } else {
                N.boom += rawDt;
                // (y, pasado el fogonazo, la ceniza que cae alrededor: copos que bajan despacio)
                if (N.boom > 0.8 && Settings.art && Settings.artNuke) {
                    for (N.ash = (N.ash || 0) + rawDt * 45; N.ash >= 1; N.ash--) {
                        const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 14;
                        sn.particles.spawn(sn.pos.x + Math.cos(a) * r, sn.pos.y + 4 + Math.random() * 6, sn.pos.z + Math.sin(a) * r, 0.4 + Math.random() * 0.3, -0.6, (Math.random() - 0.5) * 0.4, 0.05 + Math.random() * 0.04, 5, ASH[(Math.random() * ASH.length) | 0], 0.15, SHAPE.flake);
                    }
                }
                sn.trauma = Math.max(sn.trauma, Math.max(0, 1 - N.boom / 3));
                if (N.mush && !N.mush.update(rawDt)) N.mush = null;
                N.ball.forEach((m, i) => {
                    const grow = Math.min(1, N.boom / (0.5 + i * 0.15)), fade = Math.max(0, (N.boom - 1 - i * 0.2) / 1.6);
                    m.scale.setScalar(Math.max(0.0001, (4 + 24 * (1 - (1 - grow) ** 3)) * (0.55 + i * 0.15)));
                    m.material.opacity = Math.max(0, 1 - fade);
                    m.rotation.y += rawDt * (0.5 + i * 0.3);
                    m.visible = fade < 1;
                });
            }
        }
    }

    // Al terminar el campo: deja de guiarse el misil (lo demás sigue hasta salir)
    stopControl() {
        this.endPredator();
    }

    // Al salir del campo de tiro: fuera todo
    clear() {
        this.endPredator();
        for (const m of [...this.root.children]) this.root.remove(m);
        if (this.nuke && this.nuke.ball) for (const m of this.nuke.ball) m.material.dispose();
        if (this.nuke && this.nuke.mush) this.nuke.mush.dispose();
        for (const f of this.fires) f.glow.material.dispose();
        this.grenades = [];
        this.bomblets = [];
        this.fires = [];
        this.bombs = [];
        this.plane = null;
        this.nuke = null;
    }
}
