// El final secreto: con el pueblo al 100 %, al cerrar el menú de los mercaderes los patos del lago
// se van volando a la margen este (su candado pasa a ser una interrogación); dentro se caza un pato
// con el lazo, se monta, se vuela y un cubo brillante empieza un circuito de aros.
const { test, expect, watchErrors, frames } = require('./helpers');

test('patos: cinemática del pueblo completo, lazo, montar, volar y circuito', { tag: '@smoke' }, async ({ page }) => {
    const errors = watchErrors(page);
    const tap = (sel) => page.evaluate((sel) => document.querySelector(sel).click(), sel); // (como las demás pruebas: el clic, por JS)
    await page.goto('/?test');
    await expect.poll(() => page.evaluate(() => window.game && game.farm.introT > 2.6), { timeout: 60_000 }).toBe(true);
    // Sin el pueblo completo, cerrar el mercado no hace nada
    await page.evaluate(() => game.maybeDuckSecret());
    expect(await page.evaluate(() => !!game.duckCine)).toBe(false);
    // Pueblo al 100 %: abrir y cerrar el menú de los mercaderes lanza la cinemática
    await page.evaluate(() => { game.state.village = [...game.allDecor]; game.openMerchant(); });
    await tap('#merchant-close');
    expect(await page.evaluate(() => !!game.duckCine && document.body.classList.contains('cine'))).toBe(true);
    await expect.poll(() => page.evaluate(() => game.state.ducks.open), { timeout: 30_000 }).toBe(true);
    expect(await page.evaluate(() => [document.body.classList.contains('cine'), game.pond.flock.length, game.pond.ducks.length > 0])).toEqual([false, 6, true]);
    await expect(page.locator('#sign-land-se')).toHaveClass(/secret/);

    // Dentro: a pie con el lazo
    await page.evaluate(() => game.enterDucks());
    expect(await page.evaluate(() => [game.ride.mode, document.body.classList.contains('ducking')])).toEqual(['lasso', true]);
    // Un lazo con un pato justo delante (se le pone donde va la lazada: aquí no se prueba la puntería)
    await expect.poll(() => page.evaluate(() => {
        const r = game.ride, w = game.pond.ducks.find((d) => !d.pull);
        if (!r.lasso && !Object.keys(game.state.ducks.caught).length) { r.pitch = -0.1; r.throw(game.rig.camera); }
        else if (r.lasso && !r.lasso.hit && w) { w.x = w.tx = r.lasso.p.x; w.z = w.tz = r.lasso.p.z; w.flee = 0; }
        return Object.keys(game.state.ducks.caught).length;
    }), { timeout: 20_000, intervals: [50] }).toBe(1);
    const id = await page.evaluate(() => Object.keys(game.state.ducks.caught)[0]);
    // La colección: los 100, uno atrapado, y MONTAR
    await page.keyboard.press('e');
    await expect(page.locator('#duck-book')).toBeVisible();
    await expect(page.locator('#duck-grid > *')).toHaveCount(100);
    await tap(`[data-duck="${id}"]`);
    await tap('#duck-mount');
    await expect(page.locator('#duck-book')).toBeHidden();
    expect(await page.evaluate(() => [game.ride.mode, game.ride.air, !!game.pond.rider])).toEqual(['ride', false, true]);
    // Despega con espacio
    await page.keyboard.down(' ');
    await expect.poll(() => page.evaluate(() => game.ride.air)).toBe(true);
    await page.keyboard.up(' ');
    // El cubo del primer circuito lo empieza; cada aro, en orden, hasta la meta (y su tiempo)
    await page.evaluate(() => { const c = game.pond.cubes[0].g.position; Object.assign(game.ride, { x: c.x, y: c.y, z: c.z, spd: 0 }); });
    await expect.poll(() => page.evaluate(() => game.ride.run && game.ride.run.i)).toBe(0);
    const n = await page.evaluate(() => game.pond.active.rings.length);
    for (let k = 0; k < n; k++) {
        await expect.poll(() => page.evaluate((k) => {
            const r = game.ride;
            if (!r.run || r.run.k > k) return true;
            const p = game.pond.active.rings[k];
            Object.assign(r, { x: p.x, y: p.y - 0.6, z: p.z, spd: 0 });
            return false;
        }, k), { intervals: [50] }).toBe(true);
    }
    await expect.poll(() => page.evaluate(() => game.state.ducks.tries.c0)).toBe(1);
    expect(await page.evaluate(() => game.state.ducks.best.c0 > 0)).toBe(true);
    // El registro de los circuitos
    await page.keyboard.press('t');
    await expect(page.locator('#duck-times .duck-time')).toHaveCount(10);
    await tap('#duck-times-close');
    // Bajarse (vuelve al prado) y salir al mapa
    await tap('#duck-exit');
    expect(await page.evaluate(() => game.ride.mode)).toBe('lasso');
    await tap('#duck-exit');
    expect(await page.evaluate(() => [game.ride.mode, document.body.classList.contains('ducking')])).toEqual([null, false]);
    // Se guarda: al volver a cargar, el prado sigue abierto con su interrogación
    await page.reload();
    await expect.poll(() => page.evaluate(() => window.game && game.farm.introT > 2.6), { timeout: 60_000 }).toBe(true);
    expect(await page.evaluate(() => [game.state.ducks.open, game.pond.open, Object.keys(game.state.ducks.caught).length])).toEqual([true, true, 1]);
    await frames(page, 2);
    await expect(page.locator('#sign-land-se')).toHaveClass(/secret/);
    expect(errors).toEqual([]);
});
