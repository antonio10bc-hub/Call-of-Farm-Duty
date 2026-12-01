// El dock (abajo, en el centro)
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import { armory, houseSign, ico, medal, merchantCan, merchantSign, signs, ufoSign, uiButton, updateCounts, vParcel, vWorld, wasReady } from './hud.js';
import { $, G, merchantClock, sfx, state } from './ctx.js';
import { farm, rig } from './world.js';
import { ISLAND_SIGNS, caughtN, focusPond, islandSign, pond, showPondSign, wilds, wildsWorld } from './ducks.js';
import { enterDucks, refreshPanel, select } from './meadow.js';
import { goRange, startUnlock } from './range.js';
import { leaveMap } from './input.js';
import { openMerchant } from './merchant.js';
import { openWell } from './well.js';
import * as THREE from 'three';
import { CROPS } from '../content/crops.js';
import { FARM, FIELD_BY_ID, TURRETS, toWorld } from '../content/farm.js';
import { MERCHANTS, VILLAGE, VILLAGE_LEVELS } from '../content/merchants.js';
import { L } from '../core/I18n.js';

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
        go: () => { const c = vParcel(VILLAGE.cx, VILLAGE.cz); dockGo(c.x, c.z, () => openMerchant(MERCHANTS.find((d) => merchantCan(d.id))?.id || MERCHANTS.find((d) => farm.village.byId[d.id].open)?.id || G.curM)); } },
    // (el prado de los patos, ya abierto: la cámara a su estanque)
    { id: 'ducks', icon: 'duck', label: L('DUCK VALLEY', 'VALLE DE LOS PATOS'), show: () => state.ducks.open, alert: () => false,
        go: () => { focusPond(); sfx.play('ui'); } },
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
    const show = G.mode === 'farm' && farm.introT > 1.6;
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
        if (!show && l.care) l.care.classList.add('hidden');
        if (!show) continue;
        // (el prado de los patos, ya abierto: en la orilla de su estanque, que queda a la vista al
        // centrar la cámara en él, con sus botones debajo)
        const P = l.care && state.ducks.open && pond.care.P;
        if (P) _b.set(P.x + P.r * 0.35, pond.care.y0 + 2.2, P.z + P.r * 0.35).project(rig.camera);
        else farm.world((l.rect[0] + l.rect[2]) / 2, 2.2, (l.rect[1] + l.rect[3]) / 2, _b).project(rig.camera);
        placeAt(l.sign, (_b.x * 0.5 + 0.5) * innerWidth, (-_b.y * 0.5 + 0.5) * innerHeight);
        // (el prado de los patos: sus botones debajo y, con el primer pato, su cabeza en el cartel)
        if (l.care) {
            const open = state.ducks.open;
            l.care.classList.toggle('hidden', !open);
            l.care.classList.toggle('busy', !!pond.care.act);
            if (open) placeAt(l.care, (_b.x * 0.5 + 0.5) * innerWidth, (-_b.y * 0.5 + 0.5) * innerHeight);
            if (open && l.sign._duck !== caughtN() > 0) showPondSign(false);
        }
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

export { refreshDock, refreshMerchantSign, refreshUfoSign, refreshArmory, refreshSigns, placeAt, _b, placeBubbles, SOON_LANDS };
