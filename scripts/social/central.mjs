// Fotos fijas de la isla central (el valle y su granja): vistas del valle a distintas horas, cada
// recinto de animales desde fuera y, dentro de cada campo de tiro, los animales con distintas armas.
// Sin interfaz. Cada foto se guarda en PNG (out/<escena>/<nombre>.png); las de acción, en varias
// tomas (nombre-a, -b, -c) para elegir la mejor.
//   node scripts/trailer/record.mjs --scenes scripts/social/central.mjs --fps 30 --scale 1.5 --out trailer-out/central [--only a,b]
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { lateGame, enterField, nearest, GEO } from '../trailer/scenes.mjs';
import { SETUP } from './scenes.mjs';

export const SCENES = {};
const OUT = process.env.SHOTS_OUT || 'trailer-out/central';
const ALL = { wheat: 5, tomato: 4, milk: 4, wool: 4, egg: 4, truffle: 4, fish: 4, honey: 4, pumpkin: 4, sunflower: 4, corn: 4 };

// Sin interfaz: lo que el modo tráiler aún deja a la vista (mira, carteles, avisos de bajas)
const NOUI = '#btn-photo, #btn-map, #btn-album, #btn-dex, #btn-settings, .field-sign, #bubbles, #dock, .island, #scope, #reticle, #optic, #hitmarker, #predator-hud, #toast, #toasts, .toast, .popup, .kill, #kills, #killfeed, #combo, .float, .floater, .banner, .medal, .pop-plus, .kill-pop, .fly-item, .stage, #stage { display: none !important; }';
const noUI = (rec) => rec.eval((css) => { const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st); }, NOUI);

// Una foto (o n tomas separadas por gap segundos)
async function snap(rec, scene, name, n = 1, gap = 0.1) {
    const dir = join(OUT, scene);
    mkdirSync(dir, { recursive: true });
    for (let i = 0; i < n; i++) {
        if (i) await rec.skip(gap);
        await rec.skip(1 / rec.fps);
        await rec.page.screenshot({ path: join(dir, `${name}${n > 1 ? '-' + 'abcdefgh'[i] : ''}.png`) });
    }
}

// Las utilidades de cámara de las escenas de redes (S.pc, S.at, S.fix...)
const camTools = (rec) => rec.eval(SETUP);

// ---------- El valle: vistas y recintos ----------
// { n, t: hora, cam: función con S }
// Cámara sobre un campo: a (rumbo), k (distancia en radios del campo), h (altura), ly (a qué altura mira)
const FCAM = () => {
    S.F = (id, a, k, h, fov = 55, ly = 1) => {
        const fm = game.farm, v = fm.fields[id], f = v.rect, c = fm.fieldTop(id), e = fm.world(f.x, 0, f.z);
        const r = Math.max(6, Math.hypot(e.x - c.x, e.z - c.z) || 12);
        S.fix({ x: c.x + Math.sin(a) * r * k, y: c.y + h, z: c.z + Math.cos(a) * r * k }, { x: c.x, y: c.y - 1.4 + ly, z: c.z }, fov);
    };
};
const VALLEY = [
    // hora dorada
    { n: 'valley-wheat-golden', t: 'golden', cam: () => S.F('wheat', 2.5, 1.3, 12, 52) },
    { n: 'cows-wide-golden', cam: () => S.F('milk', 0.8, 1.2, 14) },
    { n: 'cows-low-golden', cam: () => S.F('milk', 4.0, 0.7, 2.2, 60, 1.5) },
    { n: 'sheep-wide-golden', cam: () => S.F('wool', 3.9, 1.2, 14) },
    { n: 'sheep-low-golden', cam: () => S.F('wool', 0.6, 0.7, 2, 60, 1.3) },
    { n: 'goats-wide-golden', cam: () => S.F('pumpkin', 4.0, 1.2, 16) },
    { n: 'goats-low-golden', cam: () => S.F('pumpkin', 1.8, 0.75, 3, 60, 2) },
    { n: 'rodeo-golden', cam: () => S.F('tomato', 3.0, 1.2, 12) },
    { n: 'river-sheep-golden', cam: () => S.fix(S.pc(92, -2, 8), S.pc(75, -15, 0), 55) },
    { n: 'fields-row-golden', cam: () => S.fix(S.pc(60, 30, 18), S.pc(110, 30, 0), 50) },
    { n: 'farm-aerial-golden', cam: () => S.fix(S.pc(-40, 90, 60), S.pc(40, 20, 0), 50) },
    // mañana
    { n: 'hens-wide-morning', t: 'morning', cam: () => S.F('egg', 0.3, 1.2, 12) },
    { n: 'hens-low-morning', cam: () => S.F('egg', 1.5, 0.6, 1.4, 60, 0.8) },
    { n: 'fish-morning', cam: () => S.F('fish', 2.0, 1.1, 10) },
    { n: 'barn-wheat-morning', cam: () => S.fix(S.pc(30, 60, 8), S.pc(15, 45, 0), 55) },
    { n: 'barn-morning', cam: () => S.fix(S.pc(-12, 36, 10), S.pc(14, 12, 4), 55) },
    // día
    { n: 'pigs-wide-day', t: 'day', cam: () => S.F('truffle', 1.0, 1.2, 12) },
    { n: 'pigs-low-day', cam: () => S.F('truffle', 5.5, 0.6, 1.6, 60, 0.8) },
    { n: 'bees-day', cam: () => S.F('honey', 2.0, 1.0, 8, 58) },
    { n: 'pearls-day', cam: () => S.F('sunflower', 3.5, 1.1, 10) },
    { n: 'lake-barn-day', cam: () => S.fix(S.pc(30, -2, 7), S.pc(15, -15, 0), 55) },
    { n: 'valley-south-day', cam: () => { const c = S.center(); S.fix({ x: c.x + 140, y: 60, z: c.z - 40 }, { x: c.x, y: 0, z: c.z }, 46); } },
    // atardecer y noche
    { n: 'valley-dusk', t: 'dusk', cam: () => { const c = S.center(); S.fix({ x: c.x - 40, y: 70, z: c.z + 150 }, { x: c.x, y: 0, z: c.z }, 46); } },
    { n: 'barn-dusk', cam: () => S.fix(S.pc(40, 18, 6), S.pc(14, 14, 4), 55) },
    { n: 'fireflies-night', t: 'night', cam: () => S.F('corn', 2.2, 0.9, 3, 60, 1.5) },
    { n: 'farm-night-aerial', cam: () => S.fix(S.pc(-30, -30, 40), S.pc(30, 30, 0), 52) },
];

SCENES.valley = Object.assign(async (rec) => {
    await lateGame(rec, ALL, 'golden');
    await camTools(rec);
    await rec.eval(FCAM);
    await noUI(rec);
    await rec.skip(3);
    let t = null;
    for (const s of VALLEY) {
        if (s.t && s.t !== t) { await rec.eval((t) => (game.dayNight.force = t), s.t); await rec.skip(2.5); t = s.t; }
        await rec.eval(s.cam);
        await rec.skip(1.2);
        await snap(rec, 'valley', s.n);
    }
}, { theme: 'farm' });

// ---------- Dentro de los campos: animales y armas ----------

const gun = (rec, loadout) => rec.eval((l) => { const sn = game.sniper; sn.setLoadout(l); sn.ammo = sn.stats.size; }, loadout);
const wonder = (rec, id) => rec.eval(async (id) => { const { WONDER } = await import('/src/content/mysterybox.js'); game.sniper.giveSpecial(WONDER.find((w) => w.id === id)); }, id);
// Primera persona con el arma en la mano (desde la cadera), pero de cerca: la cámara libre a d metros
// del blanco (de lado: side, en radianes, respecto a la torre) y con el arma (rifle: true, que va
// pegada a la cámara). El tiro sale de la torre, como en el juego.
const fpFire = async (rec, where, scene, name, { n = 3, gap = 0.04, hold = false, d = 6, side = 0.5, h = 1.6, up = 0.3 } = {}) => {
    const look = `(() => { const p = ${where}; if (p) game.sniper.lookAt(p.x, p.y, p.z); return p; })()`;
    await rec.eval(look);
    await rec.until(() => game.sniper.canFire && !game.sniper.moving, 4, false);
    await rec.eval(([look, d, side, h, up]) => {
        const p = eval(look), sn = game.sniper;
        if (!p) return;
        const a = Math.atan2(sn.pos.x - p.x, sn.pos.z - p.z) + side;
        window.trailer.cam = { x: p.x + Math.sin(a) * d, y: Math.max(h, p.y - 0.5), z: p.z + Math.cos(a) * d, lx: p.x, ly: p.y + up, lz: p.z, fov: 62, rifle: true };
    }, [look, d, side, h, up]);
    await rec.skip(0.3);
    await rec.eval(`${look}; (() => { const sn = game.sniper; sn.fire(); ${hold ? 'sn.trigger = true;' : ''} })()`);
    await snap(rec, scene, name, n, gap);
    if (hold) await rec.eval(() => { const sn = game.sniper; sn.trigger = false; sn.release(false); });
};
// Cámara libre: c (objeto con x, y, z, lx, ly, lz, fov)
const free = (rec, fn, arg) => rec.eval(fn, arg);
const field = (id, time, body, theme = id) => Object.assign(async (rec) => {
    await lateGame(rec, { [id]: 4 }, time);
    await enterField(rec, id);
    await rec.eval(GEO);
    await noUI(rec);
    await body(rec);
}, { theme });
const closest = (list) => `(() => { const sn = game.sniper; return ${list}.slice().sort((a, b) => Math.hypot(a.x - sn.pos.x, a.z - sn.pos.z) - Math.hypot(b.x - sn.pos.x, b.z - sn.pos.z))[0]; })()`;

// Vacas
SCENES.cows = field('milk', 'golden', async (rec) => {
    await rec.eval(() => { for (const t of game.sniper.field.targets) t.swell = 0.5 + Math.random() * 0.5; });
    await rec.skip(1);
    // de cerca, a la altura de la vaca, con la ubre llena
    await free(rec, (c) => {
        const s = eval(c); s.swell = 1; s.pace = s.speed = 0; window.__cow = s;
        const sin = Math.sin(s.ry), cos = Math.cos(s.ry);
        window.trailer.cam = { x: s.cx + cos * 12 + sin * 5, y: 2.4, z: s.cz - sin * 12 + cos * 5, lx: s.cx, ly: 2.2, lz: s.cz, fov: 55 };
    }, closest('game.sniper.field.targets'));
    await rec.skip(0.6);
    await snap(rec, 'cows', 'cow-close');
    // fusil de cerrojo desde la torre
    await gun(rec, { scope: 'none', rifle: 'bolt', mag: 'std' });
    await fpFire(rec, '(() => { const s = window.__cow; return s && s.alive && { x: s.x, y: s.y, z: s.z }; })()', 'cows', 'cow-rifle', { d: 11, h: 2.4, side: 0.7, up: 0.8 });
    await rec.skip(1);
    // ametralladora pesada (M60) sobre el rebaño
    await gun(rec, { scope: 'none', rifle: 'm60', mag: 'box' });
    await fpFire(rec, nearest('game.sniper.field.targets.filter((s) => s.alive)'), 'cows', 'cows-m60', { hold: true, n: 3, gap: 0.15, d: 12, h: 2.6, side: -0.6, up: 0.8 });
    await rec.skip(1);
    // granada de racimo entre las vacas, a ras de suelo
    await rec.eval(() => {
        game.sniper.ks.trigger('cluster');
        const g = game.sniper.ks.grenades[0], sn = game.sniper, a = Math.atan2(sn.pos.x - g.x, sn.pos.z - g.z) + 0.5;
        window.trailer.cam = { x: g.x + Math.sin(a) * 18, y: 3, z: g.z + Math.cos(a) * 18, lx: g.x, ly: 2.5, lz: g.z, fov: 62 };
    });
    await rec.until(() => game.sniper.ks.grenades.length === 0, 4, false);
    await snap(rec, 'cows', 'cows-cluster', 3, 0.12);
    await rec.skip(2);
    // el bombardero pasa por encima del prado
    await rec.eval(() => {
        const f = game.sniper.field, s = f.targets.find((t) => t.alive) || f.targets[0];
        s.pace = s.speed = 0;
        window.trailer.cam = { x: s.x + G.mx * 10 + G.nx * 2, y: 1.6, z: s.z + G.mz * 10 + G.nz * 2, lx: s.x - G.mx * 4, ly: 6, lz: s.z - G.mz * 4, fov: 70 };
        game.sniper.ks.callBomber({ x: G.nx, z: G.nz });
        const p = game.sniper.ks.plane; p.dist = p.len / 2 - G.R - 16;
        window.__p = p;
    });
    await rec.until(() => { const p = game.sniper.ks.plane; return !p || p.dist > p.len / 2 - 6; }, 6, false);
    await snap(rec, 'cows', 'cows-bomber', 3, 0.2);
    await rec.until(() => !game.sniper.ks.plane && !game.sniper.ks.bombs.length, 10, false);
    // el ovni se lleva una vaca
    await rec.eval(() => { const fl = game.sniper.flyers.spawn(true); fl.dist = fl.len / 2 - 1; window.__fl = fl; });
    await rec.until(() => window.__fl.mode === 'beam', 15, false);
    await rec.skip(0.6);
    await rec.eval(() => {
        const fl = window.__fl, s = fl.spot, d = 9;
        const v = fl.model.root.getWorldPosition(game.sniper.camera.position.clone());
        for (const t of game.sniper.field.targets) if (t !== fl.cow && Math.hypot(t.x - (s.x + G.ux * 9), t.z - (s.z + G.uz * 9)) < 6) { t.x += 30; t.cx = t.x; }
        window.trailer.cam = { x: s.x + G.ux * 16 + G.px * 4, y: 1.4, z: s.z + G.uz * d + G.pz * 3, lx: s.x, ly: v.y * 0.5, lz: s.z, fov: 66 };
    });
    await snap(rec, 'cows', 'ufo-cow', 2, 0.4);
}, 'milk');

// Ovejas
SCENES.sheep = field('wool', 'golden', async (rec) => {
    await rec.eval(() => { for (const s of game.sniper.field.targets) { s.swell = 1; s.rate = 0; } });
    await rec.skip(1.2);
    await free(rec, (c) => {
        const s = eval(c); window.__s = s; const sn = game.sniper, a = Math.atan2(sn.pos.x - s.x, sn.pos.z - s.z) + 1.1;
        window.trailer.cam = { x: s.x + Math.sin(a) * 13, y: 2.4, z: s.z + Math.cos(a) * 13, lx: s.x, ly: 2, lz: s.z, fov: 58 };
    }, closest('game.sniper.field.targets'));
    await rec.skip(0.4);
    await snap(rec, 'sheep', 'sheep-close');
    await gun(rec, { scope: 'holo', rifle: 'lmg', mag: 'std' });
    await fpFire(rec, nearest('game.sniper.field.targets.filter((s) => s.alive)'), 'sheep', 'sheep-lmg', { hold: true, n: 3, gap: 0.15, d: 14, h: 2.6, side: 0.8, up: 1 });
    await rec.skip(1);
    await wonder(rec, 'xbow');
    await fpFire(rec, nearest('game.sniper.field.targets.filter((s) => s.alive)'), 'sheep', 'sheep-xbow', { n: 2, gap: 0.08, d: 14, h: 2.6, side: -0.7, up: 1 });
    // la explosión del virote, de cerca
    await rec.eval(() => { const s = game.sniper.field.targets.find((s) => s.alive) || window.__s, sn = game.sniper, a = Math.atan2(sn.pos.x - s.x, sn.pos.z - s.z) + 0.8; window.trailer.cam = { x: s.x + Math.sin(a) * 16, y: 3, z: s.z + Math.cos(a) * 16, lx: s.x, ly: 1.5, lz: s.z, fov: 60 }; });
    await rec.skip(0.9);
    await snap(rec, 'sheep', 'sheep-xbow-blast', 3, 0.1);
}, 'wool');

// Gallinas
SCENES.hens = field('egg', 'day', async (rec) => {
    await rec.skip(0.8);
    await free(rec, (c) => {
        const s = eval(c); const sn = game.sniper, a = Math.atan2(sn.pos.x - s.x, sn.pos.z - s.z) + 1.2;
        window.trailer.cam = { x: s.x + Math.sin(a) * 3.5, y: 0.9, z: s.z + Math.cos(a) * 3.5, lx: s.x, ly: 0.6, lz: s.z, fov: 58 };
    }, closest('game.sniper.field.targets'));
    await rec.skip(0.3);
    await snap(rec, 'hens', 'hens-close');
    for (const [rifle, name, side] of [['pump', 'hens-shotgun', 0.5], ['double', 'hens-double', -0.6], ['skorpion', 'hens-skorpion', 0.9]]) {
        await gun(rec, { scope: 'none', rifle, mag: 'std' });
        await fpFire(rec, nearest('game.sniper.field.targets.filter((s) => s.alive)', '0.5'), 'hens', name, { n: 3, gap: 0.05, hold: rifle === 'skorpion', d: 4.5, h: 1.2, side, up: 0.1 });
        await rec.skip(1.2);
    }
}, 'egg');

// Cerdos
SCENES.pigs = field('truffle', 'day', async (rec) => {
    await rec.eval((c) => {
        const s = eval(c); s.swell = 1; window.__pig = s;
        window.trailer.cam = () => {
            const v = Math.hypot(s.vx || 0, s.vz || 0) > 0.3 ? Math.atan2(s.vx, s.vz) : window.__pigA || 0;
            window.__pigA = v;
            return { x: s.x + Math.cos(v) * 3 + Math.sin(v) * 1.5, y: 0.7, z: s.z - Math.sin(v) * 3 + Math.cos(v) * 1.5, lx: s.x, ly: 0.6, lz: s.z, fov: 60 };
        };
    }, closest('game.sniper.field.targets'));
    await rec.until(() => window.__pig.mode === 'slide', 6, false);
    await rec.skip(0.4);
    await snap(rec, 'pigs', 'pig-slide', 2, 0.3);
    await wonder(rec, 'rpg');
    await rec.eval(() => { window.trailer.cam = null; });
    const P = await rec.eval(() => {
        const T = game.sniper.field.targets.filter((t) => t.alive);
        let best = T[0], bn = 0;
        for (const a of T) { const n = T.filter((b) => Math.hypot(a.x - b.x, a.z - b.z) < 4).length; if (n > bn) { bn = n; best = a; } }
        return { x: best.x, y: 0.4, z: best.z };
    });
    await fpFire(rec, `({ x: ${P.x}, y: ${P.y}, z: ${P.z} })`, 'pigs', 'pigs-bazooka', { n: 2, gap: 0.05 });
    await rec.eval((p) => {
        const sn = game.sniper, a = Math.atan2(sn.pos.x - p.x, sn.pos.z - p.z) + 0.9;
        window.trailer.cam = { x: p.x + Math.sin(a) * 8.5, y: 2.4, z: p.z + Math.cos(a) * 8.5, lx: p.x, ly: 0.8, lz: p.z, fov: 62 };
    }, P);
    await rec.until(() => game.sniper.box.shots.length === 0, 3, false);
    await snap(rec, 'pigs', 'pigs-rocket', 4, 0.1);
    await rec.skip(2);
    await gun(rec, { scope: 'none', rifle: 'ak47', mag: 'drum' });
    await fpFire(rec, nearest('game.sniper.field.targets.filter((s) => s.alive)', '0.5'), 'pigs', 'pigs-ak47', { hold: true, n: 3, gap: 0.12 });
}, 'truffle');

// Peces
SCENES.fish = field('fish', 'golden', async (rec) => {
    await gun(rec, { scope: 'none', rifle: 'golden', mag: 'std' });
    await rec.eval(() => {
        const f = game.sniper.field, sn = game.sniper, P = f.pond, a = Math.atan2(sn.pos.x - P.x, sn.pos.z - P.z) + 1.4;
        window.trailer.cam = { x: P.x + Math.sin(a) * 7, y: 1.1, z: P.z + Math.cos(a) * 7, lx: P.x, ly: 1.6, lz: P.z, fov: 62 };
        window.__g = f.fishGrav; f.fishGrav = 0;
        f.targets.filter((s) => s.alive).slice(0, 2).forEach((s, i) => { s.jump = { x: P.x + (i - 0.5) * 2.4, y: 2.0 + i * 0.4, z: P.z, vx: 0, vy: 0, vz: 0 }; });
    });
    await rec.skip(0.3);
    await snap(rec, 'fish', 'fish-jump');
    await fpFire(rec, '(() => { const s = game.sniper.field.targets.find((s) => s.alive && s.jump); return s && { x: s.x, y: s.y, z: s.z }; })()', 'fish', 'fish-golden', { n: 3, gap: 0.05 });
    await rec.eval(() => { game.sniper.field.fishGrav = window.__g; });
}, 'fish');

// Abejas
SCENES.bees = field('honey', 'golden', async (rec) => {
    await rec.eval((c) => {
        const s = eval(c), sn = game.sniper; s.hb = [0.6, 0.8, 0.6]; window.__bee = s;
        const a = Math.atan2(sn.pos.x - s.x, sn.pos.z - s.z) + 1.2;
        window.trailer.cam = { x: s.x + Math.sin(a) * 3, y: s.y + 0.4, z: s.z + Math.cos(a) * 3, lx: s.x, ly: s.y - 0.3, lz: s.z, fov: 60 };
    }, closest('game.sniper.field.sheaves.filter((s) => s.alive)'));
    await rec.skip(0.6);
    await snap(rec, 'bees', 'bee-close');
    await wonder(rec, 'ray');
    await fpFire(rec, nearest('game.sniper.field.sheaves.filter((s) => s.alive)'), 'bees', 'bees-raygun', { hold: true, n: 3, gap: 0.15 });
}, 'honey');

// Cabras
SCENES.goats = field('pumpkin', 'golden', async (rec) => {
    await rec.eval(() => {
        const sn = game.sniper, f = sn.field, o = sn.pos.clone();
        const vis = f.targets.filter((s) => { const d = new o.constructor(s.x - o.x, s.y - o.y, s.z - o.z).normalize(); const h = f.raycast(o, d); return h.length && h[0].sheaf === s; });
        const s = vis[0] || f.targets[0];
        s.hb = [0.6, 0.6, 0.6]; window.__goat = s;
        window.trailer.cam = () => {
            const a = Math.atan2(o.x - s.x, o.z - s.z) + 1.3;
            return { x: s.x + Math.sin(a) * 5, y: Math.max(1.2, s.y + 0.8), z: s.z + Math.cos(a) * 5, lx: s.x, ly: s.y + 0.4, lz: s.z, fov: 58 };
        };
    });
    await rec.skip(0.5);
    await snap(rec, 'goats', 'goat-jump', 3, 0.35);
    await gun(rec, { scope: 'none', rifle: 'anti', mag: 'std' });
    await fpFire(rec, '(() => { const s = window.__goat; return s.alive && { x: s.x, y: s.y, z: s.z }; })()', 'goats', 'goats-anti', { n: 3, gap: 0.05 });
}, 'pumpkin');

// El rodeo
SCENES.rodeo = Object.assign(async (rec) => {
    await lateGame(rec, { tomato: 4 }, 'golden');
    await rec.eval(() => { game.sniper.field.mods.tomato.force = { course: 'hill', reverse: false }; });
    await enterField(rec, 'tomato');
    await noUI(rec);
    await gun(rec, { scope: 'none', rifle: 'revolver', mag: 'std' });
    await rec.skip(2);
    await rec.eval(() => { const R = game.sniper.field.mods.tomato; R.list.forEach((o) => { if (!o.rider) o.gone = 1; }); R.obstacle(R.R.s + 12, 'bull'); });
    await rec.until(() => game.sniper.field.mods.tomato.list.some((o) => o.alive && !o.rider && !o.friend && game.sniper.field.hittable(o)), 4, false);
    await rec.skip(0.3);
    await snap(rec, 'rodeo', 'rodeo-bull');
    await fpFire(rec, '(() => { const o = game.sniper.field.mods.tomato.list.find((o) => o.alive && !o.rider && !o.friend); return o && { x: o.x, y: o.y, z: o.z }; })()', 'rodeo', 'rodeo-magnum', { n: 3, gap: 0.05 });
    // desde fuera: el caballo con su jinete
    await rec.eval(() => {
        const sn = game.sniper;
        window.trailer.cam = () => { const p = sn.camera.position, d = new p.constructor(); sn.camera.getWorldDirection(d); return { x: p.x - d.z * 6 - d.x * 3, y: p.y + 0.5, z: p.z + d.x * 6 - d.z * 3, lx: p.x + d.x * 4, ly: p.y - 1, lz: p.z + d.z * 4, fov: 60, rifle: true }; };
    });
    await rec.skip(0.6);
    await snap(rec, 'rodeo', 'rodeo-rider', 2, 0.5);
}, { theme: 'tomato' });

// Perlas (la piscifactoría)
SCENES.pearls = field('sunflower', 'day', async (rec) => {
    await rec.skip(3);
    await rec.eval(() => {
        const sn = game.sniper, f = sn.field, s = f.targets.find((s) => s.alive) || f.targets[0];
        const a = Math.atan2(sn.pos.x - s.x, sn.pos.z - s.z) + 0.7;
        window.trailer.cam = { x: s.x + Math.sin(a) * 4, y: 2.2, z: s.z + Math.cos(a) * 4, lx: s.x, ly: 0, lz: s.z, fov: 58 };
    });
    await rec.skip(0.3);
    await snap(rec, 'pearls', 'pearls-close');
    await gun(rec, { scope: 'none', rifle: 'carbine', mag: 'std' });
    await fpFire(rec, nearest('game.sniper.field.targets.filter((s) => s.alive)'), 'pearls', 'pearls-carbine', { n: 2, gap: 0.05 });
}, 'sunflower');

// Luciérnagas (de noche)
SCENES.fireflies = field('corn', 'night', async (rec) => {
    await rec.skip(2);
    await rec.eval(() => {
        const sn = game.sniper;
        window.trailer.cam = { x: G.cx + G.mx * G.R * 0.7, y: 1.4, z: G.cz + G.mz * G.R * 0.7, lx: G.cx, ly: 1.6, lz: G.cz, fov: 62 };
    });
    await rec.skip(0.3);
    await snap(rec, 'fireflies', 'fireflies-meadow');
    await gun(rec, { scope: 'none', rifle: 'alien', mag: 'cell' });
    await fpFire(rec, nearest('game.sniper.field.sheaves.filter((s) => s.alive)'), 'fireflies', 'fireflies-alien', { n: 3, gap: 0.05 });
}, 'corn');

// Trigo: alienígenas, incendiaria y misil
SCENES.wheat = field('wheat', 'golden', async (rec) => {
    await rec.eval(() => game.sniper.ks.trigger('fire'));
    await rec.until(() => game.sniper.ks.fires.length > 0, 8, false);
    await rec.eval(() => {
        const F = game.sniper.ks.fires[0], W = game.sniper.walkers, sn = game.sniper;
        const a = Math.atan2(sn.pos.x - F.x, sn.pos.z - F.z) + 0.4;
        window.trailer.cam = { x: F.x + Math.sin(a) * 6, y: 1.3, z: F.z + Math.cos(a) * 6, lx: F.x, ly: 0.8, lz: F.z, fov: 62 };
        for (let i = 0; i < 3; i++) { const w = W.spawn(); w.x = F.x + (i - 1) * 1.6; w.z = F.z + (i % 2) * 0.8; w.beam = 0; W.place(w); }
    });
    await rec.skip(0.8);
    await snap(rec, 'wheat', 'wheat-fire-aliens', 3, 0.3);
    await gun(rec, { scope: 'none', rifle: 'famas', mag: 'ext' });
    await fpFire(rec, nearest('game.sniper.walkers.list ? game.sniper.walkers.list.filter((w) => w.alive) : game.sniper.field.sheaves.filter((s) => s.alive)', '1.0'), 'wheat', 'wheat-famas', { hold: true, n: 3, gap: 0.12 });
}, 'wheat');

// (también las usa la segunda tanda: scripts/social/central2.mjs)
export { snap, noUI, fpFire, field, gun, wonder, FCAM, camTools, closest, VALLEY };
