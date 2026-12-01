// Depuración de la casa (la tabla de la derecha)
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import { refreshDebug } from './loadout.js';
import { $, music, sfx, state } from './ctx.js';
import { farm, rig } from './world.js';
import { stage, updateCounts } from './hud.js';
import { refreshPanel, startMusic } from './meadow.js';
import { tapBtn } from './input.js';
import { applyLook } from './shop.js';
import { FARM } from '../content/farm.js';
import { FarmState } from '../game/FarmState.js';
import { Settings } from '../core/Settings.js';
import { L } from '../core/I18n.js';
import './chapters.js';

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
for (const id of ['btn-prologue', 'btn-prologue-2']) {
    tapBtn(id, () => {
        state.prologue = false;
        state.save();
        location.reload();
    });
}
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

export { refreshHomeRows };
