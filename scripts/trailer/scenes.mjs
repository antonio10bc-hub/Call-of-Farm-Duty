// Las escenas que se graban para el tráiler (v2: con el modo tráiler del juego, ?trailer, y sus
// cámaras libres). Cada una prepara el juego y graba unos segundos a 60 fps.
// rec: skip(s) avanza sin grabar, take(s) graba, until(fn, s) graba hasta que se cumpla, mark(x)
// marca el fotograma para el montaje, eval(fn, arg) ejecuta en la página.
// En la página: window.trailer.cam (cámara libre: objeto o función), .speed (cámara lenta), .shake.

// ---------- Utilidades ----------

// Partida avanzada: todo desbloqueado, los campos dados a su nivel y unas cifras creíbles
async function lateGame(rec, levels = {}, time = 'day') {
    await rec.eval(([levels, time]) => {
        document.querySelector('#btn-unlock-all').click();
        const S = game.state;
        for (const [id, lv] of Object.entries(levels)) {
            for (const k of Object.keys(S.items)) S.items[k] = 1e6;
            for (let i = S.fields[id].level; i < lv; i++) game.upgradeField(id);
        }
        for (const k of Object.keys(S.items)) if (S.items[k] > 1e5) S.items[k] = 120 + Math.floor(Math.random() * 300);
        game.select(null);
        game.updateCounts();
        game.dayNight.force = time;
    }, [levels, time]);
}

// Entra al campo de tiro de un cultivo y espera a que esté todo plantado (sin ovnis ni alienígenas
// por su cuenta: los que salen, los pone cada escena)
async function enterField(rec, id) {
    await rec.eval((id) => game.harvest(id), id);
    await rec.until(() => game.mode === 'snipe' && game.sniper.field.targets.every((s) => s.landed || s.lap), 60, false);
    await rec.eval(() => { const sn = game.sniper; sn.flyers.next = Infinity; sn.walkers.reset(); sn.walkers.next = Infinity; sn.flyers.reset(); });
    await rec.skip(0.5);
}

// Apunta con la mira (la del juego) a lo que devuelva `where` y dispara. Con la cámara libre
// puesta, se ve el tiro desde ella.
async function aimShoot(rec, where, { settle = 0.1, record = true } = {}) {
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

// Lo que haya vivo más cerca de donde mira la cámara del juego
const nearest = (list, y = 'o.y') => `(() => {
    const S = game.sniper, c = S.camera.position, d = new c.constructor(); S.camera.getWorldDirection(d);
    let best = null, bs = -2;
    for (const o of ${list}) {
        const v = new c.constructor(o.x - c.x, ${y} - c.y, o.z - c.z).normalize(), k = v.dot(d);
        if (k > bs) { bs = k; best = o; }
    }
    return best && { x: best.x, y: ${y.replace(/\bo\./g, 'best.')}, z: best.z };
})()`;

// En la página: utilidades de cámara (u: del centro del campo hacia la torre; p: su perpendicular)
const GEO = () => {
    const sn = game.sniper, f = sn.field, dx = sn.pos.x - f.cx, dz = sn.pos.z - f.cz, d = Math.hypot(dx, dz) || 1;
    window.G = { cx: f.cx, cz: f.cz, R: f.radius, ux: dx / d, uz: dz / d, px: -dz / d, pz: dx / d };
    // m: hacia la mitad de un lado (las torres están en las esquinas: así no salen en cuadro)
    const mx = (G.ux + G.px) / Math.SQRT2, mz = (G.uz + G.pz) / Math.SQRT2;
    Object.assign(G, { mx, mz, nx: -mz, nz: mx });
};

// ---------- Escenas ----------
export const SCENES = {};

// GANCHO (B): una vaca masticando, tranquila, mirando a cámara... y detrás, el bombardero
SCENES.cowbomb = Object.assign(async (rec) => {
    await lateGame(rec, { milk: 4 }, 'day');
    await enterField(rec, 'milk');
    await rec.eval(GEO);
    await rec.eval(() => {
        const f = game.sniper.field, s = f.targets[0];
        // las vacas, sin la ubre gigante y al paso (una granja tranquila)
        for (const t of f.targets) { t.swell = 0; t.rate = 0; t.pace = 0.5; t.speed = Math.min(t.speed, 0.5); }
        // la protagonista, cerca del borde, quieta y mirando a cámara
        s.cx = G.cx + G.mx * G.R * 0.25; s.cz = G.cz + G.mz * G.R * 0.25;
        const cam = { x: s.cx + G.mx * 3.2 + G.nx * 0.7, y: 1.05, z: s.cz + G.mz * 3.2 + G.nz * 0.7 };
        // (de tres cuartos: se ve que es una vaca)
        const ry = Math.atan2(cam.x - s.cx, cam.z - s.cz) + 0.75;
        s.pace = s.speed = 0; s.goal = { x: s.cx + Math.sin(ry) * 50, z: s.cz + Math.cos(ry) * 50 }; s.ry = ry;
        // (que no se le acerque ninguna otra)
        for (const t of f.targets.slice(1)) if (Math.hypot(t.cx - s.cx, t.cz - s.cz) < 5) { t.cx -= G.mx * 6; t.cz -= G.mz * 6; t.goal = null; }
        window.trailer.cam = { ...cam, lx: s.cx - G.nx * 0.4, ly: 1.7, lz: s.cz - G.nz * 0.4, fov: 72 };
        window.__cow = s;
    });
    await rec.skip(1);
    await rec.take(2.2);
    rec.mark('bomber');
    // el bombardero cruza por detrás, de lado a lado
    await rec.eval(() => { game.sniper.ks.callBomber({ x: G.nx, z: G.nz }); const p = game.sniper.ks.plane; p.dist = p.len / 2 - G.R - 22; });
    await rec.until(() => !game.sniper.ks.plane && !game.sniper.ks.bombs.length, 10);
    await rec.take(0.8);
}, { theme: 'farm' });

// Cosechar a tiros: la mira sobre el trigo, disparos con colaterales
SCENES.wheat = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 4 }, 'golden');
    await enterField(rec, 'wheat');
    const SHEAF = nearest('game.sniper.field.sheaves.filter((s) => s.alive)', '0.9');
    for (let i = 0; i < 3; i++) await aimShoot(rec, SHEAF, { settle: 0.08 });
    await rec.take(0.6);
}, { theme: 'wheat' });

// La granja desde un dron: pasada baja por el recinto del granero
SCENES.drone = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 5, tomato: 4, milk: 4, wool: 4, egg: 3, truffle: 3, fish: 3, honey: 3, pumpkin: 3, sunflower: 3 }, 'golden');
    await rec.skip(2);
    await rec.eval(async () => {
        const { toWorld } = await import('/src/content/farm.js'), { groundAt } = await import('/src/world/valley.js');
        const at = (x, z, up) => { const w = toWorld(x, z); return { x: w.x, y: groundAt(w.x, w.z) + up, z: w.z }; };
        const A = at(-14, 38, 11), B = at(26, -4, 8), L0 = at(12, 16, 0), L1 = at(20, 12, 0), t0 = performance.now(), T = 3500;
        window.trailer.cam = () => {
            const k = Math.min(1, (performance.now() - t0) / T), e = k * k * (3 - 2 * k), m = (a, b) => a + (b - a) * e;
            return { x: m(A.x, B.x), y: m(A.y, B.y), z: m(A.z, B.z), lx: m(L0.x, L1.x), ly: m(L0.y, L1.y), lz: m(L0.z, L1.z), fov: 62 };
        };
    });
    await rec.take(3.5);
}, { theme: 'farm' });

// Vacas: una bota sobre su ubre gigante (de cerca)... y luego, un tiro a la ubre
SCENES.cows = Object.assign(async (rec) => {
    await lateGame(rec, { milk: 4 }, 'day');
    await enterField(rec, 'milk');
    await rec.eval(GEO);
    await rec.eval(() => {
        const f = game.sniper.field, sn = game.sniper;
        for (const t of f.targets) t.swell = 0.7 + Math.random() * 0.3;
        // la más cercana a la torre, con la ubre llena
        const s = f.targets.slice().sort((a, b) => Math.hypot(a.cx - sn.pos.x, a.cz - sn.pos.z) - Math.hypot(b.cx - sn.pos.x, b.cz - sn.pos.z))[0];
        s.swell = 1; s.rate = 0; window.__cow = s;
        window.trailer.cam = () => {
            const sin = Math.sin(s.ry), cos = Math.cos(s.ry);
            // de lado y algo por delante, a la altura de la vaca
            return { x: s.cx + cos * 9 + sin * 3, y: 3.4, z: s.cz - sin * 9 + cos * 3, lx: s.cx, ly: 2.0, lz: s.cz, fov: 58 };
        };
    });
    await rec.skip(1);
    await rec.take(2.2);
    rec.mark('scope');
    await rec.eval(() => { window.trailer.cam = null; const s = window.__cow; s.pace = s.speed = 0; s.goal = { x: s.cx, z: s.cz }; });
    await aimShoot(rec, '(() => { const s = window.__cow; return s.alive && { x: s.x, y: s.y, z: s.z }; })()', { settle: 0.08 });
    await rec.take(1);
}, { theme: 'milk' });

// Tiro al plato... con huevos
SCENES.eggs = Object.assign(async (rec) => {
    await lateGame(rec, { egg: 4 }, 'day');
    await enterField(rec, 'egg');
    for (let i = 0; i < 2; i++) {
        await rec.eval(() => { const f = game.sniper.field, s = f.targets.find((s) => s.alive && !s.egg); f.toss(s); window.__egg = s; });
        await rec.until(() => { const s = window.__egg; return !s.egg || s.egg.vy <= 0.5; }, 3);
        await rec.eval(() => { const f = game.sniper.field, s = window.__egg; if (s.egg) { window.__g = f.eggGrav; f.eggGrav = 0; Object.assign(s.egg, { vx: 0, vy: 0, vz: 0 }); } });
        await aimShoot(rec, '(() => { const s = window.__egg; return s && s.alive && { x: s.x, y: s.y, z: s.z }; })()', { settle: 0.05 });
        await rec.eval(() => { game.sniper.field.eggGrav = window.__g; });
        await rec.take(0.7);
    }
}, { theme: 'egg' });

// El rodeo: a caballo, tumbando dianas
SCENES.rodeo = Object.assign(async (rec) => {
    await lateGame(rec, { tomato: 4 }, 'golden');
    await rec.eval(() => { game.sniper.field.mods.tomato.force = { course: 'hill', reverse: false }; });
    await enterField(rec, 'tomato');
    await rec.skip(1.5);
    await rec.take(1);
    for (let i = 0; i < 2; i++) {
        await rec.eval(() => { const R = game.sniper.field.mods.tomato; R.list.forEach((o) => { if (!o.rider) o.gone = 1; }); R.obstacle(R.R.s + 14, 'bull'); });
        await rec.until(() => game.sniper.field.mods.tomato.list.some((o) => o.alive && !o.rider && !o.friend && game.sniper.field.hittable(o)), 3);
        await aimShoot(rec, '(() => { const o = game.sniper.field.mods.tomato.list.find((o) => o.alive && !o.rider && !o.friend); return o && { x: o.x, y: o.y, z: o.z }; })()', { settle: 0.03 });
        await rec.take(0.7);
    }
}, { theme: 'tomato' });

// Cerdos: uno se tira de barriga por el barro con su trufa... y un tiro se la lleva
SCENES.pigs = Object.assign(async (rec) => {
    await lateGame(rec, { truffle: 4 }, 'day');
    await enterField(rec, 'truffle');
    await rec.eval(() => {
        const f = game.sniper.field, sn = game.sniper;
        const s = f.targets.slice().sort((a, b) => Math.hypot(a.x - sn.pos.x, a.z - sn.pos.z) - Math.hypot(b.x - sn.pos.x, b.z - sn.pos.z))[0];
        s.swell = 1; window.__pig = s;
        window.trailer.cam = () => {
            const v = Math.hypot(s.vx || 0, s.vz || 0) > 0.3 ? Math.atan2(s.vx, s.vz) : window.__pigA || 0;
            window.__pigA = v;
            return { x: s.x + Math.cos(v) * 3 + Math.sin(v) * 1.5, y: 0.7, z: s.z - Math.sin(v) * 3 + Math.cos(v) * 1.5, lx: s.x, ly: 0.6, lz: s.z, fov: 60 };
        };
    });
    await rec.until(() => window.__pig.mode === 'slide', 6, false);
    await rec.take(1.6);
    await rec.eval(() => { const s = window.__pig; s.vx = s.vz = 0; s.mode = 'run'; s.t = 999; s.top = 0; });
    await aimShoot(rec, '(() => { const s = window.__pig; return s.alive && { x: s.x, y: s.y, z: s.z }; })()', { settle: 0.05 });
    await rec.take(0.9);
}, { theme: 'truffle' });

// Un alienígena entre el trigo, a ras de suelo... y el tiro desde la torre
SCENES.alien = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 4 }, 'golden');
    await enterField(rec, 'wheat');
    await rec.eval(GEO);
    await rec.eval(() => {
        // entra por el lado de la torre (más cerca: se le ve bien)
        const w = game.sniper.walkers.spawn(Math.atan2(G.ux, G.uz) + 0.5);
        w.speed *= 0.8;
        window.__w = w;
    });
    await rec.skip(1.2);
    await rec.eval(() => {
        const w = window.__w;
        window.trailer.cam = () => {
            const a = Math.atan2(G.cx - w.x, G.cz - w.z) + 0.35;
            return { x: w.x + Math.sin(a) * 3.6, y: 0.8, z: w.z + Math.cos(a) * 3.6, lx: w.x, ly: 1.1, lz: w.z, fov: 60 };
        };
    });
    await rec.take(1.4);
    await aimShoot(rec, '(() => { const w = window.__w; return w.alive && { x: w.x, y: 1.15, z: w.z }; })()', { settle: 0.05 });
    await rec.take(1.2);
}, { theme: 'wheat' });

// El ovni se lleva una vaca con su rayo... y se le derriba
SCENES.ufocow = Object.assign(async (rec) => {
    await lateGame(rec, { milk: 4 }, 'golden');
    await enterField(rec, 'milk');
    await rec.eval(GEO);
    await rec.eval(() => { for (const t of game.sniper.field.targets) { t.swell = 0; t.rate = 0; } const fl = game.sniper.flyers.spawn(true); fl.dist = fl.len / 2 - 1; window.__fl = fl; });
    await rec.until(() => window.__fl.mode === 'beam', 15, false);
    await rec.eval(() => {
        const fl = window.__fl, s = fl.spot, d = 9;
        const v = fl.model.root.getWorldPosition(game.sniper.camera.position.clone());
        window.trailer.cam = { x: s.x + G.ux * d + G.px * 2, y: 0.5, z: s.z + G.uz * d + G.pz * 2, lx: s.x, ly: v.y * 0.55, lz: s.z, fov: 66 };
    });
    await rec.take(1.6);
    await aimShoot(rec, '(() => { const f = window.__fl; if (!f || f.falling) return null; const p = f.model.root.getWorldPosition(game.sniper.camera.position.clone()); return { x: p.x, y: p.y + 0.3, z: p.z }; })()', { settle: 0.05 });
    await rec.take(1.8);
}, { theme: 'milk' });

// Las islas: pasadas de dron por cada bioma (el volcán más largo)
SCENES.islands = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 4 }, 'day');
    await rec.eval(() => { document.querySelector('#dbg-ducks-open').click(); game.state.ducks.wilds = true; game.showWilds(true); });
    await rec.skip(4);
    for (const [id, sec] of [['volcano', 2.2], ['glacier', 1], ['coast', 1], ['desert', 1], ['jungle', 1], ['shrooms', 1]]) {
        await rec.eval(async ([id, sec]) => {
            const { WILD_BIOMES } = await import('/src/world/Wilds.js'), { FARM } = await import('/src/content/farm.js');
            const I = WILD_BIOMES.find((b) => b.id === id), [x, z] = FARM.valley.toXZ(I.at[0], I.at[1]), t0 = performance.now();
            const a0 = { volcano: 2.2, glacier: 0.6, coast: 3.6, desert: 4.4, jungle: 1.5, shrooms: 5.5 }[id];
            window.trailer.cam = () => {
                const k = (performance.now() - t0) / (sec * 1000), a = a0 + k * 0.35, r = I.R * 1.25;
                return { x: x + Math.sin(a) * r, y: I.E + I.R * 0.42 - k * 4, z: z + Math.cos(a) * r, lx: x, ly: I.E + 2, lz: z, fov: 58 };
            };
        }, [id, sec]);
        rec.mark(id);
        await rec.take(sec);
    }
}, { theme: 'farm' });

// Granada de fragmentación y de racimo: vista lateral, baja, del campo de trigo
SCENES.frag = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 4 }, 'day');
    await enterField(rec, 'wheat');
    await rec.eval(GEO);
    await rec.eval(() => {
        window.trailer.cam = { x: G.cx + G.mx * G.R * 0.6 + G.nx * 2, y: 2.6, z: G.cz + G.mz * G.R * 0.6 + G.nz * 2, lx: G.cx - G.mx * 2, ly: 0.6, lz: G.cz - G.mz * 2, fov: 66 };
        game.sniper.ks.trigger('frag');
    });
    rec.mark('throw');
    await rec.take(1);
    await rec.eval(() => game.sniper.ks.trigger('cluster'));
    await rec.take(2.6);
}, { theme: 'range' });

// Misil Predator: cámara que lo persigue desde arriba hasta que revienta
SCENES.missile = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 4 }, 'day');
    await enterField(rec, 'wheat');
    await rec.eval(() => { const W = game.sniper.walkers; for (let i = 0; i < 3; i++) W.spawn(); });
    await rec.skip(1);
    await rec.eval(() => {
        game.sniper.addAlien(3);
        let last = null;
        window.trailer.cam = () => {
            const p = game.sniper.ks.predator;
            if (p) last = { x: p.x + 7, y: p.y + 9, z: p.z + 7, lx: p.x, ly: Math.max(0, p.y - 6), lz: p.z, fov: 60 };
            else if (last && !last.held) last = { ...last, y: Math.max(8, last.ly + 9), ly: 0, held: true };
            return last;
        };
    });
    await rec.take(0.8);
    await rec.page.keyboard.press(' ');
    await rec.until(() => !game.sniper.ks.predator, 8);
    rec.mark('impact');
    await rec.take(1.5);
}, { theme: 'range' });

// Granadas de racimo sobre el prado de las vacas, a ras de suelo
SCENES.clustercows = Object.assign(async (rec) => {
    await lateGame(rec, { milk: 4 }, 'golden');
    await enterField(rec, 'milk');
    await rec.eval(GEO);
    await rec.eval(() => {
        for (const t of game.sniper.field.targets) t.swell = Math.random() * 0.3;
        game.sniper.ks.trigger('cluster');
        // cerca de donde va a caer, del lado de la torre
        const g = game.sniper.ks.grenades[0], sn = game.sniper, a = Math.atan2(sn.pos.x - g.x, sn.pos.z - g.z) + 0.5;
        window.trailer.cam = { x: g.x + Math.sin(a) * 8, y: 1.4, z: g.z + Math.cos(a) * 8, lx: g.x, ly: 1.6, lz: g.z, fov: 64 };
    });
    await rec.take(3.2);
}, { theme: 'range' });

// Incendiaria: alienígenas que cruzan el fuego (a ras de suelo)
SCENES.fire = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 4 }, 'golden');
    await enterField(rec, 'wheat');
    await rec.eval(() => game.sniper.ks.trigger('fire'));
    await rec.until(() => game.sniper.ks.fires.length > 0, 8, false);
    await rec.eval(() => {
        const F = game.sniper.ks.fires[0], W = game.sniper.walkers, sn = game.sniper;
        // a ras de suelo, del lado de la torre (sin vallas delante)
        const a = Math.atan2(sn.pos.x - F.x, sn.pos.z - F.z) + 0.4;
        window.trailer.cam = { x: F.x + Math.sin(a) * 6, y: 1.3, z: F.z + Math.cos(a) * 6, lx: F.x, ly: 0.8, lz: F.z, fov: 62 };
        // tres que pasan justo por el fuego
        for (let i = 0; i < 3; i++) { const w = W.spawn(); w.x = F.x + (i - 1) * 1.6; w.z = F.z + (i % 2) * 0.8; w.beam = 0; W.place(w); }
    });
    await rec.take(2.4);
}, { theme: 'range' });

// La nuclear, sobre el prado de las vacas: un plano por cada número de la cuenta atrás y la
// explosión a cámara lenta
SCENES.nuke = Object.assign(async (rec) => {
    await lateGame(rec, { milk: 4 }, 'golden');
    await enterField(rec, 'milk');
    await rec.eval(GEO);
    await rec.eval(() => {
        const W = game.sniper.walkers;
        for (let i = 0; i < 3; i++) W.spawn();
        game.sniper.flyers.spawn(false);
        const f = game.sniper.field;
        for (const t of f.targets) t.swell = Math.random() * 0.5;
        // dos vacas para los planos de «mira arriba»
        const c1 = f.targets[0], c2 = f.targets[1];
        c1.cx = G.cx + G.ux * G.R * 0.6; c1.cz = G.cz + G.uz * G.R * 0.6;
        c2.cx = G.cx - G.px * G.R * 0.5; c2.cz = G.cz - G.pz * G.R * 0.5;
        for (const c of [c1, c2]) { c.pace = c.speed = 0; c.goal = { x: c.cx, z: c.cz }; c.swell = 0; c.rate = 0; }
        window.__c1 = c1; window.__c2 = c2;
    });
    await rec.skip(0.5);
    await rec.eval(() => {
        game.sniper.aliens = 9; game.sniper.addAlien(1);
        window.trailer.cam = () => {
            const n = game.sniper.ks.nuke;
            if (!n || n.boom >= 0) return window.__boomCam || null;
            const b = n.bomb.position, sec = Math.ceil(n.t), c1 = window.__c1, c2 = window.__c2;
            if (window.__boomCam) return window.__boomCam;
            if (sec >= 5) return null; // en primera persona: la vista sigue a la bomba
            if (sec === 4) return { x: c1.cx + G.ux * 2.6 + G.px * 0.8, y: 0.35, z: c1.cz + G.uz * 2.6 + G.pz * 0.8, lx: G.cx, ly: b.y * 0.45, lz: G.cz, fov: 70 };
            if (sec === 3) return { x: G.cx + G.ux * G.R * 1.7 + G.px * 6, y: 24, z: G.cz + G.uz * G.R * 1.7 + G.pz * 6, lx: G.cx, ly: b.y * 0.5, lz: G.cz, fov: 62 };
            if (sec === 2) return { x: b.x + 5, y: b.y + 3, z: b.z + 5, lx: b.x, ly: b.y - 8, lz: b.z, fov: 60 };
            return { x: c2.cx + G.px * 2.4 - G.ux * 0.8, y: 0.35, z: c2.cz + G.pz * 2.4 - G.uz * 0.8, lx: G.cx, ly: b.y * 0.6, lz: G.cz, fov: 70 };
        };
    });
    rec.mark('n5');
    let last = 5;
    for (let i = 0; i < rec.fps * 8; i++) {
        const st = await rec.eval(() => {
            const n = game.sniper.ks.nuke;
            if (!n) return -1;
            if (n.boom >= 0) return 0;
            // justo antes del estallido: la cámara de la explosión, lejos y baja, y cámara lenta
            if (n.t < 0.04 && !window.__boomCam) {
                window.__boomCam = { x: G.cx + G.ux * G.R * 2.4 + G.px * 10, y: 4, z: G.cz + G.uz * G.R * 2.4 + G.pz * 10, lx: G.cx, ly: 9, lz: G.cz, fov: 72 };
                window.trailer.speed = 0.35;
            }
            return Math.ceil(n.t);
        });
        if (st !== last) { if (st > 0) rec.mark(`n${st}`); last = st; }
        if (st <= 0) break;
        await rec.take(1 / rec.fps);
    }
    rec.mark('boom');
    await rec.eval(() => { window.trailer.shake = 1.2; });
    await rec.take(3);
    await rec.eval(() => { window.trailer.speed = 1; });
    await rec.until(() => game.mode === 'farm', 12);
    await rec.eval(() => { window.trailer.cam = null; window.__boomCam = null; });
    rec.mark('farm');
    await rec.take(2);
}, { theme: 'range' });
