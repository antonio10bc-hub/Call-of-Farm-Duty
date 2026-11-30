import { Settings } from '../core/Settings.js';

// Arte, Pilar 4 (DEBUG > ARTE > 4 · ANIMALES): una capa de vida encima de la animación de cada animal
// (animateCow, animateSheep...), que la deja como está y le suma:
//   - reposos variados, cada animal a su hora: mirar alrededor, sacudirse, estirarse (con su amago)
//     y espantar moscas con el rabo
//   - squash & stretch al arrancar y al pararse (un muelle en la escala del cuerpo, sin perder volumen)
//   - el rabo (o el cuello del caballo) va con retraso al girar: follow-through
//   - el sobresalto al oír un disparo cerca: saltito, cabeza arriba y rabo tieso (startle)
// c: el modelo ({ g, body, head, tail, neck... }); speed: lo deprisa que va; idle: si puede hacer reposos
const IDLES = ['look', 'shake', 'stretch', 'flick'];
const IDLE_T = { look: 1.8, shake: 0.6, stretch: 1.3, flick: 0.7 };

export function startle(c, k = 1) {
    if (!(Settings.art && Settings.artLife)) return;
    const L = life(c);
    if (L.startle > 0.3) return; // (ya está asustado)
    L.startle = Math.min(1, k) * (0.85 + Math.random() * 0.3);
    L.idle = null;
    L.sqV -= 3.2 * L.startle; // (se encoge antes del saltito: anticipación)
}

function life(c) {
    return (c.life = c.life || { idle: null, t: 0, next: 1 + Math.random() * 6, prev: 0, sq: 0, sqV: 0, tail: 0, tailV: 0, yaw: null, startle: 0, st: 0 });
}

export function animalLife(c, dt, speed = 0, idle = true) {
    if (!(Settings.art && Settings.artLife)) {
        if (c.life) {
            c.body.scale.set(1, 1, 1); // (al quitarlo en DEBUG, como estaba)
            c.life = null;
        }
        return;
    }
    if (dt <= 0) return;
    const L = life(c), moving = speed > 0.15, was = L.prev > 0.15;
    // Squash & stretch al arrancar (se agacha y sale estirado) y al pararse (se asienta)
    if (moving && !was) L.sqV -= 2.6;
    if (!moving && was) L.sqV -= 1.8;
    L.prev = speed;
    // Rabo con retraso: lo que gira el cuerpo este fotograma, al rabo, con un muelle
    const yaw = c.g.rotation.y, dy = L.yaw === null ? 0 : Math.atan2(Math.sin(yaw - L.yaw), Math.cos(yaw - L.yaw));
    L.yaw = yaw;
    const turn = Math.max(-0.6, Math.min(0.6, dy / dt * 0.25));
    // (los muelles, en pasos cortos: con fotogramas largos no se disparan)
    const n = Math.min(20, Math.ceil(dt * 120)), h = dt / n;
    for (let i = 0; i < n; i++) {
        L.sqV += (-L.sq * 170 - L.sqV * 11) * h;
        L.sq += L.sqV * h;
        L.tailV += ((-turn - L.tail) * 90 - L.tailV * 9) * h;
        L.tail += L.tailV * h;
    }
    // Reposos: cuando está quieto, de vez en cuando uno al azar
    let headY = 0, headX = 0, roll = 0, flick = 0, stretch = 0;
    if (idle && !moving && L.startle <= 0) {
        if (!L.idle && (L.next -= dt) <= 0) {
            L.idle = IDLES[(Math.random() * IDLES.length) | 0];
            L.t = 0;
            L.side = Math.random() < 0.5 ? -1 : 1;
        }
    } else if (moving) L.idle = null;
    if (L.idle) {
        const T = IDLE_T[L.idle], k = (L.t += dt) / T;
        if (L.idle === 'look') headY = Math.sin(k * Math.PI) * 0.7 * L.side * Math.min(1, Math.sin(k * Math.PI * 2) * 0.5 + 0.8);
        else if (L.idle === 'shake') roll = Math.sin(k * Math.PI * 8) * 0.14 * (1 - k);
        else if (L.idle === 'stretch') { stretch = k < 0.3 ? -Math.sin((k / 0.3) * Math.PI * 0.5) * 0.08 : Math.sin(((k - 0.3) / 0.7) * Math.PI) * 0.09; headX = -stretch * 2.5; }
        else if (L.idle === 'flick') flick = Math.sin(k * Math.PI * 6) * 0.7 * (1 - k);
        if (k >= 1) {
            L.idle = null;
            L.next = 3 + Math.random() * 7;
        }
    }
    // Sobresalto: saltito, cabeza arriba, rabo tieso; al caer, se aplasta un poco
    let hop = 0;
    if (L.startle > 0) {
        L.st += dt;
        const k = Math.min(1, L.st / 0.45);
        hop = Math.sin(k * Math.PI) * 0.22 * L.startle;
        headX -= 0.45 * L.startle * (1 - k * 0.6);
        flick += 0.9 * L.startle * (1 - k);
        if (k >= 1 && L.st < 0.5) L.sqV -= 2.4 * L.startle;
        if (L.st > 0.9) L.startle = L.st = 0;
    }
    // A las piezas, encima de lo que ya les ha puesto su animación (si su animación no la ha tocado
    // este fotograma, sigue con lo que le sumamos el anterior: se quita antes de sumar lo nuevo)
    const s = L.sq + stretch, head = c.head || c.neck;
    c.body.scale.set(1 - s * 0.5, 1 + s, 1 - s * 0.5);
    add(L, c.body.position, 'y', hop, 'hop');
    add(L, c.body.rotation, 'z', roll, 'roll');
    if (head) {
        add(L, head.rotation, 'y', headY, 'hy');
        add(L, head.rotation, 'x', headX, 'hx');
    }
    if (c.tail) {
        add(L, c.tail.rotation, 'y', L.tail, 'ty');
        add(L, c.tail.rotation, 'z', flick, 'tz');
        add(L, c.tail.rotation, 'x', -L.startle * 0.5, 'tx');
    }
}

// Suma d a o[axis]; si o[axis] sigue como lo dejamos (su animación no lo ha puesto de nuevo), antes
// quita lo que le sumamos la vez anterior
function add(L, o, axis, d, key) {
    const A = (L.add = L.add || {}), prev = A[key];
    if (prev && o[axis] === prev.v) o[axis] -= prev.d;
    o[axis] += d;
    A[key] = { v: o[axis], d };
}
