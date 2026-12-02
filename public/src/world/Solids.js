import * as THREE from 'three';

// Lo que para y lo que se pisa a pie (primera persona): casas, edificios, rocas... Cada sólido es
// un objeto de la escena; de sus cubos sale un relieve (una rejilla de alturas en su marco): donde
// hay pared se choca y lo bajo se sube (con un paso o de un salto). Cada pieza cuenta si empieza
// a menos de CLEAR de lo que ya hay debajo: así se pasa bajo los aleros, los arcos y lo que flota
const RES = 0.25, CLEAR = 1.75, HASH = 8;
const list = []; // { get, on, hf, moving }
let hash = null, moving = [];
const _inv = new THREE.Matrix4(), _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _v = new THREE.Vector3();

// Un sólido: get() da el objeto (o null) y on() si está (por defecto: si se ve, él y los suyos);
// moving: se mueve (un coche): su relieve va con él, mirado cada vez
export function addSolid(get, on = null, isMoving = false) {
    list.push({ get: typeof get === 'function' ? get : () => get, on, moving: isMoving });
}

// (una caja suelta en el marco de frame: { x, z, hx, hz, ry, h } como las formas del pueblo)
export function addShape(frame, S, on) {
    list.push({ get: () => frame, on, shape: S });
}

const seen = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };

// Los cubos de o, en su marco: [x0, y0, z0, x1, y1, z1] (sin contornos ni lo transparente)
function boxesOf(o) {
    const out = [];
    o.updateWorldMatrix(true, true);
    _inv.copy(o.matrixWorld).invert();
    const add = (pos, M) => {
        const n = pos.count, step = n % 24 === 0 ? 24 : n;
        for (let i = 0; i < n; i += step) {
            const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
            for (let k = i; k < i + step; k++) {
                _v.fromBufferAttribute(pos, k).applyMatrix4(M);
                b[0] = Math.min(b[0], _v.x); b[1] = Math.min(b[1], _v.y); b[2] = Math.min(b[2], _v.z);
                b[3] = Math.max(b[3], _v.x); b[4] = Math.max(b[4], _v.y); b[5] = Math.max(b[5], _v.z);
            }
            out.push(b);
        }
    };
    o.traverse((m) => {
        if (!m.isMesh || !m.geometry?.attributes.position) return;
        const mat = Array.isArray(m.material) ? m.material[0] : m.material;
        if (mat.side === THREE.BackSide || mat.transparent) return;
        _m.multiplyMatrices(_inv, m.matrixWorld);
        if (m.isInstancedMesh) for (let i = 0; i < m.count; i++) {
            m.getMatrixAt(i, _mi);
            add(m.geometry.attributes.position, _mi.premultiply(_m));
        }
        else add(m.geometry.attributes.position, _m);
    });
    return out;
}

const shapeBoxes = (S) => [{ S }];

// El relieve de un sólido: su marco (de o.matrixWorld, solo giro en y) y la rejilla de alturas
function build(e) {
    const o = e.get();
    if (!o) return null;
    o.updateWorldMatrix(true, false);
    const boxes = e.shape ? shapeBoxes(e.shape) : boxesOf(o);
    if (!boxes.length) return null;
    // (los límites de la rejilla y cada caja, con su giro si es una forma)
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    const B = boxes.map((b) => {
        if (b.S) {
            const S = b.S, c = Math.cos(S.ry), s = Math.sin(S.ry), ex = Math.abs(c) * S.hx + Math.abs(s) * S.hz, ez = Math.abs(s) * S.hx + Math.abs(c) * S.hz;
            return { a: [S.x - ex, 0, S.z - ez, S.x + ex, S.h, S.z + ez], S, c, s };
        }
        return { a: b };
    }).filter((b) => b.a[4] - b.a[1] > 0.01);
    for (const { a } of B) { x0 = Math.min(x0, a[0]); z0 = Math.min(z0, a[2]); x1 = Math.max(x1, a[3]); z1 = Math.max(z1, a[5]); }
    const nx = Math.max(1, Math.ceil((x1 - x0) / RES)), nz = Math.max(1, Math.ceil((z1 - z0) / RES));
    if (nx * nz > 400000) return null; // (algo enorme: no es un sólido)
    const h = new Float32Array(nx * nz).fill(-Infinity);
    B.sort((p, q) => p.a[1] - q.a[1]);
    for (const { a, S, c, s } of B) {
        const i0 = Math.max(0, Math.floor((a[0] - x0) / RES)), i1 = Math.min(nx - 1, Math.floor((a[3] - x0) / RES));
        const j0 = Math.max(0, Math.floor((a[2] - z0) / RES)), j1 = Math.min(nz - 1, Math.floor((a[5] - z0) / RES));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            if (S) {
                const dx = x0 + (i + 0.5) * RES - S.x, dz = z0 + (j + 0.5) * RES - S.z;
                if (Math.abs(dx * c - dz * s) > S.hx + RES / 2 || Math.abs(dx * s + dz * c) > S.hz + RES / 2) continue;
            }
            const k = j * nx + i, under = Math.max(0, h[k]);
            if (a[1] < under + CLEAR && a[4] > h[k]) h[k] = a[4];
        }
    }
    // El marco: mundo = o + M·local (en el suelo, x y z; la altura, con su escala)
    const E = o.matrixWorld.elements, det = E[0] * E[10] - E[8] * E[2];
    if (Math.abs(det) < 1e-9) return null;
    const hf = { E: [E[0], E[8], E[2], E[10], E[12], E[13], E[14], E[5]], det, x0, z0, nx, nz, h };
    // (lo que ocupa en el mundo, para la rejilla de búsqueda)
    let wx0 = Infinity, wz0 = Infinity, wx1 = -Infinity, wz1 = -Infinity;
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
        const wx = E[0] * x + E[8] * z + E[12], wz = E[2] * x + E[10] * z + E[14];
        wx0 = Math.min(wx0, wx); wz0 = Math.min(wz0, wz); wx1 = Math.max(wx1, wx); wz1 = Math.max(wz1, wz);
    }
    hf.w = [wx0, wz0, wx1, wz1];
    hf.r = Math.max(Math.abs(x0), Math.abs(x1), Math.abs(z0), Math.abs(z1)) * Math.hypot(E[0], E[2]) * 1.5 + 0.5; // (lo que alcanza desde su centro)
    return hf;
}

// Rehace todos los relieves (al empezar a andar: lo construido puede haber cambiado)
export function refreshSolids() {
    hash = new Map();
    moving = [];
    for (const e of list) {
        e.hf = build(e);
        if (!e.hf) continue;
        if (e.moving) { moving.push(e); continue; }
        const [a, b, c, d] = e.hf.w;
        for (let i = Math.floor(a / HASH); i <= Math.floor(c / HASH); i++) for (let j = Math.floor(b / HASH); j <= Math.floor(d / HASH); j++) {
            const k = `${i},${j}`;
            if (!hash.has(k)) hash.set(k, []);
            hash.get(k).push(e);
        }
    }
}

// Lo más alto de los sólidos en (x, z) (en el mundo; -Infinity: nada)
export function solidAt(x, z) {
    if (!hash) return -Infinity;
    const L = hash.get(`${Math.floor(x / HASH)},${Math.floor(z / HASH)}`);
    let top = -Infinity;
    for (const e of L ? (moving.length ? [...L, ...moving] : L) : moving) {
        const f = e.hf;
        let [a, b, c, d, ox, oy, oz, sy] = f.E, det = f.det;
        if (e.moving) {
            // (lo que se mueve: su marco de ahora, y de lejos ni se mira)
            const E = e.get().matrixWorld.elements;
            [a, b, c, d, ox, oy, oz, sy] = [E[0], E[8], E[2], E[10], E[12], E[13], E[14], E[5]];
            det = a * d - b * c;
            if (Math.abs(x - ox) > f.r || Math.abs(z - oz) > f.r) continue;
        } else if (x < f.w[0] || x > f.w[2] || z < f.w[1] || z > f.w[3]) continue;
        if (!(e.on ? e.on() : seen(e.get()))) continue;
        const px = x - ox, pz = z - oz, lx = (d * px - b * pz) / det, lz = (a * pz - c * px) / det;
        const i = Math.floor((lx - f.x0) / RES), j = Math.floor((lz - f.z0) / RES);
        if (i < 0 || j < 0 || i >= f.nx || j >= f.nz) continue;
        const y = f.h[j * f.nx + i];
        if (y > -Infinity) top = Math.max(top, oy + y * sy);
    }
    return top;
}

// Lo más alto bajo un cuerpo de radio r (el centro y cuatro puntos alrededor)
export function solidUnder(x, z, r = 0.3) {
    return Math.max(solidAt(x, z), solidAt(x + r, z), solidAt(x - r, z), solidAt(x, z + r), solidAt(x, z - r));
}
