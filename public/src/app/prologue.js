// El prólogo
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import { sniper } from './snipe.js';
import { $, G, addLights, canvas, music, renderer, scope, sfx, state } from './ctx.js';
import * as THREE from 'three';
import { BARN_DEF, dayNight, farm, rig } from './world.js';
import { openBarn, popPlus, updateCounts } from './hud.js';
import { startMusic } from './meadow.js';
import { locked } from './input.js';
import { THEME } from '../content/theme.js';
import { FIELD_BY_ID } from '../content/farm.js';
import { Prologue } from '../game/Prologue.js';
import { Settings } from '../core/Settings.js';
import { L } from '../core/I18n.js';

// ---------- Prólogo ----------
// Una partida nueva empieza con él (en las pruebas, solo si la URL lleva ?prologue)
let typer = 0, typing = null;
const prologueHooks = {
    sfx,
    lights: addLights,
    flash: (c, k) => renderer.flash(c, k),
    // Bocadillo del trigo mágico, letra a letra (null lo quita)
    say(text) {
        const el = $('pro-talk');
        clearInterval(typer);
        if (!text) return el.classList.add('hidden');
        el.classList.remove('hidden', 'in');
        void el.offsetWidth;
        el.classList.add('in');
        let n = 0;
        $('pro-text').textContent = '';
        $('pro-talk').classList.remove('done');
        typing = text;
        typer = setInterval(() => {
            n += 2;
            $('pro-text').textContent = text.slice(0, n);
            if (n % 6 === 0) sfx.play('tick');
            if (n >= text.length) prologueHooks.sayFinish();
        }, 40);
    },
    // Termina de escribir la línea de golpe; true si aún se estaba escribiendo
    sayFinish() {
        clearInterval(typer);
        $('pro-talk').classList.add('done');
        if (typing === null) return false;
        $('pro-text').textContent = typing;
        typing = null;
        return true;
    },
    // Silencio dramático (la música se corta antes de la nuclear)
    silence: () => {
        G.hushed = true;
        music.stop();
    },
    // Aviso grande de qué hacer: recolectar a mano o apuntar y disparar (null lo quita)
    prompt(kind) {
        const el = $('pro-prompt');
        if (!kind) return el.classList.add('hidden');
        el.textContent = kind === 'collect' || kind === 'magic'
            ? L('CLICK TO HARVEST', 'HAZ CLIC PARA RECOLECTAR')
            : L('HOLD RIGHT CLICK TO AIM · RELEASE TO FIRE', 'MANTÉN EL CLIC DERECHO PARA APUNTAR · SUÉLTALO PARA DISPARAR');
        el.classList.toggle('aim', kind === 'aim');
        el.classList.toggle('magic', kind === 'magic'); // el del trigo mágico, de colores
        el.classList.remove('hidden');
    },
    popPlus: () => popPlus(innerWidth * 0.62, innerHeight * 0.62),
    // El trigo mágico te deja su viejo granero: primero la vista se aleja (para ver bien todo el
    // recinto) y luego aparece solo
    openBarn: () => {
        rig.focus(BARN_DEF.x, BARN_DEF.z + 1);
        rig.zoomTarget = 3.4;
        setTimeout(() => openBarn(true), 1100);
    },
    // Una pista sobre el pozo de los deseos (al decir que hay más herramientas): sus menhires
    // brillan en morado un momento, uno tras otro, y se apagan (sin mover la vista)
    // Las rocas del pozo brillan en morado, una tras otra y en bucle, hasta wellGlow(false)
    wellGlow(on) {
        const W = farm.well;
        if (!on) {
            if (W.glow) W.glow.stop = true;
            return;
        }
        if (W.glow) return;
        const mat = new THREE.MeshBasicMaterial({ color: 0xb87dff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
        const glows = (W.stonePts || []).map((p, i) => {
            const g = new THREE.Mesh(new THREE.BoxGeometry(0.8, p.h + 0.3, 0.6), mat.clone());
            g.position.set(p.x, (p.h + 0.3) / 2, p.z);
            g.rotation.set(0, p.ry, p.rz);
            g.userData.delay = i * 0.08;
            W.root.add(g);
            return g;
        });
        const G = (W.glow = { stop: false, end: 0 }), t0 = performance.now(), CYCLE = 1.6;
        sfx.play('tick');
        const step = () => {
            const t = (performance.now() - t0) / 1000;
            // (al pararlo: acaba la vuelta en la que va y se apaga)
            if (G.stop && !G.end) G.end = (Math.floor(t / CYCLE) + 1) * CYCLE;
            for (const g of glows) {
                const k = ((t - g.userData.delay) % CYCLE + CYCLE) % CYCLE, first = t < g.userData.delay;
                g.material.opacity = first || (G.end && t - g.userData.delay >= G.end) ? 0 : k < 0.15 ? (k / 0.15) * 0.75 : Math.max(0, 0.75 * (1 - (k - 0.15) / 0.6));
            }
            if (!G.end || t < G.end + 1) return requestAnimationFrame(step);
            for (const g of glows) {
                g.removeFromParent();
                g.geometry.dispose();
                g.material.dispose();
            }
            W.glow = null;
        };
        requestAnimationFrame(step);
    },
    cine(on) {
        document.body.classList.toggle('cine', on);
        // (con el trigo mágico hablando en el mapa, sin los carteles de los campos: que no lo tapen)
        document.body.classList.toggle('magic', on && prologue.phase === 'map');
        if (on) G.drag = G.pan = null;
    },
    // A la torre, frente a un campo de trigo enorme (el del trigo al máximo), con el rifle de serie
    enterTower() {
        const W = FIELD_BY_ID.wheat.levels[FIELD_BY_ID.wheat.levels.length - 1];
        G.snipeField = null;
        sniper.enter({ crop: 'wheat', count: W.sheaves, arena: W.arena, loadout: { scope: 'std', rifle: 'bolt', mag: 'std' } });
        G.mode = 'snipe';
        G.snipeStart = G.time;
        document.body.classList.add('sniping');
        $('snipe-ui').classList.remove('hidden');
        startMusic();
    },
    // Al mapa: la granja de verdad, con todo por hacer
    toMap() {
        sniper.leave();
        sniper.ending = -1;
        if (document.exitPointerLock && locked()) document.exitPointerLock();
        document.body.classList.remove('sniping', 'predator', 'fallout', 'scoped');
        $('nuke-count').classList.add('hidden');
        $('snipe-ui').classList.add('hidden');
        $('farm-ui').classList.remove('hidden');
        $('bubbles').classList.remove('hidden');
        scope.show(false);
        G.mode = 'farm';
        farm.skipIntro(); // (el mapa ya montado: sin que el suelo se vaya poniendo)
        // (el trigo, delante del granero, bien en el centro y con la vista abierta para verlo entero)
        rig.focus(BARN_DEF.x, BARN_DEF.z + 2);
        rig.zoomTarget = 2.6; // (que se vea también el pozo: el trigo da una pista sobre él)
        rig.snap();
        startMusic();
    },
    done() {
        rig.zoomTarget = 1.6;
        document.body.classList.remove('prologue');
        // Sigue siendo de día hasta que el reloj llegue al día de verdad
        dayNight.force = Settings.daytime || null;
        if (!dayNight.force) dayNight.hold = true;
        state.prologue = true;
        state.save();
        updateCounts();
    },
};
const prologue = new Prologue(THEME, sniper, farm, prologueHooks);
const prologueLocked = () => prologue.active && prologue.locked;

renderer.onResize = (w, h) => {
    rig.resize(w / h);
    sniper.camera.aspect = w / h;
    sniper.camera.updateProjectionMatrix();
    prologue.resize(w / h);
    scope.resize(w, h, canvas.style.width.replace('px', ''), canvas.style.height.replace('px', ''));
};
renderer.resize();

export { prologue, prologueLocked };
