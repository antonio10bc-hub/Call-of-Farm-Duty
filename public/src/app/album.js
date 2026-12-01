// Foto, álbum del pueblo y resumen al volver
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import './loop.js';
import { $, G, canvas, clocks, renderer, sfx, state } from './ctx.js';
import { farmScene, rig } from './world.js';
import { fmt, ico, medal } from './hud.js';
import { tapBtn } from './input.js';
import { inCine } from './shop.js';
import { CONFIG } from '../config.js';
import { CROPS } from '../content/crops.js';
import { FARM } from '../content/farm.js';
import { MERCHANTS, VILLAGE_LEVELS } from '../content/merchants.js';
import { L } from '../core/I18n.js';

// ---------- Foto ----------
// Sin la interfaz, se dibuja el mapa y se guarda la imagen (a píxel grande, con el nombre del juego)
function takePhoto() {
    if (G.mode !== 'farm') return;
    document.body.classList.add('photo');
    requestAnimationFrame(() => requestAnimationFrame(() => {
        renderer.render(farmScene, rig.camera, 0);
        const w = canvas.width, h = canvas.height, s = Math.max(2, Math.round(1080 / h));
        const out = Object.assign(document.createElement('canvas'), { width: w * s, height: h * s }), c = out.getContext('2d');
        c.imageSmoothingEnabled = false;
        c.drawImage(canvas, 0, 0, w * s, h * s);
        c.font = `${8 * s}px 'Press Start 2P', monospace`;
        c.textAlign = 'right';
        c.fillStyle = '#2a1a0e';
        c.fillText('CALL OF FARM DUTY', w * s - 6 * s + s, h * s - 6 * s + s);
        c.fillStyle = '#fff3d6';
        c.fillText('CALL OF FARM DUTY', w * s - 6 * s, h * s - 6 * s);
        document.body.classList.remove('photo');
        renderer.flash(0xffffff, 0.8);
        sfx.play('ui');
        const d = new Date(), stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
        const a = Object.assign(document.createElement('a'), { href: out.toDataURL('image/png'), download: `call-of-farm-duty-${stamp}.png` });
        document.body.appendChild(a);
        a.click();
        a.remove();
        medal(L('PHOTO SAVED', 'FOTO GUARDADA'));
    }));
}

// ---------- Álbum del pueblo ----------
// Al subir de nivel el pueblo, en plenos fuegos artificiales, una foto (pequeña, en JPEG) que se
// guarda en el álbum: una por nivel, como polaroids; los niveles que faltan, en blanco
const ALBUM = 'cofd-album', ALBUM_NEW = 'cofd-album-new';
const albumGet = () => { try { return JSON.parse(localStorage.getItem(ALBUM) || '{}'); } catch { return {}; } };
G.albumShot = 0;
function takeAlbumShot() {
    const lv = G.albumShot;
    G.albumShot = 0;
    try {
        const src = renderer.gl.domElement, w = 480, h = Math.round((w * src.height) / src.width);
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.drawImage(src, 0, 0, w, h);
        const A = albumGet();
        A[lv] = { img: c.toDataURL('image/jpeg', 0.82), at: Date.now() };
        snapFx(A[lv].img);
        localStorage.setItem(ALBUM, JSON.stringify(A));
        localStorage.setItem(ALBUM_NEW, '1');
    } catch { /* sin almacenamiento */ }
    updateAlbumBtn();
}
// El momento de la foto: clic, flash, el visor se aprieta y la polaroid vuela al botón del álbum
function snapFx(img) {
    sfx.play('shutter');
    renderer.flash(0xffffff, 1);
    const vf = $('viewfinder');
    vf.classList.add('snap');
    setTimeout(() => vf.classList.add('hidden'), 260);
    const fly = document.createElement('div'), w = Math.min(innerWidth * 0.5, 520);
    fly.className = 'album-fly';
    fly.innerHTML = `<img src="${img}" alt="">`;
    fly.style.width = `${w}px`;
    fly.style.left = `${(innerWidth - w) / 2}px`;
    fly.style.top = `${innerHeight * 0.2}px`;
    fly.style.transform = 'rotate(-4deg)';
    document.body.appendChild(fly);
    setTimeout(() => {
        const b = $('btn-album').getBoundingClientRect(), f = fly.getBoundingClientRect(), k = 38 / f.width;
        fly.style.transformOrigin = '0 0';
        fly.style.transform = `translate(${b.left - f.left}px, ${b.top - f.top}px) scale(${k}) rotate(12deg)`;
        fly.style.opacity = '0';
    }, 380);
    setTimeout(() => fly.remove(), 1200);
}
// (el botón, siempre: aunque aún no haya fotos, se ve qué niveles faltan)
function updateAlbumBtn() {
    $('btn-album').classList.remove('hidden');
    let nw = false;
    try { nw = localStorage.getItem(ALBUM_NEW) === '1'; } catch { /* sin almacenamiento */ }
    $('btn-album').classList.toggle('new', nw); // (el punto rojo: hay foto nueva sin ver)
}
function renderAlbum() {
    const A = albumGet();
    $('album-grid').innerHTML = VILLAGE_LEVELS.slice(1).map((V, i) => {
        const lv = i + 1, p = A[lv], tilt = (((lv * 37) % 7) - 3) * 0.6;
        return p
            ? `<figure class="album-photo" style="--r:${tilt}deg"><img src="${p.img}" alt=""><figcaption>${L('LV', 'NV')}.${lv} · ${V.name}</figcaption></figure>`
            : `<figure class="album-photo empty" style="--r:${tilt}deg"><div class="album-blank">?</div><figcaption>${L('LV', 'NV')}.${lv}</figcaption></figure>`;
    }).join('');
}
const closeAlbum = () => { $('album').classList.add('hidden'); $('album-big').classList.add('hidden'); };
// (tocar una foto: en grande; tocarla otra vez, de vuelta)
$('album-grid').addEventListener('click', (e) => {
    if (e.target.tagName !== 'IMG') return;
    $('album-big').src = e.target.src;
    $('album-big').classList.remove('hidden');
});
$('album-big').addEventListener('click', (e) => { e.stopPropagation(); $('album-big').classList.add('hidden'); });
tapBtn('btn-album', () => {
    renderAlbum();
    $('album').classList.remove('hidden');
    try { localStorage.removeItem(ALBUM_NEW); } catch { /* sin almacenamiento */ }
    updateAlbumBtn();
});
tapBtn('album-close', closeAlbum);
$('album').addEventListener('click', (e) => e.target === $('album') && closeAlbum());
updateAlbumBtn();

// ---------- Resumen al volver ----------
// Se apunta cuándo se jugó por última vez; al volver tras un rato (al abrir o al volver a la
// pestaña), una tarjeta con el tiempo fuera, lo que está listo para recoger, lo que está a punto y
// si ha llegado el mercader
const SEEN = 'cofd-seen', AWAY = 3 * 60 * 1000;
const seenAt = () => { try { return Number(localStorage.getItem(SEEN)) || 0; } catch { return 0; } };
const markSeen = () => { try { localStorage.setItem(SEEN, String(Date.now())); } catch { /* sin almacenamiento */ } };
let welcomeFrom = CONFIG.test ? 0 : seenAt();
setInterval(() => { if (document.visibilityState === 'visible') markSeen(); }, 10000);
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') markSeen();
    else if (Date.now() - seenAt() > AWAY) welcomeFrom = seenAt();
});
function showWelcome() {
    const away = Date.now() - welcomeFrom;
    welcomeFrom = 0;
    markSeen();
    if (away < AWAY || G.mode !== 'farm' || inCine()) return;
    // Tres líneas como mucho: cuántas cosechas están listas, la siguiente que madura y los
    // mercaderes que hay en el pueblo (el detalle, en el mapa)
    const items = [], open = FARM.fields.filter((def) => state.fields[def.id].unlocked);
    const ready = open.filter((def) => state.isReady(def.id));
    if (ready.length) items.push(`${ico(CROPS[ready[0].crop].icon)}<span>${ready.length === 1 ? L(`${ready[0].name}: READY`, `${ready[0].name}: LISTO`) : L(`${ready.length} CROPS READY`, `${ready.length} COSECHAS LISTAS`)}</span>`);
    const next = open.filter((def) => !state.isReady(def.id)).map((def) => ({ def, left: (1 - state.progress(def.id)) * CROPS[def.crop].growTime })).sort((x, y) => x.left - y.left)[0];
    if (next) items.push(`${ico(CROPS[next.def.crop].icon)}<span>${L(`${next.def.name}: IN ${fmt(next.left)}`, `${next.def.name}: EN ${fmt(next.left)}`)}</span>`);
    const hereNow = MERCHANTS.filter((d) => clocks[d.id].here);
    if (hereNow.length) items.push(`${ico('merchant')}<span>${hereNow.length === 1 ? hereNow[0].name : L(`${hereNow.length} MERCHANTS IN THE VILLAGE`, `${hereNow.length} MERCADERES EN EL PUEBLO`)}</span>`);
    if (!items.length) return;
    const m = Math.round(away / 60000), h = Math.floor(m / 60);
    const t = h ? `${h} H ${m % 60} MIN` : `${m} MIN`;
    $('welcome-title').innerHTML = `${L('WELCOME BACK!', '¡HOLA DE NUEVO!')}<small>${L(`YOU WERE AWAY ${t}`, `HAS ESTADO FUERA ${t}`)}</small>`;
    $('welcome-list').innerHTML = items.map((x) => `<li>${x}</li>`).join('');
    $('welcome').classList.remove('hidden');
    sfx.play('achievement');
}
tapBtn('welcome-ok', () => $('welcome').classList.add('hidden'));
tapBtn('btn-photo', takePhoto);
$('welcome').addEventListener('pointerdown', (e) => e.stopPropagation());

export { albumGet, takeAlbumShot, welcomeFrom, showWelcome };
