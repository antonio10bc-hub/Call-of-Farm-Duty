// Escenas para redes (Twitter/X): clips más largos que los del tráiler (5-12 s, que hagan bucle
// cuando se pueda) y una tanda de fotos fijas sin interfaz. Se graban con el grabador del tráiler:
//   node scripts/trailer/record.mjs --scenes scripts/social/scenes.mjs --fps 30 --scale 1.5 [--only a,b]
// Las fotos fijas (escenas still*) graban un fotograma por plano y lo marcan con su nombre
// (scene.json: markers); scripts/social/stills.mjs las saca con su nombre.
import { lateGame, enterField, aimShoot, nearest } from '../trailer/scenes.mjs';

export const SCENES = {};

const ALL = { wheat: 5, tomato: 4, milk: 4, wool: 4, egg: 4, truffle: 4, fish: 4, honey: 4, pumpkin: 4, sunflower: 4, corn: 4 };

// En la página: utilidades de cámara. at(u, v, alto): punto del valle (en sus coordenadas, las de
// toXZ) a esa altura sobre el suelo; pc(x, z, alto): igual en coordenadas de parcela; isle(id):
// centro de una isla flotante. orbit(): vuelta alrededor de un punto; path(): de un plano a otro.
const SETUP = async () => {
    const V = await import('/src/world/valley.js'), F = await import('/src/content/farm.js'), W = await import('/src/world/Wilds.js');
    const g = (x, z) => V.groundAt(x, z);
    const ease = (k) => k * k * (3 - 2 * k);
    window.S = {
        at: (u, v, up = 0) => { const [x, z] = V.toXZ(u, v); return { x, y: g(x, z) + up, z }; },
        pc: (x, z, up = 0) => { const w = F.toWorld(x, z); return { x: w.x, y: g(w.x, w.z) + up, z: w.z }; },
        isle: (id) => { const I = W.WILD_BIOMES.find((b) => b.id === id), [x, z] = V.toXZ(I.at[0], I.at[1]); return { x, y: I.E, z, R: I.R }; },
        center: () => { const [x, z] = V.toXZ(V.VW / 2, V.VH / 2); return { x, y: 0, z }; },
        // c: centro; r: radio; h: altura sobre c; a0: ángulo inicial; turn: vueltas en sec segundos
        orbit: (c, r, h, a0, turn, sec, fov = 50, ly = 0) => {
            const t0 = performance.now();
            window.trailer.cam = () => {
                const k = (performance.now() - t0) / (sec * 1000), a = a0 + k * turn * Math.PI * 2;
                return { x: c.x + Math.sin(a) * r, y: c.y + h, z: c.z + Math.cos(a) * r, lx: c.x, ly: c.y + ly, lz: c.z, fov };
            };
        },
        path: (A, B, LA, LB, sec, fov = 55, smooth = true) => {
            const t0 = performance.now();
            window.trailer.cam = () => {
                const k0 = Math.min(1, (performance.now() - t0) / (sec * 1000)), e = smooth ? ease(k0) : k0, m = (a, b) => a + (b - a) * e;
                return { x: m(A.x, B.x), y: m(A.y, B.y), z: m(A.z, B.z), lx: m(LA.x, LB.x), ly: m(LA.y, LB.y), lz: m(LA.z, LB.z), fov };
            };
        },
        fix: (A, L, fov = 50) => { window.trailer.cam = { ...A, lx: L.x, ly: L.y, lz: L.z, fov }; },
    };
};
const setup = async (rec) => {
    await rec.eval(SETUP);
    // (lo que el modo tráiler deja a la vista y en una foto sobra: botones y carteles del mapa)
    await rec.eval(() => { const st = document.createElement('style'); st.textContent = '#btn-photo, #btn-map, #btn-album, #btn-dex, #btn-settings, .field-sign, #bubbles, #dock, .island { display: none !important; }'; document.head.appendChild(st); });
};
// (las islas, abiertas y sin su cinemática)
const wildsOn = (rec) => rec.eval(() => { document.querySelector('#dbg-ducks-open').click(); game.state.ducks.wilds = true; game.showWilds(true); });

// ---------- Clips ----------

// El valle entero, de vuelta completa a la hora dorada (bucle limpio: empieza y acaba igual)
SCENES.valleyOrbit = Object.assign(async (rec) => {
    await lateGame(rec, ALL, 'golden');
    await setup(rec);
    await rec.skip(3);
    await rec.eval(() => { const c = S.center(); c.y = 4; S.orbit(c, 150, 95, 0.4, 1, 12, 46); });
    await rec.take(12);
}, { theme: 'farm' });

// Pasada baja de dron por la granja: del trigo al granero, al atardecer
SCENES.farmDolly = Object.assign(async (rec) => {
    await lateGame(rec, ALL, 'golden');
    await setup(rec);
    await rec.skip(3);
    await rec.eval(() => S.path(S.pc(-20, 50, 9), S.pc(40, -10, 14), S.pc(10, 20, 0), S.pc(25, 5, 0), 8, 58));
    await rec.take(8);
}, { theme: 'farm' });

// La revelación de las Tierras Salvajes: las 8 islas suben del mar de nubes (la cinemática del juego)
SCENES.wildsReveal = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 4, milk: 3, wool: 3 }, 'golden');
    await rec.eval(() => { document.querySelector('#dbg-ducks-open').click(); game.state.ducks.wilds = false; });
    // (se dispara sola en cuanto se puede: se graba desde ya)
    await rec.until(() => game.wildsCine, 5);
    await rec.until(() => !game.wildsCine, 30);
    await rec.take(0.5);
}, { theme: 'farm' });

// Las islas, de cerca: vuelta lenta a cada una
for (const [id, a0, time] of [['volcano', 2.2, 'golden'], ['glacier', 0.6, 'morning'], ['coast', 3.6, 'day'], ['jungle', 1.5, 'golden'], ['desert', 4.4, 'golden'], ['shrooms', 5.5, 'dusk']]) {
    SCENES[`isle_${id}`] = Object.assign(async (rec) => {
        await lateGame(rec, { wheat: 4 }, time);
        await wildsOn(rec);
        await setup(rec);
        await rec.skip(4);
        await rec.eval(([id, a0]) => { const I = S.isle(id); S.orbit({ x: I.x, y: I.y - 4, z: I.z }, I.R * 1.9, I.R * 0.55, a0, 0.1, 8, 52); }, [id, a0]);
        await rec.take(8);
    }, { theme: 'farm' });
}

// El pueblo de los mercaderes, completo y de noche, con sus luces (vuelta lenta)
SCENES.townNight = Object.assign(async (rec) => {
    await lateGame(rec, ALL, 'night');
    await rec.eval(async () => {
        const S = game.state;
        S.story.merchant = true;
        S.village = [...game.allDecor];
        game.syncMerchantLife(false);
        for (const c of Object.values(game.clocks)) c.force = 'here';
        window.__T = await import('three');
    });
    await rec.skip(5);
    await rec.eval(() => {
        const T = window.__T, H = Object.values(game.farm.village.houses).map((h) => h.g.getWorldPosition(new T.Vector3()));
        const c = H.reduce((a, b) => a.add(b), new T.Vector3()).multiplyScalar(1 / H.length);
        const r = Math.max(...H.map((p) => Math.hypot(p.x - c.x, p.z - c.z))) * 1.1, t0 = performance.now();
        window.trailer.cam = () => {
            const a = 1 + ((performance.now() - t0) / 10000) * 0.6;
            return { x: c.x + Math.sin(a) * r, y: c.y + r * 0.35, z: c.z + Math.cos(a) * r, lx: c.x, ly: c.y + 1, lz: c.z, fov: 55 };
        };
    });
    await rec.take(10);
}, { theme: 'village' });

// Del día a la noche en el granero: las farolas se encienden
SCENES.sunset = Object.assign(async (rec) => {
    await lateGame(rec, ALL, 'golden');
    await setup(rec);
    await rec.skip(3);
    await rec.eval(() => S.path(S.pc(-8, 40, 12), S.pc(-4, 36, 10), S.pc(18, 12, 2), S.pc(18, 12, 2), 9, 55));
    await rec.take(2.5);
    await rec.eval(() => (game.dayNight.force = 'dusk'));
    await rec.take(3);
    await rec.eval(() => (game.dayNight.force = 'night'));
    await rec.take(3.5);
}, { theme: 'farm' });

// Cosechar trigo a tiros, más largo: seis disparos con colaterales a la hora dorada
SCENES.wheatLong = Object.assign(async (rec) => {
    await lateGame(rec, { wheat: 4 }, 'golden');
    await enterField(rec, 'wheat');
    const SHEAF = nearest('game.sniper.field.sheaves.filter((s) => s.alive)', '0.9');
    for (let i = 0; i < 6; i++) await aimShoot(rec, SHEAF, { settle: 0.05 });
    await rec.take(0.8);
}, { theme: 'wheat' });

// Volando en pato por un circuito de aros (piloto automático hacia cada aro)
for (const [name, ci, time] of [['flightLake', 0, 'golden'], ['flightWaterfall', 8, 'day']]) {
    SCENES[name] = Object.assign(async (rec) => {
        await lateGame(rec, { wheat: 4 }, time);
        await rec.eval(() => {
            document.querySelector('#dbg-ducks-open').click();
            Object.assign(game.state.ducks, { flown: true, wilds: true, caught: { ...game.state.ducks.caught, d0: 1 } });
            game.cineSpeed = 50;
            game.enterDucks();
        });
        await rec.until(() => game.ride.mode === 'lasso', 30, false);
        await rec.eval((ci) => {
            game.mountDuck('d0');
            const r = game.ride, P = game.pond;
            document.querySelectorAll('.stage, #duck-ui, #duck-run, #duck-arrow').forEach((e) => (e.style.visibility = 'hidden'));
            // (al aro de salida, por detrás, y en el aire)
            const st = P.starts[ci].at, n = st.n;
            Object.assign(r, { x: st.x - n.x * 14, y: st.y - 0.6, z: st.z - n.z * 14, air: true, spd: 20, vy: 0 });
            r.yaw = Math.atan2(-n.x, -n.z);
            r.pitch = 0;
            r.startRun(ci);
            // El piloto: rumbo y cabeceo hacia el aro que toca (con alabeo de las teclas)
            const ride = Object.getPrototypeOf(r).ride, keys = new Set();
            r.ride = function (dt, _k, cam, ev) {
                keys.clear();
                keys.add('w');
                const A = this.run && P.active, ring = A ? A.rings[this.run.k] : null;
                if (ring) {
                    const dx = ring.x - this.x, dz = ring.z - this.z, dy = ring.y - (this.y + 0.6);
                    let d = Math.atan2(-dx, -dz) - this.yaw;
                    d = Math.atan2(Math.sin(d), Math.cos(d));
                    if (d > 0.04) keys.add('a');
                    else if (d < -0.04) keys.add('d');
                    this.yaw += d * Math.min(1, dt * 2.5);
                    const want = Math.max(-0.7, Math.min(0.7, Math.atan2(dy, Math.hypot(dx, dz))));
                    this.pitch += (want - this.pitch) * Math.min(1, dt * 4);
                }
                return ride.call(this, dt, keys, cam, ev);
            };
        }, ci);
        await rec.skip(0.3);
        await rec.take(12);
    }, { theme: 'farm' });
}

// ---------- Fotos fijas ----------
// Cada plano: { n: nombre, t: hora, cam: [A, L, fov] con A y L como expresiones de S }
const still = (shots, prep) => async (rec) => {
    await prep(rec);
    await setup(rec);
    await rec.skip(3);
    let t = null;
    for (const s of shots) {
        if (s.t && s.t !== t) { await rec.eval((t) => (game.dayNight.force = t), s.t); await rec.skip(2.5); t = s.t; }
        await rec.eval(s.cam);
        await rec.skip(s.wait || 1.2);
        rec.mark(s.n);
        await rec.take(1 / rec.fps);
    }
};

// El valle y la granja
SCENES.stillsValley = still([
    { n: 'barn-low-golden', t: 'golden', cam: () => S.fix(S.pc(27, 27, 2.5), S.pc(12, 12, 4), 60) },
    { n: 'lake-ducks-golden', cam: () => { const L = S.at(96, 54, 0); S.fix(S.at(96, 68, 4), { ...L, y: L.y + 1 }, 55); } },
    { n: 'barn-drone-golden', cam: () => S.fix(S.pc(45, 40, 26), S.pc(15, 15, 0), 50) },
    { n: 'lake-waterfall', cam: () => { const L = S.at(96, 52, 0); S.fix(S.at(96, 92, 16), { ...L, y: L.y + 4 }, 55); } },
    { n: 'valley-wide-golden', cam: () => { const c = S.center(); S.fix({ x: c.x + 120, y: 90, z: c.z + 120 }, { x: c.x, y: 0, z: c.z }, 45); } },
    { n: 'river-morning', t: 'morning', cam: () => S.fix(S.pc(60, 60, 8), S.pc(30, 40, 0), 55) },
    { n: 'cows-ground-morning', cam: () => S.fix(S.pc(-2, -2, 1.3), S.pc(-15, -15, 1), 55) },
    { n: 'barn-night', t: 'night', cam: () => S.fix(S.pc(30, 30, 8), S.pc(14, 14, 2), 55) },
    { n: 'valley-wide-night', cam: () => { const c = S.center(); S.fix({ x: c.x + 110, y: 70, z: c.z + 110 }, { x: c.x, y: 0, z: c.z }, 48); } },
], (rec) => lateGame(rec, ALL, 'golden'));

// Las islas flotantes, una a una, y todo el mundo de lejos
const ISLES = [['volcano', 2.6, 'golden'], ['glacier', 0.9, 'morning'], ['coast', 3.9, 'day'], ['jungle', 1.8, 'golden'], ['desert', 4.7, 'golden'], ['shrooms', 5.8, 'dusk'], ['swamp', 3.2, 'morning'], ['peaks', 1.2, 'day']];
SCENES.stillsIsles = still([
    ...ISLES.map(([id, a, t]) => ({ n: `isle-${id}`, t, wait: 1.5, cam: new Function(`const I = S.isle('${id}'), a = ${a}, r = I.R * 1.75; S.fix({ x: I.x + Math.sin(a) * r, y: I.y + I.R * 0.5, z: I.z + Math.cos(a) * r }, { x: I.x, y: I.y - 4, z: I.z }, 52);`) })),
    { n: 'world-golden', t: 'golden', cam: () => { const c = S.center(); S.fix({ x: c.x + 260, y: 230, z: c.z + 260 }, { x: c.x, y: -10, z: c.z }, 50); } },
    { n: 'valley-from-isles', cam: () => { const I = S.isle('shrooms'), c = S.center(); S.fix({ x: I.x + (I.x - c.x) * 0.2, y: I.y + 30, z: I.z + (I.z - c.z) * 0.2 }, { x: c.x, y: 0, z: c.z }, 55); } },
], async (rec) => { await lateGame(rec, { wheat: 4 }, 'golden'); await wildsOn(rec); });
export { SETUP };
