// Reloj virtual para grabar el trailer (se inyecta antes de cargar el juego). El tiempo de la
// página solo avanza cuando el grabador llama a __step(ms): requestAnimationFrame, performance.now,
// Date.now, los temporizadores y las animaciones CSS van todos con él. Así cada fotograma del
// vídeo es exactamente 1/30 s de juego aunque la captura tarde mucho más (sale fluido y sin tirones).
(() => {
    let vt = 0;
    const d0 = Date.now();
    const realDateNow = Date.now;
    performance.now = () => vt;
    Date.now = () => d0 + vt;

    // requestAnimationFrame: se guardan y se llaman en cada paso
    let raf = [], rafId = 0;
    window.requestAnimationFrame = (cb) => { raf.push([++rafId, cb]); return rafId; };
    window.cancelAnimationFrame = (id) => { raf = raf.filter((r) => r[0] !== id); };

    // setTimeout / setInterval en tiempo virtual
    let timers = [], tid = 0;
    const add = (cb, ms, every, args) => { const id = ++tid; timers.push({ id, at: vt + Math.max(0, +ms || 0), cb, every, args }); return id; };
    window.setTimeout = (cb, ms, ...args) => add(cb, ms, 0, args);
    window.setInterval = (cb, ms, ...args) => add(cb, ms, Math.max(1, +ms || 1), args);
    window.clearTimeout = window.clearInterval = (id) => { timers = timers.filter((t) => t.id !== id); };

    // Lo que suena (cada efecto, en qué fotograma): para montar luego el sonido del trailer
    window.__sfx = [];
    window.__frame = 0;
    const hookAudio = async () => {
        const { Sfx } = await import('/src/core/Audio.js');
        for (const m of ['play', 'quack', 'vehicle', 'voice']) {
            const orig = Sfx.prototype[m];
            Sfx.prototype[m] = function (...a) {
                if (!this.__offline) window.__sfx.push({ f: window.__frame, m, a: JSON.parse(JSON.stringify(a)) });
                return orig.apply(this, a);
            };
        }
    };
    window.__hookAudio = hookAudio;

    window.__step = (ms) => {
        const end = vt + ms;
        // los temporizadores que vencen dentro del paso, en orden
        for (;;) {
            const due = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
            if (!due) break;
            vt = Math.max(vt, due.at);
            if (due.every) due.at += due.every;
            else timers = timers.filter((t) => t !== due);
            try { typeof due.cb === 'function' ? due.cb(...due.args) : 0; } catch (e) { console.error(e); }
        }
        vt = end;
        // las animaciones CSS (avisos, medallas...) también al paso del reloj virtual
        for (const a of document.getAnimations()) {
            try {
                if (a.playState === 'running') a.pause();
                if (a.playState === 'paused') a.currentTime = (a.currentTime || 0) + ms;
            } catch {}
        }
        const q = raf;
        raf = [];
        for (const [, cb] of q) { try { cb(vt); } catch (e) { console.error(e); } }
        window.__frame++;
    };
    window.__realNow = realDateNow;
})();
