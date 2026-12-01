// El prólogo
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import { sniper } from './snipe.js';
import { $, G, addLights, canvas, music, renderer, scope, sfx, state } from './ctx.js';
import * as THREE from 'three';
import { BARN_DEF, dayNight, farm, farmParticles, farmScene, rig, rigFocus } from './world.js';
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
    // Una pista sobre el pozo de los deseos (al decir que hay más herramientas): un par de
    // «pings» sutiles (un anillo que se abre en el suelo y unas chispas), sin mover la vista
    wellGlow() {
        const w = farm.well.root.getWorldPosition(new THREE.Vector3());
        const ping = (delay) => setTimeout(() => {
            const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 24, 1), new THREE.MeshBasicMaterial({ color: 0xfff6b0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
            ring.rotation.x = -Math.PI / 2;
            ring.position.set(w.x, w.y + 0.15, w.z);
            farmScene.add(ring);
            farmParticles.burst(w.x, w.y + 1.4, w.z, 8, [0xffe03a, 0xffffff], { speed: 1.2, up: 2.2, size: 0.1, ttl: 0.7 });
            sfx.play('tick');
            const t0 = performance.now();
            const step = () => {
                const t = (performance.now() - t0) / 900;
                ring.scale.setScalar(0.6 + t * 3.4);
                ring.material.opacity = Math.max(0, 0.9 * (1 - t));
                if (t < 1) return requestAnimationFrame(step);
                farmScene.remove(ring);
            };
            requestAnimationFrame(step);
        }, delay);
        ping(0);
        ping(450);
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
