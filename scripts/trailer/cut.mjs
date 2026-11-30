// Monta el tráiler a partir de las escenas grabadas (record.mjs) y del montaje (edit.mjs):
//   1. los fotogramas, en orden (con sus congelados)
//   2. los textos y la tarjeta final, con el CSS del juego, en PNG transparentes
//   3. el sonido: la canción (edit.mjs: MUSIC), la música de la granja del juego en el arranque,
//      cada efecto que sonó en la grabación en su fotograma y, sintetizados aquí, el rayado de
//      disco, un golpe grave en cada disparo y explosión y el crescendo de la cuenta atrás
//   4. todo junto en MP4 (1920×1080, 60 fps, H.264 + AAC a -14 LUFS)
//
//   FFMPEG=/ruta/a/ffmpeg node scripts/trailer/cut.mjs --music /ruta/chicken-hut-bluegrass.mp3
//          [--in trailer-out/scenes] [--out trailer-out]
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, readFileSync, writeFileSync, linkSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { EDIT, FPS, MUSIC } from './edit.mjs';

const args = process.argv.slice(2), opt = {};
for (let i = 0; i < args.length; i++) opt[args[i].replace(/^--/, '')] = args[++i];
const IN = opt.in || 'trailer-out/scenes', OUT = opt.out || 'trailer-out';
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
if (!opt.music) throw new Error(`falta --music (la canción: ${MUSIC.file})`);
const pad = (n) => String(n).padStart(5, '0');

// ---------- 1. Los fotogramas ----------
const scene = {};
const load = (s) => (scene[s] = scene[s] || JSON.parse(readFileSync(join(IN, s, 'scene.json'), 'utf8')));
const FR = join(OUT, 'cut', 'frames');
rmSync(join(OUT, 'cut'), { recursive: true, force: true });
mkdirSync(FR, { recursive: true });
let n = 0, t = 0;
const plan = [];
for (const c of EDIT.clips) {
    const S = load(c.scene);
    let base = c.from;
    if (c.at) {
        // (sfx:boom: el primer fotograma en el que suena ese efecto)
        const m = c.at.startsWith('sfx:') ? S.sfx.filter((x) => x.a && x.a[0] === c.at.slice(4)).map((x) => x.f) : S.markers[c.at];
        if (!m || !m.length) throw new Error(`${c.scene}: no hay marca «${c.at}»`);
        base = m[0] + Math.round((c.off || 0) * S.fps);
    }
    const start = n;
    t += c.sec;
    const len = Math.round(t * FPS) - start; // (a tiempo: los cortes caen donde toca)
    for (let i = 0; i < len; i++) {
        const f = Math.max(0, Math.min(S.frames - 1, base + (c.freeze ? 0 : i)));
        linkSync(join(IN, c.scene, `${pad(f)}.jpg`), join(FR, `${pad(n++)}.jpg`));
    }
    const p = { ...c, start, len, t: start / FPS, base };
    p.sfx = c.freeze || c.audio === false ? [] : S.sfx.filter((s) => s.f >= base && s.f < base + len).map((s) => ({ t: p.t + (s.f - base) / FPS, m: s.m, a: s.a }));
    plan.push(p);
}
const TOTAL = n, DUR = TOTAL / FPS;
console.log(`montaje: ${plan.length} cortes, ${TOTAL} fotogramas (${DUR.toFixed(2)} s)`);
for (const p of plan) console.log(`  ${p.t.toFixed(2).padStart(6)} s  ${p.scene.padEnd(12)} ${(p.len / FPS).toFixed(2)} s${p.freeze ? ' (quieto)' : ''}`);

// ---------- El servidor y el navegador ----------
const PORT = 3400 + Math.floor(Math.random() * 400);
const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let k = 0; k < 50; k++) {
    try { await fetch(`http://localhost:${PORT}/`); break; } catch { await new Promise((r) => setTimeout(r, 100)); }
}
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });

// ---------- 2. Los textos y la tarjeta final ----------
const card = plan.find((p) => p.card);
const items = [
    ...EDIT.text.map((x) => ({ kind: 'text', ...x })),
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
    /* Los textos: el rótulo del juego (tinta y borde blanco), grande y abajo */
    .tt { position: fixed; left: 0; right: 0; bottom: 15%; display: flex; justify-content: center; }
    .tt b { font-size: 46px; font-weight: 400; color: #fff; background: var(--ink); padding: 16px 22px; border: 6px solid #fff;
        transform: rotate(-2deg); box-shadow: 8px 8px 0 rgba(42, 26, 14, .55); animation: ttIn .2s steps(2) both; white-space: nowrap; }
    @keyframes ttIn { 0% { scale: .6; } 50% { scale: 1.1; } 100% { scale: 1; } }
    /* La tarjeta final: sobre la granja, algo oscurecida */
    #card { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 34px;
        background: rgba(42, 26, 14, .45); animation: cardBg .3s steps(3) both; }
    @keyframes cardBg { 0% { background: rgba(255, 255, 255, .9); } 100% { background: rgba(42, 26, 14, .45); } }
    #card .big-sign { transform: scale(1.5); margin-bottom: 44px; }
    #card .title-sign { animation: signSwing 2.4s steps(4) infinite, logoIn .3s steps(3) both; }
    @keyframes logoIn { 0% { scale: .3; } 66% { scale: 1.12; } 100% { scale: 1; } }
    .cta { font-size: 24px; color: var(--ink); background: var(--yellow); padding: 14px 20px; border: 5px solid var(--ink); box-shadow: 0 7px 0 var(--ink);
        transform: rotate(-1deg); animation: late .5s steps(1) both; }
    .url { font-size: 15px; color: #fff; background: var(--ink); padding: 10px 14px; border: 3px solid #fff; animation: late .7s steps(1) both; }
    @keyframes late { 0%, 60% { opacity: 0; } 100% { opacity: 1; } }
</style></head><body><div id="root"></div></body></html>`);
    // (los iconos de píxel del juego, como la diana de la O del título, los pone el juego al cargar)
    await page.evaluate(async () => { (await import('/src/ui/PixelArt.js')).installPixelSprites(); await document.fonts.ready; });
    const sign = `<div class="big-sign"><div class="title-sign"><div class="ts-top"><span>C</span><span>A</span><span>L</span><span>L</span>&nbsp;<i class="ts-scope"></i><span>F</span></div><div class="ts-main"><span>F</span><span>A</span><span>R</span><span>M</span>&nbsp;<span>D</span><span>U</span><span>T</span><span>Y</span></div></div></div>`;
    const cardHtml = `<div id="card">${sign}<div class="cta">${EDIT.cta}</div><div class="url">${EDIT.url}</div></div>`;
    let blank = null;
    for (let i = 0; i < TOTAL; i++) {
        const tt = i / FPS, on = items.filter((x) => tt >= x.from && tt < x.to);
        const file = join(OV, `${pad(i)}.png`);
        if (!on.length && blank) { linkSync(blank, file); continue; }
        await page.evaluate(([on, tt, cardHtml]) => {
            const root = document.getElementById('root');
            root.innerHTML = '';
            for (const x of on) {
                const el = document.createElement('div');
                if (x.kind === 'text') { el.className = 'tt'; el.innerHTML = '<b></b>'; el.firstChild.textContent = x.name; }
                else el.innerHTML = cardHtml;
                root.appendChild(el);
                for (const a of el.getAnimations({ subtree: true })) { a.pause(); a.currentTime = (tt - x.from) * 1000; }
            }
        }, [on, tt, cardHtml]);
        await page.screenshot({ path: file, omitBackground: true });
        if (!on.length) blank = file;
    }
    await page.close();
    console.log('textos: listos');
}

// ---------- 3. El sonido ----------
{
    const events = plan.flatMap((p) => p.sfx);
    // la tarjeta entra con un disparo y la fanfarria de logro
    events.push({ t: card.t, m: 'play', a: ['snipe', 0] }, { t: card.t + 0.04, m: 'play', a: ['achievement', 0] }, ...(EDIT.sfx || []));
    const boom = plan.find((p) => p.at === 'boom' && !p.freeze);
    const song = readFileSync(opt.music).toString('base64');
    const page = await browser.newPage();
    await page.goto(`http://localhost:${PORT}/fonts/OFL.txt`);
    const b64 = await page.evaluate(async ({ events, total, song, parts, scratch, riser, inhale, boomT }) => {
        const { Sfx } = await import('/src/core/Audio.js');
        const { Music } = await import('/src/core/Music.js');
        const { THEMES } = await import('/src/content/music.js');
        const SR = 48000, ctx = new OfflineAudioContext(2, Math.ceil(SR * total), SR), s = new Sfx();
        s.init(ctx);
        Object.defineProperty(s, 'ok', { value: true });
        const out = ctx.destination;
        // La música de la granja del juego, solo en el arranque (se corta con el rayado)
        const m = new Music(s);
        m.start(THEMES.farm);
        clearInterval(m.timer);
        m.next = 0;
        m.bus.gain.cancelScheduledValues(0);
        m.bus.gain.setValueAtTime(0.5, 0);
        m.bus.gain.setValueAtTime(0.5, scratch);
        m.bus.gain.linearRampToValueAtTime(0, scratch + 0.03);
        m.fill(scratch + 0.5);
        // La canción, en sus trozos (cortes secos, con 10 ms para no chasquear; el último se apaga)
        const bytes = Uint8Array.from(atob(song), (c) => c.charCodeAt(0));
        const buf = await ctx.decodeAudioData(bytes.buffer);
        for (const P of parts) {
            const { from: a, to: b, at } = P, fi = P.fadeIn || 0.01, fo = P.fadeOut || 0.01, V = 0.62;
            const src = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
            src.buffer = buf;
            f.type = 'lowpass';
            f.frequency.value = 20000;
            if (P.lowpass) {
                // (la canción se apaga: se le van quitando los agudos y algo de volumen)
                const [t0, t1, f0, f1] = P.lowpass;
                f.frequency.setValueAtTime(f0, t0);
                f.frequency.exponentialRampToValueAtTime(f1, t1);
            }
            g.gain.setValueAtTime(0, a);
            g.gain.linearRampToValueAtTime(V, a + fi);
            if (P.lowpass) { g.gain.setValueAtTime(V, P.lowpass[0]); g.gain.linearRampToValueAtTime(V * 0.7, b - fo); }
            else g.gain.setValueAtTime(V, b - fo);
            g.gain.linearRampToValueAtTime(0, b);
            src.connect(f).connect(g).connect(out);
            src.start(a, at, b - a + 0.05);
        }
        // Síntesis propia: ruido, golpes graves, rayado y crescendo
        const noise = (() => { const b = ctx.createBuffer(1, SR * 4, SR), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
        const thump = (t0, f0, f1, dur, vol) => {
            const o = ctx.createOscillator(), g = ctx.createGain();
            o.frequency.setValueAtTime(f0, t0);
            o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
            g.gain.setValueAtTime(vol, t0);
            g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
            o.connect(g).connect(out);
            o.start(t0);
            o.stop(t0 + dur + 0.05);
        };
        const hiss = (t0, dur, vol, type, f0, f1, q = 0.8) => {
            const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
            src.buffer = noise;
            f.type = type;
            f.Q.value = q;
            f.frequency.setValueAtTime(f0, t0);
            f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
            g.gain.setValueAtTime(vol, t0);
            g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
            src.connect(f).connect(g).connect(out);
            src.start(t0);
            src.stop(t0 + dur + 0.05);
        };
        // rayado de disco: tres arrastres de la aguja (agudo-grave-agudo)
        for (const [a, d, f0, f1] of [[0, 0.09, 2600, 500], [0.09, 0.07, 500, 1800], [0.16, 0.05, 1800, 300]]) {
            hiss(scratch + a, d, 0.7, 'bandpass', f0, f1, 3);
            const o = ctx.createOscillator(), g = ctx.createGain();
            o.type = 'sawtooth';
            o.frequency.setValueAtTime(f0 / 4, scratch + a);
            o.frequency.exponentialRampToValueAtTime(f1 / 4, scratch + a + d);
            g.gain.setValueAtTime(0.12, scratch + a);
            g.gain.exponentialRampToValueAtTime(0.001, scratch + a + d);
            o.connect(g).connect(out);
            o.start(scratch + a);
            o.stop(scratch + a + d + 0.02);
        }
        // crescendo de la cuenta atrás: ruido y una nota que suben hasta el silencio
        {
            const [a, b] = riser, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
            src.buffer = noise; src.loop = true;
            f.type = 'bandpass'; f.Q.value = 2;
            f.frequency.setValueAtTime(250, a);
            f.frequency.exponentialRampToValueAtTime(5000, b);
            g.gain.setValueAtTime(0.0001, a);
            g.gain.exponentialRampToValueAtTime(0.35, b - 0.02);
            g.gain.linearRampToValueAtTime(0, b);
            src.connect(f).connect(g).connect(out);
            src.start(a); src.stop(b + 0.05);
            const o = ctx.createOscillator(), og = ctx.createGain();
            o.type = 'sawtooth';
            o.frequency.setValueAtTime(110, a);
            o.frequency.exponentialRampToValueAtTime(880, b);
            og.gain.setValueAtTime(0.0001, a);
            og.gain.exponentialRampToValueAtTime(0.06, b - 0.02);
            og.gain.linearRampToValueAtTime(0, b);
            o.connect(og).connect(out);
            o.start(a); o.stop(b + 0.05);
        }
        // la inspiración: aire que crece (de grave a agudo) hasta el golpe, sin corte seco
        if (inhale) {
            const [a, b] = inhale, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
            src.buffer = noise;
            f.type = 'bandpass'; f.Q.value = 1.2;
            f.frequency.setValueAtTime(400, a);
            f.frequency.exponentialRampToValueAtTime(3500, b);
            g.gain.setValueAtTime(0.0001, a);
            g.gain.exponentialRampToValueAtTime(0.5, b - 0.01);
            g.gain.linearRampToValueAtTime(0, b + 0.02);
            src.connect(f).connect(g).connect(out);
            src.start(a); src.stop(b + 0.05);
            thump(a, 40, 30, b - a + 0.1, 0.25); // (y un grave que sostiene el hueco)
        }
        // la nuclear: grave larguísimo y ruido que se apaga despacio
        thump(boomT, 70, 22, 4.5, 0.9);
        hiss(boomT, 4.5, 0.6, 'lowpass', 3000, 90, 0.7);
        // Los efectos de la grabación, cada uno en su instante, con su golpe grave
        const Q = 128 / SR, at = new Map();
        for (const e of events) {
            const k = Math.max(1, Math.round(e.t / Q));
            if (!at.has(k)) at.set(k, []);
            at.get(k).push(e);
            const name = e.a && e.a[0];
            if (name === 'snipe') { thump(e.t, 140, 45, 0.22, 0.55); hiss(e.t, 0.12, 0.25, 'highpass', 2500, 6000); }
            if (name === 'boom') { thump(e.t, 90, 30, 0.6, 0.5); hiss(e.t, 0.5, 0.25, 'lowpass', 1800, 200); }
        }
        for (const [k, list] of at) ctx.suspend(k * Q).then(() => {
            for (const e of list) { try { s[e.m](...e.a); } catch (err) { console.error(e.m, err.message); } }
            ctx.resume();
        });
        const res = await ctx.startRendering();
        const N = res.length, dv = new DataView(new ArrayBuffer(44 + N * 4));
        const w = (o, str) => [...str].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
        w(0, 'RIFF'); dv.setUint32(4, 36 + N * 4, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true);
        dv.setUint32(24, SR, true); dv.setUint32(28, SR * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, N * 4, true);
        const L = res.getChannelData(0), R = res.getChannelData(1);
        for (let i = 0; i < N; i++) {
            dv.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true);
            dv.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true);
        }
        let str = '';
        const u8 = new Uint8Array(dv.buffer);
        for (let i = 0; i < u8.length; i += 0x8000) str += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
        return btoa(str);
    }, { events, total: DUR, song, parts: MUSIC.parts, scratch: EDIT.scratch, riser: EDIT.riser, inhale: EDIT.inhale, boomT: boom.t });
    writeFileSync(join(OUT, 'cut', 'audio.wav'), Buffer.from(b64, 'base64'));
    await page.close();
    console.log(`sonido: ${events.length} efectos`);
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
    // (el sonido, algo comprimido y a -14 LUFS con techo de -1,5 dB)
    '-af', 'acompressor=threshold=-18dB:ratio=3:attack=5:release=150:makeup=3,alimiter=limit=0.8:level=false,loudnorm=I=-14:TP=-1.5:LRA=11',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-profile:v', 'high', '-r', String(FPS),
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', '-shortest', mp4], { stdio: 'inherit' });
console.log(`→ ${mp4}`);
process.exit(0);
