import * as THREE from 'three';
import { CONFIG } from './config.js';
import { THEME } from './content/theme.js';
import { THEMES, themeOf } from './content/music.js';
import { CROPS } from './content/crops.js';
import { FARM, FIELD_BY_ID, INFO, TURRETS, toWorld, worldToPlace, PLACES } from './content/farm.js';
import { KILLSTREAKS, setStreakCounts } from './content/killstreaks.js';
import { SHOP, SHOP_ITEMS } from './content/ufo.js';
import { ARSENAL, ARSENAL_KINDS, CLASSES, DEFAULT_LOADOUT, WEAPON_CATS, className, weaponCat } from './content/arsenal.js';
import { gearArt } from './ui/GearArt.js';
import { TIERS, tierOf, WELL } from './content/well.js';
import { MERCHANT, rareVisit } from './content/merchant.js';
import { MERCHANTS, MERCHANT_BY_ID, VisitClock, ALL_DECOR, DECOR_BY_ID, VILLAGE, VILLAGE_LEVELS, PER_LEVEL, MEDALS, MARKET, MARKET_FORCE, marketNow, TOWN_PERKS, PERK_LEVEL, WHERE, residentsAt } from './content/merchants.js';
import { regionAt, isWater, groundAt, OUT } from './world/valley.js';
import { RetroRenderer } from './render/RetroRenderer.js';
import { CameraRig } from './render/CameraRig.js';
import { Particles, SHAPE } from './render/Particles.js';
import { weatherParticle } from './render/weather.js';
import { Farm } from './world/Farm.js';
import { FarmState, MERCHANT_FRESH, orderWants } from './game/FarmState.js';
import { TRUST, LEVEL_NAMES, HELLO, MOOD_LINES, MOODS, GIFT_EVERY, URGENT, FORCE } from './content/merchantLife.js';
import { WONDER } from './content/mysterybox.js';
import { Sniper } from './game/Sniper.js';
import { DuckRide, RUN_IDLE, GHOST_HZ, RIDE_WORLD } from './game/DuckRide.js';
import { DuckPond, POND_AT, MEADOW, lushColor, PW, inPond } from './world/DuckPond.js';
import { Wilds, WILD_BIOMES, wildGround, wildLand, wildAt, SEA_Y, WORLD_UV } from './world/Wilds.js';
import { Shockwaves } from './render/Shockwaves.js';
import { entityModel } from './game/Prologue.js';
import { DUCKS, TIER_DUCKS, DUCK_BY_ID, RARITY, CIRCUITS, MEDALS as RUN_MEDALS, PITY, sizeName, medalOf, KIND_NAME, BIOMES } from './content/ducks.js';
import { DayNight } from './game/DayNight.js';
import { Prologue } from './game/Prologue.js';
import { Scope } from './ui/Scope.js';
import { installPixelSprites } from './ui/PixelArt.js';
import { Sfx } from './core/Audio.js';
import { Music } from './core/Music.js';
import { Settings } from './core/Settings.js';
import { L, applyHtmlTexts, switchLang } from './core/I18n.js';
import { clamp } from './core/math.js';
import { Sky } from './render/Sky.js';
import { Atmosphere } from './render/Atmosphere.js';
import { updateWind } from './render/foliage.js';
import { Ambient } from './world/Ambient.js';
import { TRAILER, trailerRender } from './game/Trailer.js';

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
    nightApplied = -1;
}

// ---------- Día y noche ----------
// El reloj de verdad (en las pruebas, siempre de día salvo que DEBUG diga otra cosa). Cada
// fotograma las dos escenas mezclan sus luces y su cielo con los de la noche de luna llena.
const dayNight = new DayNight(Settings.daytime || (CONFIG.test ? 'day' : null));
const _cDay = new THREE.Color(), _cNight = new THREE.Color();
let nightApplied = -1, duskApplied = -1, clockT = 0, kSmooth = -1, dSmooth = -1, gSmooth = -1, mSmooth = -1, dLight = 0;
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
    const nv = mode === 'snipe' && sniper.stats.lens === 'night' && sniper.adsK > 0.6;
    const k = kSmooth * (nv ? 0.15 : 1), d = atmo.lightDusk(dSmooth, gSmooth) * (nv ? 0.3 : 1), { light, night, dusk } = THEME;
    dLight = d;
    sniper.nightK = farm.nightK = kSmooth; // (los alienígenas brillan igual)
    state.night = dayNight.night; // (las luciérnagas solo se recogen de noche)
    if (Math.abs(k - nightApplied) < 0.002 && Math.abs(d - duskApplied) < 0.002) return;
    nightApplied = k;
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
    const view = mode === 'farm' || mode === 'toSnipe' ? (ride.mode ? 'fp' : 'map') : 'snipe';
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
        ambient.update(dt, time, _focus, kSmooth, d);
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
    if (mode === 'farm') farmFx.burst(x, 0.15, z, 6, [0xffffff, 0xc0e4f8, 0x9fdcff], { speed: 1, up: 1.6, size: 0.08, ttl: 0.45 });
};
farm.onTurretOff = (x, y, z) => farmFx.burst(x, y, z, 5, [0x5a5a5a, 0x3a3a3a, 0x8a8a8a], { speed: 0.4, up: 1.4, size: 0.14, ttl: 1.1, grav: -0.6 });
farm.onTurretHit = (x, z, n) => {
    farmFx.burst(x, 0.4, z, 5, [0xffe9a0, 0xd9b77a, THEME.dust], { speed: 1.4, up: 2, size: 0.08, ttl: 0.4 });
    if (mode === 'farm' && n % 2) sfx.play('turret');
};
farm.onLand = (m) => {
    const p = m.root.position;
    farmFx.burst(p.x, 0.1, p.z, 18, [THEME.dust, 0xd9b77a], { speed: 2.4, up: 1.4, size: 0.14, ttl: 0.5 });
    rig.shake(0.18);
    sfx.play('drop');
};

// ---------- Francotirador ----------
let snipeField = null; // id del campo en el que se está (cosechando o desbloqueando)
const cropOf = (id) => CROPS[FIELD_BY_ID[id].crop];
const sniper = new Sniper(THEME, {
    sfx,
    onHit(target, nx, ny) {
        if (prologue.active) return; // en el prólogo no se recoge nada de verdad
        const x = (nx * 0.5 + 0.5) * innerWidth, y = (-ny * 0.5 + 0.5) * innerHeight;
        if (sniper.practice) return popPlus(x, y), ($('left-count').textContent = sniper.field.remaining); // (campo de pruebas: no cuenta)
        state.collect(snipeField);
        popPlus(x, y);
        flyItem(cropOf(snipeField).icon, x, y, $('snipe-wheat'), () => updateCounts(true));
        $('left-count').textContent = sniper.field.remaining;
    },
    onMedal({ collateral, streak, reward }) {
        if (collateral > 1) medal(`${L('COLLATERAL', 'COLATERAL')} x${collateral}`, 'collateral');
        if (streak >= 2) {
            const name = streak === 2 ? L('DOUBLE KILL', 'DOBLE KILL') : streak === 3 ? L('TRIPLE KILL', 'TRIPLE KILL') : L('MULTI KILL', 'MULTI KILL');
            medal(name, streak >= 4 ? 'multi' : '');
        }
        // Recompensa de una racha: su medalla, más grande
        if (reward) {
            const k = KILLSTREAKS.find((r) => r.id === reward);
            medal(`${k.at} · ${k.name}`, k.track === 'alien' ? 'reward alien' : 'reward');
        }
    },
    // Misil Predator: la interfaz del francotirador se cambia por la del misil
    onPredator(on) {
        document.body.classList.toggle('predator', on);
    },
    onNukeCount(n) {
        const el = $('nuke-count');
        el.classList.toggle('hidden', n <= 0);
        $('nuke-n').textContent = n;
        el.classList.remove('tick');
        void el.offsetWidth;
        el.classList.add('tick');
    },
    // Bomba nuclear: fogonazo blanco largo, luego neblina amarillenta que se queda (lluvia
    // radiactiva) y, además del campo, se recoge lo maduro de toda la granja
    onNuke() {
        $('nuke-count').classList.add('hidden');
        setTimeout(() => mode === 'snipe' && document.body.classList.add('fallout'), 700);
        renderer.flash(0xffffff, 1);
        for (let k = 1; k <= 6; k++) setTimeout(() => renderer.flash(k % 2 ? 0xfff6dc : 0xffffff, 1 - k * 0.12), k * 160);
        for (const def of FARM.fields) {
            if (prologue.active || sniper.practice || def.id === snipeField || !state.isReady(def.id)) continue;
            for (let n = state.fields[def.id].left; n > 0; n--) state.collect(def.id);
        }
        if (!prologue.active) updateCounts(true);
        setTimeout(() => banner(L('NUKE!', '¡NUCLEAR!')), 300);
    },
    // El barril ha reventado: el terreno queda limpio y desbloqueado (se guarda ya)
    // Alienígena a pie abatido: encima de su cabeza sale su +1 (como el +100 de Call of Duty), su
    // medalla y la racha alienígena da un salto
    onAlien(nx, ny) {
        killPop((nx * 0.5 + 0.5) * innerWidth, (-ny * 0.5 + 0.5) * innerHeight);
        medal(L('ALIEN DOWN!', '¡ALIEN ABATIDO!'), 'alien');
        const el = $('alien-streak');
        el.classList.remove('bump');
        void el.offsetWidth;
        el.classList.add('bump');
    },
    // Un alienígena (o un ovni, con varias) se ha escapado con algo del campo: se pierde, con su -n
    // rojo donde se fue
    // Un ovni ladrón echa su rayo: aviso (¡dispárale antes de que se vaya!)
    onUfoBeam() {
        if (prologue.active) return;
        medal(L('UFO THIEF! SHOOT IT DOWN', '¡OVNI LADRÓN! DERRÍBALO'), 'stolen');
    },
    onStolen(target, nx, ny, n = 1) {
        if (prologue.active || sniper.practice) return;
        for (let k = 0; k < n; k++) state.lose(snipeField);
        killPop((nx * 0.5 + 0.5) * innerWidth, (-ny * 0.5 + 0.5) * innerHeight, cropOf(snipeField).icon, 'stolen-pop', `-${n}`);
        medal(L('STOLEN!', '¡ROBADO!'), 'stolen');
        sfx.play('stolen');
        $('left-count').textContent = sniper.field.remaining;
    },
    // Bala que da a un alienígena (a pie o en ovni): aspa en el centro y su chasquido
    // La caja sorpresa: aparece (aviso y su torre marcada), se le dispara desde otra torre o se va
    // Torreta del campo de tiro: ¿le queda munición? y cada mata que recoge gasta una
    turretArmed: () => !sniper.practice && !state.turretEmpty(snipeField),
    onTurretHarvest: () => turretShot(snipeField),
    onBox(what) {
        if (what === 'spawn') {
            stage(L('MYSTERY BOX!', '¡CAJA SORPRESA!'), L('JUMP TO ITS TOWER AND SHOOT IT', 'SALTA A SU TORRE Y DISPÁRALE'));
        } else if (what === 'far') medal(L('FROM ITS TOWER!', '¡DESDE SU TORRE!'), 'box');
        updateBoxHud();
    },
    // El arma que ha tocado (w) o se acabó su munición (null)
    onWonder(w) {
        if (w) {
            stage(w.name, L('FROM THE MYSTERY BOX', 'DE LA CAJA SORPRESA'));
        } else medal(L('OUT OF AMMO: BACK TO THE RIFLE', 'SIN MUNICIÓN: OTRA VEZ EL RIFLE'), 'box');
        updateBoxHud();
    },
    // Marca de acierto en tres niveles: hit (un golpe que no recoge: calabaza), harvest (recoge;
    // amarilla), big (colateral de 3 o más: roja y grande, y más grave)
    onHitMarker(kind = 'hit') {
        if (!Settings.hitMark) return; // (DEBUG: sin la marca X al acertar)
        if (!Settings.feelOn('feelMarks')) kind = 'hit'; // (sin «marcas por niveles», siempre la misma)
        const el = $('hitmarker');
        el.classList.remove('on', 'hit', 'harvest', 'big');
        void el.offsetWidth;
        el.classList.add('on', kind);
        sfx.play('hitmark', 0, kind === 'big' ? { rate: 0.75 } : null);
    },
    // Ovni pequeño derribado (ya no da monedas: el oro solo lo paga el mercader)
    onUfoDown() {
        if (prologue.active) return;
        medal(L('UFO DOWN!', '¡OVNI DERRIBADO!'), 'reward');
    },
    onUnlock() {
        state.unlock(snipeField);
        // Fogonazo blanco a toda pantalla y, al poco, el ¡BUM!
        renderer.flash(0xfff6dc, 1);
        setTimeout(() => renderer.flash(0xffcc33, 0.7), 420);
        setTimeout(() => banner(L('BOOM!', '¡BUM!')), 150);
    },
    onFinish() {
        if (prologue.active) return;
        setTimeout(() => banner(L('ALL IN!', '¡COSECHA COMPLETA!')), 250);
    },
    onDone() {
        if (!prologue.active) goFarm(true);
    },
    // Prólogo: el disparo al trigo mágico
    onMagic() {
        prologue.hitMagic();
    },
    onCorner(i) {
        showCorner(i);
    },
    // El rodeo: una vuelta más (su ficha) y los choques contra lo que hay en la pista
    // (clean: sin chocar en toda la vuelta: una ficha más)
    onLap(n, clean) {
        if (prologue.active || sniper.practice) return;
        const left = sniper.field.remaining - 1;
        medal(left > 0 ? `${L('LAP', 'VUELTA')} ${n} · ${L('+1 TOKEN', '+1 FICHA')}` : L('LAST LAP!', '¡ÚLTIMA VUELTA!'), 'collateral');
        if (clean) {
            state.items.tomato++;
            state.save();
            setTimeout(() => {
                medal(L('CLEAN LAP! +1 TOKEN', '¡VUELTA LIMPIA! +1 FICHA'), 'reward');
                updateCounts(true);
                sfx.play('reloaded');
            }, 700);
        }
    },
    onCrash(rider) {
        if (prologue.active) return;
        if (!rider) medal(L('OUCH! SHOOT THE OBSTACLES', '¡AY! DISPARA A LOS OBSTÁCULOS'), 'stolen');
    },
    // Un tiro al vaquero de chapa: una ficha menos (si hay) y tropiezo
    onFriendly() {
        if (prologue.active || sniper.practice) return;
        if (state.items.tomato > 0) {
            state.items.tomato--;
            state.save();
            updateCounts(true);
        }
        medal(L("DON'T SHOOT THE COWBOY! -1 TOKEN", '¡AL VAQUERO NO! -1 FICHA'), 'stolen');
        sfx.play('stolen');
    },
    // Tres aciertos seguidos sin chocar: espuelas (un acelerón)
    onSpur() {
        medal(L('SPURS!', '¡ESPUELAS!'), 'multi');
    },
});
addLights(sniper.scene);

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
        hushed = true;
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
        if (on) drag = pan = null;
    },
    // A la torre, frente a un campo de trigo enorme (el del trigo al máximo), con el rifle de serie
    enterTower() {
        const W = FIELD_BY_ID.wheat.levels[FIELD_BY_ID.wheat.levels.length - 1];
        snipeField = null;
        sniper.enter({ crop: 'wheat', count: W.sheaves, arena: W.arena, loadout: { scope: 'std', rifle: 'bolt', mag: 'std' } });
        mode = 'snipe';
        snipeStart = time;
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
        mode = 'farm';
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

// ---------- Interfaz ----------
let mode = 'farm'; // 'farm' | 'toSnipe' | 'snipe' | 'toFarm'
let modeT = 0;
let time = 0;
let selected = null; // { structure } | { field: id }
const ray = new THREE.Raycaster();
const ndcOf = (x, y) => {
    const r = canvas.getBoundingClientRect();
    return new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
};
// Cambia el HTML de un elemento solo si es otro (rehacerlo cada poco se come los clics a medias)
const setHtml = (el, html) => {
    if (el._html !== html) el.innerHTML = el._html = html;
};
const ico = (icon) => `<span class="ico ${icon}-ico"></span>`;
// Lo que cuesta algo, en sus pastillas (cultivos y oro); short: en rojo lo que no llega
const costHtml = (cost) => Object.entries(cost).map(([c, n]) => `<span class="upgrade-cost${state.items[c] < n ? ' short' : ''}">${ico(c === 'gold' ? 'gold' : CROPS[c].icon)}<b>${n}</b></span>`).join('');

// ---------- Progresión ----------
// Lo que ya está abierto (lo nuevo lo anuncian los regalos del trigo mágico: ver «La historia»)
function refreshGates() {
    for (const c of Object.values(clocks)) c.locked = !state.open('merchant');
    // El granero y lo suyo (el silo, el tractor y todo el recinto): sin abrir no está (solo su
    // cartel para abrirlo)
    for (const id of ['barn', 'silo', 'tractor']) farm.byId[id].root.visible = state.open('barn');
    farm.compoundOn = state.open('barn');
    farm.setLandsOpen(state.open('lands'));
}

// Aparición mágica, como el trigo mágico: un rayo de luz de colores baja del cielo en (x, z), se
// abre un anillo en el suelo y lo de parts (cada uno, { o: su objeto, x, z: dónde, delay }) sale
// de la tierra girando, en ola desde el centro, con chispas en espiral; al final, estallido de
// colores, fogonazo y temblor. Lo usan el granero (con todo su recinto) y la casa
const RAINBOW = [0xff3e5e, 0xff9a1f, 0xffe03a, 0x7dff4a, 0x3ac8ff, 0x9a5aff];
const reveals = [];
function magicReveal(x, z, parts, { beamW = 5, ring = 9 } = {}) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(beamW, 60, beamW * 0.8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
    farm.world(x, 30, z, beam.position);
    beam.scale.set(0.0001, 1, 0.0001);
    const rg = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 20, 1), new THREE.MeshBasicMaterial({ color: 0xfff6b0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    rg.rotation.x = -Math.PI / 2;
    farm.world(x, 0.08, z, rg.position);
    farmScene.add(beam, rg);
    for (const p of parts) {
        Object.assign(p, { y: p.o.position.y, ry: p.o.rotation.y, s: p.o.scale.x, up: false });
        p.o.scale.setScalar(0.0001); // (bajo tierra hasta que le toque)
    }
    const end = 2 + Math.max(0, ...parts.map((p) => p.delay || 0));
    reveals.push({ t: 0, x, z, beam, ring: rg, ringK: ring, parts, boom: false, end });
    sfx.play('secret');
}

// El granero se abre con magia (y con él su silo, su tractor y todo el recinto, en ola)
function openBarn(quiet = false) {
    if (!state.openBarn()) return;
    const b = farm.byId.barn;
    refreshGates();
    rig.focus(b.def.x, b.def.z + 1);
    const parts = ['barn', 'silo', 'tractor'].map((id) => ({ o: farm.byId[id].root, x: farm.byId[id].def.x, z: farm.byId[id].def.z, delay: 0 }));
    for (const c of farm.compoundPieces) parts.push({ o: c.g, x: c.x, z: c.z, delay: 0.5 + Math.hypot(c.x - b.def.x, c.z - b.def.z) * 0.06 });
    magicReveal(b.def.x, b.def.z, parts, { ring: 16 });
    updateCounts();
    if (!quiet) setTimeout(() => stage(L('BARN UNLOCKED!', '¡GRANERO DESBLOQUEADO!'), L('NOW CLEAR THE WHEAT FIELD', 'AHORA LIMPIA EL CAMPO DE TRIGO')), 300);
}

function updateBarnFx(dt) {
    for (const E of [...reveals]) {
        E.t += dt;
        const t = E.t;
        // El rayo: se ensancha, late con los colores del arcoíris y se cierra
        const bw = t < 0.4 ? t / 0.4 : t < 1.3 ? 1 : Math.max(0, 1 - (t - 1.3) / 0.5);
        E.beam.scale.set(Math.max(0.0001, bw * (0.9 + Math.sin(t * 30) * 0.1)), 1, Math.max(0.0001, bw));
        E.beam.material.color.setHSL((t * 1.5) % 1, 1, 0.7);
        E.ring.scale.setScalar(1 + t * E.ringK);
        E.ring.material.opacity = Math.max(0, 1 - t / 1.6);
        // Cada pieza sale de la tierra girando y crece con un rebote (las de lejos, más tarde)
        for (const p of E.parts) {
            const k = Math.min(1, Math.max(0, (t - 0.35 - (p.delay || 0)) / 0.9));
            const back = k <= 0 ? 0 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
            p.o.scale.setScalar(Math.max(0.0001, back * p.s));
            p.o.position.y = p.y - 3 * (1 - Math.min(1, k * 1.3));
            p.o.rotation.y = p.ry + (1 - k) ** 2 * Math.PI * 4;
            if (k > 0.75 && !p.up && p.delay) {
                p.up = true;
                farmFx.burst(p.x, 1.2, p.z, 24, RAINBOW, { speed: 4, up: 4, size: 0.16, ttl: 0.9, grav: 6 });
                if (Math.random() < 0.5) sfx.play('pop');
            }
        }
        if (t < 1.5) for (let n = 0; n < 4; n++) {
            const a = time * 7 + n * 1.6, h = (t * 4 + n) % 7;
            farmFx.spawn(E.x + Math.sin(a) * 3.4, h, E.z + Math.cos(a) * 3.4, 0, 1.4, 0, 0.18, 0.7, RAINBOW[(Math.random() * RAINBOW.length) | 0], 0);
        }
        if (!E.boom && t > 1.25) {
            E.boom = true;
            farmFx.burst(E.x, 2, E.z, 140, RAINBOW, { speed: 7, up: 6, size: 0.22, ttl: 1.4, grav: 6 });
            renderer.flash(0xffffff, 0.6);
            rig.shake(0.6);
            sfx.play('unlock');
        }
        if (t > E.end) {
            farmScene.remove(E.beam, E.ring);
            for (const o of [E.beam, E.ring]) {
                o.geometry.dispose();
                o.material.dispose();
            }
            for (const p of E.parts) {
                p.o.scale.setScalar(p.s);
                p.o.position.y = p.y;
                p.o.rotation.y = p.ry;
            }
            reveals.splice(reveals.indexOf(E), 1);
        }
    }
}

// Arte, Pilar 6: cada capa de la interfaz es una clase en <body> (DEBUG > ARTE > 2 · INTERFAZ)
const UI_LAYERS = { artMotion: 'ui-motion', artButtons: 'ui-buttons', artGold: 'ui-gold', artHud: 'ui-hud', artTexture: 'ui-texture', artScroll: 'ui-scroll', artNuke: 'fx-nuke', artThermal: 'fx-thermal' };
function syncArtUi() {
    for (const [k, cls] of Object.entries(UI_LAYERS)) document.body.classList.toggle(cls, !!(Settings.art && Settings[k]));
    if (typeof scope !== 'undefined') scope.draw(scope.ready !== false); // (la mira se redibuja con lo suyo)
}
// Contadores que suben (o bajan) de número en número hasta su cifra, frenando al final, y al
// llegar dan su golpe (art bible §6.6). En las pruebas, y si está quitado en DEBUG, de golpe
syncArtUi();
const tweens = new Map();
function countTo(el, v) {
    const t = tweens.get(el);
    if (CONFIG.test || !(Settings.art && Settings.artTween) || !el.offsetParent) {
        if (t) tweens.delete(el);
        if (el.textContent !== String(v)) el.textContent = v;
        return;
    }
    const cur = t ? t.cur : parseInt(el.textContent, 10) || 0;
    if (cur === v) return;
    const d = Math.abs(v - cur), T = Math.min(600, 150 + d * 60), s = { from: cur, to: v, cur, t0: performance.now(), T };
    tweens.set(el, s);
    const step = (now) => {
        if (tweens.get(el) !== s) return;
        const k = Math.min(1, (now - s.t0) / s.T), e = 1 - (1 - k) ** 3;
        s.cur = Math.round(s.from + (s.to - s.from) * e);
        el.textContent = s.cur;
        if (k < 1) return requestAnimationFrame(step);
        tweens.delete(el);
        const b = el.closest('.coins-badge');
        if (b) {
            b.classList.remove('bump');
            void b.offsetWidth;
            b.classList.add('bump');
        }
    };
    requestAnimationFrame(step);
}
function updateCounts(bump = false) {
    refreshGates();
    for (const c of Object.keys(CROPS)) countTo($(`${c}-count`), state.items[c]);
    // Monedas de oro: salen en cuanto hay alguna (o en cuanto ha venido el comerciante)
    countTo($('gold-count'), state.items.gold);
    $('farm-gold').classList.toggle('hidden', !state.items.gold && !farm.village.visitors.some((v) => v.present));
    // Los contadores de los demás cultivos salen cuando ya hay su campo (o algo recogido)
    for (const f of FARM.fields) if (f.crop !== 'wheat') $(`farm-${f.crop}`).classList.toggle('hidden', !state.fields[f.id].unlocked && !state.items[f.crop]);
    // En el campo de tiro, el contador es el del cultivo que se recoge
    const hud = snipeField && !sniper.unlocking ? FIELD_BY_ID[snipeField].crop : 'wheat';
    countTo($('hud-wheat'), state.items[hud]);
    $('hud-ico').className = `ico ${CROPS[hud].icon}-ico`;
    refreshSigns();
    refreshArmory();
    if (bump) {
        // (con los contadores que suben, el golpe lo dan al llegar)
        for (const id of CONFIG.test || !(Settings.art && Settings.artTween) ? [`farm-${hud}`, 'snipe-wheat'] : []) {
            const el = $(id);
            el.classList.remove('bump');
            void el.offsetWidth;
            el.classList.add('bump');
        }
        sfx.play('coin');
    }
}

function banner(text, cls = '') {
    const el = $('banner');
    el.className = 'banner';
    el.textContent = text;
    void el.offsetWidth;
    el.className = `banner show ${cls}`;
}

// Medallas de la partida (colateral, doble/triple/multi kill): pequeñas, arriba, se apilan
function medal(text, cls = '') {
    if (prologue.active) return; // en el prólogo, sin carteles (colateral, multibaja...)
    const feed = $('medals');
    const el = document.createElement('div');
    el.className = `medal ${cls}`;
    el.textContent = text;
    feed.prepend(el);
    while (feed.children.length > 3) feed.lastChild.remove();
    setTimeout(() => el.remove(), 1600);
    sfx.play(cls === 'multi' ? 'power' : 'spot');
}

// small: el aviso pequeño (para lo que pasa a menudo: las idas y venidas de los mercaderes)
function stage(name, sub, small = false, big = false) {
    $('stage-name').textContent = name;
    $('stage-sub').textContent = sub;
    const el = $('stage');
    el.classList.toggle('small', small);
    el.classList.toggle('big', big);
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
}

function popPlus(x, y) {
    const el = document.createElement('div');
    el.className = 'pop-plus';
    el.textContent = '+1';
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 900);
}

// +1 de un alienígena abatido, con su cara, encima de su cabeza; sube y se va. (Con otro icono y
// clase, el +1 de lo que recogen las torretas en el mapa)
function killPop(x, y, icon = 'alien', cls = '', text = '+1') {
    const el = document.createElement('div');
    el.className = `kill-pop ${cls}`;
    el.innerHTML = `${ico(icon)}<b>${text}</b>`;
    // (con la mira el zoom deja la cabeza fuera: que no se salga de la pantalla)
    el.style.left = `${Math.min(innerWidth - 50, Math.max(50, x))}px`;
    el.style.top = `${Math.min(innerHeight - 60, Math.max(140, y))}px`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1000);
}

// Lo recogido (espiga o tomate pixelado) vuela a saltos hasta el contador
// ¡Trato hecho con el mercader! Su retrato salta y gira, se le cae la careta un momento (¡ups!) y,
// si se le paga (coins: el contador del que salen), las monedas de cartón le vuelan a las manos.
// Si está en el mapa, en 3D hace lo mismo, con confeti de colores
function merchantDeal(sheet, coins = null, id = curM) {
    const p = sheet.querySelector('.merchant-portrait');
    p.classList.remove('deal');
    void p.offsetWidth;
    p.classList.add('deal');
    if (coins) {
        const r = coins.getBoundingClientRect();
        for (let k = 0; k < 4; k++) setTimeout(() => flyItem('gold', r.x + r.width / 2, r.y + r.height / 2, p, () => sfx.play('coin')), k * 80);
    }
    setTimeout(() => sfx.play('hitmark'), 550);
    const v = farm.village.byId[id];
    if (v && v.celebrate()) {
        const S = vWorld(v.spot.x, v.spot.z, 2.2);
        setTimeout(() => farmParticles.burst(S.x, S.y, S.z, 40, [0xff3e5e, 0xffe03a, 0x7dff4a, 0x3ac8ff, 0xc8955a], { speed: 3, up: 4, size: 0.12, ttl: 1.2, grav: 6 }), 450);
    }
}

function flyItem(icon, x, y, target, done) {
    const el = document.createElement('i');
    el.className = `fly-item ${icon}-ico`;
    document.body.appendChild(el);
    const r = target.getBoundingClientRect();
    const tx = r.left + 20, ty = r.top + r.height / 2;
    // (DEBUG > ARTE > EN ARCO: un saltito de amago y una curva que acelera hacia el contador, en
    // píxeles enteros; sin ello, los tres tramos de antes)
    const arc = Settings.art && Settings.artFly ? Array.from({ length: 15 }, (_, i) => {
        if (i < 3) return { left: `${Math.round(x)}px`, top: `${Math.round(y - i * 5)}px`, transform: `scale(${1 + i * 0.3})`, offset: i * 0.06 };
        const k = (i - 3) / 11, e = k * k, cx = x + (tx - x) * 0.2, cy = Math.min(y, ty) - 110, sy = y - 10;
        const px = (1 - e) ** 2 * x + 2 * (1 - e) * e * cx + e * e * tx, py = (1 - e) ** 2 * sy + 2 * (1 - e) * e * cy + e * e * ty;
        return { left: `${Math.round(px)}px`, top: `${Math.round(py)}px`, transform: `scale(${(1.6 - e * 0.8).toFixed(2)})`, offset: 0.12 + k * 0.88 };
    }) : null;
    const anim = arc ? el.animate(arc, { duration: 600, easing: 'linear' }) : el.animate([
        { left: `${x}px`, top: `${y}px`, transform: 'scale(1.6)' },
        { left: `${x + (tx - x) * 0.2}px`, top: `${y - 60}px`, transform: 'scale(1.3)', offset: 0.3 },
        { left: `${tx}px`, top: `${ty}px`, transform: 'scale(.8)' },
    ], { duration: 650, easing: 'steps(8)' });
    anim.onfinish = () => {
        el.remove();
        done();
    };
}

function showCorner(i) {
    [...$('corners').children].forEach((el, k) => el.classList.toggle('on', k === i));
}

// En las marcas de las torres, la de la caja sorpresa (en azul, latiendo)
function updateBoxHud() {
    const t = sniper.box.state === 'idle' ? sniper.box.tower : -1;
    [...$('corners').children].forEach((el, k) => el.classList.toggle('box', k === t));
}

const fmt = (s) => {
    const t = Math.ceil(s);
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

// Encima de cada campo: un cartel flotante con su nivel (tocarlo abre su ficha para mejorarlo)
// y, cuando está maduro, la burbuja de RECOGER. En un terreno bloqueado el cartel lleva un
// candado; cuando ya se puede desbloquear dice ¡DESBLOQUEAR! y tocarlo lleva al barril.
const signs = {}, wasReady = {};
const uiButton = (cls, onTap) => {
    const b = document.createElement('button');
    b.className = cls;
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => {
        e.stopPropagation();
        sfx.unlock();
        onTap();
    });
    $('bubbles').appendChild(b);
    return b;
};
// Cartel del granero: es el armamento (las rachas de bajas); tocarlo abre su menú
const armory = uiButton('field-sign armory-sign hidden', () => select({ structure: 'barn' }));
armory.id = 'sign-barn';
// Cartel de la casa: su nivel en piezas y la flecha verde si se puede mejorar; abre su ficha
const houseSign = uiButton('field-sign house-sign hidden', () => select({ structure: 'house' }));
// Cartel encima de la casa al máximo: abre la tienda para personalizarla (la lleva el
// mercader). Hasta abrirla la primera vez es una admiración; después, su cara
const ufoSign = uiButton('field-sign ufo-sign hidden', () => openShop());
ufoSign.id = 'sign-ufo';
// Cartel del comerciante encima de su puesto: con él, su nombre (y la flecha si hay algún encargo
// que se puede entregar); sin él, lo que falta para que vuelva
// (uno por mercader, sobre su puesto; el del primero, también cuando no está: lo que le falta)
// (uno solo, el del pueblo, sobre la plaza: abre el menú con el mercader que más interesa)
const merchantSign = uiButton('field-sign merchant-sign village-sign hidden', () => openMerchant(bestMerchant()));
merchantSign.id = 'sign-merchant';
// El mercader con el que abrir el menú: el que tiene algo que entregar, si no el que está, si no el de antes
const bestMerchant = () => MERCHANTS.find((d) => merchantCan(d.id))?.id || MERCHANTS.find((d) => farm.village.byId[d.id].open)?.id || curM;
// El pueblo de los mercaderes, en el mundo (su grupo no se estira: lo de dentro, tal cual) y en
// las coordenadas de su parcela (para la cámara)
const vWorld = (x, z, y = 0) => { const p = farm.places.merchant.position; return { x: x + p.x, y: y + p.y, z: z + p.z }; };
const PM = PLACES.find((P) => P.id === 'merchant');
const vParcel = (x, z) => { const w = vWorld(x, z); return worldToPlace(PM, w.x, w.z); };
// El mercader cuya hoja se ve (o se vio la última vez)
let curM = 'm0';
let mView = 'orders'; // la pestaña del mercader: sus encargos o sus cosas raras
let mTown = false; // en la hoja de los mercaderes, el pueblo (la primera entrada de la lista) en vez de un mercader
// ¿Tiene algo que se le pueda entregar ahora?
// (algo que hacer con él: un encargo que se puede entregar o algo que se puede comprar)
const merchantCan = (id) => farm.village.byId[id].open && (state.ordersFor(clocks[id].visit, id).some((o) => state.canDeliver(o)) || state.stock(clocks[id].visit, id).some((d) => state.canBuy(clocks[id].visit, d, id)));
// ---------- Dock (abajo, en el centro) ----------
// Botones cuadrados de solo icono para ir a cada sitio: el granero, los campos (va pasando por
// los que piden algo), la casa y el mercader. Si la cámara ya está allí, abre su ficha. Un
// cuadradito rojo avisa de que hay algo que hacer.
const dock = document.createElement('div');
dock.className = 'dock';
dock.id = 'dock';
$('farm-ui').appendChild(dock);
const dockGo = (x, z, open) => {
    const w = toWorld(x, z);
    if (Math.hypot(rig.fx - w.x, rig.fz - w.z) < 3) return open();
    leaveMap(false);
    select(null);
    rig.focus(x, z);
    sfx.play('ui');
};
// (cosecha lista: no enciende el punto rojo, ya tiene su línea verde en el desplegable)
const fieldNeeds = (id) => state.canUnlock(id) || state.canUpgrade(id);
const DOCK = [
    { id: 'barn', icon: 'ks-grenade', label: L('ARMORY', 'ARMAMENTO'), show: () => state.open('barn'), alert: () => armoryNews(),
        go: () => { const b = farm.byId.barn.def; dockGo(b.x, b.z + 1, () => select({ structure: 'barn' })); } },
    { id: 'fields', icon: 'wheat', label: L('FIELDS', 'CAMPOS'), show: () => true, alert: () => FARM.fields.some((f) => fieldNeeds(f.id)),
        go: () => toggleFieldsPop() },
    { id: 'house', icon: 'home', label: L('FARMHOUSE', 'CASA'), show: () => !FARM.house.hidden && state.open('house'), alert: () => state.canUpgradeHouse,
        go: () => { const h = farm.byId.house.def; dockGo(h.x, h.z, () => select({ structure: 'house' })); } },
    { id: 'well', icon: 'well', label: L('WISHING WELL', 'POZO DE LOS DESEOS'), show: () => state.open('barn'), alert: () => false, // (sin aviso: con oro para un deseo, brilla el propio pozo)
        go: () => dockGo(135, 15, () => openWell()) },
    { id: 'merchant', icon: 'market', label: L('MERCHANTS', 'MERCADERES'), show: () => !merchantClock.locked, alert: () => false, // (sin punto rojo: casi siempre hay alguno; ya dice cuántos con su número)
        go: () => { const c = vParcel(VILLAGE.cx, VILLAGE.cz); dockGo(c.x, c.z, () => openMerchant(MERCHANTS.find((d) => merchantCan(d.id))?.id || MERCHANTS.find((d) => farm.village.byId[d.id].open)?.id || curM)); } },
];
for (const d of DOCK) {
    d.el = uiButton('dock-btn', d.go);
    d.el.id = `dock-${d.id}`;
    d.el.title = d.label;
    d.el.setAttribute('aria-label', d.label);
    d.el.innerHTML = `${ico(d.icon)}<i class="dock-dot"></i>`;
    dock.appendChild(d.el);
}
// CAMPOS abre otra barra igual justo encima, con una ficha por cultivo desbloqueado (su icono, su
// nivel en rayitas y el cuadradito rojo si está listo); tocar una lleva la cámara a su campo (y, si
// ya estás allí, abre su ficha)
const fieldsPop = document.createElement('div');
fieldsPop.className = 'dock-pop hidden';
fieldsPop.id = 'fields-pop';
fieldsPop.addEventListener('pointerdown', (e) => e.stopPropagation());
dock.appendChild(fieldsPop);
function toggleFieldsPop(open = fieldsPop.classList.contains('hidden')) {
    fieldsPop.classList.toggle('hidden', !open);
    DOCK.find((d) => d.id === 'fields').el.classList.toggle('on', open);
    if (!open) return;
    sfx.play('ui');
    fieldsPop.innerHTML = '';
    // (los que tienen la torreta sin munición, primero: es lo más urgente)
    const ids = FARM.fields.map((f) => f.id).filter((id) => state.fields[id].unlocked).sort((a, b) => state.turretEmpty(b) - state.turretEmpty(a));
    if (!ids.length) fieldsPop.innerHTML = `<span class="dock-pop-empty">${L('NO CROPS YET', 'AÚN SIN CULTIVOS')}</span>`;
    for (const id of ids) {
        const def = FIELD_BY_ID[id], f = state.fields[id], ready = state.isReady(id);
        const empty = state.turretEmpty(id);
        const b = uiButton(`dock-btn dock-pop-btn${ready ? ' alert' : ''}${empty ? ' turret-empty' : ''}`, () => {
            toggleFieldsPop(false);
            const r = farm.views.find((v) => v.id === id).rect;
            dockGo(r.cx, r.cz, () => select({ field: id }));
        });
        b.id = `pop-${id}`;
        b.title = CROPS[def.crop].name;
        b.innerHTML = `${ico(CROPS[def.crop].icon)}<span class="sr">${CROPS[def.crop].name}</span>${empty ? `<i class="pop-turret ico turret-ico" title="${L('TURRET OUT OF AMMO', 'TORRETA SIN MUNICIÓN')}"></i>` : ''}${ready ? '<i class="ready-line"></i>' : ''}`; // (listo para recoger: una línea verde, sin punto rojo)
        fieldsPop.appendChild(b);
    }
    // Aparte, recargar todas las torretas a la vez (las que dé el oro), con lo que cuesta
    // (activo si alguna no está llena, aunque recargar salga gratis: costes a 0 en DEBUG)
    const cost = state.reloadAllCost(), need = ids.some((id) => state.fields[id].turrets && state.fields[id].ammo < TURRETS.ammo);
    if (ids.some((id) => state.fields[id].turrets)) {
        fieldsPop.insertAdjacentHTML('beforeend', '<i class="dock-pop-sep"></i>');
        const r = uiButton(`dock-btn dock-pop-btn reload-all${need ? ' alert' : ''}`, () => {
            const n = state.reloadAllTurrets();
            if (!n) return sfx.play('deny'), medal(need ? L('NOT ENOUGH GOLD', 'NO HAY ORO SUFICIENTE') : L('ALL TURRETS ARE FULL', 'TODAS LAS TORRETAS ESTÁN LLENAS'));
            sfx.play('coin');
            setTimeout(() => sfx.play('reloaded'), 160);
            medal(`${L('TURRETS RELOADED', 'TORRETAS RECARGADAS')}: ${n}`, 'reward');
            updateCounts();
            refreshSigns();
            refreshPanel();
            toggleFieldsPop(true);
        });
        r.id = 'pop-reload-all';
        r.title = L('RELOAD ALL TURRETS', 'RECARGAR TODAS LAS TORRETAS');
        r.innerHTML = `${ico('turret')}<span class="sr">${r.title}</span>${cost ? `<b class="reload-cost">${ico('gold')}${cost}</b>` : ''}`;
        r.disabled = !need;
        fieldsPop.appendChild(r);
    }
}
// Tocar fuera lo cierra
addEventListener('pointerdown', (e) => {
    if (!fieldsPop.classList.contains('hidden') && !e.target.closest('#dock')) toggleFieldsPop(false);
}, true);
function refreshDock() {
    for (const d of DOCK) {
        d.el.classList.toggle('hidden', !d.show());
        d.el.classList.toggle('alert', !!d.alert());
    }
    // (el de los campos: con una torreta sin munición, su aviso rojo de torreta, que manda)
    const fEl = DOCK.find((d) => d.id === 'fields').el, empty = FARM.fields.some((f) => state.fields[f.id].unlocked && state.turretEmpty(f.id));
    let ft = fEl.querySelector('.pop-turret');
    if (empty && !ft) fEl.insertAdjacentHTML('beforeend', `<i class="pop-turret ico turret-ico"></i>`);
    else if (!empty && ft) ft.remove();
    fEl.classList.toggle('turret-empty', empty);
    // (el de los mercaderes: cuántos hay ahora en el pueblo)
    const mEl = DOCK.find((d) => d.id === 'merchant').el, n = farm.village.visitors.filter((v) => v.open).length;
    let c = mEl.querySelector('.dock-count');
    if (!c) mEl.appendChild((c = Object.assign(document.createElement('b'), { className: 'dock-count' })));
    c.textContent = n;
    c.classList.toggle('hidden', !n);
}
function refreshMerchantSign() {
    // El cartel del pueblo: cuántos están (o cuándo vuelve el primero) y la flecha si hay algo que entregar
    const here = MERCHANTS.filter((d) => farm.village.byId[d.id].open);
    // (y, debajo, el nivel del pueblo)
    const lv = state.villageLevel, html = `${ico('market')}<span>${VILLAGE_LEVELS[lv].name} · ${lv}</span><i class="sign-up"></i>`;
    if (merchantSign.innerHTML !== html) merchantSign.innerHTML = html;
    merchantSign.classList.toggle('away', !here.length);
    merchantSign.classList.toggle('can-up', MERCHANTS.some((d) => merchantCan(d.id)));
}
function refreshUfoSign() {
    ufoSign.classList.toggle('met', state.ufo.met);
    ufoSign.innerHTML = state.ufo.met ? ico('merchant') : '<span>!</span>';
}
refreshUfoSign();
houseSign.id = 'sign-house';
// Cartel del pozo de los deseos (con la flecha si llega el oro para una moneda)
const wellSign = uiButton('field-sign well-sign hidden', () => openWell());
wellSign.id = 'sign-well';
// Cartel del campo de tiro de pruebas (en el recinto del granero)
const rangeSign = uiButton('field-sign range-sign hidden', () => goRange());
rangeSign.id = 'sign-range';

// ¿Hay algo de la armería que ya se puede comprar? (flecha verde en su cartel y aviso en el dock)
// (ya no se compra nada con oro: lo nuevo sale del pozo de los deseos)
function armoryNews() {
    return false;
}
// Los carteles del granero (armamento) y de la casa
function refreshArmory() {
    const hl = state.house.level, hmax = FARM.house.levels.length - 1;
    const hp = Array.from({ length: hmax }, (_, i) => `<i class="pip${i < hl ? ' on' : ''}"></i>`).join('');
    // (bloqueada, como un terreno: su candado, hasta que la abre el trigo mágico)
    const hopen = state.open('house');
    const hhtml = hopen ? `${ico('home')}<span>${L('FARMHOUSE', 'CASA')}</span><span class="pips">${hp}</span><i class="sign-up"></i>` : `${ico('lock')}<span>${L('LOCKED', 'BLOQUEADO')}</span>`;
    if (houseSign.innerHTML !== hhtml) houseSign.innerHTML = hhtml;
    houseSign.classList.toggle('locked', !hopen);
    houseSign.classList.toggle('can-up', state.canUpgradeHouse);
    const html = !state.open('barn') ? `${ico('barrel')}<span>${L('UNLOCK BARN!', '¡DESBLOQUEAR GRANERO!')}</span>`
        : `${ico('ks-grenade')}<span>${L('ARMORY', 'ARMAMENTO')}</span><i class="sign-up"></i>`;
    if (armory.innerHTML !== html) armory.innerHTML = html;
    armory.classList.toggle('can-unlock', !state.open('barn'));
    armory.classList.toggle('can-up', armoryNews());
}

for (const def of FARM.fields) {
    const id = def.id;
    signs[id] = uiButton('field-sign hidden', () => (state.canUnlock(id) ? startUnlock(id) : select({ field: id })));
    signs[id].id = `sign-${id}`;
}

function refreshSigns() {
    refreshDock();
    for (const def of FARM.fields) {
        const id = def.id, el = signs[id], f = state.fields[id];
        const can = state.canUnlock(id);
        // Parcela sin comprar: EN VENTA con su precio en oro (cuando la progresión las abre; antes,
        // con su candado como cualquier terreno)
        const land = state.landOf(id), forSale = !!land && !state.lands[land.id] && state.open('lands');
        el.classList.toggle('locked', !f.unlocked && !can && !forSale);
        el.classList.toggle('can-unlock', can);
        el.classList.toggle('for-sale', forSale);
        el.classList.toggle('can-up', state.canUpgrade(id) || state.canBuyTurrets(id) || (state.turretEmpty(id) && state.canReloadTurret(id)) || (forSale && state.canBuyLand(land.id)));
        el.classList.toggle('turret-empty', state.turretEmpty(id));
        const html = f.unlocked
            ? `${ico(CROPS[def.crop].icon)}${f.turrets ? ico('turret') : ''}<span class="sign-level">${L('LV', 'NV')}.${f.level + 1}</span><span class="grow"><i></i></span><i class="sign-ready"></i><i class="sign-up"></i>`
            : forSale ? `${ico('gold')}<span>${state.landPrice(land.id)}</span><i class="sign-up"></i>`
            : can ? `${ico('barrel')}<span>${L('UNLOCK!', '¡DESBLOQUEAR!')}</span>` : `${ico('lock')}<span>${L('LOCKED', 'BLOQUEADO')}</span>`;
        if (el.innerHTML !== html) el.innerHTML = html;
        if (f.unlocked) el.style.setProperty('--sign', `#${def.levels[f.level].sign.toString(16).padStart(6, '0')}`);
        else el.style.removeProperty('--sign');
    }
}

// Coloca un cartel en pantalla (solo si se ha movido: escribir su estilo cada fotograma obliga al
// navegador a recolocar la página)
function placeAt(el, x, y) {
    x = Math.round(x);
    y = Math.round(y);
    if (el._x === x && el._y === y) return;
    el._x = x;
    el._y = y;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
}
const _b = new THREE.Vector3();
function placeBubbles() {
    const show = mode === 'farm' && farm.introT > 1.6;
    armory.classList.toggle('hidden', !show);
    houseSign.classList.toggle('hidden', !show || FARM.house.hidden); // (la casa, aparcada)
    const wellOn = show && state.open('barn');
    wellSign.classList.toggle('hidden', !wellOn);
    if (wellOn) {
        farm.world(135, 4.2, 15, _b).project(rig.camera);
        placeAt(wellSign, (_b.x * 0.5 + 0.5) * innerWidth, (-_b.y * 0.5 + 0.5) * innerHeight);
        const can = state.wishPool().length > 0 && state.items.gold >= state.wishCost(), html = `${ico('well')}<span>${L('WISHING WELL', 'POZO DE LOS DESEOS')}</span><i class="sign-up"></i>`;
        if (wellSign.innerHTML !== html) wellSign.innerHTML = html;
        wellSign.classList.toggle('can-up', false);
        farm.well.canWish = can; // (con oro para un deseo, el pozo brilla un poco)
    }
    rangeSign.classList.toggle('hidden', !wellOn);
    if (wellOn) {
        farm.world(24.5, 3.4, 13, _b).project(rig.camera);
        placeAt(rangeSign, (_b.x * 0.5 + 0.5) * innerWidth, (-_b.y * 0.5 + 0.5) * innerHeight);
        const html = `${ico('target')}<span>${L('TEST RANGE', 'CAMPO DE PRUEBAS')}</span>`;
        if (rangeSign.innerHTML !== html) rangeSign.innerHTML = html;
    }
    {
        const on = show && !merchantClock.locked;
        merchantSign.classList.toggle('hidden', !on);
        if (on) {
            const w = vWorld(VILLAGE.cx, VILLAGE.cz, 4.2);
            _b.set(w.x, w.y, w.z).project(rig.camera);
            placeAt(merchantSign, (_b.x * 0.5 + 0.5) * innerWidth, (-_b.y * 0.5 + 0.5) * innerHeight);
        }
    }
    const ufoOn = show && !FARM.house.hidden && state.open('shop') && state.houseMaxed && !cine; // (la tienda, con la casa al máximo)
    ufoSign.classList.toggle('hidden', !ufoOn);
    if (ufoOn) {
        const h = farm.byId.house;
        farm.world(h.def.x + 2.4, h.top + 0.8, h.def.z - 2.4, _b).project(rig.camera);
        placeAt(ufoSign, (_b.x * 0.5 + 0.5) * innerWidth, (-_b.y * 0.5 + 0.5) * innerHeight);
    }
    if (show) {
        const house = farm.byId.house;
        farm.world(house.def.x, (house.level ? house.top : 1.8) - 1.2, house.def.z, _b).project(rig.camera);
        placeAt(houseSign, (_b.x * 0.5 + 0.5) * innerWidth, (-_b.y * 0.5 + 0.5) * innerHeight);
        const barn = farm.byId.barn;
        // (el cartel ya sube un poco por su cuenta: con esto queda justo sobre el tejado)
        farm.world(barn.def.x, barn.top - 1.4, barn.def.z, _b).project(rig.camera);
        placeAt(armory, (_b.x * 0.5 + 0.5) * innerWidth, (-_b.y * 0.5 + 0.5) * innerHeight);
    }
    for (const def of FARM.fields) {
        // Un solo medallón por cultivo: creciendo (barrita que se llena) o listo (amarillo con
        // su «!»); al tocarlo, la ficha de abajo con RECOGER y lo que le falta
        const id = def.id, sign = signs[id], f = state.fields[id];
        const ready = f.unlocked && state.isReady(id);
        if (show && ready && !wasReady[id]) sfx.play('itemSpawn');
        wasReady[id] = show && ready;
        sign.classList.toggle('ready', ready);
        sign.classList.toggle('hidden', !show);
        if (show && f.unlocked) {
            const bar = sign._bar && sign._bar.isConnected ? sign._bar : (sign._bar = sign.querySelector('.grow > i')); // (si se rehízo el cartel, se busca otra vez)
            const w = `${ready ? 100 : Math.round(state.progress(id) * 10) * 10}%`;
            if (bar && bar.style.width !== w) bar.style.width = w;
        }
        if (!show) continue;
        farm.fieldTop(id, _b).project(rig.camera);
        placeAt(sign, (_b.x * 0.5 + 0.5) * innerWidth, (-_b.y * 0.5 + 0.5) * innerHeight);
    }
    // Las islas flotantes (abiertas): su nombre; tocarlo, bajar a ella
    const isl = show && wildsWorld && wilds.root.visible && wilds.revealed;
    for (const S of ISLAND_SIGNS) {
        if (S.sign.classList.contains('reveal')) continue; // (en la revelación los lleva ella)
        S.sign.classList.toggle('hidden', !isl);
        if (!isl) continue;
        islandSign(S);
        _b.set(S.x, S.y, S.z).project(rig.camera);
        placeAt(S.sign, (_b.x * 0.5 + 0.5) * innerWidth, (-_b.y * 0.5 + 0.5) * innerHeight);
    }
    // Las parcelas que aún no tienen cultivo: su candado en el centro
    for (const l of SOON_LANDS) {
        l.sign.classList.toggle('hidden', !show);
        if (!show) continue;
        farm.world((l.rect[0] + l.rect[2]) / 2, 2.2, (l.rect[1] + l.rect[3]) / 2, _b).project(rig.camera);
        placeAt(l.sign, (_b.x * 0.5 + 0.5) * innerWidth, (-_b.y * 0.5 + 0.5) * innerHeight);
    }
}
// Las parcelas de PRONTO (sin cultivo aún): bloqueadas, con su candado como un terreno; tocarlas
// lo dice
const SOON_LANDS = FARM.lands.filter((l) => l.soon).map((l) => {
    const sign = uiButton('field-sign locked hidden', () => {
        if (l.id === 'se' && state.ducks.open) return enterDucks(); // (el prado de los patos)
        sfx.play('deny');
        medal(L('LOCKED: COMING SOON', 'BLOQUEADA: PRÓXIMAMENTE'));
    });
    sign.id = `sign-land-${l.id}`;
    sign.innerHTML = `${ico('lock')}<span>${L('LOCKED', 'BLOQUEADO')}</span>`;
    return { ...l, sign };
});

// ---------- El final secreto: los patos ----------
// Con el pueblo al 100 %, al cerrar el menú de los mercaderes: la cámara va despacio al lago y lo
// recorre; los patos salen volando hacia la margen este (la parcela de PRONTO), uno con una bomba
// gigante colgando; dan vueltas sobre ella, el pato suelta la bomba (la cámara, incrédula, se
// acerca y se aleja), explota en forma de seta y, cuando se va el humo, queda un prado idílico.
// Los patos se posan y el candado de la parcela pasa a ser una interrogación. Al tocarla, el ente
// blanco y brillante del principio baja del cielo al prado y la cámara se pone en sus ojos: en
// primera persona se cazan patos con el lazo (100 distintos, de raro a mítico, que salen de
// sus escondites y vuelven a ellos); el primero que se atrapa obliga a aprender a volar; con
// cualquiera, MONTAR: se vuela (y se anda) por todo el valle, y los aros de salida (uno por
// circuito, de su color) empiezan los circuitos de aros (10 por el valle y 4 entre las islas).
const pond = new DuckPond(INK);
// Las Tierras Salvajes: las islas flotantes de alrededor del valle (se abren con el prado de los patos)
const wilds = new Wilds(farmScene);
function showWilds(on) {
    wilds.show(on);
    floatWorld(on ? 1 : 0);
    if (on && state.ducks.open) openWildsWorld();
}
// Todo flota (k de 0 a 1): el mar de nubes baja de ras del valle a SEA_Y y la orla de nubes del
// valle se hunde con él (y, abajo del todo, se quita): el valle, una isla más
function floatWorld(k) {
    if (!farm.sea) return;
    farm.sea.position.y = -0.31 + (SEA_Y + 0.31) * k;
    farm.setEdgeClouds(k < 1);
    if (k > 0) for (const m of farm.findEdgeClouds()) m.position.y = (SEA_Y + 0.31) * k * 0.6;
    else farm.setFirstPerson(!!farm.fp); // (en su sitio: el de siempre, o hundidas en primera persona)
}
// Las islas, abiertas de verdad: los patos de cada bioma salen en los escondites de su isla (y los
// del prado ya no son de ninguna especie); se anda por ellas a pie y en pato, y se vuela de una a
// otra (entre islas, el pato roza el mar de nubes sin posarse)
const RIDE_VALLEY = { ...RIDE_WORLD }, PW_VALLEY = { ...PW };
const DUCK_B = WILD_BIOMES.map((I) => BIOMES.findIndex((b) => b.id === I.duck));
let wildsWorld = false;
function openWildsWorld() {
    if (wildsWorld) return;
    wildsWorld = true;
    wilds.show(true);
    pond.addWildSpots(wilds.props.spots.map((s) => ({ ...s, duckB: DUCK_B[s.b] })));
    const ground = (x, z) => wildGround(x, z) ?? groundAt(x, z), walk = (x, z) => inPond(x, z) || wildLand(x, z);
    // (a pie también se anda por todo el valle, la isla central, menos el agua; los patos salvajes, no)
    const walkFoot = (x, z) => walk(x, z) || (regionAt(x, z) !== OUT && !isWater(x, z));
    Object.assign(RIDE_WORLD, { ground, walk: walkFoot, roam: (x, z) => regionAt(x, z) !== OUT || wildLand(x, z), bound: { u0: -175, u1: 370, v0: -185, v1: 345 } });
    // (la vida del valle, también por las islas y a su altura)
    ambient.ground = ground;
    ambient.land = (x, z) => (regionAt(x, z) !== OUT && !isWater(x, z)) || wildLand(x, z);
    Object.assign(PW, { ground, walk, biome: (x, z) => {
        // (los de la isla en la que se está; desde el valle, los de la más cercana)
        let i = wildAt(x, z);
        if (i < 0) i = WILD_BIOMES.map((I) => [I.i, Math.hypot(...FARM.valley.toXZ(I.at[0], I.at[1]).map((c, j) => c - (j ? z : x)))]).sort((a, b) => a[1] - b[1])[0][0];
        return DUCK_B[i];
    } });
}
function closeWildsWorld() {
    wildsWorld = false;
    ambient.ground = groundAt;
    ambient.land = (x, z) => regionAt(x, z) !== OUT && !isWater(x, z);
    Object.assign(RIDE_WORLD, RIDE_VALLEY);
    Object.assign(PW, PW_VALLEY);
}
farmScene.add(pond.root);
const ride = new DuckRide(pond);
const lakeFlock = () => farm.life.ducks.slice(1); // (el del lacito se queda en el lago)
const SE_LAND = SOON_LANDS.find((l) => l.id === 'se');
// Los carteles de las islas flotantes (en el mapa, con las islas abiertas): su nombre; al tocarlo,
// el ente baja a ella
const DUCK_B_OF = (I) => BIOMES.findIndex((b) => b.id === I.duck);
// (su texto: cuántas especies de su bioma se tienen y su nombre)
// y, si en ella ha salido un legendario o un mítico, el aviso (el cartel bota, de su color)
function islandSign(S) {
    let rare = -1;
    for (const w of pond.ducks) if (w.def.tier >= 2 && w.def.tier > rare && wildAt(w.x, w.z) === S.I.i) rare = w.def.tier;
    const mine = DUCKS.filter((d) => d.biome === S.b), tag = rare === 3 ? L(' · MYTHIC!', ' · ¡MÍTICO!') : rare === 2 ? L(' · LEGENDARY!', ' · ¡LEGENDARIO!') : '';
    const html = `<span class="q">${mine.filter((d) => state.ducks.caught[d.id]).length}/${mine.length}</span><span>${S.I.name}${tag}</span>`;
    if (S.html !== html) S.sign.innerHTML = S.html = html;
    S.sign.classList.toggle('rare', rare === 2);
    S.sign.classList.toggle('mythic', rare === 3);
}
const ISLAND_SIGNS = WILD_BIOMES.map((I) => {
    const [x, z] = FARM.valley.toXZ(I.at[0], I.at[1]);
    const sign = uiButton('field-sign secret island hidden', () => {
        const p = wilds.landing(I.i);
        enterDucks({ x: p.x, z: p.z, look: { x, z } });
    });
    sign.id = `sign-island-${I.id}`;
    return { I, sign, x, y: I.E + 16, z, b: DUCK_B_OF(I) };
});
const villageFull = () => ALL_DECOR.every((d) => state.village.includes(d.id));
const caughtN = () => Object.keys(state.ducks.caught).length;
const ease = (k) => k * k * (3 - 2 * k);
// Las partículas de los patos al salir de un escondite o esconderse (hojas, polvo, salpicón...)
const SPOT_FX = { bush: [0x3d8a34, 0x6cc04a, 0xe8402e], tree: [0x4fae4a, 0xff9ac0, 0xffffff], cave: [0x9a948a, 0xd9c8a8], pond: [0xffffff, 0x9fdcff, 0x4aa8e0], puff: [0xffffff, 0xf6f3ea] };
pond.onFx = (kind, x, y, z) => farmParticles.burst(x, y, z, 12, SPOT_FX[kind] || SPOT_FX.puff, { speed: 2, up: 2.4, size: 0.12, ttl: 0.5 });
// Los circuitos se abren en orden: cada uno, al acabar el anterior
// (los de las islas, además, solo con las Tierras Salvajes abiertas)
const circuitOpen = (i) => (i === 0 || !!state.ducks.best[CIRCUITS[i - 1].id]) && (!CIRCUITS[i].wild || !!state.ducks.wilds);
pond.unlocked = circuitOpen;
// Al salir un pato: más fácil una especie que aún no se tiene, y la suerte garantizada
pond.has = (id) => !!state.ducks.caught[id];
// (los destellos de los patos raros: estrellitas que suben despacio)
pond.onSparkle = (x, y, z, c) => farmParticles.spawn(x, y, z, 0, 0.5, 0, 0.12, 0.6, c, 0, SHAPE.star);
pond.force = () => (state.ducks.dryM >= PITY.mythic ? 3 : state.ducks.dryL >= PITY.legendary ? 2 : null);
// Un legendario o un mítico en el prado: se avisa (si se está en él)
pond.onRare = (w) => {
    if (!ride.mode) return;
    medal(w.def.tier === 3 ? L('A MYTHIC DUCK APPEARED! FOLLOW ITS LIGHT', '¡HA SALIDO UN PATO MÍTICO! SIGUE SU LUZ') : L('A LEGENDARY DUCK APPEARED! FOLLOW ITS LIGHT', '¡HA SALIDO UN PATO LEGENDARIO! SIGUE SU LUZ'), 'reward');
    sfx.play('secret');
};
// El estanque de exhibición: los elegidos en la colección o, si no hay, las últimas especies atrapadas
const showDucks = () => {
    const D = state.ducks;
    return (D.fav.length ? D.fav : D.recent).map((id) => DUCK_BY_ID[id]).filter(Boolean);
};
pond.onOpen = () => pond.setShow(showDucks());
// El fantasma de cada circuito: su mejor vuelta
ride.ghostFor = (i) => {
    const g = state.ducks.ghosts[CIRCUITS[i].id];
    return g && DUCK_BY_ID[g.d] ? { def: DUCK_BY_ID[g.d], p: g.p, hz: GHOST_HZ } : null;
};
// El prado ya limpio (el suelo verde, sin lo abandonado, con su decorado) y su cartel
function cleanPond() {
    farm.setLush(lushColor);
    pond.buildMeadow();
    farm.ownLand('se', false); // (sin sombra)
    farm.landPosts.se.root.visible = false; // (sin poste: lo dice el cartel)
}
function showPondSign(pop) {
    SE_LAND.sign.className = `field-sign secret${pop ? ' pop' : ''}${SE_LAND.sign.classList.contains('hidden') ? ' hidden' : ''}`;
    SE_LAND.sign.innerHTML = `<span class="q">?</span><span>${L('DUCK MEADOW', 'PRADO DE LOS PATOS')}</span>`;
}
if (state.ducks.open) {
    cleanPond();
    pond.setOpen(true, lakeFlock());
    showPondSign(false);
    if (state.ducks.wilds) showWilds(true);
}

// ---------- La cinemática del prado ----------
let duckCine = null;
function maybeDuckSecret() {
    if (state.ducks.open || duckCine || townCine || mode !== 'farm' || !villageFull()) return;
    select(null);
    closeSheets();
    document.body.classList.add('cine');
    drag = pan = null;
    const ps = lakeFlock().map((d) => d.g.position);
    const c = ps.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(ps.length);
    duckCine = { t: 0, done: new Set(), lake: c, cam: null };
}
// Una toma suave: de donde mira la cámara a (x, z, y) con zoom, en len s (con su curva)
function camTo(c, x, z, y, zoom, len) {
    c.cam = { from: { x: rig.fx, z: rig.fz, y: rig.fy, zoom: rig.zoomTarget }, to: { x, z, y, zoom }, t: 0, len };
}
function camStep(c, k) {
    const m = c.cam;
    if (!m) return;
    m.t += k;
    const e = ease(Math.min(1, m.t / m.len)), f = m.from, to = m.to;
    rigFocus(f.x + (to.x - f.x) * e, f.z + (to.z - f.z) * e, f.y + (to.y - f.y) * e);
    rig.zoomTarget = f.zoom + (to.zoom - f.zoom) * e;
    if (m.t >= m.len) c.cam = null;
}
function updateDuckCine(dt) {
    const c = duckCine;
    if (!c) return;
    const k = dt * CINE_SPEED;
    c.t += k;
    const at = (time, key) => time !== undefined && c.t >= time && !c.done.has(key) && c.done.add(key);
    const gy = groundAt(POND_AT.x, POND_AT.z), L0 = c.lake;
    // El lago: la cámara llega despacio a un lado y lo recorre hasta el otro
    if (at(0, 'lake')) camTo(c, L0.x - 16, L0.z + 8, L0.y, 1.5, 2.8);
    if (at(2.8, 'pan')) camTo(c, L0.x + 14, L0.z - 6, L0.y, 1.4, 2.6);
    // Los patos levantan el vuelo (uno con la bomba) y la cámara los sigue
    if (at(5.2, 'fly')) {
        pond.takeOff(lakeFlock(), { x: POND_AT.x, y: gy + 17, z: POND_AT.z });
        sfx.quack();
        stage(L('THE DUCKS!', '¡LOS PATOS!'), L('...IS THAT A BOMB?', '...¿ESO ES UNA BOMBA?'), true);
    }
    const f = pond.flight && pond.updateFlight(k, time, 5);
    if (f && !c.done.has('over')) {
        rigFocus(rig.fx + (f.center.x - rig.fx) * Math.min(1, k * 3), rig.fz + (f.center.z - rig.fz) * Math.min(1, k * 3), Math.max(0, f.center.y - 8));
        rig.zoomTarget = 2.2;
    }
    // Sobre el prado: la cámara se abre a toda la zona
    if (f && f.circling && at(c.t, 'over')) {
        c.overT = c.t;
        camTo(c, POND_AT.x, POND_AT.z, gy, 2.8, 1.8);
    }
    // El pato suelta la bomba; la cámara no se lo cree (se acerca, se aleja, se acerca)
    if (at(c.overT + 2.2, 'drop')) {
        pond.dropBomb();
        sfx.play('nukeFall');
        c.dropT = c.t;
    }
    if (at(c.dropT + 0.1, 'z1')) rig.zoomTarget = 1.2;
    if (at(c.dropT + 0.5, 'z2')) rig.zoomTarget = 3;
    if (at(c.dropT + 0.9, 'z3')) rig.zoomTarget = 1.6;
    // ¡Bum! Un destello blanco (tapado por él, el prado se limpia), la seta y la onda; la cámara
    // se echa atrás y baja para verla de perfil
    if (f && f.boom) {
        c.boomT = c.t;
        cleanPond();
        pond.boom(f.boom);
        renderer.flash(0xffffff, 1.4);
        rig.shake(1);
        sfx.play('nuke');
        camTo(c, f.boom.x, f.boom.z, f.boom.y + 9, 3.4, 1.2);
        rig.pitchTarget = 20;
        farmParticles.burst(f.boom.x, f.boom.y + 1, f.boom.z, 80, [0xfff6b0, 0xff8a2e, 0x6a5a50, 0x2e2a30], { speed: 12, up: 9, size: 0.3, ttl: 1.6 });
    }
    pond.updateCloud(k);
    // Se va el humo: el prado idílico; la cámara vuelve arriba y los patos bajan a él
    if (at(c.boomT + 4.6, 'up')) {
        rig.pitchTarget = null;
        camTo(c, POND_AT.x, POND_AT.z, gy, 2.6, 2);
    }
    if (at(c.boomT + 5.6, 'down')) pond.landFlock();
    if (f && f.landed && at(c.t, 'landed')) {
        pond.land();
        c.landT = c.t;
        for (const w of pond.flock) farmParticles.burst(w.x, w.y + 0.2, w.z, 10, [0xffffff, 0x9fdcff], { speed: 1.6, up: 1.4, size: 0.12, ttl: 0.5 });
        sfx.quack();
    }
    // El candado pasa a ser la interrogación (y salen los primeros patos de sus escondites)
    if (at(c.landT + 0.6, 'sign')) {
        pond.setOpen(true);
        showPondSign(true);
        sfx.play('secret');
        stage('?', L('THE DUCK MEADOW', 'EL PRADO DE LOS PATOS'));
    }
    if (at(c.landT + 4, 'end')) {
        duckCine = null;
        state.ducks.open = true;
        state.save();
        startWildsCine(); // (y sin soltar la cinemática: se abren las Tierras Salvajes)
    }
    camStep(c, k);
}

// ---------- Las Tierras Salvajes: la revelación (solo la primera vez) ----------
// Sin interfaz, la cámara se aleja hasta verlo todo, girando despacio, mientras el mar de nubes baja
// (el valle queda flotando) y todo retumba cada vez más. De un manto de nubes suben, una tras otra
// y del fondo hacia delante, las 8 islas: cada una levanta nubes al salir y, al llegar, da un golpe
// (temblor, onda, estallido de los colores de su bioma) y aparece su cartel, con una nota más
// aguda cada vez. Al final, destello, el título y fuegos sobre las islas; los patos salen volando
// de la caseta, cada uno a su isla, con su estela, y la cámara vuelve al prado
let wildsCine = null;
const RISE_ORDER = ['glacier', 'shrooms', 'peaks', 'jungle', 'volcano', 'swamp', 'desert', 'coast'];
const RISE_GAP = 0.62; // (s entre isla e isla)
const ISLAND_FX = {
    glacier: [0xffffff, 0xcfeaf8, 0x9fd4ff], peaks: [0xc87a4a, 0xd89a5a, 0xf2f5fa], volcano: [0xff7a2e, 0xffd23f, 0x3a3034],
    desert: [0xe8c47e, 0xc0643a, 0xffd23f], coast: [0x2ec4d0, 0xf4e2b0, 0xffffff], swamp: [0x4a7a5a, 0x9aff7a, 0x6a8a3a],
    jungle: [0x2e8a3a, 0x7dff4a, 0xffd23f], shrooms: [0xe8402e, 0x9a5ae8, 0xffd23f],
};
const waves = new Shockwaves(farmScene, 10);
// Todo el mundo (el valle y las islas), encuadrado: centro y zoom
function allView() {
    const W = WORLD_UV, V = FARM.valley, [x, z] = V.toXZ((W.u0 + W.u1) / 2, (W.v0 + W.v1) / 2 + 6);
    return { x, z, zoom: Math.max((W.u1 - W.u0) / (rig.halfWidth * 2), (W.v1 - W.v0 + 40) / (rig.halfDepth * 2)) * 1.28 };
}
function startWildsCine() {
    select(null);
    closeSheets();
    document.body.classList.add('cine', 'wilds-cine');
    drag = pan = null;
    wilds.startReveal();
    floatWorld(0);
    wilds.onLand = (i) => islandLands(i);
    wildsCine = { t: 0, done: new Set(), cam: null, ducks: [], n: 0, back: { x: rig.fx, z: rig.fz, y: rig.fy, zoom: rig.zoomTarget } };
}
// Una isla llega arriba: el golpe
function islandLands(i) {
    const c = wildsCine, I = WILD_BIOMES[i], [x, z] = FARM.valley.toXZ(I.at[0], I.at[1]);
    if (!c) return;
    const n = c.n++;
    rig.shake(0.32);
    waves.spawn(x, z, 0xffffff, I.R * 1.6, 0.9, I.E + 0.5);
    farmParticles.burst(x, I.E + 6, z, 70, ISLAND_FX[I.id], { speed: 20, up: 12, size: 0.7, ttl: 1.4, grav: 9 });
    farmParticles.burst(x, I.E - 4, z, 40, [0xffffff, 0xe6eef8], { speed: 26, up: 2, size: 1.4, ttl: 1.1, grav: 1 });
    sfx.play('pop', 0, { rate: 0.75 + n * 0.09, vary: 0 });
    sfx.play('drop', 0, { rate: 0.8 });
    const S = ISLAND_SIGNS[i];
    islandSign(S);
    S.sign.classList.remove('hidden');
    S.sign.classList.add('reveal', 'pop');
}
// Sin haberla visto (una partida de antes, con el prado ya abierto): en cuanto se pueda
function maybeWildsReveal() {
    if (!state.ducks.open || state.ducks.wilds || wildsCine || duckCine || townCine || mode !== 'farm' || inCine() || farm.introT < 2.6) return;
    startWildsCine();
}
function updateWildsCine(dt) {
    waves.update(dt);
    const c = wildsCine;
    if (!c) return;
    const k = dt * CINE_SPEED;
    c.t += k;
    const at = (time, key) => c.t >= time && !c.done.has(key) && c.done.add(key);
    const first = 4.4, last = first + (RISE_ORDER.length - 1) * RISE_GAP, done = last + 2;
    // Lejísimos: todo el mundo; la cámara gira despacio mientras suben las islas
    if (at(0, 'out')) {
        const v = allView();
        c.all = v;
        camTo(c, v.x, v.z, 0, v.zoom, 4.4);
        rig.pitchTarget = 56;
        sfx.play('whoosh', 0, { rate: 0.7 });
    }
    rig.yawTarget = M.yaw - 0.32 * Math.sin(Math.min(1, c.t / (done + 4)) * Math.PI);
    if (c.t < 4.2) floatWorld(ease(Math.min(1, Math.max(0, (c.t - 0.6) / 3)))); // (el mar de nubes baja: el valle queda flotando)
    // (retumba, cada vez más, hasta que sale la última)
    if (c.t > 1 && c.t < last + 1) rig.shake(dt * 0.5 * Math.min(1, c.t / first));
    if (at(2.4, 'rumble')) sfx.play('power', 0, { rate: 0.6 });
    if (at(3.6, 'rumble2')) sfx.play('nukeFall', 0, { rate: 0.5 });
    // Las islas, una a una: al salir, levantan nubes
    RISE_ORDER.forEach((id, j) => {
        if (!at(first + j * RISE_GAP, `up${j}`)) return;
        const I = WILD_BIOMES.find((b) => b.id === id), [x, z] = FARM.valley.toXZ(I.at[0], I.at[1]);
        wilds.raise(I.i);
        farmParticles.burst(x, 4, z, 50, [0xffffff, 0xe6eef8, 0xc4d2e6], { speed: 18, up: 14, size: 1.6, ttl: 1.3, grav: 3 });
        sfx.play('whoosh', 0, { rate: 1 + j * 0.06 });
    });
    wilds.stepRise(k);
    // (sus carteles, en su sitio mientras tanto)
    for (const S of ISLAND_SIGNS) {
        if (!S.sign.classList.contains('reveal')) continue;
        _b.set(S.x, S.y + wilds.isles[S.I.i].position.y, S.z).project(rig.camera);
        placeAt(S.sign, (_b.x * 0.5 + 0.5) * innerWidth, (-_b.y * 0.5 + 0.5) * innerHeight);
    }
    // ¡Todas! Destello, el título y fuegos sobre las islas
    if (at(done, 'risen')) {
        wilds.endReveal();
        openWildsWorld();
        renderer.flash(0xffffff, 0.9);
        rig.shake(0.8);
        sfx.play('achievement');
        stage(L('THE WILDS!', '¡LAS TIERRAS SALVAJES!'), L('8 FLOATING ISLANDS · THE DUCKS ARE MOVING IN', '8 ISLAS FLOTANTES · LOS PATOS SE MUDAN A ELLAS'), false, true);
    }
    WILD_BIOMES.forEach((I, j) => {
        if (!at(done + 0.3 + j * 0.22, `fw${j}`)) return;
        const [x, z] = FARM.valley.toXZ(I.at[0], I.at[1]);
        farmParticles.burst(x, I.E + 26, z, 80, RAINBOW, { speed: 16, up: 4, size: 0.8, ttl: 1.8, grav: 5 });
        if (j % 2 === 0) sfx.play('fwLaunch', 0, { rate: 0.8 + j * 0.05 });
    });
    // Los patos salen de la caseta, cada uno a una isla (por los escondites de la suya), con estela
    if (at(done + 1.2, 'ducks')) {
        const h = MEADOW.hut, y0 = groundAt(h.x, h.z) + 4, spots = wilds.props.spots;
        WILD_BIOMES.forEach((I) => {
            const B = I.duck ? BIOMES.find((b) => b.id === I.duck) : null, pool = B ? DUCKS.filter((d) => d.biome === B.i) : DUCKS, mine = spots.filter((s) => s.b === I.i);
            for (let n = 0; n < 4 && mine.length; n++) {
                const def = pool[(Math.random() * pool.length) | 0], s = mine[(Math.random() * mine.length) | 0], m = pond.model(def, 1.9 * Math.max(1.2, def.size));
                pond.root.add(m.g);
                c.ducks.push({ m, fx: ISLAND_FX[I.id], from: { x: h.x, y: y0, z: h.z }, to: { x: s.x, y: (s.top ?? s.y) + 0.5, z: s.z }, t: -n * 0.3 - Math.random() * 0.8, len: 3 + Math.random() });
            }
        });
        sfx.quack();
    }
    for (const d of c.ducks) {
        d.t += k;
        const f = Math.max(0, Math.min(1, d.t / d.len)), e = f * f * (3 - 2 * f), F = d.from, T = d.to;
        const x = F.x + (T.x - F.x) * e, z = F.z + (T.z - F.z) * e, y = F.y + (T.y - F.y) * e + Math.sin(f * Math.PI) * 34;
        d.m.g.visible = d.t > 0 && f < 1;
        d.m.g.position.set(x, y, z);
        d.m.g.rotation.set(0, Math.atan2(-(T.z - F.z), T.x - F.x), Math.sin(f * Math.PI * 2) * 0.3);
        pond.flap(d.m, 1, time);
        if (d.m.g.visible && Math.random() < 0.7) farmParticles.spawn(x, y, z, 0, -0.4, 0, 0.35, 0.6, d.fx[(Math.random() * 3) | 0], 0); // (la estela, del color de su isla)
        if (f >= 1 && !d.landed) {
            d.landed = true;
            farmParticles.burst(T.x, T.y, T.z, 14, d.fx, { speed: 3, up: 2.4, size: 0.3, ttl: 0.6 });
            if (Math.random() < 0.3) sfx.quack();
        }
    }
    // De vuelta al prado, con la interfaz
    if (at(done + 6.4, 'home')) {
        const b = c.back;
        camTo(c, b.x, b.z, b.y, b.zoom, 3);
        rig.pitchTarget = null;
        for (const S of ISLAND_SIGNS) S.sign.classList.remove('reveal', 'pop');
    }
    if (at(done + 9.6, 'end')) {
        for (const d of c.ducks) d.m.g.removeFromParent();
        document.body.classList.remove('cine', 'wilds-cine');
        rig.yawTarget = M.yaw;
        wilds.onLand = null;
        wildsCine = null;
        state.ducks.wilds = true;
        state.save();
    }
    camStep(c, k);
}

// ---------- En el prado: el lazo y los patos montados ----------
const duckMenuOpen = () => !$('duck-book').classList.contains('hidden') || !$('duck-times').classList.contains('hidden');
const NO_KEYS = new Set();
const HINT_LASSO = () => L('CLICK: THROW THE LASSO · WASD: WALK · E: DUCKS · T: CIRCUITS', 'CLIC: LANZAR EL LAZO · WASD: ANDAR · E: PATOS · T: CIRCUITOS');
const HINT_RIDE = () => L('SPACE: TAKE OFF / CLIMB · SHIFT: DESCEND · W: FASTER · Q: DISMOUNT · FLY THROUGH A GLOWING RING!', 'ESPACIO: DESPEGAR / SUBIR · MAYÚS: BAJAR · W: MÁS RÁPIDO · Q: BAJARSE · ¡CRUZA UN ARO BRILLANTE!');
// La entrada: el ente brillante baja del cielo al prado, la cámara gira a su alrededor y acaba en
// sus ojos (y entonces se juega en primera persona)
let entryCine = null;
const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
// to: dónde bajar (una isla, tocada en el mapa: { x, z, look }); si no, el prado
function enterDucks(to = null) {
    if (!state.ducks.open || ride.mode || entryCine || mode !== 'farm' || inCine()) return;
    select(null);
    closeSheets();
    document.body.classList.add('cine');
    drag = pan = null;
    const at = to || MEADOW.entry, P = to ? to.look : MEADOW.ponds[0] || POND_AT; // (mirando al estanque grande, o al centro de la isla)
    const e = entityModel(), g0 = RIDE_WORLD.ground(at.x, at.z), yaw = Math.atan2(at.x - P.x, at.z - P.z);
    // (bajando con los brazos abiertos)
    e.arms.forEach((a, i) => a.rotation.set(-0.3, 0, (i ? 1 : -1) * 1.25));
    e.torso.rotation.x = 0.05;
    e.g.position.set(at.x, g0 + 26, at.z);
    e.g.rotation.y = yaw + Math.PI;
    farmScene.add(e.g);
    const c = rig.camera;
    c.fov = 70; c.near = 0.1;
    c.updateProjectionMatrix();
    entryCine = { t: 0, e, at, g0, yaw, done: new Set() };
    sfx.play('secret');
}
function updateEntryCine(dt) {
    const c = entryCine, cam = rig.camera;
    c.t += dt * CINE_SPEED;
    const T = 3.6, k = Math.min(1, c.t / T), down = 1 - (1 - k) ** 3, p = c.e.g.position;
    p.y = c.g0 + 26 * (1 - down) + (k < 1 ? Math.sin(c.t * 3) * 0.15 : 0);
    c.e.g.rotation.y = c.yaw + Math.PI + (1 - down) * 4; // (gira despacio al bajar)
    if (k < 1 && Math.random() < 0.6) farmParticles.spawn(p.x + (Math.random() - 0.5) * 1.2, p.y + 1 + Math.random(), p.z + (Math.random() - 0.5) * 1.2, 0, -0.6, 0, 0.12, 0.7, Math.random() < 0.5 ? 0xc4ecff : 0xffffff, 0);
    const at = (time, key) => c.t >= time && !c.done.has(key) && c.done.add(key);
    if (at(T, 'land')) {
        farmParticles.burst(p.x, p.y + 0.2, p.z, 40, [0xffffff, 0xc4ecff, 0xfff6b0], { speed: 4, up: 1.6, size: 0.14, ttl: 0.7 });
        sfx.play('drop');
        c.p0 = cam.position.clone();
        c.q0 = cam.quaternion.clone();
    }
    if (c.t < T) {
        // Girando a su alrededor, mirándolo
        const a = c.yaw + Math.PI + 1.1 - c.t * 0.35, r = 10 - down * 3;
        cam.position.set(p.x + Math.sin(a) * r, p.y + 2 + (1 - down) * 2, p.z + Math.cos(a) * r);
        cam.lookAt(p.x, p.y + 1.1, p.z);
    } else {
        // A sus ojos: la cámara se acerca y se gira hasta su mirada
        const m = ease(Math.min(1, (c.t - T) / 1.5));
        cam.position.lerpVectors(c.p0, new THREE.Vector3(p.x, c.g0 + 1.6, p.z), m);
        cam.quaternion.slerpQuaternions(c.q0, _q.setFromEuler(_e.set(-0.1, c.yaw, 0)), m);
        if (m > 0.3) c.e.g.visible = false; // (antes de meterse en él)
    }
    if (at(T + 1.6, 'end')) {
        c.e.g.removeFromParent();
        entryCine = null;
        document.body.classList.remove('cine');
        ride.startLasso(c.at);
        ride.yaw = c.yaw;
        ride.pitch = -0.1;
        setDuckView(true);
        duckHud(HINT_LASSO());
    }
}
function exitDucks() {
    if (!ride.mode || tut) return;
    const { x, z, y } = ride;
    ride.stop();
    setDuckView(false);
    rigFocus(x, z, y);
    rig.snap();
    sfx.play('close');
}
function setDuckView(on) {
    const c = rig.camera;
    c.fov = on ? 70 : M.fov;
    c.near = on ? 0.1 : 0.5;
    c.updateProjectionMatrix();
    farm.setFirstPerson(on);
    farmSky.root.visible = on;
    [farmScene.fog.near, farmScene.fog.far] = on ? FP_FOG : NO_FOG;
    document.body.classList.toggle('ducking', on);
    $('duck-ui').classList.toggle('hidden', !on);
    if (on) lockMouse();
    else if (locked()) document.exitPointerLock();
}
function duckHud(hint) {
    const ui = $('duck-ui');
    ui.classList.toggle('lasso', ride.mode === 'lasso');
    ui.classList.toggle('ride', ride.mode === 'ride');
    ui.classList.toggle('tut', !!tut);
    $('duck-count').innerHTML = `<span>${L('DUCKS', 'PATOS')} ${caughtN()}/${DUCKS.length}</span>`;
    if (hint !== undefined) $('duck-hint').textContent = hint;
    const r = ride.run, el = $('duck-run');
    el.classList.toggle('hidden', !r);
    if (!r) return;
    const left = RUN_IDLE - r.idle, c = CIRCUITS[r.i], par = pond.par[r.i], m = par.findIndex((p) => r.t <= p);
    el.style.setProperty('--run', hex(c.color));
    el.classList.toggle('warn', left < 5);
    // (y la mejor medalla que aún se puede sacar, con su tiempo)
    setHtml(el, `${c.name} · ${r.k}/${pond.active.rings.length} · ${r.t.toFixed(1)}s${left < 5 ? ` · ${Math.ceil(left)}!` : ''}${m >= 0 ? `<span class="duck-medal" style="--m:${RUN_MEDALS[m].color}">${RUN_MEDALS[m].name} ${fmtTime(par[m])}</span>` : ''}`);
}
// La diferencia con la mejor vuelta al pasar un aro (o al acabar): en verde si se va por delante
function showSplit(d) {
    const el = $('duck-split');
    el.textContent = `${d < 0 ? '-' : '+'}${Math.abs(d).toFixed(2)}`;
    el.className = `duck-split ${d < 0 ? 'ahead' : 'behind'}`;
    void el.offsetWidth; // (para que la animación empiece otra vez)
    el.classList.add('show');
}
// La flecha hacia el siguiente aro (o, sin circuito, hacia el aro de salida del circuito nuevo,
// el abierto que aún no se ha acabado) cuando queda fuera de la pantalla, con su distancia
const _arrow = new THREE.Vector3(), _ndc = new THREE.Vector3();
function duckArrow() {
    const el = $('duck-arrow'), r = ride.run;
    let to = null, color = 0xffffff;
    if (r && pond.active) { to = pond.active.rings[r.k]; color = CIRCUITS[r.i].color; }
    else if (ride.mode === 'ride' && !tut) {
        const i = CIRCUITS.findIndex((c, k) => circuitOpen(k) && !state.ducks.best[c.id]);
        if (i >= 0) { to = pond.starts[i].at; color = CIRCUITS[i].color; }
    }
    if (!to || duckMenuOpen()) return el.classList.add('hidden');
    const cam = rig.camera;
    cam.updateMatrixWorld();
    const p = _arrow.set(to.x, to.y, to.z).applyMatrix4(cam.matrixWorldInverse);
    const ndc = _ndc.set(to.x, to.y, to.z).project(cam);
    if (p.z < 0 && Math.abs(ndc.x) < 0.92 && Math.abs(ndc.y) < 0.88) return el.classList.add('hidden'); // (se ve: sin flecha)
    // (hacia dónde queda, visto desde la cámara; justo detrás, hacia abajo)
    const a = Math.hypot(p.x, p.y) < 0.001 ? -Math.PI / 2 : Math.atan2(p.y, p.x), W = innerWidth, H = innerHeight;
    el.classList.remove('hidden');
    el.style.setProperty('--run', hex(color));
    el.style.left = `${W / 2 + Math.cos(a) * (W / 2 - 46)}px`;
    el.style.top = `${H / 2 - Math.sin(a) * (H / 2 - 56)}px`;
    el.querySelector('i').style.transform = `rotate(${-a}rad)`;
    el.querySelector('b').textContent = `${Math.round(Math.hypot(to.x - ride.x, to.y - ride.y, to.z - ride.z))}m`;
}
function throwLasso() {
    if (ride.throw(rig.camera)) sfx.play('whoosh');
}
function mountDuck(id) {
    const def = DUCK_BY_ID[id];
    if (!def || !state.ducks.caught[id] || !ride.mode) return;
    closeDuckMenus();
    ride.startRide(def);
    duckHud(HINT_RIDE());
    stage(def.name, L('MOUNTED!', '¡MONTADO!'), true);
    sfx.quack();
    lockMouse();
}
function dismount() {
    if (ride.mode !== 'ride' || tut) return;
    ride.startLasso({ x: ride.x, z: ride.z }); // (a pie donde se baja; si no se puede andar ahí, al prado)
    duckHud(HINT_LASSO());
}
// El primer pato atrapado: a volar a la fuerza (despegar, volar un rato y aterrizar)
let tut = null; // { step: 'wait' | 'takeoff' | 'fly' | 'land', t, id }
const TUT_FLY = CONFIG.test ? 1 : 6;
function updateTut(dt) {
    if (!tut) return;
    tut.t += dt;
    if (tut.step === 'wait' && tut.t > 1.4 && !ride.lasso) {
        closeDuckMenus();
        tut.step = 'takeoff';
        mountDuck(tut.id);
        stage(L('TIME TO FLY!', '¡A VOLAR!'), L('YOUR FIRST DUCK', 'TU PRIMER PATO'));
        duckHud(L('PRESS SPACE TO TAKE OFF', 'PULSA ESPACIO PARA DESPEGAR'));
    }
    if (tut.step === 'fly' && tut.t > TUT_FLY) {
        tut.step = 'land';
        duckHud(L('NOW LAND: HOLD SHIFT TO GO DOWN TO THE GROUND', 'AHORA ATERRIZA: MANTÉN MAYÚS PARA BAJAR HASTA EL SUELO'));
        sfx.play('ui');
    }
}
function tutEvent(e) {
    if (!tut) return;
    if (e.type === 'takeoff' && tut.step === 'takeoff') {
        tut.step = 'fly';
        tut.t = 0;
        duckHud(L('MOUSE: LOOK AND STEER · W: FASTER · SPACE: CLIMB', 'RATÓN: MIRAR Y GIRAR · W: MÁS RÁPIDO · ESPACIO: SUBIR'));
    } else if (e.type === 'land' && tut.step === 'fly') {
        tut.step = 'takeoff';
        duckHud(L('PRESS SPACE TO TAKE OFF AGAIN', 'PULSA ESPACIO PARA DESPEGAR OTRA VEZ'));
    } else if (e.type === 'land' && tut.step === 'land') {
        tut = null;
        state.ducks.flown = true;
        state.save();
        stage(L('YOU CAN FLY!', '¡YA SABES VOLAR!'), L('LOOK FOR THE GLOWING RINGS', 'BUSCA LOS AROS BRILLANTES'));
        sfx.play('achievement');
        duckHud(HINT_RIDE());
    }
}
const fmtTime = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;
let wrongAt = 0;
// Presentación de un pato nuevo (o legendario o mítico, aunque se tenga): en el centro, con los rayos
// de su rareza, su dibujo grande saltando y su nombre (DEBUG > ARTE > PATOS POR RAREZA)
let revealT = 0;
function duckReveal(d, fresh) {
    if (!(Settings.art && Settings.artRarity)) return;
    const el = $('well-reveal');
    el.style.setProperty('--tier', d.rarity.color);
    el.innerHTML = `<div class="rays"></div><div class="duck-hero">${duckPic(d)}</div><b>${d.name}</b><em>${d.rarity.name}${fresh ? L(' · NEW!', ' · ¡NUEVO!') : ''}</em>`;
    el.className = 'well-reveal in duck-reveal';
    clearTimeout(revealT);
    revealT = setTimeout(() => {
        el.className = 'well-reveal out duck-reveal';
        revealT = setTimeout(() => (el.className = 'well-reveal hidden'), 300);
    }, d.tier >= 2 ? 2200 : 1500);
}
function duckEvents(evs) {
    for (const e of evs) {
        tutEvent(e);
        if (e.type === 'hit') sfx.play('boing');
        else if (e.type === 'miss') sfx.play('miss');
        else if (e.type === 'break') {
            sfx.play('boing');
            sfx.play('deny');
            medal(e.left > 1 ? L(`IT BROKE FREE! ${e.left} MORE LASSOS`, `¡SE HA SOLTADO! ${e.left} LAZOS MÁS`) : L('IT BROKE FREE! ONE MORE LASSO', '¡SE HA SOLTADO! UN LAZO MÁS'));
        } else if (e.type === 'catch') {
            const d = e.def, D = state.ducks, fresh = !D.caught[d.id];
            D.caught[d.id] = (D.caught[d.id] || 0) + 1;
            // (la suerte garantizada: lo que se lleva sin un legendario y sin un mítico)
            D.dryL = d.tier >= 2 ? 0 : D.dryL + 1;
            D.dryM = d.tier === 3 ? 0 : D.dryM + 1;
            D.recent = [d.id, ...D.recent.filter((id) => id !== d.id)].slice(0, 6);
            if (!D.fav.length) pond.setShow(showDucks());
            state.save();
            sfx.quack();
            sfx.play(d.rarity.sfx);
            medal(`${d.name} · ${d.rarity.name}${fresh ? L(' · NEW!', ' · ¡NUEVO!') : ''}`, 'reward');
            if (fresh || d.tier >= 2) duckReveal(d, fresh);
            if (fresh && caughtN() === DUCKS.length) stage(L(`ALL ${DUCKS.length} DUCKS!`, `¡LOS ${DUCKS.length} PATOS!`), L('THE GREATEST DUCK WRANGLER', 'EL MAYOR CAZADOR DE PATOS'));
            if (!state.ducks.flown && !tut) tut = { step: 'wait', t: 0, id: d.id };
        } else if (e.type === 'start') {
            const col = e.c.color;
            stage(e.c.name, L('GO!', '¡YA!'), true);
            sfx.play('go');
            sfx.play('boost');
            renderer.flash(col, 0.35);
            rig.shake(0.3);
            farmParticles.burst(e.at.x, e.at.y, e.at.z, 70, [col, 0xffffff, col], { speed: 9, up: 3, size: 0.2, ttl: 0.9 });
        } else if (e.type === 'ring') {
            const S = state.ducks.splits[e.c.id];
            if (S && S[e.k - 1] != null) showSplit(e.t - S[e.k - 1]);
            sfx.play('coin', 0, { rate: 1 + e.k * 0.07, vary: 0 });
            renderer.flash(e.c.color, 0.15);
            farmParticles.burst(e.at.x, e.at.y, e.at.z, 30, [e.c.color, 0xffffff], { speed: 6, up: 1.5, size: 0.16, ttl: 0.6 });
        } else if (e.type === 'finish') {
            const D = state.ducks, id = e.c.id, best = D.best[id], rec = !best || e.time < best, par = pond.par[e.c.i];
            const was = medalOf(best, par), got = medalOf(e.time, par);
            if (best) showSplit(e.time - best);
            if (rec) {
                D.best[id] = e.time;
                // (la vuelta del récord: el fantasma y sus tiempos por aro)
                if (e.duck && e.path) D.ghosts[id] = { d: e.duck, p: e.path };
                D.splits[id] = e.splits;
            }
            D.runs[id] = [e.time, ...(D.runs[id] || [])].slice(0, 5);
            D.tries[id] = (D.tries[id] || 0) + 1;
            state.save();
            const mName = got >= 0 ? ` · ${RUN_MEDALS[got].name}` : '';
            stage(fmtTime(e.time), (rec ? L('NEW RECORD!', '¡NUEVO RÉCORD!') : `${L('BEST', 'MEJOR')} ${fmtTime(best)}`) + mName);
            sfx.play('win');
            if (rec) sfx.play('achievement');
            if (got >= 0 && (was < 0 || got < was)) medal(L(`${RUN_MEDALS[got].name} MEDAL!`, `¡MEDALLA DE ${RUN_MEDALS[got].name}!`), 'reward');
            // (el primero acabado abre el siguiente)
            if (!best && CIRCUITS[e.c.i + 1] && circuitOpen(e.c.i + 1)) {
                medal(`${L('NEW CIRCUIT', 'NUEVO CIRCUITO')}: ${CIRCUITS[e.c.i + 1].name}`, 'reward');
                pond.showStarts();
            }
            renderer.flash(0xffffff, 0.4);
            for (let i = 0; i < 3; i++) farmParticles.burst(e.at.x, e.at.y + i, e.at.z, 50, [e.c.color, 0xffffff, 0xffd23f], { speed: 10, up: 5, size: 0.22, ttl: 1.2 });
        } else if (e.type === 'cancel') {
            medal(L('CIRCUIT CANCELLED: TOO LONG WITHOUT A RING', 'CIRCUITO CANCELADO: MUCHO RATO SIN PASAR UN ARO'));
            sfx.play('deny');
        } else if (e.type === 'wrong' && time - wrongAt > 2) {
            wrongAt = time;
            medal(L('WRONG WAY: ENTER FROM THE OTHER SIDE', 'AL REVÉS: ENTRA POR EL OTRO LADO'));
            sfx.play('deny');
        } else if (e.type === 'takeoff') sfx.play('whoosh');
        else if (e.type === 'land') sfx.play('drop');
    }
}
// La colección: los 100 (los que no se tienen, en gris), y el elegido arriba con MONTAR
let duckSel = null;
// (su dibujo: cuerpo, ala, cabeza, pico y, según la especie, cresta y penacho; los que no se tienen,
// en silueta)
// (con lo que distingue a su bioma: bufanda, cuernos, cresta de fuego, orejas, flor o flotador; y
// los míticos, su penacho)
const duckPic = (d) => `<span class="duck-pic" style="--b:${hex(d.body)};--h:${hex(d.head)};--k:${hex(d.beak)};--w:${hex(d.wing)};--a:${hex(d.acc)}"><i class="b"></i><i class="w"></i><i class="h"></i><i class="k"></i><i class="a ${BIOMES[d.biome].id}"></i>${d.glow ? '<i class="p"></i>' : ''}</span>`;
// Cómo vuela, en barras (contra el mejor de los 100 en cada cosa)
const STAT_MAX = { speed: Math.max(...DUCKS.map((d) => d.speed)), turn: Math.max(...DUCKS.map((d) => d.turn)), climb: Math.max(...DUCKS.map((d) => d.climb)) };
const duckStats = (d) => `<div class="duck-stats">${[['speed', L('SPEED', 'VELOCIDAD')], ['turn', L('TURN', 'GIRO')], ['climb', L('CLIMB', 'SUBIDA')]].map(([k, n]) => `<span>${n}</span><i style="--v:${Math.round((d[k] / STAT_MAX[k]) * 100)}%"></i>`).join('')}</div>`;
const FAV_N = 6;
function renderDuckBook() {
    const D = state.ducks, C = D.caught;
    $('duck-book-sum').textContent = `${caughtN()}/${DUCKS.length} · ${RARITY.map((r, t) => `${r.name} ${TIER_DUCKS[t].filter((d) => C[d.id]).length}/${TIER_DUCKS[t].length}`).join(' · ')}`;
    const d = DUCK_BY_ID[duckSel];
    let html;
    if (d && C[d.id]) {
        const fav = D.fav.includes(d.id);
        html = `${duckPic(d)}<div><b style="color:${d.rarity.color};text-shadow:1px 1px 0 #2a1a0e">${d.name}</b><br>${d.rarity.name} · ${BIOMES[d.biome].name} · ${sizeName(d.size)} · x${C[d.id]}${duckStats(d)}</div>`
            + `<div class="duck-acts"><button class="btn duck-fav${fav ? ' on' : ''}" id="duck-fav">${fav ? L('IN THE POND', 'EN EL ESTANQUE') : L('TO THE POND', 'AL ESTANQUE')}</button>`
            + (ride.mode ? `<button class="btn" id="duck-mount">${L('RIDE', 'MONTAR')}</button>` : '') + '</div>';
    } else if (d) {
        // (uno que falta: su especie, su rareza y lo raro que es que salga)
        const chance = (RARITY[d.tier].w / RARITY.reduce((a, r) => a + r.w, 0) / TIER_DUCKS[d.tier].length) * 100;
        html = `${duckPic(d)}<div><b>#${d.n + 1} · ???</b><br>${KIND_NAME(d)} · ${BIOMES[d.biome].name} · <span style="color:${d.rarity.color};text-shadow:1px 1px 0 #2a1a0e">${d.rarity.name}</span><br>${L('CHANCE PER DUCK', 'PROBABILIDAD POR PATO')} ~${chance < 0.1 ? chance.toFixed(2) : chance.toFixed(1)}%${d.rarity.hp > 1 ? `<br>${L(`NEEDS ${d.rarity.hp} LASSOS`, `HACEN FALTA ${d.rarity.hp} LAZOS`)}` : ''}</div>`;
    } else {
        // (la suerte garantizada: cuánto falta)
        html = `<div>${L('CATCH DUCKS WITH THE LASSO IN THE EAST MEADOW. PICK ONE TO RIDE IT.', 'ATRAPA PATOS CON EL LAZO EN EL PRADO DEL ESTE. ELIGE UNO PARA MONTARLO.')}<br>`
            + `${L('LEGENDARY GUARANTEED WITHIN', 'LEGENDARIO ASEGURADO EN')} ${Math.max(1, PITY.legendary - D.dryL)} · ${L('MYTHIC WITHIN', 'MÍTICO EN')} ${Math.max(1, PITY.mythic - D.dryM)}</div>`;
    }
    setHtml($('duck-detail'), html);
    setHtml($('duck-grid'), DUCKS.map((x) => `<button class="duck-cell${C[x.id] ? '' : ' none'}${x.id === duckSel ? ' on' : ''}${D.fav.includes(x.id) ? ' fav' : ''}" data-duck="${x.id}" style="--r:${x.rarity.color}"><em>${x.n + 1}</em>${duckPic(x)}${C[x.id] ? x.name : `???<br>${KIND_NAME(x)}`}</button>`).join(''));
}
function toggleFav(id) {
    const D = state.ducks;
    if (D.fav.includes(id)) D.fav = D.fav.filter((f) => f !== id);
    else if (D.fav.length >= FAV_N) { medal(L(`THE POND FITS ${FAV_N} DUCKS`, `EN EL ESTANQUE CABEN ${FAV_N} PATOS`)); return sfx.play('deny'); }
    else D.fav = [...D.fav, id];
    state.save();
    pond.setShow(showDucks());
    sfx.quack();
    renderDuckBook();
}
function renderDuckTimes() {
    const D = state.ducks;
    const got = RUN_MEDALS.map((m, k) => CIRCUITS.filter((c) => medalOf(D.best[c.id], pond.par[c.i]) === k).length);
    $('duck-times-sum').textContent = RUN_MEDALS.map((m, k) => `${m.name} ${got[k]}`).join(' · ');
    setHtml($('duck-times-list'), CIRCUITS.map((c) => {
        if (!circuitOpen(c.i)) return `<div class="duck-time locked"><b>${c.i + 1}. ???</b><span class="best">${ico('lock')}</span><small>${c.wild && !state.ducks.wilds ? L('BEYOND THE CLOUDS...', 'MÁS ALLÁ DE LAS NUBES...') : `${L('FINISH', 'ACABA')} ${CIRCUITS[c.i - 1].name} ${L('TO OPEN IT', 'PARA ABRIRLO')}`}</small></div>`;
        const best = D.best[c.id], m = medalOf(best, pond.par[c.i]);
        return `<div class="duck-time"${m >= 0 ? ` style="--m:${RUN_MEDALS[m].color}"` : ''}><b>${c.i + 1}. ${c.name}</b><span class="best">${m >= 0 ? `<i class="duck-medal-ico"></i>` : ''}${best ? fmtTime(best) : '--:--'}</span>`
            + `<span>${c.n} ${L('RINGS', 'AROS')} · ${L('RUNS', 'INTENTOS')} ${D.tries[c.id] || 0}${D.ghosts[c.id] ? ` · ${L('GHOST', 'FANTASMA')}` : ''}</span><span></span>`
            + `<span class="duck-pars">${RUN_MEDALS.map((x, k) => `<span class="duck-medal" style="--m:${x.color}">${x.name} ${fmtTime(pond.par[c.i][k])}</span>`).join(' ')}</span>`
            + `<small>${(D.runs[c.id] || []).length ? `${L('LAST', 'ÚLTIMOS')}: ${D.runs[c.id].map(fmtTime).join(' · ')}` : L('FLY THROUGH ITS GLOWING RING TO START', 'CRUZA SU ARO BRILLANTE PARA EMPEZAR')}</small></div>`;
    }).join(''));
}
function openDuckMenu(id) {
    if (tut) return sfx.play('deny');
    closeDuckMenus();
    if (locked()) document.exitPointerLock();
    keys.clear();
    if (id === 'duck-book') renderDuckBook(); else renderDuckTimes();
    $(id).classList.remove('hidden');
    sfx.play('open');
}
function closeDuckMenus() {
    $('duck-book').classList.add('hidden');
    $('duck-times').classList.add('hidden');
}
$('duck-grid').addEventListener('click', (e) => {
    const b = e.target.closest('[data-duck]');
    if (!b) return;
    duckSel = b.dataset.duck;
    if (state.ducks.caught[duckSel]) sfx.quack(); else sfx.play('ui');
    renderDuckBook();
});
$('duck-detail').addEventListener('click', (e) => {
    if (e.target.closest('#duck-mount')) mountDuck(duckSel);
    else if (e.target.closest('#duck-fav')) toggleFav(duckSel);
});

// Ficha del edificio o del campo tocado
// stay: sin mover la cámara (el clic derecho)
// Cerrar las hojas abiertas de la granja (mercader, pozo, tienda del ovni) al ir a otro sitio
// (menos keep: la que se va a abrir)
function closeSheets(keep = null) {
    let any = false;
    for (const id of ['merchant', 'well', 'ufo-shop']) {
        if (id === keep || $(id).classList.contains('hidden')) continue;
        $(id).classList.add('hidden');
        any = true;
    }
    if (any && !keep) rig.zoomTarget = 1;
}
function select(what, stay = false) {
    if (what) closeSheets();
    // El granero es el cuartel de las rachas de bajas: abre su menú (sin abrir, se abre)
    if (what && (what.structure === 'barn' || what.structure === 'silo' || what.structure === 'range') && !state.open('barn')) return openBarn();
    if (what && what.structure === 'range' && state.open('barn')) return goRange();
    if (what && what.structure === 'barn') {
        select(null);
        farm.byId.barn.select();
        if (!stay) rig.focus(farm.byId.barn.def.x, farm.byId.barn.def.z + 1);
        return openStreaks();
    }
    selected = what;
    const panel = $('panel');
    if (!what) {
        panel.classList.add('hidden');
        return;
    }
    sfx.play('ui');
    panel.classList.remove('hidden', 'in');
    void panel.offsetWidth;
    panel.classList.add('in');
    if (what.structure) {
        const m = farm.byId[what.structure];
        m.select();
        if (!stay) rig.focus(m.def.x, m.def.z + 1);
    } else if (!stay) {
        const f = farm.fields[what.field].rect;
        rig.focus(f.cx, f.cz + 1);
    }
    refreshPanel();
}

function refreshPanel() {
    $('panel-info').classList.add('hidden');
    if (!selected) return;
    const title = $('panel-title'), text = $('panel-text'), bar = $('panel-bar'), act = $('panel-action'), up = $('panel-upgrade');
    if (selected.structure === 'house') return refreshHousePanel(title, text, bar, act, up);
    if (selected.structure) {
        const m = farm.byId[selected.structure];
        title.textContent = m.def.name;
        text.textContent = INFO[selected.structure];
        bar.parentElement.classList.add('hidden');
        act.classList.add('hidden');
        up.classList.add('hidden');
        return;
    }
    const id = selected.field, def = FIELD_BY_ID[id], f = state.fields[id], crop = CROPS[def.crop];
    // Parcela en venta: qué hay dentro y el botón de comprarla con oro
    const land = state.landOf(id);
    if (!f.unlocked && land && !state.lands[land.id] && !state.open('lands')) {
        // (aún no está a la venta: bloqueada)
        title.textContent = `${land.name} · ${L('LOCKED', 'BLOQUEADA')}`;
        text.textContent = L('FULL OF JUNK AND NOT FOR SALE... YET.', 'LLENA DE PORQUERÍA Y SIN DUEÑO... DE MOMENTO NO SE VENDE.');
        bar.parentElement.classList.add('hidden');
        act.classList.add('hidden');
        up.classList.add('hidden');
        return;
    }
    if (!f.unlocked && land && !state.lands[land.id]) {
        title.textContent = land.name;
        text.textContent = L(`FOR SALE. FULL OF JUNK, BUT IT HAS ROOM FOR A ${def.name}. PAY IN GOLD FROM THE MERCHANT, THEN BLOW UP ITS BARREL.`, `EN VENTA. LLENA DE PORQUERÍA, PERO AQUÍ CABE: ${def.name}. SE PAGA CON EL ORO DEL COMERCIANTE Y LUEGO SE VUELA SU BARRIL.`);
        bar.parentElement.classList.add('hidden');
        act.classList.remove('hidden');
        act.classList.add('unlock-btn');
        act.disabled = !state.canBuyLand(land.id);
        $('action-ico').className = 'ico gold-ico';
        $('action-label').textContent = `${L('BUY', 'COMPRAR')} ${state.landPrice(land.id)}`;
        up.classList.add('hidden');
        return;
    }
    act.disabled = false;
    // Terreno bloqueado: qué falta para desbloquearlo (el otro campo al máximo) o el botón
    if (!f.unlocked) {
        const can = state.canUnlock(id);
        title.textContent = def.locked.name;
        bar.parentElement.classList.toggle('hidden', can);
        if (can) text.textContent = L('FULL OF RUSTY JUNK. HIT THE RED BARREL FROM FAR AWAY TO BLOW IT ALL UP!', 'LLENO DE CHATARRA OXIDADA. ¡DALE AL BARRIL ROJO DESDE LEJOS PARA VOLARLO TODO!');
        else if (!def.locked.after) {
            // (el trigo, con el granero aún cerrado)
            text.textContent = L('FULL OF RUSTY JUNK. OPEN THE BARN FIRST.', 'LLENO DE CHATARRA OXIDADA. ABRE ANTES EL GRANERO.');
            bar.parentElement.classList.add('hidden');
        } else {
            const after = FIELD_BY_ID[def.locked.after], af = state.fields[after.id];
            text.textContent = L(`FULL OF RUSTY JUNK. MAX OUT THE ${after.name} (LV.${after.levels.length}) TO UNLOCK IT.`, `LLENO DE CHATARRA OXIDADA. SUBE EL ${after.name} AL NIVEL MÁXIMO (NV.${after.levels.length}) PARA DESBLOQUEARLO.`);
            bar.style.width = `${Math.round(((af.level + 1) / after.levels.length) * 20) * 5}%`;
        }
        act.classList.toggle('hidden', !can);
        act.classList.add('unlock-btn');
        $('action-ico').className = 'ico barrel-ico';
        $('action-label').textContent = L('UNLOCK!', '¡DESBLOQUEAR!');
        up.classList.add('hidden');
        return;
    }
    const p = state.progress(id), ready = state.isReady(id);
    title.textContent = `${def.name} ${L('LV', 'NV')}.${f.level + 1}`;
    const what = crop.unit;
    text.textContent = (ready
        ? L(`RIPE! ${f.left} ${what} TO HARVEST.`, `¡MADURO! ${f.left} ${what} PARA RECOGER.`)
        : p >= 1 && state.waitsNight(id) ? L('THEY ONLY COME OUT AT NIGHT: COME BACK WHEN IT GETS DARK.', 'SOLO SALEN DE NOCHE: VUELVE CUANDO OSCUREZCA.')
        : `${L('GROWING... READY IN', 'CRECIENDO... LISTO EN')} ${fmt((1 - p) * crop.growTime)}`)
        + (!f.turrets ? '' : f.ammo > 0
            ? ` ${L(`THE TURRET HARVESTS IT BY ITSELF (AMMO ${f.ammo}/${TURRETS.ammo}).`, `LA TORRETA LO RECOGE SOLA (MUNICIÓN ${f.ammo}/${TURRETS.ammo}).`)}`
            : ` ${L('THE TURRET IS OUT OF AMMO: RELOAD IT WITH GOLD.', 'LA TORRETA SE HA QUEDADO SIN MUNICIÓN: RECÁRGALA CON ORO.')}`);
    bar.parentElement.classList.remove('hidden');
    bar.style.width = `${Math.round(p * 20) * 5}%`;
    // Sus cifras: lo que da cada cosecha, lo que tarda, lo que da por hora y lo que trae el
    // siguiente nivel
    const lv = def.levels[f.level], nx = def.levels[f.level + 1], perH = Math.round((lv.sheaves * 3600) / crop.growTime);
    const info = [[L('HARVEST', 'COSECHA'), lv.sheaves], [L('GROWS IN', 'CRECE EN'), fmt(crop.growTime)], [L('PER HOUR', 'POR HORA'), perH], [L('NEXT LV', 'SIG. NIVEL'), nx ? `+${nx.sheaves - lv.sheaves}` : L('MAX', 'MÁX')]]
        .map(([k, v]) => `<span>${k}<b>${v}</b></span>`).join('');
    if ($('panel-info').innerHTML !== info) $('panel-info').innerHTML = info;
    $('panel-info').classList.remove('hidden');
    act.classList.toggle('hidden', !ready);
    act.classList.remove('unlock-btn');
    $('action-ico').className = `ico ${crop.icon}-ico`;
    $('action-label').textContent = L('HARVEST!', '¡RECOGER!');
    // Mejora: más grande y con más blancos, pagando lo que pida (trigo, tomates...). Con el
    // campo al máximo, la mejora extra: sus torretas automáticas
    // Con la torreta puesta, el botón es su recarga (con oro), y llena: AUTOMÁTICO
    const maxed = state.maxed(id), turrets = maxed && !f.turrets, armed = !!f.turrets;
    const full = armed && f.ammo >= TURRETS.ammo, reload = armed && !full;
    up.classList.remove('hidden');
    up.classList.toggle('turret-up', turrets || reload);
    up.classList.toggle('turret-empty', armed && f.ammo <= 0);
    up.disabled = reload ? !state.canReloadTurret(id) : turrets ? !state.canBuyTurrets(id) : !state.canUpgrade(id);
    setHtml($('upgrade-label'), full ? `${ico('turret')}${L('AUTOMATED', 'AUTOMÁTICO')}` : reload ? `${ico('turret')}${L('RELOAD', 'RECARGAR')}` : turrets ? `${ico('turret')}${L('TURRET', 'TORRETA')}` : L('UPGRADE', 'MEJORAR'));
    const price = reload ? { gold: state.reloadCost(id) } : full ? {} : turrets ? state.turretCost(id) : state.cost(id);
    const cost = costHtml(price);
    if ($('upgrade-cost').innerHTML !== cost) $('upgrade-cost').innerHTML = cost;
    up.classList.toggle('maxed', full);
}

// Comprar la parcela de un campo con oro: ya es tuya (la sombra se retira desde su poste, que
// salta, y se iza tu bandera) y queda lista para volar su barril
let ambT = 0;
// La voz de cada granja en el ambiente del mapa (las que están cerca de la cámara)
const FIELD_VOICE = { milk: 'moo', egg: 'cluck', wool: 'baa', truffle: 'oink', pumpkin: 'bleat', honey: 'buzz', fish: 'water', sunflower: 'water' };
// Ambiente del mapa, alrededor de la cámara: viento en lo alto, agua cerca del río y del lago,
// pájaros de día (grillos y algún búho de noche) y los animales de las granjas cercanas
const ISLAND_SOUND = { glacier: ['ice', 0.6], peaks: ['wind', 0.6, 'eagle', 0.12], volcano: ['lava', 0.7], desert: ['sand', 0.55], coast: ['waves', 0.55], swamp: ['frog', 0.7], jungle: ['jungle', 0.6], shrooms: ['chime', 0.45] };
function islandAmbient(x, z, night) {
    let best = null, bd = 1e9;
    for (const I of WILD_BIOMES) {
        const [cx, cz] = FARM.valley.toXZ(I.at[0], I.at[1]), d = Math.hypot(cx - x, cz - z) - I.R;
        if (d < bd) { bd = d; best = { I, cx }; }
    }
    if (!best || bd > 50) return;
    const S = ISLAND_SOUND[best.I.id], vol = Math.max(0.2, 1 - Math.max(0, bd) / 50), pan = Math.max(-0.8, Math.min(0.8, (best.cx - x) / 30));
    if (Math.random() < S[1]) sfx.ambient(S[0], vol, pan);
    if (S[2] && Math.random() < S[3]) sfx.ambient(S[2], vol, pan);
    if (night && best.I.id !== 'volcano' && Math.random() < 0.3) sfx.ambient(best.I.id === 'swamp' ? 'frog' : 'cricket', vol * 0.7, pan);
}
function updateAmbient(dt) {
    if ((ambT -= dt) > 0) return;
    ambT = 0.5 + Math.random() * 0.8;
    const x = ride.mode ? ride.x : rig.fx, z = ride.mode ? ride.z : rig.fz, r = regionAt(x, z), merchant = PLACES.find((P) => P.id === 'merchant'), night = dayNight.night;
    // Sobre una isla flotante (o cerca): su sonido, más fuerte cuanto más cerca
    if (wildsWorld && r === OUT) return islandAmbient(x, z, night);
    let water = false;
    for (let k = 0; k < 8 && !water; k++) water = isWater(x + Math.cos(k) * 9, z + Math.sin(k) * 9);
    const pan = (Math.random() - 0.5) * 1.2;
    if (groundAt(x, z) > 14 || r === -1) { if (Math.random() < 0.5) sfx.ambient('wind', 1, pan); }
    else if (water && Math.random() < 0.6) sfx.ambient('water', 1, pan);
    if (night) {
        if (Math.random() < 0.45) sfx.ambient('cricket', 0.8, pan);
        if (Math.random() < 0.03) sfx.ambient('owl', 0.8, pan);
    } else if (r === merchant.ri ? Math.random() < 0.7 : r < 0 ? Math.random() < 0.35 : Math.random() < 0.15) sfx.ambient('bird', r === merchant.ri ? 1 : 0.7, pan);
    // La granja más cercana con animales (a menos de 18 casillas), de vez en cuando, por su lado
    if (Math.random() < 0.22) {
        let best = null, bd = 18;
        for (const v of farm.views) {
            if (v.locked || !FIELD_VOICE[v.crop]) continue;
            const w = farm.world(v.rect.cx, 0, v.rect.cz), d = Math.hypot(w.x - x, w.z - z);
            if (d < bd) { bd = d; best = { v, w }; }
        }
        if (best && !(night && best.v.crop === 'honey')) sfx.ambient(FIELD_VOICE[best.v.crop], 0.9 * (1 - bd / 22), Math.max(-0.8, Math.min(0.8, (best.w.x - x) / 14)));
    }
}

let landTour = null;
function updateLandTour(dt) {
    if (!landTour) return;
    const T = landTour, k = Math.min(1, (T.t += dt) / 3.2), e = k * k * (3 - 2 * k);
    rigFocus(T.a.x + (T.b.x - T.a.x) * e, T.a.z + (T.b.z - T.a.z) * e, T.a.y);
    rig.zoomTarget = 2.6 - 1.25 * e;
    if (k >= 1) landTour = null;
}
function buyLand(id) {
    const land = state.landOf(id);
    if (!land || !state.buyLand(land.id)) return sfx.play('deny');
    select(null);
    farm.ownLand(land.id);
    // Un vuelo por la parcela mientras se retira la sombra: de lejos, toda; luego, hacia su poste
    const [x0, z0, x1, z1] = land.rect, a = toWorld((x0 + x1) / 2, (z0 + z1) / 2), b = toWorld(land.post.x, land.post.z);
    landTour = { t: 0, a, b };
    rigFocus(a.x, a.z, a.y);
    rig.zoomTarget = 2.6;
    rig.shake(0.12);
    sfx.play('land');
    updateCounts();
    stage(L('IT IS YOURS!', '¡AHORA ES TUYA!'), L('IT IS FILTHY: BLOW UP ITS BARREL TO CLEAR IT', 'ESTÁ SUCIA: VUELA SU BARRIL PARA LIMPIARLA'));
    refreshPanel();
}

// Torreta automática: aparecen sacos en las 4 esquinas del campo, la torreta en uno de ellos, y
// desde ya lo recoge sola
function buyTurrets(id, force = false) {
    if (mode !== 'farm' || !state.buyTurrets(id, force)) return;
    farm.setTurrets(id);
    const f = farm.fields[id].rect;
    select(null);
    rig.focus(f.cx, f.cz + 1);
    sfx.play('whoosh');
    updateCounts();
}
// Cada golpe de la llegada de la torreta (Farm.updateDrop): polvo, sonido y temblor; al final, su cartel
farm.onDrop = (kind, x, z) => {
    if (kind === 'bag') {
        farmFx.burst(x, 0.3, z, 16, [THEME.dust, 0x8a7a5a], { speed: 2.2, up: 1.6, size: 0.14, ttl: 0.5 });
        rig.shake(0.12);
        sfx.play('crateBreak');
    } else if (kind === 'land') {
        farmFx.burst(x, 0.6, z, 30, [THEME.dust, 0x6a7a5a, 0xffffff], { speed: 3, up: 2.4, size: 0.16, ttl: 0.7 });
        rig.shake(0.25);
        sfx.play('boom');
    } else {
        farmFx.burst(x, 1.4, z, 24, [0xffe03a, 0xff9a1f, 0xffffff], { speed: 4, up: 5, size: 0.1, ttl: 0.6 });
        sfx.play('power');
        stage(L('TURRET ONLINE!', '¡TORRETA EN MARCHA!'), L('IT HARVESTS THE FIELD BY ITSELF', 'RECOGE EL CAMPO SOLA'));
        refreshPanel();
    }
};

// Recogida automática en el mapa: cada campo con torretas, mientras está maduro, recoge una mata
// cada poco (lo de las torretas no suma a las rachas). El campo en el que estás disparando lo
// recogen sus torretas en el campo de tiro.
const autoT = {};
function autoHarvest(dt) {
    for (const def of FARM.fields) {
        const id = def.id;
        if (!state.fields[id].turrets || (mode !== 'farm' && id === snipeField) || !state.isReady(id) || state.turretEmpty(id)) continue;
        if ((autoT[id] = (autoT[id] || 0) + dt) < TURRETS.every) continue;
        autoT[id] = 0;
        state.collect(id);
        turretShot(id);
        updateCounts();
        // En el mapa, un +1 con el cultivo sale de donde acaban de acribillar
        const at = mode === 'farm' && farm.turretSpot(id);
        if (at) {
            farm.world(at.x, 1.4, at.z, _b).project(rig.camera);
            if (_b.z < 1) killPop((_b.x * 0.5 + 0.5) * innerWidth, (-_b.y * 0.5 + 0.5) * innerHeight, CROPS[def.crop].icon, 'auto-pop');
        }
    }
}

// Cada mata que recoge una torreta gasta una de su munición; al acabarse, se para y lo avisa
function turretShot(id) {
    if (!state.useTurretAmmo(id)) return;
    if (!state.turretEmpty(id)) {
        if (selected && selected.field === id) refreshPanel();
        return;
    }
    medal(`${L('TURRET OUT OF AMMO', 'TORRETA SIN MUNICIÓN')}: ${CROPS[FIELD_BY_ID[id].crop].name || FIELD_BY_ID[id].name}`, 'empty');
    sfx.play('warn');
    refreshSigns();
    refreshPanel();
}

// Recargar la torreta de un campo con oro: las monedas vuelan del contador y se pone en marcha
function reloadTurret(id) {
    if (mode !== 'farm' || !state.reloadTurret(id)) return sfx.play('deny');
    sfx.play('coin');
    setTimeout(() => sfx.play('reloaded'), 160);
    medal(L('TURRET RELOADED', 'TORRETA RECARGADA'), 'reward');
    updateCounts();
    refreshSigns();
    refreshPanel();
}

function upgradeField(id) {
    if (mode !== 'farm' || !state.upgrade(id)) return;
    farm.setLevel(id, state.fields[id].level);
    const f = farm.fields[id].rect;
    rig.focus(f.cx, f.cz + 1);
    rig.shake(0.14);
    for (let k = 0; k < 6; k++) farmFx.burst(f.x + Math.random() * f.w, 0.2, f.z + Math.random() * f.d, 6, [THEME.dust, 0xd9b77a, 0xffe03a], { speed: 2, up: 1.6, size: 0.12, ttl: 0.5 });
    sfx.play('upgrade');
    updateCounts();
    stage(L('FIELD UPGRADED!', '¡CAMPO MEJORADO!'), `${CROPS[FIELD_BY_ID[id].crop].unit}: ${state.sheaves(id)}`);
    refreshPanel();
}

// Un campo desbloqueado en el campo de tiro: en el mapa se va la chatarra y brotan las plantas
function revealUnlocked() {
    for (const v of farm.views) {
        if (!v.locked || !state.fields[v.id].unlocked) continue;
        farm.unlock(v.id);
        updateCounts();
        const f = v.rect;
        rig.focus(f.cx, f.cz + 1);
        rig.shake(0.2);
        for (let k = 0; k < 10; k++) farmFx.burst(f.x + Math.random() * f.w, 0.2, f.z + Math.random() * f.d, 6, [THEME.dust, 0x8a5a34, 0x6f8a3a], { speed: 2.4, up: 2, size: 0.14, ttl: 0.6 });
        setTimeout(() => stage(L('LAND CLEARED!', '¡TERRENO LIMPIO!'), `${L('UNLOCKED', 'DESBLOQUEADO')}: ${FIELD_BY_ID[v.id].name}`), 300);
        return true;
    }
    return false;
}

// Racha de granadas (arriba): cuántas lleva, lo que le queda a la barra y la siguiente granada.
// Racha alienígena (a la izquierda): cuántos alienígenas lleva y por dónde va hacia cada recompensa
function updateStreak() {
    const n = sniper.streak, el = $('streak');
    el.classList.toggle('hidden', n <= 0 || sniper.unlocking || !sniper.tracks.crop);
    if (n > 0) {
        $('streak-n').textContent = n;
        $('streak-fill').style.width = `${Math.round(Math.max(0, sniper.streakT / sniper.streakMax) * 40) * 2.5}%`;
        el.classList.toggle('low', sniper.streakT < 1);
        const next = sniper.streaks('crop').find((k) => k.at > n);
        $('streak-next').textContent = next ? `${L('NEXT', 'SIGUIENTE')}: ${next.at} ${next.short}` : L('MAX STREAK!', '¡RACHA MÁXIMA!');
    }
    // Lo que queda en el campo (también baja cuando roban)
    const left = String(sniper.field.remaining);
    if (!sniper.unlocking && $('left-count').textContent !== left) $('left-count').textContent = left;
    const a = sniper.aliens, steps = sniper.streaks('alien');
    $('alien-streak').classList.toggle('hidden', sniper.unlocking || !sniper.tracks.alien || !steps.length);
    if (!steps.length) return;
    $('as-n').textContent = a;
    renderAlienTower(steps);
    // Las rayas se encienden de una en una; la recompensa que viene, parpadeando
    if (alienLit !== a) {
        alienLit = a;
        alienSegs.forEach((seg, i) => seg.classList.toggle('on', i < a));
        const next = steps.find((x) => x.at > a);
        for (const k of steps) {
            const row = $(`as-${k.id}`);
            row.classList.toggle('done', a >= k.at);
            row.classList.toggle('next', k === next);
        }
    }
}

// Torre de la racha alienígena: una raya por alienígena hasta la última recompensa, de abajo a
// arriba, con el icono de cada recompensa junto a su raya (se rehace solo si DEBUG cambia los
// números)
let alienTowerKey = '', alienSegs = [], alienLit = -1;
function renderAlienTower(steps) {
    const key = steps.map((k) => `${k.id}${k.at}`).join();
    if (key === alienTowerKey) return;
    alienTowerKey = key;
    alienLit = -1;
    const top = steps[steps.length - 1].at, rows = [];
    for (let n = 1; n <= top; n++) {
        const k = steps.find((x) => x.at === n);
        rows.push(`<div class="as-row${k ? ' as-mile' : ''}"${k ? ` id="as-${k.id}"` : ''}><i class="as-seg"></i>${k ? `<i class="ks-ico" style="--ico: var(--px-${k.icon})"></i><b>${k.at}</b>` : ''}</div>`);
    }
    $('as-tower').innerHTML = rows.reverse().join('');
    alienSegs = [...$('as-tower').querySelectorAll('.as-seg')].reverse();
}

// Guiando el misil: altura en la interfaz
function updatePredator() {
    const p = sniper.ks.predator;
    if (p) $('pred-alt').textContent = `${L('ALT', 'ALT')} ${Math.max(0, Math.round(p.y))}M`;
}

// La música del sitio: la granja (o, con su menú abierto, el pueblo o el pozo) o el campo de tiro
// de lo que se recoge. Se mira en cada fotograma: si cambia, el tema nuevo entra al compás
// siguiente (core/Music.js), sin cortes. hushed: el silencio del prólogo antes de la nuclear
let hushed = false, wasNight = null;
function wantedTheme() {
    if (mode === 'toSnipe') return themeOf(goSnipe.unlock || goSnipe.practice ? 'range' : snipeField ? FIELD_BY_ID[snipeField].crop : 'wheat');
    if (mode === 'snipe') return themeOf(sniper.unlocking || sniper.practice ? 'range' : sniper.crop);
    if (wellCine || !$('well').classList.contains('hidden')) return THEMES.well;
    if (townCine || !$('merchant').classList.contains('hidden')) return THEMES.village;
    return THEMES.farm;
}
function startMusic() {
    hushed = false;
    syncMusic();
}
function syncMusic() {
    music.night = dayNight.night;
    // Al hacerse de día o de noche: el gallo, o las campanas y los grillos
    if (wasNight !== null && dayNight.night !== wasNight && mode !== 'prologue' && !prologue.active) sfx.play(dayNight.night ? 'dusk' : 'dawn');
    wasNight = dayNight.night;
    if (hushed || !Settings.music || !sfx.ctx) return;
    music.start(wantedTheme());
}

// ---------- Transiciones ----------
let snipeStart = 0;
// Al campo de tiro: a cosechar (harvest) o a desbloquear un terreno (startUnlock)
function goSnipe(id, unlock) {
    closeSheets();
    leaveMap(false); // (desde la vista MAPA: que al volver no siga puesta)
    sfx.unlock();
    sfx.play('go');
    snipeField = id;
    goSnipe.unlock = unlock;
    // Este mismo clic bloquea el cursor: al entrar ya se mira moviéndolo
    lockMouse();
    mode = 'toSnipe';
    modeT = 0;
    select(null);
    const f = farm.fields[id].rect;
    rig.focus(f.cx, f.cz);
    rig.zoomTarget = M.zoomMin * 0.8;
}

function harvest(id) {
    if (mode === 'farm' && state.isReady(id)) goSnipe(id, false);
}

// ---------- El campo de tiro de pruebas ----------
// En el recinto del granero: se entra al campo de tiro sin que nada cuente (ni se recoge, ni se
// gasta, ni se pierde) y desde su menú se cambia a cualquier arma, accesorio, arma de la caja,
// racha o tipo de blanco (fijos, blindados, que corren, que saltan, al plato...). Lo elegido se
// queda mientras dura la partida (no se guarda)
// Las tandas de dianas: de todo, fijas, móviles, emergentes (siluetas que se levantan) y de acero
const RANGE_TARGETS = [['mix', L('ALL', 'DE TODO')], ['fixed', L('FIXED', 'FIJAS')], ['moving', L('MOVING', 'MÓVILES')], ['popup', L('POP-UP', 'EMERGENTES')], ['steel', L('STEEL', 'DE ACERO')]];
const range = { mode: 'mix', loadout: null, aliens: false, ufos: false };
function goRange() {
    if (mode !== 'farm' || inCine()) return;
    range.loadout = range.loadout || { ...state.arsenal.loadout };
    goSnipe('wheat', false);
    goSnipe.practice = true;
    const p = farm.compoundPieces.find((c, i) => FARM.compound[i].kind === 'range');
    if (p) rigFocus(...(() => { const w = new THREE.Vector3(); p.g.getWorldPosition(w); return [w.x, w.z, w.y]; })());
}
// El menú del campo de pruebas: cuatro pestañas (arma, blancos, rachas, enemigos); en la del arma,
// un selector de qué pieza (arma, mirilla, cargador o las de la caja) y su rejilla
const rgView = { tab: 'gear', sub: 'rifle' };
function renderRange() {
    const lo = sniper.loadout || range.loadout, btn = (attrs, on, inner, title = '') => `<button ${attrs} class="rg-btn${on ? ' on' : ''}" title="${title}">${inner}</button>`;
    const tabs = [['gear', L('WEAPON', 'ARMA')], ['targets', L('TARGETS', 'BLANCOS')], ['ks', L('STREAKS', 'RACHAS')], ['enemies', L('ENEMIES', 'ENEMIGOS')]];
    const subs = [...ARSENAL_KINDS.map((k) => [k, GEAR[k].title]), ['box', L('BOX', 'CAJA')]];
    let body = '';
    if (rgView.tab === 'gear') {
        body = `<div class="nb-seg">${subs.map(([id, n]) => `<button data-rsub="${id}" class="${rgView.sub === id ? 'on' : ''}">${n}</button>`).join('')}</div><div class="rg-row">`
            + (rgView.sub === 'box' ? WONDER.map((w) => btn(`data-wonder="${w.id}"`, sniper.special && sniper.special.id === w.id, `<i>${w.name}</i>`)).join('')
                : ARSENAL[rgView.sub].map((it) => btn(`data-gear="${rgView.sub}:${it.id}"`, !sniper.special && lo[rgView.sub] === it.id, `<img alt="" src="${gearArt(rgView.sub, it)}"><i>${it.name}</i>`, it.desc)).join('')) + '</div>';
    } else if (rgView.tab === 'targets') body = `<div class="rg-row">${RANGE_TARGETS.map(([id, name]) => btn(`data-target="${id}"`, id === range.mode, `<span class="rg-target t-${id}"></span><i>${name}</i>`)).join('')}</div>`;
    else if (rgView.tab === 'ks') body = `<div class="rg-row">${KILLSTREAKS.map((k) => btn(`data-ks="${k.id}"`, false, `<i class="ks-ico" style="--ico: var(--px-${k.icon})"></i><i>${k.short}</i>`, k.desc)).join('')}</div>`;
    else body = `<div class="rg-row">${btn('data-toggle="aliens"', range.aliens, `<i>${L('ALIENS ON FOOT', 'ALIENS A PIE')}</i>`) + btn('data-toggle="ufos"', range.ufos, `<i>${L('UFOS', 'OVNIS')}</i>`)}</div>`;
    $('range-body').innerHTML = `<div class="nb-tabs">${tabs.map(([id, n]) => `<button data-rtab="${id}" class="nb-tab${rgView.tab === id ? ' on' : ''}">${n}</button>`).join('')}</div>` + body;
}
function openRange(on = $('range-menu').classList.contains('hidden')) {
    if (!sniper.practice) return;
    $('range-menu').classList.toggle('hidden', !on);
    if (on) {
        sniper.release(false);
        if (document.exitPointerLock && locked()) document.exitPointerLock();
        renderRange();
    }
    sfx.play('ui');
}


function startUnlock(id) {
    if (mode === 'farm' && state.canUnlock(id)) goSnipe(id, true);
}

// Teclado y mando: recoge el primer campo listo o, si no hay, desbloquea el primer terreno que se pueda
function quickAction() {
    const ids = FARM.fields.map((f) => f.id);
    const ready = ids.find((id) => state.isReady(id));
    if (ready) return harvest(ready);
    if (!state.open('barn')) return openBarn();
    const free = ids.find((id) => state.canUnlock(id));
    if (free) startUnlock(free);
}

function enterSnipe() {
    if (goSnipe.practice) return enterRange();
    const unlock = goSnipe.unlock;
    const def = FIELD_BY_ID[snipeField], arena = def.levels[state.fields[snipeField].level].arena;
    sniper.tracks = { crop: state.open('grenades'), alien: state.open('aliens') };
    sniper.ksIds = state.arsenal.loadout.ks; // las rachas de la clase equipada
    sniper.flyersOn = state.open('ufos'); // los ovnis pequeños, desde que hay tomates
    sniper.walkersOn = state.open('aliens'); // los alienígenas a pie, desde el trigo a nivel 3
    sniper.boxOn = state.open('box'); // la caja sorpresa, desde el trigo al máximo
    sniper.enter(unlock ? { unlock: true, loadout: state.arsenal.loadout } : { crop: def.crop, count: state.fields[snipeField].left, arena, loadout: state.arsenal.loadout, turrets: state.fields[snipeField].turrets });
    document.body.classList.remove('fallout');
    mode = 'snipe';
    snipeStart = time;
    renderer.flash(INK, 1);
    $('farm-ui').classList.add('hidden');
    $('bubbles').classList.add('hidden');
    $('snipe-ui').classList.remove('hidden');
    document.body.classList.add('sniping');
    document.body.classList.toggle('unlocking', unlock);
    document.body.classList.toggle('riding', !unlock && def.crop === 'tomato');
    $('left-count').textContent = sniper.field.remaining;
    showCorner(0);
    updateCounts();
    startMusic();
    $('nuke-count').classList.add('hidden');
    const msg = unlock ? L('SHOOT THE RED BARREL!', '¡DISPARA AL BARRIL ROJO!') : def.crop === 'tomato' ? L('RIDE!', '¡AL GALOPE!') : L('HARVEST!', '¡A COSECHAR!');
    setTimeout(() => mode === 'snipe' && banner(msg, 'go'), 450);
}

// Al campo de pruebas: con todo (todas las rachas, aliens y ovnis), sin caja sorpresa ni torretas
function enterRange() {
    sniper.tracks = { crop: true, alien: true };
    sniper.ksIds = null;
    sniper.flyersOn = range.ufos;
    sniper.walkersOn = range.aliens;
    sniper.boxOn = false;
    sniper.field.rangeMode = range.mode;
    sniper.enter({ practice: true, crop: 'range', count: 30, arena: 1, loadout: { ...range.loadout } });
    document.body.classList.remove('fallout');
    document.body.classList.add('sniping', 'practice');
    mode = 'snipe';
    snipeStart = time;
    renderer.flash(INK, 1);
    $('farm-ui').classList.add('hidden');
    $('bubbles').classList.add('hidden');
    $('snipe-ui').classList.remove('hidden');
    $('range-menu').classList.add('hidden');
    $('left-count').textContent = sniper.field.remaining;
    showCorner(0);
    updateCounts();
    startMusic();
    $('nuke-count').classList.add('hidden');
    setTimeout(() => mode === 'snipe' && banner(L('TEST RANGE', 'CAMPO DE PRUEBAS'), 'go'), 450);
}

function goFarm(done = false) {
    if (mode !== 'snipe' || prologue.active) return; // (del prólogo no se sale: se quedaría a medias)
    mode = 'toFarm';
    modeT = 0;
    drag = null;
    sniper.release(false);
    if (document.exitPointerLock && locked()) document.exitPointerLock();
    if (!done) sfx.play('ui');
    goFarm.done = done;
}

function enterFarm() {
    const unlocking = sniper.unlocking, practice = sniper.practice;
    sniper.practice = goSnipe.practice = false;
    document.body.classList.remove('practice');
    $('range-menu').classList.add('hidden');
    sniper.leave();
    if (document.exitPointerLock && locked()) document.exitPointerLock();
    document.body.classList.remove('predator', 'fallout');
    $('nuke-count').classList.add('hidden');
    mode = 'farm';
    renderer.flash(INK, 1);
    scope.show(false);
    document.body.classList.remove('sniping', 'unlocking', 'riding');
    $('snipe-ui').classList.add('hidden');
    $('farm-ui').classList.remove('hidden');
    $('bubbles').classList.remove('hidden');
    rig.zoomTarget = 1;
    const id = snipeField;
    snipeField = null;
    updateCounts();
    startMusic();
    if (practice) return; // (del campo de pruebas: nada que contar)
    if (revealUnlocked()) return;
    if (goFarm.done && !unlocking) {
        const f = farm.fields[id].rect, crop = cropOf(id);
        farm.byId.barn.select();
        setTimeout(() => stage(L('HARVEST DONE!', '¡COSECHA HECHA!'), `${crop.name}: ${state.items[FIELD_BY_ID[id].crop]}`), 300);
        rig.focus(f.cx, f.cz);
    }
}

// ---------- Entrada ----------
// Mapa: arrastrar desplaza, la rueda hace zoom, clic selecciona y clic derecho enseña la ficha
// sin mover la cámara.
// Francotirador (como un shooter): la vista es libre y la mirilla está siempre en el centro.
//   El cursor se bloquea y moverlo mira; mantener el botón derecho apunta y soltarlo dispara;
//   el izquierdo dispara al momento. Sin cursor bloqueado, arrastrar con el izquierdo mira.
const pointers = new Map();
let pan = null, drag = null;

function unitsPerPx() {
    return (rig.halfWidth * rig.zoom * 2) / innerWidth;
}

function panBy(dx, dy) {
    const u = unitsPerPx(), y = rig.yaw, sp = Math.sin((M.pitch * Math.PI) / 180);
    // Derecha de la pantalla y "hacia dentro" sobre el suelo
    const rx = Math.cos(y), rz = -Math.sin(y), fx = -Math.sin(y), fz = -Math.cos(y);
    focusTo(rig.fx - rx * dx * u + fx * dy * u / sp, rig.fz - rz * dx * u + fz * dy * u / sp);
}
// Lleva el foco de la cámara a (x, z) sin salirse del valle (con las islas abiertas, de todo el
// mundo): se limita en el plano de la pantalla, u de lado y v de fondo
function focusTo(x, z) {
    const V = FARM.valley, [pu, pv] = V.toUV(x, z);
    const B = wildsWorld ? { u0: WORLD_UV.u0 + 30, u1: WORLD_UV.u1 - 30, v0: WORLD_UV.v0 + 30, v1: WORLD_UV.v1 - 20 } : { u0: 8, u1: V.w - 8, v0: 14, v1: V.h - 6 };
    [rig.fx, rig.fz] = V.toXZ(clamp(pu, B.u0, B.u1), clamp(pv, B.v0, B.v1));
}

// Vista global: toda la cuadrícula de parcelas (encuadrada al ancho y al alto de la pantalla);
// otra vez el botón (o acercar), de vuelta a donde se estaba
let mapView = null; // { x, z, zoom } de antes
function enterMap() {
    if (mode !== 'farm' || inCine() || mapView) return;
    select(null);
    mapView = { x: rig.fx, z: rig.fz, y: rig.fy, zoom: rig.zoomTarget };
    // Todo el valle: de lado a lado y del pie de las montañas a la llanura de abajo (con las islas
    // abiertas, todo el mundo)
    const V = FARM.valley;
    if (wildsWorld) {
        const v = allView();
        rigFocus(v.x, v.z, 0);
        rig.zoomTarget = v.zoom;
    } else {
        // (un poco hacia el fondo: que se vean las montañas de arriba)
        rigFocus(...V.toXZ(V.w / 2, V.h / 2 - 12), 0);
        rig.zoomTarget = Math.max(V.w / (rig.halfWidth * 2), (V.h + 24) / (rig.halfDepth * 2)) * 1.05;
    }
    $('btn-map').classList.add('on');
    document.body.classList.add('mapview');
    sfx.play('ui');
}
function leaveMap(back = true) {
    if (!mapView) return;
    if (back) {
        rigFocus(mapView.x, mapView.z, mapView.y);
        rig.zoomTarget = mapView.zoom;
    }
    mapView = null;
    $('btn-map').classList.remove('on');
    document.body.classList.remove('mapview');
}
// Acercar o alejar (k: por cuánto se multiplica la distancia). at: el punto de la pantalla (el
// ratón) que se queda quieto: se acerca hacia él, no hacia el centro
const _zp = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), _zv = new THREE.Vector3();
function zoomBy(k, at = null) {
    const old = rig.zoomTarget;
    rig.zoomTarget = clamp(rig.zoomTarget * k, M.zoomMin, Math.max(M.zoomMax, mapView ? rig.zoomTarget : 0, wildsWorld ? allView().zoom : 0)); // (con las islas, hasta verlo todo)
    if (mapView && k < 1) leaveMap(false);
    if (!at || rig.zoomTarget === old) return;
    // (el punto del suelo bajo el ratón, a la altura a la que mira la cámara, tal como se ve ahora
    // (aunque aún vaya de camino): lo que mira se acerca a él o se aleja de él en la misma proporción
    // que la distancia, y así acaba bajo el ratón)
    ray.setFromCamera(ndcOf(at.x, at.y), rig.camera);
    _zp.constant = -rig.y;
    if (!ray.ray.intersectPlane(_zp, _zv)) return;
    const s = rig.zoomTarget / rig.zoom; // (y lo que aún le faltaba por moverse, se mantiene)
    focusTo(_zv.x + (rig.x - _zv.x) * s + (rig.fx - rig.x), _zv.z + (rig.z - _zv.z) * s + (rig.fz - rig.z));
}

function isUi(e) {
    return e.target.closest && e.target.closest('button, .panel, .screen, .ufo-shop, .merchant-sheet, .album');
}

const locked = () => document.pointerLockElement === canvas;
function lockMouse() {
    if (locked() || !canvas.requestPointerLock) return;
    try {
        const r = canvas.requestPointerLock();
        if (r && r.catch) r.catch(() => {});
    } catch { /* sin bloqueo: se mira arrastrando */ }
}
document.addEventListener('pointerlockchange', () => document.body.classList.toggle('locked', locked()));

addEventListener('pointerdown', (e) => {
    sfx.unlock();
    syncMusic();
    if (mode === 'prologue') return prologue.tap();
    // Con el trigo mágico hablando, tocar pasa el texto
    if (prologue.talking) return prologue.next();
    if (isUi(e) || inCine() || prologueLocked()) return;
    if (mode === 'farm' && ride.mode) {
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, look: true });
        if (ride.mode === 'lasso' && locked() && e.button === 0) throwLasso(); // (con el ratón ya bloqueado, el clic lanza el lazo)
        return lockMouse();
    }
    if (mode === 'farm') {
        // Clic derecho: la ficha de lo que hay debajo, sin mover la cámara
        if (e.button === 2) {
            ray.setFromCamera(ndcOf(e.clientX, e.clientY), rig.camera);
            const hit = farm.pick(ray);
            if (hit && !hit.merchant) select(hit, true);
            return;
        }
        if (e.button !== 0) return;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        pan = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false };
    }
    // (en primera persona, el ratón va por mousedown)
});

addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (p && p.look) {
        // (sin ratón bloqueado: arrastrar mira)
        if (!locked()) ride.look((e.clientX - p.x) * 1.5, (e.clientY - p.y) * 1.5);
        p.x = e.clientX; p.y = e.clientY;
        return;
    }
    if (p) {
        p.x = e.clientX;
        p.y = e.clientY;
    }
    if (mode === 'farm') {
        if (pan && e.pointerId === pan.id) {
            const dx = e.clientX - pan.lx, dy = e.clientY - pan.ly;
            pan.lx = e.clientX;
            pan.ly = e.clientY;
            if (Math.hypot(e.clientX - pan.x, e.clientY - pan.y) > 8) pan.moved = true;
            if (pan.moved) panBy(dx, dy);
        }
        return;
    }
    if (mode !== 'snipe' || prologueLocked()) return;
    if (locked()) sniper.look(e.movementX, e.movementY, S.lookMouse);
});

function endPointer(e, cancel) {
    pointers.delete(e.pointerId);
    if (mode === 'farm' && pan && e.pointerId === pan.id) {
        if (!pan.moved && !cancel) tapMap(e.clientX, e.clientY);
        pan = null;
    }
}
addEventListener('pointerup', (e) => endPointer(e, false));
addEventListener('pointercancel', (e) => endPointer(e, true));

// Botones del ratón en primera persona (mousedown/mouseup también ven el segundo botón
// cuando ya hay otro pulsado, cosa que pointerdown no hace)
addEventListener('mousedown', (e) => {
    if (mode !== 'snipe' || isUi(e) || prologueLocked()) return;
    lockMouse();
    if (e.button === 2) sniper.setAds(true);
    else if (e.button === 0) {
        if (locked()) {
            sniper.fire();
            sniper.trigger = true; // (mantenido: las automáticas siguen disparando desde la cadera)
        } else drag = { lx: e.clientX, ly: e.clientY };
    }
});
addEventListener('mousemove', (e) => {
    if (ride.mode && locked() && !duckMenuOpen()) ride.look(e.movementX, e.movementY);
    if (mode === 'snipe' && drag && !locked()) {
        sniper.look(e.clientX - drag.lx, e.clientY - drag.ly, S.lookMouse);
        drag.lx = e.clientX;
        drag.ly = e.clientY;
    }
});
addEventListener('mouseup', (e) => {
    if (e.button === 0) sniper.trigger = false;
    if (e.button === 0) drag = null;
    if (mode === 'snipe' && e.button === 2 && sniper.scoped) sniper.release(true);
});
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('wheel', (e) => {
    if (mode === 'farm' && !inCine() && !isUi(e)) zoomBy(Math.exp(e.deltaY * 0.0012), { x: e.clientX, y: e.clientY }); // (la rueda sobre un menú lo desplaza a él, no el mapa; hacia donde está el ratón)
}, { passive: true });

function tapMap(x, y) {
    ray.setFromCamera(ndcOf(x, y), rig.camera);
    // Las sorpresas: la moneda del ovni de paso, el cofre del día y el pato del lacito
    const ex = farm.extras && farm.extras.tap(ray);
    if (ex === 'coin' || ex === 'chest') {
        const p = ex === 'coin' ? farm.extras.takeCoin() : farm.extras.openChest(), n = ex === 'coin' ? 2 + state.villageLevel : 8 + 6 * state.villageLevel; // (con el pueblo más grande, más)
        state.items.gold += n;
        state.save();
        updateCounts();
        farmParticles.burst(p.x, p.y + 0.5, p.z, 26, [0xffcc33, 0xffe080, 0xffffff], { speed: 3, up: 4, size: 0.12, ttl: 0.8 });
        medal(ex === 'coin' ? L(`+${n} GOLD: THE UFO DROPPED IT`, `+${n} DE ORO: SE LE CAYÓ AL OVNI`) : L(`+${n} GOLD: TODAY'S CHEST!`, `+${n} DE ORO: ¡EL COFRE DE HOY!`), 'reward');
        sfx.play('achievement');
        return;
    }
    if (ex === 'duck') {
        const d = farm.life.ducks[0], p = d.g.position;
        d.jump = 0.6;
        sfx.quack();
        // Su corazón sube bien alto y revienta en chispas rosas
        farm.life.heart(d, (h) => {
            farmParticles.burst(h.x, h.y, h.z, 34, [0xff4a7a, 0xff9ac0, 0xffffff], { speed: 4, up: 2, size: 0.16, ttl: 0.9 });
            sfx.play('pop');
        });
        return;
    }
    const hit = farm.pick(ray);
    if (!hit) return select(null);
    if (hit.merchant) return openMerchant(MERCHANT_BY_ID[hit.merchant] ? hit.merchant : undefined);
    if (hit.well) return openWell();
    if (hit.field && state.isReady(hit.field) && selected && selected.field === hit.field) return harvest(hit.field);
    select(hit);
}

// El menú de más arriba, cerrado como con su botón (true si había alguno)
const MENUS = [['gear-picker', 'picker-close'], ['streaks', 'btn-streaks-close'], ['debug', 'btn-debug-close'], ['settings', 'btn-settings-close'], ['ufo-shop', 'ufo-close'], ['merchant', 'merchant-close'], ['well', 'well-close'], ['duck-book', 'duck-book-close'], ['duck-times', 'duck-times-close']];
function closeTopMenu() {
    const m = MENUS.find(([id]) => !$(id).classList.contains('hidden'));
    if (!m) return false;
    $(m[1]).click();
    return true;
}

// Teclado: WASD/flechas miran, espacio/enter mantiene la mira (soltar dispara), Q/E saltan a la
// torre de la izquierda/derecha, Esc baja la mira o vuelve a la granja (con el ratón bloqueado, Esc lo suelta), H vuelve.
const keys = new Set();
addEventListener('keydown', (e) => {
    sfx.unlock();
    const k = e.key.toLowerCase();
    // Esc cierra el menú que esté abierto (como su botón de VOLVER o su X), el de más arriba primero
    if (k === 'escape' && !e.repeat && closeTopMenu()) return;
    if (prologue.talking && !e.repeat && (k === ' ' || k === 'enter')) return prologue.next();
    if (inCine()) return;
    keys.add(k);
    if (e.repeat) return;
    if (mode === 'prologue') return (k === ' ' || k === 'enter') && prologue.tap();
    if (prologueLocked()) return;
    if (mode === 'farm' && ride.mode) {
        if (tut) return; // (aprendiendo a volar: ni bajarse ni menús)
        if (k === 'escape') return ride.mode === 'ride' ? dismount() : exitDucks();
        if (k === 'e') return openDuckMenu('duck-book');
        if (k === 't') return openDuckMenu('duck-times');
        if (k === 'q') return dismount();
        if (k === 'x' && ride.run) { ride.stopRun(); sfx.play('deny'); }
        return;
    }
    if (mode === 'farm') {
        if (k === 'escape') select(null);
        if ((k === 'enter' || k === ' ') && !menuOpen() && !storyBusy && $('welcome').classList.contains('hidden')) quickAction(); // (con un menú abierto, no)
        return;
    }
    if (mode !== 'snipe') return;
    if (k === ' ' || k === 'enter') sniper.setAds(true);
    else if (k === 'escape' || k === 'backspace') sniper.scoped ? sniper.release(false) : goFarm();
    else if (k === 'h') goFarm();
    else if (k === 'q') sniper.goSide(-1);
    else if (k === 'e') sniper.goSide(1);
    else if (k === 'r') sniper.reload();
    else if (k === 't' || k === 'tab') { e.preventDefault(); openRange(); } // (campo de pruebas: su menú, también con el ratón bloqueado)
});
addEventListener('blur', () => keys.clear()); // (sin foco no llegan los keyup: que no se queden pulsadas)
addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    keys.delete(k);
    if (mode === 'snipe' && (k === ' ' || k === 'enter')) sniper.release(true);
});

function keyInput(dt) {
    const x = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    const y = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
    if (!x && !y) return;
    if (mode === 'snipe') sniper.look(x, y, S.lookPad * 0.6 * dt);
    else if (mode === 'farm') panBy(-x * dt * 500, -y * dt * 500);
}

// Mando: sticks miran (con curva de respuesta), LT apunta (soltarlo dispara), RT/A disparan,
// LB/RB cambian de torre, B baja la mira o sale. En la granja el stick desplaza el mapa y A
// recoge el primer campo maduro (o desbloquea el primer terreno que se pueda).
const padPrev = [];
const curve = (v) => (Math.abs(v) < 0.15 ? 0 : Math.sign(v) * ((Math.abs(v) - 0.15) / 0.85) ** 2);
function pollPad(dt) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = [...pads].find((p) => p);
    if (!pad) return;
    // A pasa los textos del trigo mágico
    if (prologue.talking && pad.buttons[0] && pad.buttons[0].pressed && !padPrev[0]) prologue.next();
    if (inCine() || prologueLocked() || prologue.talking) return pad.buttons.forEach((b, i) => (padPrev[i] = b.pressed));
    const pressed = (i) => pad.buttons[i] && pad.buttons[i].pressed;
    const down = (i) => pressed(i) && !padPrev[i];
    const up = (i) => !pressed(i) && padPrev[i];
    const ax = curve(pad.axes[0] || 0) + curve(pad.axes[2] || 0), ay = curve(pad.axes[1] || 0) + curve(pad.axes[3] || 0);
    if (mode === 'farm') {
        if (ax || ay) panBy(-ax * dt * 600, -ay * dt * 600);
        if (down(0)) quickAction();
    } else if (mode === 'snipe') {
        if (ax || ay) sniper.look(ax, ay, S.lookPad * dt);
        if (down(6)) sniper.setAds(true);
        if (up(6)) sniper.release(true);
        if (down(7) || down(0)) sniper.fire();
        sniper.trigger = !!(pressed(7) || pressed(0));
        if (down(1)) sniper.scoped ? sniper.release(false) : goFarm();
        if (down(4) || down(14)) sniper.goSide(-1);
        if (down(5) || down(15)) sniper.goSide(1);
    }
    pad.buttons.forEach((b, i) => (padPrev[i] = b.pressed));
}

// Botones
const tapBtn = (id, fn) => $(id).addEventListener('click', (e) => {
    e.stopPropagation();
    sfx.unlock();
    fn();
});
tapBtn('btn-home', () => goFarm());
// El menú del campo de pruebas
tapBtn('btn-range', () => openRange());
tapBtn('range-close', () => openRange(false));
$('range-menu').addEventListener('pointerdown', (e) => e.stopPropagation());
$('range-menu').addEventListener('click', (e) => {
    e.stopPropagation();
    const v = e.target.closest('button[data-rtab], button[data-rsub]');
    if (v) {
        if (v.dataset.rtab) rgView.tab = v.dataset.rtab;
        else rgView.sub = v.dataset.rsub;
        sfx.play('ui');
        return renderRange();
    }
    const b = e.target.closest('button[data-target], button[data-gear], button[data-wonder], button[data-ks], button[data-toggle]');
    if (!b || !sniper.practice) return;
    const d = b.dataset;
    if (d.target) {
        range.mode = d.target;
        sniper.setTargets(d.target);
        $('left-count').textContent = sniper.field.remaining;
        updateCounts();
    } else if (d.gear) {
        const [k, id] = d.gear.split(':');
        range.loadout = { ...(sniper.loadout || range.loadout), [k]: id };
        sniper.setLoadout(range.loadout);
        sfx.play('reloaded');
    } else if (d.wonder) sniper.giveSpecial(WONDER.find((w) => w.id === d.wonder));
    else if (d.ks) {
        openRange(false);
        sniper.ks.trigger(d.ks);
        return;
    } else if (d.toggle) {
        range[d.toggle] = !range[d.toggle];
        sniper.walkersOn = range.aliens;
        sniper.flyersOn = range.ufos;
        if (!range.aliens) sniper.walkers.reset();
        if (!range.ufos) sniper.flyers.reset();
    }
    sfx.play('ui');
    renderRange();
});
tapBtn('btn-prev', () => sniper.goSide(-1));
tapBtn('btn-next', () => sniper.goSide(1));
tapBtn('panel-action', () => {
    if (!selected || !selected.field) return;
    const land = state.landOf(selected.field);
    if (land && !state.lands[land.id]) return buyLand(selected.field);
    if (state.canUnlock(selected.field)) startUnlock(selected.field);
    else harvest(selected.field);
});
tapBtn('panel-upgrade', () => {
    if (!selected) return;
    if (selected.field) {
        if (state.fields[selected.field].turrets) reloadTurret(selected.field);
        else if (state.maxed(selected.field)) buyTurrets(selected.field);
        else upgradeField(selected.field);
    }
    else if (selected.structure === 'house') upgradeHouse();
});
tapBtn('panel-close', () => select(null));
tapBtn('btn-map', () => {
    if (mapView) {
        leaveMap();
        sfx.play('ui');
    } else enterMap();
});
tapBtn('btn-settings', () => {
    sfx.play('open');
    $('settings').classList.remove('hidden');
});
for (const id of ['btn-settings-close', 'btn-settings-x']) tapBtn(id, () => {
    sfx.play('close');
    $('settings').classList.add('hidden');
});

// ---------- El ovni ----------
// Cinemática del mapa (la usa el prólogo; con locked se bloquea el control)
// ¿En una cinemática? (el prólogo en el mapa y las visitas del trigo mágico: sin mover la cámara ni tocar nada)
const inCine = () => document.body.classList.contains('cine');

// Sin nubes delante con la tienda abierta
function shopClouds() {
    const clear = !$('ufo-shop').classList.contains('hidden') || !$('well').classList.contains('hidden') || !!wellCine; // (el pozo está en el borde: las nubes le pasan por delante)
    farm.cloudMesh.visible = farm.cloudHull.visible = !clear;
}

// La casa con lo que lleva puesto de la tienda (colores de tejado, fachada, puerta y marcos)
function applyLook() {
    const colors = {};
    for (const [slot, id] of Object.entries(state.home.look)) colors[slot] = SHOP_ITEMS[id].color;
    farm.byId.house.setLook(colors);
    if (farm.plot) farm.plot.setPlaced(state.home.placed);
}

// La cámara encuadra en la mitad de arriba (la tienda tapa la de abajo) un punto de la parcela
function frameShop(x, z, zoom) {
    // (el desplazamiento, ya en el mundo: si no, podría caer fuera de la parcela)
    const w = toWorld(x, z);
    rigFocus(w.x + 4 * zoom, w.z + 4 * zoom, w.y);
    rig.zoomTarget = zoom;
}

// ---------- Tienda para personalizar la casa ----------
// La lleva el mercader (con su máscara). Hoja abajo con él y tus monedas de oro; arriba se ve la
// casa (la cámara la encuadra) y cada cambio se ve en directo. Secciones CASA y PARCELA.
const shop = { tab: SHOP[0].id, cat: SHOP[0].cats[0].id };
const ZORG = {
    hello: [
        L('FELLOW HUMAN! I ALSO DO HOUSES. VERY HUMAN HOUSES.', '¡COMPAÑERO HUMANO! TAMBIÉN HAGO CASAS. CASAS MUY HUMANAS.'),
        L('GOLD COINS ONLY. 100% REAL GOLD. DO NOT GET THEM WET.', 'SOLO MONEDAS DE ORO. ORO 100% AUTÉNTICO. NO LAS MOJES.'),
        L('YOUR HOUSE IS... CUTE. LET ME FIX IT.', 'TU CASA ES... MONA. DÉJAME ARREGLARLA.'),
    ],
    poor: L('NOT ENOUGH GOLD, FELLOW HUMAN.', 'TE FALTA ORO, COMPAÑERO HUMANO.'),
    soon: L('STILL BUILDING THAT ONE... COME BACK SOON.', 'ESO AÚN LO ESTOY FABRICANDO... VUELVE PRONTO.'),
    thanks: L('A VERY HUMAN CHOICE!', '¡UNA ELECCIÓN MUY HUMANA!'),
};
const hex = (c) => `#${c.toString(16).padStart(6, '0')}`;

function say(text, warn = false) {
    $('ufo-line').textContent = text;
    const t = $('ufo-line').parentElement;
    t.classList.remove('warn');
    if (warn) {
        void t.offsetWidth;
        t.classList.add('warn');
    }
}

function openShop() {
    if (mode !== 'farm' || inCine() || FARM.house.hidden || !state.open('shop') || !state.houseMaxed) return;
    closeSheets('ufo-shop');
    if (!state.ufo.met) {
        state.ufo.met = true;
        state.save();
        refreshUfoSign();
    }
    select(null);
    sfx.play('open');
    const h = farm.byId.house;
    if (shop.tab === 'house') frameShop(h.def.x, h.def.z, 0.72);
    else frameShop(15, -15, 1.5);
    say(ZORG.hello[(Math.random() * ZORG.hello.length) | 0]);
    renderShop();
    const el = $('ufo-shop');
    el.classList.remove('hidden', 'in');
    void el.offsetWidth;
    el.classList.add('in');
}

function renderShop() {
    $('ufo-coins').textContent = state.items.gold;
    const sec = SHOP.find((x) => x.id === shop.tab);
    if (!sec.cats.some((c) => c.id === shop.cat)) shop.cat = sec.cats[0].id;
    $('ufo-tabs').innerHTML = SHOP.map((x) => `<button class="ufo-tab${x.id === shop.tab ? ' on' : ''}" data-tab="${x.id}">${x.name}</button>`).join('');
    $('ufo-cats').innerHTML = sec.cats.map((c) => `<button class="ufo-cat${c.id === shop.cat ? ' on' : ''}${c.soon ? ' soon' : ''}" data-cat="${c.id}">${c.name}</button>`).join('');
    const cat = sec.cats.find((c) => c.id === shop.cat);
    $('ufo-items').innerHTML = cat.items.map((it) => {
        const owned = state.owns(it.id), on = cat.slot ? state.home.look[cat.slot] === it.id : state.home.placed.includes(it.id);
        const [c1, c2] = Array.isArray(it.color) ? it.color : [it.color ?? it.ico, it.color ?? it.ico];
        const n = state.itemCost(it.id).gold || 0, short = !owned && !cat.soon && state.items.gold < n;
        const tag = cat.soon ? `${n}<span class="ico gold-ico"></span> · ${L('SOON', 'PRONTO')}`
            : on ? L('ON', 'PUESTO') : owned ? L('WEAR', 'PONER') : `${n}<span class="ico gold-ico"></span>`;
        return `<button class="shop-card${on ? ' on' : ''}${cat.soon ? ' soon' : ''}${short ? ' short' : ''}" data-id="${it.id}" id="shop-${it.id}">`
            + `<i class="swatch" style="--c1:${hex(c1)};--c2:${hex(c2)}"></i><b>${it.name}</b><em>${tag}</em></button>`;
    }).join('');
}

$('ufo-shop').addEventListener('click', (e) => {
    e.stopPropagation();
    const t = e.target.closest('[data-tab], [data-cat], [data-id]');
    if (!t) return;
    if (t.dataset.tab) {
        shop.tab = t.dataset.tab;
        shop.cat = SHOP.find((x) => x.id === shop.tab).cats[0].id;
        sfx.play('ui');
        // CASA: la casa de cerca; PARCELA: toda la parcela
        const h = farm.byId.house;
        if (shop.tab === 'house') frameShop(h.def.x, h.def.z, 0.72);
        else frameShop(15, -15, 1.5);
        return renderShop();
    }
    if (t.dataset.cat) {
        shop.cat = t.dataset.cat;
        sfx.play('ui');
        return renderShop();
    }
    const it = SHOP_ITEMS[t.dataset.id];
    if (it.cat.soon) return sfx.play('deny'), say(ZORG.soon, true);
    const had = state.owns(it.id);
    if (!state.buyOrWear(it.id)) return sfx.play('deny'), say(ZORG.poor, true);
    applyLook();
    // Lo de la parcela: la cámara va a su hueco para verlo aparecer
    if (it.at) {
        frameShop(it.at.x, it.at.z, 0.9);
        if (state.home.placed.includes(it.id)) for (let k = 0; k < 4; k++) farmFx.burst(it.at.x + (Math.random() - 0.5) * 2, 0.3, it.at.z + (Math.random() - 0.5) * 2, 8, [THEME.dust, 0x7dff4a, 0xffffff], { speed: 2.4, up: 2.4, size: 0.14, ttl: 0.6 });
    } else farm.byId.house.select();
    sfx.play(had ? 'tab' : 'buy');
    if (!had) {
        say(ZORG.thanks);
        merchantDeal($('ufo-shop'), $('ufo-coins'));
    }
    updateCounts();
    renderShop();
});
$('ufo-shop').addEventListener('pointerdown', (e) => e.stopPropagation());
tapBtn('ufo-close', () => {
    sfx.play('close');
    $('ufo-shop').classList.add('hidden');
    rig.zoomTarget = 1;
});

// ---------- Comerciante ----------
// Su reloj (en las pruebas, fuera salvo que DEBUG diga otra cosa). Cuando llega o se va, su ovni
// disfrazado de coche entra o sale por el surco (si se está en el mapa, con aviso)
for (const d of MERCHANTS) farm.village.byId[d.id].setPresent(clocks[d.id].here, false);
// Brillos de las sorpresas (la moneda, el cofre)
farm.onSparkle = (p) => farmParticles.spawn(p.x + (Math.random() - 0.5), p.y + 0.6 + Math.random() * 0.6, p.z + (Math.random() - 0.5), 0, 1.2, 0, 0.12, 0.6, Math.random() < 0.5 ? 0xffffff : 0xffe03a, 0);
let merchantArrived = 0, merchantNews = null, marketOn = false, dbgHerald = null;
// Cada mercader: cuando llega o se va, su nave entra o sale (si se está en el mapa, con aviso)
function updateMerchant(dt) {
    for (const d of MERCHANTS) {
        const here = clocks[d.id].here, v = farm.village.byId[d.id];
        if (here === v.present) continue;
        v.setPresent(here, farm.introT > 2);
        if (here) {
            merchantArrived = 20; // (sus carteles laten un rato)
            state.ordersFor(clocks[d.id].visit, d.id); // (al llegar cuenta cómo fue la anterior: ánimo, racha)
        }
        const rare = here && rareVisit(clocks[d.id].visit);
        v.setRare(rare);
        syncMerchantLife();
        if (here && mode !== 'farm') merchantNews = d.id; // (se avisa al volver a la granja)
        if (mode === 'farm' && farm.introT > 2) {
            stage(here ? `${d.name}: ${L('HERE!', '¡HA LLEGADO!')}` : `${d.name}: ${L('LEFT', 'SE HA IDO')}`,
                rare ? L('PARTYING: PAYS MORE GOLD!', 'VIENE DE FIESTA: ¡PAGA MÁS ORO!') : here && state.merchants[d.id].gift !== null ? L('BROUGHT YOU A GIFT', 'TE HA TRAÍDO UN REGALO') : here ? `${L('WANTS', 'QUIERE')} ${CROPS[d.fav].name}` : L('WILL BE BACK', 'VOLVERÁ'), true);
            sfx.vehicle(d.vehicle, here);
        }
        if (!here && curM === d.id && !$('merchant').classList.contains('hidden')) renderMerchant();
        updateCounts();
    }
    // Antes de llegar, su sombra recorre su surco (los últimos 25 s)
    for (const d of MERCHANTS) {
        const left = clocks[d.id].left, v = farm.village.byId[d.id];
        v.soon = dbgHerald === d.id ? 1 : !clocks[d.id].here && left !== null && left < 25 ? 1 - left / 25 : 0;
    }
    // Día de mercado: vienen todos, con farolillos por el cráter (y pagan más)
    const mk = marketNow();
    if (mk !== marketOn) {
        marketOn = mk;
        farm.village.setMarket(mk);
        if (mk && mode === 'farm' && farm.introT > 2) {
            stage(L('MARKET DAY!', '¡DÍA DE MERCADO!'), L('ALL THE MERCHANTS, PAYING MORE', 'TODOS LOS MERCADERES, PAGANDO MÁS'));
            sfx.play('market');
        }
    }
    merchantArrived = Math.max(0, merchantArrived - dt);
    merchantSign.classList.toggle('arrived', merchantArrived > 0 && MERCHANTS.some((d) => clocks[d.id].here));
    if (merchantNews && mode === 'farm') {
        const d = MERCHANT_BY_ID[merchantNews];
        merchantNews = null;
        stage(`${d.name}: ${L('HERE!', '¡HA LLEGADO!')}`, `${L('WANTS', 'QUIERE')} ${CROPS[d.fav].name}`, true);
    }
    // Con alguien en el pueblo: una columna de humo alta sale de la hoguera (se ve desde todo el valle)
    const F = farm.village.fire;
    if (farm.village.anyone && Math.random() < dt * 6) {
        const w = vWorld(F.x + (Math.random() - 0.5) * 0.4, F.z + (Math.random() - 0.5) * 0.4, 1.2 + Math.random() * 0.6);
        farmParticles.spawn(w.x, w.y, w.z, 0.3 + Math.random() * 0.3, 2.4, 0.2, 0.6 + Math.random() * 0.3, 5, Math.random() < 0.5 ? 0xd8d4cc : 0xb8b2a8, -0.05);
    }
    // Las naves levantan polvo y tierra al ir por su surco
    for (const v of farm.village.visitors) {
        if (!v.gliding || Math.random() > dt * 30) continue;
        const w = vWorld(v.dust.x + (Math.random() - 0.5) * 1.6, v.dust.z + (Math.random() - 0.5) * 1.6, v.dust.y);
        farmParticles.burst(w.x, w.y, w.z, 3, [THEME.dust, 0x8a5a34, 0xa8885a], { speed: 1.6, up: 1.4, size: 0.14, ttl: 0.6 });
    }
}

// Hoja de un mercader: arriba, una pestaña por cada uno (los que están, en color; los demás, con
// lo que les falta); él, sus monedas, su confianza, cuánto le queda, sus encargos y su tienda
function openMerchant(id = curM) {
    if (mode !== 'farm' || inCine()) return;
    closeSheets('merchant');
    // (id 'town': el pueblo y sus mejoras)
    mTown = id === 'town';
    if (!mTown) curM = id;
    id = curM;
    select(null);
    sfx.play('open');
    const v = farm.village.byId[id], was = !$('merchant').classList.contains('hidden');
    if (!was) mView = 'orders';
    rig.zoomTarget = 0.85;
    if (mTown) merchantSay(L('EVERYTHING YOU BUY FROM THE MERCHANTS ENDS UP HERE.', 'TODO LO QUE COMPRAS A LOS MERCADERES ACABA AQUÍ.'));
    else merchantSay(v.open ? merchantHello(id) : MERCHANT.lines.away);
    renderMerchant();
    const el = $('merchant');
    if (!was) {
        el.classList.remove('hidden', 'in');
        void el.offsetWidth;
        el.classList.add('in');
    }
    frameMerchant();
}
// La cámara, con el mercader elegido en el centro de lo que deja libre el menú (a la derecha)
function frameMerchant() {
    const v = farm.village.byId[curM], w = mTown ? vWorld(VILLAGE.cx, VILLAGE.cz) : vWorld(v.spot.x, v.spot.z), el = $('merchant');
    const dock = el.classList.contains('hidden') ? 0 : el.offsetWidth;
    const shift = (dock / innerWidth) * rig.halfWidth * rig.zoomTarget; // (en el mundo, hacia la izquierda de la pantalla)
    rigFocus(w.x - Math.cos(rig.yaw) * shift, w.z + Math.sin(rig.yaw) * shift, w.y);
}
addEventListener('resize', () => { if (!$('merchant').classList.contains('hidden')) frameMerchant(); });

function merchantSay(text, warn = false) {
    $('merchant-line').textContent = text;
    const t = $('merchant-line').parentElement;
    t.classList.remove('warn');
    if (warn) {
        void t.offsetWidth;
        t.classList.add('warn');
    }
}

// Lo que dice al abrir su hoja: según la confianza (te reconoce), su ánimo o su regalo; al
// principio, a veces, se presenta
function merchantHello(id) {
    const M = state.merchants[id], lv = state.trustOf(id), pick = (a) => a[(Math.random() * a.length) | 0];
    if (M.gift !== null) return L('I BROUGHT YOU A GIFT! FOR BEING SO RELIABLE.', '¡TE HE TRAÍDO UN REGALO! POR SER TAN FORMAL.');
    if (MOOD_LINES[M.mood] && Math.random() < 0.6) return MOOD_LINES[M.mood];
    if (lv <= 2 && Math.random() < 0.5) return MERCHANT_BY_ID[id].intro;
    return pick(HELLO[lv - 1]);
}

// Lo que se ve de su vida en el mapa: cada puesto según su confianza, su ánimo y el pueblo (lo
// construido en su nivel y lo comprado, cada cosa en su sitio). lv: el nivel a enseñar (en la
// cinemática de una compra, primero el de antes). Devuelve lo que acaba de aparecer
function syncMerchantLife(pop = true, lv = state.villageLevel) {
    for (const d of MERCHANTS) {
        const v = farm.village.byId[d.id];
        v.setLevel(state.trustOf(d.id));
        v.setMood(state.merchants[d.id].mood);
    }
    const out = farm.setTownLevel(lv, state.village, pop);
    for (const c of Object.values(clocks)) c.stayK = state.perks.grove ? TOWN_PERKS.grove.stay : 1;
    farm.village.setResidents(residentsAt(lv)); // (un vecino más por nivel)
    return out;
}
// ¿Sube de nivel el pueblo? (con su aviso, lo que construye, su ventaja y su oro)
function villageUpText(up) {
    const V = VILLAGE_LEVELS[up.lv];
    return [V.name, `${V.build}${V.perk ? ` · ${PERK_TEXT[V.perk]}` : ''}${up.gold ? ` · +${up.gold} ${L('GOLD', 'DE ORO')}` : ''}`];
}
function merchantNews2() {
    const up = state.checkVillage();
    if (up) {
        stage(...villageUpText(up));
        sfx.play('village');
        updateCounts(true);
    }
}
syncMerchantLife(false);
// El retrato de cada uno, de su color (el sprite es el del primero, verde)
const hueOf = (c) => Math.round((new THREE.Color(c).getHSL({}).h - new THREE.Color(0x7dff4a).getHSL({}).h) * 360);

const KIND_ICON = { basket: '+', urgent: '!', special: '*' }; // (su ficha: un signo en su color)
const KIND_TAG = { basket: L('COMBO', 'COMBINADO'), urgent: L('URGENT', 'URGENTE'), special: L('SPECIAL', 'ESPECIAL') };
// El medidor de felicidad: cinco caras (de muy triste a muy feliz); sale de su ánimo, su racha y si
// está celoso
const FACES = ['face0', 'face1', 'face2', 'face3', 'face4']; // (sprites de PixelArt.js)
const MOOD_WORDS = [L('UPSET', 'DISGUSTADO'), L('SAD', 'TRISTE'), L('CALM', 'TRANQUILO'), L('HAPPY', 'CONTENTO'), L('THRILLED', 'ENCANTADO')];
function moodScore(id) {
    const M = state.merchants[id], s = { serious: -1, neutral: 0, happy: 1 }[M.mood] ?? 0;
    return Math.max(-2, Math.min(2, s + (M.streak % GIFT_EVERY >= 2 ? 1 : 0) - (M.jealous ? 1 : 0)));
}
function renderMerchant() {
    const id = curM, def = MERCHANT_BY_ID[id], v = farm.village.byId[id], clock = clocks[id];
    // La lista: primero, algo aparte, el pueblo; luego cada mercader con su favorito y cuándo se va
    // (si está) o cuándo vuelve (si no)
    // (un retrato por mercader, con su color; el tiempo, debajo, solo en minutos para que no cambie cada segundo)
    setHtml($('merchant-tabs'), `<button data-tab="town" class="m-tab m-town here${mTown ? ' on' : ''}" title="${L('YOUR VILLAGE', 'TU PUEBLO')}" aria-label="${L('YOUR VILLAGE', 'TU PUEBLO')}"><i class="m-face"></i></button>` + MERCHANTS.map((d) => {
        const here = farm.village.byId[d.id].open, left = clocks[d.id].left;
        const when = left === null ? '' : `${here ? L('LEAVES', 'SE VA') : L('BACK', 'VUELVE')} ${fmt(left)}`;
        return `<button data-tab="${d.id}" class="m-tab${d.mother ? ' m-mother' : ''}${d.id === id && !mTown ? ' on' : ''}${here ? ' here' : ''}${merchantCan(d.id) ? ' can' : ''}" title="${d.name}${when ? ` · ${when}` : ''}" aria-label="${d.name}"><i class="m-face" style="filter:hue-rotate(${hueOf(d.skin)}deg)"></i>${ico(CROPS[d.fav].icon)}</button>`;
    }).join(''));
    $('merchant').classList.toggle('town-on', mTown);
    if (mTown) return renderTown();
    setHtml($('merchant-village'), '');
    $('merchant-name').textContent = def.name;
    document.querySelector('#merchant .merchant-portrait').style.filter = `hue-rotate(${hueOf(def.skin)}deg)`;
    const here = v.open, M = state.merchants[id], lv = state.trustOf(id);
    // Su amistad (nivel, puntos y barra hasta el siguiente, racha hacia el regalo) y su felicidad
    const from = TRUST[lv - 1], to = TRUST[lv], k = to === undefined ? 1 : (M.trust - from) / (to - from), mood = moodScore(id);
    // (dos filas: la amistad; y su cara de ahora con su palabra y la racha hacia el regalo)
    const st = M.streak % GIFT_EVERY;
    setHtml($('merchant-trust'), `<div class="t-row"><span class="trust-name">${LEVEL_NAMES[lv - 1]}</span><span class="pips">${[1, 2, 3, 4, 5].map((i) => `<i class="pip${i <= lv ? ' on' : ''}"></i>`).join('')}</span>`
        + `<span class="trust-bar"><i style="width:${Math.round(k * 100)}%"></i></span></div>`
        + `<div class="t-row"><span class="mood"><i class="ico ${FACES[mood + 2]}-ico on"></i>${MOOD_WORDS[mood + 2]}</span>`
        + `<span class="t-streak">${L('GIFT IN', 'REGALO EN')} <span class="pips">${Array.from({ length: GIFT_EVERY }, (_, i) => `<i class="pip${i < st ? ' on' : ''}"></i>`).join('')}</span></span></div>`);
    const stock = state.stock(clock.visit, id), mine = stock.filter((d) => state.collects(d)).length;
    const orders = here ? state.ordersFor(clock.visit, id).map((o, i) => ({ o, i })) : [];
    // (cada pestaña con su punto verde si hay algo que hacer en ella: entregar o comprar)
    const canSell = here && (M.gift !== null || orders.some(({ o }) => state.canDeliver(o))), canBuy = here && stock.some((d) => state.canBuy(clock.visit, d, id));
    setHtml($('merchant-view'), `<button data-view="orders" class="nb-tab${mView === 'orders' ? ' on' : ''}${canSell ? ' can' : ''}">${L('ORDERS', 'ENCARGOS')} ${here ? `${orders.filter(({ o }) => o.done).length}/${orders.length}` : ''}</button>`
        + `<button data-view="rare" class="nb-tab${mView === 'rare' ? ' on' : ''}${canBuy ? ' can' : ''}">${L('RARE THINGS', 'COSAS RARAS')} ${mine}/${stock.length}</button>`);
    if (mView === 'rare') return setHtml($('merchant-orders'), shopHtml(id, here));
    if (!here) {
        setHtml($('merchant-orders'), `<div class="merchant-away">${L('NOT HERE RIGHT NOW. EACH MERCHANT COMES WHEN THEY PLEASE, WITH NEW ORDERS.', 'AHORA NO ESTÁ. CADA MERCADER VIENE CUANDO QUIERE, CON ENCARGOS NUEVOS.')}</div>`);
        return;
    }
    let html = M.jealous || M.market ? `<div class="merchant-sub">${M.market ? `${L('MARKET DAY', 'DÍA DE MERCADO')} x${MARKET.pay}` : ''}${M.market && M.jealous ? ' · ' : ''}${M.jealous ? L('JEALOUS: PAYS MORE TO WIN YOU BACK', 'CELOSO: PAGA MÁS PARA RECUPERARTE') : ''}</div>` : '';
    html += M.gift === null ? '' : `<div class="order card gift ready"><span class="o-badge"><i class="o-chip">?</i></span><span class="o-want">${typeof M.gift === 'number' ? `${ico('gold')}<b>+${M.gift}</b>` : `<b>${DECOR_BY_ID[M.gift].name}</b>`}</span><span class="o-act"><button data-gift="1">${L('OPEN GIFT', 'ABRIR REGALO')}</button></span></div>`;
    // Los encargos, como tarjetas de tres columnas (tipo | qué pide, con lo que tienes | pago y
    // botón): todas iguales; las hechas, finas y al final
    html += [...orders.filter(({ o }) => !o.done), ...orders.filter(({ o }) => o.done)].map(({ o, i }) => {
        const can = state.canDeliver(o), want = orderWants(o), need = Math.max(...Object.entries(want).map(([c, n]) => n - state.items[c]));
        const label = o.done ? L('DONE', 'HECHO') : can ? L('DELIVER', 'ENTREGAR') : `${L('NEED', 'FALTAN')} ${need}`;
        const late = o.until && Date.now() >= o.until, left = o.until ? (o.until - Date.now()) / 1000 : 0;
        const badge = `<span class="o-badge" title="${o.kind ? KIND_TAG[o.kind] : ''}">${o.kind ? `<i class="o-chip">${KIND_ICON[o.kind]}</i>` : ''}${o.kind === 'urgent' && !o.done ? `<small class="${!late && left < 20 ? 'hurry' : ''}">${late ? L('LATE', 'TARDE') : fmt(left)}</small>` : ''}</span>`;
        const pay = o.done ? o.paid || o.gold : state.payOf(o), mult = o.kind === 'urgent' && !o.done && !late ? `<small>x${URGENT.pay}</small>` : '';
        if (o.done) return `<div class="order card done${o.kind ? ` ${o.kind}` : ''}" id="order-${i}">${badge}<span class="o-want">${Object.entries(want).map(([c, n]) => `${ico(CROPS[c].icon)}<b>${n}</b>`).join('')}</span><span class="o-act"><span class="order-pay">${ico('gold')}<b>+${pay}</b></span><button data-i="${i}" disabled>✔</button></span></div>`;
        return `<div class="order card${o.kind ? ` ${o.kind}` : ''}${can ? ' ready' : ''}${late ? ' late' : ''}" id="order-${i}">${badge}`
            + `<span class="o-want">${Object.entries(want).map(([c, n]) => `<span class="o-crop">${ico(CROPS[c].icon)}<b>${n}</b><small class="${state.items[c] >= n ? 'ok' : 'short'}">${Math.min(state.items[c], 9999)}/${n}</small></span>`).join('')}</span>`
            + `<span class="o-act"><span class="order-pay">${ico('gold')}<b>+${pay}</b>${mult}${o.reward ? `<small class="o-reward">+ ${DECOR_BY_ID[o.reward].name}</small>` : ''}</span><button data-i="${i}"${!can ? ' disabled' : ''}>${label}</button></span></div>`;
    }).join('');
    setHtml($('merchant-orders'), html);
}
// Mientras se tiene pulsado algo del menú no se rehace (si no, el botón cambiaría bajo el cursor y el
// clic se perdería); al soltar, lo pendiente, justo después del clic
let merchantDown = false;
$('merchant').addEventListener('pointerdown', () => (merchantDown = true));
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => {
    if (!merchantDown) return;
    merchantDown = false;
    setTimeout(() => !$('merchant').classList.contains('hidden') && renderMerchant(), 60);
});

// Lo que piden entre todos los que están (y lo que tienes de cada cosa)
function wantsHtml() {
    const need = {};
    for (const d of MERCHANTS) {
        if (!farm.village.byId[d.id].open) continue;
        for (const o of state.ordersFor(clocks[d.id].visit, d.id)) if (!o.done) for (const [c, n] of Object.entries(orderWants(o))) need[c] = (need[c] || 0) + n;
    }
    const list = Object.entries(need);
    if (!list.length) return '';
    return `<div class="merchant-wants"><span>${L('ALL ORDERS', 'LO QUE PIDEN')}</span>${list.map(([c, n]) => `<i class="${state.items[c] >= n ? 'ok' : ''}">${ico(CROPS[c].icon)}${state.items[c]}/${n}</i>`).join('')}</div>`;
}

// Su tienda: sus objetos raros (decoran el pueblo; la nave madre, además, uno exclusivo de esa
// visita); sin él, se ven pero no se compran
function shopHtml(id, open) {
    // (en su vitrina: un panel morado con borde dorado y su brillo)
    // (plegada si ya lo tienes todo)
    const stock = state.stock(clocks[id].visit, id);
    return `<div class="rare-shop">${open ? '' : `<div class="merchant-away">${L('ONLY SOLD WHILE THEY ARE HERE.', 'SOLO LAS VENDE MIENTRAS ESTÁ AQUÍ.')}</div>`}` + stock.map((d) => {
        const it = DECOR_BY_ID[d], have = state.collects(it.id), price = state.decorPrice(it.id), short = state.items.gold < price;
        return `<div class="order shop${have ? ' done' : ''}${it.exclusive ? ' party' : ''}">${it.exclusive ? `<em class="order-tag">${L('TODAY ONLY', 'SOLO HOY')}</em>` : ''}<span class="order-want"><b>${it.name}</b><small class="o-where">${WHERE[it.where]}</small></span><span class="order-pay">${ico('gold')}<b>${price}</b></span><button data-buy="${it.id}"${have || short || !open ? ' disabled' : ''}>${have ? L('YOURS', 'TUYO') : L('BUY', 'COMPRAR')}</button></div>`;
    }).join('') + '</div>';
}

// Arriba del todo, el pueblo: su nivel, cuánto tiene y la barra hasta el siguiente
// La hoja del pueblo: su nivel (uno cada 5 cosas compradas), lo que falta para el siguiente y, nivel
// a nivel, lo que construye, su oro y su ventaja (los conseguidos, con su sello verde)
function renderTown() {
    const n = state.village.length, lv = state.villageLevel, cur = VILLAGE_LEVELS[lv], max = VILLAGE_LEVELS.length - 1;
    const k = lv >= max ? 1 : (n - lv * PER_LEVEL) / PER_LEVEL;
    $('merchant-name').textContent = `${L('YOUR VILLAGE', 'TU PUEBLO')}: ${cur.name}`;
    document.querySelector('#merchant .merchant-portrait').style.filter = '';
    setHtml($('merchant-trust'), `<div class="t-row"><span class="trust-name">${L('LV', 'NV')} ${lv}/${max}</span>`
        + `<span class="trust-bar"><i style="width:${Math.round(Math.min(1, k) * 100)}%"></i></span><span class="trust-name">${n}/${ALL_DECOR.length}</span></div>`);
    setHtml($('merchant-view'), '');
    const steps = VILLAGE_LEVELS.slice(1).map((V, i) => {
        const L1 = i + 1, done = L1 <= lv, nx = L1 === lv + 1;
        const tag = done ? `<span class="tw-tag ok">✓ ${L('DONE', 'CONSEGUIDO')}</span>`
            : nx ? `<span class="tw-tag">${L('MISSING', 'FALTAN')} ${L1 * PER_LEVEL - n}</span>` : `<span class="tw-tag">${ico('lock')}${L1 * PER_LEVEL}</span>`;
        const bar = nx ? `<i class="tw-bar"><b style="width:${Math.round(Math.min(1, k) * 100)}%"></b></i>` : '';
        return `<div class="tw-step${done ? ' done' : nx ? ' next' : ''}"><b>${L1}. ${V.name}</b>${tag}<em>${ico('gold')}${V.gold}</em>`
            + `<small class="tw-build">${V.build}${V.perk ? `<span class="tw-perk-l">${PERK_TEXT[V.perk]}</span>` : ''}</small>${bar}</div>`;
    }).join('');
    setHtml($('merchant-orders'), `<p class="tw-note">${L(`EVERYTHING YOU BUY GOES TO ITS PLACE IN THE VILLAGE. EVERY ${PER_LEVEL} THINGS, THE VILLAGE GROWS A LEVEL.`, `TODO LO QUE COMPRAS VA A SU SITIO DEL PUEBLO. CADA ${PER_LEVEL} COSAS, EL PUEBLO SUBE UN NIVEL.`)}</p>`
        + `<div class="nb-lbl">${L('LEVELS', 'NIVELES')}</div><div class="tw-steps">${steps}</div>`);
    setHtml($('merchant-village'), '');
}
// Las ventajas del pueblo (en su nivel: content/merchants.js: PERK_LEVEL)
const PERK_TEXT = { market: L('ORDERS PAY +20%', 'LOS ENCARGOS PAGAN +20%'), park: L('+1 TRUST PER DELIVERY', '+1 DE CONFIANZA POR ENTREGA'), tech: L('WISHES 25% CHEAPER', 'DESEOS UN 25% MÁS BARATOS'), grove: L('MERCHANTS STAY LONGER', 'LOS MERCADERES SE QUEDAN MÁS') };

$('merchant').addEventListener('click', (e) => {
    e.stopPropagation();
    const id = curM, visit = clocks[id].visit, tb = e.target.closest('button[data-tab]'), gb = e.target.closest('button[data-gift]'), bb = e.target.closest('button[data-buy]');
    if (tb) return openMerchant(tb.dataset.tab);
    const vb = e.target.closest('button[data-view]');
    if (vb) {
        mView = vb.dataset.view;
        sfx.play('ui');
        return renderMerchant();
    }
    if (gb) {
        const g = state.claimGift(id);
        if (g === null) return;
        sfx.play('gift');
        merchantSay(L('ENJOY IT, FRIEND!', '¡QUE LO DISFRUTES, AMIGO!'));
        merchantDeal($('merchant'));
        updateCounts(true);
        if (typeof g !== 'number') return townShow(g); // (un objeto: se ve dónde va)
        syncMerchantLife();
        return renderMerchant();
    }
    if (bb) {
        if (!state.buy(visit, bb.dataset.buy, id)) return sfx.play('deny'), merchantSay(MERCHANT.lines.short, true);
        sfx.play('buy');
        merchantSay(L('GOOD CHOICE! IT IS ALREADY IN THE VILLAGE.', '¡BUENA ELECCIÓN! YA ESTÁ EN EL PUEBLO.'));
        merchantDeal($('merchant'), $('gold-count'));
        updateCounts(true);
        return townShow(bb.dataset.buy); // (se ve dónde va)
    }
    const b = e.target.closest('button[data-i]');
    if (!b) return;
    const res = state.deliver(visit, Number(b.dataset.i), id);
    if (!res) return sfx.play('deny'), merchantSay(MERCHANT.lines.short, true);
    sfx.play('sell');
    merchantSay(res.all ? MERCHANT.lines.done : MERCHANT.lines.thanks);
    const r = b.getBoundingClientRect();
    for (let k = 0; k < 3; k++) setTimeout(() => flyItem('gold', r.x + r.width / 2, r.y, $('gold-count'), () => {}), k * 90);
    merchantDeal($('merchant'));
    if (res.levelUp) {
        stage(`${L('TRUST LEVEL', 'CONFIANZA NIVEL')} ${res.levelUp}`, LEVEL_NAMES[res.levelUp - 1]);
        sfx.play('bounceGet');
    }
    updateCounts(true);
    if (res.reward) return void setTimeout(() => townShow(res.reward), res.levelUp ? 1400 : 300); // (su premio: se ve dónde va)
    syncMerchantLife();
    renderMerchant();
});
$('merchant').addEventListener('pointerdown', (e) => e.stopPropagation());

// ---------- El pozo de los deseos ----------
// Su hoja: lo que cuesta una moneda, la tirada (la moneda cae al pozo, sube la luz del color de la
// rareza y sale la pieza nueva) y todo lo que aún puede salir, por rarezas
const WELL_LINES = [
    L('THROW A COIN AND MAKE A WISH. A WEAPON WISH.', 'ECHA UNA MONEDA Y PIDE UN DESEO. UN DESEO CON ARMAS.'),
    L('THE WELL KNOWS WHAT YOU NEED. MORE OR LESS.', 'EL POZO SABE LO QUE NECESITAS. MÁS O MENOS.'),
    L('SPLASH! SOMETHING SHINY IS DOWN THERE.', '¡CHOF! AHÍ ABAJO HAY ALGO QUE BRILLA.'),
];
let wellResult = null;
function openWell() {
    if (mode !== 'farm' || inCine()) return;
    closeSheets('well');
    select(null);
    sfx.play('open');
    rig.zoomTarget = 0.8;
    $('well-line').textContent = WELL_LINES[(Math.random() * WELL_LINES.length) | 0];
    wellResult = null;
    renderWell();
    const el = $('well');
    el.classList.remove('hidden', 'in');
    void el.offsetWidth;
    el.classList.add('in');
    frameWell();
}
// La cámara, con el pozo en el centro de lo que deja libre su hoja (a la derecha)
function frameWell() {
    const w = toWorld(135, 17), el = $('well');
    const dock = el.classList.contains('hidden') ? 0 : el.offsetWidth;
    const shift = (dock / innerWidth) * rig.halfWidth * rig.zoomTarget;
    rigFocus(w.x - Math.cos(rig.yaw) * shift, w.z + Math.sin(rig.yaw) * shift, w.y);
}
addEventListener('resize', () => { if (!$('well').classList.contains('hidden')) frameWell(); });

function renderWell() {
    const pool = state.wishPool(), cost = state.wishCost(), busy = farm.well.busy, r = wellResult;
    $('well-gold').textContent = state.items.gold;
    const hex = (t) => '#' + t.color.toString(16).padStart(6, '0');
    // Por rareza: las que hay, las que llevas y lo probable que es (su peso entre todo lo que puede salir)
    const total = pool.reduce((n, p) => n + p.tier.w, 0) || 1;
    const tiers = TIERS.map((t) => {
        const all = pool.filter((p) => p.tier === t);
        return { t, all, have: all.filter((p) => state.ownsGear(p.kind, p.id)).length, odds: all.length * t.w / total };
    });
    const got = tiers.reduce((n, x) => n + x.have, 0), size = pool.length;
    const fresh = pool.filter((p) => !state.ownsGear(p.kind, p.id)).reduce((n, p) => n + p.tier.w, 0) / total;
    const pct = (x) => `${Math.round(x * 100)}%`, back = Math.ceil(cost * WELL.refund);
    const b = $('well-wish');
    b.disabled = busy || !size || state.items.gold < cost;
    b.innerHTML = !size ? L('NOTHING LEFT TO WISH FOR', 'YA NO QUEDA NADA QUE PEDIR')
        : `${ico('gold')}${L('THROW THE COIN', 'ECHAR LA MONEDA')}`;
    // Arriba: lo último que ha salido (si acaba de salir algo, en pequeño) y, siempre, el boleto del
    // próximo deseo (su número, lo que puede tocar de cada rareza, la letra pequeña y el precio
    // troquelado en la matriz)
    $('well-result').innerHTML = (r ? `<div class="well-card${r.dup ? ' dup' : ''}" data-tier="${r.tier.id}" style="--tier:${hex(r.tier)}"><img alt="" src="${gearArt(r.kind, r.it)}"><b>${r.it.name}</b><em>${r.tier.name}</em><small>${r.dup ? `${L('DUPLICATE', 'REPETIDA')}: +${r.refund} ${L('GOLD BACK', 'DE ORO DE VUELTA')}` : r.it.desc}</small></div>` : '')
        + `<div class="well-ticket"><div class="wt-main"><h3>${L('WISH', 'DESEO')} Nº ${(state.arsenal.wishes | 0) + 1}</h3>`
        + tiers.map(({ t, odds }) => `<div class="wt-odd" style="--tier:${hex(t)}"><i class="gem"></i><span>${t.name}</span><i class="dots"></i><b>${pct(odds)}</b></div>`).join('')
        + `<small>${got < size ? L(`NEW PIECE: ${pct(fresh)} · IF REPEATED: ${back} GOLD BACK`, `PIEZA NUEVA: ${pct(fresh)} · SI REPITE: ${back} DE ORO DE VUELTA`) : L(`YOU HAVE THEM ALL: EACH WISH GIVES ${back} GOLD BACK`, `LAS TIENES TODAS: CADA DESEO DEVUELVE ${back} DE ORO`)}</small></div>`
        + `<div class="wt-stub${state.items.gold < cost ? ' poor' : ''}"><span>${L('PRICE', 'PRECIO')}</span><b>${cost}</b><span>${L('GOLD', 'ORO')}</span></div></div>`;
    // Debajo, en una línea, los boletos premiados de cada rareza; y el paso a armamento (para montarlas)
    $('well-list').innerHTML = `<div class="nb-lbl">${L('WINNING TICKETS', 'BOLETOS PREMIADOS')} · ${got}/${size}</div>`
        + `<div class="well-tiers">${tiers.map(({ t, all, have }) => `<div class="well-tier${have === all.length ? ' full' : ''}" data-tier="${t.id}" style="--tier:${hex(t)}" title="${t.name}"><i class="gem"></i><b>${have}<small>/${all.length}</small></b></div>`).join('')}</div>`
        + `<div class="well-go"><span>${L('PUT THEM ON IN THE ARMORY', 'MÓNTALAS EN EL ARMAMENTO')}</span><button id="well-armory" class="btn btn-small">${L('GO TO ARMORY', 'IR A ARMAMENTO')}</button></div>`;
}

// El deseo, de cine: sin tocar nada, la moneda vuela al pozo, la cámara se acerca, el pozo se
// enciende del color de lo que va a salir, la cámara se aleja con el rayo y la pieza disparada
// hacia arriba, la pieza aparece en grande en el centro, se va, se abre el menú y su hueco se
// enciende; y vuelve el control. (En las pruebas, todo mucho más rápido)
let wellCine = null;
let CINE_SPEED = CONFIG.test ? 6 : 1; // (game.cineSpeed: para verla a velocidad normal en una captura)
tapBtn('well-wish', () => {
    if (farm.well.busy || wellCine) return;
    const p = state.wish();
    if (!p) return sfx.play('deny');
    sfx.play('wishCoin');
    updateCounts(true);
    wellResult = null;
    $('well').classList.add('hidden');
    document.body.classList.add('cine', 'well-cine');
    rig.focus(135, 15);
    const art = gearArt(p.kind, p.it);
    farm.well.wish(p.tier.color, () => {
        const w = toWorld(135, 15, 0.7);
        farmParticles.burst(w.x, w.y, w.z, 24, [0xb8ecff, 0xffffff, 0x3ab8e8], { speed: 2, up: 3.4, size: 0.1, ttl: 0.7 });
        sfx.play('pop');
    }, art, CINE_SPEED);
    wellCine = { p, art, t: 0, done: new Set() };
});
// Lo comprado, de cine: se cierra el menú y, sin tocar nada, la cámara va a donde va (cerca si es
// una cosa, lejos si ocupa medio pueblo), sale con su bote y, si con ello sube de nivel el pueblo,
// otro plano con todo el pueblo y lo que se construye; y vuelve el menú
let townCine = null;
function townShow(id) {
    const before = Math.min(farm.townLv || 0, state.villageLevel), up = state.checkVillage(); // (si sube, su oro ya)
    const menu = !$('merchant').classList.contains('hidden'); // (al terminar, se vuelve a abrir si lo estaba)
    $('merchant').classList.add('hidden');
    document.body.classList.add('cine');
    drag = pan = null;
    townCine = { id, before, up, view: mView, menu, t: 0, done: new Set() };
}
// (la cámara sobre una caja del mundo: en su centro y con el zoom que la abarca)
// (con margen: lo enfocado nunca llena la pantalla)
function lookAtBox(box, min = 1.05) {
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    rigFocus(c.x, c.z, box.min.y);
    rig.zoomTarget = Math.max(min, Math.min(4.6, Math.max(size.x, size.z) / 12));
}
function lookAtTown(lv) {
    const w = vWorld(VILLAGE.cx, VILLAGE.cz);
    rigFocus(w.x, w.z, w.y);
    rig.zoomTarget = lv >= 6 ? 4.5 : lv >= 2 ? 3.0 : 2.0;
}
// Fuegos artificiales sobre el pueblo: cohetes que suben con su estela y estallan en una bola de
// chispas de su color (n cohetes, repartidos en over s y en un radio spread)
const fireworks = [];
function launchFireworks(n = 12, over = 3, spread = 26) {
    if (CONFIG.test) return;
    for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * spread;
        fireworks.push({ t: -Math.random() * over, x: VILLAGE.cx + Math.cos(a) * d, z: VILLAGE.cz + Math.sin(a) * d, y: 0.5, vy: 16 + Math.random() * 6, peak: 11 + Math.random() * 9, color: RAINBOW[(Math.random() * RAINBOW.length) | 0] });
    }
}
function updateFireworks(dt) {
    for (let i = fireworks.length - 1; i >= 0; i--) {
        const f = fireworks[i];
        f.t += dt;
        if (f.t < 0) continue;
        if (!f.up) { f.up = true; if (Math.random() < 0.3) sfx.play('fwLaunch'); }
        f.y += f.vy * dt;
        const w = vWorld(f.x, f.z, f.y);
        farmParticles.spawn(w.x, w.y, w.z, (Math.random() - 0.5) * 0.6, -2, (Math.random() - 0.5) * 0.6, 0.12, 0.35, 0xfff0b0, 0); // (la estela)
        if (f.y < f.peak) continue;
        fireworks.splice(i, 1);
        const two = Math.random() < 0.4 ? RAINBOW[(Math.random() * RAINBOW.length) | 0] : 0xffffff;
        for (let k = 0; k < 70; k++) {
            const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), s = 7 + Math.random() * 3;
            farmParticles.spawn(w.x, w.y, w.z, r * Math.cos(th) * s, u * s, r * Math.sin(th) * s, 0.22 + Math.random() * 0.12, 1.1 + Math.random() * 0.7, k % 4 ? f.color : two, 4);
        }
        const now = performance.now();
        if (now - (updateFireworks.last || 0) > 140) { updateFireworks.last = now; sfx.play('fwBoom'); }
    }
}
function updateTownCine(dt) {
    const c = townCine;
    if (!c) return;
    c.t += dt * CINE_SPEED;
    const at = (time, key) => c.t >= time && !c.done.has(key) && c.done.add(key);
    const D = DECOR_BY_ID[c.id];
    if (at(0, 'go')) {
        // (lo suyo que ya tiene sitio con el nivel de antes)
        const box = new THREE.Box3();
        for (const e of farm.village.regions[c.id] || []) if (e.lv <= c.before) box.expandByObject(e.g);
        c.none = box.isEmpty();
        if (c.none) lookAtTown(c.before);
        else lookAtBox(box);
    }
    if (at(0.9, 'show')) {
        syncMerchantLife(true, c.before); // (sale, con su bote)
        const lv = farm.village.firstLevel(c.id);
        stage(D.name, c.none ? L(`YOU WILL SEE IT AT VILLAGE LEVEL ${lv}`, `SE VERÁ CON EL PUEBLO EN NIVEL ${lv}`) : WHERE[D.where], true);
        sfx.play('decorIn');
    }
    // Si sube de nivel, más despacio y de fiesta: el pueblo entero; lo nuevo, cada cosa de su cubo de
    // luz (en ola desde el centro), entra con el cubo aún entero; los cubos se van con fuegos
    // artificiales; 1,5 s de fuegos y, luego, el cartel del nivel
    const S = CINE_SPEED;
    if (c.up) {
        if (at(3.0, 'town')) lookAtTown(c.up.lv);
        if (at(4.0, 'level')) {
            syncMerchantLife(true); // (lo que construye el nivel nuevo, con sus cubos)
            sfx.play('townBuild');
            c.fwAt = c.t + Math.max(0.5, farm.village.cubesOut) * S;
            c.photoAt = c.fwAt + 1.3 * S; // (1,3 s de fuegos, la foto y, cuando la polaroid llega al álbum, el cartel)
            c.stageAt = c.photoAt + 1.2 * S;
            c.endAt = c.stageAt + 3.2 * S;
        }
        if (at(c.fwAt, 'fw')) {
            launchFireworks(30, 1.4);
            rig.shake(0.25);
        }
        if (at(c.fwAt + 0.9 * S, 'fw2')) launchFireworks(22, 1.6);
        // La foto del álbum: el visor se cierra sobre el pueblo, clic y flash, y la polaroid vuela al álbum
        if (at(c.photoAt - 0.5 * S, 'aim')) {
            $('viewfinder').classList.remove('hidden', 'snap');
            document.body.classList.add('show-album');
        }
        if (at(c.photoAt, 'photo')) albumShot = c.up.lv;
        if (at(c.stageAt, 'party')) {
            document.body.classList.remove('show-album');
            stage(...villageUpText(c.up), false, true); // (el nombre nuevo, en grande)
            sfx.play('townLevel');
            launchFireworks(16, 2);
            updateCounts(true);
        }
    }
    const end = c.up ? (c.endAt || Infinity) : 3.2;
    if (at(end, 'back')) {
        document.body.classList.remove('cine');
        townCine = null;
        syncMerchantLife(false);
        if (!c.menu) return; // (se añadió sin el menú: botón + OBJETO)
        openMerchant(mTown ? 'town' : curM);
        mView = c.view; // (en la pestaña de antes)
        renderMerchant();
    }
}
function updateWellCine(dt) {
    const c = wellCine;
    if (!c) return;
    c.t += dt * CINE_SPEED;
    const { p, t } = c, at = (time, id) => t >= time && !c.done.has(id) && c.done.add(id);
    const w = (y) => toWorld(135, 15, y);
    if (at(0.5, 'in')) rig.zoomTarget = 0.55;
    // La carga: tiembla cada vez más
    if (t > 1 && t < 2.8 && (c.shk = (c.shk || 0) - dt) < 0) {
        c.shk = 0.15;
        rig.shake(0.02 + ((t - 1) / 1.8) * 0.08);
        const q = w(0.8);
        if (!CONFIG.test) farmParticles.burst(q.x, q.y, q.z, 4, [p.tier.color, 0xffffff], { speed: 1.2, up: 1.5, size: 0.08, ttl: 0.5 });
    }
    if (at(1.2, 'charge')) sfx.play('charge');
    if (at(2.8, 'beam')) {
        rig.zoomTarget = 1.25;
        rig.shake(0.5);
        renderer.flash(p.tier.color, 0.75);
        sfx.play({ common: 'tierCommon', rare: 'tierRare', epic: 'tierEpic' }[p.tier.id] || 'tierCommon');
        const q = w(1);
        farmParticles.burst(q.x, q.y, q.z, 50, [p.tier.color, 0xffffff, 0xffd23f], { speed: 4, up: 7, size: 0.14, ttl: 1.2, grav: 5 });
    }
    // La pieza en el centro de la pantalla: aparece, se queda y se va
    if (at(3.8, 'show')) {
        const el = $('well-reveal');
        el.style.setProperty('--tier', '#' + p.tier.color.toString(16).padStart(6, '0'));
        el.innerHTML = `<div class="rays"></div><img alt="" src="${c.art}"><b>${p.it.name}</b><em>${p.tier.name}</em>${p.dup ? `<strong class="dup">${L('DUPLICATE', 'REPETIDA')} +${p.refund} ${ico('gold')}</strong>` : ''}`;
        el.className = 'well-reveal in';
        sfx.play(p.dup ? 'coin' : 'itemPick');
    }
    if (at(5.3, 'out')) $('well-reveal').className = 'well-reveal out';
    // Se abre el menú y su hueco se enciende; vuelve el control
    if (at(5.7, 'menu')) {
        $('well-reveal').className = 'well-reveal hidden';
        document.body.classList.remove('cine', 'well-cine');
        wellCine = null;
        wellResult = p;
        $('well-line').textContent = p.dup ? L('YOU ALREADY HAD THAT ONE. HERE, SOME GOLD BACK.', 'ESA YA LA TENÍAS. TOMA, ALGO DE ORO DE VUELTA.') : p.tier.id === 'epic' ? L('WOW! THE WELL IS IN A GOOD MOOD TODAY.', '¡HALA! EL POZO ESTÁ DE BUEN HUMOR HOY.') : L('A NEW PIECE FOR YOUR ARMORY!', '¡UNA PIEZA NUEVA PARA TU ARMERÍA!');
        if (p.dup) updateCounts(true);
        rig.zoomTarget = 0.8;
        renderWell();
        const el = $('well');
        el.classList.remove('hidden', 'in');
        void el.offsetWidth;
        el.classList.add('in');
        frameWell();
        const slot = $('well-list').querySelector(`.well-tier[data-tier="${p.tier.id}"]`);
        if (slot && !p.dup) slot.classList.add('just');
        sfx.play('open');
    }
}
$('well').addEventListener('click', (e) => e.stopPropagation());
$('well').addEventListener('pointerdown', (e) => e.stopPropagation());
$('well-list').addEventListener('click', (e) => {
    if (!e.target.closest('#well-armory')) return;
    $('well').classList.add('hidden');
    rig.zoomTarget = 1;
    openStreaks();
});
tapBtn('well-close', () => {
    sfx.play('close');
    $('well').classList.add('hidden');
    rig.zoomTarget = 1;
});
tapBtn('merchant-close', () => {
    sfx.play('close');
    $('merchant').classList.add('hidden');
    rig.zoomTarget = 1;
    maybeDuckSecret(); // (con el pueblo al 100 %: el final secreto)
});
tapBtn('duck-book-btn', () => openDuckMenu('duck-book'));
tapBtn('duck-times-btn', () => openDuckMenu('duck-times'));
tapBtn('duck-book-close', () => { closeDuckMenus(); sfx.play('close'); });
tapBtn('duck-times-close', () => { closeDuckMenus(); sfx.play('close'); });
tapBtn('duck-exit', () => (ride.mode === 'ride' ? dismount() : exitDucks()));
tapBtn('duck-throw', () => throwLasso());


// Ficha de la casa: su nivel, qué hace el siguiente y su mejora
function refreshHousePanel(title, text, bar, act, up) {
    const lv = state.house.level, max = FARM.house.levels.length - 1;
    if (!state.open('house')) {
        title.textContent = `${L('FARMHOUSE', 'CASA')} · ${L('LOCKED', 'BLOQUEADA')}`;
        text.textContent = L('IN RUINS AND BURIED IN JUNK. MAYBE SOMEONE WILL HAVE AN IDEA FOR IT ONE DAY...', 'EN RUINAS Y LLENA DE PORQUERÍA. QUIZÁ ALGÚN DÍA ALGUIEN TENGA UNA IDEA PARA ELLA...');
        bar.parentElement.classList.add('hidden');
        act.classList.add('hidden');
        up.classList.add('hidden');
        return;
    }
    title.textContent = `${L('FARMHOUSE', 'CASA')} ${L('LV', 'NV')}.${lv}/${max}`;
    text.textContent = [
        L('IN RUINS, AND THE WHOLE PLOT FULL OF JUNK. FIX IT UP!', 'EN RUINAS Y CON TODA LA PARCELA LLENA DE PORQUERÍA. ¡ARRÉGLALA!'),
        L('FIXED UP. NEXT: CLEAR MOST OF THE PLOT.', 'ARREGLADA. SIGUIENTE: LIMPIAR GRAN PARTE DE LA PARCELA.'),
        L('NEXT: CLEAR THE WHOLE PLOT.', 'SIGUIENTE: LIMPIAR TODA LA PARCELA.'),
        L('HOME SWEET HOME.', 'HOGAR, DULCE HOGAR.'),
    ][lv];
    bar.parentElement.classList.add('hidden');
    act.classList.add('hidden');
    up.classList.remove('hidden');
    up.disabled = !state.canUpgradeHouse;
    up.classList.toggle('maxed', state.houseMaxed);
    setHtml($('upgrade-label'), state.houseMaxed ? L('MAX LEVEL', 'NIVEL MÁXIMO') : lv === 0 ? L('FIX UP', 'ARREGLAR') : L('CLEAR', 'LIMPIAR'));
    const cost = costHtml(state.houseCost());
    if ($('upgrade-cost').innerHTML !== cost) $('upgrade-cost').innerHTML = cost;
}

function upgradeHouse() {
    if (mode !== 'farm' || !state.upgradeHouse()) return;
    farm.setHouseLevel(state.house.level);
    const h = farm.byId.house, c = FARM.house.levels[state.house.level].clear;
    rig.focus(h.def.x, h.def.z + 1);
    rig.shake(0.3);
    houseFx(h.def.x, h.def.z, c);
    sfx.play('upgrade');
    updateCounts();
    stage(state.house.level === 1 ? L('HOUSE FIXED!', '¡CASA ARREGLADA!') : L('PLOT CLEARED!', '¡PARCELA LIMPIA!'), `${L('FARMHOUSE', 'CASA')} ${L('LV', 'NV')}.${state.house.level}`);
    refreshPanel();
}

// Arreglar o limpiar la casa: una onda dorada sale de la casa barriendo la parcela (a su paso,
// polvo, hierbajos y chispas, del centro hacia fuera), la casa bota y suelta confeti
function houseFx(x, z, c) {
    const R = Math.max(c[2] - c[0], c[3] - c[1]) * 0.7;
    const rg = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 24, 1), new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    rg.rotation.x = -Math.PI / 2;
    farm.world(x, 0.1, z, rg.position);
    farmScene.add(rg);
    let t = 0;
    const tick = () => {
        t += 0.05;
        const k = Math.min(1, t / 0.9);
        rg.scale.setScalar(1 + k * R);
        rg.material.opacity = 1 - k;
        // A su paso: polvo y hierbajos por el aire, y chispas doradas
        for (let n = 0; n < 5; n++) {
            const a = Math.random() * Math.PI * 2, d = k * R * (0.85 + Math.random() * 0.2);
            const px = Math.min(c[2], Math.max(c[0], x + Math.cos(a) * d)), pz = Math.min(c[3], Math.max(c[1], z + Math.sin(a) * d));
            farmFx.burst(px, 0.3, pz, 4, [THEME.dust, 0x8a5a34, 0x6f8a3a, 0xffe03a], { speed: 2.2, up: 2.6, size: 0.14, ttl: 0.6 });
        }
        if (k < 1) return setTimeout(tick, 50);
        farmScene.remove(rg);
        rg.geometry.dispose();
        rg.material.dispose();
    };
    tick();
    farm.byId.house.select();
    farmFx.burst(x, 3, z, 60, RAINBOW, { speed: 5, up: 5, size: 0.16, ttl: 1.1, grav: 6 });
    renderer.flash(0xfff6d8, 0.25);
    setTimeout(() => sfx.play('achievement'), 300);
}

function openStreaks() {
    closeSheets();
    sfx.play('open');
    loEdit = state.arsenal.active;
    refreshRifle();
    $('gear-picker').classList.add('hidden');
    $('streaks').classList.remove('hidden');
}

// ---------- Armamento: las clases (como «Crear clase» de Call of Duty, simplificado) ----------
// A la izquierda las clases; a la derecha la que se edita: el arma principal, sus accesorios y dos
// secciones de rachas de bajas (de cultivos y de alienígenas) que se ponen o quitan tocándolas.
// Tocar el arma o un accesorio abre su lista (se compra con oro y se monta en esta clase).
// Tocar una clase la equipa (la que se lleva al campo de tiro).
const pips = (n) => Array.from({ length: 5 }, (_, i) => `<i class="pip${i < n ? ' on' : ''}"></i>`).join('');
const clampPip = (v) => Math.max(1, Math.min(5, Math.round(v)));
const GEAR = {
    scope: { title: L('SCOPE', 'MIRILLA'), stats: (x) => [[L('ZOOM', 'ZOOM'), clampPip(S.fov / x.fov / 2.5)], [L('SPEED', 'RAPIDEZ'), clampPip((0.42 - x.ads) / 0.065)], [L('STEADY', 'PULSO'), clampPip((1.35 - x.sway) / 0.18)]] },
    rifle: { title: L('WEAPON', 'ARMA'), stats: (x) => [[L('FIRE RATE', 'CADENCIA'), clampPip(1.2 / x.bolt)], [L('PIERCE', 'PERFORA'), x.pierce >= 99 ? 5 : x.pierce >= 6 ? 4 : x.pierce >= 3 ? 3 : x.pierce], [L('DAMAGE', 'DAÑO'), clampPip(x.damage * 2 - 1 + (x.pellets ? 2 : 0))]] },
    mag: { title: L('MAGAZINE', 'CARGADOR'), stats: (x) => [[L('ROUNDS', 'BALAS'), x.size <= 6 ? 1 : x.size <= 10 ? 2 : x.size <= 18 ? 3 : 5], [L('RELOAD', 'RECARGA'), x.regen ? 5 : clampPip((4.1 - x.reload) / 0.75)]] },
};
let loEdit = 0;          // la clase que se está editando
const gearCards = {}, loSlots = {}, ksBtns = {}, classBtns = [];
const cls = () => state.arsenal.classes[loEdit];
// Las clases
CLASSES.forEach((c, i) => {
    const b = document.createElement('button');
    b.className = 'lo-class';
    b.id = `class-${i}`;
    b.addEventListener('click', (e) => {
        e.stopPropagation();
        // Bloqueada: se desbloquea con oro (si llega; si no, bota)
        if (!state.classOpen(i)) {
            if (!state.buyClass(i)) {
                sfx.play('deny');
                b.classList.remove('bump');
                void b.offsetWidth;
                b.classList.add('bump');
                return;
            }
            sfx.play('coin');
            updateCounts();
        }
        // (tocarla la equipa: es la que se lleva al campo de tiro)
        loEdit = i;
        if (state.arsenal.active !== i && state.useClass(i)) {
            sfx.play('reloaded');
        } else sfx.play('ui');
        $('gear-picker').classList.add('hidden');
        refreshRifle();
    });
    $('lo-classes').appendChild(b);
    classBtns.push(b);
});
// Al final de la lista, algo separada: ir al pozo a pedir un deseo (de ahí salen las piezas)
{
    const b = document.createElement('button');
    b.id = 'lo-wish';
    b.className = 'btn lo-wish';
    b.innerHTML = `${ico('well')}<span>${L('MAKE A WISH', 'PEDIR UN DESEO')}</span>`;
    b.addEventListener('click', (e) => {
        e.stopPropagation();
        $('streaks').classList.add('hidden');
        openWell();
    });
    $('lo-classes').appendChild(b);
}
// El nombre de la clase se cambia tocándolo: se vuelve un cuadro de texto con el mismo aspecto
// (Intro o tocar fuera lo guarda; Esc lo deja como estaba)
$('class-name').addEventListener('click', (e) => {
    e.stopPropagation();
    const el = $('class-name');
    if (el.querySelector('input')) return;
    const inp = document.createElement('input');
    Object.assign(inp, { type: 'text', maxLength: 14, value: className(cls(), loEdit), spellcheck: false, autocomplete: 'off' });
    inp.className = 'lo-name-in';
    inp.setAttribute('aria-label', L('CLASS NAME', 'NOMBRE DE LA CLASE'));
    el.textContent = '';
    el.appendChild(inp);
    el.classList.add('editing');
    inp.focus();
    inp.select();
    let done = false;
    const end = (save) => {
        if (done) return;
        done = true;
        if (save) state.renameClass(loEdit, inp.value);
        el.classList.remove('editing');
        el.textContent = '';
        sfx.play(save ? 'reloaded' : 'close');
        refreshRifle();
    };
    inp.addEventListener('input', () => { inp.value = inp.value.toUpperCase(); });
    inp.addEventListener('keydown', (ev) => {
        ev.stopPropagation();
        if (ev.key === 'Enter') end(true);
        else if (ev.key === 'Escape') end(false);
    });
    inp.addEventListener('blur', () => end(true));
});
// Arma principal y accesorios (cada hueco abre su lista)
for (const kind of ['rifle', 'scope', 'mag']) {
    const b = document.createElement('button');
    b.className = `lo-slot lo-${kind}`;
    b.id = `slot-${kind}`;
    b.innerHTML = `<img alt=""><span><small>${GEAR[kind].title}</small><b></b></span><em>${L('CHANGE', 'CAMBIAR')} &gt;</em><i class="lo-new">${L('CHANGED!', '¡CAMBIADO!')}</i>`;
    b.addEventListener('click', (e) => {
        e.stopPropagation();
        sfx.play('ui');
        openPicker(kind);
    });
    $(kind === 'rifle' ? 'lo-main' : 'lo-acc').appendChild(b);
    loSlots[kind] = b;
}
// Las rachas: dos secciones (cultivos y alienígenas); tocar una la pone o la quita de la clase
for (const track of ['crop', 'alien']) {
    for (const k of KILLSTREAKS.filter((x) => x.track === track)) {
        const b = document.createElement('button');
        b.className = `lo-ks lo-ks-${track}`;
        b.id = `ks-card-${k.id}`;
        b.title = k.desc;
        b.innerHTML = `<i class="ks-ico" style="--ico: var(--px-${k.icon})"></i><span class="kc-n"><b>${k.at}</b><small>${track === 'alien' ? L('ALIENS', 'ALIENÍGENAS') : L('IN A ROW', 'SEGUIDAS')}</small></span><span class="kc-name">${k.short}</span><em></em>`;
        b.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!state.open(track === 'alien' ? 'aliens' : 'grenades')) return sfx.play('deny'); // (aún bloqueadas)
            state.toggleStreak(loEdit, k.id);
            sfx.play(cls().ks.includes(k.id) ? 'reloaded' : 'ui');
            refreshRifle();
        });
        $(`lo-ks-${track}`).appendChild(b);
        ksBtns[k.id] = b;
    }
}
// La lista de un tipo de pieza (en esta clase). Las armas, con una primera fila de tipos para
// filtrar (uno; ninguno: todas)
let pickKind = 'rifle';
const catOn = new Set();
{
    const row = document.createElement('div');
    row.id = 'gear-cats';
    row.className = 'gear-cats';
    row.innerHTML = WEAPON_CATS.map((c) => `<button data-cat="${c.id}">${c.name}</button>`).join('');
    row.addEventListener('click', (e) => {
        e.stopPropagation();
        const b = e.target.closest('[data-cat]');
        if (!b) return;
        const id = b.dataset.cat;
        // (uno solo a la vez: el que se toca; tocarlo otra vez vuelve a mostrarlas todas)
        const was = catOn.has(id);
        catOn.clear();
        if (!was) catOn.add(id);
        sfx.play('ui');
        refreshRifle();
    });
    $('gear-rows').appendChild(row);
}
for (const kind of ARSENAL_KINDS) {
    const row = document.createElement('div');
    row.className = 'gear-row';
    row.dataset.kind = kind;
    row.innerHTML = `<div class="gear-strip" id="gear-${kind}"></div>`;
    $('gear-rows').appendChild(row);
    for (const it of ARSENAL[kind]) {
        const card = document.createElement('button');
        card.className = 'gear';
        card.id = `gear-${kind}-${it.id}`;
        card.innerHTML = `<img alt="" src="${gearArt(kind, it)}"><b>${it.name}</b><em></em>`;
        card.title = it.desc;
        // Tocarla la elige (su ficha, a la derecha); USAR la monta
        card.addEventListener('click', (e) => {
            e.stopPropagation();
            sfx.play('ui');
            pickSel = it.id;
            refreshRifle();
        });
        $(`gear-${kind}`).appendChild(card);
        gearCards[`${kind}:${it.id}`] = card;
    }
}
// La ficha de la pieza elegida: su dibujo, qué es y sus cifras frente a la montada (+/-)
let pickSel = null;
function renderGearDetail() {
    const kind = pickKind, c = cls(), it = ARSENAL[kind].find((x) => x.id === pickSel) || ARSENAL[kind].find((x) => x.id === c[kind]);
    const cur = ARSENAL[kind].find((x) => x.id === c[kind]), on = it.id === cur.id, owned = state.ownsGear(kind, it.id);
    const mine = GEAR[kind].stats(cur), st = GEAR[kind].stats(it);
    const rows = st.map(([n, v], k) => {
        const d = v - mine[k][1], lo = Math.min(v, mine[k][1]);
        return `<div class="gd-stat"><span>${n}</span><i><b style="width:${lo * 20}%"></b>${d ? `<u class="${d > 0 ? 'up' : 'dn'}" style="left:${lo * 20}%;width:${Math.abs(d) * 20}%"></u>` : ''}</i><em class="${d > 0 ? 'up' : d < 0 ? 'dn' : ''}">${d > 0 ? '+' + d : d < 0 ? d : '='}</em></div>`;
    }).join('');
    const tier = owned || !it.price ? '' : `<span class="gd-tier" style="--tier:#${tierOf(it).color.toString(16).padStart(6, '0')}">${tierOf(it).name}</span>`;
    const btn = on ? `<button id="gear-use" class="btn" disabled>${L('EQUIPPED', 'MONTADO')}</button>`
        : owned ? `<button id="gear-use" class="btn">${L('USE', 'USAR')}</button>`
            : `<button id="gear-use" class="btn" disabled>${ico('lock')}${L('FROM THE WELL', 'SALE DEL POZO')}</button>`;
    setHtml($('gear-detail'), `<img alt="" src="${gearArt(kind, it)}"><div class="gd-name"><b>${it.name}</b>${tier}</div><p>${it.desc}</p>`
        + `<small>${on ? L('MOUNTED NOW', 'MONTADO AHORA') : `${L('VS', 'FRENTE A')} ${cur.name}`}</small>${rows}${btn}`);
}
$('gear-detail').addEventListener('click', (e) => {
    e.stopPropagation();
    if (!e.target.closest('#gear-use')) return;
    const kind = pickKind, card = gearCards[`${kind}:${pickSel}`];
    if (!state.equipGear(kind, pickSel, loEdit)) {
        sfx.play('deny');
        card.classList.remove('bump');
        void card.offsetWidth;
        card.classList.add('bump');
        return;
    }
    sfx.play('reloaded');
    updateCounts();
    $('gear-picker').classList.add('hidden');
    refreshRifle();
    // (el hueco que ha cambiado se enciende un momento: que se vea que ya está puesto)
    const slot = loSlots[kind];
    slot.classList.remove('just');
    void slot.offsetWidth;
    slot.classList.add('just');
    setTimeout(() => slot.classList.remove('just'), 1700);
});
function openPicker(kind) {
    pickKind = kind;
    pickSel = cls()[kind];
    $('picker-title').textContent = GEAR[kind].title;
    refreshRifle();
    $('gear-picker').classList.remove('hidden');
}
tapBtn('picker-close', () => {
    sfx.play('close');
    $('gear-picker').classList.add('hidden');
});
function refreshRifle() {
    const c = cls(), A = state.arsenal;
    $('gear-gold').textContent = state.items.gold;
    CLASSES.forEach((def, i) => {
        const b = classBtns[i], open = state.classOpen(i);
        const price = state.classPrice(i);
        const html = open ? `<b>${className(A.classes[i], i)}</b>${i === A.active ? `<em>${L('EQUIPPED', 'EQUIPADA')}</em>` : ''}`
            : `<b>${ico('lock')}${className(A.classes[i], i)}</b><em class="${state.items.gold < price ? 'short' : ''}">${ico('gold')}${price} · ${L('UNLOCK', 'DESBLOQUEAR')}</em>`;
        if (b.innerHTML !== html) b.innerHTML = html;
        b.classList.toggle('on', i === loEdit);
        b.classList.toggle('eq', open && i === A.active);
        b.classList.toggle('lock', !open);
    });
    if (!$('class-name').querySelector('input')) $('class-name').textContent = className(c, loEdit);
    $('class-name').title = L('CLICK TO RENAME', 'HAZ CLIC PARA CAMBIAR EL NOMBRE');
    for (const kind of ['rifle', 'scope', 'mag']) {
        // (el arma principal, con la foto del fusil entero tal cual va montado)
        const it = ARSENAL[kind].find((x) => x.id === c[kind]), slot = loSlots[kind], img = slot.querySelector('img');
        const src = kind === 'rifle' ? gearArt('loadout', { scope: c.scope, rifle: c.rifle, mag: c.mag }) : gearArt(kind, it);
        if (img.getAttribute('src') !== src) img.setAttribute('src', src);
        slot.querySelector('b').textContent = it.name;
    }
    // Las rachas: bloqueadas hasta que las regala el trigo mágico (las de cultivos con el trigo a
    // nivel 2; las alienígenas, a nivel 3)
    for (const track of ['crop', 'alien']) {
        const open = state.open(track === 'alien' ? 'aliens' : 'grenades');
        $(`lo-ks-${track}`).closest('.lo-sec').classList.toggle('locked', !open);
        $(`lo-ks-${track}`).closest('.lo-sec').dataset.lock = open ? '' : track === 'alien' ? L('LOCKED · WHEAT LV.3', 'BLOQUEADAS · TRIGO NV.3') : L('LOCKED · WHEAT LV.2', 'BLOQUEADAS · TRIGO NV.2');
    }
    for (const k of KILLSTREAKS) {
        const on = c.ks.includes(k.id);
        ksBtns[k.id].title = state.open(k.track === 'alien' ? 'aliens' : 'grenades') ? k.desc : ''; // (bloqueada: ni su descripción)
        ksBtns[k.id].classList.toggle('on', on);
        ksBtns[k.id].querySelector('em').textContent = on ? L('ON', 'PUESTA') : L('OFF', 'QUITADA');
    }
    for (const row of document.querySelectorAll('.gear-row')) row.classList.toggle('hidden', row.dataset.kind !== pickKind);
    $('gear-cats').classList.toggle('hidden', pickKind !== 'rifle');
    for (const b of $('gear-cats').children) b.classList.toggle('on', catOn.has(b.dataset.cat));
    for (const it of ARSENAL.rifle) gearCards[`rifle:${it.id}`].classList.toggle('hidden', catOn.size > 0 && !catOn.has(weaponCat(it)));
    if (!$('gear-picker').classList.contains('hidden') || pickSel) renderGearDetail();
    for (const kind of ARSENAL_KINDS) {
        for (const it of ARSENAL[kind]) {
            const card = gearCards[`${kind}:${it.id}`], on = c[kind] === it.id, owned = state.ownsGear(kind, it.id), price = state.gearPrice(kind, it.id);
            card.classList.toggle('on', on);
            card.classList.toggle('sel', kind === pickKind && it.id === (pickSel || c[kind]));
            card.classList.toggle('owned', owned && !on);
            card.classList.toggle('short', false);
            card.dataset.tier = owned || !price ? '' : tierOf(it).id;
            card.classList.toggle('empty', !owned);
            const em = on ? L('MOUNTED', 'MONTADO') : owned ? '' : `${ico('lock')}${L('WELL', 'POZO')}`; // (bloqueada: sale del pozo de los deseos)
            if (card.querySelector('em').innerHTML !== em) card.querySelector('em').innerHTML = em;
        }
    }
}

// Balas del cargador en el campo de tiro (y la barra de la recarga)
function updateAmmo() {
    const el = $('ammo'), st = sniper.stats, reloading = sniper.reloadT > 0;
    el.classList.toggle('special', !!sniper.special);
    // (la pistola de rayos, sobrecalentada: lo dice en rojo hasta que se enfría)
    const hot = !!sniper.special && sniper.overheat > 0;
    el.classList.toggle('hot', hot);
    const name = sniper.special ? (hot ? L('OVERHEATED', 'SOBRECALENTADA') : sniper.special.name) : '';
    if ($('ammo-name').textContent !== name) $('ammo-name').textContent = name;
    el.classList.toggle('reloading', reloading);
    el.classList.toggle('low', sniper.ammo <= Math.max(1, st.size * 0.25));
    $('ammo-n').textContent = sniper.ammo;
    $('ammo-max').textContent = `/${st.size}`;
    if (reloading) $('ammo-fill').style.width = `${Math.round((1 - sniper.reloadT / st.reload) * 10) * 10}%`;
}
tapBtn('ammo', () => sniper.reload());

tapBtn('btn-streaks-close', () => {
    sfx.play('close');
    $('streaks').classList.add('hidden');
});
tapBtn('btn-lang', switchLang);
// + OBJETO (para probar el pueblo): una cosa al azar de las que faltan, como si se la compraras a
// su mercader (con su cinemática y, si toca, la subida de nivel)
tapBtn('btn-add-decor', () => {
    const left = ALL_DECOR.filter((d) => !state.village.includes(d.id));
    if (mode !== 'farm' || inCine() || !left.length) return sfx.play('deny');
    const d = left[(Math.random() * left.length) | 0];
    select(null);
    state.village.push(d.id);
    state.save();
    sfx.play('buy');
    townShow(d.id);
});
tapBtn('btn-debug', () => {
    sfx.play('ui');
    // (desde el campo de tiro: suelta el ratón y baja la mira)
    if (mode === 'snipe') {
        sniper.release(false);
        if (document.exitPointerLock && locked()) document.exitPointerLock();
    }
    refreshDebug();
    $('debug').classList.remove('hidden');
});
// Todo lo del debug al día (al abrirlo y tras cada cambio)
function refreshDebug() {
    refreshDucksDbg();
    refreshUnlockRows();
    refreshHomeRows();
    refreshMerchantDbg();
    refreshMerchantLifeDbg();
    refreshFieldRows();
    refreshSnipeDbg();
}
// A la izquierda, un botón por apartado (con el título de cada uno); a la derecha, solo el elegido.
// Al abrir, ninguno (o el último que se abrió: se recuerda por su clave, también al recargar)
{
    // (la de la casa, aparcada con ella: ni se ve ni tiene botón)
    if (FARM.house.hidden) $('debug-home').classList.add('parked');
    // Cinco apartados, cada uno con sus cajas una al lado de otra
    const GROUPS = [['game', L('GAME', 'PARTIDA'), ['farm', 'unlock', 'fields']], ['world', L('WORLD', 'MUNDO'), ['time', 'snipe', 'box']],
        ['shot', L('SHOOTING', 'DISPARO'), ['feel', 'streaks']], ['village', L('VILLAGE', 'PUEBLO'), ['merchant', 'village', 'well', 'home']], ['ducks', L('DUCKS', 'PATOS'), ['ducks']]];
    const boxes = [...document.querySelectorAll('#debug .debug-box:not(.parked)')];
    const show = (key) => {
        const g = GROUPS.find((x) => x[0] === key);
        boxes.forEach((b) => b.classList.toggle('on', !!g && g[2].includes(b.dataset.sec)));
        tabs.forEach((t, k) => t.classList.toggle('on', GROUPS[k][0] === key));
        $('debug-empty').classList.toggle('hidden', !!g);
        try {
            sessionStorage.setItem('cofd.debugTab', key || '');
        } catch { /* sin almacenamiento */ }
    };
    const tabs = GROUPS.map(([key, name]) => {
        const t = document.createElement('button');
        t.className = 'debug-tab';
        t.textContent = name;
        t.addEventListener('click', (e) => {
            e.stopPropagation();
            sfx.play('ui');
            show(key);
        });
        $('debug-tabs').appendChild(t);
        return t;
    });
    let first = null;
    try {
        const k = sessionStorage.getItem('cofd.debugTab');
        first = GROUPS.some((g) => g[0] === k) ? k : null;
    } catch { /* sin almacenamiento */ }
    show(first);
}
// El campo de tiro lee los ajustes de depuración (caja sorpresa, vacas, alienígenas)
sniper.debug = Settings;
tapBtn('btn-debug-close', () => {
    sfx.play('ui');
    $('debug').classList.add('hidden');
});
// Depuración: la hora (la del reloj, o mañana, mediodía, hora dorada o noche fijos; se recuerda)
const DAYTIMES = [null, 'morning', 'day', 'golden', 'night'];
function refreshDaytimeBtn() {
    $('dbg-daytime').textContent = { morning: L('MORNING', 'MAÑANA'), day: L('NOON', 'MEDIODÍA'), golden: L('GOLDEN HOUR', 'HORA DORADA'), night: L('NIGHT', 'NOCHE') }[dayNight.force] || L('AUTO', 'AUTO');
}
tapBtn('dbg-daytime', () => {
    const next = DAYTIMES[(DAYTIMES.indexOf(dayNight.force) + 1) % DAYTIMES.length];
    dayNight.force = next;
    Settings.set('daytime', next);
    refreshDaytimeBtn();
    updateClock();
    sfx.play('ui');
});
refreshDaytimeBtn();
// Depuración: los mercaderes (todos con su reloj, o todos aquí o fuera fijos; se recuerda) y
// monedas de oro
const MERCHANT_MODES = [null, 'here', 'away'];
const modeName = (f) => ({ here: L('HERE', 'AQUÍ'), away: L('AWAY', 'FUERA') })[f] || L('AUTO', 'AUTO');
function refreshMerchantDbg() {
    $('dbg-merchant').textContent = modeName(merchantClock.force);
    $('dbg-gold').textContent = state.items.gold;
}
tapBtn('dbg-merchant', () => {
    const next = MERCHANT_MODES[(MERCHANT_MODES.indexOf(merchantClock.force) + 1) % MERCHANT_MODES.length];
    for (const c of Object.values(clocks)) c.force = next;
    Settings.set('merchant', next);
    refreshMerchantDbg();
    refreshMerchantLifeDbg();
    sfx.play('ui');
});
for (const b of $('gold-row').querySelectorAll('.ks-step')) {
    b.addEventListener('click', (e) => {
        e.stopPropagation();
        state.items.gold = Math.min(9999, Math.max(0, state.items.gold + Number(b.dataset.d)));
        state.save();
        updateCounts();
        refreshMerchantDbg();
        sfx.play('coin');
    });
}
refreshMerchantDbg();
// Depuración: la vida de cada mercader paso a paso (el que se elige arriba: si está, confianza,
// racha, ánimo, fiesta, visitas, encargos y regalo) y el pueblo (lo que les has comprado).
// renew: pide los encargos de nuevo (para ver el cambio ya)
const TRI = [null, true, false], triName = (v) => (v === null ? L('AUTO', 'AUTO') : v ? L('YES', 'SÍ') : L('NO', 'NO'));
function refreshMerchantLifeDbg() {
    const M = state.merchants[curM], lv = state.trustOf(curM);
    $('dbg-m-pick').textContent = MERCHANT_BY_ID[curM].name;
    $('dbg-m-here').textContent = modeName(clocks[curM].force);
    $('dbg-trust').textContent = `${lv} (${M.trust})`;
    $('dbg-streak').textContent = M.streak;
    $('dbg-mood').textContent = MOODS[M.mood];
    $('dbg-party').textContent = triName(FORCE.party);
    $('dbg-coll').textContent = `${state.village.length}/${ALL_DECOR.length}`;
    // (el nivel del pueblo; lo que hay: vecinos y ventajas)
    $('dbg-town').textContent = `${state.villageLevel}/${VILLAGE_LEVELS.length - 1}`;
    $('dbg-town-info').textContent = `${L('NEIGHBOURS', 'VECINOS')} ${farm.village.residents.filter((r) => r.on).length} · ${Object.keys(state.perks).map((k) => PERK_TEXT[k]).join(' · ') || L('NO PERKS', 'SIN VENTAJAS')}`;
    $('dbg-market').textContent = triName(MARKET_FORCE.on);
}
function dbgMerchant(fn, renew = false) {
    const id = curM, clock = clocks[id];
    fn(state.merchants[id], id, clock);
    if (renew && state.merchants[id].visit >= 0) state.newOrders(clock.visit, id);
    state.save();
    farm.village.byId[id].setRare(clock.here && rareVisit(clock.visit));
    syncMerchantLife();
    refreshMerchantLifeDbg();
    refreshMerchantDbg();
    updateCounts();
    if (!$('merchant').classList.contains('hidden')) renderMerchant();
    sfx.play('ui');
}
const stepRow = (id, fn) => $(id).querySelectorAll('.ks-step').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    fn(Number(b.dataset.d));
}));
tapBtn('dbg-m-pick', () => {
    curM = MERCHANTS[(MERCHANTS.findIndex((d) => d.id === curM) + 1) % MERCHANTS.length].id;
    refreshMerchantLifeDbg();
    sfx.play('ui');
});
tapBtn('dbg-m-here', () => dbgMerchant((M, id, clock) => (clock.force = MERCHANT_MODES[(MERCHANT_MODES.indexOf(clock.force) + 1) % MERCHANT_MODES.length])));
stepRow('dbg-trust-row', (d) => dbgMerchant((M, id) => (M.trust = TRUST[Math.min(5, Math.max(1, state.trustOf(id) + d)) - 1]), true));
stepRow('dbg-streak-row', (d) => dbgMerchant((M) => (M.streak = Math.max(0, M.streak + d))));
stepRow('dbg-coll-row', (d) => dbgMerchant(() => {
    if (d > 0) {
        const it = ALL_DECOR.find((c) => !state.village.includes(c.id));
        if (it) state.village.push(it.id);
    } else state.village.pop();
}));
tapBtn('dbg-mood', () => dbgMerchant((M) => (M.mood = { neutral: 'happy', happy: 'serious', serious: 'neutral' }[M.mood]), true));
tapBtn('dbg-party', () => dbgMerchant(() => (FORCE.party = TRI[(TRI.indexOf(FORCE.party) + 1) % 3]), true));
// Cumplir la visita: da lo que falta de cada encargo y los entrega todos
tapBtn('dbg-visit-done', () => dbgMerchant((M, id, clock) => {
    const visit = clock.visit;
    state.ordersFor(visit, id).forEach((o, i) => {
        if (o.done) return;
        for (const [c, n] of Object.entries(orderWants(o))) state.items[c] = Math.max(state.items[c], n);
        state.deliver(visit, i, id);
    });
}));
// La siguiente visita (como si se fuera y volviera): cuenta cómo fue esta y pide encargos nuevos
tapBtn('dbg-visit-next', () => dbgMerchant((M, id, clock) => {
    clock.shift = (clock.shift | 0) + 1;
    state.ordersFor(clock.visit, id);
}));
tapBtn('dbg-orders', () => dbgMerchant(() => {}, true));
tapBtn('dbg-urgent-late', () => dbgMerchant((M) => M.orders.forEach((o) => o.until && (o.until = Date.now() - 1))));
tapBtn('dbg-gift', () => dbgMerchant((M, id) => (M.gift = state.giftItem(id))));
tapBtn('dbg-merchant-reset', () => dbgMerchant((M, id, clock) => {
    state.merchants[id] = MERCHANT_FRESH();
    if (clock.here) state.ordersFor(clock.visit, id);
}));
// El pueblo entero de golpe (todo comprado) o vacío
// Depuración: el pozo (una tirada gratis; o vaciar la armería para volver a probarlo)
tapBtn('dbg-wish', () => {
    state.items.gold += state.wishCost();
    $('well').classList.contains('hidden') ? openWell() : null;
    $('well-wish').click();
});
tapBtn('dbg-well-reset', () => {
    state.arsenal.owned = [];
    for (const c of state.arsenal.classes) for (const k of ARSENAL_KINDS) c[k] = DEFAULT_LOADOUT[k];
    state.save();
    sfx.play('ui');
    if (!$('well').classList.contains('hidden')) renderWell();
});
// Los patos (DEBUG): todo como antes de la bomba (la zona abandonada, los patos en el lago, sin
// colección, ni récords, ni haber aprendido a volar), verlo desde 0 o abrir el prado sin más
function resetDucks() {
    if (ride.mode) { ride.stop(); setDuckView(false); }
    if (entryCine) { entryCine.e.g.removeFromParent(); entryCine = null; }
    duckCine = null;
    if (wildsCine) for (const d of wildsCine.ducks) d.m.g.removeFromParent();
    wildsCine = null;
    if (wilds.built) wilds.endReveal();
    showWilds(false);
    closeWildsWorld();
    tut = null;
    rig.pitchTarget = null;
    document.body.classList.remove('cine', 'wilds-cine');
    pond.reset(lakeFlock());
    farm.clearLush();
    farm.disownLand('se');
    SE_LAND.sign.className = `field-sign locked${SE_LAND.sign.classList.contains('hidden') ? ' hidden' : ''}`;
    SE_LAND.sign.innerHTML = `${ico('lock')}<span>${L('LOCKED', 'BLOQUEADO')}</span>`;
    state.ducks = { open: false, wilds: false, flown: false, caught: {}, best: {}, runs: {}, tries: {}, ghosts: {}, splits: {}, dryL: 0, dryM: 0, fav: [], recent: [] };
    state.save();
}
function refreshDucksDbg() {
    const D = state.ducks;
    $('dbg-ducks-info').textContent = `${D.open ? L('OPEN', 'ABIERTO') : L('LOCKED', 'CERRADO')} · ${L('DUCKS', 'PATOS')} ${Object.keys(D.caught).length}/${DUCKS.length} · ${L('CIRCUITS', 'CIRCUITOS')} ${Object.keys(D.best).length}/${CIRCUITS.length}${D.flown ? '' : L(' · NOT FLOWN YET', ' · AÚN SIN VOLAR')}`;
}
// Las Tierras Salvajes en DEBUG: verlas u ocultarlas (sin tocar la partida) y su cinemática otra vez
tapBtn('dbg-wilds', () => { showWilds(!wilds.root.visible); sfx.play('ui'); });
tapBtn('dbg-wilds-cine', () => {
    if (!state.ducks.open || wildsCine || inCine()) return sfx.play('deny');
    $('btn-debug-close').click();
    startWildsCine();
});
tapBtn('dbg-ducks-reset', () => { resetDucks(); refreshDucksDbg(); sfx.play('ui'); });
tapBtn('dbg-ducks-open', () => {
    if (!state.ducks.open) {
        cleanPond();
        pond.setOpen(true, lakeFlock());
        showPondSign(false);
        state.ducks.open = true;
        state.ducks.wilds = true; // (y las islas, abiertas: sin cinemática)
        showWilds(true);
        state.save();
    }
    refreshDucksDbg();
    sfx.play('ui');
});
// (con el pueblo completo, como al cerrar el menú del mercado; se cierra el DEBUG para verla)
tapBtn('dbg-ducks-cine', () => {
    resetDucks();
    state.village = ALL_DECOR.map((d) => d.id);
    state.save();
    syncMerchantLife(false);
    $('btn-debug-close').click();
    maybeDuckSecret();
});
tapBtn('dbg-village-all', () => dbgMerchant(() => (state.village = ALL_DECOR.map((d) => d.id))));
// El nivel del pueblo: uno más o menos (las primeras cosas de la lista, sin cinemática)
stepRow('dbg-town-row', (d) => dbgMerchant(() => {
    const lv = Math.max(0, Math.min(VILLAGE_LEVELS.length - 1, state.villageLevel + d));
    state.village = ALL_DECOR.slice(0, lv * PER_LEVEL).map((x) => x.id);
    state.villageLv = Math.min(state.villageLv, lv);
}));
// El pozo: deseos gratis, lo que sale (al azar, una rareza o una repetida) y la velocidad de las cinemáticas
const WISH_FORCES = [null, 'common', 'rare', 'epic', 'dup'];
const CINE_SPEEDS = [1, 3, 6];
tapBtn('dbg-well-free', () => { Settings.set('freeWish', !Settings.freeWish); refreshSnipeDbg(); if (!$('well').classList.contains('hidden')) renderWell(); sfx.play('ui'); });
tapBtn('dbg-well-force', () => { Settings.set('wishForce', cycle(WISH_FORCES, Settings.wishForce)); refreshSnipeDbg(); sfx.play('ui'); });
tapBtn('dbg-cine-speed', () => { CINE_SPEED = cycle(CINE_SPEEDS, CINE_SPEED); refreshSnipeDbg(); sfx.play('ui'); });
// El campo de tiro: ir al campo de pruebas
tapBtn('dbg-range', () => { $('debug').classList.add('hidden'); goRange(); });
// Oro de 100 en 100, y cosechas a 0 (para probar costes)
tapBtn('dbg-gold-minus', () => { state.items.gold = Math.max(0, state.items.gold - 100); state.save(); updateCounts(); refreshMerchantDbg(); sfx.play('coin'); });
tapBtn('dbg-gold-plus', () => { state.items.gold = Math.min(99999, state.items.gold + 100); state.save(); updateCounts(); refreshMerchantDbg(); sfx.play('coin'); });
// Toda la armería de golpe (mirillas, armas y cargadores), sin pasar por el pozo
tapBtn('btn-arsenal-all', () => {
    for (const k of ARSENAL_KINDS) for (const it of ARSENAL[k]) if (it.price && !state.ownsGear(k, it.id)) state.arsenal.owned.push(`${k}:${it.id}`);
    state.save(); updateCounts(); refreshArmory(); sfx.play('tierEpic');
});
tapBtn('btn-crops-zero', () => { for (const c of Object.keys(CROPS)) state.items[c] = 0; state.save(); updateCounts(); refreshPanel(); sfx.play('ui'); });
// Día de mercado (AUTO, SÍ o NO), la sombra que anuncia al elegido y comprobar los logros y el nivel del pueblo
tapBtn('dbg-market', () => dbgMerchant(() => (MARKET_FORCE.on = TRI[(TRI.indexOf(MARKET_FORCE.on) + 1) % 3])));
tapBtn('dbg-herald', () => dbgMerchant((M, id) => (dbgHerald = dbgHerald === id ? null : id)));
tapBtn('dbg-medals', () => dbgMerchant(() => merchantNews2()));
tapBtn('dbg-village-none', () => dbgMerchant(() => (state.village = [])));
refreshMerchantLifeDbg();
// Depuración: +100 de cada cosecha (para probar mejoras)
tapBtn('btn-crops', () => {
    for (const c of Object.keys(CROPS)) state.items[c] = Math.min(99999, (state.items[c] || 0) + 100);
    state.save();
    updateCounts();
    refreshPanel();
    sfx.play('coin');
});
// Depuración: el nivel de cada campo (- / +; lo desbloquea si hace falta) y madurarlo todo
const fieldRows = {};
for (const def of FARM.fields) {
    const row = document.createElement('div');
    row.className = 'ks-row';
    row.innerHTML = `<span>${CROPS[def.crop].name || def.name}</span><button class="ks-step" data-d="-1">-</button><b></b><button class="ks-step" data-d="1">+</button>`;
    for (const b of row.querySelectorAll('.ks-step')) {
        b.addEventListener('click', (e) => {
            e.stopPropagation();
            setFieldLevel(def.id, state.fields[def.id].level + Number(b.dataset.d));
        });
    }
    $('field-rows').appendChild(row);
    fieldRows[def.id] = row;
}
function refreshFieldRows() {
    for (const def of FARM.fields) {
        const f = state.fields[def.id], row = fieldRows[def.id];
        row.querySelector('b').textContent = f.unlocked ? `${f.level + 1}·${state.sheaves(def.id)}` : '-';
        row.classList.toggle('changed', f.unlocked && state.maxed(def.id));
    }
}
function setFieldLevel(id, n) {
    const def = FIELD_BY_ID[id], st = state.fields[id];
    n = Math.min(def.levels.length - 1, Math.max(0, n));
    if (!st.unlocked) {
        state.unlock(id, Date.now(), true);
        while (revealUnlocked());
    }
    if (n === st.level && st.unlocked) return sfx.play('deny');
    st.level = n;
    st.left = state.sheaves(id);
    state.save();
    farm.setLevel(id, n);
    sfx.play('power');
    updateCounts();
    refreshPanel();
    refreshDebug();
}
tapBtn('btn-ripen', () => {
    for (const def of FARM.fields) {
        const st = state.fields[def.id];
        if (!st.unlocked) continue;
        st.plantedAt = 0;
        st.left = state.sheaves(def.id);
    }
    state.save();
    updateCounts();
    refreshPanel();
    sfx.play('power');
});
// Depuración: la munición de todas las torretas, a cero o llena
for (const [id, full] of [['dbg-ammo-empty', false], ['dbg-ammo-full', true]]) {
    tapBtn(id, () => {
        for (const def of FARM.fields) {
            const st = state.fields[def.id];
            if (st.turrets) st.ammo = full ? TURRETS.ammo : 0;
        }
        state.save();
        updateCounts();
        refreshPanel();
        sfx.play(full ? 'reloaded' : 'warn');
    });
}
// Depuración del campo de tiro: la caja sorpresa (cuándo sale, qué da, con qué arma se empieza),
// las vacas (normales o con la ubre llena) y los alienígenas y ovnis (sí o no). Se recuerdan.
const cycle = (list, now) => list[(list.indexOf(now) + 1) % list.length];
const wonderName = (id) => (WONDER.find((w) => w.id === id) || {}).name;
function refreshSnipeDbg() {
    $('dbg-box-rate').textContent = Settings.boxFast ? L('RIGHT AWAY', 'ENSEGUIDA') : L('NORMAL', 'NORMAL');
    $('dbg-box-pick').textContent = wonderName(Settings.boxPick) || L('RANDOM', 'AL AZAR');
    $('dbg-start-wonder').textContent = wonderName(Settings.startWonder) || L('RIFLE', 'FUSIL');
    $('dbg-cows').textContent = Settings.cowsFull ? L('FULL UDDERS', 'UBRES LLENAS') : L('NORMAL', 'NORMAL');
    $('dbg-fxplus').textContent = Settings.fxPlus ? L('ON', 'SÍ') : L('OFF', 'NO');
    $('dbg-feel').textContent = Settings.feel ? L('ON', 'SÍ') : L('OFF', 'NO');
    $('dbg-feel').classList.toggle('set', !Settings.feel);
    for (const b of document.querySelectorAll('.dbg-flag')) {
        b.textContent = Settings[b.dataset.flag] ? L('ON', 'SÍ') : L('OFF', 'NO');
        b.classList.toggle('set', !Settings[b.dataset.flag]);
        const row = b.closest('.ks-row');
        row.classList.toggle('off', (row.classList.contains('feel-sub') && !Settings.feel) || (row.classList.contains('fx-sub') && !Settings.fxPlus) || (row.classList.contains('art-sub') && !Settings.art)); // (con su grupo apagado, no cuentan)
    }
    syncArtUi();
    // (las manchas de la hierba y los caminos van pintados en el suelo: se repinta si cambian)
    const ground = Settings.art && Settings.artGround;
    if (refreshSnipeDbg.ground !== undefined && refreshSnipeDbg.ground !== ground) farm.buildFloor();
    refreshSnipeDbg.ground = ground;
    $('dbg-ammo-inf').textContent = Settings.infAmmo ? L('YES', 'SÍ') : L('NO', 'NO');
    $('dbg-ammo-inf').classList.toggle('set', Settings.infAmmo);
    $('dbg-well-free').textContent = Settings.freeWish ? L('YES', 'SÍ') : L('NO', 'NO');
    $('dbg-well-free').classList.toggle('set', Settings.freeWish);
    $('dbg-well-force').textContent = { common: L('COMMON', 'COMÚN'), rare: L('RARE', 'RARA'), epic: L('EPIC', 'ÉPICA'), dup: L('DUPLICATE', 'REPETIDA') }[Settings.wishForce] || L('RANDOM', 'AL AZAR');
    $('dbg-well-force').classList.toggle('set', !!Settings.wishForce);
    $('dbg-cine-speed').textContent = `x${CINE_SPEED}`;
    $('dbg-aliens').textContent = Settings.noAliens ? L('NO', 'NO') : L('YES', 'SÍ');
    for (const [id, on] of [['dbg-box-rate', Settings.boxFast], ['dbg-box-pick', Settings.boxPick], ['dbg-start-wonder', Settings.startWonder], ['dbg-cows', Settings.cowsFull], ['dbg-aliens', Settings.noAliens], ['dbg-fxplus', !Settings.fxPlus]]) $(id).classList.toggle('set', !!on);
}
const WONDER_IDS = [null, ...WONDER.map((w) => w.id)];
for (const [id, step] of [
    ['dbg-box-rate', () => Settings.set('boxFast', !Settings.boxFast)],
    ['dbg-box-pick', () => Settings.set('boxPick', cycle(WONDER_IDS, Settings.boxPick))],
    ['dbg-start-wonder', () => Settings.set('startWonder', cycle(WONDER_IDS, Settings.startWonder))],
    ['dbg-cows', () => Settings.set('cowsFull', !Settings.cowsFull)],
    ['dbg-fxplus', () => Settings.set('fxPlus', !Settings.fxPlus)],
    ['dbg-feel', () => Settings.set('feel', !Settings.feel)],
    ['dbg-ammo-inf', () => Settings.set('infAmmo', !Settings.infAmmo)],
    ...[...document.querySelectorAll('.dbg-flag')].map((b) => [b.id, () => Settings.set(b.dataset.flag, !Settings[b.dataset.flag])]),
    ['dbg-aliens', () => Settings.set('noAliens', !Settings.noAliens)],
]) {
    tapBtn(id, () => {
        step();
        refreshSnipeDbg();
        sfx.play('ui');
    });
}
refreshSnipeDbg();
// Depuración: cuántas bajas pide cada racha (- / +), y volver a las normales
const ksRows = {};
for (const k of KILLSTREAKS) {
    const row = document.createElement('div');
    row.className = 'ks-row';
    row.innerHTML = `<span>${k.track === 'alien' ? '<i class="ico alien-ico"></i> ' : ''}${k.short}</span><button class="ks-step" data-d="-1">-</button><b id="ks-${k.id}"></b><button class="ks-step" data-d="1">+</button>`;
    for (const b of row.querySelectorAll('.ks-step')) {
        b.addEventListener('click', (e) => {
            e.stopPropagation();
            setStreakCount(k, k.at + Number(b.dataset.d));
        });
    }
    $('ks-rows').appendChild(row);
    ksRows[k.id] = row.querySelector('b');
}
function refreshStreakRows() {
    for (const k of KILLSTREAKS) {
        ksRows[k.id].textContent = k.at;
        ksRows[k.id].parentElement.classList.toggle('changed', k.at !== k.normalAt);
    }
}
function setStreakCount(k, n) {
    const counts = { ...(Settings.streaks || {}), [k.id]: Math.min(99, Math.max(1, n)) };
    Settings.set('streaks', counts);
    setStreakCounts(counts);
    refreshStreakRows();
    sfx.play('ui');
}
// Depuración: todos los terrenos bloqueados, limpios y sembrados de golpe (sin requisitos), y el
// rifle al máximo
tapBtn('btn-unlock-all', () => {
    if (!state.barn.open) {
        state.openBarn();
        refreshGates();
    }
    // (y toda la historia: rachas, caja, mercader, casa y parcelas; y todas las clases)
    for (const k of ['crop', 'alien', 'box', 'merchant', 'sold', 'house']) state.story[k] = true;
    state.arsenal.classOwned = CLASSES.map((_, i) => i);
    state.save();
    refreshGates();
    const ids = FARM.fields.map((f) => f.id).filter((id) => state.unlock(id, Date.now(), true));
    const rifle = state.ownAllGear();
    sfx.play(ids.length || rifle ? 'power' : 'miss');
    refreshUnlockRows();
    if (!ids.length && !rifle) return;
    $('debug').classList.add('hidden');
    while (revealUnlocked());
    goHome();
    updateCounts();
    const what = [...ids.map((id) => FIELD_BY_ID[id].name), ...(rifle ? [L('FULL ARMORY', 'ARMERÍA COMPLETA')] : [])];
    setTimeout(() => stage(L('ALL UNLOCKED!', '¡TODO DESBLOQUEADO!'), what.join(' · ')), 350);
});

// Depuración: desbloquear de uno en uno cada terreno y el rifle al máximo
const unlockables = [
    ...FARM.fields.filter((f) => f.locked).map((f) => ({
        id: `field-${f.id}`, name: f.name,
        done: () => state.fields[f.id].unlocked,
        run: () => {
            state.unlock(f.id, Date.now(), true);
            $('debug').classList.add('hidden');
            revealUnlocked();
        },
    })),
    { id: 'arsenal', name: L('FULL ARMORY', 'ARMERÍA COMPLETA'), done: () => ARSENAL_KINDS.every((k) => ARSENAL[k].every((x) => state.ownsGear(k, x.id))), run: () => state.ownAllGear() },
    // Torreta de cada campo: lo desbloquea y lo sube al máximo si hace falta
    ...FARM.fields.map((f) => ({
        id: `turrets-${f.id}`, name: `${L('TURRET', 'TORRETA')}: ${CROPS[f.crop].name || f.name}`,
        done: () => state.fields[f.id].turrets,
        run: () => {
            $('debug').classList.add('hidden');
            if (!state.fields[f.id].unlocked) {
                state.unlock(f.id, Date.now(), true);
                revealUnlocked();
            }
            const st = state.fields[f.id];
            st.level = f.levels.length - 1;
            st.left = Math.max(st.left, state.sheaves(f.id));
            farm.setLevel(f.id, st.level);
            buyTurrets(f.id, true);
        },
    })),
];
const unlockBtns = {};
for (const u of unlockables) {
    const row = document.createElement('div');
    row.className = 'ks-row unlock-row';
    row.innerHTML = `<span>${u.name}</span><button class="unlock-one" id="unlock-${u.id}"></button>`;
    const b = row.querySelector('button');
    b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (u.done()) return;
        u.run();
        sfx.play('power');
        updateCounts();
        refreshUnlockRows();
    });
    $('unlock-rows').appendChild(row);
    unlockBtns[u.id] = b;
}
function refreshUnlockRows() {
    for (const u of unlockables) {
        const b = unlockBtns[u.id], done = u.done();
        b.disabled = done;
        b.textContent = done ? L('DONE', 'YA') : L('UNLOCK', 'DESBLOQUEAR');
    }
}
tapBtn('ks-default', () => {
    Settings.set('streaks', null);
    setStreakCounts(null);
    refreshStreakRows();
    sfx.play('ui');
});
refreshStreakRows();

// ---------- Depuración de la casa (la tabla de la derecha) ----------
// Lo que necesita recargar la página (bajar de nivel o repetir la cinemática del ovni: la
// parcela vuelve a ensuciarse al construirse) se guarda, recarga y vuelve a abrir el debug
function reloadToDebug() {
    state.save();
    try {
        sessionStorage.setItem('cofd.reopenDebug', '1');
    } catch { /* sin almacenamiento */ }
    location.reload();
}
function refreshHomeRows() {
    $('home-level').textContent = state.house.level;
}
// La casa directamente al nivel n (subir se ve en el mapa; bajar recarga)
function setHomeLevel(n) {
    n = Math.min(FARM.house.levels.length - 1, Math.max(0, n));
    if (n === state.house.level) return sfx.play('deny');
    const down = n < state.house.level;
    state.setHouseLevel(n);
    if (down) return reloadToDebug();
    farm.setHouseLevel(n);
    sfx.play('power');
    refreshHomeRows();
    refreshPanel();
}
// La casa al máximo ya (con ella sale la tienda para personalizarla)
function maxHouseNow() {
    if (state.houseMaxed) return false;
    state.setHouseLevel(FARM.house.levels.length - 1);
    farm.setHouseLevel(state.house.level);
    updateCounts();
    return true;
}
for (const [row, step] of [['home-level-row', (d) => setHomeLevel(state.house.level + d)]]) {
    for (const b of $(row).querySelectorAll('.ks-step')) {
        b.addEventListener('click', (e) => {
            e.stopPropagation();
            step(Number(b.dataset.d));
        });
    }
}
// Todo lo de la casa: nivel máximo y la tienda entera comprada y puesta
tapBtn('btn-home-all', () => {
    const crashed = maxHouseNow();
    const bought = state.unlockHome();
    applyLook();
    updateCounts();
    refreshHomeRows();
    sfx.play(crashed || bought ? 'power' : 'miss');
    if (!crashed && !bought) return;
    $('debug').classList.add('hidden');
    rig.focus(15, -15);
    setTimeout(() => stage(L('ALL UNLOCKED!', '¡TODO DESBLOQUEADO!'), `${L('FARMHOUSE', 'CASA')} · ${L('HOUSE SHOP', 'TIENDA DE LA CASA')}`), 350);
});
// La casa de serie: colores de siempre y la parcela vacía (lo comprado se olvida)
tapBtn('btn-home-reset', () => {
    state.resetHome();
    applyLook();
    sfx.play('ui');
    refreshHomeRows();
});
// Borrar el progreso: el primer toque arma el botón y el segundo (antes de 3 s) borra y recarga
let resetArmed = 0;
tapBtn('btn-prologue', () => {
    state.prologue = false;
    state.save();
    location.reload();
});
tapBtn('btn-reset', () => {
    const el = $('btn-reset');
    if (!resetArmed) {
        sfx.play('ui');
        el.classList.add('armed');
        el.textContent = L('SURE? CLICK AGAIN', '¿SEGURO? HAZ CLIC OTRA VEZ');
        resetArmed = setTimeout(() => {
            resetArmed = 0;
            el.classList.remove('armed');
            el.textContent = L('RESET PROGRESS', 'BORRAR PROGRESO');
        }, 3000);
        return;
    }
    clearTimeout(resetArmed);
    FarmState.reset();
    // Que la partida que sigue en memoria no vuelva a guardarse antes de recargar
    state.save = () => {};
    location.reload();
});
// Volumen de la música y del sonido (Ajustes): de 0 a 10; a 0, apagados. Se oye al moverlo
for (const [key, vol] of [['music', 'musicVol'], ['sfx', 'sfxVol']]) {
    const el = $(`vol-${key}`), row = el.parentElement;
    const show = () => {
        const n = Number(el.value);
        $(`vol-${key}-n`).textContent = n;
        el.style.setProperty('--k', `${n * 10}%`);
        row.classList.toggle('off', n === 0);
    };
    el.value = Settings[key] ? Math.round(Settings[vol] * 10) : 0;
    show();
    el.addEventListener('input', () => {
        const n = Number(el.value), on = n > 0;
        show();
        if (on) Settings.set(vol, n / 10);
        Settings.set(key, on);
        sfx.unlock();
        if (key === 'sfx') {
            sfx.setLevel(on ? n / 10 : 0);
            sfx.play('tab');
        } else {
            music.setLevel(n / 10);
            music.enabled = on;
            if (on) startMusic();
            else music.stop();
        }
    });
    // (que tocarlo no cuente como tocar el mapa)
    for (const ev of ['pointerdown', 'click']) el.addEventListener(ev, (e) => e.stopPropagation());
}
for (const el of document.querySelectorAll('.toggle')) {
    const key = el.dataset.key;
    el.classList.toggle('off', !Settings[key]);
    el.addEventListener('click', () => {
        const on = Settings.toggle(key);
        el.classList.toggle('off', !on);
        if (key === 'sfx') sfx.enabled = on;
        if (key === 'freeCosts' || key === 'freeHome') {
            state[key] = on;
            updateCounts();
            refreshPanel();
        }
        if (key === 'music') {
            music.enabled = on;
            if (on) startMusic();
            else music.stop();
        }
        sfx.play('ui');
    });
}
try {
    if (sessionStorage.getItem('cofd.reopenSettings')) {
        sessionStorage.removeItem('cofd.reopenSettings');
        $('settings').classList.remove('hidden');
    }
    if (sessionStorage.getItem('cofd.reopenDebug')) {
        sessionStorage.removeItem('cofd.reopenDebug');
        refreshDebug();
        $('debug').classList.remove('hidden');
    }
} catch { /* sin almacenamiento */ }

// ---------- La historia: los regalos del trigo mágico y la llamada del mercader ----------
// Cuando toca (y con la granja tranquila: sin menús ni cinemáticas), el trigo mágico brota en el
// mapa, habla y deja su regalo: con el trigo a nivel 2, las rachas de cultivos; a nivel 3, las
// alienígenas (y empiezan a venir alienígenas); al máximo, la caja sorpresa. Con los tomates al
// máximo llama el mercader y viene por primera vez; tras la primera venta, el trigo mágico abre la
// casa (y las parcelas, a la venta). Cada cosa, una vez (state.story)
const STORY = {
    crop: {
        when: () => state.fields.wheat.unlocked && state.fields.wheat.level >= 1,
        at: () => farm.fields.wheat.rect,
        lines: [
            L("YOU'RE DOING REALLY WELL!", '¡LO ESTÁS HACIENDO MUY BIEN!'),
            L('I HAVE A GIFT FOR YOU.', 'TENGO UN REGALO PARA TI.'),
            L('HARVEST IN A ROW AND YOU WILL EARN GRENADES.', 'RECOGE SEGUIDO Y GANARÁS GRANADAS.'),
            L('YOU CAN SEE AND MANAGE YOUR STREAKS IN THE ARMORY, IN YOUR BARN.', 'PUEDES VER Y GESTIONAR TUS RACHAS EN EL ARMAMENTO, EN TU GRANERO.'),
        ],
        gift: 1,
        stage: [L('NEW: CROP STREAKS!', '¡NUEVO: RACHAS DE CULTIVOS!'), L('HARVEST IN A ROW TO EARN GRENADES', 'RECOGE SEGUIDO PARA GANAR GRANADAS')],
    },
    alien: {
        when: () => state.fields.wheat.unlocked && state.fields.wheat.level >= 2,
        at: () => farm.fields.wheat.rect,
        lines: [
            L('CAREFUL...', 'TEN CUIDADO...'),
            L('SOMETIMES THEY TRY TO STEAL YOUR CROPS.', 'A VECES INTENTAN ROBARTE LOS CULTIVOS.'),
            L("I'LL LEAVE YOU A SECRET TOOL TO HELP YOU DEFEND THEM.", 'TE DEJO UNA HERRAMIENTA SECRETA PARA FACILITARTE LA DEFENSA.'),
            L('SHOOT THE THIEVES TO EARN IT. YOU WILL FIND IT IN THE ARMORY, WITH YOUR OTHER STREAKS.', 'ABATE A LOS LADRONES PARA GANARLA. LA TIENES EN EL ARMAMENTO, CON TUS OTRAS RACHAS.'),
        ],
        gift: 2,
        stage: [L('NEW: ALIEN STREAKS!', '¡NUEVO: RACHAS ALIENÍGENAS!'), L('SHOOT THE THIEVES: MISSILE, BOMBER AND NUKE', 'ABATE A LOS LADRONES: MISIL, BOMBARDERO Y NUCLEAR')],
    },
    box: {
        when: () => state.fields.wheat.unlocked && state.maxed('wheat'),
        at: () => farm.fields.wheat.rect,
        lines: [
            L('YOUR WHEAT IS AT ITS BEST!', '¡TU TRIGO ESTÁ AL MÁXIMO!'),
            L('ONE MORE UPGRADE AND YOU CAN AUTOMATE IT.', 'SI LO SUBES UN NIVEL MÁS, PODRÁS AUTOMATIZARLO.'),
            L("AND FOR NEXT TIME, I'LL LEAVE YOU A GIFT TO MAKE HARVESTING EASIER.", 'Y PARA LA PRÓXIMA VEZ, TE DEJO UN REGALO QUE TE AYUDARÁ A COSECHAR MÁS FÁCILMENTE.'),
            L('IT WILL SHOW UP NEXT TIME YOU HARVEST SOMETHING. LOOK AT THE TOWERS ACROSS FROM YOU.', 'APARECERÁ LA PRÓXIMA VEZ QUE COSECHES ALGO. MIRA EN LAS TORRES DE ENFRENTE.'),
        ],
        gift: 2,
        stage: [L('NEW: MYSTERY BOX!', '¡NUEVO: CAJA SORPRESA!'), L('IT SHOWS UP ON A TOWER: JUMP THERE AND SHOOT IT', 'SALE EN UNA TORRE: SALTA A ELLA Y DISPÁRALE')],
    },
    house: {
        when: () => state.story.sold,
        // (la casa está aparcada: con la primera venta se abren las parcelas, a la venta)
        at: () => (FARM.house.hidden ? { cx: BARN_DEF.x, cz: BARN_DEF.z + 6 } : { cx: farm.byId.house.def.x, cz: farm.byId.house.def.z + 4.5 }),
        lines: FARM.house.hidden ? [
            L('YOUR FIRST SALE! WELL DONE.', '¡TU PRIMERA VENTA! BIEN HECHO.'),
            L('I HAVE AN IDEA FOR THAT MONEY...', 'SE ME OCURRE UNA IDEA PARA USAR ESE DINERO...'),
            L('WITH GOLD YOU CAN BUY ANY PLOT YOU LIKE: PIGS, COWS, SHEEP, HENS... GROW YOUR FARM!', 'CON EL ORO PODRÁS COMPRAR LAS PARCELAS QUE QUIERAS: CERDOS, VACAS, OVEJAS, GALLINAS... ¡AMPLÍA TU GRANJA!'),
        ] : [
            L('YOUR FIRST SALE! WELL DONE.', '¡TU PRIMERA VENTA! BIEN HECHO.'),
            L('I HAVE AN IDEA FOR THAT MONEY...', 'SE ME OCURRE UNA IDEA PARA USAR ESE DINERO...'),
            L('A HOUSE OF YOUR OWN! AND WITH GOLD YOU CAN BUY ANY PLOT YOU LIKE.', '¡TU PROPIA CASA! Y CON EL ORO PODRÁS COMPRAR LAS PARCELAS QUE QUIERAS.'),
        ],
        gift: 2,
        give: () => (FARM.house.hidden ? refreshGates() : revealHouse()),
        stage: FARM.house.hidden ? [L('PLOTS FOR SALE!', '¡PARCELAS A LA VENTA!'), L('BUY THEM WITH GOLD, IN ANY ORDER', 'CÓMPRALAS CON ORO, EN EL ORDEN QUE QUIERAS')]
            : [L('HOUSE UNLOCKED!', '¡CASA DESBLOQUEADA!'), L('AND THE PLOTS ARE FOR SALE', 'Y LAS PARCELAS, A LA VENTA')],
    },
};
let storyBusy = false;
const menuOpen = () => ['streaks', 'debug', 'settings', 'ufo-shop', 'merchant', 'well', 'call'].some((id) => !$(id).classList.contains('hidden'));
function checkStory() {
    if (state.gatesOff || storyBusy || mode !== 'farm' || inCine() || prologue.active || farm.introT < 2.5 || reveals.length || menuOpen()) return;
    const step = ['crop', 'alien', 'box'].find((k) => !state.story[k] && STORY[k].when());
    if (step) return magicVisit(step);
    if (!state.story.merchant && state.fields.wool.unlocked && state.maxed('wool')) return merchantCall();
    if (!state.story.house && STORY.house.when()) return magicVisit('house');
}

// El trigo mágico brota donde toca, habla y deja su regalo (con su cartel)
function magicVisit(step) {
    const S = STORY[step], r = S.at();
    storyBusy = true;
    select(null);
    leaveMap(false);
    rig.focus(r.cx, r.cz - 1.5); // (el trigo flota alto: la vista algo por detrás, para que se vea entero)
    rig.zoomTarget = 1.2;
    // (el regalo, al decirlo; su cartel grande, cuando ya se ha ido)
    prologue.visit(r.cx, r.cz, S.lines, {
        [S.gift]: () => {
            state.tell(step);
            if (S.give) S.give();
            sfx.play('achievement');
            updateCounts();
        },
    }, () => {
        storyBusy = false;
        rig.zoomTarget = 1;
        updateCounts();
        setTimeout(() => stage(...S.stage), 200);
    });
}

// La llamada del mercader: suena hasta que se contesta; habla, cuelga y viene por primera vez
const CALL = [
    L('HELLO, NEIGHBOUR! I AM THE MERCHANT. A HUMAN, LIKE YOU. VERY NORMAL.', '¡HOLA, VECINO! SOY EL MERCADER. UN HUMANO, COMO TÚ. MUY NORMAL.'),
    L('WORD IS YOUR WOOL IS THE FINEST IN THE VALLEY.', 'ME HAN DICHO QUE TU LANA ES LA MEJOR DEL VALLE.'),
    L('I BUY CROPS AT A GOOD PRICE: IN GOLD COINS. REAL GOLD.', 'TE COMPRO LA COSECHA A BUEN PRECIO: EN MONEDAS DE ORO. DE ORO DE VERDAD.'),
    L("I'M ON MY WAY, BY CAR. DROP BY MY STALL WHENEVER YOU LIKE.", 'VOY PARA ALLÁ, EN MI COCHE. PÁSATE POR MI PUESTO CUANDO QUIERAS.'),
];
let callAt = -1, ringT = 0;
function merchantCall() {
    storyBusy = true;
    select(null);
    callAt = -1;
    $('call').classList.add('ringing');
    $('call').classList.remove('hidden');
    $('call-btn').textContent = L('ANSWER', 'CONTESTAR');
    ringT = 0;
}
function updateCall(dt) {
    if ($('call').classList.contains('hidden') || callAt >= 0) return;
    if ((ringT -= dt) <= 0) {
        ringT = 1.1;
        sfx.play('ring');
    }
}
$('call').addEventListener('pointerdown', (e) => e.stopPropagation());
tapBtn('call-btn', () => {
    sfx.play('ui');
    if (++callAt < CALL.length) {
        $('call').classList.remove('ringing');
        $('call-line').textContent = CALL[callAt];
        $('call-btn').textContent = callAt === CALL.length - 1 ? L('HANG UP', 'COLGAR') : L('NEXT', 'SIGUIENTE');
        return;
    }
    // Cuelga: ya es de la granja y viene ya (el ovni-coche entra por su surco)
    $('call').classList.add('hidden');
    state.tell('merchant');
    refreshGates();
    merchantClock.arriveNow();
    const at = vParcel(farm.village.byId.m0.spot.x, farm.village.byId.m0.spot.z);
    rig.focus(at.x, at.z);
    rig.zoomTarget = 1.2;
    storyBusy = false;
    updateCounts();
});

// La casa se desbloquea con magia (la de antes, en ruinas, sale de la tierra girando); desde
// ahora se arregla y se mejora, y las parcelas están a la venta
function revealHouse() {
    const h = farm.byId.house;
    refreshGates();
    magicReveal(h.def.x, h.def.z, [{ o: h.root, x: h.def.x, z: h.def.z, delay: 0 }], { beamW: 4, ring: 12 });
    rig.focus(h.def.x, h.def.z + 1);
}

// ---------- Bucle ----------
let last = performance.now();
let uiT = 0;
const _w = new THREE.Vector3();
let paused = false;
function frame(now) {
    if (paused) return; // las pruebas lo paran al acabar
    requestAnimationFrame(frame);
    // En modo prueba, como mucho a CONFIG.test.fps (el tiempo de juego sigue al real)
    if (CONFIG.test && now - last < 1000 / CONFIG.test.fps - 1) return;
    // (en el modo tráiler, ?trailer, el juego puede ir más lento: game/Trailer.js)
    const dt = Math.min(CONFIG.sim.maxFrame, (now - last) / 1000) * TRAILER.speed;
    last = now;
    time += dt;
    applyNight(dt);
    updateAtmosphere(dt);
    syncMusic();
    if ((clockT -= dt) <= 0) {
        clockT = 0.25;
        updateClock();
        if (!$('debug').classList.contains('hidden')) $('dbg-art-cost').textContent = `${renderer.calls} draw calls · GPU ${renderer.gpuMs === null ? '?' : renderer.gpuMs.toFixed(2)} ms · ${(dt * 1000).toFixed(1)} ms/frame`;
        if (mode === 'farm') refreshDock();
    }
    pollPad(dt);
    keyInput(dt);
    if (prologue.active) prologue.update(dt, time, farmParticles);
    if (mode === 'prologue') {
        if (prologue.scene) renderer.render(prologue.scene, prologue.camera, dt);
        return;
    }

    autoHarvest(dt);
    // El mapa alejado, con algo más de detalle (el píxel se afina un poco, hasta un 25 %, según se
    // aleja la vista; MAPA la aleja hasta ~10)
    renderer.setDetail(mode === 'farm' ? 1 + Math.round(Math.min(1, Math.max(0, (rig.zoom - 1.6) / 6)) * 5) * 0.05 : 1);
    if (mode === 'farm') {
        checkStory();
        updateCall(dt);
    }
    if (mode === 'farm' || mode === 'toSnipe') {
        const progress = progressNow;
        for (const f of FARM.fields) progress[f.id] = state.progress(f.id); // (el mismo objeto cada fotograma)
        farm.camera = rig.camera; // (las plantas fuera de cámara no se mueven)
        farm.zoom = rig.zoom;
        farm.update(dt, time, progress);
        if (mode === 'toSnipe') {
            modeT += dt;
            renderer.flash(INK, Math.max(0, (modeT - 0.35) / 0.4));
            if (modeT > 0.8) enterSnipe();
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
        pond.update(dt, time, ride.mode === 'lasso' ? ride : null, ride.mode ? rig.camera.position : null);
        wilds.update(dt, time, farm.nightK || 0);
        // (el viento al volar: más cuanto más rápido)
        sfx.wind(ride.mode === 'ride' && ride.air && !duckMenuOpen() ? (ride.spd - 5) / 30 : 0);
        if (!duckCine) pond.updateCloud(dt);
        if (entryCine) updateEntryCine(dt);
        else if (mode === 'farm' && ride.mode) {
            duckEvents(ride.update(dt, duckMenuOpen() ? NO_KEYS : keys, rig.camera));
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
        if (albumShot) takeAlbumShot(); // (justo después de dibujar: el lienzo aún tiene la imagen)
    }
    if (mode === 'snipe' || mode === 'toFarm') {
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
        $('snipe-hint').classList.toggle('gone', sniper.moving || sniper.scoped || time - snipeStart > 6);
        updateStreak();
        updatePredator();
        if (mode === 'toFarm') {
            modeT += dt;
            renderer.flash(INK, Math.min(1, modeT / 0.35));
            if (modeT > 0.4) enterFarm();
        }
        if (mode !== 'farm') trailerRender(() => renderer.render(sniper.scene, sniper.camera, dt), sniper.camera, sniper.rifle.root);
    }
}
const progressNow = {}; // (lo que lleva crecido cada campo: se rellena cada fotograma)
// ---------- Foto ----------
// Sin la interfaz, se dibuja el mapa y se guarda la imagen (a píxel grande, con el nombre del juego)
function takePhoto() {
    if (mode !== 'farm') return;
    document.body.classList.add('photo');
    requestAnimationFrame(() => requestAnimationFrame(() => {
        renderer.render(farmScene, rig.camera, 0);
        const w = canvas.width, h = canvas.height, s = Math.max(2, Math.round(1080 / h));
        const out = Object.assign(document.createElement('canvas'), { width: w * s, height: h * s }), c = out.getContext('2d');
        c.imageSmoothingEnabled = false;
        c.drawImage(canvas, 0, 0, w * s, h * s);
        c.font = `${8 * s}px 'Press Start 2P', monospace`;
        c.textAlign = 'right';
        c.fillStyle = '#2a1a0e';
        c.fillText('CALL OF FARM DUTY', w * s - 6 * s + s, h * s - 6 * s + s);
        c.fillStyle = '#fff3d6';
        c.fillText('CALL OF FARM DUTY', w * s - 6 * s, h * s - 6 * s);
        document.body.classList.remove('photo');
        renderer.flash(0xffffff, 0.8);
        sfx.play('ui');
        const d = new Date(), stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
        const a = Object.assign(document.createElement('a'), { href: out.toDataURL('image/png'), download: `call-of-farm-duty-${stamp}.png` });
        document.body.appendChild(a);
        a.click();
        a.remove();
        medal(L('PHOTO SAVED', 'FOTO GUARDADA'));
    }));
}

// ---------- Álbum del pueblo ----------
// Al subir de nivel el pueblo, en plenos fuegos artificiales, una foto (pequeña, en JPEG) que se
// guarda en el álbum: una por nivel, como polaroids; los niveles que faltan, en blanco
const ALBUM = 'cofd-album', ALBUM_NEW = 'cofd-album-new';
const albumGet = () => { try { return JSON.parse(localStorage.getItem(ALBUM) || '{}'); } catch { return {}; } };
let albumShot = 0;
function takeAlbumShot() {
    const lv = albumShot;
    albumShot = 0;
    try {
        const src = renderer.gl.domElement, w = 480, h = Math.round((w * src.height) / src.width);
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.drawImage(src, 0, 0, w, h);
        const A = albumGet();
        A[lv] = { img: c.toDataURL('image/jpeg', 0.82), at: Date.now() };
        snapFx(A[lv].img);
        localStorage.setItem(ALBUM, JSON.stringify(A));
        localStorage.setItem(ALBUM_NEW, '1');
    } catch { /* sin almacenamiento */ }
    updateAlbumBtn();
}
// El momento de la foto: clic, flash, el visor se aprieta y la polaroid vuela al botón del álbum
function snapFx(img) {
    sfx.play('shutter');
    renderer.flash(0xffffff, 1);
    const vf = $('viewfinder');
    vf.classList.add('snap');
    setTimeout(() => vf.classList.add('hidden'), 260);
    const fly = document.createElement('div'), w = Math.min(innerWidth * 0.5, 520);
    fly.className = 'album-fly';
    fly.innerHTML = `<img src="${img}" alt="">`;
    fly.style.width = `${w}px`;
    fly.style.left = `${(innerWidth - w) / 2}px`;
    fly.style.top = `${innerHeight * 0.2}px`;
    fly.style.transform = 'rotate(-4deg)';
    document.body.appendChild(fly);
    setTimeout(() => {
        const b = $('btn-album').getBoundingClientRect(), f = fly.getBoundingClientRect(), k = 38 / f.width;
        fly.style.transformOrigin = '0 0';
        fly.style.transform = `translate(${b.left - f.left}px, ${b.top - f.top}px) scale(${k}) rotate(12deg)`;
        fly.style.opacity = '0';
    }, 380);
    setTimeout(() => fly.remove(), 1200);
}
// (el botón, siempre: aunque aún no haya fotos, se ve qué niveles faltan)
function updateAlbumBtn() {
    $('btn-album').classList.remove('hidden');
    let nw = false;
    try { nw = localStorage.getItem(ALBUM_NEW) === '1'; } catch { /* sin almacenamiento */ }
    $('btn-album').classList.toggle('new', nw); // (el punto rojo: hay foto nueva sin ver)
}
function renderAlbum() {
    const A = albumGet();
    $('album-grid').innerHTML = VILLAGE_LEVELS.slice(1).map((V, i) => {
        const lv = i + 1, p = A[lv], tilt = (((lv * 37) % 7) - 3) * 0.6;
        return p
            ? `<figure class="album-photo" style="--r:${tilt}deg"><img src="${p.img}" alt=""><figcaption>${L('LV', 'NV')}.${lv} · ${V.name}</figcaption></figure>`
            : `<figure class="album-photo empty" style="--r:${tilt}deg"><div class="album-blank">?</div><figcaption>${L('LV', 'NV')}.${lv}</figcaption></figure>`;
    }).join('');
}
const closeAlbum = () => { $('album').classList.add('hidden'); $('album-big').classList.add('hidden'); };
// (tocar una foto: en grande; tocarla otra vez, de vuelta)
$('album-grid').addEventListener('click', (e) => {
    if (e.target.tagName !== 'IMG') return;
    $('album-big').src = e.target.src;
    $('album-big').classList.remove('hidden');
});
$('album-big').addEventListener('click', (e) => { e.stopPropagation(); $('album-big').classList.add('hidden'); });
tapBtn('btn-album', () => {
    renderAlbum();
    $('album').classList.remove('hidden');
    try { localStorage.removeItem(ALBUM_NEW); } catch { /* sin almacenamiento */ }
    updateAlbumBtn();
});
tapBtn('album-close', closeAlbum);
$('album').addEventListener('click', (e) => e.target === $('album') && closeAlbum());
updateAlbumBtn();

// ---------- Resumen al volver ----------
// Se apunta cuándo se jugó por última vez; al volver tras un rato (al abrir o al volver a la
// pestaña), una tarjeta con el tiempo fuera, lo que está listo para recoger, lo que está a punto y
// si ha llegado el mercader
const SEEN = 'cofd-seen', AWAY = 3 * 60 * 1000;
const seenAt = () => { try { return Number(localStorage.getItem(SEEN)) || 0; } catch { return 0; } };
const markSeen = () => { try { localStorage.setItem(SEEN, String(Date.now())); } catch { /* sin almacenamiento */ } };
let welcomeFrom = CONFIG.test ? 0 : seenAt();
setInterval(() => { if (document.visibilityState === 'visible') markSeen(); }, 10000);
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') markSeen();
    else if (Date.now() - seenAt() > AWAY) welcomeFrom = seenAt();
});
function showWelcome() {
    const away = Date.now() - welcomeFrom;
    welcomeFrom = 0;
    markSeen();
    if (away < AWAY || mode !== 'farm' || inCine()) return;
    // Tres líneas como mucho: cuántas cosechas están listas, la siguiente que madura y los
    // mercaderes que hay en el pueblo (el detalle, en el mapa)
    const items = [], open = FARM.fields.filter((def) => state.fields[def.id].unlocked);
    const ready = open.filter((def) => state.isReady(def.id));
    if (ready.length) items.push(`${ico(CROPS[ready[0].crop].icon)}<span>${ready.length === 1 ? L(`${ready[0].name}: READY`, `${ready[0].name}: LISTO`) : L(`${ready.length} CROPS READY`, `${ready.length} COSECHAS LISTAS`)}</span>`);
    const next = open.filter((def) => !state.isReady(def.id)).map((def) => ({ def, left: (1 - state.progress(def.id)) * CROPS[def.crop].growTime })).sort((x, y) => x.left - y.left)[0];
    if (next) items.push(`${ico(CROPS[next.def.crop].icon)}<span>${L(`${next.def.name}: IN ${fmt(next.left)}`, `${next.def.name}: EN ${fmt(next.left)}`)}</span>`);
    const hereNow = MERCHANTS.filter((d) => clocks[d.id].here);
    if (hereNow.length) items.push(`${ico('merchant')}<span>${hereNow.length === 1 ? hereNow[0].name : L(`${hereNow.length} MERCHANTS IN THE VILLAGE`, `${hereNow.length} MERCADERES EN EL PUEBLO`)}</span>`);
    if (!items.length) return;
    const m = Math.round(away / 60000), h = Math.floor(m / 60);
    const t = h ? `${h} H ${m % 60} MIN` : `${m} MIN`;
    $('welcome-title').innerHTML = `${L('WELCOME BACK!', '¡HOLA DE NUEVO!')}<small>${L(`YOU WERE AWAY ${t}`, `HAS ESTADO FUERA ${t}`)}</small>`;
    $('welcome-list').innerHTML = items.map((x) => `<li>${x}</li>`).join('');
    $('welcome').classList.remove('hidden');
    sfx.play('achievement');
}
tapBtn('welcome-ok', () => $('welcome').classList.add('hidden'));
tapBtn('btn-photo', takePhoto);
$('welcome').addEventListener('pointerdown', (e) => e.stopPropagation());

// La casa como se dejó en la tienda
applyLook();
updateCounts();
if (!state.prologue && (!CONFIG.test || new URLSearchParams(location.search).has('prologue'))) {
    mode = 'prologue';
    document.body.classList.add('prologue');
    dayNight.force = 'dusk'; // el prólogo, al atardecer
    prologue.start();
}
requestAnimationFrame(frame);
// La portada (título) se queda un momento aunque cargue rápido
setTimeout(() => (window.__loaded = true), 900);

if ('serviceWorker' in navigator && !/^(localhost|127\.)/.test(location.hostname)) {
    // (updateViaCache: el navegador comprueba siempre si hay uno nuevo, sin fiarse de su caché)
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
}

// Para las pruebas (Playwright)
window.game = { renderer, wilds, showWilds, startWildsCine, get wildsCine() { return wildsCine; }, atmo, ambient, duckReveal, pond, ride, resetDucks, DUCKS, PITY, get entryCine() { return entryCine; }, get tut() { return tut; }, enterDucks, exitDucks, mountDuck, maybeDuckSecret, get duckCine() { return duckCine; }, albumGet, get townCine() { return townCine; }, goRange, range, allDecor: ALL_DECOR.map((d) => d.id), syncMerchantLife, set cineSpeed(v) { CINE_SPEED = v; }, get wellCine() { return wellCine; }, state, sniper, farm, rig, prologue, dayNight, merchantClock, clocks, openMerchant, openWell, get mode() { return mode; }, harvest, startUnlock, revealUnlocked, upgradeField, upgradeHouse, openShop, get cine() { return inCine(); }, goFarm, select, updateCounts, pause: () => (paused = true) };
