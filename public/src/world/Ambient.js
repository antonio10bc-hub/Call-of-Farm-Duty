import * as THREE from 'three';
import { box, glow, CHIMNEYS } from '../render/materials.js';
import { SHAPE } from '../render/Particles.js';
import { PAL } from '../content/palette.js';
import { groundAt, isWater, regionAt, OUT } from './valley.js';
import { WIND } from '../render/foliage.js';

// Arte, Pilar 3 (DEBUG > ARTE > 6 · MAPA > VIDA DEL VALLE): lo que se mueve por el valle sin que
// nadie lo toque, alrededor de donde mira la cámara:
//   - bandadas de pájaros en V que cruzan el valle de vez en cuando (de día)
//   - mariposas que revolotean sobre la hierba (de día)
//   - luciérnagas que se encienden y apagan sobre la hierba (de noche; con su halo)
//   - humo de las chimeneas del pueblo (bocanadas que suben y se las lleva el viento)
const BIRDS = 10, FLIES = 24, BUGS = 40;
const BUTTERFLY = [PAL.pink, PAL.gold, PAL.white, PAL.violet, PAL.orange];
const _d = new THREE.Object3D(), _c = new THREE.Color();
const rand = (a, b) => a + Math.random() * (b - a);

export class Ambient {
    constructor(parent, particles) {
        this.P = particles;
        this.root = new THREE.Group();
        parent.add(this.root);
        const inst = (geo, mat, n) => {
            const m = new THREE.InstancedMesh(geo, mat, n);
            m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            m.frustumCulled = false;
            m.count = 0;
            this.root.add(m);
            return m;
        };
        // Pájaros: cuerpo y dos alas, en silueta de pizarra
        this.birdMesh = inst(box(1, 1, 1), new THREE.MeshBasicMaterial({ color: PAL.slate }), BIRDS * 3);
        this.birds = [];
        this.flockT = rand(4, 10);
        // Mariposas: dos alas de su color
        this.flyMesh = inst(box(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), FLIES * 2);
        this.flies = Array.from({ length: FLIES }, (_, i) => ({ home: null, ph: Math.random() * 6, sp: rand(0.7, 1.3), c: BUTTERFLY[i % BUTTERFLY.length] }));
        this.flies.forEach((f, i) => { this.flyMesh.setColorAt(i * 2, _c.setHex(f.c)); this.flyMesh.setColorAt(i * 2 + 1, _c.setHex(f.c)); });
        // Luciérnagas: un punto que brilla (con halo de noche: capa de brillo)
        this.bugMesh = glow(inst(box(0.2, 0.2, 0.2), new THREE.MeshBasicMaterial({ color: PAL.grassLight }), BUGS));
        this.bugs = Array.from({ length: BUGS }, () => ({ home: null, ph: Math.random() * 6, blink: rand(1.5, 4) }));
        this.smokeT = 0;
        this.enabled = true;
        // El suelo y dónde se puede posar la vida (main.js lo amplía a las islas flotantes): fuera
        // del valle y de las islas no hay mariposas ni luciérnagas
        this.ground = groundAt;
        this.land = (x, z) => regionAt(x, z) !== OUT && !isWater(x, z);
    }

    // Un sitio de hierba cerca del punto (no en el agua ni en el vacío); null: ninguno
    spot(fx, fz, r) {
        for (let k = 0; k < 8; k++) {
            const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r, x = fx + Math.cos(a) * d, z = fz + Math.sin(a) * d;
            if (this.land(x, z)) return { x, z };
        }
        return null;
    }

    // focus: donde mira la cámara (en el mundo); night: lo de noche que es; dist: lo lejos que está
    update(dt, time, focus, night, dist) {
        this.root.visible = this.enabled;
        if (!this.enabled) return;
        const day = night < 0.4, R = Math.min(30, 10 + dist * 0.35);
        // ---- Pájaros ----
        if (day && (this.flockT -= dt) <= 0 && !this.birds.length) {
            this.flockT = rand(18, 35);
            const a = Math.random() * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a), n = 4 + ((Math.random() * 3) | 0), y = this.ground(focus.x, focus.z) + rand(10, 14);
            for (let i = 0; i < n; i++) {
                const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
                // (en V: la que va delante y las demás detrás, a cada lado)
                this.birds.push({ x: focus.x - dx * 70 - dx * row * 1.6 + -dz * side * row * 1.2, z: focus.z - dz * 70 - dz * row * 1.6 + dx * side * row * 1.2, y: y + row * 0.2, dx, dz, ph: Math.random() * 6, t: 0 });
            }
        }
        let nb = 0;
        this.birds = this.birds.filter((b) => {
            b.t += dt;
            b.x += b.dx * 7 * dt;
            b.z += b.dz * 7 * dt;
            if (b.t > 22) return false;
            const yaw = Math.atan2(b.dx, b.dz), flap = Math.floor((time * 10 + b.ph) % 2) ? 0.6 : -0.3; // (a dos fotogramas)
            for (const [w, h, d, ox, rz] of [[0.25, 0.12, 0.6, 0, 0], [0.7, 0.05, 0.3, 0.42, flap], [0.7, 0.05, 0.3, -0.42, -flap]]) {
                _d.position.set(b.x, b.y + Math.sin(rz) * 0.2, b.z);
                _d.rotation.set(0, yaw, 0);
                _d.translateX(ox);
                _d.rotateZ(rz);
                _d.scale.set(w, h, d);
                _d.updateMatrix();
                this.birdMesh.setMatrixAt(nb++, _d.matrix);
            }
            return true;
        });
        this.birdMesh.count = nb;
        this.birdMesh.instanceMatrix.needsUpdate = true;
        // ---- Mariposas (de día) ----
        let nf = 0;
        if (day) this.flies.forEach((f, i) => {
            if (!f.home || Math.hypot(f.home.x - focus.x, f.home.z - focus.z) > R * 1.3) f.home = this.spot(focus.x, focus.z, R);
            if (!f.home) return;
            const t = time * f.sp + f.ph, x = f.home.x + Math.sin(t * 0.7) * 1.6 + Math.sin(t * 1.9) * 0.4, z = f.home.z + Math.cos(t * 0.5) * 1.4;
            const y = this.ground(x, z) + 0.7 + Math.sin(t * 2.3) * 0.25, open = Math.floor(time * 12 + i) % 2 ? 0.9 : 0.15;
            for (const s of [-1, 1]) {
                _d.position.set(x, y, z);
                _d.rotation.set(0, t * 0.8, 0);
                _d.translateX(s * 0.14);
                _d.rotateZ(s * open);
                _d.scale.set(0.28, 0.03, 0.22);
                _d.updateMatrix();
                this.flyMesh.setMatrixAt(nf++, _d.matrix);
            }
        });
        this.flyMesh.count = nf;
        this.flyMesh.instanceMatrix.needsUpdate = true;
        if (this.flyMesh.instanceColor) this.flyMesh.instanceColor.needsUpdate = true;
        // ---- Luciérnagas (de noche) ----
        let ng = 0;
        if (night > 0.5) this.bugs.forEach((g) => {
            if (!g.home || Math.hypot(g.home.x - focus.x, g.home.z - focus.z) > R * 1.3) g.home = this.spot(focus.x, focus.z, R);
            if (!g.home) return;
            const t = time * 0.6 + g.ph, on = Math.sin(time * (6 / g.blink) + g.ph * 3) > 0.35;
            if (!on) return;
            const x = g.home.x + Math.sin(t) * 1.2, z = g.home.z + Math.cos(t * 0.8) * 1.2;
            _d.position.set(x, this.ground(x, z) + 0.5 + Math.sin(t * 1.7) * 0.3, z);
            _d.rotation.set(0, 0, 0);
            _d.scale.setScalar(1);
            _d.updateMatrix();
            this.bugMesh.setMatrixAt(ng++, _d.matrix);
        });
        this.bugMesh.count = ng;
        this.bugMesh.instanceMatrix.needsUpdate = true;
        // ---- Humo de las chimeneas cercanas ----
        if ((this.smokeT -= dt) <= 0 && CHIMNEYS.size) {
            this.smokeT = 0.3;
            const near = [...CHIMNEYS.values()].filter((c) => Math.hypot(c.x - focus.x, c.z - focus.z) < R * 1.5).slice(0, 14);
            const W = WIND.dir.value;
            for (const c of near) if (Math.random() < 0.6) this.P.spawn(c.x, c.y, c.z, W.x * 0.35, 0.5 + Math.random() * 0.2, W.y * 0.35, 0.1 + Math.random() * 0.05, 2.2, Math.random() < 0.6 ? PAL.white : PAL.stone, -0.1, SHAPE.puff);
        }
    }
}
