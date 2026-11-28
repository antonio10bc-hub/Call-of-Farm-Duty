// Pruebas de desbloquear terrenos disparando al barril (trigo y ovejas) y de las parcelas en venta.
const { test, expect, aimAndShoot, focusField, openFarm, watchErrors } = require('./helpers');

test('lo primero: el trigo es un terreno con chatarra y se desbloquea disparando al barril', { tag: '@smoke' }, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/?test');
    await expect(page.locator('#sign-wheat')).toHaveText('¡DESBLOQUEAR!', { timeout: 30_000 });
    await expect(page.locator('#sign-wool')).toHaveText('BLOQUEADO');
    await expect(page.locator('#bubbles .field-sign.ready')).toHaveCount(0);
    expect(await page.evaluate(() => game.farm.fields.wheat.locked)).toBe(true);
    await focusField(page, 'wheat');
    await page.locator('#sign-wheat').click();
    await expect.poll(() => page.evaluate(() => game.mode)).toBe('snipe');
    expect(await page.evaluate(() => game.sniper.unlocking)).toBe(true);
    await aimAndShoot(page, 'game.sniper.field.barrel');
    await expect.poll(() => page.evaluate(() => game.sniper.field.exploded)).toBe(true);
    await expect.poll(() => page.evaluate(() => game.mode), { timeout: 20_000 }).toBe('farm');
    // Terreno limpio y sembrado: el trigo ya está listo para recoger
    expect(await page.evaluate(() => [game.state.fields.wheat.unlocked, game.farm.fields.wheat.locked])).toEqual([true, false]);
    await expect(page.locator('#sign-wheat')).toHaveText('NV.1');
    await expect(page.locator('#bubbles .field-sign.ready')).toHaveCount(1);
    expect(errors).toEqual([]);
});

test('el montón con el barril cambia de sitio en cada desbloqueo', { tag: '@full' }, async ({ page }) => {
    await page.goto('/?test');
    await expect(page.locator('#sign-wheat')).toBeVisible({ timeout: 60_000 });
    const spots = await page.evaluate(() => {
        const f = game.sniper.field, out = [];
        for (let k = 0; k < 6; k++) {
            f.spawnJunk();
            out.push(`${f.barrel.x.toFixed(2)},${f.barrel.z.toFixed(2)}`);
        }
        f.clearSheaves();
        return out;
    });
    expect(new Set(spots).size).toBeGreaterThan(1);
});

test('ovejas: con el trigo al máximo se desbloquean disparando al barril; el rodeo se corre y se mejora con trigo y fichas', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    await expect(page.locator('#sign-wool')).toBeVisible({ timeout: 60_000 });
    // Bloqueadas mientras el trigo no está al máximo (lo segundo que se abre: las ovejas)
    await expect(page.locator('#sign-wool')).toHaveText('BLOQUEADO');
    await focusField(page, 'wool');
    await page.locator('#sign-wool').click();
    await expect(page.locator('#panel-title')).toHaveText('TERRENO ABANDONADO');
    await expect(page.locator('#panel-action')).toBeHidden();
    await page.evaluate(() => { for (let i = 0; i < 4; i++) { game.state.wheat = 1e4; game.upgradeField('wheat'); } game.state.wheat = 0; game.select(null); });
    expect(await page.evaluate(() => game.state.maxed('wheat'))).toBe(true);
    await expect(page.locator('#sign-wool')).toHaveText('¡DESBLOQUEAR!');
    // El cartel lleva directo al campo de tiro del desbloqueo: una torre, chatarra y el barril
    await focusField(page, 'wool');
    await page.locator('#sign-wool').click();
    await expect.poll(() => page.evaluate(() => game.mode)).toBe('snipe');
    expect(await page.evaluate(() => game.sniper.unlocking && !!game.sniper.field.barrel)).toBe(true);
    await expect(page.locator('#btn-next')).toBeHidden();
    // Desde lejos, con la mira asentada, al barril
    await aimAndShoot(page, 'game.sniper.field.barrel');
    await expect.poll(() => page.evaluate(() => game.sniper.field.exploded)).toBe(true);
    expect(await page.evaluate(() => game.state.fields.wool.unlocked)).toBe(true);
    // Sale sola al mapa: el prado ya está limpio, con sus ovejas
    await expect.poll(() => page.evaluate(() => game.mode), { timeout: 20_000 }).toBe('farm');
    expect(await page.evaluate(() => game.farm.fields.wool.locked)).toBe(false);
    await expect(page.locator('#sign-wool')).toHaveText('NV.1');
    // El rodeo se compra (aquí, a la fuerza)
    expect(await page.evaluate(() => game.state.canUnlock('tomato'))).toBe(false);
    await page.evaluate(() => { game.state.unlock('tomato', Date.now(), true); while (game.revealUnlocked()); game.updateCounts(); });
    await expect(page.locator('#sign-tomato')).toHaveText('NV.1');
    await expect(page.locator('#farm-tomato')).toBeVisible();
    // Al rodeo: a caballo, con sus vueltas por dar; al cruzar la meta, una ficha
    await page.evaluate(() => game.harvest('tomato'));
    await expect.poll(() => page.evaluate(() => game.mode === 'snipe' && game.sniper.riding)).toBe(true);
    expect(await page.evaluate(() => game.sniper.field.remaining)).toBe(await page.evaluate(() => game.state.sheaves('tomato')));
    await page.evaluate(() => { const R = game.sniper.field.mods.tomato; R.R.s = R.track.len - 0.5; });
    await expect.poll(() => page.evaluate(() => game.state.items.tomato)).toBeGreaterThan(0);
    // Con el ratón bloqueado los botones no se tocan (como en el juego: Esc lo suelta)
    await page.evaluate(() => document.exitPointerLock());
    await page.locator('#btn-home').click();
    await expect.poll(() => page.evaluate(() => game.mode)).toBe('farm');
    // La mejora pide trigo y fichas de caballo
    await page.evaluate(() => { game.state.items.wheat = 60; game.state.items.tomato = 1; game.select({ field: 'tomato' }); });
    await expect(page.locator('#panel-upgrade')).toBeDisabled();
    await page.evaluate(() => { game.state.items.tomato = 2; });
    await expect(page.locator('#panel-upgrade')).toBeEnabled();
    await page.locator('#panel-upgrade').click();
    expect(await page.evaluate(() => [game.state.fields.tomato.level, game.state.items.wheat, game.state.items.tomato])).toEqual([1, 0, 0]);
    expect(errors).toEqual([]);
});

test('parcelas en venta: se compran con el oro del comerciante, se desbloquean con su barril y traen su cultivo', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    await expect(page.locator('#sign-wheat')).toHaveText('NV.1', { timeout: 30_000 });
    // EN VENTA, con su precio en oro y en sombra (con su poste de SE VENDE); sin oro no se compra
    expect(await page.evaluate(() => [game.farm.shadeOf('sw', -15, 45), game.farm.landPosts.sw.owned])).toEqual([1, false]);
    await expect(page.locator('#sign-pumpkin')).toHaveText('20');
    await expect(page.locator('#sign-pumpkin')).toHaveClass(/for-sale/);
    // (el corral de las gallinas, al lado, también se compra con oro)
    await expect(page.locator('#sign-egg')).toHaveText('20') // (la primera, cualquiera, cuesta lo mismo; la siguiente, más);
    await expect(page.locator('#sign-egg')).toHaveClass(/for-sale/);
    await page.evaluate(() => game.select({ field: 'pumpkin' }));
    await expect(page.locator('#panel-title')).toHaveText('PARCELA DE LAS CABRAS');
    await expect(page.locator('#action-label')).toHaveText('COMPRAR 20');
    await expect(page.locator('#panel-action')).toBeDisabled();
    await page.evaluate(() => { game.state.items.gold = 25; });
    await expect(page.locator('#panel-action')).toBeEnabled();
    await page.locator('#panel-action').click();
    expect(await page.evaluate(() => [game.state.lands.sw, game.state.items.gold, game.state.fields.pumpkin.unlocked])).toEqual([true, 5, false]);
    await expect(page.locator('#sign-egg')).toHaveText('45'); // (la segunda parcela ya cuesta más)
    // Ya es tuya: la sombra se retira en una onda desde el poste, que salta, y se iza tu bandera
    await expect(page.locator('#stage')).toContainText('AHORA ES TUYA');
    expect(await page.evaluate(() => [game.farm.landPosts.sw.owned, !!game.farm.landWave.sw])).toEqual([true, true]);
    await expect.poll(() => page.evaluate(() => game.farm.shadeOf('sw', -15, 45))).toBe(0);
    await expect.poll(() => page.evaluate(() => !!game.farm.landWave.sw), { timeout: 60_000 }).toBe(false);
    // Comprada: ahora se vuela su barril, como cualquier terreno
    await expect(page.locator('#sign-pumpkin')).toHaveText('¡DESBLOQUEAR!');
    await page.evaluate(() => game.startUnlock('pumpkin'));
    await expect.poll(() => page.evaluate(() => game.mode)).toBe('snipe');
    await aimAndShoot(page, 'game.sniper.field.barrel');
    await expect.poll(() => page.evaluate(() => game.sniper.field.exploded)).toBe(true);
    await expect.poll(() => page.evaluate(() => game.mode), { timeout: 20_000 }).toBe('farm');
    // Parcela limpia con su campo de calabazas listo para recoger
    expect(await page.evaluate(() => [game.state.fields.pumpkin.unlocked, game.farm.fields.pumpkin.locked])).toEqual([true, false]);
    await expect(page.locator('#sign-pumpkin')).toHaveText('NV.1');
    await expect(page.locator('#farm-pumpkin')).toBeVisible();
    // Se guarda
    await page.reload();
    await expect.poll(() => page.evaluate(() => window.game && [game.state.lands.sw, game.state.fields.pumpkin.unlocked, game.farm.shadeOf('sw', -15, 45)])).toEqual([true, true, 0]);
    expect(errors).toEqual([]);
});
