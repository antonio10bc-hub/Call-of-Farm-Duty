// Interfaz y progresión
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import { prologue } from './prologue.js';
import { $, G, canvas, clocks, renderer, scope, sfx, state } from './ctx.js';
import { farm, farmFx, farmParticles, farmScene, rig } from './world.js';
import { sniper } from './snipe.js';
import { refreshArmory, refreshSigns } from './dock.js';
import { select } from './meadow.js';
import { openShop } from './shop.js';
import { openMerchant } from './merchant.js';
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { CROPS } from '../content/crops.js';
import { FARM, FIELD_BY_ID, worldToPlace, PLACES } from '../content/farm.js';
import { MERCHANTS, TOWN } from '../content/merchants.js';
import { Settings } from '../core/Settings.js';
import { L } from '../core/I18n.js';

// ---------- Interfaz ----------
G.mode = 'farm'; // 'farm' | 'toSnipe' | 'snipe' | 'toFarm'
G.modeT = 0;
G.time = 0;
G.selected = null; // { structure } | { field: id }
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
    // (el mercader, tras su llamada, solo; con el pueblo nacido (nv.1), los otros 2 primeros; y
    // con nuevos vecinos (nv.2), el resto: así hay siempre adornos de sobra para subir de nivel)
    const lv = state.villageLevel;
    for (const [id, c] of Object.entries(clocks)) {
        const movedIn = state.gatesOff || id === 'm0' || lv >= (TOWN.firstIds.includes(id) ? 1 : TOWN.first);
        c.locked = !state.open('merchant') || !movedIn;
    }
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
            const a = G.time * 7 + n * 1.6, h = (t * 4 + n) % 7;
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
    const hud = G.snipeField && !sniper.unlocking ? FIELD_BY_ID[G.snipeField].crop : 'wheat';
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
// (en mitad de una cinemática solo salen sus propios carteles: los avisos sueltos, los pequeños,
// se callan; cine: true, uno pequeño que sí es de la cinemática)
let stageUntil = 0;
const stageBusy = () => performance.now() < stageUntil;
function stageHide() {
    $('stage').classList.remove('show', 'hold');
    stageUntil = 0;
}
function stage(name, sub, small = false, big = false, cine = false) {
    if (small && !cine && document.body.classList.contains('cine')) return;
    stageUntil = performance.now() + (big ? 2700 : 2200);
    $('stage-name').textContent = name;
    $('stage-sub').textContent = sub;
    const el = $('stage');
    el.classList.toggle('small', small);
    el.classList.toggle('big', big);
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
}

// Un aviso grande que se queda hasta que se cumple (stageHide)
function stageHold(name, sub) {
    stage(name, sub, false, true, true);
    stageUntil = Infinity;
    $('stage').classList.add('hold');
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
function merchantDeal(sheet, coins = null, id = G.curM) {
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
const bestMerchant = () => MERCHANTS.find((d) => merchantCan(d.id))?.id || MERCHANTS.find((d) => farm.village.byId[d.id].open)?.id || G.curM;
// El pueblo de los mercaderes, en el mundo (su grupo no se estira: lo de dentro, tal cual) y en
// las coordenadas de su parcela (para la cámara)
const vWorld = (x, z, y = 0) => { const p = farm.places.merchant.position; return { x: x + p.x, y: y + p.y, z: z + p.z }; };
const PM = PLACES.find((P) => P.id === 'merchant');
const vParcel = (x, z) => { const w = vWorld(x, z); return worldToPlace(PM, w.x, w.z); };
// El mercader cuya hoja se ve (o se vio la última vez)
G.curM = 'm0';
G.mView = 'orders'; // la pestaña del mercader: sus encargos o sus cosas raras
G.mTown = false; // en la hoja de los mercaderes, el pueblo (la primera entrada de la lista) en vez de un mercader
// ¿Tiene algo que se le pueda entregar ahora?
// (algo que hacer con él: un encargo que se puede entregar o algo que se puede comprar)
const merchantCan = (id) => farm.village.byId[id].open && (state.ordersFor(clocks[id].visit, id).some((o) => state.canDeliver(o)) || state.stock(clocks[id].visit, id).some((d) => state.canBuy(clocks[id].visit, d, id)));

export { stageBusy, stageHide, stageHold, ray, ndcOf, setHtml, ico, costHtml, refreshGates, RAINBOW, reveals, magicReveal, openBarn, updateBarnFx, syncArtUi, updateCounts, banner, medal, stage, popPlus, killPop, merchantDeal, flyItem, showCorner, updateBoxHud, fmt, signs, wasReady, uiButton, armory, houseSign, ufoSign, merchantSign, vWorld, vParcel, merchantCan };
