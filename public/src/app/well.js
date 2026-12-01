// El pozo de los deseos
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import { openMerchant, renderMerchant, syncMerchantLife, villageUpText } from './merchant.js';
import { $, G, renderer, sfx, state } from './ctx.js';
import { farm, farmFx, farmParticles, farmScene, rig, rigFocus } from './world.js';
import { RAINBOW, costHtml, ico, setHtml, stage, updateCounts, vWorld } from './hud.js';
import { maybeDuckSecret, ride } from './ducks.js';
import { closeDuckMenus, closeSheets, dismount, exitDucks, openDuckMenu, refreshPanel, select, throwLasso } from './meadow.js';
import { tapBtn } from './input.js';
import { inCine } from './shop.js';
import { refreshRifle } from './loadout.js';
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { THEME } from '../content/theme.js';
import { FARM, toWorld } from '../content/farm.js';
import { gearArt } from '../ui/GearArt.js';
import { TIERS, WELL } from '../content/well.js';
import { DECOR_BY_ID, VILLAGE, WHERE } from '../content/merchants.js';
import { L } from '../core/I18n.js';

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
    if (G.mode !== 'farm' || inCine()) return;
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
    if (G.onWellOpen) G.onWellOpen(); // (la primera vez, el trigo mágico: app/story.js)
}
// La cámara, con el pozo en el centro de lo que deja libre su hoja (a la derecha)
function frameWell(x = 135, z = 17) {
    const w = toWorld(x, z), el = $('well');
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
G.CINE_SPEED = CONFIG.test ? 6 : 1; // (game.cineSpeed: para verla a velocidad normal en una captura)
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
    }, art, G.CINE_SPEED);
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
    G.drag = G.pan = null;
    townCine = { id, before, up, view: G.mView, menu, t: 0, done: new Set() };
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
    c.t += dt * G.CINE_SPEED;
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
        stage(D.name, c.none ? L(`YOU WILL SEE IT AT VILLAGE LEVEL ${lv}`, `SE VERÁ CON EL PUEBLO EN NIVEL ${lv}`) : WHERE[D.where], true, false, true);
        sfx.play('decorIn');
    }
    // Si sube de nivel, más despacio y de fiesta: el pueblo entero; lo nuevo, cada cosa de su cubo de
    // luz (en ola desde el centro), entra con el cubo aún entero; los cubos se van con fuegos
    // artificiales; 1,5 s de fuegos y, luego, el cartel del nivel
    const S = G.CINE_SPEED;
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
        if (at(c.photoAt, 'photo')) G.albumShot = c.up.lv;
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
        // (si ahora habla el trigo mágico, el menú vuelve cuando acabe: app/story.js)
        if (G.townStoryNext && G.townStoryNext()) return void (G.reopenMenu = G.mTown ? 'town' : G.curM);
        openMerchant(G.mTown ? 'town' : G.curM);
        G.mView = c.view; // (en la pestaña de antes)
        renderMerchant();
    }
}
function updateWellCine(dt) {
    const c = wellCine;
    if (!c) return;
    c.t += dt * G.CINE_SPEED;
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
    if (G.mode !== 'farm' || !state.upgradeHouse()) return;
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
    G.loEdit = state.arsenal.active;
    refreshRifle();
    $('gear-picker').classList.add('hidden');
    $('streaks').classList.remove('hidden');
}

export { frameWell, openWell, renderWell, wellCine, townCine, townShow, updateFireworks, updateTownCine, updateWellCine, refreshHousePanel, upgradeHouse, openStreaks };
