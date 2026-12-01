// El ovni y la tienda para personalizar la casa
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import { tapBtn } from './input.js';
import { $, G, sfx, state } from './ctx.js';
import { farm, farmFx, rig, rigFocus } from './world.js';
import { merchantDeal, updateCounts } from './hud.js';
import { refreshUfoSign } from './dock.js';
import { closeSheets, select } from './meadow.js';
import { wellCine } from './well.js';
import { THEME } from '../content/theme.js';
import { FARM, toWorld } from '../content/farm.js';
import { SHOP, SHOP_ITEMS } from '../content/ufo.js';
import { L } from '../core/I18n.js';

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
    if (G.mode !== 'farm' || inCine() || FARM.house.hidden || !state.open('shop') || !state.houseMaxed) return;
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

export { inCine, shopClouds, applyLook, hex, openShop };
