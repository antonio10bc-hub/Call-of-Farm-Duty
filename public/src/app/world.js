// Día y noche, y la granja (el mapa)
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import { $, G, M, addLights, atmo, lit, renderer, sfx, state } from './ctx.js';
import { sniper } from './snipe.js';
import { fmt, ico } from './hud.js';
import { placeAt } from './dock.js';
import { ride } from './ducks.js';
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { THEME } from '../content/theme.js';
import { FARM, toWorld } from '../content/farm.js';
import { CameraRig } from '../render/CameraRig.js';
import { Particles } from '../render/Particles.js';
import { Farm } from '../world/Farm.js';
import { DayNight } from '../game/DayNight.js';
import { Settings } from '../core/Settings.js';
import { L } from '../core/I18n.js';
import { Sky } from '../render/Sky.js';
import { updateWind } from '../render/foliage.js';
import { Ambient } from '../world/Ambient.js';

// ---------- Día y noche ----------
// El reloj de verdad (en las pruebas, siempre de día salvo que DEBUG diga otra cosa). Cada
// fotograma las dos escenas mezclan sus luces y su cielo con los de la noche de luna llena.
const dayNight = new DayNight(Settings.daytime || (CONFIG.test ? 'day' : null));
const _cDay = new THREE.Color(), _cNight = new THREE.Color();
G.nightApplied = -1; let duskApplied = -1; G.clockT = 0; let kSmooth = -1; let dSmooth = -1; let gSmooth = -1; let mSmooth = -1; let dLight = 0;
const mapSky = new THREE.Color(); // (el fondo del mapa según la hora, sin la niebla de ARTE)
const _cDusk = new THREE.Color();
function applyNight(dt = 1) {
    // Los cambios forzados (el prólogo, DEBUG) también pasan poco a poco
    const a = kSmooth < 0 ? 1 : Math.min(1, dt * 1.2);
    kSmooth = kSmooth < 0 ? dayNight.k : kSmooth + (dayNight.k - kSmooth) * a;
    dSmooth = dSmooth < 0 ? dayNight.dusk : dSmooth + (dayNight.dusk - dSmooth) * a;
    if (Math.abs(dayNight.k - kSmooth) < 0.01) kSmooth = dayNight.k; // al llegar, justo
    if (Math.abs(dayNight.dusk - dSmooth) < 0.01) dSmooth = dayNight.dusk;
    // (la mañana y la hora dorada, igual de poco a poco)
    gSmooth = gSmooth < 0 ? dayNight.golden : gSmooth + (dayNight.golden - gSmooth) * a;
    mSmooth = mSmooth < 0 ? dayNight.morning : mSmooth + (dayNight.morning - mSmooth) * a;
    // (con la mirilla de visión nocturna puesta, de noche se ve casi como de día)
    const nv = G.mode === 'snipe' && sniper.stats.lens === 'night' && sniper.adsK > 0.6;
    const k = kSmooth * (nv ? 0.15 : 1), d = atmo.lightDusk(dSmooth, gSmooth) * (nv ? 0.3 : 1), { light, night, dusk } = THEME;
    dLight = d;
    sniper.nightK = farm.nightK = kSmooth; // (los alienígenas brillan igual)
    state.night = dayNight.night; // (las luciérnagas solo se recogen de noche)
    if (Math.abs(k - G.nightApplied) < 0.002 && Math.abs(d - duskApplied) < 0.002) return;
    G.nightApplied = k;
    duskApplied = d;
    const mix = (out, a, b, c) => out.copy(_cDay.setHex(a)).lerp(_cNight.setHex(b), k).lerp(_cDusk.setHex(c), d);
    const num = (a, b, c) => (a + (b - a) * k) * (1 - d) + c * d;
    for (const { scene, sun, hemi, sky } of lit) {
        if (sky) {
            sky.update(k, d);
            scene.background.copy(sky.horizon);
        } else {
            mix(scene.background, THEME.sky, night.sky, 0xf0a070);
            if (scene === farmScene) mapSky.copy(scene.background);
        }
        mix(sun.color, light.sun, night.sun, dusk.sun);
        sun.intensity = num(light.sunIntensity, night.sunIntensity, dusk.sunIntensity);
        mix(hemi.color, light.sky, night.hemiSky, dusk.hemiSky);
        mix(hemi.groundColor, light.ground, night.hemiGround, dusk.hemiGround);
        hemi.intensity = num(light.hemiIntensity, night.hemiIntensity, dusk.hemiIntensity);
    }
    document.body.classList.toggle('night', k > 0.5);
}
// La atmósfera del fotograma (DEBUG > ARTE): en el mapa, niebla de distancia hacia el horizonte de la
// hora (y el fondo de ese color), sombras de nubes, sombras de contacto y AO; en todas, el color por
// hora y el halo de lo que brilla
function updateAtmosphere(dt) {
    const view = G.mode === 'farm' || G.mode === 'toSnipe' ? (ride.mode ? 'fp' : 'map') : 'snipe';
    if (view === 'map') farmSky.update(kSmooth, dLight); // (su horizonte: el color de la niebla)
    const B = document.body.classList;
    atmo.update(kSmooth, dSmooth, gSmooth, mSmooth, { mode: view, dist: rig.dist * rig.zoom, horizon: farmSky.horizon, sun: farmLights.sun, clouds: farm.clouds, shadows: farm.shadows, fallout: view === 'snipe' && B.contains('fallout'), thermal: view === 'snipe' && B.contains('predator'), dt });
    if (view === 'map') farmScene.background.copy(renderer.uniforms.uFogOn.value ? farmSky.horizon : mapSky);
    // El viento del valle, el agua y lo maduro (Pilar 2)
    updateWind(dt, Settings.art && Settings.artWind, Settings.art && Settings.artWater);
    farm.ripeOn = Settings.art && Settings.artRipe;
    // La vida del valle, alrededor de donde mira la cámara del mapa
    ambient.enabled = view === 'map' && Settings.art && Settings.artIdle;
    if (ambient.enabled) {
        const c = rig.camera, d = rig.dist * rig.zoom;
        c.getWorldDirection(_focus);
        _focus.multiplyScalar(d).add(c.position);
        ambient.update(dt, G.time, _focus, kSmooth, d);
    } else ambient.update(0, 0, _focus, 0, 0);
}
// Reloj del día en la interfaz: sol o luna y lo que falta para que cambie
function updateClock() {
    const el = $('daytime'), left = dayNight.left, night = dayNight.night;
    // (solo el sol o la luna; lo que dice va en su título)
    const html = ico(night ? 'moon' : 'sun'), title = left === null ? (night ? L('NIGHT', 'NOCHE') : L('DAY', 'DÍA')) : fmt(left);
    if (el.innerHTML !== html) el.innerHTML = html;
    if (el.title !== title) el.title = title;
    el.classList.toggle('is-night', night);
    // A la derecha del botón MAPA (en la granja; a su altura)
    const m = $('btn-map').getBoundingClientRect();
    if (m.width) placeAt(el, m.right + 8, m.top);
    // (y el álbum del pueblo, a su derecha)
    const d = el.getBoundingClientRect();
    if (d.width) placeAt($('btn-album'), d.right + 8, d.top);
    // (y la Patodex, a la derecha del álbum, en cuanto se han desbloqueado los patos)
    const x = $('btn-dex');
    x.classList.toggle('hidden', !state.ducks.open);
    const a = $('btn-album').getBoundingClientRect(), r = a.width ? a : d;
    if (r.width && state.ducks.open) placeAt(x, r.right + 8, r.top);
}

// ---------- Granja (mapa) ----------
const farmScene = new THREE.Scene();
farmScene.background = new THREE.Color(THEME.sky);
addLights(farmScene, false);
const farmLights = lit[lit.length - 1];
// En primera persona (los patos), el horizonte: la cúpula de cielo y una niebla de su color que
// funde con ella el mar de nubes (si no, un plano gris liso hasta el fondo). En el mapa, sin
// cielo y con la niebla tan lejos que no hace nada (así no cambian los sombreadores al entrar)
const FP_FOG = [180, 520], NO_FOG = [1e5, 2e5];
farmScene.fog = new THREE.Fog(THEME.sky, ...NO_FOG);
const farmSky = new Sky();
farmSky.root.visible = false;
farmScene.add(farmSky.root);
const farm = new Farm(THEME, state.fields, state.barn.level, state.house.level, state.lands);
farmScene.add(farm.root);
const farmParticles = new Particles(farmScene, 2400);
const ambient = new Ambient(farm.root, farmParticles); // (la vida del valle: pájaros, mariposas, luciérnagas y humo)
const _focus = new THREE.Vector3();
// Lo de la granja se pide en las coordenadas de siempre de cada parcela (la lógica no sabe dónde
// está en el mapa): farmFx y rig.focus lo pasan al mundo (farmParticles y rigFocus: ya en el mundo)
const farmFx = {
    spawn: (x, y, z, ...r) => { const w = toWorld(x, z, y); return farmParticles.spawn(w.x, w.y, w.z, ...r); },
    burst: (x, y, z, ...r) => { const w = toWorld(x, z, y); return farmParticles.burst(w.x, w.y, w.z, ...r); },
};
const rig = new CameraRig(M);
rig.free = true;
rig.setBounds(M.view, M.view);
rig.yaw = rig.yawTarget = M.yaw;
const rigFocus = rig.focus.bind(rig);
rig.focus = (x, z) => {
    const w = toWorld(x, z);
    rigFocus(w.x, w.z, w.y);
};
// La vista de inicio: el granero (al cargar, al llegar del prólogo...)
const BARN_DEF = FARM.structures.find((s) => s.id === 'barn');
const goHome = () => rig.focus(BARN_DEF.x, BARN_DEF.z + 1);
goHome();
rig.snap();
// La sombra de una parcela recién comprada se retira: destellos dorados por donde pasa
farm.onLandWave = (x, z) => farmFx.burst(x, 0.3, z, 3, [0xffd23f, 0xfff6b0, 0xffffff], { speed: 1.2, up: 3, size: 0.12, ttl: 0.6 });
// Bala de una torreta automática en el mapa: polvo y paja donde da (y su ruido, una de cada dos)
// Sin munición, la torreta del campo se apaga (y cada poco echa una bocanada de humo)
farm.turretEmpty = (id) => state.turretEmpty(id);
// Un pez de la laguna del mapa que salta o vuelve al agua: su salpicón
farm.onFishSplash = (x, z) => {
    if (G.mode === 'farm') farmFx.burst(x, 0.15, z, 6, [0xffffff, 0xc0e4f8, 0x9fdcff], { speed: 1, up: 1.6, size: 0.08, ttl: 0.45 });
};
farm.onTurretOff = (x, y, z) => farmFx.burst(x, y, z, 5, [0x5a5a5a, 0x3a3a3a, 0x8a8a8a], { speed: 0.4, up: 1.4, size: 0.14, ttl: 1.1, grav: -0.6 });
farm.onTurretHit = (x, z, n) => {
    farmFx.burst(x, 0.4, z, 5, [0xffe9a0, 0xd9b77a, THEME.dust], { speed: 1.4, up: 2, size: 0.08, ttl: 0.4 });
    if (G.mode === 'farm' && n % 2) sfx.play('turret');
};
farm.onLand = (m) => {
    const p = m.root.position;
    farmFx.burst(p.x, 0.1, p.z, 18, [THEME.dust, 0xd9b77a], { speed: 2.4, up: 1.4, size: 0.14, ttl: 0.5 });
    rig.shake(0.18);
    sfx.play('drop');
};

export { dayNight, kSmooth, dLight, applyNight, updateAtmosphere, updateClock, farmScene, FP_FOG, NO_FOG, farmSky, farm, farmParticles, ambient, farmFx, rig, rigFocus, BARN_DEF, goHome };
