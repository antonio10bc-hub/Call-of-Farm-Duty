// Graba las escenas del trailer: juega el juego de verdad con un reloj virtual (clock.js) y guarda
// cada fotograma (1/30 s de juego) en JPG, más lo que suena en cada uno (sfx.json).
//
//   node scripts/trailer/record.mjs [--scenes archivo.mjs] [--only hook,map] [--out trailer-out/scenes] [--size 1280x720] [--scale 1.5]
//
// Cada escena va en su carpeta (out/<escena>/00000.jpg...). Las escenas están en scenes.mjs.
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), opt = {};
for (let i = 0; i < args.length; i++) opt[args[i].replace(/^--/, '')] = args[++i];
const out = opt.out || 'trailer-out/scenes';
const [W, H] = (opt.size || '1280x720').split('x').map(Number);
// (--scenes otro.mjs: otro archivo de escenas, p. ej. las de redes en scripts/social/scenes.mjs)
const { SCENES } = await import(opt.scenes ? new URL(opt.scenes, `file://${process.cwd()}/`).href : './scenes.mjs');
const only = opt.only ? opt.only.split(',') : Object.keys(SCENES);
const FPS = +(opt.fps || 60);

const PORT = 3400 + Math.floor(Math.random() * 400);
const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let k = 0; k < 50; k++) {
    try { await fetch(`http://localhost:${PORT}/`); break; } catch { await new Promise((r) => setTimeout(r, 100)); }
}

// En el Mac, con la GPU de verdad (como las pruebas); si no, WebGL por software
const GPU = process.platform === 'darwin' && !process.env.PW_CHROMIUM;
const browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM || undefined,
    ...(GPU ? { channel: 'chromium' } : {}),
    args: GPU ? ['--use-angle=metal'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const clock = readFileSync(join(HERE, 'clock.js'), 'utf8');

for (const name of only) {
    const scene = SCENES[name];
    if (!scene) { console.error('no existe la escena', name); continue; }
    const t0 = Date.now();
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: +(opt.scale || 1.5), locale: 'en-US' });
    page.on('pageerror', (e) => console.error(`[${name}] pageerror:`, e.message));
    await page.addInitScript(clock);
    // En inglés (el idioma elegido se guarda aparte de los ajustes)
    await page.addInitScript(() => {
        try {
            localStorage.setItem('cofd.lang', 'en');
            // (sin la vista térmica del misil: en un tráiler no se entiende)
            const s = JSON.parse(localStorage.getItem('cofd.settings') || '{}');
            s.artThermal = false;
            localStorage.setItem('cofd.settings', JSON.stringify(s));
        } catch {}
    });
    await page.goto(`http://localhost:${PORT}/?test&hq&fx&trailer`);
    await page.evaluate(() => window.__hookAudio());
    // (el modo prueba limita a 30 fps: se graba a FPS)
    await page.evaluate(async (fps) => { (await import('/src/config.js')).CONFIG.test.fps = fps; }, FPS);

    const dir = join(out, name);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    let n = 0;
    const markers = {};
    const step = (frames = 1) => page.evaluate(([k, ms]) => { for (let i = 0; i < k; i++) window.__step(ms); return window.__frame; }, [frames, 1000 / FPS]);
    const capOf = {}; // fotograma del reloj virtual → fotograma grabado
    const rec = {
        page,
        W, H,
        // avanza sin grabar (preparar la escena)
        skip: async (sec) => step(Math.round(sec * FPS)),
        // graba sec segundos
        take: async (sec) => {
            for (let i = 0, k = Math.round(sec * FPS); i < k; i++) {
                capOf[(await step(1)) - 1] = n;
                await page.screenshot({ path: join(dir, `${String(n++).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 92 });
            }
        },
        // avanza (grabando o no) hasta que se cumpla la condición; devuelve si se cumplió
        until: async (fn, maxSec = 20, record = true, arg) => {
            for (let i = 0, k = Math.round(maxSec * FPS); i < k; i++) {
                if (await page.evaluate(fn, arg)) return true;
                if (record) await rec.take(1 / FPS);
                else await step(1);
            }
            console.warn(`[${name}] no se cumplió a tiempo:`, String(fn).slice(0, 100));
            return false;
        },
        // marca el fotograma actual (p. ej. «disparo») para el montaje
        mark: (label) => { (markers[label] = markers[label] || []).push(n); },
        get frame() { return n; },
        fps: FPS,
        eval: (fn, arg) => page.evaluate(fn, arg),
    };
    await rec.until(() => window.game && game.farm && game.farm.introT > 2.5, 120, false);
    // Cada explosión sacude la cámara del tráiler
    await page.evaluate(() => {
        const sn = game.sniper, blast = sn.blast.bind(sn);
        sn.blast = (...a) => { window.trailer.shake = Math.max(window.trailer.shake, 0.18); return blast(...a); };
    });
    try {
        await scene(rec);
    } catch (e) {
        console.error(`[${name}] falló:`, e.message);
    }
    // (lo que suena mientras se prepara la escena, sin grabar, no cuenta)
    const sfx = (await page.evaluate(() => window.__sfx)).filter((s) => capOf[s.f] !== undefined).map((s) => ({ ...s, f: capOf[s.f] }));
    writeFileSync(join(dir, 'scene.json'), JSON.stringify({ frames: n, fps: FPS, markers, sfx, theme: scene.theme || null }, null, 1));
    console.log(`${name}: ${n} fotogramas (${(n / FPS).toFixed(1)} s) en ${((Date.now() - t0) / 1000).toFixed(0)} s, ${sfx.length} sonidos`);
    await page.close();
}
await browser.close();
process.exit(0);
