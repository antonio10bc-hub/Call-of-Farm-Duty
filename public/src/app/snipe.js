// El francotirador
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import './world.js';
import { $, G, addLights, renderer, sfx, state } from './ctx.js';
import { prologue } from './prologue.js';
import { banner, flyItem, killPop, medal, popPlus, showCorner, stage, updateBoxHud, updateCounts } from './hud.js';
import { turretShot } from './meadow.js';
import { goFarm } from './range.js';
import { THEME } from '../content/theme.js';
import { CROPS } from '../content/crops.js';
import { FARM, FIELD_BY_ID } from '../content/farm.js';
import { KILLSTREAKS } from '../content/killstreaks.js';
import { Sniper } from '../game/Sniper.js';
import { Settings } from '../core/Settings.js';
import { L } from '../core/I18n.js';

// ---------- Francotirador ----------
G.snipeField = null; // id del campo en el que se está (cosechando o desbloqueando)
const cropOf = (id) => CROPS[FIELD_BY_ID[id].crop];
const sniper = new Sniper(THEME, {
    sfx,
    onHit(target, nx, ny) {
        if (prologue.active) return; // en el prólogo no se recoge nada de verdad
        const x = (nx * 0.5 + 0.5) * innerWidth, y = (-ny * 0.5 + 0.5) * innerHeight;
        if (sniper.practice) return popPlus(x, y), ($('left-count').textContent = sniper.field.remaining); // (campo de pruebas: no cuenta)
        state.collect(G.snipeField);
        popPlus(x, y);
        flyItem(cropOf(G.snipeField).icon, x, y, $('snipe-wheat'), () => updateCounts(true));
        $('left-count').textContent = sniper.field.remaining;
    },
    onMedal({ collateral, streak, reward }) {
        if (collateral > 1) medal(`${L('COLLATERAL', 'COLATERAL')} x${collateral}`, 'collateral');
        if (streak >= 2) {
            const name = streak === 2 ? L('DOUBLE KILL', 'DOBLE KILL') : streak === 3 ? L('TRIPLE KILL', 'TRIPLE KILL') : L('MULTI KILL', 'MULTI KILL');
            medal(name, streak >= 4 ? 'multi' : '');
        }
        // Recompensa de una racha: su medalla, más grande
        if (reward) {
            const k = KILLSTREAKS.find((r) => r.id === reward);
            medal(`${k.at} · ${k.name}`, k.track === 'alien' ? 'reward alien' : 'reward');
        }
    },
    // Misil Predator: la interfaz del francotirador se cambia por la del misil
    onPredator(on) {
        document.body.classList.toggle('predator', on);
    },
    onNukeCount(n) {
        const el = $('nuke-count');
        el.classList.toggle('hidden', n <= 0);
        $('nuke-n').textContent = n;
        el.classList.remove('tick');
        void el.offsetWidth;
        el.classList.add('tick');
    },
    // Bomba nuclear: fogonazo blanco largo, luego neblina amarillenta que se queda (lluvia
    // radiactiva) y, además del campo, se recoge lo maduro de toda la granja
    onNuke() {
        $('nuke-count').classList.add('hidden');
        setTimeout(() => G.mode === 'snipe' && document.body.classList.add('fallout'), 700);
        renderer.flash(0xffffff, 1);
        for (let k = 1; k <= 6; k++) setTimeout(() => renderer.flash(k % 2 ? 0xfff6dc : 0xffffff, 1 - k * 0.12), k * 160);
        for (const def of FARM.fields) {
            if (prologue.active || sniper.practice || def.id === G.snipeField || !state.isReady(def.id)) continue;
            for (let n = state.fields[def.id].left; n > 0; n--) state.collect(def.id);
        }
        if (!prologue.active) updateCounts(true);
        setTimeout(() => banner(L('NUKE!', '¡NUCLEAR!')), 300);
    },
    // El barril ha reventado: el terreno queda limpio y desbloqueado (se guarda ya)
    // Alienígena a pie abatido: encima de su cabeza sale su +1 (como el +100 de Call of Duty), su
    // medalla y la racha alienígena da un salto
    onAlien(nx, ny) {
        killPop((nx * 0.5 + 0.5) * innerWidth, (-ny * 0.5 + 0.5) * innerHeight);
        medal(L('ALIEN DOWN!', '¡ALIEN ABATIDO!'), 'alien');
        const el = $('alien-streak');
        el.classList.remove('bump');
        void el.offsetWidth;
        el.classList.add('bump');
    },
    // Un alienígena (o un ovni, con varias) se ha escapado con algo del campo: se pierde, con su -n
    // rojo donde se fue
    // Un ovni ladrón echa su rayo: aviso (¡dispárale antes de que se vaya!)
    onUfoBeam() {
        if (prologue.active) return;
        medal(L('UFO THIEF! SHOOT IT DOWN', '¡OVNI LADRÓN! DERRÍBALO'), 'stolen');
    },
    onStolen(target, nx, ny, n = 1) {
        if (prologue.active || sniper.practice) return;
        for (let k = 0; k < n; k++) state.lose(G.snipeField);
        killPop((nx * 0.5 + 0.5) * innerWidth, (-ny * 0.5 + 0.5) * innerHeight, cropOf(G.snipeField).icon, 'stolen-pop', `-${n}`);
        medal(L('STOLEN!', '¡ROBADO!'), 'stolen');
        sfx.play('stolen');
        $('left-count').textContent = sniper.field.remaining;
    },
    // Bala que da a un alienígena (a pie o en ovni): aspa en el centro y su chasquido
    // La caja sorpresa: aparece (aviso y su torre marcada), se le dispara desde otra torre o se va
    // Torreta del campo de tiro: ¿le queda munición? y cada mata que recoge gasta una
    turretArmed: () => !sniper.practice && !state.turretEmpty(G.snipeField),
    onTurretHarvest: () => turretShot(G.snipeField),
    onBox(what) {
        if (what === 'spawn') {
            stage(L('MYSTERY BOX!', '¡CAJA SORPRESA!'), L('JUMP TO ITS TOWER AND SHOOT IT', 'SALTA A SU TORRE Y DISPÁRALE'));
        } else if (what === 'far') medal(L('FROM ITS TOWER!', '¡DESDE SU TORRE!'), 'box');
        updateBoxHud();
    },
    // El arma que ha tocado (w) o se acabó su munición (null)
    onWonder(w) {
        if (w) {
            stage(w.name, L('FROM THE MYSTERY BOX', 'DE LA CAJA SORPRESA'));
        } else medal(L('OUT OF AMMO: BACK TO THE RIFLE', 'SIN MUNICIÓN: OTRA VEZ EL RIFLE'), 'box');
        updateBoxHud();
    },
    // Marca de acierto en tres niveles: hit (un golpe que no recoge: calabaza), harvest (recoge;
    // amarilla), big (colateral de 3 o más: roja y grande, y más grave)
    onHitMarker(kind = 'hit') {
        if (!Settings.hitMark) return; // (DEBUG: sin la marca X al acertar)
        if (!Settings.feelOn('feelMarks')) kind = 'hit'; // (sin «marcas por niveles», siempre la misma)
        const el = $('hitmarker');
        el.classList.remove('on', 'hit', 'harvest', 'big');
        void el.offsetWidth;
        el.classList.add('on', kind);
        sfx.play('hitmark', 0, kind === 'big' ? { rate: 0.75 } : null);
    },
    // Ovni pequeño derribado (ya no da monedas: el oro solo lo paga el mercader)
    onUfoDown() {
        if (prologue.active) return;
        medal(L('UFO DOWN!', '¡OVNI DERRIBADO!'), 'reward');
    },
    onUnlock() {
        state.unlock(G.snipeField);
        // Fogonazo blanco a toda pantalla y, al poco, el ¡BUM!
        renderer.flash(0xfff6dc, 1);
        setTimeout(() => renderer.flash(0xffcc33, 0.7), 420);
        setTimeout(() => banner(L('BOOM!', '¡BUM!')), 150);
    },
    onFinish() {
        if (prologue.active) return;
        setTimeout(() => banner(L('ALL IN!', '¡COSECHA COMPLETA!')), 250);
    },
    onDone() {
        if (!prologue.active) goFarm(true);
    },
    // Prólogo: el disparo al trigo mágico
    onMagic() {
        prologue.hitMagic();
    },
    onCorner(i) {
        showCorner(i);
    },
    // El rodeo: una vuelta más (su ficha) y los choques contra lo que hay en la pista
    // (clean: sin chocar en toda la vuelta: una ficha más)
    onLap(n, clean) {
        if (prologue.active || sniper.practice) return;
        const left = sniper.field.remaining - 1;
        medal(left > 0 ? `${L('LAP', 'VUELTA')} ${n} · ${L('+1 TOKEN', '+1 FICHA')}` : L('LAST LAP!', '¡ÚLTIMA VUELTA!'), 'collateral');
        if (clean) {
            state.items.tomato++;
            state.save();
            setTimeout(() => {
                medal(L('CLEAN LAP! +1 TOKEN', '¡VUELTA LIMPIA! +1 FICHA'), 'reward');
                updateCounts(true);
                sfx.play('reloaded');
            }, 700);
        }
    },
    onCrash(rider) {
        if (prologue.active) return;
        if (!rider) medal(L('OUCH! SHOOT THE OBSTACLES', '¡AY! DISPARA A LOS OBSTÁCULOS'), 'stolen');
    },
    // Un tiro al vaquero de chapa: una ficha menos (si hay) y tropiezo
    onFriendly() {
        if (prologue.active || sniper.practice) return;
        if (state.items.tomato > 0) {
            state.items.tomato--;
            state.save();
            updateCounts(true);
        }
        medal(L("DON'T SHOOT THE COWBOY! -1 TOKEN", '¡AL VAQUERO NO! -1 FICHA'), 'stolen');
        sfx.play('stolen');
    },
    // Tres aciertos seguidos sin chocar: espuelas (un acelerón)
    onSpur() {
        medal(L('SPURS!', '¡ESPUELAS!'), 'multi');
    },
});
addLights(sniper.scene);

export { cropOf, sniper };
