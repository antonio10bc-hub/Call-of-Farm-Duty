import * as THREE from 'three';

// --- Geometrías compartidas (nunca se liberan: son pocas y se reutilizan) ---
const boxCache = new Map();
export function box(w, h, d) {
    const key = `${w}|${h}|${d}`;
    let g = boxCache.get(key);
    if (!g) boxCache.set(key, (g = new THREE.BoxGeometry(w, h, d)));
    return g;
}

// --- Rampa toon de 3 tonos: sombreado "a brochazos" ---
let gradient = null;
function toonGradient() {
    if (!gradient) {
        gradient = new THREE.DataTexture(new Uint8Array([105, 185, 255]), 3, 1, THREE.RedFormat);
        gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
        gradient.generateMipmaps = false;
        gradient.needsUpdate = true;
    }
    return gradient;
}

// --- Efectos por entidad: transparencia "screen-door" (trama Bayer) y flash blanco ---
// fx = { fade: { value }, flash: { value } } compartido por todas las piezas de una entidad.
const FX_HEAD = /* glsl */ `
uniform float uFade;
uniform float uFlash;
float fxBayer(vec2 p) {
    ivec2 q = ivec2(mod(p, 4.0));
    float m[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
    return (m[q.x + q.y * 4] + 0.5) / 16.0;
}
`;

// --- Oclusión falsa al pie de las cosas (AO): las caras verticales se oscurecen hacia el suelo, que
// sale de un mapa de alturas del valle (AO.map: una textura con la altura de cada celda). Una sola
// pieza de sombreador en todos los toon; AO.on la enciende (en la granja) o la apaga (el resto) ---
export const AO = {
    on: { value: 0 },
    map: { value: null },
    box: { value: new THREE.Vector4(0, 0, 1, 1) }, // (x0, z0, ancho, fondo) del mapa en el mundo
    dark: { value: 0.68 },   // lo que queda de luz justo al pie
    reach: { value: 0.7 },   // hasta qué altura sobre el suelo llega
};
const AO_VERT = /* glsl */ `
    vec4 aoP = vec4(transformed, 1.0);
    vec3 aoN = objectNormal;
    #ifdef USE_INSTANCING
        aoP = instanceMatrix * aoP;
        aoN = mat3(instanceMatrix) * aoN;
    #endif
    aoP = modelMatrix * aoP;
    vAoP = aoP.xyz;
    vAoNy = normalize(mat3(modelMatrix) * aoN).y;
`;
const AO_FRAG = /* glsl */ `
    if (uAoOn > 0.0) {
        float aoG = texture2D(uAoMap, (vAoP.xz - uAoBox.xy) / uAoBox.zw).r, aoY = vAoP.y - aoG;
        float aoK = (1.0 - smoothstep(0.5, 0.9, abs(vAoNy))) * step(-0.3, aoY) * (1.0 - smoothstep(0.0, uAoReach, aoY));
        gl_FragColor.rgb *= mix(1.0, uAoDark, aoK * uAoOn);
    }
`;
function withAo(shader) {
    Object.assign(shader.uniforms, { uAoOn: AO.on, uAoMap: AO.map, uAoBox: AO.box, uAoDark: AO.dark, uAoReach: AO.reach });
    shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vAoP;\nvarying float vAoNy;')
        .replace('#include <project_vertex>', `#include <project_vertex>\n${AO_VERT}`);
    shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vAoP;\nvarying float vAoNy;\nuniform float uAoOn;\nuniform sampler2D uAoMap;\nuniform vec4 uAoBox;\nuniform float uAoDark;\nuniform float uAoReach;')
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${AO_FRAG}`);
}

function withFx(material, fx, flash) {
    const ao = material.onBeforeCompile;
    material.onBeforeCompile = (shader, r) => {
        if (ao) ao(shader, r);
        shader.uniforms.uFade = fx.fade;
        shader.uniforms.uFlash = fx.flash;
        let src = shader.fragmentShader
            .replace('#include <common>', `#include <common>\n${FX_HEAD}`)
            .replace('void main() {', 'void main() {\n\tif (uFade < 0.999 && fxBayer(gl_FragCoord.xy) >= uFade) discard;');
        if (flash) {
            src = src.replace('#include <dithering_fragment>',
                '#include <dithering_fragment>\n\tgl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0), uFlash);');
        }
        shader.fragmentShader = src;
    };
    material.customProgramCacheKey = () => (flash ? 'fx-flash' : 'fx') + (ao ? '-ao' : '');
    return material;
}

// ao: false para lo que es suelo (las casillas del valle: sus lados son los escalones del terreno)
export function toon(color, fx, ao = true) {
    const m = new THREE.MeshToonMaterial({ color, gradientMap: toonGradient() });
    if (ao) {
        m.onBeforeCompile = withAo;
        m.customProgramCacheKey = () => 'ao';
    }
    return fx ? withFx(m, fx, true) : m;
}

// Contorno por "casco invertido": se dibuja la cara trasera de una caja algo mayor.
export function outline(color, fx) {
    const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
    return fx ? withFx(m, fx, false) : m;
}

export const OUTLINE = 0.05;

// Lo que brilla de noche (farolas, ventanas, luciérnagas...) va además en esta capa: el render lo
// dibuja otra vez, solo ello, para su halo (bloom selectivo: no brilla toda la escena)
export const GLOW_LAYER = 1;
// Las chimeneas (piezas con userData.chimney: lo que asoma por encima de su centro) en el mundo: al
// juntar las piezas de un grupo se pierden, así que se apuntan aquí (de ellas sale el humo: Ambient)
export const CHIMNEYS = new Map();
const _cw = new THREE.Vector3();
function noteChimney(m) {
    if (m.userData.chimney === undefined) return;
    m.getWorldPosition(_cw);
    _cw.y += m.userData.chimney;
    CHIMNEYS.set(`${Math.round(_cw.x * 4)},${Math.round(_cw.z * 4)}`, _cw.clone());
}
// La resolución interna (en píxeles gordos): para llevar los sprites al píxel exacto
export const SCREEN = { value: new THREE.Vector2(1, 1) };
export function glow(obj) {
    obj.traverse((o) => o.isMesh && o.layers.enable(GLOW_LAYER));
    return obj;
}

// Junta varias geometrías de caja (ya colocadas) en una sola: una llamada de dibujo en vez de muchas
export function mergeBoxes(list) {
    let nv = 0, ni = 0;
    for (const g of list) {
        nv += g.attributes.position.count;
        ni += g.index.count;
    }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let v = 0, i = 0;
    for (const g of list) {
        const a = g.attributes;
        pos.set(a.position.array, v * 3);
        nor.set(a.normal.array, v * 3);
        if (a.uv) uv.set(a.uv.array, v * 2);
        for (let k = 0; k < g.index.count; k++) idx[i + k] = g.index.array[k] + v;
        v += a.position.count;
        i += g.index.count;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    out.computeBoundingSphere();
    return out;
}

// Junta las piezas fijas de un grupo (una malla por material): las que no se mueven, no se
// encienden ni cambian de material por separado. stop(o): lo que se deja tal cual (con lo de dentro)
export function bakeGroup(group, stop = () => false) {
    group.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), M = new THREE.Matrix4();
    const byMat = new Map(), done = [], layers = new Map(); // (y las capas de cada material: lo que brilla sigue brillando)
    const simple = (o) => o.isMesh && !o.isInstancedMesh && o.visible && o.geometry.index && o.geometry.attributes.normal && !stop(o);
    const visit = (o) => {
        if (o !== group && stop(o)) return;
        // (una pieza con algo que no se puede juntar colgando, se queda)
        if (o !== group && simple(o) && o.children.every((c) => simple(c) && !c.children.length)) {
            for (const m of [o, ...o.children]) {
                noteChimney(m);
                M.multiplyMatrices(inv, m.matrixWorld);
                if (!byMat.has(m.material)) byMat.set(m.material, []);
                byMat.get(m.material).push(m.geometry.clone().applyMatrix4(M));
                layers.set(m.material, (layers.get(m.material) || 0) | m.layers.mask);
            }
            done.push(o);
            return;
        }
        for (const c of [...o.children]) visit(c);
    };
    visit(group);
    if (done.length < 2) return;
    for (const o of done) o.removeFromParent();
    for (const [mat, list] of byMat) {
        const m = new THREE.Mesh(mergeBoxes(list), mat);
        m.layers.mask = layers.get(mat) || 1;
        group.add(m);
        for (const g of list) g.dispose();
    }
}

// Junta, en cada grupo de un modelo (el de fuera y cada subgrupo que se mueve aparte: patas,
// cabeza, rabo...), sus piezas por material: el modelo se anima igual (se mueven los grupos) con
// muchas menos llamadas de dibujo. Para los animales del mapa
export function bakeRigid(root) {
    const groups = [];
    root.traverse((o) => { if (!o.isMesh) groups.push(o); });
    for (const g of groups.reverse()) bakeGroup(g, (o) => !o.isMesh);
}
