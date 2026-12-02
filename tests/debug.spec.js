// Pruebas de el menú DEBUG y borrar el progreso.
const { test, expect, enterField, openFarm, shootNext, watchErrors } = require('./helpers');

// El debug va por pestañas (un apartado cada vez): abre la de ese título
const tab = (page, name) => page.locator('.debug-tab', { hasText: new RegExp(`^${name}$`) }).click();

test('ajustes: borrar el progreso pide confirmación y deja la granja como al empezar', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    await expect(page.locator('#bubbles .field-sign.ready')).toHaveCount(1, { timeout: 30_000 });
    await page.evaluate(() => { game.state.wheat = 21; game.upgradeField('wheat'); });
    expect(await page.evaluate(() => [game.state.fields.wheat.level, game.state.wheat])).toEqual([1, 11]);
    await page.locator('#btn-debug').click();
    // El primer toque solo arma el botón (hay 3 s para el segundo: los dos van seguidos en la
    // página, que con la máquina cargada el ir y venir de la prueba puede tardar más)
    const armed = await page.evaluate(() => {
        const b = document.getElementById('btn-reset');
        b.click();
        return [b.textContent, game.state.fields.wheat.level];
    });
    expect(armed).toEqual(['¿SEGURO? HAZ CLIC OTRA VEZ', 1]);
    // El segundo toque borra y recarga la página: se espera a la recarga
    await Promise.all([page.waitForEvent('load'), page.evaluate(() => document.getElementById('btn-reset').click())]);
    await expect.poll(() => page.evaluate(() => window.game && [game.state.fields.wheat.level, game.state.wheat])).toEqual([0, 0]);
    expect(errors).toEqual([]);
});

test('debug: con COSTES 0 se mejora sin gastar nada', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    await page.evaluate(() => game.select({ field: 'wheat' }));
    await expect(page.locator('#panel-upgrade')).toBeDisabled();
    await page.locator('#btn-debug').click();
    await tab(page, 'PARTIDA'); // (al abrir no hay ningún apartado a la vista)
    await page.locator('#toggle-free').click();
    await expect(page.locator('#toggle-free')).not.toHaveClass(/off/);
    await page.locator('#btn-debug-close').click();
    await expect(page.locator('#panel-upgrade')).toBeEnabled();
    await expect(page.locator('#upgrade-cost')).toHaveText('0');
    await page.locator('#panel-upgrade').click();
    expect(await page.evaluate(() => [game.state.fields.wheat.level, game.state.wheat])).toEqual([1, 0]);
    // Se recuerda al recargar
    await page.reload();
    await expect.poll(() => page.evaluate(() => window.game && game.state.freeCosts)).toBe(true);
    expect(errors).toEqual([]);
});

test('debug: se elige cuántas bajas pide cada racha', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await enterField(page);
    await page.evaluate(() => document.exitPointerLock()); // (con el ratón bloqueado no se pulsa nada: Esc)
    await page.locator('#btn-home').click();
    await expect.poll(() => page.evaluate(() => game.mode)).toBe('farm');
    await page.locator('#btn-debug').click();
    await tab(page, 'DISPARO');
    // La de fragmentación, de 5 a 1 bajas (cuatro veces -)
    const row = (id) => page.locator('.ks-row', { has: page.locator(`#ks-${id}`) });
    await expect(page.locator('#ks-frag')).toHaveText('5');
    for (let i = 0; i < 4; i++) await row('frag').locator('[data-d="-1"]').click();
    await expect(page.locator('#ks-frag')).toHaveText('1');
    await row('frag').locator('[data-d="-1"]').click();
    await expect(page.locator('#ks-frag')).toHaveText('1'); // nunca menos de 1
    await row('nuke').locator('[data-d="1"]').click();
    await expect(page.locator('#ks-nuke')).toHaveText('11');
    await page.locator('#btn-debug-close').click();
    // Con una sola baja ya sale la granada de fragmentación
    await page.evaluate(() => game.harvest('wheat'));
    await expect.poll(() => page.evaluate(() => game.mode)).toBe('snipe');
    await page.evaluate(() => { game.sniper.flyers.next = Infinity; game.sniper.walkers.reset(); game.sniper.walkers.next = Infinity; }); // sin ovnis pequeños ni alienígenas a pie de por medio
    await expect.poll(() => page.evaluate(() => game.sniper.field.sheaves.every((s) => s.landed)), { timeout: 20_000 }).toBe(true);
    await expect(page.locator('#as-nuke b')).toHaveText('11'); // la racha alienígena, con el número nuevo
    await shootNext(page);
    await expect(page.locator('#medals')).toContainText('FRAGMENTACIÓN');
    // Se recuerda al recargar, y RACHAS POR DEFECTO lo devuelve todo a su sitio
    await page.reload();
    await expect(page.locator('#ks-frag')).toHaveText('1');
    await page.locator('#btn-debug').click();
    await tab(page, 'DISPARO');
    await page.locator('#ks-default').click();
    await expect(page.locator('#ks-frag')).toHaveText('5');
    await expect(page.locator('#ks-nuke')).toHaveText('10');
    expect(errors).toEqual([]);
});

test('debug: DESBLOQUEAR TODO limpia todos los terrenos sin requisitos', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/?test');
    await expect(page.locator('#sign-wheat')).toHaveText('¡DESBLOQUEAR!', { timeout: 30_000 });
    await expect(page.locator('#sign-wool')).toHaveText('BLOQUEADO');
    await page.locator('#btn-debug').click();
    await tab(page, 'PARTIDA');
    await page.locator('#btn-unlock-all').click();
    await expect(page.locator('#debug')).toBeHidden();
    expect(await page.evaluate(() => [game.state.fields.wheat.unlocked, game.state.fields.tomato.unlocked])).toEqual([true, true]);
    expect(await page.evaluate(() => [game.farm.fields.wheat.locked, game.farm.fields.tomato.locked])).toEqual([false, false]);
    await expect(page.locator('#sign-wheat')).toHaveText('NV.1');
    await expect(page.locator('#sign-tomato')).toHaveText('NV.1');
    await expect(page.locator('#bubbles .field-sign.ready')).toHaveCount(10); // trigo, seda, queso, leche, lana, trufas, pescado, huevos, miel y perlas (las luciérnagas, solo de noche: las pruebas van de día)
    expect(await page.evaluate(() => game.state.waitsNight('corn'))).toBe(true);
    expect(await page.evaluate(() => game.state.lands)).toEqual({ west: true, east: true, nw: true, sw: true, south: true, nw2: true, west2: true, house: true, east2: true });
    await expect(page.locator('#farm-tomato')).toBeVisible();
    expect(errors).toEqual([]);
});

test('debug: desbloquear de uno en uno los terrenos y la armería', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/?test');
    await expect(page.locator('#sign-wheat')).toHaveText('¡DESBLOQUEAR!', { timeout: 30_000 });
    await page.locator('#btn-debug').click();
    await tab(page, 'PARTIDA');
    // Solo los tomates: el trigo sigue con su chatarra
    await expect(page.locator('#unlock-field-tomato')).toHaveText('DESBLOQUEAR');
    await page.locator('#unlock-field-tomato').click();
    await expect(page.locator('#debug')).toBeHidden();
    expect(await page.evaluate(() => [game.state.fields.tomato.unlocked, game.farm.fields.tomato.locked, game.state.fields.wheat.unlocked])).toEqual([true, false, false]);
    await expect(page.locator('#sign-tomato')).toHaveText('NV.1');
    await expect(page.locator('#sign-wheat')).toHaveText('¡DESBLOQUEAR!');
    // Toda la armería
    await page.locator('#btn-debug').click();
    await expect(page.locator('#unlock-field-tomato')).toHaveText('YA');
    await page.locator('#unlock-arsenal').click();
    await expect(page.locator('#unlock-arsenal')).toHaveText('YA');
    // Se guarda
    await page.reload();
    await expect.poll(() => page.evaluate(() => window.game && [game.state.fields.tomato.unlocked, game.state.ownsGear('rifle', 'alien')])).toEqual([true, true]);
    expect(errors).toEqual([]);
});

// (aparcada: la casa personalizable está oculta de momento —FARM.house.hidden—; su prueba se queda
// para cuando vuelva)
test.skip('debug de la casa: costes 0, nivel, monedas, el ovni y la tienda entera', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/?test');
    await expect.poll(() => page.evaluate(() => window.game && game.farm.introT > 0), { timeout: 30_000 }).toBe(true);
    await page.locator('#btn-debug').click();
    await tab(page, 'PUEBLO');
    await expect(page.locator('#debug-home')).toBeVisible();
    // Costes 0 solo para la casa y la tienda (los campos siguen costando)
    await page.locator('#toggle-free-home').click();
    expect(await page.evaluate(() => [game.state.freeHome, game.state.freeCosts, Object.values(game.state.houseCost()).every((n) => n === 0), game.state.cost('wheat').wheat > 0])).toEqual([true, false, true, true]);
    // Nivel de la casa con +
    await expect(page.locator('#home-level')).toHaveText('0');
    await page.locator('#home-level-row [data-d="1"]').click();
    await expect(page.locator('#home-level')).toHaveText('1');
    expect(await page.evaluate(() => [game.state.house.level, game.farm.byId.house.whole.visible])).toEqual([1, true]);
    // Toda la tienda comprada y lo de la parcela puesto (y la casa al máximo)
    await page.locator('#btn-home-all').click();
    await expect(page.locator('#debug')).toBeHidden();
    expect(await page.evaluate(() => [game.state.home.placed.length, game.state.house.level])).toEqual([40, 3]);
    await expect(page.locator('#sign-ufo')).toBeVisible();
    // Casa de serie: la parcela vacía
    await page.locator('#btn-debug').click();
    await page.locator('#btn-home-reset').click();
    expect(await page.evaluate(() => [game.state.home.placed.length, game.state.home.owned.length])).toEqual([0, 0]);
    // Bajar de nivel recarga y vuelve a abrir el debug
    await Promise.all([page.waitForEvent('load'), page.locator('#home-level-row [data-d="-1"]').click()]);
    await expect(page.locator('#debug')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#home-level')).toHaveText('2');
    expect(await page.evaluate(() => [game.state.house.level, game.state.freeHome])).toEqual([2, true]);
    expect(errors).toEqual([]);
});

test('debug: nivel de cada campo, munición de las torretas y el campo de tiro (caja, arma, vacas, alienígenas)', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    await expect(page.locator('#sign-wheat')).toHaveText('NV.1', { timeout: 30_000 });
    await page.locator('#btn-debug').click();
    // El trigo al nivel 5 a golpe de + (con sus 240 matas)
    await tab(page, 'PARTIDA');
    const plus = page.locator('#field-rows .ks-row').first().locator('[data-d="1"]');
    for (let i = 0; i < 4; i++) await plus.click();
    expect(await page.evaluate(() => [game.state.fields.wheat.level, game.state.fields.wheat.left])).toEqual([4, 240]);
    await expect(page.locator('#field-rows .ks-row').first().locator('b')).toHaveText('5·240');
    // Campo de tiro: empezar con la bazuca, la caja enseguida y sin alienígenas
    await tab(page, 'MUNDO');
    await page.locator('#dbg-start-wonder').click();
    await expect(page.locator('#dbg-start-wonder')).toHaveText('BAZUCA');
    await page.locator('#dbg-box-rate').click();
    await expect(page.locator('#dbg-box-rate')).toHaveText('ENSEGUIDA');
    await tab(page, 'MUNDO');
    await page.locator('#dbg-aliens').click();
    await expect(page.locator('#dbg-aliens')).toHaveText('NO');
    await page.locator('#btn-debug-close').click();
    await page.evaluate(() => game.harvest('wheat'));
    await expect.poll(() => page.evaluate(() => game.mode)).toBe('snipe');
    expect(await page.evaluate(() => game.sniper.special && game.sniper.special.id)).toBe('rpg');
    // (con un arma de la caja en las manos no sale otra caja; sin ella, enseguida)
    await page.evaluate(() => game.sniper.endSpecial());
    await expect.poll(() => page.evaluate(() => game.sniper.box.state), { timeout: 10_000 }).toBe('idle');
    expect(await page.evaluate(() => [game.sniper.walkers.list.length, game.sniper.flyers.list.length])).toEqual([0, 0]);
    // Se recuerda
    await page.reload();
    await expect.poll(() => page.evaluate(() => window.game && [game.state.fields.wheat.level, window.game && game.sniper.debug.startWonder])).toEqual([4, 'rpg']);
    expect(errors).toEqual([]);
});

test('debug en cuatro apartados: botones a la izquierda, ninguno abierto al entrar, uno cada vez; la respuesta del disparo y sus partes se quitan, y la ampliación del pueblo', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    await page.evaluate(() => { try { sessionStorage.removeItem('cofd.debugTab'); } catch {} });
    await page.locator('#btn-debug').click();
    await expect(page.locator('#debug .debug-box.on')).toHaveCount(0);
    await expect(page.locator('#debug-empty')).toBeVisible();
    // (los botones, en columna a la izquierda del contenido)
    const [t0, t1, cols] = await Promise.all([page.locator('.debug-tab').nth(0).boundingBox(), page.locator('.debug-tab').nth(1).boundingBox(), page.locator('.debug-cols').boundingBox()]);
    expect(t1.y > t0.y && Math.abs(t1.x - t0.x) < 2 && t0.x + t0.width <= cols.x + 1).toBe(true);
    await tab(page, 'DISPARO');
    await expect(page.locator('#debug .debug-box.on')).toHaveCount(2);
    await expect(page.locator('#debug-feel')).toBeVisible();
    // La respuesta entera y una de sus partes se quitan (y se recuerdan)
    await page.locator('#dbg-feel').click();
    await page.locator('#dbg-feel-fov').click();
    expect(await page.evaluate(() => { const S = JSON.parse(localStorage.getItem('cofd.settings')); return [S.feel, S.feelFov, game.sniper.debug.feelOn('feelFov')]; })).toEqual([false, false, false]);
    // El nivel del pueblo, de uno en uno
    await page.evaluate(() => { game.state.village = []; game.syncMerchantLife(false); });
    await tab(page, 'PUEBLO');
    await page.locator('#dbg-town-row [data-d="1"]').click();
    await page.locator('#dbg-town-row [data-d="1"]').click();
    expect(await page.evaluate(() => [game.state.villageLevel, game.farm.townLv, game.state.village.length])).toEqual([2, 2, 10]);
    // Se recuerda el apartado al volver a abrir
    await page.locator('#btn-debug-close').click();
    await page.locator('#btn-debug').click();
    await expect(page.locator('#debug-village')).toBeVisible();
    expect(errors).toEqual([]);
});

// La historia: cada visita del trigo mágico se lanza sola desde el debug (en el pueblo, en el
// prado y la llamada del mercader), sin tocar lo ya contado
test('debug: la historia, cada momento uno a uno', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    await page.locator('#btn-debug').click();
    await tab(page, 'HISTORIA');
    await expect(page.locator('#dbg-story .unlock-one')).toHaveCount(14);
    for (const name of ['NACE EL PUEBLO', 'FINAL SECRETO']) {
        await page.locator('#dbg-story .unlock-one', { hasText: name }).click();
        await expect(page.locator('#debug')).toBeHidden();
        await expect.poll(() => page.evaluate(() => !!game.prologue.talking), { timeout: 20_000 }).toBe(true);
        await expect.poll(async () => {
            await page.evaluate(() => game.prologue.talking && game.prologue.next());
            return page.evaluate(() => !game.prologue.active);
        }, { timeout: 30_000, intervals: [150] }).toBe(true);
        await page.locator('#btn-debug').click();
    }
    await page.locator('#dbg-story .unlock-one', { hasText: 'LLAMADA DEL MERCADER' }).click();
    await expect(page.locator('#call')).toBeVisible();
    for (let i = 0; i < 5; i++) await page.locator('#call-btn').click({ force: true }); // (sonando, tiembla: no está quieto)
    await expect(page.locator('#call')).toBeHidden();
    expect(await page.evaluate(() => !!game.state.story.merchant)).toBe(false);
    expect(errors).toEqual([]);
});

// Los capítulos: guardan tu partida, montan una justo antes del momento (aquí, mejorar el trigo
// a nv.2) y el juego lo dispara solo; la barra pasa al siguiente y vuelve a tu partida
test('debug: los capítulos de la historia, en una partida de verdad', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/?test&progress');
    await expect.poll(() => page.evaluate(() => window.game && game.farm.introT > 2.6), { timeout: 60_000 }).toBe(true);
    await page.evaluate(() => { game.state.items.gold = 1234; game.state.save(); });
    await page.locator('#btn-debug').click();
    await tab(page, 'HISTORIA');
    await page.locator('#dbg-chapters .unlock-one', { hasText: 'RACHAS DE CULTIVOS' }).click();
    await expect(page.locator('#chapter-bar')).toBeVisible({ timeout: 60_000 });
    await expect.poll(() => page.evaluate(() => window.game && game.farm.introT > 2.6), { timeout: 60_000 }).toBe(true);
    expect(await page.evaluate(() => [game.state.prologue, game.state.fields.wheat.level, !!game.state.story.crop])).toEqual([true, 0, false]);
    await page.evaluate(() => game.upgradeField('wheat'));
    await expect.poll(() => page.evaluate(() => !!game.prologue.talking), { timeout: 20_000 }).toBe(true);
    expect(await page.evaluate(() => Number.isFinite(game.rig.x + game.rig.z + game.rig.y))).toBe(true);
    // El siguiente: el trigo en nv.2, con las rachas ya regaladas
    await page.locator('#chapter-next').click();
    await expect(page.locator('#chapter-name')).toContainText('RACHAS ALIEN', { timeout: 60_000 });
    await expect.poll(() => page.evaluate(() => window.game && [game.state.fields.wheat.level, !!game.state.story.crop].join()), { timeout: 60_000 }).toBe('1,true');
    // Y de vuelta a tu partida, tal cual
    await page.locator('#chapter-exit').click();
    await expect.poll(() => page.evaluate(() => window.game && game.state.items.gold), { timeout: 60_000 }).toBe(1234);
    await expect(page.locator('#chapter-bar')).toBeHidden();
    expect(errors).toEqual([]);
});
