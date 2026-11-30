import * as THREE from 'three';
import { AO } from './materials.js';
import { G, GN } from '../world/valley.js';

// Arte, Pilar 2 (DEBUG > ARTE > 5 · SUELO Y AGUA): lo que se hace en el sombreador de las plantas y del
// agua, todo con un mismo viento para el valle:
//   vegetation(m, { wind, ripe }): el viento mueve la copa (más cuanto más alta sobre el suelo, en
//     ola por el valle, con ráfagas) y, si ripe.value > 0, el cultivo maduro bota y se le enciende
//     el borde (pide que se coseche)
//   water(m): destellos sueltos que corren y espuma que late en la orilla
// El tiempo del viento va a 12 pasos por segundo: se mueve a saltitos, como el resto del juego.
export const WIND = {
    time: { value: 0 },
    dir: { value: new THREE.Vector2(0.8, 0.6) },
    strength: { value: 1 },   // (0: quieto; con VIENTO quitado en DEBUG)
    water: { value: 1 },      // (0: el agua como siempre)
};
let waterMap = null;
function waterTex() {
    if (waterMap) return waterMap;
    const d = new Uint8Array(GN * GN);
    for (let k = 0; k < d.length; k++) d[k] = G.water[k] ? 255 : 0;
    waterMap = new THREE.DataTexture(d, GN, GN, THREE.RedFormat);
    waterMap.minFilter = waterMap.magFilter = THREE.NearestFilter;
    waterMap.needsUpdate = true;
    return waterMap;
}

let real = 0;
export function updateWind(dt, on, waterOn) {
    real += dt;
    WIND.time.value = Math.floor(real * 12) / 12;
    WIND.strength.value += ((on ? 1 : 0) - WIND.strength.value) * Math.min(1, dt * 3);
    WIND.water.value = waterOn ? 1 : 0;
}

const chain = (m, key, inject) => {
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey && m.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
    m.onBeforeCompile = (sh, r) => {
        if (prev) prev(sh, r);
        inject(sh);
    };
    m.customProgramCacheKey = () => prevKey() + key;
    return m;
};

const VEG_HEAD = /* glsl */ `
uniform float uWTime;
uniform vec2 uWDir;
uniform float uWStr;
uniform float uWAmt;
uniform float uRipe;
uniform sampler2D uWGround;
uniform vec4 uWBox;
`;
const VEG_PROJECT = /* glsl */ `
    vec4 mvPosition = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
    #endif
    vec4 vegW = modelMatrix * mvPosition;
    // (el centro de la pieza: toda ella se mueve igual, no se deforma)
    vec4 vegC = vec4(0.0, 0.0, 0.0, 1.0);
    #ifdef USE_INSTANCING
        vegC = instanceMatrix * vegC;
    #endif
    vegC = modelMatrix * vegC;
    float vegG = texture2D(uWGround, (vegC.xz - uWBox.xy) / uWBox.zw).r;
    float vegH = clamp((vegC.y - vegG) / 3.0, 0.0, 1.0);
    float vegPh = dot(vegC.xz, uWDir) * 0.12 - uWTime * 1.7;
    float vegGust = 0.55 + 0.45 * sin(uWTime * 0.37 + dot(vegC.xz, uWDir) * 0.025);
    vegW.xz += uWDir * (sin(vegPh) * 0.6 + 0.4) * vegGust * vegH * vegH * 0.22 * uWAmt * uWStr;
    // (maduro: bota a saltitos, cada mata a su tiempo)
    vegW.y += max(0.0, sin(uWTime * 5.0 + vegC.x * 1.7 + vegC.z * 1.3)) * 0.06 * uRipe;
    mvPosition = viewMatrix * vegW;
    gl_Position = projectionMatrix * mvPosition;
`;
const RIM_FRAG = /* glsl */ `
    if (uRipe > 0.0) {
        float rimK = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.953, 0.839), step(0.55, rimK) * 0.55 * uRipe);
    }
`;

// wind: cuánto le mueve el viento (1 = una copa); ripe: { value } del campo (0..1), o nada
export function vegetation(m, { wind = 1, ripe = null } = {}) {
    const R = ripe || { value: 0 };
    return chain(m, `-veg${ripe ? 'r' : ''}`, (sh) => {
        Object.assign(sh.uniforms, { uWTime: WIND.time, uWDir: WIND.dir, uWStr: WIND.strength, uWAmt: { value: wind }, uRipe: R, uWGround: AO.map, uWBox: AO.box });
        sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VEG_HEAD}`).replace('#include <project_vertex>', VEG_PROJECT);
        if (ripe && sh.fragmentShader.includes('vViewPosition')) {
            sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRipe;').replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${RIM_FRAG}`);
        }
    });
}

// El agua (lleva la oclusión de los toon: de ella saca dónde cae cada píxel, vAoP, y si mira arriba)
const WATER_FRAG = /* glsl */ `
    if (uWater > 0.0 && vAoNy > 0.9) {
        vec2 wp = vAoP.xz;
        // Destellos: rayitas finas sueltas, cada una en su fila a lo largo del viento, que corren,
        // crecen y se apagan a su tiempo (al azar por celda: sin rejilla que se vea)
        vec2 wq = vec2(dot(wp, vec2(0.8, 0.6)), dot(wp, vec2(-0.6, 0.8)));
        float wRow = floor(wq.y / 1.3), wH = fract(sin(wRow * 12.9898) * 43758.5453);
        float wX = (wq.x + uWTime * (0.3 + wH * 0.5) + wH * 37.0) / 6.0;
        float wC = floor(wX), wH2 = fract(sin(wC * 78.233 + wRow * 12.9898) * 43758.5453);
        float wLife = sin(fract(uWTime * (0.08 + wH2 * 0.08) + wH2 * 5.0) * 3.14159);
        if (wH2 > 0.6 && fract(wX) < (0.12 + wH2 * 0.25) * wLife && fract(wq.y / 1.3) < 0.3) gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.847, 0.949, 1.0), 0.5);
        // Espuma: junto a la orilla (alguna celda vecina sin agua), con trama que late
        vec2 uv = (wp - uWBox.xy) / uWBox.zw, px = 0.7 / uWBox.zw;
        float land = 4.0 - texture2D(uWMask, uv + vec2(px.x, 0.0)).r - texture2D(uWMask, uv - vec2(px.x, 0.0)).r - texture2D(uWMask, uv + vec2(0.0, px.y)).r - texture2D(uWMask, uv - vec2(0.0, px.y)).r;
        ivec2 q = ivec2(mod(gl_FragCoord.xy, 4.0));
        float bay[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
        float th = (bay[q.x + q.y * 4] + 0.5) / 16.0;
        if (land > 0.5 && th < 0.45 + 0.3 * sin(uWTime * 2.0 + wp.x * 0.7 + wp.y * 0.5)) gl_FragColor.rgb = vec3(1.0, 0.953, 0.839);
    }
`;
export function water(m) {
    return chain(m, '-water', (sh) => {
        Object.assign(sh.uniforms, { uWTime: WIND.time, uWater: WIND.water, uWMask: { value: waterTex() }, uWBox: AO.box });
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWTime;\nuniform float uWater;\nuniform sampler2D uWMask;\nuniform vec4 uWBox;');
        // (al final de todo, después de la oclusión, que es donde están vAoP y vAoNy)
        const i = sh.fragmentShader.lastIndexOf('}');
        sh.fragmentShader = sh.fragmentShader.slice(0, i) + WATER_FRAG + sh.fragmentShader.slice(i);
    });
}
