// La seta de una explosión nuclear: bola de fuego, columna y sombrero que crecen, pasan del blanco
// ardiendo al naranja y al humo gris y se van; abajo, una falda de humo que se abre y una onda por
// el suelo. (La misma forma que la de la bomba del prado de los patos, world/DuckPond.js: boom.)
//   const m = new Mushroom(padre, { x, y, z }, escala);  m.update(dt) → false cuando ya se ha ido
import * as THREE from 'three';
import { box } from './materials.js';

const FIRE = new THREE.Color(0xfff6b0), MID = new THREE.Color(0xff8a2e), SMOKE = new THREE.Color(0x8a7a70), SMOKE2 = new THREE.Color(0x6a5a50);
const RING_BOX = new THREE.BoxGeometry(0.4, 0.7, 0.4);
const glow = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });

export class Mushroom {
    constructor(parent, at, scale = 1.6, { life = 1 } = {}) {
        const g = (this.g = new THREE.Group());
        g.position.set(at.x, at.y, at.z);
        g.scale.setScalar(scale);
        this.puffs = [];
        this.mats = [];
        this.t = 0;
        this.life = life; // (más de 1: dura más antes de irse)
        const puff = (x, y, z, s, kind) => {
            const mat = glow(0xffffff, 1);
            this.mats.push(mat);
            const m = new THREE.Mesh(box(1, 1, 1), mat);
            m.rotation.y = Math.random() * 3;
            m.renderOrder = 6;
            g.add(m);
            this.puffs.push({ m, mat, s, kind, x, y, z, j: Math.random() });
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
        // La onda por el suelo: un aro de trozos que se abre
        const wm = glow(0xfff0c0, 0.9);
        this.mats.push(wm);
        const wave = (this.wave = new THREE.Group());
        for (let j = 0; j < 48; j++) {
            const a = (j / 48) * Math.PI * 2, m = new THREE.Mesh(RING_BOX, wm);
            m.position.set(Math.cos(a), Math.sin(a), 0);
            m.rotation.z = a;
            wave.add(m);
        }
        wave.rotation.x = Math.PI / 2;
        wave.position.y = 0.6;
        this.waveMat = wm;
        g.add(wave);
        parent.add(g);
        this.update(0);
    }

    update(dt) {
        if (!this.g) return false;
        this.t += dt;
        const t = this.t / this.life, grow = Math.min(1, t / 1.6), e = 1 - (1 - grow) ** 3, fade = Math.max(0, Math.min(1, (t - 3.4) / 2.2));
        for (const p of this.puffs) {
            // (del blanco ardiendo al naranja y al humo gris; cada bola, a su ritmo)
            const k = Math.min(1, t / (2.2 + p.j * 1.2));
            p.mat.color.copy(FIRE).lerp(MID, Math.min(1, k * 2)).lerp(p.kind === 'stem' ? SMOKE2 : SMOKE, Math.max(0, k * 2 - 1));
            p.mat.opacity = 1 - fade;
            const rise = p.kind === 'skirt' ? 1 : e, sp = p.kind === 'skirt' ? 1 + t * 0.5 : p.kind === 'cap' ? 0.4 + e * 0.6 : 1;
            p.m.position.set(p.x * sp, p.y * rise + fade * 4, p.z * sp);
            p.m.scale.setScalar(p.s * (0.3 + e * 0.7) * (1 + fade * 0.6) * (1 + Math.sin(t * 3 + p.j * 6) * 0.05));
        }
        const w = Math.min(1, t / 1.2);
        this.wave.scale.setScalar(1 + w * 28);
        this.waveMat.opacity = 0.9 * (1 - w);
        if (fade >= 1) {
            this.dispose();
            return false;
        }
        return true;
    }

    dispose() {
        if (!this.g) return;
        this.g.removeFromParent();
        for (const m of this.mats) m.dispose();
        this.g = null;
    }
}
