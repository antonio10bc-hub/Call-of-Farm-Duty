// El final secreto: con el pueblo al 100 %, al cerrar el menú de los mercaderes los patos del lago
// se van volando a la margen este con una bomba, la sueltan y, tras la seta, queda un prado limpio
// con su interrogación. Dentro (el ente brillante baja del cielo) se caza un pato con el lazo, se
// aprende a volar a la fuerza y un aro de salida, cruzado por el lado bueno, empieza un circuito.
const { test, expect, watchErrors, frames } = require('./helpers');

// Pone al jinete justo detrás de un aro (centro c, normal n), mirando a través de él
const aim = (page, c, n, back = 2) => page.evaluate(([c, n, back]) => {
    const r = game.ride;
    Object.assign(r, { x: c.x - n.x * back, y: c.y - 0.6 - n.y * back, z: c.z - n.z * back, air: true, spd: 13, yaw: Math.atan2(-n.x, -n.z), pitch: Math.asin(Math.max(-1, Math.min(1, n.y))) });
    r.prev.set(r.x, r.y + 0.6, r.z);
}, [c, n, back]);

test('patos: bomba y prado, lazo, aprender a volar y circuito de aros', { tag: '@smoke' }, async ({ page }) => {
    const errors = watchErrors(page);
    const tap = (sel) => page.evaluate((sel) => document.querySelector(sel).click(), sel); // (como las demás pruebas: el clic, por JS)
    await page.goto('/?test');
    await expect.poll(() => page.evaluate(() => window.game && game.farm.introT > 2.6), { timeout: 60_000 }).toBe(true);
    // Sin el pueblo completo, cerrar el mercado no hace nada
    await page.evaluate(() => game.maybeDuckSecret());
    expect(await page.evaluate(() => !!game.duckCine)).toBe(false);
    // Pueblo al 100 %: abrir y cerrar el menú de los mercaderes lanza la cinemática (con su bomba y su seta)
    await page.evaluate(() => { game.state.village = [...game.allDecor]; game.openMerchant(); });
    await tap('#merchant-close');
    expect(await page.evaluate(() => !!game.duckCine && document.body.classList.contains('cine'))).toBe(true);
    await expect.poll(() => page.evaluate(() => !!game.pond.bomb), { timeout: 20_000, intervals: [50] }).toBe(true);
    await expect.poll(() => page.evaluate(() => !!game.pond.cloud), { timeout: 20_000, intervals: [50] }).toBe(true);
    await expect.poll(() => page.evaluate(() => game.state.ducks.open), { timeout: 30_000 }).toBe(true);
    // Y sin soltar la cinemática, la revelación de las Tierras Salvajes: sin interfaz, las islas
    // suben del mar de nubes; al acabar, abiertas (y guardado) y de vuelta al prado
    expect(await page.evaluate(() => [!!game.wildsCine, document.body.classList.contains('wilds-cine'), game.wilds.root.visible])).toEqual([true, true, true]);
    await page.evaluate(() => { game.cineSpeed = 8; });
    await expect.poll(() => page.evaluate(() => game.state.ducks.wilds), { timeout: 30_000 }).toBe(true);
    await page.evaluate(() => { game.cineSpeed = 1; });
    expect(await page.evaluate(() => [document.body.classList.contains('cine'), game.wilds.revealed, game.wilds.isles.every((g) => g.visible && g.position.y === 0), game.pond.flock.length, !!game.pond.meadow, game.pond.ducks.length > 0])).toEqual([false, true, true, 6, true, true]);
    // Cada rareza, con su tope a la vez
    expect(await page.evaluate(() => [0, 1, 2, 3].every((t) => game.pond.ducks.filter((d) => d.def.tier === t).length <= [10, 3, 1, 1][t]))).toBe(true);
    // (el prado: el lago, la caseta (de la que se asoman) y sus escondites; cada pato sale en uno del
    // prado, que es de todos, o de su bioma)
    expect(await page.evaluate(() => [game.pond.spots.some((s) => s.o.lake), game.pond.spots.some((s) => s.o.hut), game.pond.ducks.every((d) => !d.spot || d.spot.b == null || d.spot.b === d.def.biome)])).toEqual([true, true, true]);
    await expect(page.locator('#sign-land-se')).toHaveClass(/secret/);

    // Dentro: el ente baja del cielo y la cámara acaba en sus ojos (a pie, con el lazo)
    await page.evaluate(() => game.enterDucks());
    expect(await page.evaluate(() => !!game.entryCine)).toBe(true);
    await expect.poll(() => page.evaluate(() => game.ride.mode)).toBe('lasso');
    expect(await page.evaluate(() => [document.body.classList.contains('ducking'), document.body.classList.contains('cine')])).toEqual([true, false]);
    // Un lazo con un pato justo delante (se le saca del escondite y se le pone donde va la lazada)
    await expect.poll(() => page.evaluate(() => {
        const r = game.ride, w = game.pond.ducks.find((d) => !d.pull);
        if (!r.lasso && !Object.keys(game.state.ducks.caught).length) { r.pitch = -0.1; r.throw(game.rig.camera); }
        else if (r.lasso && !r.lasso.hit && w) {
            if (w.spot) { w.spot.n--; w.spot = null; }
            Object.assign(w, { state: 'out', x: r.lasso.p.x, tx: r.lasso.p.x, z: r.lasso.p.z, tz: r.lasso.p.z, flee: 0 });
        }
        return Object.keys(game.state.ducks.caught).length;
    }), { timeout: 20_000, intervals: [50] }).toBe(1);
    // El primero obliga a volar: se monta solo y no se puede bajar ni salir hasta aterrizar
    await expect.poll(() => page.evaluate(() => [game.ride.mode, game.tut && game.tut.step])).toEqual(['ride', 'takeoff']);
    await tap('#duck-exit');
    expect(await page.evaluate(() => game.ride.mode)).toBe('ride');
    await page.keyboard.down(' ');
    await expect.poll(() => page.evaluate(() => game.ride.air)).toBe(true);
    await page.keyboard.up(' ');
    await expect.poll(() => page.evaluate(() => game.tut && game.tut.step)).toBe('land');
    await page.keyboard.down('Shift');
    await expect.poll(() => page.evaluate(() => [game.tut, game.state.ducks.flown, game.ride.air]), { timeout: 20_000 }).toEqual([null, true, false]);
    await page.keyboard.up('Shift');

    // Los aros de salida: al revés no empieza nada; por el lado bueno empieza y apaga los demás
    const start = await page.evaluate(() => { const a = game.pond.starts[0].at; return { c: { x: a.x, y: a.y, z: a.z }, n: { x: a.n.x, y: a.n.y, z: a.n.z } }; });
    await aim(page, start.c, { x: -start.n.x, y: -start.n.y, z: -start.n.z });
    await frames(page, 10);
    expect(await page.evaluate(() => game.ride.run)).toBe(null);
    await aim(page, start.c, start.n);
    await expect.poll(() => page.evaluate(() => game.ride.run && game.ride.run.i)).toBe(0);
    expect(await page.evaluate(() => game.pond.starts.filter((s) => s.g.visible).length)).toBe(0);
    // Cada aro, en orden, hasta la meta (y su tiempo en el registro)
    const rings = await page.evaluate(() => game.pond.active.meshes.map((m, k) => ({ c: game.pond.active.rings[k], n: { x: m.userData.n.x, y: m.userData.n.y, z: m.userData.n.z } })));
    for (let k = 0; k < rings.length; k++) {
        await aim(page, rings[k].c, rings[k].n);
        await expect.poll(() => page.evaluate((k) => !game.ride.run || game.ride.run.k > k, k)).toBe(true);
    }
    await expect.poll(() => page.evaluate(() => game.state.ducks.tries.c0)).toBe(1);
    // (y, acabado el primero, se abre el segundo: vuelven sus dos aros de salida)
    const shown = () => page.evaluate(() => game.pond.starts.filter((s) => s.g.visible).map((s) => s.c.i));
    expect(await page.evaluate(() => game.state.ducks.best.c0 > 0)).toBe(true);
    expect(await shown()).toEqual([0, 1]);
    // Mucho rato sin pasar un aro: se cancela y vuelven los de salida
    await page.evaluate(() => { game.ride.startRun(1); game.ride.run.idle = 99; });
    await expect.poll(() => page.evaluate(() => game.ride.run)).toBe(null);
    expect(await shown()).toEqual([0, 1]);
    // El registro de los circuitos
    await page.keyboard.press('t');
    await expect(page.locator('#duck-times .duck-time')).toHaveCount(14); // (10 por el valle y 4 entre las islas)
    await tap('#duck-times-close');
    // La colección: los 104, uno atrapado
    await page.keyboard.press('e');
    await expect(page.locator('#dex-list .dex-row')).toHaveCount(104);
    await expect(page.locator('#dex-tiers')).toHaveText(/\/48.*\/32.*\/16.*\/8$/); // (menos cuanto más rara: 6, 4, 2 y 1 por bioma)
    await tap('#duck-book-close');
    // Bajarse (vuelve al prado) y salir al mapa
    await tap('#duck-exit');
    expect(await page.evaluate(() => game.ride.mode)).toBe('lasso');
    await tap('#duck-exit');
    expect(await page.evaluate(() => [game.ride.mode, document.body.classList.contains('ducking')])).toEqual([null, false]);
    // Se guarda: al volver a cargar, el prado sigue limpio y abierto con su interrogación
    await page.reload();
    await expect.poll(() => page.evaluate(() => window.game && game.farm.introT > 2.6), { timeout: 60_000 }).toBe(true);
    expect(await page.evaluate(() => [game.state.ducks.open, game.state.ducks.flown, game.pond.open, !!game.pond.meadow, Object.keys(game.state.ducks.caught).length])).toEqual([true, true, true, true, 1]);
    await frames(page, 2);
    await expect(page.locator('#sign-land-se')).toHaveClass(/secret/);
    expect(errors).toEqual([]);
});

test('patos (DEBUG): empezar de 0 deja la zona abandonada y la cinemática se ve otra vez', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    const tap = (sel) => page.evaluate((sel) => document.querySelector(sel).click(), sel);
    await page.goto('/?test');
    await expect.poll(() => page.evaluate(() => window.game && game.farm.introT > 2.6), { timeout: 60_000 }).toBe(true);
    // Abierto sin cinemática, con algo de progreso
    await tap('#dbg-ducks-open');
    await page.evaluate(() => { game.state.ducks.caught.d3 = 2; game.state.ducks.best.c0 = 30; game.state.ducks.flown = true; });
    expect(await page.evaluate(() => [game.state.ducks.open, !!game.pond.meadow, !!game.farm.lush])).toEqual([true, true, true]);
    // Las Tierras Salvajes: abiertas con el prado (ABRIR YA: sin cinemática), las 8 islas flotantes
    // alrededor del valle (sin tocarlo), con sus cascadas y sus escondites
    expect(await page.evaluate(async () => {
        const W = await import('/src/world/Wilds.js'), V = await import('/src/world/valley.js');
        const D = W.wildsData(), seen = new Set(D.isl.filter((b) => b >= 0));
        const [bx, bz] = V.toXZ(100, 100); // (en medio del valle: no es de ninguna isla)
        const spots = game.wilds.props.spots;
        return [game.wilds.root.visible, game.wilds.count > 1000, seen.size, W.wildGround(bx, bz), game.wilds.falls.length > 0, new Set(spots.map((s) => s.b)).size, spots.filter((s) => s.kind === 'cave').length];
    })).toEqual([true, true, 8, null, true, 8, 6]); // (cuevas: la de hielo, la pirámide, el barco, la cabaña, el templo y la seta gigante)
    // (todo flota: el mar de nubes, abajo; sin la orla de nubes del valle, que tiene su panza y su acantilado)
    expect(await page.evaluate(async () => { const W = await import('/src/world/Wilds.js'); return [game.farm.sea.position.y === W.SEA_Y, game.farm.edgeClouds.every((m) => !m.visible), !!game.wilds.valley]; })).toEqual([true, true, true]);
    // (DEBUG: se ocultan y se vuelven a ver)
    await tap('#dbg-wilds');
    expect(await page.evaluate(() => [game.wilds.root.visible, game.state.ducks.wilds, game.farm.sea.position.y, game.farm.edgeClouds.every((m) => m.visible)])).toEqual([false, true, -0.31, true]);
    await tap('#dbg-wilds');
    expect(await page.evaluate(() => game.wilds.root.visible)).toBe(true);
    // Empezar de 0: la zona, otra vez abandonada (con su candado) y los patos, en el lago
    await tap('#dbg-ducks-reset');
    expect(await page.evaluate(() => [game.state.ducks.open, game.state.ducks.flown, Object.keys(game.state.ducks.caught).length, Object.keys(game.state.ducks.best).length, !!game.pond.meadow, !!game.farm.lush, game.pond.flock.length, game.farm.life.ducks.some((d) => d.gone), game.farm.landPosts.se.root.visible])).toEqual([false, false, 0, 0, false, false, 0, false, true]);
    await expect(page.locator('#sign-land-se')).toHaveClass(/locked/);
    // Verla desde 0: el pueblo, completo; la cinemática entera y el prado, abierto otra vez
    await tap('#dbg-ducks-cine');
    expect(await page.evaluate(() => !!game.duckCine)).toBe(true);
    await expect.poll(() => page.evaluate(() => game.state.ducks.open), { timeout: 30_000 }).toBe(true);
    expect(await page.evaluate(() => [game.pond.flock.length, !!game.pond.meadow])).toEqual([6, true]);
    await expect(page.locator('#sign-land-se')).toHaveClass(/secret/);
    expect(errors).toEqual([]);
});

// Con el prado ya abierto (DEBUG) y sabiendo volar: entra y queda a pie con el lazo
async function inMeadow(page) {
    await page.goto('/?test');
    await expect.poll(() => page.evaluate(() => window.game && game.farm.introT > 2.6), { timeout: 60_000 }).toBe(true);
    await page.evaluate(() => { document.querySelector('#dbg-ducks-open').click(); game.state.ducks.flown = true; game.cineSpeed = 20; });
    await page.evaluate(() => game.enterDucks());
    await expect.poll(() => page.evaluate(() => game.ride.mode)).toBe('lasso');
}

test('patos: cada pato vuela distinto, lazos según la rareza, suerte garantizada, aviso de los raros y estanque de exhibición', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    const tap = (sel) => page.evaluate((sel) => document.querySelector(sel).click(), sel);
    await inMeadow(page);
    // Dentro de una misma rareza, cada especie y tamaño vuela distinto
    expect(await page.evaluate(() => {
        const r = game.DUCKS.filter((d) => d.tier === 0);
        return [new Set(r.map((d) => d.speed)).size > 5, new Set(r.map((d) => d.turn)).size > 5, r.some((d) => d.climb !== r[0].climb)];
    })).toEqual([true, true, true]);
    // (el prado sin patos ni nuevos que salgan: solo los que pone la prueba)
    await page.evaluate(() => { for (const w of [...game.pond.ducks]) game.pond.remove(w); game.pond.spawnT = 1e9; });
    // La suerte garantizada: sin legendarios en 40, sale uno (sin columna de luz ni aviso escrito: solo su sonido); sin míticos en 120, uno mítico
    const forced = (dry) => page.evaluate((dry) => {
        Object.assign(game.state.ducks, dry);
        for (const w of [...game.pond.ducks]) game.pond.remove(w);
        const w = game.pond.spawn();
        return [w.def.tier, !!w.beam];
    }, dry);
    expect(await forced({ dryL: 40, dryM: 0 })).toEqual([2, false]);
    await expect(page.locator('#medals')).not.toContainText('LEGENDARIO');
    expect(await forced({ dryL: 0, dryM: 120 })).toEqual([3, false]);
    // Un legendario necesita dos lazos: con el primero se suelta (más cansado) y con el segundo se atrapa
    await page.evaluate(() => {
        Object.assign(game.state.ducks, { dryL: 0, dryM: 0 });
        for (const w of [...game.pond.ducks]) game.pond.remove(w);
        window._leg = game.pond.spawn(game.DUCKS.find((d) => d.tier === 2));
    });
    let tiredBefore = -1;
    await expect.poll(() => page.evaluate(() => {
        const r = game.ride, w = window._leg;
        if (!r.lasso) { r.pitch = -0.1; r.throw(game.rig.camera); }
        else if (!r.lasso.hit && !r.lasso.back && w.safe <= 0 && !w.pull) {
            if (w.spot) { w.spot.n--; w.spot = null; }
            Object.assign(w, { state: 'out', x: r.lasso.p.x, tx: r.lasso.p.x, z: r.lasso.p.z, tz: r.lasso.p.z, flee: 0 });
        }
        return [w.tired, game.state.ducks.caught[w.def.id] || 0];
    }).then((v) => { if (!v[1]) tiredBefore = v[0]; return v[1]; }), { timeout: 30_000, intervals: [50] }).toBe(1);
    expect(tiredBefore).toBe(1);
    expect(await page.evaluate(() => game.state.ducks.dryL)).toBe(0);
    // El estanque de exhibición: las últimas especies atrapadas, o las elegidas en la colección
    expect(await page.evaluate(() => [game.pond.show.length, game.pond.show[0].def.id === window._leg.def.id])).toEqual([1, true]);
    await page.evaluate(() => { game.state.ducks.caught.d0 = 1; game.state.ducks.caught.d1 = 1; });
    await page.keyboard.press('e');
    await tap('#dex-list [data-duck="d1"]');
    await expect(page.locator('#dex-card .dex-stats i')).toHaveCount(3);
    await tap('#dex-fav');
    expect(await page.evaluate(() => [game.state.ducks.fav, game.pond.show.map((s) => s.def.id)])).toEqual([['d1'], ['d1']]);
    // Los que faltan, en silueta y con su pista (especie, rareza y probabilidad)
    await tap('#dex-list [data-duck="d99"]');
    await expect(page.locator('#dex-card')).toContainText('???');
    await expect(page.locator('#dex-card')).toContainText('%');
    await tap('#duck-book-close');
    expect(errors).toEqual([]);
});

test('patos: los botones bajo el cartel del prado dan de comer y un juguete a los del estanque (y les salen corazones)', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await inMeadow(page);
    await page.evaluate(() => {
        for (const w of [...game.pond.ducks]) game.pond.remove(w);
        game.pond.spawnT = 1e9;
        game.pond.setShow(game.DUCKS.slice(0, 3));
        game.exitDucks();
    });
    // En la barra de abajo, el botón del valle (cabeza de pato): centra la cámara en el estanque
    await page.evaluate(() => { game.state.ducks.caught.d0 = 1; });
    await page.locator('#dock-ducks').click();
    await expect.poll(() => page.evaluate(() => { const P = game.pond.care.P; return Math.hypot(game.rig.fx - P.x, game.rig.fz - P.z) < P.r * 0.5; })).toBe(true);
    expect(await page.evaluate(() => game.ride.mode)).toBe(null);
    // Bajo el cartel del prado (ya con la cabeza de un pato: hay patos atrapados), sus dos botones, con el ratón de verdad
    await expect(page.locator('#sign-land-se .duck-ico')).toBeVisible();
    await expect(page.locator('.pond-care-btn')).toHaveCount(2);
    await frames(page, 30);
    const press = (i) => page.locator(`.pond-care-btn[data-care="${i ? 'toy' : 'food'}"]`).click();
    await press(0);
    expect(await page.evaluate(() => [game.pond.care.act.kind, game.pond.show.every((s) => s.care)])).toEqual(['food', true]);
    // Picotean (cabeza abajo), les salen corazones y vuelven a nadar
    await expect.poll(() => page.evaluate(() => game.pond.show.some((s) => s.m.body.rotation.z < -0.3)), { intervals: [50] }).toBe(true);
    await expect.poll(() => page.evaluate(() => game.pond.care.hearts.length)).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => game.pond.care.act), { timeout: 15_000 }).toBe(null);
    // El juguete: la pelota cae al agua y los patos saltan tras ella
    await press(1);
    await expect.poll(() => page.evaluate(() => game.pond.care.act?.kind)).toBe('toy');
    await expect.poll(() => page.evaluate(() => game.pond.show.some((s) => s.m.g.position.y > game.pond.care.y0 + 0.3))).toBe(true);
    await expect.poll(() => page.evaluate(() => game.pond.care.hearts.length)).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => game.pond.care.act), { timeout: 15_000 }).toBe(null);
    expect(errors).toEqual([]);
});

test('patos: circuitos en orden, medallas, fantasma de la mejor vuelta, tiempos por aro, flecha y al revés', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    const tap = (sel) => page.evaluate((sel) => document.querySelector(sel).click(), sel);
    await inMeadow(page);
    await page.evaluate(() => { game.state.ducks.caught.d0 = 1; game.mountDuck('d0'); });
    expect(await page.evaluate(() => game.ride.mode)).toBe('ride');
    // Al principio solo está abierto el primero; los demás, bloqueados en el registro
    expect(await page.evaluate(() => game.pond.starts.filter((s) => s.g.visible).map((s) => s.c.i))).toEqual([0]);
    await page.keyboard.press('t');
    await expect(page.locator('#duck-times .duck-time.locked')).toHaveCount(13); // (los otros 9 del valle y los 4 de las islas)
    await tap('#duck-times-close');
    // Sin circuito, la flecha lleva al aro de salida del nuevo (mirando hacia otro lado)
    const start = await page.evaluate(() => { const a = game.pond.starts[0].at; return { c: { x: a.x, y: a.y, z: a.z }, n: { x: a.n.x, y: a.n.y, z: a.n.z } }; });
    await aim(page, start.c, { x: -start.n.x, y: -start.n.y, z: -start.n.z }, -40);
    await expect(page.locator('#duck-arrow')).not.toHaveClass(/hidden/);
    // Al revés: no empieza y avisa
    await aim(page, start.c, { x: -start.n.x, y: -start.n.y, z: -start.n.z });
    await expect(page.locator('#medals')).toContainText('AL REVÉS');
    expect(await page.evaluate(() => game.ride.run)).toBe(null);
    // Una vuelta entera (muy rápida: oro), con su fantasma y sus tiempos por aro guardados
    const lap = async () => {
        await aim(page, start.c, start.n);
        await expect.poll(() => page.evaluate(() => game.ride.run && game.ride.run.i)).toBe(0);
        const rings = await page.evaluate(() => game.pond.active.meshes.map((m, k) => ({ c: game.pond.active.rings[k], n: { x: m.userData.n.x, y: m.userData.n.y, z: m.userData.n.z } })));
        for (let k = 0; k < rings.length; k++) {
            await aim(page, rings[k].c, rings[k].n);
            await expect.poll(() => page.evaluate((k) => !game.ride.run || game.ride.run.k > k, k)).toBe(true);
        }
        return rings.length;
    };
    const n = await lap();
    expect(await page.evaluate(() => { const D = game.state.ducks; return [D.ghosts.c0.d, D.ghosts.c0.p.length >= 8, D.splits.c0.length]; })).toEqual(['d0', true, n]);
    await expect(page.locator('#medals')).toContainText('ORO');
    expect(await page.evaluate(() => game.pond.starts.filter((s) => s.g.visible).map((s) => s.c.i))).toEqual([0, 1]);
    // Otra vez: el fantasma vuela con ella y, en cada aro, la diferencia con la mejor
    await aim(page, start.c, start.n);
    await expect.poll(() => page.evaluate(() => !!(game.ride.run && game.pond.active.ghost))).toBe(true);
    const first = await page.evaluate(() => { const m = game.pond.active.meshes[0]; return { c: game.pond.active.rings[0], n: { x: m.userData.n.x, y: m.userData.n.y, z: m.userData.n.z } }; });
    await aim(page, first.c, first.n);
    await expect(page.locator('#duck-split')).toHaveClass(/show/);
    await expect(page.locator('#duck-split')).toHaveText(/^[+-]\d+\.\d\d$/);
    // (el siguiente aro, a la espalda: la flecha lo señala)
    await aim(page, first.c, { x: -first.n.x, y: -first.n.y, z: -first.n.z }, -6);
    await expect(page.locator('#duck-arrow')).not.toHaveClass(/hidden/);
    await page.keyboard.press('x');
    await expect.poll(() => page.evaluate(() => [game.ride.run, game.pond.ringGroup.children.length])).toEqual([null, 0]);
    // El registro: la medalla y los tiempos de las tres
    await page.keyboard.press('t');
    await expect(page.locator('#duck-times-sum')).toContainText('ORO 1');
    await expect(page.locator('#duck-times .duck-time').first().locator('.duck-pars .duck-medal')).toHaveCount(3);
    await expect(page.locator('#duck-times .duck-time.locked')).toHaveCount(12); // (los otros 8 del valle y los 4 de las islas)
    await tap('#duck-times-close');
    expect(errors).toEqual([]);
});

test('tierras salvajes: tocar una isla en el mapa baja a ella; sus patos salen allí (de su bioma) y se anda por ella', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/?test');
    await expect.poll(() => page.evaluate(() => window.game && game.farm.introT > 2.6), { timeout: 60_000 }).toBe(true);
    await page.evaluate(() => { document.querySelector('#dbg-ducks-open').click(); game.state.ducks.flown = true; game.cineSpeed = 20; });
    await page.evaluate(() => document.querySelector('#sign-island-jungle').click());
    await expect.poll(() => page.evaluate(() => game.ride.mode)).toBe('lasso');
    const r = await page.evaluate(async () => {
        const W = await import('/src/world/Wilds.js'), { BIOMES } = await import('/src/content/ducks.js');
        const jungle = W.WILD_BIOMES.find((b) => b.id === 'jungle'), jb = BIOMES.findIndex((b) => b.id === 'jungle'), R = game.ride, p = game.pond;
        // (los que salen a partir de ahora, de los de la selva y en ella)
        for (const w of [...p.ducks]) p.remove(w);
        for (let i = 0; i < 6; i++) p.spawn();
        return { on: W.wildAt(R.x, R.z) === jungle.i, all: p.ducks.length > 0 && p.ducks.every((w) => w.def.biome === jb && W.wildAt(w.spot.o.x, w.spot.o.z) === jungle.i), x0: R.x, z0: R.z };
    });
    expect([r.on, r.all]).toEqual([true, true]);
    // (y se anda por la isla: W hace avanzar)
    await page.keyboard.down('w');
    await expect.poll(() => page.evaluate(([x0, z0]) => Math.hypot(game.ride.x - x0, game.ride.z - z0) > 0.5, [r.x0, r.z0])).toBe(true);
    await page.keyboard.up('w');
    expect(errors).toEqual([]);
});

test('tierras salvajes: con las islas abiertas, el MAPA encuadra todo el mundo y se arrastra hasta las islas', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/?test');
    await expect.poll(() => page.evaluate(() => window.game && game.farm.introT > 2.6), { timeout: 60_000 }).toBe(true);
    const valleyZoom = await page.evaluate(async () => { document.querySelector('#btn-map').click(); await new Promise((r) => setTimeout(r, 50)); const z = game.rig.zoomTarget; document.querySelector('#btn-map').click(); return z; });
    await page.evaluate(() => document.querySelector('#dbg-ducks-open').click());
    const allZoom = await page.evaluate(() => { document.querySelector('#btn-map').click(); return game.rig.zoomTarget; });
    expect(allZoom).toBeGreaterThan(valleyZoom * 1.8);
    // Arrastrar mucho hacia la izquierda: la cámara va más allá del borde derecho del valle (hacia el volcán)
    const uOf = () => page.evaluate(async () => { const V = await import('/src/world/valley.js'); return V.toUV(game.rig.fx, game.rig.fz)[0]; });
    const vp = page.viewportSize(), box = { x: 0, y: 0, width: vp.width, height: vp.height };
    for (let i = 0; i < 6; i++) {
        await page.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2, { steps: 4 });
        await page.mouse.up();
    }
    expect(await uOf()).toBeGreaterThan(220); // (el valle acaba en u = 211)
    // La rueda acerca hacia donde está el ratón: el foco se mueve hacia ese punto (y el del centro, no)
    const fo = () => page.evaluate(() => [game.rig.fx, game.rig.fz]);
    const before = await fo();
    await page.mouse.move(box.width * 0.85, box.height * 0.2);
    await page.mouse.wheel(0, -400);
    await expect.poll(async () => { const a = await fo(); return Math.hypot(a[0] - before[0], a[1] - before[1]); }).toBeGreaterThan(5);
    const mid = await fo();
    await page.mouse.move(box.width / 2, box.height / 2);
    await page.mouse.wheel(0, -200);
    await expect.poll(() => page.evaluate(() => Math.abs(game.rig.zoom - game.rig.zoomTarget) < 0.05)).toBe(true);
    const after = await fo();
    expect(Math.hypot(after[0] - mid[0], after[1] - mid[1])).toBeLessThan(3);
    expect(errors).toEqual([]);
});

test('tierras salvajes: de noche se encienden sus luces y la aurora; a pie por el valle; circuitos entre islas; el cartel no delata a un legendario', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/?test');
    await expect.poll(() => page.evaluate(() => window.game && game.farm.introT > 2.6), { timeout: 60_000 }).toBe(true);
    // Los circuitos de las islas: cerrados aunque estén hechos los 10 del valle, hasta que se abren las islas
    const wildOpen = () => page.evaluate(() => { const C = game.pond.starts.map((s) => s.c); return C.filter((c) => c.wild).map((c) => game.pond.unlocked(c.i)); });
    await page.evaluate(() => { for (let i = 0; i < 10; i++) game.state.ducks.best[`c${i}`] = 60; });
    expect(await wildOpen()).toEqual([false, false, false, false]);
    await page.evaluate(() => document.querySelector('#dbg-ducks-open').click());
    expect(await wildOpen()).toEqual([true, false, false, false]); // (en orden: el primero)
    // (y sus aros, por encima de todo lo de las islas: ninguno se mete en el suelo)
    const low = await page.evaluate(async () => {
        const W = await import('/src/world/Wilds.js'), out = [];
        game.pond.starts.forEach((s) => { if (!s.c.wild) return; game.pond.rings[s.c.i].forEach((r, k) => { let g = -1e9; for (const [dx, dz] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) g = Math.max(g, W.wildGround(r.x + dx, r.z + dz) ?? -1e9); if (r.y - g < 4) out.push(`${s.c.id}#${k}: ${(r.y - g).toFixed(1)}`); }); });
        return out;
    });
    expect(low).toEqual([]);
    // (a pie también por el valle, la isla central: bajarse del pato fuera del prado deja ahí)
    const foot = await page.evaluate(async () => {
        const V = await import('/src/world/valley.js'), D = await import('/src/world/DuckPond.js');
        let at = null;
        for (let k = 0; k < V.GN * V.GN && !at; k += 7) { const x = V.cellX(k), z = V.cellZ(k); if (V.G.inside[k] && !V.isWater(x, z) && !D.inPond(x, z) && V.regionAt(x, z) !== V.OUT) at = { x, z }; }
        game.ride.startLasso(at);
        const r = [Math.abs(game.ride.x - at.x) < 0.01, Math.abs(game.ride.z - at.z) < 0.01];
        game.ride.stop();
        return r;
    });
    expect(foot).toEqual([true, true]);
    // (las nubes del borde del valle, quitadas: ni ellas ni sus contornos vuelven al cambiar el zoom)
    const edgeShown = () => page.evaluate(() => game.farm.animated.filter((e) => e.positions.length && e.positions[0].sink && e.mesh.visible).length);
    await page.evaluate(() => { game.farm.setFar(true); game.farm.setFar(false); });
    expect(await edgeShown()).toBe(0);
    await page.evaluate(() => { game.farm.setFar(true); });
    expect(await edgeShown()).toBe(0);
    await page.evaluate(() => { game.farm.setFar(false); });
    // De noche: las luces y la aurora, encendidas
    await page.evaluate(() => { game.dayNight.force = 'night'; });
    await expect.poll(() => page.evaluate(() => game.wilds.weather.children.filter((m) => m.visible && m.material && m.material.opacity > 0.2 && m.material.blending === 2).length)).toBeGreaterThanOrEqual(2);
    expect(await page.evaluate(() => [game.wilds.isles.every((g) => g.children.length > 0)])).toEqual([true]);
    // Un legendario en la selva: su cartel no lo delata (hay que buscarlo)
    await page.evaluate(async () => {
        const { BIOMES } = await import('/src/content/ducks.js'), jb = BIOMES.findIndex((b) => b.id === 'jungle');
        game.state.ducks.wilds = true;
        for (const w of [...game.pond.ducks]) game.pond.remove(w);
        game.pond.spawnT = 1e9;
        game.pond.spawn(game.DUCKS.find((d) => d.tier === 2 && d.biome === jb));
        game.dayNight.force = 'day';
        document.querySelector('#btn-map').click();
    });
    await expect(page.locator('#sign-island-jungle')).toBeVisible();
    await expect(page.locator('#sign-island-jungle')).not.toHaveClass(/rare/);
    expect(errors).toEqual([]);
});

// A pie (con el valle abierto): el granero para (también montado en un pato), los coches del
// pueblo también (aunque se muevan) y a un montículo de las cabras se sube de un salto
test('a pie y en pato: se choca con los edificios y los coches, y se sube a las rocas', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/?test');
    await expect.poll(() => page.evaluate(() => window.game && game.farm.introT > 2.6), { timeout: 60_000 }).toBe(true);
    const out = await page.evaluate(() => {
        const f = game.farm, r = game.ride, cam = game.rig.camera;
        game.state.ducks.open = true;
        game.pond.buildMeadow();
        game.showWilds(true);
        game.state.unlock('pumpkin', Date.now(), true);
        while (game.revealUnlocked());
        // (anda hacia to unos segundos, saltando o no; devuelve lo cerca que se queda y lo alto que llega)
        const walk = (from, to, jump) => {
            r.startLasso(from);
            r.yaw = Math.atan2(from.x - to.x, from.z - to.z);
            const keys = new Set(['w']);
            let top = r.y, near = Infinity;
            for (let i = 0; i < 60; i++) {
                if (jump && i % 2 === 0) keys.add(' '); else keys.delete(' ');
                r.walkLasso(1 / 30, keys, cam);
                top = Math.max(top, r.y);
                near = Math.min(near, Math.hypot(r.x - to.x, r.z - to.z));
            }
            return { near, top };
        };
        const barn = f.byId.barn.root.getWorldPosition(cam.position.clone());
        const m = f.fields.pumpkin.rocks[0], M = m.matrix.clone(), P = cam.position.clone();
        const near = walk({ x: barn.x, z: barn.z + 12 }, barn, false).near;
        // (el montículo más alto: uno bajito se sube sin saltar)
        let rock = -Infinity;
        for (let i = 0; i < m.count; i++) {
            m.getMatrixAt(i, M);
            const Q = m.localToWorld(cam.position.clone().setFromMatrixPosition(M)), t = game.solids.at(Q.x, Q.z) - Q.y;
            if (t > rock) { rock = t; P.copy(Q); }
        }
        rock = game.solids.at(P.x, P.z);
        const res = { barn: near, rock, stop: walk({ x: P.x + 4, z: P.z }, P, false), climb: walk({ x: P.x + 4, z: P.z }, P, true) };
        // Montado en un pato, andando: el granero también para
        r.startLasso({ x: barn.x, z: barn.z + 12 });
        r.startRide(game.DUCKS[0]);
        r.yaw = 0;
        let duck = Infinity;
        for (let i = 0; i < 90; i++) { r.ride(1 / 30, new Set(['w']), cam, []); duck = Math.min(duck, Math.hypot(r.x - barn.x, r.z - barn.z)); }
        res.duck = duck;
        // Los coches del pueblo: se choca con ellos (aunque se muevan)
        const car = f.village.cars[0].g, C = car.getWorldPosition(cam.position.clone());
        car.visible = true;
        res.car = game.solids.at(C.x, C.z) - C.y;
        car.position.x += 5;
        car.updateMatrixWorld(true);
        const C2 = car.getWorldPosition(cam.position.clone());
        res.car2 = game.solids.at(C2.x, C2.z) - C2.y;
        return res;
    });
    expect(out.barn).toBeGreaterThan(1.5); // (no se mete en el granero)
    expect(out.stop.near).toBeGreaterThan(0.3); // (sin saltar, la roca para)
    expect(out.stop.top).toBeLessThan(out.rock - 0.3);
    expect(out.climb.top).toBeGreaterThan(out.rock - 0.05); // (saltando, se sube)
    expect(out.duck).toBeGreaterThan(1.5);
    expect(out.car).toBeGreaterThan(0.8);
    expect(out.car2).toBeGreaterThan(0.8); // (movido: su choque va con él)
    expect(errors).toEqual([]);
});
