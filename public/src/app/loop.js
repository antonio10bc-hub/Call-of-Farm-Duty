// El bucle de cada fotograma
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import { checkStory, updateCall } from './story.js';
import { $, G, INK, S, renderer, scope, sfx, state } from './ctx.js';
import { applyNight, dLight, farm, farmFx, farmParticles, farmScene, farmSky, kSmooth, rig, updateAtmosphere, updateClock } from './world.js';
import { sniper } from './snipe.js';
import { prologue, prologueLocked } from './prologue.js';
import { updateBarnFx } from './hud.js';
import { placeBubbles, refreshDock, refreshMerchantSign } from './dock.js';
import { maybeWildsReveal, pond, ride, updateDuckCine, updateWildsCine, wilds } from './ducks.js';
import { NO_KEYS, autoHarvest, duckArrow, duckEvents, duckHud, duckMenuOpen, refreshPanel, syncMusic, updateAmbient, updateEntryCine, updateLandTour, updatePredator, updateStreak, updateTut } from './meadow.js';
import { enterFarm, enterSnipe } from './range.js';
import { keyInput, keys, pollPad } from './input.js';
import { shopClouds } from './shop.js';
import { merchantDown, renderMerchant, updateMerchant } from './merchant.js';
import { updateFireworks, updateTownCine, updateWellCine } from './well.js';
import { updateAmmo } from './loadout.js';
import { showWelcome, takeAlbumShot, welcomeFrom } from './album.js';
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { THEME } from '../content/theme.js';
import { FARM, toWorld } from '../content/farm.js';
import { weatherParticle } from '../render/weather.js';
import { TRAILER, trailerRender } from '../game/Trailer.js';

// ---------- Bucle ----------
let last = performance.now();
let uiT = 0;
const _w = new THREE.Vector3();
G.paused = false;
function frame(now) {
    if (G.paused) return; // las pruebas lo paran al acabar
    requestAnimationFrame(frame);
    // En modo prueba, como mucho a CONFIG.test.fps (el tiempo de juego sigue al real)
    if (CONFIG.test && now - last < 1000 / CONFIG.test.fps - 1) return;
    // (en el modo tráiler, ?trailer, el juego puede ir más lento: game/Trailer.js)
    const dt = Math.min(CONFIG.sim.maxFrame, (now - last) / 1000) * TRAILER.speed;
    last = now;
    G.time += dt;
    applyNight(dt);
    updateAtmosphere(dt);
    syncMusic();
    if ((G.clockT -= dt) <= 0) {
        G.clockT = 0.25;
        updateClock();
        if (!$('debug').classList.contains('hidden')) $('dbg-art-cost').textContent = `${renderer.calls} draw calls · GPU ${renderer.gpuMs === null ? '?' : renderer.gpuMs.toFixed(2)} ms · ${(dt * 1000).toFixed(1)} ms/frame`;
        if (G.mode === 'farm') refreshDock();
    }
    pollPad(dt);
    keyInput(dt);
    if (prologue.active) prologue.update(dt, G.time, farmParticles);
    if (G.mode === 'prologue') {
        if (prologue.scene) renderer.render(prologue.scene, prologue.camera, dt);
        return;
    }

    autoHarvest(dt);
    // El mapa alejado, con algo más de detalle (el píxel se afina un poco, hasta un 25 %, según se
    // aleja la vista; MAPA la aleja hasta ~10)
    renderer.setDetail(G.mode === 'farm' ? 1 + Math.round(Math.min(1, Math.max(0, (rig.zoom - 1.6) / 6)) * 5) * 0.05 : 1);
    if (G.mode === 'farm') {
        checkStory();
        updateCall(dt);
    }
    if (G.mode === 'farm' || G.mode === 'toSnipe') {
        const progress = progressNow;
        for (const f of FARM.fields) progress[f.id] = state.progress(f.id); // (el mismo objeto cada fotograma)
        farm.camera = rig.camera; // (las plantas fuera de cámara no se mueven)
        farm.zoom = rig.zoom;
        farm.update(dt, G.time, progress);
        if (G.mode === 'toSnipe') {
            G.modeT += dt;
            renderer.flash(INK, Math.max(0, (G.modeT - 0.35) / 0.4));
            if (G.modeT > 0.8) enterSnipe();
        }
        updateMerchant(dt);
        uiT -= dt;
        if (uiT <= 0) {
            uiT = 0.25;
            refreshPanel();
            refreshMerchantSign();
            if (!$('merchant').classList.contains('hidden') && !merchantDown) renderMerchant();
        }
        // Humo de la chimenea y del tractor; destellos sobre el campo maduro
        // (la casa en ruinas no echa humo)
        if (!FARM.house.hidden && state.house.level > 0 && Math.random() < dt * 5) {
            const h = farm.byId.house;
            h.root.localToWorld(_w.copy(h.chimney));
            farmParticles.spawn(_w.x, _w.y, _w.z, 0.2 + Math.random() * 0.2, 0.7, 0.1, 0.18 + Math.random() * 0.1, 2.2, Math.random() < 0.5 ? 0xe8e4dc : 0xcfc8c0, -0.1);
        }
        // Destellos sobre los campos maduros (más cuanto más grande es el campo)
        for (const v of farm.views) {
            const f = v.rect;
            if (progress[v.id] < 1 || Math.random() > dt * 4 * Math.sqrt((f.w * f.d) / 20)) continue;
            weatherParticle(farmFx, 'sparkle', f.x + Math.random() * f.w, f.z + Math.random() * f.d, Math.random() < 0.5 ? 0xffffff : 0xffe03a);
            farmParticles.y[farmParticles.n - 1] = 1.1 + toWorld(f.x, f.z).y;
        }
        if (Math.random() < dt * THEME.ambient.rate) {
            const c = THEME.ambient.colors;
            weatherParticle(farmParticles, THEME.ambient.kind, rig.fx + (Math.random() - 0.5) * 20, rig.fz + (Math.random() - 0.5) * 20, c[(Math.random() * c.length) | 0]);
        }
        farmParticles.update(dt);
        farmParticles.sync();
        updateLandTour(dt);
        updateWellCine(dt);
        updateTownCine(dt);
        updateDuckCine(dt);
        updateWildsCine(dt);
        maybeWildsReveal();
        updateFireworks(dt);
        if (welcomeFrom && farm.introT > 2.6) showWelcome();
        updateAmbient(dt);
        pond.update(dt, G.time, ride.mode === 'lasso' ? ride : null, ride.mode ? rig.camera.position : null);
        wilds.update(dt, G.time, farm.nightK || 0);
        // (el viento al volar: más cuanto más rápido)
        sfx.wind(ride.mode === 'ride' && ride.air && !duckMenuOpen() ? (ride.spd - 5) / 30 : 0);
        if (!G.duckCine) pond.updateCloud(dt);
        if (G.entryCine) updateEntryCine(dt);
        else if (G.mode === 'farm' && ride.mode) {
            duckEvents(ride.update(dt, duckMenuOpen() || prologueLocked() ? NO_KEYS : keys, rig.camera));
            updateTut(dt);
            duckHud();
            duckArrow();
            // (el golpe de velocidad abre el ángulo; y volando rápido, algo más)
            const c = rig.camera, fov = 70 + ride.kick * 14 + (ride.mode === 'ride' && ride.air ? Math.max(0, ride.spd - 13) * 0.5 : 0);
            if (Math.abs(c.fov - fov) > 0.05) { c.fov = fov; c.updateProjectionMatrix(); }
            // (el cielo va con la cámara; la niebla, del color de su horizonte, también de noche)
            farmSky.update(kSmooth, dLight);
            farmSky.root.position.copy(c.position);
            farmScene.fog.color.copy(farmSky.horizon);
        } else rig.update(dt);
        farm.setFar(rig.zoom > 4); // (muy lejos: sin contornos de lo pequeño)
        updateBarnFx(dt);
        shopClouds();
        placeBubbles();
        trailerRender(() => renderer.render(farmScene, rig.camera, dt), rig.camera);
        if (G.albumShot) takeAlbumShot(); // (justo después de dibujar: el lienzo aún tiene la imagen)
    }
    if (G.mode === 'snipe' || G.mode === 'toFarm') {
        // (el campo de tiro, en pasos cortos aunque el fotograma sea largo: la puntería y los golpes,
        // igual de precisos)
        for (let left = dt; left > 1e-6; left -= 1 / 20) sniper.update(Math.min(left, 1 / 20));
        // (las armas de la caja no llevan mirilla de francotirador: se apunta con la suya y la
        // mirilla de siempre en el centro)
        // (el punto rojo y el ACOG: el arma sube al ojo y solo se ve su retícula, en el centro)
        const sniperScope = sniper.scoped && sniper.tube, optic = !sniper.special && sniper.stats.optic;
        $('snipe-ui').classList.toggle('scoped', sniperScope);
        document.body.classList.toggle('scoped', sniperScope);
        const lit = sniper.scoped && (optic === 'reflex' || optic === 'acog') && sniper.adsK > 0.8;
        document.body.classList.toggle('optic-on', lit);
        $('optic').dataset.optic = lit ? optic : '';
        $('optic').dataset.lens = lit ? sniper.stats.lens : '';
        scope.show(sniper.tube && sniper.fov < (S.fov + sniper.stats.zoom) * 0.5);
        if (sniper.stats.lens) scope.setLens(sniper.stats.lens);
        scope.setReady(sniper.canFire);
        updateAmmo();
        // La mirilla se abre con la dispersión: así se ve cuánto puede fallar el tiro
        const spreadPx = (Math.tan(sniper.spread) / Math.tan((sniper.fov * Math.PI) / 360)) * (innerHeight / 2);
        $('reticle').style.setProperty('--spread', `${Math.max(5, Math.round(spreadPx + (sniper.bloom || 0) * 14))}px`); // (y se abre un poco más al disparar)
        if (scope.el) scope.el.style.transform = sniper.bloom > 0.01 && sniper.scoped ? `scale(${(1 + sniper.bloom * 0.04).toFixed(3)})` : ''; // (con la mira, un pulso del visor al disparar)
        $('snipe-hint').classList.toggle('gone', sniper.moving || sniper.scoped || G.time - G.snipeStart > 6);
        updateStreak();
        updatePredator();
        if (G.mode === 'toFarm') {
            G.modeT += dt;
            renderer.flash(INK, Math.min(1, G.modeT / 0.35));
            if (G.modeT > 0.4) enterFarm();
        }
        if (G.mode !== 'farm') trailerRender(() => renderer.render(sniper.scene, sniper.camera, dt), sniper.camera, sniper.rifle.root);
    }
}
const progressNow = {}; // (lo que lleva crecido cada campo: se rellena cada fotograma)

export { frame };
