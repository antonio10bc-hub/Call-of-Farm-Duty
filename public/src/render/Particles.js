import * as THREE from 'three';
import { box, SCREEN } from './materials.js';
import { CONFIG } from '../config.js';
import { Settings } from '../core/Settings.js';

const FIELDS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'life', 'ttl', 'size', 'grav', 'rot', 'spin', 'r', 'g', 'b', 'shape'];
const _d = new THREE.Object3D();
const _c = new THREE.Color();

// Formas dibujadas (art bible §5, VFX): en vez de cubos genéricos, sprites de píxel con su flipbook
// de 4 fotogramas, que cambian según se gasta su vida. Con DEBUG > ARTE > FORMAS quitado, cubos.
export const SHAPE = { cube: -1, puff: 0, spark: 1, star: 2, ring: 3, flake: 4 };
const CELL = 8, FRAMES = 4, ROWS = 5;
// Cada fotograma, 8x8: '#' relleno, '+' sombra (el color más oscuro), '.' vacío
const ATLAS = [
    // Bocanada (humo, polvo): nace pequeña, se hincha en tres lóbulos y se deshace
    ['........\n........\n...##...\n..####..\n..###+..\n...++...\n........\n........',
        '........\n..##.##.\n.######.\n.#####+.\n.####++.\n..+++...\n........\n........',
        '.##..##.\n######.#\n#####++.\n.###+++.\n..#..++.\n.+....+.\n........\n........',
        '.#....#.\n#.#..#..\n..#.+...\n.....+..\n.#......\n....+...\n.+......\n........'],
    // Chispa: rombo que se encoge
    ['...#....\n..###...\n.##+##..\n#######.\n.##+##..\n..###...\n...#....\n........',
        '........\n...#....\n..###...\n.##+##..\n..###...\n...#....\n........\n........',
        '........\n........\n...#....\n..#+#...\n...#....\n........\n........\n........',
        '........\n........\n........\n...#....\n........\n........\n........\n........'],
    // Estrella (fogonazo, destello del impacto): cuatro puntas que menguan
    ['...#....\n...#....\n..###...\n#######.\n..###...\n...#....\n...#....\n........',
        '........\n...#....\n...#....\n.#####..\n...#....\n...#....\n........\n........',
        '........\n........\n...#....\n..###...\n...#....\n........\n........\n........',
        '........\n........\n........\n...+....\n........\n........\n........\n........'],
    // Anillo: se abre y se rompe
    ['........\n........\n...##...\n..#..#..\n..#..#..\n...##...\n........\n........',
        '........\n..####..\n.#....#.\n.#....#.\n.#....#.\n.#....#.\n..####..\n........',
        '.##..##.\n#......#\n........\n#......#\n#......#\n........\n#......#\n.##..##.',
        '.#....#.\n........\n#......#\n........\n........\n#......#\n........\n.#....#.'],
    // Copo de ceniza: pequeño e irregular, da vueltas
    ['........\n........\n...##...\n..###+..\n...#+...\n........\n........\n........',
        '........\n........\n..#.....\n..###...\n...++#..\n........\n........\n........',
        '........\n........\n....#...\n..###...\n..+#....\n........\n........\n........',
        '........\n........\n...#....\n..##+...\n....#...\n........\n........\n........'],
];
let atlasTex = null;
function atlas() {
    if (atlasTex) return atlasTex;
    const W = CELL * FRAMES, H = CELL * ROWS, data = new Uint8Array(W * H);
    ATLAS.forEach((frames, row) => frames.forEach((f, col) => f.split('\n').forEach((line, y) => [...line].forEach((ch, x) => {
        // (la fila 0 de la textura es la de abajo)
        data[(H - 1 - (row * CELL + y)) * W + col * CELL + x] = ch === '#' ? 255 : ch === '+' ? 128 : 0;
    }))));
    atlasTex = new THREE.DataTexture(data, W, H, THREE.RedFormat);
    atlasTex.minFilter = atlasTex.magFilter = THREE.NearestFilter;
    atlasTex.needsUpdate = true;
    return atlasTex;
}

// Sprite de cara a la cámara, con su centro llevado al píxel de la pantalla más cercano (no tiembla
// entre dos píxeles)
const SPRITE_VERT = /* glsl */ `
attribute vec3 aColor;
attribute vec2 aCell;
uniform vec2 uScreen;
varying vec3 vColor;
varying vec2 vUv;
void main() {
    vColor = aColor;
    vUv = (aCell + uv) / vec2(${FRAMES}.0, ${ROWS}.0);
    vec3 center = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float size = length(instanceMatrix[0].xyz);
    vec4 mv = modelViewMatrix * vec4(center, 1.0);
    vec4 c = projectionMatrix * mv;
    vec2 ndc = c.xy / c.w;
    vec2 snapped = (floor((ndc * 0.5 + 0.5) * uScreen) + 0.5) / uScreen * 2.0 - 1.0;
    mv.xy += position.xy * size;
    gl_Position = projectionMatrix * mv;
    gl_Position.xy += (snapped - ndc) * gl_Position.w;
}`;
const SPRITE_FRAG = /* glsl */ `
uniform sampler2D uAtlas;
varying vec3 vColor;
varying vec2 vUv;
void main() {
    float a = texture2D(uAtlas, vUv).r;
    if (a < 0.25) discard;
    gl_FragColor = vec4(a > 0.75 ? vColor : vColor * 0.62, 1.0);
}`;

// Partículas instanciadas: cubitos voxel (los trozos de lo que se rompe) y sprites con forma (humo,
// chispas, destellos, anillos, ceniza). Sin asignaciones por frame: arrays planos + swap-remove.
export class Particles {
    constructor(scene, max = 700) {
        this.max = max;
        this.n = 0;
        for (const f of FIELDS) this[f] = new Float32Array(max);
        this.mesh = new THREE.InstancedMesh(box(1, 1, 1), new THREE.MeshBasicMaterial(), max);
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
        this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
        this.mesh.frustumCulled = false;
        this.mesh.count = 0;
        scene.add(this.mesh);
        // Los sprites: un cuadrado por partícula, con su color y su casilla del atlas
        const geo = new THREE.PlaneGeometry(1, 1);
        this.sColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
        this.sCell = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('aColor', this.sColor);
        geo.setAttribute('aCell', this.sCell);
        this.sprites = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
            uniforms: { uAtlas: { value: atlas() }, uScreen: SCREEN },
            vertexShader: SPRITE_VERT, fragmentShader: SPRITE_FRAG,
        }), max);
        this.sprites.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.sprites.frustumCulled = false;
        this.sprites.count = 0;
        scene.add(this.sprites);
    }

    // shape: SHAPE.* (con FORMAS quitado en DEBUG, o sin forma, un cubito como siempre)
    spawn(x, y, z, vx, vy, vz, size, ttl, color, grav = 14, shape = -1) {
        if (this.n >= this.max || (CONFIG.test && !CONFIG.fx)) return; // en modo prueba no hay partículas (solo son decorado; ?fx para verlas)
        const i = this.n++;
        this.x[i] = x; this.y[i] = y; this.z[i] = z;
        this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
        this.life[i] = 0; this.ttl[i] = ttl; this.size[i] = size; this.grav[i] = grav;
        this.rot[i] = Math.random() * 6; this.spin[i] = (Math.random() * 2 - 1) * 12;
        this.shape[i] = Settings.art && Settings.artShapes ? shape : -1;
        // (los sprites son planos: algo más grandes que el cubo de su tamaño, para que pesen igual)
        if (this.shape[i] >= 0) this.size[i] *= 2.2;
        _c.setHex(color);
        this.r[i] = _c.r; this.g[i] = _c.g; this.b[i] = _c.b;
    }

    // Explosión radial. colors: array de hex.
    burst(x, y, z, count, colors, { speed = 3, up = 2, size = 0.12, ttl = 0.5, grav = 14, shape = -1 } = {}) {
        for (let k = 0; k < count; k++) {
            const a = Math.random() * Math.PI * 2;
            const s = speed * (0.4 + Math.random() * 0.6);
            this.spawn(
                x, y, z,
                Math.sin(a) * s, up * (0.5 + Math.random()), Math.cos(a) * s,
                size * (0.6 + Math.random() * 0.8), ttl * (0.6 + Math.random() * 0.6),
                colors[(Math.random() * colors.length) | 0], grav, shape
            );
        }
    }

    remove(i) {
        const last = --this.n;
        if (i === last) return;
        for (const f of FIELDS) this[f][i] = this[f][last];
    }

    update(dt) {
        if (dt <= 0) return;
        for (let i = 0; i < this.n; i++) {
            this.life[i] += dt;
            if (this.life[i] >= this.ttl[i]) {
                this.remove(i--);
                continue;
            }
            this.vy[i] -= this.grav[i] * dt;
            this.x[i] += this.vx[i] * dt;
            this.y[i] += this.vy[i] * dt;
            this.z[i] += this.vz[i] * dt;
            this.rot[i] += this.spin[i] * dt;
            // (el humo y la ceniza frenan con el aire)
            if (this.shape[i] === SHAPE.puff || this.shape[i] === SHAPE.flake) {
                const k = Math.max(0, 1 - dt * 2.2);
                this.vx[i] *= k;
                this.vz[i] *= k;
            }
            const floor = this.size[i] * 0.5;
            if (this.y[i] < floor && this.vy[i] < 0) {
                this.y[i] = floor;
                this.vy[i] *= -0.35;
                this.vx[i] *= 0.6;
                this.vz[i] *= 0.6;
                this.spin[i] *= 0.5;
            }
        }
    }

    sync() {
        const colors = this.mesh.instanceColor.array, sc = this.sColor.array, cell = this.sCell.array;
        let nc = 0, ns = 0;
        for (let i = 0; i < this.n; i++) {
            const t = this.life[i] / this.ttl[i], shape = this.shape[i];
            _d.position.set(this.x[i], this.y[i], this.z[i]);
            if (shape < 0) {
                _d.rotation.set(this.rot[i], this.rot[i] * 0.7, 0);
                _d.scale.setScalar(this.size[i] * (1 - t * t));
                _d.updateMatrix();
                this.mesh.setMatrixAt(nc, _d.matrix);
                colors[nc * 3] = this.r[i];
                colors[nc * 3 + 1] = this.g[i];
                colors[nc * 3 + 2] = this.b[i];
                nc++;
            } else {
                // (el tamaño lo lleva el fotograma: el sprite no encoge, cambia de dibujo)
                _d.rotation.set(0, 0, 0);
                _d.scale.setScalar(this.size[i]);
                _d.updateMatrix();
                this.sprites.setMatrixAt(ns, _d.matrix);
                sc[ns * 3] = this.r[i];
                sc[ns * 3 + 1] = this.g[i];
                sc[ns * 3 + 2] = this.b[i];
                cell[ns * 2] = Math.min(FRAMES - 1, Math.floor(t * FRAMES));
                cell[ns * 2 + 1] = ROWS - 1 - shape;
                ns++;
            }
        }
        this.mesh.count = nc;
        this.mesh.instanceMatrix.needsUpdate = true;
        this.mesh.instanceColor.needsUpdate = true;
        this.sprites.count = ns;
        this.sprites.instanceMatrix.needsUpdate = true;
        this.sColor.needsUpdate = true;
        this.sCell.needsUpdate = true;
    }

    clear() {
        this.n = 0;
        this.mesh.count = 0;
        this.sprites.count = 0;
    }
}
