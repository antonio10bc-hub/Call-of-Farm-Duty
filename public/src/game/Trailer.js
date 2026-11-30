// Modo tráiler (?trailer en la URL): herramientas para grabar el tráiler. Sin ?trailer no hace
// nada y el juego va como siempre.
//   - Quita la interfaz de desarrollo (controles, flechas, botón GRANJA, contadores, dock...) y
//     deja lo que explica la acción (medallas, avisos, cuenta atrás de la nuclear, +1).
//   - Cámara libre: window.trailer.cam = { x, y, z, lx, ly, lz, fov, roll } (posición y punto al
//     que mira; o una función que lo devuelve en cada fotograma, para seguir algo) cambia la
//     cámara solo al dibujar: la puntería y el juego siguen con la suya. Sin el arma en la mano ni
//     la mira, salvo cam.rifle = true.
//   - Velocidad del juego: window.trailer.speed (0,25 = cámara lenta; 1 = normal).
//   - Sacudida: window.trailer.shake (se va apagando sola).
import * as THREE from 'three';

const ON = typeof location !== 'undefined' && new URLSearchParams(location.search).has('trailer');

export const TRAILER = { on: ON, speed: 1, cam: null, shake: 0 };

if (ON) {
    window.trailer = TRAILER;
    document.documentElement.classList.add('trailer');
    const css = document.createElement('style');
    css.textContent = `
        html.trailer #btn-home, html.trailer #snipe-wheat, html.trailer .left-badge, html.trailer #corners,
        html.trailer #btn-prev, html.trailer #btn-next,
        html.trailer #snipe-hint, html.trailer #ammo, html.trailer #streak, html.trailer #alien-streak,
        html.trailer #btn-range, html.trailer #daytime, html.trailer #btn-debug, html.trailer #farm-ui,
        html.trailer #bubbles, html.trailer #duck-ui, html.trailer #btn-album, html.trailer #viewfinder,
        html.trailer #welcome, html.trailer #panel, html.trailer #btn-add-decor { display: none !important; }
        html.trailer-free #scope, html.trailer-free #reticle, html.trailer-free #optic,
        html.trailer-free #hitmarker, html.trailer-free #predator-hud { display: none !important; }
    `;
    document.head.appendChild(css);
}

const saved = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 0 };
const look = new THREE.Vector3();

// Dibuja con la cámara del tráiler (si hay) y deja la del juego como estaba
export function trailerRender(draw, camera, rifle) {
    if (!ON) return draw(); // (el juego normal: nada cambia)
    const c = typeof TRAILER.cam === 'function' ? TRAILER.cam() : TRAILER.cam;
    document.documentElement.classList.toggle('trailer-free', !!c);
    if (!c && TRAILER.shake <= 0) return draw();
    saved.p.copy(camera.position);
    saved.q.copy(camera.quaternion);
    saved.fov = camera.fov;
    const vis = rifle ? rifle.visible : null;
    if (c) {
        camera.position.set(c.x, c.y, c.z);
        camera.lookAt(look.set(c.lx, c.ly, c.lz));
        if (c.roll) camera.rotateZ(c.roll);
        if (c.fov) camera.fov = c.fov;
        if (rifle && !c.rifle) rifle.visible = false;
    }
    if (TRAILER.shake > 0) {
        const s = TRAILER.shake;
        camera.position.x += (Math.random() - 0.5) * s;
        camera.position.y += (Math.random() - 0.5) * s;
        camera.rotateZ((Math.random() - 0.5) * s * 0.05);
        TRAILER.shake = s * 0.9 < 0.01 ? 0 : s * 0.9;
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    try {
        draw();
    } finally {
        camera.position.copy(saved.p);
        camera.quaternion.copy(saved.q);
        camera.fov = saved.fov;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld(true);
        if (rifle) rifle.visible = vis;
    }
}
