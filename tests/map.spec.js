// Pruebas de el mapa de la granja: granero y sus niveles, mejorar campos, la casa y las partidas guardadas.
const { test, expect, frames, openFarm, screenOf, watchErrors } = require('./helpers');

test('la granja es un mapa: el granero (sin mejoras) abre el armamento con las dos secciones de rachas', { tag: '@smoke' }, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/?test');
    await expect(page.locator('#sign-wheat')).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('#wheat-count')).toHaveText('0');
    const p = await screenOf(page, 'map', 15, 1.4, 11);
    await page.mouse.click(p.x, p.y);
    await expect(page.locator('#streaks')).toBeVisible();
    // Dos secciones de rachas en la clase: de cultivos y de alienígenas, todas puestas de serie
    await expect(page.locator('#ks-card-cluster .kc-n')).toHaveText('10SEGUIDAS');
    await expect(page.locator('#ks-card-nuke .kc-n')).toHaveText('10ALIENIGENAS');
    await expect(page.locator('.lo-ks.on')).toHaveCount(6);
    // Tocar una la quita de la clase (y otra vez la pone)
    await page.locator('#ks-card-predator').click();
    await expect(page.locator('#ks-card-predator')).not.toHaveClass(/on/);
    expect(await page.evaluate(() => game.state.arsenal.loadout.ks.includes('predator'))).toBe(false);
    await page.locator('#ks-card-predator').click();
    await expect(page.locator('#ks-card-predator')).toHaveClass(/on/);
    // El granero no se mejora: ni botón ni nivel
    await expect(page.locator('#barn-upgrade')).toHaveCount(0);
    await page.locator('#btn-streaks-close').click();
    await expect(page.locator('#streaks')).toBeHidden();
    // El cartel ARMAMENTO encima del granero también abre el menú
    await expect(page.locator('#sign-barn')).toHaveText('ARMAMENTO');
    await page.locator('#sign-barn').click();
    await expect(page.locator('#streaks')).toBeVisible();
    await page.locator('#btn-streaks-close').click();
    // Arrastrar desplaza el mapa (desde un trozo libre, sin carteles encima)
    const before = await page.evaluate(() => game.rig.fx + game.rig.fz);
    await page.mouse.move(300, 680);
    await page.mouse.down();
    await page.mouse.move(220, 580, { steps: 6 });
    await page.mouse.up();
    expect(await page.evaluate(() => game.rig.fx + game.rig.fz)).not.toBeCloseTo(before, 1);
    expect(errors).toEqual([]);
});

test('mejorar el campo: cuesta 3 de trigo, lo hace más grande y con más matas', { tag: '@smoke' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    await expect(page.locator('#bubbles .field-sign.ready')).toHaveCount(1, { timeout: 30_000 });
    const before = await page.evaluate(() => ({ w: game.farm.fields.wheat.rect.w, d: game.farm.fields.wheat.rect.d, left: game.state.fields.wheat.left, stalks: game.farm.fields.wheat.plants.length }));
    // El cartel flotante dice el nivel y al tocarlo abre la ficha del campo
    await expect(page.locator('#sign-wheat')).toHaveText('NV.1');
    await page.locator('#sign-wheat').click();
    await expect(page.locator('#panel-title')).toHaveText('CAMPO DE TRIGO NV.1');
    // Sin trigo suficiente no se puede mejorar
    await expect(page.locator('#panel-upgrade')).toBeDisabled();
    await page.evaluate(() => { game.state.wheat = 21; });
    await expect(page.locator('#panel-upgrade')).toBeEnabled();
    await page.locator('#panel-upgrade').click();
    expect(await page.evaluate(() => game.state.fields.wheat.level)).toBe(1);
    expect(await page.evaluate(() => game.state.wheat)).toBe(11);
    const after = await page.evaluate(() => ({ w: game.farm.fields.wheat.rect.w, d: game.farm.fields.wheat.rect.d, left: game.state.fields.wheat.left, stalks: game.farm.fields.wheat.plants.length }));
    expect(after.w * after.d).toBeGreaterThan(before.w * before.d);
    expect(after.stalks).toBeGreaterThan(before.stalks);
    expect(after.left).toBeGreaterThan(before.left);
    await expect(page.locator('#panel-title')).toHaveText('CAMPO DE TRIGO NV.2');
    await expect(page.locator('#sign-wheat')).toHaveText('NV.2');
    // En el campo de tiro salen todas las matas del nivel nuevo
    await page.locator('#panel-action').click();
    await expect.poll(() => page.evaluate(() => game.mode)).toBe('snipe');
    expect(await page.evaluate(() => game.sniper.field.remaining)).toBe(after.left);
    // Se guarda: al recargar sigue en el nivel 2
    await page.reload();
    await expect.poll(() => page.evaluate(() => window.game && game.state.fields.wheat.level)).toBe(1);
    expect(errors).toEqual([]);
});

test('partida guardada con las cifras de antes: los campos salen con los blancos de su nivel', { tag: '@smoke' }, async ({ page }) => {
    const errors = watchErrors(page);
    // Trigo en nivel 5 maduro con las 32 matas de antes y el rodeo en nivel 3 creciendo con 11 (salen sus 5 vueltas)
    await page.addInitScript(() => {
        if (sessionStorage.getItem('seeded')) return;
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem('cofd.farm.v4', JSON.stringify({ items: { wheat: 50, tomato: 0 }, fields: { wheat: { unlocked: true, level: 4, plantedAt: 0, left: 32 }, tomato: { unlocked: true, level: 2, plantedAt: Date.now(), left: 11 } } }));
    });
    await page.goto('/?test');
    await expect.poll(() => page.evaluate(() => window.game && [game.state.fields.wheat.left, game.state.fields.tomato.left]), { timeout: 30_000 }).toEqual([240, 5]);
    // Ya guardada con la revisión nueva: lo que se haya empezado a recoger se respeta
    await page.evaluate(() => { game.state.collect('wheat'); });
    await page.reload();
    await expect.poll(() => page.evaluate(() => window.game && game.state.fields.wheat.left), { timeout: 30_000 }).toBe(239);
    expect(errors).toEqual([]);
});

// (aparcada: la casa personalizable está oculta de momento —FARM.house.hidden—; su prueba se queda
// para cuando vuelva)
test.skip('casa: empieza en ruinas con la parcela sucia; 3 niveles la arreglan y limpian la parcela', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/?test');
    await expect.poll(() => page.evaluate(() => window.game && game.farm.introT > 2), { timeout: 60_000 }).toBe(true);
    expect(await page.evaluate(() => [game.state.house.level, game.farm.byId.house.ruin.visible, game.farm.byId.house.whole.visible])).toEqual([0, true, false]);
    const wildHidden = () => page.evaluate(() => game.farm.wild.reduce((n, e) => n + e.positions.filter((q) => q.hide).length, 0));
    const before = await wildHidden();
    // (desde la vista de inicio la casa puede quedar fuera de la pantalla: su ficha, directa)
    await page.evaluate(() => game.select({ structure: 'house' }));
    await expect(page.locator('#panel-title')).toHaveText('CASA NV.0/3');
    await expect(page.locator('#sign-house')).toContainText('CASA');
    await expect(page.locator('#panel-upgrade')).toBeDisabled();
    await page.evaluate(() => { game.state.items.wheat = 100; game.state.items.tomato = 100; });
    await expect(page.locator('#panel-upgrade')).toBeEnabled();
    await page.locator('#panel-upgrade').click();
    // Nivel 1: la casita arreglada y limpio alrededor
    expect(await page.evaluate(() => [game.state.house.level, game.farm.byId.house.ruin.visible, game.farm.byId.house.whole.visible])).toEqual([1, false, true]);
    const l1 = await wildHidden();
    expect(l1).toBeGreaterThan(before);
    await page.locator('#panel-upgrade').click();
    await page.locator('#panel-upgrade').click();
    await expect(page.locator('#panel-title')).toHaveText('CASA NV.3/3');
    expect(await wildHidden()).toBeGreaterThan(l1);
    // Al nivel 3 la parcela entera está limpia: nada abandonado dentro
    expect(await page.evaluate(() => game.farm.floor.tiles.filter((t) => t.k && t.k.wild && t.r < 0 && t.c >= 0 && t.c < 30).length)).toBe(0);
    await page.reload();
    await expect.poll(() => page.evaluate(() => window.game && game.state.house.level)).toBe(3);
    expect(errors).toEqual([]);
});

test('armería: en el granero se montan las mirillas, rifles y cargadores, cada uno con sus pegas', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    await expect(page.locator('#sign-wheat')).toHaveText('NV.1', { timeout: 30_000 });
    await page.evaluate(() => game.select({ structure: 'barn' }));
    // Las clases: 5 (en partida, las dos últimas se abren con el granero), la 1 equipada
    await expect(page.locator('.lo-class')).toHaveCount(10);
    await expect(page.locator('#class-0')).toHaveClass(/on/);
    // El arma y sus accesorios abren su lista: tres listas de 5; lo de serie viene montado
    await page.locator('#slot-rifle').click();
    await expect(page.locator('#gear-picker')).toBeVisible();
    await expect(page.locator('.gear-row')).toHaveCount(3);
    await expect(page.locator('.gear')).toHaveCount(42);
    for (const id of ['scope-std', 'rifle-bolt', 'mag-std']) await expect(page.locator(`#gear-${id}`)).toHaveClass(/on/);
    // Lo que no es tuyo no se compra (ni con oro: sale del pozo de los deseos); lo que ya tienes
    // se monta (y la lista se cierra)
    await page.evaluate(() => { game.state.items.gold = 40; });
    await page.locator('#gear-rifle-semi').click();
    await expect(page.locator('#gear-use')).toBeDisabled(); // (su ficha: sale del pozo)
    expect(await page.evaluate(() => [game.state.arsenal.loadout.rifle, game.state.items.gold])).toEqual(['bolt', 40]);
    await expect(page.locator('#gear-rifle-semi em')).toContainText('POZO');
    await page.evaluate(() => { game.state.arsenal.owned.push('rifle:semi', 'scope:dot', 'mag:ext'); game.select({ structure: 'barn' }); });
    const pick = async (kind, id) => { await page.locator(`#slot-${kind}`).click(); await page.locator(`#gear-${kind}-${id}`).click(); await page.locator('#gear-use').click(); await expect(page.locator('#gear-picker')).toBeHidden(); };
    await pick('rifle', 'semi');
    await expect(page.locator('#slot-rifle')).toContainText('SEMIAUTOM');
    await pick('scope', 'dot');
    await pick('mag', 'ext');
    const lo = () => page.evaluate(() => { const l = game.state.arsenal.loadout; return { scope: l.scope, rifle: l.rifle, mag: l.mag }; });
    expect([await lo(), await page.evaluate(() => game.state.items.gold)]).toEqual([{ scope: 'dot', rifle: 'semi', mag: 'ext' }, 40]);
    await pick('rifle', 'bolt');
    await pick('rifle', 'semi');
    // Otra clase: se edita aparte y tocarla la equipa
    await page.locator('#class-1').click();
    await expect(page.locator('#slot-rifle')).toContainText('DE CERROJO');
    expect(await page.evaluate(() => game.state.arsenal.active)).toBe(1);
    await page.locator('#class-0').click();
    expect(await page.evaluate(() => game.state.arsenal.active)).toBe(0);
    // En el campo de tiro el fusil va con lo montado: punto rojo (poco zoom, se sube al momento),
    // semiautomático (rápido, sin colaterales) y cargador ampliado de 18
    await page.locator('#btn-streaks-close').click();
    await page.evaluate(() => game.harvest('wheat'));
    await expect.poll(() => page.evaluate(() => game.mode), { timeout: 20_000 }).toBe('snipe');
    expect(await page.evaluate(() => { const s = game.sniper.stats; return [s.lens, s.pierce, s.size, game.sniper.ammo, game.sniper.rifle.key]; })).toEqual(['dot', 1, 18, 18, 'dot|semi|ext']);
    await expect(page.locator('#ammo-n')).toHaveText('18');
    // Cada disparo gasta una bala; R recarga
    await page.evaluate(() => { game.sniper.ammo = 3; });
    await page.keyboard.press('r');
    await expect(page.locator('#ammo')).toHaveClass(/reloading/);
    await expect.poll(() => page.evaluate(() => game.sniper.ammo), { timeout: 10_000 }).toBe(18);
    // Se guarda
    await page.reload();
    await expect.poll(() => page.evaluate(() => window.game && game.state.arsenal.loadout && game.state.arsenal.loadout.rifle)).toBe('semi');
    expect(await lo()).toEqual({ scope: 'dot', rifle: 'semi', mag: 'ext' });
    expect(errors).toEqual([]);
});

test('torreta: con el campo al máximo, la mejora extra pone una torreta que va de esquina en esquina y recoge sola (sin sumar a la racha); se gasta y se recarga con oro', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    await expect(page.locator('#sign-wheat')).toHaveText('NV.1', { timeout: 30_000 });
    // Al nivel 5 la mejora pasa a ser TORRETA, con su precio
    await page.evaluate(() => { for (let i = 0; i < 4; i++) { game.state.wheat = 1e4; game.upgradeField('wheat'); } game.state.wheat = 0; game.select({ field: 'wheat' }); });
    await expect(page.locator('#upgrade-label')).toHaveText('TORRETA');
    await expect(page.locator('#panel-upgrade')).toBeDisabled();
    await page.evaluate(() => { game.state.wheat = 70; });
    await expect(page.locator('#panel-upgrade')).toBeEnabled();
    await page.locator('#panel-upgrade').click();
    expect(await page.evaluate(() => [game.state.fields.wheat.turrets, !!game.farm.fields.wheat.turret, game.farm.fields.wheat.bases.length, game.state.wheat, game.state.fields.wheat.ammo])).toEqual([true, true, 4, 0, 60]);
    const left = await page.evaluate(() => game.state.fields.wheat.left);
    await page.evaluate(() => game.select({ field: 'wheat' }));
    await expect(page.locator('#upgrade-label')).toHaveText('AUTOMÁTICO');
    await page.evaluate(() => game.select(null));
    await expect(page.locator('#sign-wheat .turret-ico')).toHaveCount(1);
    // En el mapa no paran de disparar a ráfagas y recogen solas lo maduro, con su +1 de trigo
    await page.evaluate(() => {
        window.autoPops = 0;
        new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.classList && n.classList.contains('auto-pop')) window.autoPops++; }))).observe(document.body, { childList: true });
    });
    // (cuando acaba de bajar en paracaídas)
    await expect.poll(() => page.evaluate(() => !game.farm.fields.wheat.drop), { timeout: 60_000 }).toBe(true);
    await expect.poll(() => page.evaluate(() => game.farm.shots.length), { timeout: 5_000 }).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => game.state.wheat), { timeout: 12_000 }).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => window.autoPops)).toBeGreaterThan(0);
    expect(await page.evaluate(() => game.state.fields.wheat.left)).toBeLessThan(left);
    // Cada mata gasta una de su munición; sin ella se para (su cartel parpadea en rojo) y el botón
    // pasa a RECARGAR, que se paga con oro
    expect(await page.evaluate(() => game.state.fields.wheat.ammo)).toBeLessThan(60);
    await page.evaluate(() => { game.state.fields.wheat.ammo = 1; game.state.items.gold = 0; });
    await expect.poll(() => page.evaluate(() => game.state.fields.wheat.ammo), { timeout: 40_000 }).toBe(0);
    await expect(page.locator('#medals')).toContainText('TORRETA SIN MUNICIÓN');
    await expect(page.locator('#sign-wheat')).toHaveClass(/turret-empty/);
    await expect.poll(() => page.evaluate(() => [game.farm.fields.wheat.turret.off, game.farm.fields.wheat.turret.offK])).toEqual([true, 1]);
    const stopped = await page.evaluate(() => game.state.wheat);
    await page.evaluate(() => game.select({ field: 'wheat' }));
    await expect(page.locator('#upgrade-label')).toHaveText('RECARGAR');
    await expect(page.locator('#upgrade-cost')).toContainText('1');
    await expect(page.locator('#panel-upgrade')).toBeDisabled();
    expect(await page.evaluate(() => game.state.wheat)).toBe(stopped);
    await page.evaluate(() => { game.state.items.gold = 7; game.select({ field: 'wheat' }); });
    await expect(page.locator('#panel-upgrade')).toBeEnabled();
    await page.locator('#panel-upgrade').click();
    expect(await page.evaluate(() => [game.state.fields.wheat.ammo, game.state.items.gold])).toEqual([60, 6]);
    await expect(page.locator('#upgrade-label')).toHaveText('AUTOMÁTICO');
    await expect(page.locator('#sign-wheat')).not.toHaveClass(/turret-empty/);
    await expect.poll(() => page.evaluate(() => game.farm.fields.wheat.turret.off)).toBe(false);
    // En el campo de tiro, un mástil en cada torre y la torreta en uno, recogiendo matas sin sumar a la racha
    await page.evaluate(() => { game.select(null); game.harvest('wheat'); });
    await expect.poll(() => page.evaluate(() => game.mode)).toBe('snipe');
    await page.evaluate(() => { game.sniper.flyers.next = Infinity; game.sniper.walkers.reset(); game.sniper.walkers.next = Infinity; });
    expect(await page.evaluate(() => [!!game.sniper.turrets.turret, game.sniper.turrets.masts.length])).toEqual([true, 4]);
    // Salta siempre al mástil de al lado (nunca en diagonal), y en el mapa a la esquina de al lado
    const sides = await page.evaluate(() => {
        const out = [], T = game.sniper.turrets, v = game.farm.fields.wheat, ft = v.turret;
        for (let k = 0; k < 16; k++) {
            let a = T.turret.corner;
            T.turret.hop = null;
            T.hop();
            out.push((T.turret.corner - a + 4) % 4);
            a = ft.corner;
            ft.hop = null;
            ft.tgt = null;
            ft.hopT = 0;
            game.farm.updateTurrets(v, 0.016, false);
            out.push((ft.corner - a + 4) % 4);
        }
        return [...new Set(out)].sort();
    });
    expect(sides.every((d) => d === 1 || d === 3)).toBe(true);
    await expect.poll(() => page.evaluate(() => game.sniper.field.sheaves.every((s) => s.landed)), { timeout: 20_000 }).toBe(true);
    const total = await page.evaluate(() => game.sniper.field.remaining);
    await expect.poll(() => page.evaluate(() => game.sniper.field.remaining), { timeout: 15_000 }).toBeLessThan(total - 1);
    expect(await page.evaluate(() => game.sniper.streak)).toBe(0);
    // Lo que recoge en el campo de tiro también gasta munición; sin ella, se para
    expect(await page.evaluate(() => game.state.fields.wheat.ammo)).toBeLessThan(60);
    await page.evaluate(() => { game.state.fields.wheat.ammo = 0; });
    await expect.poll(() => page.evaluate(() => game.sniper.turrets.turret.target)).toBe(null);
    const still = await page.evaluate(() => game.sniper.field.remaining);
    await frames(page, 30);
    expect(await page.evaluate(() => game.sniper.field.remaining)).toBe(still);
    // Se guarda (con su munición)
    await page.evaluate(() => { game.state.fields.wheat.ammo = 33; game.state.save(); });
    await page.reload();
    await expect.poll(() => page.evaluate(() => window.game && !!game.farm.fields.wheat.turret)).toBe(true);
    expect(await page.evaluate(() => game.state.fields.wheat.ammo)).toBe(33);
    expect(errors).toEqual([]);
});

test('mercader: su ovni disfrazado de coche recorre su surco hasta el pueblo, sale él, pide cosecha y paga en oro; luego se va', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    await expect(page.locator('#sign-wheat')).toHaveText('NV.1', { timeout: 30_000 });
    await expect.poll(() => page.evaluate(() => game.farm.introT > 2.5)).toBe(true);
    // Sin él (en las pruebas empieza fuera): su zona vacía y el cartel dice que está fuera
    expect(await page.evaluate(() => { const v = game.farm.village.byId.m0; return [v.present, v.ship.visible, v.man.visible]; })).toEqual([false, false, false]);
    await expect(page.locator('#sign-merchant')).toHaveClass(/away/); // (nadie: el cartel, apagado; dice el nivel del pueblo)
    await expect(page.locator('#sign-merchant')).toContainText('CAMPAMENTO · 0');
    // Llega: el ovni entra volando, recorre el surco pegado al suelo y sale él (con su aviso)
    await page.evaluate(() => { game.merchantClock.force = 'here'; });
    await expect(page.locator('#stage')).toContainText('MERCADER');
    await expect.poll(() => page.evaluate(() => game.farm.village.byId.m0.gliding), { timeout: 60_000 }).toBe(true);
    await expect.poll(() => page.evaluate(() => game.farm.village.byId.m0.open), { timeout: 60_000 }).toBe(true);
    // Parado al final de su surco (junto al cráter), con él en su puesto
    expect(await page.evaluate(() => {
        const v = game.farm.village.byId.m0, u = v.ship.position, m = v.man.position, G = v.geo, r = (a) => Math.round(a * 10) / 10;
        return [v.ship.visible, v.man.visible, v.stall.goods.visible, r(u.x - G.park.x), r(u.z - G.park.z), r(m.x - G.stall.x), r(m.z - G.stall.z)];
    })).toEqual([true, true, true, 0, 0, 0, 0]);
    // Los demás no han venido (cada uno tiene su reloj)
    expect(await page.evaluate(() => game.farm.village.visitors.filter((v) => v.present).map((v) => v.def.id))).toEqual(['m0']);
    await expect(page.locator('#sign-merchant')).not.toHaveClass(/away/); // (un solo cartel, el del pueblo: encendido)
    // Sus encargos: 3, de lo que da la granja; sin cosecha no se entregan (la cámara va a su zona:
    // desde el principio puede quedar fuera de la pantalla)
    await page.evaluate(() => { const v = game.farm.village.byId.m0, p = game.farm.places.merchant.position; game.rig.fx = 45 + p.x; game.rig.fz = -15 + p.z; game.rig.zoomTarget = 1.4; }); // (el cartel del pueblo, sobre la plaza; algo alejado: en pantalla ancha cabe menos de alto)
    await page.locator('#sign-merchant').click();
    await expect(page.locator('#merchant')).toBeVisible();
    await expect(page.locator('#merchant-orders [id^=order-]')).toHaveCount(3);
    await expect(page.locator('#order-0 button')).toBeDisabled();
    const o = await page.evaluate(() => game.state.ordersFor(game.merchantClock.visit)[0]);
    expect(o.crop).toBe('wheat');
    // Con la cosecha justa: se entrega, se cobra en oro y queda HECHO
    await page.evaluate((n) => { game.state.items.wheat = n; }, o.n);
    await expect(page.locator('#order-0 button')).toBeEnabled();
    await page.locator('#order-0 button').click();
    expect(await page.evaluate(() => [game.state.items.wheat, game.state.items.gold])).toEqual([0, o.gold]);
    await expect(page.locator('#order-0')).toHaveClass(/done/);
    await expect(page.locator('#gold-count')).toHaveText(String(o.gold));
    // Se guarda (los encargos de esta visita, con lo entregado, y el oro)
    await page.reload();
    await expect.poll(() => page.evaluate(() => window.game && [game.state.items.gold, game.state.merchant.orders[0].done])).toEqual([o.gold, true]);
    // Se va: vuelve a entrar en el ovni, que sale por el surco y despega
    await page.evaluate(() => { game.merchantClock.force = 'away'; });
    await expect.poll(() => page.evaluate(() => game.farm.village.byId.m0.ship.visible), { timeout: 15_000 }).toBe(false);
    expect(errors).toEqual([]);
});

test('parcelas repartidas por el valle: las de PRONTO, abandonadas y en sombra; el botón MAPA lo enseña todo y vuelve', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    await expect(page.locator('#sign-wheat')).toHaveText('NV.1', { timeout: 30_000 });
    // Las de las esquinas y la de abajo: abandonadas, en sombra y sin nada que comprar
    for (const [id, x, z] of [['se', 45, 45]]) { // (la de en medio, south, es ya la laguna; sw y east2 son ya calabazas y girasoles)
        expect(await page.evaluate(([id, x, z]) => [game.farm.shadeOf(id, x, z), game.farm.kindAt(x, z) && game.farm.kindAt(x, z).wild, id in game.state.lands], [id, x, z])).toEqual([1, true, false]);
    }
    // Vista global y vuelta
    const zoom0 = await page.evaluate(() => game.rig.zoomTarget);
    await page.locator('#btn-map').click();
    await expect(page.locator('#btn-map')).toHaveClass(/on/);
    // (centrada en todo el valle, un poco hacia las montañas del fondo)
    expect(await page.evaluate(() => [game.rig.zoomTarget > 4.5, Math.round(game.rig.fx * 10) / 10, Math.round(game.rig.fz * 10) / 10])).toEqual([true, -8.5, -8.5]);
    await page.locator('#btn-map').click();
    await expect(page.locator('#btn-map')).not.toHaveClass(/on/);
    expect(await page.evaluate(() => game.rig.zoomTarget)).toBe(zoom0);
    expect(errors).toEqual([]);
});

test('pueblo de los mercaderes: el cráter y los surcos limpios, el resto bosque; 8 mercaderes con su surco y su puesto', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    await expect(page.locator('#sign-wheat')).toHaveText('NV.1', { timeout: 30_000 });
    // El cráter (en el centro de su zona) está limpio y es de tierra; el resto de su parcela tiene
    // bosque. Siempre 3 encargos (de cada uno)
    expect(await page.evaluate(() => [game.farm.kindAt(45, -15).yard, game.farm.inCrater(45.5, -15.5), game.state.ordersFor(1).length, game.state.ordersFor(1, 'm3').length])).toEqual([true, true, 3, 3]);
    expect(await page.evaluate(() => { let n = 0; for (let x = 30; x < 60; x++) for (let z = -30; z < 0; z++) if (game.farm.kindAt(x, z)?.wild) n++; return n > 50; })).toBe(true);
    // Siete con su surco (que llega hasta el borde de la zona) y la nave madre, con su claro
    expect(await page.evaluate(() => { const v = game.farm.village.visitors; return [v.length, v.filter((x) => x.geo.endR > x.geo.parkR + 8).length, !!game.farm.village.byId.mother.geo.pad]; })).toEqual([8, 7, true]);
    // Su hoja no tiene mejora
    await page.evaluate(() => game.openMerchant());
    await expect(page.locator('#merchant')).toBeVisible();
    await expect(page.locator('#village-up')).toHaveCount(0);
    expect(errors).toEqual([]);
});

test('vida de los mercaderes (con DEBUG): confianza por niveles, racha con regalo, ánimo, su favorito, su tienda y el pueblo que crece', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    await page.evaluate(() => { game.state.unlock('wool', Date.now(), true); while (game.revealUnlocked()); game.state.story.merchant = true; game.clocks.m0.force = 'here'; });
    await expect.poll(() => page.evaluate(() => game.farm.village.byId.m0.open), { timeout: 60_000 }).toBe(true);
    const tap = (id) => page.evaluate((id) => document.getElementById(id).click(), id);
    const camp = () => page.evaluate(() => { const v = game.farm.village.byId.m0, M = game.state.merchants.m0; return { lv: game.state.trustOf('m0'), shown: v.stall.levels.map((g) => g.visible), mood: M.mood, streak: M.streak, kinds: M.orders.map((o) => o.kind || ''), crops: M.orders.map((o) => o.crop) }; });
    // Nivel 1: solo la mesa; encargos sencillos, el primero de su favorito (lana)
    expect(await camp()).toMatchObject({ lv: 1, shown: [false, false, false, false], kinds: ['', '', ''] });
    expect((await camp()).crops[0]).toBe('wool');
    // Paso a paso hasta el 5: el puesto crece y aparecen urgente, combinado y especial
    for (let k = 0; k < 4; k++) await page.evaluate(() => document.querySelector('#dbg-trust-row .ks-step[data-d="1"]').click());
    const top = await camp();
    expect(top.lv).toBe(5);
    expect(top.shown).toEqual([true, true, true, true]);
    expect(top.kinds).toEqual(['', 'urgent', 'basket', 'special']);
    // Cumplir la visita y pasar a la siguiente: sube la racha y viene contento; a la tercera, regalo
    for (let k = 0; k < 3; k++) {
        await tap('dbg-visit-done');
        await tap('dbg-visit-next');
    }
    expect(await camp()).toMatchObject({ streak: 3, mood: 'happy' });
    // Su hoja: pestañas de los 8, abrir el regalo y comprar en su tienda; lo que tienes, en el pueblo
    await page.evaluate(() => { game.state.village = []; game.state.merchants.m0.gift = 'gnome'; game.state.items.gold = 999; game.openMerchant('m0'); });
    await expect(page.locator('#merchant-trust')).toContainText('AMIGO DEL ALMA');
    await expect(page.locator('#merchant-tabs .m-tab:not(.m-town)')).toHaveCount(8);
    // (cada cosa nueva, de cine: la cámara va a su sitio y vuelve el menú)
    await page.locator('button[data-gift]').click();
    await expect.poll(() => page.evaluate(() => game.townCine), { timeout: 15_000 }).toBe(null);
    await page.locator('button[data-view="rare"]').click(); // (las cosas raras, en su pestaña)
    await page.locator('button[data-buy="trophy"]').click();
    await expect(page.locator('body')).toHaveClass(/cine/);
    await expect.poll(() => page.evaluate(() => game.townCine), { timeout: 15_000 }).toBe(null);
    await expect(page.locator('#merchant')).toBeVisible();
    expect(await page.evaluate(() => game.state.village)).toEqual(['gnome', 'trophy']);
    await expect.poll(() => page.evaluate(() => ['gnome', 'trophy', 'flamingo'].map((i) => game.farm.village.shown(i)))).toEqual([true, true, false]);
    // Lo de otro mercader solo se compra a ese (y si no está, no se compra)
    expect(await page.evaluate(() => [game.state.buy(0, 'fountain', 'm0'), game.state.buy(0, 'flamingo', 'm0')])).toEqual([false, true]);
    await page.locator('button[data-tab="m1"]').click();
    await expect(page.locator('#merchant-name')).toHaveText('EL DEL AUTOBÚS');
    await expect(page.locator('button[data-buy="banner"]')).toBeDisabled();
    // El pueblo entero (DEBUG): toda la decoración a la vista
    await tap('dbg-village-all');
    expect(await page.evaluate(() => Object.keys(game.farm.village.regions).every((id) => game.farm.village.shown(id)))).toBe(true);
    // Dejarlo plantado dos veces: serio y pide uno menos
    await page.evaluate(() => { game.state.merchants.m0.trust = 0; });
    await page.evaluate(() => { document.getElementById('dbg-m-pick').click(); while (document.getElementById('dbg-m-pick').textContent !== 'EL MERCADER') document.getElementById('dbg-m-pick').click(); });
    await tap('dbg-visit-next');
    await tap('dbg-visit-next');
    await tap('dbg-visit-next');
    expect(await camp()).toMatchObject({ mood: 'serious', kinds: ['', ''] });
    // Reiniciar: vuelve a desconocido
    await tap('dbg-merchant-reset');
    expect(await camp()).toMatchObject({ lv: 1, streak: 0, mood: 'neutral' });
    expect(errors).toEqual([]);
});

test('pueblo de los mercaderes: día de mercado, exclusivo de la nave madre, nivel del pueblo, logros, habitantes, celos y lo que piden', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    await page.evaluate(() => { game.state.unlock('wool', Date.now(), true); while (game.revealUnlocked()); game.state.story.merchant = true; game.updateCounts(); });
    const tap = (id) => page.evaluate((id) => document.getElementById(id).click(), id);
    // Día de mercado (DEBUG): vienen todos, con farolillos, y sus encargos pagan más
    await page.evaluate(() => { for (const c of Object.values(game.clocks)) c.force = null; });
    await tap('dbg-market');
    await expect.poll(() => page.evaluate(() => game.farm.village.visitors.every((v) => v.open)), { timeout: 90_000 }).toBe(true);
    // (los encargos que pide ya en el mercado pagan más: si m1 los pidió antes de forzarlo, que pida otros)
    await page.evaluate(() => { const M = game.state.merchants.m1; if (!M.market) M.visit = -1; });
    await expect.poll(() => page.evaluate(() => [game.farm.village.marketG.visible, game.state.ordersFor(game.clocks.m1.visit, 'm1') && game.state.merchants.m1.market])).toEqual([true, true]);
    // El cartel del pueblo y el dock dicen cuántos hay
    await expect(page.locator('#sign-merchant')).toContainText('· 0'); // (el cartel: el nivel del pueblo)
    await expect(page.locator('#dock-merchant .dock-count')).toHaveText('8');
    // La nave madre vende, además, un exclusivo de esa visita (solo a ella)
    const ex = await page.evaluate(() => game.state.stock(game.clocks.mother.visit, 'mother').find((id) => !['fountain', 'statue', 'discoball', 'tree'].includes(id)));
    expect(ex).toBeTruthy();
    expect(await page.evaluate((ex) => { game.state.items.gold = 999; return [game.state.buy(game.clocks.mother.visit, ex, 'm0'), game.state.buy(game.clocks.mother.visit, ex, 'mother')]; }, ex)).toEqual([false, true]);
    await page.evaluate(() => game.openMerchant('m0'));
    // Nivel del pueblo: al llenarlo, sube al último (con su oro) y se quedan a vivir 9
    await page.evaluate(() => { game.state.village = game.allDecor.slice(); });
    await tap('dbg-medals');
    expect(await page.evaluate(() => { game.syncMerchantLife(false); return [game.state.villageLevel, game.state.villageLv, game.farm.village.residents.filter((r) => r.on).length]; })).toEqual([10, 10, 9]);
    // Celos: si a otro le tienes mucha más confianza, este paga más
    await page.evaluate(() => { game.state.merchants.m0.trust = 35; game.state.newOrders(game.clocks.m2.visit, 'm2'); });
    expect(await page.evaluate(() => game.state.merchants.m2.jealous)).toBe(true);
    expect(errors).toEqual([]);
});

test('pozo de los deseos: se echa una moneda de oro y sale una pieza de la armería que no tenías; sin oro o sin nada que pedir, no', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    await page.evaluate(() => { game.state.barn.open = true; game.updateCounts(); });
    // Su zona (la esquina de las vacas) con el pozo en medio, su cartel y su botón en el dock
    expect(await page.evaluate(() => game.farm.kindAt(135, 15).yard)).toBe(true);
    await expect(page.locator('#dock-well')).toBeVisible();
    // Sin oro no se tira
    await page.evaluate(() => { game.state.items.gold = 0; });
    await page.locator('#dock-well').click();
    await page.locator('#dock-well').click();
    await expect(page.locator('#well')).toBeVisible();
    await expect(page.locator('#well-wish')).toBeDisabled();
    // Con oro: el primero cuesta 15 y sale una pieza nueva (con su carta y ya en la armería)
    await page.evaluate(() => { game.state.items.gold = 15 * 12 + 5; game.openWell(); });
    await page.locator('#well-wish').click();
    await expect(page.locator('.well-card')).toBeVisible({ timeout: 15_000 });
    expect(await page.evaluate(() => [game.state.items.gold, game.state.arsenal.owned.length])).toEqual([15 * 11 + 5, 1]);
    // Puede repetir: la repetida no se suma y devuelve la mitad de lo que costó
    const got = await page.evaluate(() => {
        const S = game.state, p0 = S.arsenal.owned[0].split(':'), pool = S.wishPool(), i = pool.findIndex((p) => p.kind === p0[0] && p.id === p0[1]);
        S.items.gold = 17; // (el segundo deseo: 15 + 2 por la pieza que ya tiene)
        const total = pool.reduce((n, p) => n + p.tier.w, 0), before = pool.slice(0, i).reduce((n, p) => n + p.tier.w, 0);
        const r = S.wish(() => (before + 0.01) / total); // (la que ya tiene)
        return [r.dup, r.refund, S.items.gold, S.arsenal.owned.length];
    });
    expect(got).toEqual([true, 9, 9, 1]);
    expect(errors).toEqual([]);
});

test('prados de animales: cada nivel añade edificios típicos (vacas, ovejas y gallinas) y los animales no se meten en ellos', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    await page.evaluate(() => { for (const id of ['milk', 'wool', 'egg']) game.state.unlock(id, Date.now(), true); while (game.revealUnlocked()); });
    const shown = () => page.evaluate(() => ['milk', 'wool', 'egg'].map((id) => game.farm.fields[id].barn.filter((b) => b.root.visible).length));
    // Nivel 1: lo primero de cada uno (abrevadero, comedero, nidales)
    expect(await shown()).toEqual([1, 1, 1]);
    // Subiendo de nivel van saliendo más, hasta todos al máximo
    const up = (lv) => page.evaluate((lv) => { for (const id of ['milk', 'wool', 'egg']) { game.state.fields[id].level = lv; game.farm.setLevel(id, lv); } }, lv);
    await up(2);
    expect(await shown()).toEqual([3, 3, 3]);
    await up(4);
    expect(await shown()).toEqual(await page.evaluate(() => ['milk', 'wool', 'egg'].map((id) => game.farm.fields[id].barn.length)));
    // Ningún animal va a por un sitio dentro de un edificio
    await expect.poll(() => page.evaluate(() => ['milk', 'wool', 'egg'].every((id) => { const v = game.farm.fields[id]; return v.plants.every((s) => !s.goal || !v.spots.some((p) => Math.hypot(p.x - s.goal.x, p.z - s.goal.z) < p.r)); }))).toBe(true);
    expect(errors).toEqual([]);
});

test('dock: CAMPOS abre encima otra barra con los cultivos desbloqueados y tocar uno lleva la cámara a su campo', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    await page.evaluate(() => { game.state.unlock('tomato', Date.now(), true); while (game.revealUnlocked()); game.rig.focus(15, -15); });
    await page.locator('#dock-fields').click();
    await expect(page.locator('#fields-pop')).toBeVisible();
    await expect(page.locator('.dock-pop-btn')).toHaveText([/TRIGO/, /FICHAS/]);
    await page.locator('#pop-tomato').click();
    await expect(page.locator('#fields-pop')).toBeHidden();
    // (la cámara va al centro del campo, en su sitio del valle)
    const r = await page.evaluate(() => { const v = game.farm.views.find((q) => q.id === 'tomato').rect, w = game.farm.world(v.cx, 0, v.cz); return { cx: w.x, cz: w.z }; });
    await expect.poll(() => page.evaluate(() => [Math.round(game.rig.fx), Math.round(game.rig.fz)])).toEqual([Math.round(r.cx), Math.round(r.cz)]);
    // Tocar fuera lo cierra
    await page.locator('#dock-fields').click();
    await page.mouse.click(200, 200);
    await expect(page.locator('#fields-pop')).toBeHidden();
    expect(errors).toEqual([]);
});

test('el pueblo crece: lo comprado va solo a su sitio (de cine) y cada 5 cosas sube un nivel, con lo que construye; se guarda', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    // 9 cosas de otros mercaderes (nivel 1: la plaza de piedra) y oro para comprar la décima
    await page.evaluate(() => { const S = game.state; S.story.merchant = true; S.village = game.allDecor.filter((id) => !['gnome', 'flamingo', 'trophy', 'hedges', 'swings', 'birdbath'].includes(id)).slice(0, 9); S.items.gold = 100; game.syncMerchantLife(false); game.clocks.m0.force = 'here'; });
    expect(await page.evaluate(() => [game.state.villageLevel, game.farm.townLv, game.farm.village.houses.m0.on])).toEqual([1, 1, false]);
    // El plano: nada se pisa, y todo objeto tiene sitio desde el principio (y varias casas de cada tipo)
    expect(await page.evaluate(() => game.farm.village.audit())).toEqual([]);
    expect(await page.evaluate(() => game.allDecor.filter((id) => game.farm.village.firstLevel(id) !== 0))).toEqual([]);
    expect(await page.evaluate(() => ['chalet', 'row', 'block'].every((k) => game.farm.village.homes.filter((h) => h.kind === k).length >= 3))).toBe(true);
    await expect.poll(() => page.evaluate(() => game.farm.village.byId.m0.open), { timeout: 120_000 }).toBe(true);
    await page.evaluate(() => game.openMerchant('m0'));
    await page.locator('button[data-view="rare"]').click();
    await expect(page.locator('button[data-buy="gnome"]')).toContainText(/COMPRAR|BUY/);
    await page.locator('button[data-buy="gnome"]').click();
    // De cine: sin control, a su sitio y, como sube de nivel, otro plano con lo que construye
    await expect(page.locator('body')).toHaveClass(/cine/);
    await expect.poll(() => page.evaluate(() => game.townCine), { timeout: 30_000 }).toBe(null);
    await expect(page.locator('#merchant')).toBeVisible();
    expect(await page.evaluate(() => [game.state.villageLevel, game.state.villageLv, game.farm.townLv, game.farm.village.shown('gnome'), game.farm.village.houses.m0.on, game.farm.village.ringG.visible])).toEqual([2, 2, 2, true, true, false]);
    // La foto del nivel, en el álbum (a la derecha del reloj del día): una por nivel, las demás en blanco
    expect(await page.evaluate(() => Object.keys(game.albumGet()))).toEqual(['2']);
    await expect(page.locator('#btn-album')).toBeVisible();
    await expect(page.locator('#btn-album')).toHaveClass(/\bnew\b/); // (el punto rojo: foto nueva sin ver)
    await page.evaluate(() => document.getElementById('btn-album').click());
    await expect(page.locator('#btn-album')).not.toHaveClass(/\bnew\b/);
    await expect(page.locator('#album-grid figure')).toHaveCount(10);
    await expect(page.locator('#album-grid img')).toHaveCount(1);
    await page.evaluate(() => document.getElementById('album-close').click());
    await expect(page.locator('#album')).toBeHidden();
    // La hoja del pueblo: 10 niveles, 2 conseguidos
    await page.locator('#merchant-tabs [data-tab="town"]').click();
    await expect(page.locator('.tw-step')).toHaveCount(10);
    await expect(page.locator('.tw-step.done')).toHaveCount(2);
    // Se guarda
    await page.reload();
    await expect.poll(() => page.evaluate(() => window.game && game.state.village.length)).toBe(10);
    expect(errors).toEqual([]);
});

test('regresiones: el rodeo se ve en el mapa, la rueda sobre el menú no mueve el mapa y los botones del menú no se rehacen solos', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    // El rodeo (su parcela está desplazada en el valle): sus caballos salen y se ven
    await page.evaluate(() => { game.state.unlock('tomato', Date.now(), true); while (game.revealUnlocked()); game.select(null); });
    await page.evaluate(() => { const r = game.farm.views.find((v) => v.id === 'tomato').rect; game.rig.focus(r.cx, r.cz); });
    await expect.poll(() => page.evaluate(() => {
        const v = game.farm.views.find((x) => x.id === 'tomato');
        return v.plants.length > 0 && !!v.ring && v.plants[0].cow.g.scale.x;
    }), { timeout: 20_000 }).toBeGreaterThan(0.05);
    // El menú del pueblo: la rueda encima no cambia el zoom del mapa
    await page.evaluate(() => { game.state.story.merchant = true; game.openMerchant('m0'); });
    await expect(page.locator('#merchant')).toBeVisible();
    const z0 = await page.evaluate(() => game.rig.zoomTarget);
    const box = await page.locator('#merchant-tabs').boundingBox();
    await page.mouse.move(box.x + 20, box.y + 10);
    await page.mouse.wheel(0, 400);
    expect(await page.evaluate(() => game.rig.zoomTarget)).toBe(z0);
    // Sus botones siguen siendo los mismos pasado un rato (no se rehacen si nada cambia)
    await page.evaluate(() => { window.__tab = document.querySelector('#merchant-tabs [data-tab="m1"]'); });
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => window.__tab.isConnected || window.__tab === document.querySelector('#merchant-tabs [data-tab="m1"]'))).toBe(true);
    expect(errors).toEqual([]);
});

test('recargar todas las torretas desde la fila de cultivos: las que dé el oro, las vacías primero', { tag: '@full' }, async ({ page }) => {
    const errors = watchErrors(page);
    await openFarm(page);
    await page.evaluate(() => {
        const S = game.state;
        for (const id of ['wheat', 'tomato']) { S.unlock(id, Date.now(), true); S.fields[id].turrets = true; S.fields[id].ammo = 0; }
        while (game.revealUnlocked());
        S.items.gold = 4; // (da para la del trigo (1), no para la del rodeo (18))
        game.updateCounts();
    });
    await page.locator('#dock-fields').click();
    await page.locator('#pop-reload-all').click();
    expect(await page.evaluate(() => [game.state.fields.wheat.ammo > 0 || game.state.fields.tomato.ammo > 0, game.state.fields.wheat.ammo > 0 && game.state.fields.tomato.ammo > 0, game.state.items.gold])).toEqual([true, false, 3]);
    expect(errors).toEqual([]);
});

test('zoom con la rueda desde la vista de MAPA: el punto bajo el ratón no se mueve de él', { tag: '@full' }, async ({ page }) => {
    await openFarm(page);
    await page.mouse.move(900, 250);
    await page.evaluate(() => document.getElementById('btn-map').click());
    await expect.poll(() => page.evaluate(() => Math.abs(game.rig.zoom - game.rig.zoomTarget))).toBeLessThan(1e-3);
    // El punto del suelo bajo el ratón
    const P = await page.evaluate(() => {
        const c = game.rig.camera;
        const v = c.position.clone().set(900 / innerWidth * 2 - 1, 1 - 250 / innerHeight * 2, 0.5).unproject(c).sub(c.position).normalize();
        const t = (game.rig.y - c.position.y) / v.y;
        return [c.position.x + v.x * t, game.rig.y, c.position.z + v.z * t];
    });
    const at = () => page.evaluate((P) => {
        const v = game.rig.camera.position.clone().set(...P).project(game.rig.camera);
        return Math.hypot((v.x * 0.5 + 0.5) * innerWidth - 900, (0.5 - v.y * 0.5) * innerHeight - 250);
    }, P);
    for (let i = 0; i < 6; i++) {
        await page.mouse.wheel(0, -100);
        await frames(page, 2);
        expect(await at()).toBeLessThan(8); // (también a mitad del zoom, no solo al acabar)
    }
    await expect.poll(() => page.evaluate(() => Math.abs(game.rig.zoom - game.rig.zoomTarget))).toBeLessThan(1e-3);
    expect(await at()).toBeLessThan(8);
});

test('arrastrar el mapa a mitad de un zoom con la rueda también lo mueve', { tag: '@full' }, async ({ page }) => {
    await openFarm(page);
    await page.mouse.move(640, 360);
    await page.mouse.wheel(0, -300);
    await frames(page, 1);
    const x0 = await page.evaluate(() => game.rig.x);
    await page.mouse.down();
    await page.mouse.move(400, 360, { steps: 4 });
    await frames(page, 2);
    expect(await page.evaluate(() => game.rig.anchor !== null)).toBe(true); // (aún haciendo zoom)
    await page.mouse.up();
    expect(await page.evaluate(() => game.rig.x)).toBeGreaterThan(x0 + 1); // (arrastrar a la izquierda: la vista va a la derecha)
});
