// Las escenas que se graban para el trailer (cada una prepara el juego y graba unos segundos).
// rec: skip(s) avanza sin grabar, take(s) graba, until(fn, s) graba hasta que se cumpla, mark(x)
// marca el fotograma para el montaje, eval(fn, arg) ejecuta en la página.
// `theme` es la música de la escena (la de content/music.js): el montaje la usa para la banda sonora.

// ---------- Utilidades ----------

// Partida avanzada: todo desbloqueado, los campos dados al nivel 5 y unas cifras creíbles
async function lateGame(rec, levels = {}) {
    await rec.eval((levels) => {
        document.querySelector('#btn-unlock-all').click();
        const S = game.state;
        for (const [id, lv] of Object.entries(levels)) {
            for (const k of Object.keys(S.items)) S.items[k] = 1e6;
            for (let i = S.fields[id].level; i < lv; i++) game.upgradeField(id);
        }
        Object.assign(S.items, { gold: 37 });
        for (const k of Object.keys(S.items)) if (S.items[k] > 1e5) S.items[k] = 120 + Math.floor(Math.random() * 300);
        game.select(null);
        game.updateCounts();
    }, levels);
}

// Entra al campo de tiro de un cultivo y espera a que esté todo plantado
async function enterField(rec, id, { aliens = false, before } = {}) {
    if (before) await rec.eval(before);
    await rec.eval((id) => game.harvest(id), id);
    await rec.until(() => game.mode === 'snipe' && game.sniper.field.targets.every((s) => s.landed || s.lap), 60, false);
    if (!aliens) await rec.eval(() => { game.sniper.flyers.next = Infinity; game.sniper.walkers.reset(); game.sniper.walkers.next = Infinity; });
}

// Apunta con la mira a lo que devuelva `where` (código JS que da {x,y,z}) y dispara; graba todo
async function aimShoot(rec, where, { settle = 0.15, record = true } = {}) {
    const look = `(() => { const p = ${where}; if (p) { game.sniper.lookAt(p.x, p.y, p.z); return true; } return false; })()`;
    if (!(await rec.eval(look))) return false;
    await rec.until(() => game.sniper.canFire && !game.sniper.moving, 5, record);
    await rec.page.mouse.move(rec.W / 2, rec.H / 2);
    await rec.page.mouse.down({ button: 'right' });
    await rec.until((look) => { eval(look); return game.sniper.adsK === 1 && game.sniper.spread < 0.002; }, 4, record, look);
    if (settle) await rec.take(settle);
    await rec.eval(look);
    await rec.take(1 / 30);
    await rec.eval(look);
    rec.mark('shot');
    await rec.page.mouse.up({ button: 'right' });
    return true;
}

// Lo que haya vivo más cerca de donde mira la cámara (para que el giro sea corto)
const nearest = (list, y = 'o.y') => `(() => {
    const S = game.sniper, c = S.camera.position, d = new c.constructor(); S.camera.getWorldDirection(d);
    let best = null, bs = -2;
    for (const o of ${list}) {
        const v = new c.constructor(o.x - c.x, ${y} - c.y, o.z - c.z).normalize(), k = v.dot(d);
        if (k > bs) { bs = k; best = o; }
    }
    return best && { x: best.x, y: ${y.replace(/\bo\./g, 'best.')}, z: best.z };
})()`;
const NEXT_SHEAF = nearest('game.sniper.field.sheaves.filter((s) => s.alive)', '0.9');

// La cámara del mapa recorre una línea de (x0, z0) a (x1, z1) en sec segundos, grabando
async function pan(rec, [x0, z0, zoom0], [x1, z1, zoom1], sec) {
    const n = Math.round(sec * 30);
    for (let i = 0; i <= n; i++) {
        const k = i / n, e = k * k * (3 - 2 * k);
        await rec.eval(([x, z, zm]) => { game.rig.focus(x, z); game.rig.zoomTarget = zm; }, [x0 + (x1 - x0) * e, z0 + (z1 - z0) * e, zoom0 + (zoom1 - zoom0) * e]);
        await rec.take(1 / 30);
    }
}

// ---------- Escenas ----------
export const SCENES = {};

// El gancho: la mira sobre el trigo al máximo y disparos seguidos (cada mata, cosechada)
SCENES.hook = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 4 });
    await rec.eval(() => (game.dayNight.force = 'golden'));
    await enterField(rec, 'wheat');
    await rec.skip(0.5);
    for (let i = 0; i < 4; i++) await aimShoot(rec, NEXT_SHEAF, { settle: 0.1 });
    await rec.take(0.8);
}, { theme: 'wheat' });

// La granja desde arriba: el valle entero, de un lado a otro, con todo en marcha
SCENES.map = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 5, tomato: 4, milk: 4, wool: 4, egg: 3, truffle: 3, fish: 3, honey: 3, pumpkin: 3, sunflower: 3 });
    await rec.eval(() => (game.dayNight.force = 'day'));
    await rec.eval(() => { game.rig.focus(-15, -15); game.rig.zoomTarget = 1.5; });
    await rec.skip(3);
    await pan(rec, [-15, -15, 1.5], [105, 30, 1.9], 7);
}, { theme: 'farm' });

// La vista MAPA: todo el valle de un vistazo, flotando en su mar de nubes
SCENES.overview = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 5, tomato: 4, milk: 4, wool: 4, egg: 3, truffle: 3, fish: 3, honey: 3, pumpkin: 3, sunflower: 3 });
    await rec.eval(() => (game.dayNight.force = 'golden'));
    await rec.skip(2);
    await rec.eval(() => document.querySelector('#btn-map').click());
    await rec.take(5);
}, { theme: 'farm' });

// La torreta: el campo al máximo, la mejora extra y baja en paracaídas
SCENES.turret = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 4 });
    await rec.eval(() => (game.dayNight.force = 'day'));
    await rec.eval(() => { const r = game.farm.fields.wheat.rect; game.rig.focus(r.cx, r.cz); game.rig.zoomTarget = 1.25; });
    await rec.skip(3);
    await rec.take(0.5);
    await rec.eval(() => { game.state.wheat = 999; game.upgradeField('wheat'); game.select(null); });
    rec.mark('upgrade');
    await rec.take(7);
}, { theme: 'farm' });

// Las vacas: botan sobre su ubre gigante; un tiro a la ubre y es un cubo de leche
SCENES.cows = Object.assign(async (rec) => {
    await lateGame(rec, { milk: 4 });
    await rec.eval(() => (game.dayNight.force = 'day'));
    await enterField(rec, 'milk');
    await rec.eval(() => { for (const s of game.sniper.field.targets) s.swell = 0.6 + Math.random() * 0.4; });
    await rec.skip(2);
    await rec.take(0.6);
    for (let i = 0; i < 2; i++) {
        await rec.eval(() => { const s = game.sniper.field.targets.find((s) => s.alive); if (s) s.swell = 1; });
        await rec.skip(0.4);
        await aimShoot(rec, nearest('game.sniper.field.targets.filter((s) => s.alive && game.sniper.field.hittable(s))'), { settle: 0.2 });
        await rec.take(0.9);
    }
}, { theme: 'milk' });

// Las gallinas: lanzan los huevos como platos de tiro
SCENES.eggs = Object.assign(async (rec) => {
    await lateGame(rec, { egg: 4 });
    await rec.eval(() => (game.dayNight.force = 'day'));
    await enterField(rec, 'egg');
    await rec.skip(1);
    await rec.take(0.5);
    for (let i = 0; i < 2; i++) {
        // un huevo en lo alto, quieto un instante (en el juego va en parábola: se le da en lo alto)
        await rec.eval(() => {
            const f = game.sniper.field, s = f.targets.find((s) => s.alive && !s.egg);
            f.toss(s); window.__egg = s;
        });
        await rec.until(() => { const s = window.__egg; return !s.egg || s.egg.vy <= 0.5; }, 3);
        await rec.eval(() => { const f = game.sniper.field, s = window.__egg; if (s.egg) { window.__g = f.eggGrav; f.eggGrav = 0; Object.assign(s.egg, { vx: 0, vy: 0, vz: 0 }); } });
        await aimShoot(rec, '(() => { const s = window.__egg; return s && s.alive && { x: s.x, y: s.y, z: s.z }; })()', { settle: 0.1 });
        await rec.eval(() => { game.sniper.field.eggGrav = window.__g; });
        await rec.take(0.8);
    }
}, { theme: 'egg' });

// El rodeo: a caballo por la pista de la gran colina, tumbando siluetas
SCENES.rodeo = Object.assign(async (rec) => {
    await lateGame(rec, { tomato: 4 });
    await rec.eval(() => (game.dayNight.force = 'golden'));
    await enterField(rec, 'tomato', { before: () => { game.sniper.field.mods.tomato.force = { course: 'hill', reverse: false }; } });
    await rec.skip(1.5);
    await rec.take(1.5);
    for (let i = 0; i < 2; i++) {
        await rec.eval(() => { const R = game.sniper.field.mods.tomato; R.obstacle(R.R.s + 14, 'bull'); });
        await rec.until(() => game.sniper.field.mods.tomato.list.some((o) => o.alive && !o.rider && !o.friend && game.sniper.field.hittable(o)), 3);
        await aimShoot(rec, '(() => { const o = game.sniper.field.mods.tomato.list.find((o) => o.alive && !o.rider && !o.friend); return o && { x: o.x, y: o.y, z: o.z }; })()', { settle: 0.05 });
        await rec.take(0.8);
    }
}, { theme: 'tomato' });

// Los alienígenas: de noche, a pie por el trigo y un ovni ladrón con su rayo; se le derriba
SCENES.aliens = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 4 });
    await rec.eval(() => (game.dayNight.force = 'night'));
    await enterField(rec, 'wheat');
    await rec.eval(() => { const W = game.sniper.walkers; for (let i = 0; i < 4; i++) W.spawn(); });
    await rec.skip(1);
    await rec.take(1);
    await aimShoot(rec, nearest('game.sniper.walkers.list.filter((w) => w.alive !== false && !w.dead)', '1.2'), { settle: 0.1 });
    await rec.take(0.6);
    await rec.eval(() => { const F = game.sniper.flyers, f = F.spawn(true); f.dist = f.len / 2; f.low = 0.99; });
    await rec.until(() => game.sniper.flyers.list[0] && game.sniper.flyers.list[0].mode === 'beam', 6, false);
    await rec.eval(() => { const f = game.sniper.flyers.list[0]; game.sniper.lookAt(f.x, f.y, f.z); });
    await rec.take(1.4);
    await aimShoot(rec, '(() => { const f = game.sniper.flyers.list[0]; return f && { x: f.x, y: f.y, z: f.z }; })()', { settle: 0.1 });
    await rec.take(1.5);
}, { theme: 'wheat' });

// Misil Predator: vista desde el cielo, se guía, se acelera y revienta el campo
SCENES.predator = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 4 });
    await rec.eval(() => (game.dayNight.force = 'day'));
    await enterField(rec, 'wheat');
    await rec.eval(() => { const W = game.sniper.walkers; for (let i = 0; i < 3; i++) W.spawn(); });
    await rec.skip(0.5);
    await rec.eval(() => game.sniper.addAlien(3));
    rec.mark('ks');
    await rec.take(1.6);
    await rec.page.keyboard.press(' ');
    await rec.until(() => !game.sniper.ks.predator, 8);
    await rec.take(1.5);
}, { theme: 'range' });

// Bombardero: un avión enorme bombardea el campo
SCENES.bomber = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 4 });
    await rec.eval(() => (game.dayNight.force = 'day'));
    await enterField(rec, 'wheat');
    await rec.skip(0.5);
    await rec.eval(() => { game.sniper.aliens = 5; game.sniper.addAlien(1); });
    rec.mark('ks');
    await rec.until(() => game.sniper.ks.bombs.length > 0, 8);
    // la vista, hacia donde caen las bombas
    for (let i = 0; i < 150 && (await rec.eval(() => !!game.sniper.ks.plane)); i++) {
        await rec.eval(() => { const b = game.sniper.ks.bombs[game.sniper.ks.bombs.length - 1], p = game.sniper.ks.plane; const t = b || p; if (t) game.sniper.lookAt(t.x, Math.max(0, (t.y || 0) * 0.3), t.z); });
        await rec.take(1 / 30);
    }
    await rec.take(1);
}, { theme: 'range' });

// Bomba nuclear: cuenta atrás de 5... y lo recoge todo
SCENES.nuke = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 4 });
    await rec.eval(() => (game.dayNight.force = 'golden'));
    await enterField(rec, 'wheat');
    await rec.eval(() => { const W = game.sniper.walkers; for (let i = 0; i < 4; i++) W.spawn(); game.sniper.flyers.spawn(false); });
    await rec.skip(1);
    await rec.eval(() => { game.sniper.aliens = 9; game.sniper.addAlien(1); });
    rec.mark('ks');
    await rec.until(() => game.sniper.field.remaining === 0, 25);
    rec.mark('boom');
    await rec.until(() => game.mode === 'farm', 12);
    await rec.take(1);
}, { theme: 'range' });

// Las Tierras Salvajes: el valle se aleja y suben del mar de nubes las 8 islas flotantes
SCENES.wilds = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 5, tomato: 4, milk: 4, wool: 4, egg: 3, truffle: 3, fish: 3, honey: 3, pumpkin: 3, sunflower: 3 });
    await rec.eval(() => (game.dayNight.force = 'golden'));
    await rec.eval(() => { document.querySelector('#dbg-ducks-open').click(); game.state.ducks.wilds = false; game.showWilds(false); });
    await rec.skip(2);
    await rec.eval(() => game.startWildsCine());
    await rec.take(14);
}, { theme: 'farm' });
