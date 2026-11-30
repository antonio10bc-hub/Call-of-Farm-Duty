import * as THREE from 'three';
import { PAL } from '../content/palette.js';
import { AO } from './materials.js';
import { G, GN, GX0, GZ0 } from '../world/valley.js';

// Pilar 1 del revamp de arte (docs/art-bible.md §4): la atmósfera. Cada fotograma pasa al render lo
// que toca según la hora y el modo:
//   grade   color por hora: tinte de sombras y de luces y saturación (mañana, mediodía, hora dorada,
//           noche), y la luz de la hora dorada
//   fog     perspectiva aérea en el mapa: lo lejano se funde con el color del horizonte de la hora
//   clouds  las sombras de las nubes del mapa cruzando el suelo
//   shadows sombras de contacto bajo animales y árboles
//   ao      oclusión falsa al pie de edificios, vallas y troncos
//   bloom   el halo pixelado de lo que brilla de noche (solo lo que va en la capa de brillo)
// Cada uno con su interruptor en DEBUG > ARTE (y art, el de todo junto).
export const ART_FLAGS = ['artGrade', 'artFog', 'artClouds', 'artShadows', 'artAO', 'artBloom'];

const CELL = 2;
const luma = (c) => 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
// El multiplicador que lleva un tono hacia un color sin cambiar mucho su luz
function towards(hex, amt) {
    const c = new THREE.Color(hex), l = Math.max(0.01, luma(c));
    return new THREE.Vector3(1 + (c.r / l - 1) * amt, 1 + (c.g / l - 1) * amt, 1 + (c.b / l - 1) * amt);
}
// Las horas del color script (art bible §4.1): sombras, luces y saturación
const ONE = new THREE.Vector3(1, 1, 1);
const GRADE = {
    morning: { sh: towards(PAL.water, 0.08), hi: towards(PAL.cream, 0.05), sat: 1.08 },
    noon: { sh: ONE, hi: ONE, sat: 1.12 },
    golden: { sh: towards(PAL.violet, 0.12), hi: towards(PAL.gold, 0.15), sat: 1.18 },
    night: { sh: towards(PAL.nightDeep, 0.2), hi: ONE, sat: 0.9 },
};
// La lluvia radiactiva tras la nuclear (art bible §4.2): menos color, luces hacia el trigo seco y
// sombras hacia la tierra
const FALLOUT = { sh: towards(PAL.umber, 0.15), hi: towards(PAL.harvest, 0.2), sat: 0.7 };
// La vista térmica del Predator: de lo frío a lo caliente
const THERMAL = [PAL.nightDeep, PAL.violet, PAL.barn, PAL.orange, PAL.gold].map((h) => new THREE.Color(h));
// Sombra de nube: un poco de azul del agua sobre lo que tapa
const CLOUD_TINT = new THREE.Color(1, 1, 1).lerp(new THREE.Color(PAL.water), 0.3);

export class Atmosphere {
    constructor(renderer, settings) {
        this.r = renderer;
        this.S = settings;
        this.U = renderer.uniforms;
        // El mapa de alturas del valle para la oclusión (la altura de cada celda)
        const tex = new THREE.DataTexture(G.h, GN, GN, THREE.RedFormat, THREE.FloatType);
        tex.minFilter = tex.magFilter = THREE.NearestFilter;
        tex.needsUpdate = true;
        AO.map.value = tex;
        AO.box.value.set(GX0, GZ0, GN * CELL, GN * CELL);
        this.sunSlope = new THREE.Vector2();
        this.fallout = 0;
        this.U.uThermalRamp.value = THERMAL;
    }

    on(flag) {
        return this.S.art && this.S[flag];
    }

    // Lo que toca a las luces (antes de mezclarlas): cuánto atardecer llevan, con la hora dorada
    lightDusk(d, golden) {
        return this.on('artGrade') ? Math.max(d, golden * 0.35) : d;
    }

    // k: lo de noche, d: atardecer, golden y morning: las horas del día (0..1)
    // view: { mode: 'map' | 'fp' | 'snipe', dist, horizon (Color), sun (DirectionalLight), clouds, shadows }
    update(k, d, golden, morning, view) {
        const U = this.U;
        // Color por hora
        if (this.on('artGrade')) {
            const wN = k, wG = Math.max(golden, d) * (1 - k), wM = morning * (1 - k) * (1 - wG), w0 = Math.max(0, 1 - wN - wG - wM);
            const mix = (key) => U[key].value.set(0, 0, 0).addScaledVector(GRADE.night[key === 'uShMul' ? 'sh' : 'hi'], wN)
                .addScaledVector(GRADE.golden[key === 'uShMul' ? 'sh' : 'hi'], wG).addScaledVector(GRADE.morning[key === 'uShMul' ? 'sh' : 'hi'], wM)
                .addScaledVector(ONE, w0);
            mix('uShMul');
            mix('uHiMul');
            U.uSat.value = GRADE.night.sat * wN + GRADE.golden.sat * wG + GRADE.morning.sat * wM + GRADE.noon.sat * w0;
            // (en el campo de tiro, nunca menos color que a mediodía: los blancos se leen igual de noche)
            if (view.mode === 'snipe') U.uSat.value = Math.max(U.uSat.value, GRADE.noon.sat);
        } else {
            U.uShMul.value.copy(ONE);
            U.uHiMul.value.copy(ONE);
            U.uSat.value = GRADE.noon.sat;
        }
        // La lluvia radiactiva (entra y sale poco a poco) y la vista térmica
        const fo = view.fallout && this.on('artNuke') ? 1 : 0;
        this.fallout += (fo - this.fallout) * Math.min(1, (view.dt || 0.016) * 1.5);
        if (this.fallout > 0.001) {
            const f = this.fallout;
            U.uShMul.value.lerp(FALLOUT.sh, f);
            U.uHiMul.value.lerp(FALLOUT.hi, f);
            U.uSat.value += (FALLOUT.sat - U.uSat.value) * f;
        }
        U.uThermal.value = view.thermal && this.on('artThermal') ? 1 : 0;
        // Perspectiva aérea (en el mapa; en primera persona ya está la niebla de la escena)
        const map = view.mode === 'map';
        U.uFogOn.value = map && this.on('artFog') ? 1 : 0;
        if (U.uFogOn.value) {
            U.uFogColor.value.copy(view.horizon);
            U.uFog.value.set(view.dist * 1.0, view.dist * 2.4, 0.38 - k * 0.12);
        }
        // Sombras de las nubes (en el mapa)
        U.uCloudOn.value = map && this.on('artClouds') && view.clouds ? 0.85 - k * 0.45 : 0;
        if (U.uCloudOn.value) {
            const L = view.sun.position;
            this.sunSlope.set(L.x / L.y, L.z / L.y);
            U.uSunSlope.value.copy(this.sunSlope);
            U.uCloudTint.value.copy(CLOUD_TINT);
            const list = U.uClouds.value;
            for (let i = 0; i < list.length; i++) {
                const c = view.clouds[i];
                if (c && c.x !== undefined) list[i].set(c.x, c.z, c.rx, c.wy);
                else list[i].set(0, 0, 0, 0);
            }
        }
        // Oclusión al pie (en la granja y en primera persona con los patos: el mismo valle)
        AO.on.value = view.mode !== 'snipe' && this.on('artAO') ? 1 : 0;
        // Sombras de contacto
        if (view.shadows) {
            view.shadows.enabled = view.mode !== 'snipe' && this.on('artShadows');
            view.shadows.update(k);
        }
        // Halo de lo que brilla (de noche)
        this.r.bloom = this.on('artBloom') ? Math.min(1, Math.max(0, (k - 0.3) / 0.4)) * 1.1 : 0;
        U.uValues.value = this.S.artValues ? 1 : 0;
    }
}
