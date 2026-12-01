// Transiciones y el campo de tiro de pruebas
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import { closeSheets, revealUnlocked, select, startMusic } from './meadow.js';
import { $, G, INK, M, renderer, scope, sfx, state } from './ctx.js';
import { farm, rig, rigFocus } from './world.js';
import { cropOf, sniper } from './snipe.js';
import { prologue } from './prologue.js';
import { banner, openBarn, showCorner, stage, updateCounts } from './hud.js';
import { leaveMap, lockMouse, locked } from './input.js';
import { inCine } from './shop.js';
import { GEAR } from './loadout.js';
import * as THREE from 'three';
import { FARM, FIELD_BY_ID } from '../content/farm.js';
import { KILLSTREAKS } from '../content/killstreaks.js';
import { ARSENAL, ARSENAL_KINDS } from '../content/arsenal.js';
import { gearArt } from '../ui/GearArt.js';
import { WONDER } from '../content/mysterybox.js';
import { L } from '../core/I18n.js';

// ---------- Transiciones ----------
G.snipeStart = 0;
// Al campo de tiro: a cosechar (harvest) o a desbloquear un terreno (startUnlock)
function goSnipe(id, unlock) {
    closeSheets();
    leaveMap(false); // (desde la vista MAPA: que al volver no siga puesta)
    sfx.unlock();
    sfx.play('go');
    G.snipeField = id;
    goSnipe.unlock = unlock;
    // Este mismo clic bloquea el cursor: al entrar ya se mira moviéndolo
    lockMouse();
    G.mode = 'toSnipe';
    G.modeT = 0;
    select(null);
    const f = farm.fields[id].rect;
    rig.focus(f.cx, f.cz);
    rig.zoomTarget = M.zoomMin * 0.8;
}

function harvest(id) {
    if (G.mode === 'farm' && state.isReady(id)) goSnipe(id, false);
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
    if (G.mode !== 'farm' || inCine()) return;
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
    if (G.mode === 'farm' && state.canUnlock(id)) goSnipe(id, true);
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
    const def = FIELD_BY_ID[G.snipeField], arena = def.levels[state.fields[G.snipeField].level].arena;
    sniper.tracks = { crop: state.open('grenades'), alien: state.open('aliens') };
    sniper.ksIds = state.arsenal.loadout.ks; // las rachas de la clase equipada
    sniper.flyersOn = state.open('ufos'); // los ovnis pequeños, desde que hay tomates
    sniper.walkersOn = state.open('aliens'); // los alienígenas a pie, desde el trigo a nivel 3
    sniper.boxOn = state.open('box'); // la caja sorpresa, desde el trigo al máximo
    sniper.enter(unlock ? { unlock: true, loadout: state.arsenal.loadout } : { crop: def.crop, count: state.fields[G.snipeField].left, arena, loadout: state.arsenal.loadout, turrets: state.fields[G.snipeField].turrets });
    document.body.classList.remove('fallout');
    G.mode = 'snipe';
    G.snipeStart = G.time;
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
    setTimeout(() => G.mode === 'snipe' && banner(msg, 'go'), 450);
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
    G.mode = 'snipe';
    G.snipeStart = G.time;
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
    setTimeout(() => G.mode === 'snipe' && banner(L('TEST RANGE', 'CAMPO DE PRUEBAS'), 'go'), 450);
}

function goFarm(done = false) {
    if (G.mode !== 'snipe' || prologue.active) return; // (del prólogo no se sale: se quedaría a medias)
    G.mode = 'toFarm';
    G.modeT = 0;
    G.drag = null;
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
    G.mode = 'farm';
    renderer.flash(INK, 1);
    scope.show(false);
    document.body.classList.remove('sniping', 'unlocking', 'riding');
    $('snipe-ui').classList.add('hidden');
    $('farm-ui').classList.remove('hidden');
    $('bubbles').classList.remove('hidden');
    rig.zoomTarget = 1;
    const id = G.snipeField;
    G.snipeField = null;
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

export { goSnipe, harvest, range, goRange, rgView, renderRange, openRange, startUnlock, quickAction, enterSnipe, goFarm, enterFarm };
