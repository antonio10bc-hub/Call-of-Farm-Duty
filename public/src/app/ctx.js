// Lo que comparte todo el juego: render, sonido, estado de la granja, relojes de los mercaderes y luces
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { THEME } from '../content/theme.js';
import { setStreakCounts } from '../content/killstreaks.js';
import { MERCHANTS, VisitClock } from '../content/merchants.js';
import { RetroRenderer } from '../render/RetroRenderer.js';
import { FarmState } from '../game/FarmState.js';
import { Scope } from '../ui/Scope.js';
import { installPixelSprites } from '../ui/PixelArt.js';
import { Sfx } from '../core/Audio.js';
import { Music } from '../core/Music.js';
import { Settings } from '../core/Settings.js';
import { applyHtmlTexts } from '../core/I18n.js';
import { Sky } from '../render/Sky.js';
import { Atmosphere } from '../render/Atmosphere.js';

// Las variables que se cambian desde varios módulos (un import no se puede reasignar)
const G = {};

const $ = (id) => document.getElementById(id);
const INK = THEME.outline;
const M = CONFIG.map;
const S = CONFIG.sniper;

Settings.load();
applyHtmlTexts();
installPixelSprites();

const sfx = new Sfx();
const music = new Music(sfx);
sfx.setLevel(Settings.sfx ? Settings.sfxVol : 0);
music.setLevel(Settings.musicVol);
music.enabled = Settings.music;

const canvas = $('view');
const renderer = new RetroRenderer(canvas, CONFIG.render);
const atmo = new Atmosphere(renderer, Settings); // (el Pilar 1 del arte: grading, niebla, nubes, sombras, AO y halo)
const scope = new Scope($('scope'));
const state = new FarmState();
state.freeCosts = Settings.freeCosts;
state.freeHome = Settings.freeHome;
// En las pruebas la progresión está abierta (salvo con ?progress, para probarla)
state.gatesOff = CONFIG.test && !new URLSearchParams(location.search).has('progress');
// Los relojes de los mercaderes (cada uno llega cuando quiere; en las pruebas, fuera salvo que
// DEBUG diga otra cosa). El primero, el de siempre: merchantClock
const clocks = Object.fromEntries(MERCHANTS.map((d) => [d.id, new VisitClock(d, Settings.merchant || (CONFIG.test ? 'away' : null))]));
const merchantClock = clocks.m0;
setStreakCounts(Settings.streaks);

// Luces de una escena (sol y cielo); se guardan para pasarlas a las de la noche
const lit = [];
// withSky: con su cúpula de cielo (las escenas en primera persona, que miran al horizonte)
function addLights(scene, withSky = true) {
    const { light } = THEME;
    const sun = new THREE.DirectionalLight(light.sun, light.sunIntensity);
    sun.position.set(-4, 10, 6);
    const hemi = new THREE.HemisphereLight(light.sky, light.ground, light.hemiIntensity);
    scene.add(sun, hemi);
    const sky = withSky ? new Sky() : null;
    if (sky) scene.add(sky.root);
    lit.push({ scene, sun, hemi, sky });
    G.nightApplied = -1;
}

export { G, $, INK, M, S, sfx, music, canvas, renderer, atmo, scope, state, clocks, merchantClock, lit, addLights };
