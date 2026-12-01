import * as THREE from 'three';
import { THEME } from '../content/theme.js';

// El pato de verdad en la Patodex: el mismo modelo que en el prado (DuckPond.model), renderizado
// en un canvas pequeño (a píxeles, sin suavizar: como el juego) con su propio renderer, de tres
// cuartos y un poco desde arriba. Hace su animación de quieto: respira, cabecea, mira a los lados
// y de vez en cuando sacude las alas; a saltos (10 por segundo), como las animaciones de la UI.
// Los que no se tienen salen en silueta.
//   model(def): { g, body, head, wings } del pato (lo hace el estanque)
const PX = 3; // (cada píxel del render, 3 de pantalla)
const DIR = new THREE.Vector3(0.62, 0.42, 1).normalize(); // de frente a la derecha y algo de arriba
const SIL = new THREE.MeshBasicMaterial({ color: 0x6a5a48 });

export function createDuckView(model) {
    let gl = null, scene = null, cam = null, cur = null, base = 0, raf = 0, last = -1, dark = false;
    const canvas = Object.assign(document.createElement('canvas'), { className: 'dex-3d' });

    function setup() {
        gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });
        gl.setPixelRatio(1);
        gl.outputColorSpace = THREE.LinearSRGBColorSpace; // (como el juego)
        gl.setClearColor(0x000000, 0);
        scene = new THREE.Scene();
        const { light } = THEME;
        const sun = new THREE.DirectionalLight(light.sun, light.sunIntensity);
        sun.position.set(3, 8, 6);
        scene.add(sun, new THREE.HemisphereLight(light.sky, light.ground, light.hemiIntensity));
        cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 60);
    }

    // Encuadra el pato (cabe entero con sitio para moverse, y apoyado abajo)
    function frame(W, H) {
        const b = new THREE.Box3().setFromObject(cur.g), c = b.getCenter(new THREE.Vector3());
        cam.position.copy(c).addScaledVector(DIR, 20);
        cam.lookAt(c);
        cam.updateMatrixWorld();
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        const p = new THREE.Vector3();
        for (let i = 0; i < 8; i++) {
            p.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(cam.matrixWorldInverse);
            x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
        }
        const hh = Math.max((y1 - y0) / 2, ((x1 - x0) / 2) * (H / W)) * 1.12, hw = hh * (W / H);
        const cx = (x0 + x1) / 2, cy = y0 + hh * 0.82; // (los pies, cerca del borde de abajo: sobre el suelo del escenario)
        Object.assign(cam, { left: cx - hw, right: cx + hw, top: cy + hh, bottom: cy - hh });
        cam.updateProjectionMatrix();
    }

    function draw(t) {
        const m = cur;
        m.body.position.y = base + Math.round(Math.sin(t * 2.4)) * 0.012; // (respira)
        m.head.rotation.z = Math.sin(t * 1.3) * 0.16; // (cabecea)
        m.head.rotation.y = Math.sin(t * 0.6) * 0.35; // (mira a un lado y a otro)
        const k = t % 4.2, a = k < 0.6 ? Math.abs(Math.sin(k * 16)) * 0.7 : 0; // (sacude las alas)
        for (const { w, side } of m.wings) w.rotation.x = side * -a;
        scene.overrideMaterial = dark ? SIL : null;
        gl.render(scene, cam);
    }

    function loop(now) {
        raf = 0;
        if (!canvas.isConnected || !cur) return;
        const t = Math.floor(now / 100) / 10; // (a saltos, 10 por segundo)
        if (t !== last) { last = t; draw(t); }
        raf = requestAnimationFrame(loop);
    }

    // Pone el pato en host (el escenario de la ficha); show: si se tiene (si no, en silueta)
    function show(def, host, got) {
        try {
            if (!gl) setup();
            if (canvas.parentNode !== host) host.appendChild(canvas); // (moverlo reinicia su animación)
            const W = Math.max(40, Math.round(host.clientWidth / PX)), H = Math.max(30, Math.round(host.clientHeight / PX));
            gl.setSize(W, H, false);
            if (!cur || cur.def !== def) {
                if (cur) scene.remove(cur.g);
                cur = { ...model(def), def };
                base = cur.body.position.y;
                cur.glows = [];
                cur.g.traverse((o) => o.isMesh && o.material.transparent && cur.glows.push(o)); // (el aura de los míticos)
                scene.add(cur.g);
            }
            cur.g.updateMatrixWorld(true);
            frame(W, H);
            dark = !got;
            for (const o of cur.glows) o.visible = !dark; // (en silueta, sin aura)
            last = -1;
            if (!raf) raf = requestAnimationFrame(loop);
            return true;
        } catch {
            return false; // (sin WebGL: se queda el dibujo plano)
        }
    }
    return { show };
}
