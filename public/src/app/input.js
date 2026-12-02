// Entrada: ratón, toque, teclado y cámara del mapa
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import { goFarm, harvest, openRange, quickAction, range, renderRange, rgView, startUnlock } from './range.js';
import { $, G, M, S, canvas, sfx, state } from './ctx.js';
import { farm, farmParticles, rig, rigFocus } from './world.js';
import { sniper } from './snipe.js';
import { prologue, prologueLocked } from './prologue.js';
import { medal, ndcOf, ray, updateCounts } from './hud.js';
import { allView, ride, wildsWorld } from './ducks.js';
import { buyLand, buyTurrets, dismount, duckMenuOpen, exitDucks, openDuckMenu, reloadTurret, select, syncMusic, throwLasso, upgradeField } from './meadow.js';
import { inCine } from './shop.js';
import { openMerchant } from './merchant.js';
import { openWell, upgradeHouse } from './well.js';
import { menuOpen, storyBusy } from './story.js';
import * as THREE from 'three';
import { FARM } from '../content/farm.js';
import { MERCHANT_BY_ID } from '../content/merchants.js';
import { WONDER } from '../content/mysterybox.js';
import { WORLD_UV } from '../world/Wilds.js';
import { L } from '../core/I18n.js';
import { clamp } from '../core/math.js';

// ---------- Entrada ----------
// Mapa: arrastrar desplaza, la rueda hace zoom, clic selecciona y clic derecho enseña la ficha
// sin mover la cámara.
// Francotirador (como un shooter): la vista es libre y la mirilla está siempre en el centro.
//   El cursor se bloquea y moverlo mira; mantener el botón derecho apunta y soltarlo dispara;
//   el izquierdo dispara al momento. Sin cursor bloqueado, arrastrar con el izquierdo mira.
const pointers = new Map();
G.pan = null; G.drag = null;

function unitsPerPx() {
    return (rig.halfWidth * rig.zoom * 2) / innerWidth;
}

function panBy(dx, dy) {
    const u = unitsPerPx(), y = rig.yaw, sp = Math.sin((M.pitch * Math.PI) / 180);
    // Derecha de la pantalla y "hacia dentro" sobre el suelo
    const rx = Math.cos(y), rz = -Math.sin(y), fx = -Math.sin(y), fz = -Math.cos(y);
    const ox = rig.fx, oz = rig.fz;
    focusTo(rig.fx - rx * dx * u + fx * dy * u / sp, rig.fz - rz * dx * u + fz * dy * u / sp);
    // (a mitad de un zoom hacia el ratón: el punto al que se acerca se mueve con el arrastre)
    if (rig.anchor) { rig.anchor.px += rig.fx - ox; rig.anchor.pz += rig.fz - oz; }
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
    if (G.mode !== 'farm' || inCine() || mapView) return;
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
    // (aunque aún vaya de camino): la cámara se acerca a él o se aleja de él en la misma proporción
    // que la distancia, fotograma a fotograma, y así no se mueve de debajo del ratón)
    ray.setFromCamera(ndcOf(at.x, at.y), rig.camera);
    _zp.constant = -rig.y;
    if (!ray.ray.intersectPlane(_zp, _zv)) return;
    rig.zoomAt(_zv.x, _zv.z);
    // (si el sitio al que llegaría se sale del valle, se va al más cercano de dentro, sin ancla)
    const fx = rig.fx, fz = rig.fz;
    focusTo(fx, fz);
    if (Math.hypot(rig.fx - fx, rig.fz - fz) < 1e-3) rig.zoomAt(_zv.x, _zv.z);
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
    if (G.mode === 'prologue') return prologue.tap();
    // Con el trigo mágico hablando, tocar pasa el texto
    if (prologue.talking) return prologue.next();
    if (isUi(e) || inCine() || prologueLocked()) return;
    if (G.mode === 'farm' && ride.mode) {
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, look: true });
        if (ride.mode === 'lasso' && locked() && e.button === 0) throwLasso(); // (con el ratón ya bloqueado, el clic lanza el lazo)
        return lockMouse();
    }
    if (G.mode === 'farm') {
        // Clic derecho: la ficha de lo que hay debajo, sin mover la cámara
        if (e.button === 2) {
            ray.setFromCamera(ndcOf(e.clientX, e.clientY), rig.camera);
            const hit = farm.pick(ray);
            if (hit && !hit.merchant) select(hit, true);
            return;
        }
        if (e.button !== 0) return;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        G.pan = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false };
    }
    // (en primera persona, el ratón va por mousedown)
});

addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (p && p.look) {
        // (sin ratón bloqueado: arrastrar mira)
        if (!locked() && !prologueLocked()) ride.look((e.clientX - p.x) * 1.5, (e.clientY - p.y) * 1.5);
        p.x = e.clientX; p.y = e.clientY;
        return;
    }
    if (p) {
        p.x = e.clientX;
        p.y = e.clientY;
    }
    if (G.mode === 'farm') {
        if (G.pan && e.pointerId === G.pan.id) {
            const dx = e.clientX - G.pan.lx, dy = e.clientY - G.pan.ly;
            G.pan.lx = e.clientX;
            G.pan.ly = e.clientY;
            if (Math.hypot(e.clientX - G.pan.x, e.clientY - G.pan.y) > 8) G.pan.moved = true;
            if (G.pan.moved) panBy(dx, dy);
        }
        return;
    }
    if (G.mode !== 'snipe' || prologueLocked()) return;
    if (locked()) sniper.look(e.movementX, e.movementY, S.lookMouse);
});

function endPointer(e, cancel) {
    pointers.delete(e.pointerId);
    if (G.mode === 'farm' && G.pan && e.pointerId === G.pan.id) {
        if (!G.pan.moved && !cancel) tapMap(e.clientX, e.clientY);
        G.pan = null;
    }
}
addEventListener('pointerup', (e) => endPointer(e, false));
addEventListener('pointercancel', (e) => endPointer(e, true));

// Botones del ratón en primera persona (mousedown/mouseup también ven el segundo botón
// cuando ya hay otro pulsado, cosa que pointerdown no hace)
addEventListener('mousedown', (e) => {
    if (G.mode !== 'snipe' || isUi(e) || prologueLocked()) return;
    lockMouse();
    if (e.button === 2) sniper.setAds(true);
    else if (e.button === 0) {
        if (locked()) {
            sniper.fire();
            sniper.trigger = true; // (mantenido: las automáticas siguen disparando desde la cadera)
        } else G.drag = { lx: e.clientX, ly: e.clientY };
    }
});
addEventListener('mousemove', (e) => {
    if (ride.mode && locked() && !duckMenuOpen() && !prologueLocked()) ride.look(e.movementX, e.movementY);
    if (G.mode === 'snipe' && G.drag && !locked()) {
        sniper.look(e.clientX - G.drag.lx, e.clientY - G.drag.ly, S.lookMouse);
        G.drag.lx = e.clientX;
        G.drag.ly = e.clientY;
    }
});
addEventListener('mouseup', (e) => {
    if (e.button === 0) sniper.trigger = false;
    if (e.button === 0) G.drag = null;
    if (G.mode === 'snipe' && e.button === 2 && sniper.scoped) sniper.release(true);
});
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('wheel', (e) => {
    if (G.mode === 'farm' && !inCine() && !isUi(e)) zoomBy(Math.exp(e.deltaY * 0.0012), { x: e.clientX, y: e.clientY }); // (la rueda sobre un menú lo desplaza a él, no el mapa; hacia donde está el ratón)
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
    if (hit.field && state.isReady(hit.field) && G.selected && G.selected.field === hit.field) return harvest(hit.field);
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
    if (G.mode === 'prologue') return (k === ' ' || k === 'enter') && prologue.tap();
    if (prologueLocked()) return;
    if (G.mode === 'farm' && ride.mode) {
        if (G.tut) return; // (aprendiendo a volar: ni bajarse ni menús)
        if (k === 'escape') return ride.mode === 'ride' ? dismount() : exitDucks();
        // E (patos) y T (circuitos): la misma tecla abre y cierra su menú (cerrar, como su botón)
        const menu = k === 'e' ? 'duck-book' : k === 't' ? 'duck-times' : null;
        if (menu) return $(menu).classList.contains('hidden') ? openDuckMenu(menu) : $(`${menu}-close`).click();
        if (k === 'q') return dismount();
        if (k === 'x' && ride.run) { ride.stopRun(); sfx.play('deny'); }
        return;
    }
    if (G.mode === 'farm') {
        if (k === 'escape') select(null);
        if ((k === 'enter' || k === ' ') && !menuOpen() && !storyBusy && $('welcome').classList.contains('hidden')) quickAction(); // (con un menú abierto, no)
        return;
    }
    if (G.mode !== 'snipe') return;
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
    if (G.mode === 'snipe' && (k === ' ' || k === 'enter')) sniper.release(true);
});

function keyInput(dt) {
    const x = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    const y = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
    if (!x && !y) return;
    if (G.mode === 'snipe') sniper.look(x, y, S.lookPad * 0.6 * dt);
    else if (G.mode === 'farm') panBy(-x * dt * 500, -y * dt * 500);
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
    if (G.mode === 'farm') {
        if (ax || ay) panBy(-ax * dt * 600, -ay * dt * 600);
        if (down(0)) quickAction();
    } else if (G.mode === 'snipe') {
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
    if (!G.selected || !G.selected.field) return;
    const land = state.landOf(G.selected.field);
    if (land && !state.lands[land.id]) return buyLand(G.selected.field);
    if (state.canUnlock(G.selected.field)) startUnlock(G.selected.field);
    else harvest(G.selected.field);
});
tapBtn('panel-upgrade', () => {
    if (!G.selected) return;
    if (G.selected.field) {
        if (state.fields[G.selected.field].turrets) reloadTurret(G.selected.field);
        else if (state.maxed(G.selected.field)) buyTurrets(G.selected.field);
        else upgradeField(G.selected.field);
    }
    else if (G.selected.structure === 'house') upgradeHouse();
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

export { leaveMap, locked, lockMouse, keys, keyInput, pollPad, tapBtn };
