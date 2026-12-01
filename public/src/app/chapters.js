// Los capítulos de la historia (DEBUG): para ver cada momento en su sitio y en su momento de
// verdad, como jugando, sin pasarse el juego. Ir a un capítulo guarda la partida de verdad (una
// vez), monta una partida nueva justo antes de ese momento (lo de antes, hecho; recursos de
// sobra) y recarga: lo que falta lo haces tú (mejorar el campo, vender, comprar, volar...) y el
// juego lo dispara solo. Arriba, una barra: repetir, el siguiente y volver a tu partida.
import { $, clocks, sfx, state } from './ctx.js';
import { FarmState } from '../game/FarmState.js';
import { FIELD_BY_ID } from '../content/farm.js';
import { ALL_DECOR, villageLevel } from '../content/merchants.js';
import { DUCKS } from '../content/ducks.js';
import { L } from '../core/I18n.js';

const CH_KEY = 'cofd.chapter', BACKUP_KEY = 'cofd.chapter.backup';
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };

// (un campo a su nivel; -1: al máximo, -2: uno antes del máximo)
const setLevel = (S, id, lv) => {
    const max = FIELD_BY_ID[id].levels.length - 1;
    S.unlock(id, Date.now(), true);
    S.fields[id].level = lv < 0 ? max + lv + 1 : lv;
};
// El pueblo con n objetos (los del mercader, los últimos: quedan para comprárselos) y su nivel ya celebrado
const M0_LAST = (d) => (d.by === 'm0' ? 1 : 0);
const POOL = [...ALL_DECOR].sort((a, b) => M0_LAST(a) - M0_LAST(b)).map((d) => d.id);
const setVillage = (S, n) => {
    S.village = POOL.slice(0, n);
    S.villageLv = villageLevel(n);
};

// Cada capítulo: before (la partida justo antes; con lo de antes ya hecho), done (cómo queda al
// pasarlo, para los siguientes), hint (lo que tienes que hacer tú) y m0 (con el mercader aquí)
const CHAPTERS = [
    { id: 'prologue', name: L('PROLOGUE', 'PRÓLOGO'), hint: L('PLAY THE PROLOGUE', 'JUEGA EL PRÓLOGO'),
        before: (S) => { S.prologue = false; }, done: (S) => { S.prologue = true; S.barn.open = true; } },
    { id: 'crop', name: L('CROP STREAKS', 'RACHAS DE CULTIVOS'), hint: L('UPGRADE THE WHEAT', 'MEJORA EL TRIGO'),
        before: (S) => setLevel(S, 'wheat', 0), done: (S) => setLevel(S, 'wheat', 1) },
    { id: 'alien', name: L('ALIEN STREAKS', 'RACHAS ALIENÍGENAS'), hint: L('UPGRADE THE WHEAT', 'MEJORA EL TRIGO'),
        before: (S) => setLevel(S, 'wheat', 1), done: (S) => setLevel(S, 'wheat', 2) },
    { id: 'box', name: L('MYSTERY BOX', 'CAJA SORPRESA'), hint: L('MAX OUT THE WHEAT', 'SUBE EL TRIGO AL MÁXIMO'),
        before: (S) => setLevel(S, 'wheat', -2), done: (S) => setLevel(S, 'wheat', -1) },
    { id: 'merchant', name: L('THE MERCHANT CALLS', 'LLAMA EL MERCADER'), hint: L('MAX OUT THE WOOL', 'SUBE LA LANA AL MÁXIMO'),
        before: (S) => setLevel(S, 'wool', -2), done: (S) => setLevel(S, 'wool', -1) },
    { id: 'house', name: L('FIRST SALE', 'PRIMERA VENTA'), hint: L('SELL TO THE MERCHANT', 'VENDE AL MERCADER'), m0: true,
        before: () => {}, done: (S) => { S.story.sold = true; } },
    { id: 'turret', name: L('FIRST TURRET', 'PRIMERA TORRETA'), hint: L('BUY THE WHEAT TURRET', 'COMPRA LA TORRETA DEL TRIGO'),
        before: () => {}, done: (S) => S.buyTurrets('wheat', true) },
    { id: 'wish', name: L('FIRST WISH', 'PRIMER DESEO'), hint: L('MAKE A WISH AT THE WELL', 'PIDE UN DESEO EN EL POZO'),
        before: (S) => { S.arsenal.wishes = 0; }, done: (S) => { S.arsenal.wishes = 1; } },
    ...[[1, L('VILLAGE BORN', 'NACE EL PUEBLO')], [2, L('NEW NEIGHBOURS', 'NUEVOS VECINOS')], [5, L('HALF A VILLAGE', 'MEDIO PUEBLO')], [10, L('CITY', 'CIUDAD')]].map(([lv, name]) => ({
        id: `town${lv}`, name, hint: L('BUY A DECORATION FROM THE MERCHANT', 'COMPRA UN ADORNO AL MERCADER'), m0: true,
        before: (S) => setVillage(S, lv * 5 - 1), done: (S) => setVillage(S, lv * 5),
    })),
    { id: 'full', name: L('VILLAGE COMPLETE + DUCKS', 'PUEBLO COMPLETO + PATOS'), hint: L('BUY THE LAST DECORATION', 'COMPRA EL ÚLTIMO ADORNO'), m0: true,
        before: (S) => setVillage(S, ALL_DECOR.length - 1), done: (S) => { setVillage(S, ALL_DECOR.length); S.ducks.open = true; } },
    { id: 'wilds', name: L('THE ISLANDS', 'LAS ISLAS'), hint: L('WATCH', 'MIRA'),
        before: () => {}, done: (S) => { S.ducks.wilds = true; } },
    { id: 'flown', name: L('FIRST FLIGHT', 'PRIMER VUELO'), hint: L('CATCH A DUCK IN THE MEADOW AND FLY', 'ATRAPA UN PATO EN EL PRADO Y VUELA'),
        before: () => {}, done: (S) => { S.ducks.flown = true; S.ducks.caught[DUCKS[0].id] = 1; } },
    { id: 'ending', name: L('SECRET ENDING', 'FINAL SECRETO'), hint: L('WATCH', 'MIRA'),
        before: (S) => { for (const d of DUCKS) S.ducks.caught[d.id] = S.ducks.caught[d.id] || 1; }, done: () => {} },
];
const STORY_OF = (c) => (c.id === 'house' ? ['sold', 'house'] : c.id === 'prologue' ? [] : [c.id]);

// Ir al capítulo i: la partida de verdad, guardada aparte (solo la primera vez); una nueva,
// preparada; y a recargar (sin que la de ahora se vuelva a guardar encima)
function goChapter(i) {
    if (lsGet(BACKUP_KEY) === null) lsSet(BACKUP_KEY, lsGet(FarmState.KEY) || '');
    FarmState.reset();
    const S = new FarmState();
    for (const k of Object.keys(S.items)) S.items[k] = 999;
    S.items.gold = 99999;
    for (const m of Object.values(S.merchants)) m.trust = 35;
    for (let k = 0; k < i; k++) {
        CHAPTERS[k].done(S);
        for (const s of STORY_OF(CHAPTERS[k])) S.story[s] = true;
    }
    CHAPTERS[i].before(S);
    S.save();
    lsSet(CH_KEY, String(i));
    state.save = () => {};
    location.reload();
}
// Volver a tu partida (tal cual estaba al entrar en los capítulos)
function leaveChapters() {
    const b = lsGet(BACKUP_KEY);
    FarmState.reset();
    if (b) lsSet(FarmState.KEY, b);
    lsSet(BACKUP_KEY, null);
    lsSet(CH_KEY, null);
    state.save = () => {};
    location.reload();
}

// Los botones del debug (HISTORIA) y, en un capítulo, su barra arriba
{
    const box = $('dbg-chapters');
    CHAPTERS.forEach((c, i) => {
        const b = document.createElement('button');
        b.className = 'unlock-one';
        b.textContent = `${i}. ${c.name}`;
        b.addEventListener('click', (e) => {
            e.stopPropagation();
            sfx.play('ui');
            goChapter(i);
        });
        box.appendChild(b);
    });
}
const active = lsGet(CH_KEY) === null ? -1 : Number(lsGet(CH_KEY));
const C = CHAPTERS[active];
if (C) {
    if (C.m0) clocks.m0.force = 'here';
    const bar = $('chapter-bar');
    $('chapter-name').textContent = `${L('CHAPTER', 'CAPÍTULO')} ${active}/${CHAPTERS.length - 1}: ${C.name}`;
    $('chapter-hint').textContent = C.hint;
    bar.classList.remove('hidden');
    $('chapter-next').classList.toggle('hidden', active >= CHAPTERS.length - 1);
    for (const [id, fn] of [['chapter-again', () => goChapter(active)], ['chapter-next', () => goChapter(active + 1)], ['chapter-exit', leaveChapters]]) {
        $(id).addEventListener('pointerdown', (e) => e.stopPropagation());
        $(id).addEventListener('click', (e) => {
            e.stopPropagation();
            sfx.play('ui');
            fn();
        });
    }
}

export { CHAPTERS, goChapter, leaveChapters };
