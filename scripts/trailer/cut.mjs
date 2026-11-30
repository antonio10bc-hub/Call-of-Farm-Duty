// Monta el trailer a partir de las escenas grabadas (record.mjs) y del montaje (edit.mjs):
//   1. los fotogramas, en orden (con su velocidad y sus congelados)
//   2. los rótulos, el logo y la tarjeta final: con el CSS del juego, en PNG transparentes
//   3. la banda sonora: la música del juego (cambia de tema en cada corte, como al jugar) y cada
//      efecto que sonó en la grabación, en su fotograma; renderizada sin conexión
//   4. todo junto en MP4 (1920×1080, H.264 + AAC), listo para Steam
//
//   FFMPEG=/ruta/a/ffmpeg node scripts/trailer/cut.mjs [--in trailer-out/scenes] [--out trailer-out]
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, readFileSync, writeFileSync, linkSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { EDIT, FPS, BAR } from './edit.mjs';

const args = process.argv.slice(2), opt = {};
for (let i = 0; i < args.length; i++) opt[args[i].replace(/^--/, '')] = args[++i];
const IN = opt.in || 'trailer-out/scenes', OUT = opt.out || 'trailer-out';
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const pad = (n) => String(n).padStart(5, '0');

// ---------- 1. Los fotogramas ----------
const scene = {};
const load = (s) => (scene[s] = scene[s] || JSON.parse(readFileSync(join(IN, s, 'scene.json'), 'utf8')));
const FR = join(OUT, 'cut', 'frames');
rmSync(join(OUT, 'cut'), { recursive: true, force: true });
mkdirSync(FR, { recursive: true });
let n = 0, bars = 0;
const plan = []; // cada corte: dónde empieza (s), cuántos fotogramas, su escena...
for (const c of EDIT.clips) {
    // (a compás: el corte cae donde toca aunque los fotogramas se redondeen)
    const start = n;
    let len;
    if (c.bars) { bars += c.bars; len = Math.round(bars * BAR * FPS) - start; }
    else if (c.to !== undefined) len = Math.floor((c.to - c.from) / (c.speed || 1));
    else len = Math.round(c.sec * FPS);
    const speed = c.speed || 1;
    const p = { ...c, start, len, t: start / FPS };
    if (!c.card) {
        const S = load(c.scene);
        for (let i = 0; i < len; i++) {
            const f = Math.min(S.frames - 1, c.from + Math.floor(i * speed));
            linkSync(join(IN, c.scene, `${pad(f)}.jpg`), join(FR, `${pad(n++)}.jpg`));
        }
        // lo que sonó en ese tramo, en su sitio del trailer
        p.sfx = S.sfx.filter((s) => s.f >= c.from && s.f < c.from + len * speed).map((s) => ({ t: p.t + (s.f - c.from) / speed / FPS, m: s.m, a: s.a }));
    } else {
        // (la tarjeta final la tapa entera el rótulo: debajo, el último fotograma)
        for (let i = 0; i < len; i++) linkSync(join(FR, `${pad(start - 1)}.jpg`), join(FR, `${pad(n++)}.jpg`));
        p.sfx = [];
    }
    plan.push(p);
}
const TOTAL = n, DUR = TOTAL / FPS;
console.log(`montaje: ${plan.length} cortes, ${TOTAL} fotogramas (${DUR.toFixed(1)} s)`);
for (const p of plan) console.log(`  ${p.t.toFixed(2).padStart(6)} s  ${(p.card ? 'TARJETA' : p.scene).padEnd(9)} ${(p.len / FPS).toFixed(2)} s`);

// ---------- El servidor y el navegador (rótulos y sonido) ----------
const PORT = 3400 + Math.floor(Math.random() * 400);
const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let k = 0; k < 50; k++) {
    try { await fetch(`http://localhost:${PORT}/`); break; } catch { await new Promise((r) => setTimeout(r, 100)); }
}
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });

// ---------- 2. Los rótulos ----------
const logo = plan.find((p) => p.logo), card = plan.find((p) => p.card);
const items = [
    ...EDIT.text.map((x) => ({ kind: 'stage', from: x.at, to: x.at + (x.big ? 2.7 : 2.2), ...x })),
    { kind: 'logo', from: logo.t, to: logo.t + logo.len / FPS },
    { kind: 'card', from: card.t, to: DUR + 1 },
];
const OV = join(OUT, 'cut', 'overlay');
mkdirSync(OV, { recursive: true });
{
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
    await page.goto(`http://localhost:${PORT}/fonts/OFL.txt`);
    await page.setContent(`<!doctype html><html lang="en"><head><base href="http://localhost:${PORT}/">
<link rel="stylesheet" href="style.css">
<style>
    html, body { background: transparent !important; }
    #logo { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 34px; }
    #logo .big-sign { transform: scale(1.6); margin-bottom: 40px; }
    #logo .title-sign { animation: signSwing 2.4s steps(4) infinite, logoIn .3s steps(3) both; }
    @keyframes logoIn { 0% { scale: .3; } 66% { scale: 1.12; } 100% { scale: 1; } }
    .tagline { font-size: 16px; color: var(--ink); background: var(--yellow); padding: 10px 14px; border: 4px solid var(--ink); box-shadow: 5px 5px 0 rgba(42, 26, 14, .5); animation: tagIn .9s steps(1) both; }
    @keyframes tagIn { 0%, 40% { opacity: 0; } 100% { opacity: 1; } }
    #card { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 30px;
        background: #6fae48 repeating-conic-gradient(rgba(42, 26, 14, .08) 0 25%, transparent 0 50%) 0 0 / 16px 16px; }
    #card .big-sign { transform: scale(1.3); margin-bottom: 30px; }
    .cta { font-size: 22px; color: var(--ink); background: var(--yellow); padding: 14px 18px; border: 4px solid var(--ink); box-shadow: 0 6px 0 var(--ink); transform: rotate(-1deg); }
    .url { font-size: 15px; color: #fff; background: var(--ink); padding: 10px 14px; border: 3px solid #fff; }
    .stage { opacity: 0; }
    .stage .stage-sub { font-size: 12px; }
</style></head><body><div id="root"></div></body></html>`);
    // (los iconos de píxel del juego, como la diana de la O, son variables CSS que pone el juego al cargar)
    await page.evaluate(async () => { (await import('/src/ui/PixelArt.js')).installPixelSprites(); await document.fonts.ready; });
    const sign = `<div class="big-sign"><div class="title-sign"><div class="ts-top"><span>C</span><span>A</span><span>L</span><span>L</span>&nbsp;<i class="ts-scope"></i><span>F</span></div><div class="ts-main"><span>F</span><span>A</span><span>R</span><span>M</span>&nbsp;<span>D</span><span>U</span><span>T</span><span>Y</span></div></div></div>`;
    const html = {
        logo: `<div id="logo">${sign}<div class="tagline">${EDIT.cta}</div></div>`,
        card: `<div id="card">${sign}<div class="cta">${EDIT.cta}</div><div class="url">${EDIT.url}</div></div>`,
    };
    let blank = null;
    for (let i = 0; i < TOTAL; i++) {
        const t = i / FPS, on = items.filter((x) => t >= x.from && t < x.to);
        const file = join(OV, `${pad(i)}.png`);
        if (!on.length && blank) { linkSync(blank, file); continue; }
        await page.evaluate(([on, t, html]) => {
            const root = document.getElementById('root');
            root.innerHTML = '';
            for (const x of on) {
                const el = document.createElement('div');
                if (x.kind === 'stage') {
                    el.className = `stage show${x.big ? ' big' : ''}`;
                    el.innerHTML = `<div class="stage-name"></div>${x.sub ? '<div class="stage-sub"></div>' : ''}`;
                    el.querySelector('.stage-name').textContent = x.name;
                    if (x.sub) el.querySelector('.stage-sub').textContent = x.sub;
                } else el.innerHTML = html[x.kind];
                root.appendChild(el);
                // cada animación, en su instante (las de CSS del juego, a mano)
                for (const a of el.getAnimations({ subtree: true })) { a.pause(); a.currentTime = (t - x.from) * 1000; }
            }
        }, [on, t, html]);
        await page.screenshot({ path: file, omitBackground: true });
        if (!on.length) blank = file;
    }
    await page.close();
    console.log('rótulos: listos');
}

// ---------- 3. La banda sonora ----------
{
    const events = plan.flatMap((p) => p.sfx);
    // el logo entra con un disparo y la fanfarria de logro
    events.push({ t: logo.t, m: 'play', a: ['snipe', 0] }, { t: logo.t + 0.05, m: 'play', a: ['achievement', 0] });
    const themes = plan.map((p) => ({ t: p.t, theme: p.theme }));
    const nuke = plan.find((p) => p.duck !== undefined);
    const duck = nuke ? { at: nuke.t + (nuke.duck - nuke.from) / FPS, back: plan[plan.indexOf(nuke) + 1].t } : null;
    const page = await browser.newPage();
    await page.goto(`http://localhost:${PORT}/fonts/OFL.txt`);
    const b64 = await page.evaluate(async ({ events, themes, duck, total }) => {
        const { Sfx } = await import('/src/core/Audio.js');
        const { Music } = await import('/src/core/Music.js');
        const { THEMES } = await import('/src/content/music.js');
        const SR = 48000, ctx = new OfflineAudioContext(2, Math.ceil(SR * total), SR), s = new Sfx();
        s.init(ctx);
        Object.defineProperty(s, 'ok', { value: true });
        // La música: desde el primer instante y a tope (en el juego entra poco a poco)
        const m = new Music(s);
        m.start(THEMES[themes[0].theme]);
        clearInterval(m.timer);
        m.next = 0;
        const g = m.bus.gain, V = 0.42;
        g.cancelScheduledValues(0);
        g.setValueAtTime(V, 0);
        for (const th of themes.slice(1)) { m.fill(th.t - 0.03); m.set(THEMES[th.theme]); }
        m.fill(total);
        // Silencio en el fogonazo de la nuclear; vuelve con las islas. Al final, se apaga.
        if (duck) {
            g.setValueAtTime(V, duck.at - 0.05);
            g.linearRampToValueAtTime(0, duck.at + 0.1);
            g.setValueAtTime(0, duck.back - 0.05);
            g.linearRampToValueAtTime(V, duck.back + 0.4);
        }
        g.setValueAtTime(V, total - 1.6);
        g.linearRampToValueAtTime(0, total - 0.1);
        // Los efectos, cada uno en su instante (agrupados por bloque de render)
        const Q = 128 / SR, at = new Map();
        for (const e of events) {
            const k = Math.max(1, Math.round(e.t / Q));
            if (!at.has(k)) at.set(k, []);
            at.get(k).push(e);
        }
        for (const [k, list] of at) ctx.suspend(k * Q).then(() => {
            for (const e of list) { try { s[e.m](...e.a); } catch (err) { console.error(e.m, e.a, err.message); } }
            ctx.resume();
        });
        const buf = await ctx.startRendering();
        // WAV de 16 bits estéreo
        const N = buf.length, dv = new DataView(new ArrayBuffer(44 + N * 4));
        const w = (o, str) => [...str].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
        w(0, 'RIFF'); dv.setUint32(4, 36 + N * 4, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true);
        dv.setUint32(24, SR, true); dv.setUint32(28, SR * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, N * 4, true);
        const L = buf.getChannelData(0), R = buf.getChannelData(1);
        for (let i = 0; i < N; i++) {
            dv.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true);
            dv.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true);
        }
        let str = '';
        const u8 = new Uint8Array(dv.buffer);
        for (let i = 0; i < u8.length; i += 0x8000) str += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
        return btoa(str);
    }, { events, themes, duck, total: DUR });
    writeFileSync(join(OUT, 'cut', 'audio.wav'), Buffer.from(b64, 'base64'));
    await page.close();
    console.log(`sonido: ${events.length} efectos y ${new Set(themes.map((x) => x.theme)).size} temas`);
}
await browser.close();

// ---------- 4. El vídeo ----------
const mp4 = join(OUT, 'call-of-farm-duty-trailer.mp4');
execFileSync(FFMPEG, ['-y', '-loglevel', 'error',
    '-framerate', String(FPS), '-i', join(FR, '%05d.jpg'),
    '-framerate', String(FPS), '-i', join(OV, '%05d.png'),
    '-i', join(OUT, 'cut', 'audio.wav'),
    '-filter_complex', '[0:v][1:v]overlay=format=auto,format=yuv420p[v]',
    '-map', '[v]', '-map', '2:a',
    // (el sonido, algo comprimido y a -16 LUFS con techo de -1,5 dB: lo normal en YouTube y Steam)
    '-af', 'acompressor=threshold=-20dB:ratio=3:attack=5:release=150:makeup=4,alimiter=limit=0.8:level=false,loudnorm=I=-16:TP=-1.5:LRA=14', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-profile:v', 'high', '-r', String(FPS),
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', '-shortest', mp4], { stdio: 'inherit' });
console.log(`→ ${mp4}`);
process.exit(0);
