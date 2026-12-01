// El prólogo
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import { sniper } from './snipe.js';
import { $, G, addLights, canvas, music, renderer, scope, sfx, state } from './ctx.js';
import { BARN_DEF, dayNight, farm, goHome, rig } from './world.js';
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
        rig.zoomTarget = 2.6;
        setTimeout(() => openBarn(true), 1100);
    },
    cine(on) {
        document.body.classList.toggle('cine', on);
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
        goHome();
        rig.zoomTarget = 1.6; // algo más lejos: se ve la zona y el trigo hablando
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
