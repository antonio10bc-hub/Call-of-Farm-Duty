// El final secreto de los patos, la cinemática del prado y la revelación de las Tierras Salvajes
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import { SOON_LANDS, _b, placeAt } from './dock.js';
import { G, INK, M, renderer, sfx, state } from './ctx.js';
import { ambient, farm, farmParticles, farmScene, rig, rigFocus } from './world.js';
import { RAINBOW, ico, medal, stage, uiButton } from './hud.js';
import { closeSheets, enterDucks, select } from './meadow.js';
import { leaveMap } from './input.js';
import { inCine } from './shop.js';
import { townCine } from './well.js';
import * as THREE from 'three';
import { FARM } from '../content/farm.js';
import { ALL_DECOR } from '../content/merchants.js';
import { regionAt, isWater, groundAt, OUT } from '../world/valley.js';
import { SHAPE } from '../render/Particles.js';
import { DuckRide, GHOST_HZ, RIDE_WORLD } from '../game/DuckRide.js';
import { addSolid, addShape } from '../world/Solids.js';
import { DuckPond, POND_AT, MEADOW, lushColor, PW, inPond, footGround, footWalk } from '../world/DuckPond.js';
import { Wilds, WILD_BIOMES, wildGround, wildLand, wildAt, SEA_Y, WORLD_UV } from '../world/Wilds.js';
import { Shockwaves } from '../render/Shockwaves.js';
import { DUCKS, DUCK_BY_ID, CIRCUITS, PITY, BIOMES } from '../content/ducks.js';
import { L } from '../core/I18n.js';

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
    Object.assign(RIDE_WORLD, { ground: footGround(ground), walk: footWalk(walkFoot), roam: (x, z) => regionAt(x, z) !== OUT || wildLand(x, z), bound: { u0: -175, u1: 370, v0: -185, v1: 345 } });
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
// Lo sólido a pie (se choca y se sube a lo bajo): los edificios de la granja y del recinto, el
// pueblo (casas, barrios y lo grande que se compra), los montículos de las cabras y la caseta y
// las cuevas del prado de los patos. Lo pequeño (vallas, flores, farolas...) no: se pasa por todo
{
    for (const m of farm.structures) addSolid(m.root);
    for (const p of farm.compoundPieces) addSolid(p.g);
    const V = farm.village;
    for (const H of Object.values(V.houses)) addShape(V.root, { x: H.lot.x, z: H.lot.z, hx: 1.6, hz: 1.4, ry: H.lot.ry, h: 3.3 }, () => H.on);
    for (const [lv, bands] of Object.entries(V.homeBands)) for (const b of bands) for (const S of b.shapes) addShape(V.root, S, () => V.homeG[lv].visible);
    const BIG = new Set(['fountain', 'statue', 'trophy', 'cone', 'telescope', 'discoball', 'kiosk', 'gas', 'sheds', 'well', 'mill', 'stand', 'busstop', 'billboard', 'tents', 'haystacks', 'crates', 'totem', 'rocket', 'saucer']);
    for (const [id, list] of Object.entries(V.regions)) if (BIG.has(id)) for (const e of list) for (const S of e.shapes) addShape(V.root, S, () => e.on);
    for (const c of V.cars) addSolid(c.g, null, true); // (los coches del pueblo, que se mueven)
    for (const v of farm.views) addSolid(() => v.rocks?.[0] || null);
    for (const o of [MEADOW.hut, ...MEADOW.caves]) addSolid(() => o.g || null);
}
const lakeFlock = () => farm.life.ducks.slice(1); // (el del lacito se queda en el lago)
const SE_LAND = SOON_LANDS.find((l) => l.id === 'se');
// Los carteles de las islas flotantes (en el mapa, con las islas abiertas): su nombre; al tocarlo,
// el ente baja a ella
const DUCK_B_OF = (I) => BIOMES.findIndex((b) => b.id === I.duck);
// (su texto: cuántas especies de su bioma se tienen y su nombre)
function islandSign(S) {
    const mine = DUCKS.filter((d) => d.biome === S.b);
    const html = `<span class="q">${mine.filter((d) => state.ducks.caught[d.id]).length}/${mine.length}</span><span>${S.I.name}</span>`;
    if (S.html !== html) S.sign.innerHTML = S.html = html;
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
const SPOT_FX = { bush: [0x3d8a34, 0x6cc04a, 0xe8402e], tree: [0x4fae4a, 0xff9ac0, 0xffffff], cave: [0x9a948a, 0xd9c8a8], pond: [0xffffff, 0x9fdcff, 0x4aa8e0], love: [0xff7aa8, 0xffffff, 0xffd23f], puff: [0xffffff, 0xf6f3ea] };
pond.onFx = (kind, x, y, z) => farmParticles.burst(x, y, z, 12, SPOT_FX[kind] || SPOT_FX.puff, { speed: 2, up: 2.4, size: 0.12, ttl: 0.5 });
// Los circuitos se abren en orden: cada uno, al acabar el anterior
// (los de las islas, además, solo con las Tierras Salvajes abiertas)
const circuitOpen = (i) => (i === 0 || !!state.ducks.best[CIRCUITS[i - 1].id]) && (!CIRCUITS[i].wild || !!state.ducks.wilds);
pond.unlocked = circuitOpen;
// Al salir un pato: más fácil una especie que aún no se tiene, y la suerte garantizada
pond.has = (id) => !!state.ducks.caught[id];
// (los destellos de los patos raros: estrellitas que suben despacio)
// Los botones de la caseta (comida y juguete): sus sonidos
pond.care.onEvent = (e) => (e === 'love' ? sfx.quack() : sfx.play({ splash: 'drop', eat: 'pop', boing: 'boing' }[e]));
pond.onSparkle = (x, y, z, c) => farmParticles.spawn(x, y, z, 0, 0.5, 0, 0.12, 0.6, c, 0, SHAPE.star);
pond.force = () => (state.ducks.dryM >= PITY.mythic ? 3 : state.ducks.dryL >= PITY.legendary ? 2 : null);
// Un legendario o un mítico en el prado: solo su sonido (si se está en él), sin decir dónde
pond.onRare = (w) => {
    if (ride.mode) sfx.play(w.def.tier === 3 ? 'duckMythic' : 'duckLegend');
};
// El estanque de exhibición: los elegidos en la colección o, si no hay, las últimas especies atrapadas
const showDucks = () => {
    const D = state.ducks;
    // (y si no hay ninguno de esos, los atrapados: partidas de antes de que se guardaran los últimos)
    const ids = D.fav.length ? D.fav : D.recent.length ? D.recent : Object.keys(D.caught).slice(-8);
    return ids.map((id) => DUCK_BY_ID[id]).filter(Boolean);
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
// (una interrogación hasta atrapar el primer pato; luego, la cabeza de un pato)
function showPondSign(pop) {
    const duck = (SE_LAND.sign._duck = caughtN() > 0);
    SE_LAND.sign.className = `field-sign secret${duck ? ' duck' : ''}${pop ? ' pop' : ''}${SE_LAND.sign.classList.contains('hidden') ? ' hidden' : ''}`;
    SE_LAND.sign.innerHTML = `${duck ? ico('duck') : '<span class="q">?</span>'}<span>${L('DUCK MEADOW', 'PRADO DE LOS PATOS')}</span>`;
}
// Bajo el cartel: dar un juguete y dar de comer a los patos del estanque (sin menús: comen o
// juegan y les salen corazones)
const careBar = document.createElement('div');
careBar.className = 'pond-care hidden';
for (const [kind, icon, tip] of [['toy', 'ball', L('GIVE THE DUCKS A TOY', 'DAR UN JUGUETE A LOS PATOS')], ['food', 'feed', L('FEED THE DUCKS', 'DAR DE COMER A LOS PATOS')]]) {
    const b = uiButton('pond-care-btn', () => giveCare(kind));
    b.innerHTML = ico(icon);
    b.title = tip;
    b.dataset.care = kind;
    careBar.appendChild(b);
}
document.getElementById('bubbles').appendChild(careBar);
SE_LAND.care = careBar;
// La cámara sobre el estanque, de cerca (también el botón del valle en la barra de abajo)
function focusPond() {
    const P = MEADOW.ponds[0];
    leaveMap(false);
    select(null);
    rigFocus(P.x + P.r * 0.3, P.z + P.r * 0.3, groundAt(P.x, P.z)); // (algo por debajo: el estanque, arriba; su cartel y sus botones, en medio)
    rig.zoomTarget = 0.85;
}
function giveCare(kind) {
    if (!pond.show.length) pond.setShow(showDucks());
    const r = pond.care.give(kind);
    if (!r) return;
    if (r !== 'busy') focusPond(); // (la cámara se acerca al estanque para verlos comer o jugar)
    if (r === 'busy') return sfx.play('deny');
    sfx.play('ui');
    if (r === 'empty') stage(L('THE POND IS EMPTY', 'EL ESTANQUE ESTÁ VACÍO'), L('CATCH DUCKS TO FILL IT', 'ATRAPA PATOS PARA LLENARLO'));
}
if (state.ducks.open) {
    cleanPond();
    pond.setOpen(true, lakeFlock());
    showPondSign(false);
    if (state.ducks.wilds) showWilds(true);
}

// ---------- La cinemática del prado ----------
G.duckCine = null;
function maybeDuckSecret() {
    // (espera a que el trigo mágico avise de que el pueblo está completo: story.full)
    if (state.ducks.open || G.duckCine || townCine || G.mode !== 'farm' || !villageFull() || !(state.story.full || state.gatesOff)) return;
    select(null);
    closeSheets();
    document.body.classList.add('cine');
    G.drag = G.pan = null;
    const ps = lakeFlock().map((d) => d.g.position);
    const c = ps.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(ps.length);
    G.duckCine = { t: 0, done: new Set(), lake: c, cam: null };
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
    const c = G.duckCine;
    if (!c) return;
    const k = dt * G.CINE_SPEED;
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
        stage(L('THE DUCKS!', '¡LOS PATOS!'), L('...IS THAT A BOMB?', '...¿ESO ES UNA BOMBA?'), true, false, true);
    }
    const f = pond.flight && pond.updateFlight(k, G.time, 5);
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
        G.duckCine = null;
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
G.wildsCine = null;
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
    G.drag = G.pan = null;
    wilds.startReveal();
    floatWorld(0);
    wilds.onLand = (i) => islandLands(i);
    G.wildsCine = { t: 0, done: new Set(), cam: null, ducks: [], n: 0, back: { x: rig.fx, z: rig.fz, y: rig.fy, zoom: rig.zoomTarget } };
}
// Una isla llega arriba: el golpe
function islandLands(i) {
    const c = G.wildsCine, I = WILD_BIOMES[i], [x, z] = FARM.valley.toXZ(I.at[0], I.at[1]);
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
    if (!state.ducks.open || state.ducks.wilds || G.wildsCine || G.duckCine || townCine || G.mode !== 'farm' || inCine() || farm.introT < 2.6) return;
    startWildsCine();
}
function updateWildsCine(dt) {
    waves.update(dt);
    const c = G.wildsCine;
    if (!c) return;
    const k = dt * G.CINE_SPEED;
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
        pond.flap(d.m, 1, G.time);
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
        G.wildsCine = null;
        state.ducks.wilds = true;
        state.save();
    }
    camStep(c, k);
}

export { villageFull, focusPond, pond, wilds, showWilds, wildsWorld, closeWildsWorld, ride, lakeFlock, SE_LAND, islandSign, ISLAND_SIGNS, caughtN, ease, circuitOpen, showDucks, cleanPond, showPondSign, maybeDuckSecret, updateDuckCine, allView, startWildsCine, maybeWildsReveal, updateWildsCine };
