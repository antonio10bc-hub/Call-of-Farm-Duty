// Segunda tanda de la isla central, de lo pequeño a lo grande: armas (expuestas en el recinto del
// granero), el pozo, el campo de pruebas, animales de cerca, cada granja, alienígenas atacando y
// vistas cada vez más altas (río, montañas, el pueblo en sus fases). Sin patos ni islas.
// Fotos en PNG (SHOTS_OUT/<escena>/<nombre>.png) y clips (escenas clip*: JPG por fotograma).
//   SHOTS_OUT=trailer-out/central2 node scripts/trailer/record.mjs --scenes scripts/social/central2.mjs --fps 30 --scale 1.5 --out trailer-out/central2-clips [--only a,b]
import { lateGame, enterField, nearest, GEO } from '../trailer/scenes.mjs';
import { snap, noUI, fpFire, field, gun, wonder, FCAM, camTools, closest } from './central.mjs';

export const SCENES = {};
const ALL = { wheat: 5, tomato: 4, milk: 4, wool: 4, egg: 4, truffle: 4, fish: 4, honey: 4, pumpkin: 4, sunflower: 4, corn: 4 };

// ---------- Armas: expuestas en la hierba del campo de pruebas, con sus dianas detrás ----------
// Pone armas en el suelo del campo de pruebas, entre la torre y las dianas. list: [arma, x, z, ry,
// pose, y] en metros (x: a lo ancho, z: hacia la torre); pose: 'side' (tumbada de lado), 'stand'
// (de pie, cañón arriba, de perfil a la torre) o 'held' (como se lleva, apoyada); arma =
// { scope, rifle, mag } o 'wonder:id'
const RACK = async (rec, list, scale = 0.6, at = 0.5) => rec.eval(async ([list, scale, at]) => {
    const T = await import('three'), { RifleModel } = await import('/src/render/RifleModel.js'), { INK } = await import('/src/app/ctx.js');
    const sn = game.sniper;
    if (window.__rack) window.__rack.parent.remove(window.__rack);
    const base = new T.Group();
    // (base: hacia la torre desde el centro; mira hacia la torre: +z local = hacia la torre)
    base.position.set(G.cx + G.ux * G.R * at, 0, G.cz + G.uz * G.R * at);
    base.rotation.y = Math.atan2(G.ux, G.uz);
    for (const [kind, x, z, ry = 0, pose = 'side', y = null] of list) {
        const m = new RifleModel(INK), g = new T.Group();
        if (typeof kind === 'string') m.setSpecial(kind.slice(7)); else m.setLoadout(kind);
        m.root.position.set(0, 0, 0);
        m.root.scale.setScalar(scale);
        if (pose === 'side') m.root.rotation.z = Math.PI / 2;
        else if (pose === 'stand') { m.root.rotation.x = Math.PI / 2; g.rotation.y = -Math.PI / 2; }
        g.add(m.root);
        const o = new T.Group();
        o.position.set(x, y ?? (pose === 'side' ? 0.09 * scale / 0.6 : pose === 'stand' ? 0.75 * scale / 0.6 : 0.25 * scale / 0.6), z);
        o.rotation.y = ry;
        o.add(g);
        base.add(o);
    }
    sn.scene.add(base);
    window.__rack = base;
}, [list, scale, at]);
// Cámara respecto a la base del expositor (en sus ejes: x a lo ancho, z hacia la torre)
const rackCam = (rec, d, l = [0, 0.3, 0], fov = 40) => rec.eval(([d, l, fov]) => {
    const b = window.__rack, p = (v) => b.localToWorld(new b.position.constructor(...v));
    const A = p(d), L = p(l);
    window.trailer.cam = { x: A.x, y: A.y, z: A.z, lx: L.x, ly: L.y, lz: L.z, fov };
}, [d, l, fov]);
const enterRange = async (rec, time = 'golden') => {
    await lateGame(rec, ALL, time);
    await rec.eval(() => game.goRange());
    await rec.until(() => game.mode === 'snipe' && game.sniper.field, 30, false);
    await rec.skip(2.5);
    await rec.eval(GEO);
    await noUI(rec);
    await rec.eval(() => { const st = document.createElement('style'); st.textContent = '#range-menu, #snipe-ui { display: none !important; }'; document.head.appendChild(st); });
};

const R = (rifle, scope = 'none', mag = 'std') => ({ scope, rifle, mag });
const RIFLES = [R('bolt', 'std'), R('semi', 'low'), R('carbine', 'tac'), R('anti', 'long'), R('alien', 'night', 'cell'), R('bolt', 'holo', 'ext')];
const PISTOLS = ['pistol', 'makarov', 'cz75', 'revolver', 'golden'].map((p) => R(p));
const SMGS = ['smg', 'mp5k', 'skorpion', 'ak74u', 'spectre', 'assault', 'ak47', 'famas'].map((p, i) => R(p, i % 3 ? 'none' : 'dot'));
const HEAVY = [R('lmg', 'holo', 'box'), R('stoner', 'none', 'box'), R('hk21', 'tac', 'box'), R('m60', 'none', 'box')];
const SHOTGUNS = ['pump', 'double', 'hs10', 'spas', 'autoshot'].map((p) => R(p));
SCENES.weapons = Object.assign(async (rec) => {
    await enterRange(rec);
    const S = 'weapons';
    // 1. los rifles, de pie en fila (como en un armero), con las dianas detrás
    await RACK(rec, RIFLES.map((k, i) => [k, (i - 2.5) * 0.5, (i % 2) * 0.25, Math.PI, 'held']));
    await rec.skip(0.4);
    await rackCam(rec, [-1.4, 0.7, 1.9], [0, 0.25, -0.3], 46);
    await snap(rec, S, 'rifles-rack');
    // 2. pistolas en abanico, en la hierba
    await RACK(rec, PISTOLS.map((k, i) => [k, (i - 2) * 0.5, Math.abs(i - 2) * -0.15, Math.PI / 2 + (i - 2) * 0.3, 'side']));
    await rec.skip(0.3);
    await rackCam(rec, [0.1, 1.2, 1.1], [0, 0, -0.1], 42);
    await snap(rec, S, 'pistols-fan');
    // 3. subfusiles y fusiles de asalto en dos filas
    await RACK(rec, SMGS.map((k, i) => [k, (i % 4 - 1.5) * 0.75, (Math.floor(i / 4) - 0.5) * -0.5, Math.PI / 2, 'side']));
    await rec.skip(0.3);
    await rackCam(rec, [0.3, 2.0, 1.6], [0, 0, -0.1], 44);
    await snap(rec, S, 'smgs-rows');
    // 4. ametralladoras apoyadas, apuntando a las dianas
    await RACK(rec, HEAVY.map((k, i) => [k, (i - 1.5) * 0.6, 0, Math.PI, 'held']));
    await rec.skip(0.3);
    await rackCam(rec, [1.6, 0.8, 1.6], [0, 0.25, -0.4], 46);
    await snap(rec, S, 'machine-guns');
    // 5. escopetas cruzadas
    await RACK(rec, SHOTGUNS.map((k, i) => [k, (i - 2) * 0.4, 0, Math.PI / 2 + (i % 2 ? 0.35 : -0.35), 'side']));
    await rec.skip(0.3);
    await rackCam(rec, [-0.4, 1.4, 1.2], [0, 0, -0.1], 44);
    await snap(rec, S, 'shotguns');
    // 6. las de la caja sorpresa, de cerca
    await RACK(rec, [['wonder:rpg', -0.65, 0, Math.PI * 0.85, 'held'], ['wonder:ray', 0, 0.25, Math.PI * 0.95, 'held'], ['wonder:xbow', 0.65, 0, Math.PI * 1.1, 'held']], 0.75);
    await rec.skip(0.3);
    await rackCam(rec, [0.8, 0.9, 2.4], [0, 0.3, 0], 42);
    await snap(rec, S, 'wonder-weapons');
    // 7. todo el arsenal en círculo, desde arriba
    const all = [...RIFLES, ...PISTOLS, ...SMGS, ...HEAVY, ...SHOTGUNS];
    await RACK(rec, all.map((k, i) => { const a = (i / all.length) * Math.PI * 2; return [k, Math.sin(a) * 1.6, Math.cos(a) * 1.6, a, 'side']; }).concat([['wonder:rpg', 0, 0, 0.6, 'side'], ['wonder:ray', 0.5, 0.4, 2, 'side'], ['wonder:xbow', -0.5, -0.4, 4, 'side']]), 0.5);
    await rec.skip(0.3);
    await rackCam(rec, [0.2, 4.6, 0.9], [0, 0, 0], 52);
    await snap(rec, S, 'arsenal-circle');
}, { theme: 'range' });

// ---------- El campo de pruebas, con el arma en la mano ----------
SCENES.range = Object.assign(async (rec) => {
    await enterRange(rec);
    const S = 'range';
    // las dianas desde abajo, entre ellas
    await rec.eval(() => { window.trailer.cam = { x: G.cx + G.px * 2 - G.ux * 2, y: 0.6, z: G.cz + G.pz * 2 - G.uz * 2, lx: G.cx + G.ux * G.R, ly: 3, lz: G.cz + G.uz * G.R, fov: 60 }; });
    await rec.skip(0.4);
    await snap(rec, S, 'range-targets');
    // primera persona con el fusil de asalto: ráfaga a las dianas
    await gun(rec, { scope: 'none', rifle: 'assault', mag: 'ext' });
    await rec.eval(() => { window.trailer.cam = null; game.sniper.lookAt(G.cx, 1.5, G.cz); });
    await rec.skip(1);
    await rec.eval(() => { const sn = game.sniper; sn.fire(); sn.trigger = true; });
    await snap(rec, S, 'range-fp-assault', 3, 0.12);
    await rec.eval(() => { const sn = game.sniper; sn.trigger = false; sn.release(false); });
}, { theme: 'range' });

// ---------- Cada granja: animal de cerca, la granja entera y el ataque alien ----------
// Retrato: cámara a d metros del animal s (a ángulo a respecto a la torre), a altura h, mirando a ly
const portrait = (rec, list, d, h, ly, a = 1.1, fov = 50) => rec.eval(([list, d, h, ly, a, fov]) => {
    const sn = game.sniper, T = eval(list).filter((s) => s.alive !== false);
    const s = T.slice().sort((p, q) => Math.hypot(p.x - sn.pos.x, p.z - sn.pos.z) - Math.hypot(q.x - sn.pos.x, q.z - sn.pos.z))[0];
    if ('pace' in s) s.pace = 0;
    if ('speed' in s) s.speed = 0;
    const x = s.cx ?? s.x, z = s.cz ?? s.z, y = s.y || 0, b = Math.atan2(sn.pos.x - x, sn.pos.z - z) + a;
    window.trailer.cam = { x: x + Math.sin(b) * d, y: y + h, z: z + Math.cos(b) * d, lx: x, ly: y + ly, lz: z, fov };
}, [list, d, h, ly, a, fov]);
// La granja entera: desde el borde (hacia la mitad de un lado), alto
const wide = (rec, k = 0.95, h = 7, ly = 0, fov = 58, side = 1) => rec.eval(([k, h, ly, fov, side]) => {
    const mx = G.mx * side, mz = G.mz * side;
    window.trailer.cam = { x: G.cx + mx * G.R * k, y: h, z: G.cz + mz * G.R * k, lx: G.cx - mx * G.R * 0.2, ly, lz: G.cz - mz * G.R * 0.2, fov };
}, [k, h, ly, fov, side]);
// Alienígenas entrando a pie (n) y, si ufo, un ovni ladrón
const invade = (rec, n = 4, ufo = false) => rec.eval(([n, ufo]) => {
    const sn = game.sniper, W = sn.walkers;
    // (ya dentro del campo, repartidos cerca del centro)
    for (let i = 0; i < n; i++) { const w = W.spawn(); const a = i * 2.4, r = 2 + (i % 3) * 2.2; w.x = G.cx + Math.sin(a) * r; w.z = G.cz + Math.cos(a) * r; W.place(w); }
    if (ufo) { const fl = sn.flyers.spawn(true); fl.dist = fl.len / 2 - 1; window.__fl = fl; }
}, [n, ufo]);
const T = 'game.sniper.field.targets', SH = 'game.sniper.field.sheaves';
const farmScene = (id, time, close, opts = {}) => field(id, time, async (rec) => {
    await rec.skip(1.5);
    await portrait(rec, close.list || T, ...close.cam);
    await rec.skip(0.4);
    await snap(rec, 'farms', `${id}-close`);
    await wide(rec, ...(opts.wide || []));
    await rec.skip(0.3);
    await snap(rec, 'farms', `${id}-wide`);
    if (opts.aliens) {
        await invade(rec, opts.aliens, opts.ufo);
        if (opts.ufo) await rec.until(() => window.__fl.mode === 'beam', 15, false);
        else await rec.skip(1.2);
        await rec.eval(() => {
            const W = game.sniper.walkers.list.filter((w) => w.alive !== false), fl = window.__fl;
            const c = fl ? fl.spot : { x: G.cx, z: G.cz };
            window.trailer.cam = { x: c.x + G.mx * 11 + G.nx * 2, y: fl ? 1.4 : 3, z: c.z + G.mz * 11 + G.nz * 2, lx: c.x, ly: fl ? 3 : 1, lz: c.z, fov: 60 };
        });
        await rec.skip(0.2);
        await snap(rec, 'aliens', `${id}-attack`, 2, 0.6);
    }
});
SCENES.f_milk = farmScene('milk', 'golden', { cam: [10, 2.2, 2, 1.0] }, { aliens: 3, ufo: true });
SCENES.f_wool = farmScene('wool', 'morning', { cam: [11, 2.4, 2, -1.0] }, { aliens: 5 });
SCENES.f_egg = farmScene('egg', 'golden', { cam: [3.2, 0.7, 0.6, 1.4, 48] }, { aliens: 4 });
SCENES.f_truffle = farmScene('truffle', 'golden', { cam: [3.4, 0.9, 0.6, -1.2, 48] }, { aliens: 2, ufo: true });
SCENES.f_pumpkin = farmScene('pumpkin', 'morning', { cam: [4.5, 1.4, 0.8, 1.6] }, { wide: [0.95, 9, 0, 58], aliens: 4 });
SCENES.f_honey = farmScene('honey', 'day', { list: SH, cam: [2.4, 0.2, 0, 0.8, 52] }, { aliens: 4 });
SCENES.f_tomato = farmScene('tomato', 'golden', { cam: [6, 1.8, 1.4, 1.0] });
SCENES.f_fish = farmScene('fish', 'morning', { cam: [5, 1.5, 0, 1.2] });
SCENES.f_sunflower = farmScene('sunflower', 'golden', { cam: [3, 1.8, 0, 0.6] });
SCENES.f_wheat = farmScene('wheat', 'golden', { list: SH, cam: [3, 1.2, 0.8, 0.9] }, { aliens: 6 });

// ---------- Cada vez más alto: recinto, pozo, vistas, río, montañas y el pueblo ----------
const BIG = [
    { n: 'compound-range', t: 'golden', cam: () => S.fix(S.pc(30, 8, 5), S.pc(24, 13, 1), 52) },
    { n: 'compound-armory', cam: () => S.fix(S.pc(28, 1, 4), S.pc(23.5, 6, 1.5), 52) },
    { n: 'compound-hangar', cam: () => S.fix(S.pc(14, 30, 6), S.pc(8, 22, 1), 55) },
    { n: 'well-close', cam: () => S.fix(S.pc(140, 22, 3), S.pc(135, 17, 1.2), 50) },
    { n: 'well-wide', cam: () => S.fix(S.pc(146, 28, 9), S.pc(135, 17, 0), 55) },
    { n: 'farms-aerial-west', cam: () => S.fix(S.pc(-45, 15, 40), S.pc(10, 15, 0), 52) },
    { n: 'farms-aerial-east', cam: () => S.fix(S.pc(140, 40, 45), S.pc(80, 20, 0), 52) },
    { n: 'farms-aerial-top', t: 'day', cam: () => S.fix(S.pc(40, 40, 110), S.pc(45, 15, 0), 50) },
    { n: 'river-low', t: 'morning', cam: () => S.fix(S.pc(85, -25, 3), S.pc(70, -5, 0), 58) },
    { n: 'river-aerial', cam: () => S.fix(S.pc(110, -45, 45), S.pc(60, 10, 0), 52) },
    { n: 'mountains-golden', t: 'golden', cam: () => { const c = S.center(); S.fix({ x: c.x + 60, y: 25, z: c.z + 60 }, { x: c.x - 120, y: 40, z: c.z - 120 }, 50); } },
    { n: 'mountains-dusk', t: 'dusk', cam: () => { const c = S.center(); S.fix({ x: c.x - 40, y: 30, z: c.z + 70 }, { x: c.x + 100, y: 45, z: c.z - 140 }, 50); } },
    { n: 'valley-night-high', t: 'night', cam: () => { const c = S.center(); S.fix({ x: c.x + 100, y: 110, z: c.z + 120 }, { x: c.x, y: 0, z: c.z }, 48); } },
];
SCENES.big = Object.assign(async (rec) => {
    await lateGame(rec, ALL, 'golden');
    await camTools(rec);
    await noUI(rec);
    await rec.skip(3);
    let t = null;
    for (const s of BIG) {
        if (s.t && s.t !== t) { await rec.eval((t) => (game.dayNight.force = t), s.t); await rec.skip(2.5); t = s.t; }
        await rec.eval(s.cam);
        await rec.skip(1.2);
        await snap(rec, 'big', s.n);
    }
}, { theme: 'farm' });

// El pueblo de los mercaderes en sus fases (el puesto solo, unas casas, medio, entero y de noche)
const townCam = (rec, a, k = 1.15, up = 0.42) => rec.eval(async ([a, k, up]) => {
    const T = await import('three'), H = Object.values(game.farm.village.houses).map((h) => h.g.getWorldPosition(new T.Vector3()));
    const { VILLAGE } = await import('/src/content/merchants.js'), F = await import('/src/content/farm.js'), V = await import('/src/world/valley.js');
    const w = F.toWorld(VILLAGE.cx, VILLAGE.cz), c = H.length ? H.reduce((p, q) => p.add(q), new T.Vector3()).multiplyScalar(1 / H.length) : new T.Vector3(w.x, V.groundAt(w.x, w.z), w.z);
    const r = Math.max(14, ...H.map((p) => Math.hypot(p.x - c.x, p.z - c.z))) * k;
    window.trailer.cam = { x: c.x + Math.sin(a) * r, y: c.y + r * up, z: c.z + Math.cos(a) * r, lx: c.x, ly: c.y + 1, lz: c.z, fov: 56 };
}, [a, k, up]);
SCENES.town = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 4 }, 'day');
    await noUI(rec);
    const setTown = (n) => rec.eval((n) => {
        const S = game.state;
        S.story.merchant = true;
        S.village = n === 'all' ? [...game.allDecor] : game.allDecor.slice(0, n);
        game.syncMerchantLife(false);
        for (const c of Object.values(game.clocks)) c.force = 'here';
    }, n);
    for (const [n, a, name] of [[0, 0.6, 'town-0-stall'], [6, 1.4, 'town-1-first-houses'], [26, 2.2, 'town-2-growing'], ['all', 3.8, 'town-3-complete']]) {
        await setTown(n);
        await rec.skip(4);
        await townCam(rec, a);
        await rec.skip(0.3);
        await snap(rec, 'town', name);
    }
    await rec.eval(() => (game.dayNight.force = 'golden'));
    await rec.skip(3);
    await townCam(rec, 5.0, 0.9, 0.2);
    await snap(rec, 'town', 'town-4-street-golden');
    await rec.eval(() => (game.dayNight.force = 'night'));
    await rec.skip(3);
    await townCam(rec, 5.6, 1.3, 0.5);
    await snap(rec, 'town', 'town-5-night');
}, { theme: 'village' });

// ---------- Clips (vídeo) ----------
// El arsenal entero en fila, apoyado y apuntando a las dianas: travelling lateral a ras de suelo
SCENES.clipWeapons = Object.assign(async (rec) => {
    await enterRange(rec);
    const all = [...RIFLES, ...HEAVY, ...SMGS.slice(4), ...SHOTGUNS.slice(2)];
    await RACK(rec, all.map((k, i) => [k, (i - all.length / 2) * 0.55, (i % 2) * 0.2, Math.PI, 'held']).concat([['wonder:rpg', all.length * 0.3, 0.1, Math.PI, 'held']]), 0.6, 0.45);
    await rec.skip(0.5);
    const W = all.length * 0.3;
    await rec.eval((W) => {
        const b = window.__rack, p = (x, y, z) => b.localToWorld(new b.position.constructor(x, y, z)), t0 = performance.now();
        window.trailer.cam = () => {
            const k = Math.min(1, (performance.now() - t0) / 9000), e = k * k * (3 - 2 * k), x = -W + e * 2 * W;
            const A = p(x - 0.8, 0.75, 1.6), L = p(x + 0.6, 0.3, -0.6);
            return { x: A.x, y: A.y, z: A.z, lx: L.x, ly: L.y, lz: L.z, fov: 46 };
        };
    }, W);
    await rec.take(9);
}, { theme: 'range' });

// En el campo de pruebas: la ametralladora barre las dianas (primera persona, con el arma)
SCENES.clipRange = Object.assign(async (rec) => {
    await enterRange(rec);
    await gun(rec, { scope: 'none', rifle: 'm60', mag: 'box' });
    await rec.eval(() => { window.trailer.cam = null; game.sniper.lookAt(G.cx + G.px * G.R * 0.6, 1.2, G.cz + G.pz * G.R * 0.6); });
    await rec.skip(1);
    await rec.take(0.8);
    await rec.eval(() => { const sn = game.sniper; sn.fire(); sn.trigger = true; });
    for (let i = 0, n = Math.round(4 * rec.fps); i <= n; i++) {
        const k = i / n;
        await rec.eval((k) => game.sniper.lookAt(G.cx + G.px * G.R * (0.6 - 1.2 * k), 1.2 + Math.sin(k * 6) * 0.3, G.cz + G.pz * G.R * (0.6 - 1.2 * k)), k);
        await rec.take(1 / rec.fps);
    }
    await rec.eval(() => { const sn = game.sniper; sn.trigger = false; sn.release(false); });
    await rec.take(1.2);
}, { theme: 'range' });

// Las vacas de cerca: vuelta lenta a ras de hierba entre el rebaño, a la hora dorada
SCENES.clipCows = Object.assign(async (rec) => {
    await lateGame(rec, { milk: 4 }, 'golden');
    await enterField(rec, 'milk');
    await rec.eval(GEO);
    await noUI(rec);
    await rec.eval(() => {
        for (const t of game.sniper.field.targets) { t.swell = 0.4 + Math.random() * 0.6; t.speed = Math.min(t.speed, 0.6); }
        const c = { x: G.cx, z: G.cz }, t0 = performance.now(), a0 = Math.atan2(G.mx, G.mz);
        window.trailer.cam = () => { const a = a0 + ((performance.now() - t0) / 9000) * 0.6; return { x: c.x + Math.sin(a) * G.R * 0.75, y: 1.8, z: c.z + Math.cos(a) * G.R * 0.75, lx: c.x, ly: 1.6, lz: c.z, fov: 55 }; };
    });
    await rec.skip(0.5);
    await rec.take(9);
}, { theme: 'milk' });

// La granja atacada: alienígenas por el trigo, la incendiaria y el bombardero
SCENES.clipAliens = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 4 }, 'golden');
    await enterField(rec, 'wheat');
    await rec.eval(GEO);
    await noUI(rec);
    await invade(rec, 6, true);
    await rec.skip(2.5);
    await rec.eval(() => {
        const t0 = performance.now();
        window.trailer.cam = () => { const k = Math.min(1, (performance.now() - t0) / 10000), d = G.R * (0.9 - 0.25 * k); return { x: G.cx + G.mx * d + G.nx * 3 * k, y: 4.5 - 1.5 * k, z: G.cz + G.mz * d + G.nz * 3 * k, lx: G.cx, ly: 1.2, lz: G.cz, fov: 60 }; };
    });
    await rec.take(3);
    await rec.eval(() => game.sniper.ks.trigger('fire'));
    await rec.take(3);
    await rec.eval(() => { game.sniper.ks.callBomber({ x: G.nx, z: G.nz }); const p = game.sniper.ks.plane; p.dist = p.len / 2 - G.R - 16; });
    await rec.take(4);
}, { theme: 'wheat' });

// El pueblo crece: del puesto solo al pueblo entero (y de noche), dando la vuelta
SCENES.clipTown = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 4 }, 'day');
    await noUI(rec);
    let a = 0.4;
    for (const [n, sec] of [[0, 2], [6, 2], [16, 2], [26, 2], ['all', 2]]) {
        await rec.eval((n) => {
            const S = game.state;
            S.story.merchant = true;
            S.village = n === 'all' ? [...game.allDecor] : game.allDecor.slice(0, n);
            game.syncMerchantLife(false);
            for (const c of Object.values(game.clocks)) c.force = 'here';
        }, n);
        await rec.skip(3);
        for (let i = 0, k = Math.round(sec * rec.fps); i < k; i++) { await townCam(rec, a, 1.2, 0.45); a += 0.25 / rec.fps; await rec.take(1 / rec.fps); }
    }
    await rec.eval(() => (game.dayNight.force = 'night'));
    await rec.skip(3);
    for (let i = 0, k = Math.round(2.5 * rec.fps); i < k; i++) { await townCam(rec, a, 1.2, 0.45); a += 0.25 / rec.fps; await rec.take(1 / rec.fps); }
}, { theme: 'village' });

// De la granja al valle entero: sube desde el granero hasta ver los campos, el río y las montañas
SCENES.clipRise = Object.assign(async (rec) => {
    await lateGame(rec, ALL, 'golden');
    await camTools(rec);
    await noUI(rec);
    await rec.skip(3);
    await rec.eval(() => { const c = S.center(); S.path(S.pc(26, 26, 2.5), { x: c.x + 150, y: 110, z: c.z + 150 }, S.pc(14, 13, 4), { x: c.x - 40, y: 10, z: c.z - 40 }, 12, 55); });
    await rec.take(12);
}, { theme: 'farm' });
