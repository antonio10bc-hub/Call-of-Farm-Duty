import { L } from '../core/I18n.js';
import { createDuckView } from './DuckView.js';
import { DUCKS, DUCK_BY_ID, RARITY, BIOMES, TIER_DUCKS, PITY, KIND_NAME, sizeName } from '../content/ducks.js';

// La Patodex: la colección de patos como una consola portátil de dos pantallas. A la izquierda,
// la ficha del pato elegido (en su bioma, con cómo vuela); a la derecha, la lista (alta, para que
// quepan muchos), sus filtros y lo que falta. Se abre con una transición: la consola sube, se
// despliega y las pantallas se encienden.
//   state: el de la granja (state.ducks); sfx: los sonidos; canRide(): si se puede montar ahora
//   onRide(id), onFav(id): montar en él y ponerlo o quitarlo del estanque;

const hex = (c) => `#${c.toString(16).padStart(6, '0')}`;
const num = (d) => `#${String(d.n + 1).padStart(3, '0')}`;
export const duckPic = (d, show = true) => `<span class="duck-pic${show ? '' : ' none'}" style="--b:${hex(d.body)};--h:${hex(d.head)};--k:${hex(d.beak)};--w:${hex(d.wing)};--a:${hex(d.acc)}"><i class="b"></i><i class="w"></i><i class="h"></i><i class="k"></i><i class="a ${BIOMES[d.biome].id}"></i>${d.glow ? '<i class="p"></i>' : ''}</span>`;
const STAT_MAX = { speed: Math.max(...DUCKS.map((d) => d.speed)), turn: Math.max(...DUCKS.map((d) => d.turn)), climb: Math.max(...DUCKS.map((d) => d.climb)) };
const stats = (d) => `<div class="dex-stats">${[['speed', L('SPEED', 'VELOCIDAD')], ['turn', L('TURN', 'GIRO')], ['climb', L('CLIMB', 'SUBIDA')]].map(([k, n]) => {
    const v = Math.round((d[k] / STAT_MAX[k]) * 100);
    return `<span>${n}</span><i style="--v:${v}%"></i><b>${Math.max(1, Math.round(v / 10))}</b>`;
}).join('')}</div>`;
// (el escenario de cada bioma detrás del pato grande: cielo, borde del suelo y suelo)
const SCENE = { snow: ['#cfe6f4', '#f6f3ea', '#dfe8ee'], peaks: ['#b8cde0', '#9a948a', '#7a746a'], lava: ['#5a3a3e', '#d8602e', '#4a3a36'], desert: ['#ffe0a0', '#e0c890', '#c8a868'], flowers: ['#bfe6ff', '#a8e04a', '#7dc040'], beach: ['#9fdcff', '#f0e0b0', '#4ad8f0'], swamp: ['#a8b89a', '#5a7a3a', '#3a5a4a'], jungle: ['#9fe0b0', '#2eb84a', '#1e7a5a'] };
// Los filtros: qué se ve (todos, atrapados, los que faltan o los del estanque) y de qué rareza
const SHOW = [['all', L('ALL', 'TODOS')], ['got', L('CAUGHT', 'ATRAPADOS')], ['miss', L('MISSING', 'FALTAN')], ['pond', L('POND', 'ESTANQUE')]];

export function createPatodex({ root, state, sfx, canRide, onRide, onFav, model }) {
    const $ = (id) => root.querySelector(`#${id}`);
    const f = { show: 'all', tier: -1, biome: -1 };
    let sel = null, prev = null;
    const view = model ? createDuckView(model) : null; // (el pato en 3D en la ficha)
    // (los botones de rareza: rellenos de su color, con su nombre corto)
    const SHORT = [L('RARE', 'RARO'), L('EPIC', 'ÉPICO'), L('LEGEND.', 'LEGEND.'), L('MYTHIC', 'MÍTICO')];
    root.querySelectorAll('[data-tier]').forEach((b) => { b.textContent = SHORT[+b.dataset.tier]; b.style.setProperty('--c', RARITY[+b.dataset.tier].color); });

    const has = (d) => !!state.ducks.caught[d.id];
    const list = () => DUCKS.filter((d) => (f.tier < 0 || d.tier === f.tier) && (f.biome < 0 || d.biome === f.biome)
        && (f.show === 'all' || (f.show === 'got' ? has(d) : f.show === 'miss' ? !has(d) : state.ducks.fav.includes(d.id))));

    function card(d) {
        const got = has(d), R = d.rarity;
        const tag = (t, c) => `<span class="dex-tag"${c ? ` style="background:${c}"` : ''}>${t}</span>`;
        if (got) {
            return `<div class="dex-name" style="--c:${R.color}">${d.name}</div>`
                + `<div class="dex-tags">${tag(R.name, R.color)}${tag(BIOMES[d.biome].name)}${tag(sizeName(d.size))}${tag(`x${state.ducks.caught[d.id]}`)}</div>`
                + `<div class="dex-kind">${KIND_NAME(d)}</div>${stats(d)}`;
        }
        // (uno que falta: su silueta, su especie y lo raro que es que salga)
        const chance = (RARITY[d.tier].w / RARITY.reduce((a, r) => a + r.w, 0) / TIER_DUCKS[d.tier].length) * 100;
        return `<div class="dex-name">???</div>`
            + `<div class="dex-tags">${tag(R.name, R.color)}${tag(BIOMES[d.biome].name)}</div>`
            + `<div class="dex-kind">${KIND_NAME(d)}<br>${L('CHANCE PER DUCK', 'PROBABILIDAD POR PATO')} ~${chance < 0.1 ? chance.toFixed(2) : chance.toFixed(1)}%${R.hp > 1 ? `<br>${L(`NEEDS ${R.hp} LASSOS`, `HACEN FALTA ${R.hp} LAZOS`)}` : ''}</div>`;
    }

    function render() {
        const D = state.ducks, L2 = list();
        if (!sel || !DUCK_BY_ID[sel]) sel = (DUCKS.find(has) || DUCKS[0]).id;
        const d = DUCK_BY_ID[sel], got = DUCKS.filter(has).length;
        $('dex-num').textContent = num(d);
        $('dex-count').textContent = got ? `x${D.caught[d.id] || 0}` : '';
        $('dex-card').innerHTML = card(d);
        // El escenario del pato: siempre el mismo (con el canvas dentro: así no se rehace ni vuelve a
        // empezar su animación de abrir); cambian su bioma y su pato, con un parpadeo de pantalla
        const stg = $('dex-stage'), S = SCENE[BIOMES[d.biome].id];
        stg.style.cssText = `--sky:${S[0]};--g1:${S[1]};--g2:${S[2]}`;
        stg.querySelector('.dex-big').innerHTML = duckPic(d, has(d));
        if (prev && prev !== d.id) { stg.classList.remove('dex-swap'); void stg.offsetWidth; stg.classList.add('dex-swap'); }
        prev = d.id;
        // (el pato de verdad, en 3D, en vez del dibujo plano; si no hay WebGL, se queda el dibujo)
        if (view && view.show(d, stg, has(d))) stg.classList.add('is-3d');
        // (los botones: montar, solo en el prado; al estanque, solo los que se tienen)
        const ride = $('dex-ride'), fav = $('dex-fav'), inPond = D.fav.includes(d.id);
        ride.disabled = !has(d) || !canRide();
        ride.title = canRide() ? '' : L('ONLY IN THE DUCK MEADOW', 'SOLO EN EL PRADO DE LOS PATOS');
        fav.disabled = !has(d);
        fav.classList.toggle('on', inPond);
        fav.lastElementChild.textContent = inPond ? L('IN POND', 'EN ESTANQUE') : L('TO POND', 'AL ESTANQUE');
        // La lista y sus filtros
        root.querySelectorAll('[data-show]').forEach((b) => b.classList.toggle('on', b.dataset.show === f.show));
        root.querySelectorAll('[data-tier]').forEach((b) => b.classList.toggle('on', +b.dataset.tier === f.tier));
        $('dex-biome').textContent = f.biome < 0 ? L('ALL BIOMES', 'TODOS LOS BIOMAS') : BIOMES[f.biome].name;
        $('dex-list').innerHTML = L2.length
            ? L2.map((x) => `<button class="dex-row${x.id === sel ? ' on' : ''}${has(x) ? '' : ' none'}" data-duck="${x.id}"><em>${num(x)}</em>${duckPic(x, has(x))}<span>${has(x) ? x.name : '???'}</span>${D.fav.includes(x.id) ? '<i class="dex-pond"></i>' : ''}<i class="dex-dot" style="--c:${x.rarity.color}"></i><i class="dex-ball${has(x) ? '' : ' no'}"></i></button>`).join('')
            : `<p class="dex-empty">${L('NO DUCKS HERE', 'NO HAY PATOS AQUÍ')}</p>`;
        // Los contadores: cuántos, por rareza, y la suerte garantizada
        $('dex-pos').innerHTML = `${String(d.n + 1).padStart(3, '0')}<small>/${DUCKS.length}</small>`;
        $('dex-got').innerHTML = `${got} ${L('CAUGHT', 'ATRAPADOS')}<br>${DUCKS.length - got} ${L('MISSING', 'FALTAN')}`;
        $('dex-tiers').innerHTML = RARITY.map((r, t) => `<span><i class="dex-dot" style="--c:${r.color}"></i>${TIER_DUCKS[t].filter(has).length}/${TIER_DUCKS[t].length}</span>`).join('');
        $('dex-pity').textContent = `${L('LEGENDARY WITHIN', 'LEGENDARIO EN')} ${Math.max(1, PITY.legendary - D.dryL)} · ${L('MYTHIC WITHIN', 'MÍTICO EN')} ${Math.max(1, PITY.mythic - D.dryM)}`;
        // (el elegido, a la vista: centrado si se sale; offsetTop no cambia con la animación de abrir)
        const box = $('dex-list'), on = box.querySelector('.on');
        if (on && (on.offsetTop < box.scrollTop || on.offsetTop + on.offsetHeight > box.scrollTop + box.clientHeight)) box.scrollTop = on.offsetTop - box.clientHeight / 2;
    }

    function pick(id, quiet) {
        sel = id;
        if (!quiet) { if (state.ducks.caught[id]) sfx.quack(); else sfx.play('ui'); }
        render();
    }
    // (el siguiente o el anterior de la lista filtrada; si el elegido no está en ella, el primero)
    function step(k) {
        const L2 = list();
        if (!L2.length) return;
        const i = L2.findIndex((d) => d.id === sel);
        pick(L2[i < 0 ? 0 : (i + k + L2.length) % L2.length].id);
    }

    root.addEventListener('click', (e) => {
        // (pulsar fuera de la consola, en el juego de detrás, la cierra)
        if (e.target === root || e.target.classList.contains('dex-con')) return $('duck-book-close').click();
        const t = e.target.closest('button');
        if (!t || !root.contains(t)) return;
        if (t.dataset.duck) return pick(t.dataset.duck);
        if (t.dataset.show) { f.show = t.dataset.show; sfx.play('ui'); return render(); }
        if (t.dataset.tier) { const k = +t.dataset.tier; f.tier = f.tier === k ? -1 : k; sfx.play('ui'); return render(); }
        if (t.id === 'dex-prev') return step(-1);
        if (t.id === 'dex-next') return step(1);
        if (t.id === 'dex-biome-prev' || t.id === 'dex-biome-next') {
            const n = BIOMES.length + 1;
            f.biome = ((f.biome + 1 + (t.id === 'dex-biome-next' ? 1 : -1) + n) % n) - 1;
            sfx.play('ui');
            return render();
        }
        if (t.id === 'dex-ride' && !t.disabled) return onRide(sel);
        if (t.id === 'dex-fav' && !t.disabled) return onFav(sel); // (si el estanque está lleno, lo avisa quien lo llama)
    });

    // Teclado, con la Patodex abierta: flechas para moverse, Enter para montar y F para el estanque
    // (antes que el resto del juego: así no se mueve el pato de debajo)
    addEventListener('keydown', (e) => {
        if (root.classList.contains('hidden')) return;
        const k = e.key;
        const act = { ArrowLeft: () => step(-1), ArrowUp: () => step(-1), ArrowRight: () => step(1), ArrowDown: () => step(1), a: () => step(-1), d: () => step(1), w: () => step(-1), s: () => step(1), Enter: () => $('dex-ride').click(), f: () => $('dex-fav').click() }[k.length === 1 ? k.toLowerCase() : k];
        if (!act) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat || k.startsWith('Arrow')) act();
    }, true);

    // Abrir con su transición (la consola sube, se despliega y se encienden las pantallas)
    function open(id) {
        if (id) sel = id;
        root.classList.remove('hidden', 'dex-in');
        render();
        void root.offsetWidth; // (vuelve a empezar la animación)
        root.classList.add('dex-in');
    }
    return { open, render, get sel() { return sel; } };
}
