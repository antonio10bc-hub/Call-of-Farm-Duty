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
    expect(await page.evaluate(() => [document.body.classList.contains('cine'), game.pond.flock.length, !!game.pond.meadow, game.pond.ducks.length > 0])).toEqual([false, 6, true, true]);
    // Cada rareza, con su tope a la vez
    expect(await page.evaluate(() => [0, 1, 2, 3].every((t) => game.pond.ducks.filter((d) => d.def.tier === t).length <= [10, 3, 1, 1][t]))).toBe(true);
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
    expect(await page.evaluate(() => [game.state.ducks.best.c0 > 0, game.pond.starts.every((s) => s.g.visible)])).toEqual([true, true]);
    // Mucho rato sin pasar un aro: se cancela y vuelven todos los de salida
    await page.evaluate(() => { game.ride.startRun(1); game.ride.run.idle = 99; });
    await expect.poll(() => page.evaluate(() => [game.ride.run, game.pond.starts.every((s) => s.g.visible)])).toEqual([null, true]);
    // El registro de los circuitos
    await page.keyboard.press('t');
    await expect(page.locator('#duck-times .duck-time')).toHaveCount(10);
    await tap('#duck-times-close');
    // La colección: los 100, uno atrapado
    await page.keyboard.press('e');
    await expect(page.locator('#duck-grid > *')).toHaveCount(100);
    await expect(page.locator('#duck-book-sum')).toHaveText(/\/50 .*\/30 .*\/15 .*\/5$/); // (menos cuanto más rara)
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
