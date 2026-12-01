// El comerciante
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import { inCine } from './shop.js';
import { $, G, clocks, sfx, state } from './ctx.js';
import { farm, farmParticles, rig, rigFocus } from './world.js';
import { flyItem, fmt, ico, merchantCan, merchantDeal, merchantSign, setHtml, stage, updateCounts, vWorld } from './hud.js';
import { closeSheets, select } from './meadow.js';
import { townShow } from './well.js';
import * as THREE from 'three';
import { THEME } from '../content/theme.js';
import { CROPS } from '../content/crops.js';
import { MERCHANT, rareVisit } from '../content/merchant.js';
import { MERCHANTS, MERCHANT_BY_ID, ALL_DECOR, DECOR_BY_ID, VILLAGE, VILLAGE_LEVELS, PER_LEVEL, MARKET, marketNow, TOWN_PERKS, WHERE, residentsAt } from '../content/merchants.js';
import { orderWants } from '../game/FarmState.js';
import { TRUST, LEVEL_NAMES, HELLO, MOOD_LINES, GIFT_EVERY, URGENT } from '../content/merchantLife.js';
import { L } from '../core/I18n.js';

// ---------- Comerciante ----------
// Su reloj (en las pruebas, fuera salvo que DEBUG diga otra cosa). Cuando llega o se va, su ovni
// disfrazado de coche entra o sale por el surco (si se está en el mapa, con aviso)
for (const d of MERCHANTS) farm.village.byId[d.id].setPresent(clocks[d.id].here, false);
// Brillos de las sorpresas (la moneda, el cofre)
farm.onSparkle = (p) => farmParticles.spawn(p.x + (Math.random() - 0.5), p.y + 0.6 + Math.random() * 0.6, p.z + (Math.random() - 0.5), 0, 1.2, 0, 0.12, 0.6, Math.random() < 0.5 ? 0xffffff : 0xffe03a, 0);
let merchantArrived = 0; let merchantNews = null; let marketOn = false; G.dbgHerald = null;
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
        if (here && G.mode !== 'farm') merchantNews = d.id; // (se avisa al volver a la granja)
        if (G.mode === 'farm' && farm.introT > 2) {
            stage(here ? `${d.name}: ${L('HERE!', '¡HA LLEGADO!')}` : `${d.name}: ${L('LEFT', 'SE HA IDO')}`,
                rare ? L('PARTYING: PAYS MORE GOLD!', 'VIENE DE FIESTA: ¡PAGA MÁS ORO!') : here && state.merchants[d.id].gift !== null ? L('BROUGHT YOU A GIFT', 'TE HA TRAÍDO UN REGALO') : here ? `${L('WANTS', 'QUIERE')} ${CROPS[d.fav].name}` : L('WILL BE BACK', 'VOLVERÁ'), true);
            sfx.vehicle(d.vehicle, here);
        }
        if (!here && G.curM === d.id && !$('merchant').classList.contains('hidden')) renderMerchant();
        updateCounts();
    }
    // Antes de llegar, su sombra recorre su surco (los últimos 25 s)
    for (const d of MERCHANTS) {
        const left = clocks[d.id].left, v = farm.village.byId[d.id];
        v.soon = G.dbgHerald === d.id ? 1 : !clocks[d.id].here && left !== null && left < 25 ? 1 - left / 25 : 0;
    }
    // Día de mercado: vienen todos, con farolillos por el cráter (y pagan más)
    const mk = marketNow();
    if (mk !== marketOn) {
        marketOn = mk;
        farm.village.setMarket(mk);
        if (mk && G.mode === 'farm' && farm.introT > 2 && !document.body.classList.contains('cine')) {
            stage(L('MARKET DAY!', '¡DÍA DE MERCADO!'), L('ALL THE MERCHANTS, PAYING MORE', 'TODOS LOS MERCADERES, PAGANDO MÁS'));
            sfx.play('market');
        }
    }
    merchantArrived = Math.max(0, merchantArrived - dt);
    merchantSign.classList.toggle('arrived', merchantArrived > 0 && MERCHANTS.some((d) => clocks[d.id].here));
    if (merchantNews && G.mode === 'farm') {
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
function openMerchant(id = G.curM) {
    if (G.mode !== 'farm' || inCine()) return;
    closeSheets('merchant');
    // (id 'town': el pueblo y sus mejoras)
    G.mTown = id === 'town';
    if (!G.mTown) G.curM = id;
    id = G.curM;
    select(null);
    sfx.play('open');
    const v = farm.village.byId[id], was = !$('merchant').classList.contains('hidden');
    if (!was) G.mView = 'orders';
    rig.zoomTarget = 0.85;
    if (G.mTown) merchantSay(L('EVERYTHING YOU BUY FROM THE MERCHANTS ENDS UP HERE.', 'TODO LO QUE COMPRAS A LOS MERCADERES ACABA AQUÍ.'));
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
    const v = farm.village.byId[G.curM], w = G.mTown ? vWorld(VILLAGE.cx, VILLAGE.cz) : vWorld(v.spot.x, v.spot.z), el = $('merchant');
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
    const id = G.curM, def = MERCHANT_BY_ID[id], v = farm.village.byId[id], clock = clocks[id];
    // La lista: primero, algo aparte, el pueblo; luego cada mercader con su favorito y cuándo se va
    // (si está) o cuándo vuelve (si no)
    // (un retrato por mercader, con su color; el tiempo, debajo, solo en minutos para que no cambie cada segundo)
    setHtml($('merchant-tabs'), `<button data-tab="town" class="m-tab m-town here${G.mTown ? ' on' : ''}" title="${L('YOUR VILLAGE', 'TU PUEBLO')}" aria-label="${L('YOUR VILLAGE', 'TU PUEBLO')}"><i class="m-face"></i></button>` + MERCHANTS.map((d) => {
        const here = farm.village.byId[d.id].open, left = clocks[d.id].left;
        const when = left === null ? '' : `${here ? L('LEAVES', 'SE VA') : L('BACK', 'VUELVE')} ${fmt(left)}`;
        return `<button data-tab="${d.id}" class="m-tab${d.mother ? ' m-mother' : ''}${d.id === id && !G.mTown ? ' on' : ''}${here ? ' here' : ''}${merchantCan(d.id) ? ' can' : ''}" title="${d.name}${when ? ` · ${when}` : ''}" aria-label="${d.name}"><i class="m-face" style="filter:hue-rotate(${hueOf(d.skin)}deg)"></i>${ico(CROPS[d.fav].icon)}</button>`;
    }).join(''));
    $('merchant').classList.toggle('town-on', G.mTown);
    if (G.mTown) return renderTown();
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
    setHtml($('merchant-view'), `<button data-view="orders" class="nb-tab${G.mView === 'orders' ? ' on' : ''}${canSell ? ' can' : ''}">${L('ORDERS', 'ENCARGOS')} ${here ? `${orders.filter(({ o }) => o.done).length}/${orders.length}` : ''}</button>`
        + `<button data-view="rare" class="nb-tab${G.mView === 'rare' ? ' on' : ''}${canBuy ? ' can' : ''}">${L('RARE THINGS', 'COSAS RARAS')} ${mine}/${stock.length}</button>`);
    if (G.mView === 'rare') return setHtml($('merchant-orders'), shopHtml(id, here));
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
    const id = G.curM, visit = clocks[id].visit, tb = e.target.closest('button[data-tab]'), gb = e.target.closest('button[data-gift]'), bb = e.target.closest('button[data-buy]');
    if (tb) return openMerchant(tb.dataset.tab);
    const vb = e.target.closest('button[data-view]');
    if (vb) {
        G.mView = vb.dataset.view;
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

export { updateMerchant, openMerchant, syncMerchantLife, villageUpText, merchantNews2, renderMerchant, merchantDown, PERK_TEXT };
