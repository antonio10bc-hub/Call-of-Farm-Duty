// Armamento: las clases
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import { openWell, renderWell, townShow } from './well.js';
import { $, G, S, clocks, merchantClock, sfx, state } from './ctx.js';
import { dayNight, farm, goHome, rig, updateClock } from './world.js';
import { sniper } from './snipe.js';
import { ico, refreshGates, setHtml, stage, syncArtUi, updateCounts } from './hud.js';
import { refreshArmory } from './dock.js';
import { SE_LAND, cleanPond, closeWildsWorld, lakeFlock, maybeDuckSecret, pond, ride, showPondSign, showWilds, startWildsCine, wilds } from './ducks.js';
import { buyTurrets, refreshPanel, revealUnlocked, select, setDuckView } from './meadow.js';
import { goRange } from './range.js';
import { locked, tapBtn } from './input.js';
import { inCine } from './shop.js';
import { PERK_TEXT, merchantNews2, renderMerchant, syncMerchantLife } from './merchant.js';
import { refreshHomeRows } from './debug.js';
import { CROPS } from '../content/crops.js';
import { FARM, FIELD_BY_ID, TURRETS } from '../content/farm.js';
import { KILLSTREAKS, setStreakCounts } from '../content/killstreaks.js';
import { ARSENAL, ARSENAL_KINDS, CLASSES, DEFAULT_LOADOUT, WEAPON_CATS, className, weaponCat } from '../content/arsenal.js';
import { gearArt } from '../ui/GearArt.js';
import { tierOf } from '../content/well.js';
import { rareVisit } from '../content/merchant.js';
import { MERCHANTS, MERCHANT_BY_ID, ALL_DECOR, VILLAGE_LEVELS, PER_LEVEL, MARKET_FORCE } from '../content/merchants.js';
import { MERCHANT_FRESH, orderWants } from '../game/FarmState.js';
import { TRUST, MOODS, FORCE } from '../content/merchantLife.js';
import { WONDER } from '../content/mysterybox.js';
import { DUCKS, CIRCUITS } from '../content/ducks.js';
import { Settings } from '../core/Settings.js';
import { L, switchLang } from '../core/I18n.js';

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
G.loEdit = 0;          // la clase que se está editando
const gearCards = {}, loSlots = {}, ksBtns = {}, classBtns = [];
const cls = () => state.arsenal.classes[G.loEdit];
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
        G.loEdit = i;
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
    Object.assign(inp, { type: 'text', maxLength: 14, value: className(cls(), G.loEdit), spellcheck: false, autocomplete: 'off' });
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
        if (save) state.renameClass(G.loEdit, inp.value);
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
            state.toggleStreak(G.loEdit, k.id);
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
    if (!state.equipGear(kind, pickSel, G.loEdit)) {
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
        b.classList.toggle('on', i === G.loEdit);
        b.classList.toggle('eq', open && i === A.active);
        b.classList.toggle('lock', !open);
    });
    if (!$('class-name').querySelector('input')) $('class-name').textContent = className(c, G.loEdit);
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
    if (G.mode !== 'farm' || inCine() || !left.length) return sfx.play('deny');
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
    if (G.mode === 'snipe') {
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
        ['shot', L('SHOOTING', 'DISPARO'), ['feel', 'streaks']], ['village', L('VILLAGE', 'PUEBLO'), ['merchant', 'village', 'well', 'home']], ['ducks', L('DUCKS', 'PATOS'), ['ducks']], ['story', L('STORY', 'HISTORIA'), ['story']]];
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
    const M = state.merchants[G.curM], lv = state.trustOf(G.curM);
    $('dbg-m-pick').textContent = MERCHANT_BY_ID[G.curM].name;
    $('dbg-m-here').textContent = modeName(clocks[G.curM].force);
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
    const id = G.curM, clock = clocks[id];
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
    G.curM = MERCHANTS[(MERCHANTS.findIndex((d) => d.id === G.curM) + 1) % MERCHANTS.length].id;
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
    if (G.entryCine) { G.entryCine.e.g.removeFromParent(); G.entryCine = null; }
    G.duckCine = null;
    if (G.wildsCine) for (const d of G.wildsCine.ducks) d.m.g.removeFromParent();
    G.wildsCine = null;
    if (wilds.built) wilds.endReveal();
    showWilds(false);
    closeWildsWorld();
    G.tut = null;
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
    if (!state.ducks.open || G.wildsCine || inCine()) return sfx.play('deny');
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
tapBtn('dbg-cine-speed', () => { G.CINE_SPEED = cycle(CINE_SPEEDS, G.CINE_SPEED); refreshSnipeDbg(); sfx.play('ui'); });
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
tapBtn('dbg-herald', () => dbgMerchant((M, id) => (G.dbgHerald = G.dbgHerald === id ? null : id)));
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
    $('dbg-cine-speed').textContent = `x${G.CINE_SPEED}`;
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

export { GEAR, refreshRifle, updateAmmo, refreshDebug, resetDucks };
