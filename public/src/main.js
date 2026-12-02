import { albumGet } from './app/album.js';
import { G, atmo, clocks, merchantClock, renderer, state } from './app/ctx.js';
import { ambient, dayNight, farm, rig } from './app/world.js';
import { sniper } from './app/snipe.js';
import { prologue } from './app/prologue.js';
import { updateCounts } from './app/hud.js';
import { maybeDuckSecret, pond, ride, showWilds, startWildsCine, wilds } from './app/ducks.js';
import { duckReveal, enterDucks, exitDucks, mountDuck, revealUnlocked, select, upgradeField } from './app/meadow.js';
import { goFarm, goRange, harvest, range, startUnlock } from './app/range.js';
import { applyLook, inCine, openShop } from './app/shop.js';
import { openMerchant, syncMerchantLife } from './app/merchant.js';
import { openWell, townCine, upgradeHouse, wellCine } from './app/well.js';
import { resetDucks } from './app/loadout.js';
import { frame } from './app/loop.js';
import { CONFIG } from './config.js';
import { ALL_DECOR } from './content/merchants.js';
import { DUCKS, PITY } from './content/ducks.js';
import { refreshSolids, solidAt } from './world/Solids.js';

// La casa como se dejó en la tienda
applyLook();
updateCounts();
if (!state.prologue && (!CONFIG.test || new URLSearchParams(location.search).has('prologue'))) {
    G.mode = 'prologue';
    document.body.classList.add('prologue');
    dayNight.force = 'dusk'; // el prólogo, al atardecer
    prologue.start();
}
requestAnimationFrame(frame);
// La portada (título) se queda un momento aunque cargue rápido
setTimeout(() => (window.__loaded = true), 900);

if ('serviceWorker' in navigator && !/^(localhost|127\.)/.test(location.hostname)) {
    // (updateViaCache: el navegador comprueba siempre si hay uno nuevo, sin fiarse de su caché)
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
}

// Para las pruebas (Playwright)
window.game = { renderer, solids: { refresh: refreshSolids, at: solidAt }, wilds, showWilds, startWildsCine, get wildsCine() { return G.wildsCine; }, atmo, ambient, duckReveal, pond, ride, resetDucks, DUCKS, PITY, get entryCine() { return G.entryCine; }, get tut() { return G.tut; }, enterDucks, exitDucks, mountDuck, maybeDuckSecret, get duckCine() { return G.duckCine; }, albumGet, get townCine() { return townCine; }, goRange, range, allDecor: ALL_DECOR.map((d) => d.id), syncMerchantLife, set cineSpeed(v) { G.CINE_SPEED = v; }, get wellCine() { return wellCine; }, state, sniper, farm, rig, prologue, dayNight, merchantClock, clocks, openMerchant, openWell, get mode() { return G.mode; }, harvest, startUnlock, revealUnlocked, upgradeField, upgradeHouse, openShop, get cine() { return inCine(); }, goFarm, select, updateCounts, pause: () => (G.paused = true) };
