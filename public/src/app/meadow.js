// En el prado: el lazo y los patos montados
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import { caughtN, circuitOpen, ease, pond, ride, showDucks, wilds, wildsWorld } from './ducks.js';
import { $, G, M, music, renderer, sfx, state } from './ctx.js';
import { FP_FOG, NO_FOG, dayNight, farm, farmFx, farmParticles, farmScene, farmSky, rig, rigFocus } from './world.js';
import { sniper } from './snipe.js';
import { prologue } from './prologue.js';
import { RAINBOW, costHtml, fmt, ico, killPop, medal, openBarn, setHtml, stage, stageHide, stageHold, updateCounts } from './hud.js';
import { _b, refreshSigns } from './dock.js';
import { goRange, goSnipe } from './range.js';
import { keys, lockMouse, locked } from './input.js';
import { hex, inCine } from './shop.js';
import { openStreaks, refreshHousePanel, townCine, wellCine } from './well.js';
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { THEME } from '../content/theme.js';
import { THEMES, themeOf } from '../content/music.js';
import { CROPS } from '../content/crops.js';
import { FARM, FIELD_BY_ID, INFO, TURRETS, toWorld, PLACES } from '../content/farm.js';
import { regionAt, isWater, groundAt, OUT } from '../world/valley.js';
import { RUN_IDLE, RIDE_WORLD } from '../game/DuckRide.js';
import { POND_AT, MEADOW } from '../world/DuckPond.js';
import { WILD_BIOMES } from '../world/Wilds.js';
import { entityModel } from '../game/Prologue.js';
import { DUCKS, TIER_DUCKS, DUCK_BY_ID, RARITY, CIRCUITS, MEDALS as RUN_MEDALS, PITY, sizeName, medalOf, KIND_NAME, BIOMES } from '../content/ducks.js';
import { Settings } from '../core/Settings.js';
import { L } from '../core/I18n.js';
import { createPatodex, duckPic } from '../ui/Patodex.js';

// ---------- En el prado: el lazo y los patos montados ----------
const duckMenuOpen = () => !$('duck-book').classList.contains('hidden') || !$('duck-times').classList.contains('hidden');
const NO_KEYS = new Set();
const HINT_LASSO = () => L('CLICK: THROW THE LASSO · WASD: WALK · E: DUCKS · T: CIRCUITS', 'CLIC: LANZAR EL LAZO · WASD: ANDAR · E: PATOS · T: CIRCUITOS');
const HINT_RIDE = () => L('SPACE: TAKE OFF / CLIMB · SHIFT: DESCEND · W: FASTER · Q: DISMOUNT · FLY THROUGH A GLOWING RING!', 'ESPACIO: DESPEGAR / SUBIR · MAYÚS: BAJAR · W: MÁS RÁPIDO · Q: BAJARSE · ¡CRUZA UN ARO BRILLANTE!');
// La entrada: el ente brillante baja del cielo al prado, la cámara gira a su alrededor y acaba en
// sus ojos (y entonces se juega en primera persona)
G.entryCine = null;
const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
// to: dónde bajar (una isla, tocada en el mapa: { x, z, look }); si no, el prado
function enterDucks(to = null) {
    if (!state.ducks.open || ride.mode || G.entryCine || G.mode !== 'farm' || inCine()) return;
    select(null);
    closeSheets();
    document.body.classList.add('cine');
    G.drag = G.pan = null;
    const at = to || MEADOW.entry, P = to ? to.look : MEADOW.ponds[0] || POND_AT; // (mirando al estanque grande, o al centro de la isla)
    const e = entityModel(), g0 = RIDE_WORLD.ground(at.x, at.z), yaw = Math.atan2(at.x - P.x, at.z - P.z);
    // (bajando con los brazos abiertos)
    e.arms.forEach((a, i) => a.rotation.set(-0.3, 0, (i ? 1 : -1) * 1.25));
    e.torso.rotation.x = 0.05;
    e.g.position.set(at.x, g0 + 26, at.z);
    e.g.rotation.y = yaw + Math.PI;
    farmScene.add(e.g);
    const c = rig.camera;
    c.fov = 70; c.near = 0.1;
    c.updateProjectionMatrix();
    G.entryCine = { t: 0, e, at, g0, yaw, done: new Set() };
    sfx.play('secret');
}
function updateEntryCine(dt) {
    const c = G.entryCine, cam = rig.camera;
    c.t += dt * G.CINE_SPEED;
    const T = 2.2, k = Math.min(1, c.t / T), down = 1 - (1 - k) ** 3, p = c.e.g.position;
    p.y = c.g0 + 26 * (1 - down) + (k < 1 ? Math.sin(c.t * 3) * 0.15 : 0);
    c.e.g.rotation.y = c.yaw + Math.PI + (1 - down) * 4; // (gira despacio al bajar)
    if (k < 1 && Math.random() < 0.6) farmParticles.spawn(p.x + (Math.random() - 0.5) * 1.2, p.y + 1 + Math.random(), p.z + (Math.random() - 0.5) * 1.2, 0, -0.6, 0, 0.12, 0.7, Math.random() < 0.5 ? 0xc4ecff : 0xffffff, 0);
    const at = (time, key) => c.t >= time && !c.done.has(key) && c.done.add(key);
    if (at(T, 'land')) {
        farmParticles.burst(p.x, p.y + 0.2, p.z, 40, [0xffffff, 0xc4ecff, 0xfff6b0], { speed: 4, up: 1.6, size: 0.14, ttl: 0.7 });
        sfx.play('drop');
        c.p0 = cam.position.clone();
        c.q0 = cam.quaternion.clone();
    }
    if (c.t < T) {
        // Girando a su alrededor, mirándolo
        const a = c.yaw + Math.PI + 1.1 - c.t * 0.55, r = 10 - down * 3;
        cam.position.set(p.x + Math.sin(a) * r, p.y + 2 + (1 - down) * 2, p.z + Math.cos(a) * r);
        cam.lookAt(p.x, p.y + 1.1, p.z);
    } else {
        // A sus ojos: la cámara se acerca y se gira hasta su mirada
        const m = ease(Math.min(1, (c.t - T) / 1));
        cam.position.lerpVectors(c.p0, new THREE.Vector3(p.x, c.g0 + 1.6, p.z), m);
        cam.quaternion.slerpQuaternions(c.q0, _q.setFromEuler(_e.set(-0.1, c.yaw, 0)), m);
        if (m > 0.3) c.e.g.visible = false; // (antes de meterse en él)
    }
    if (at(T + 1.1, 'end')) {
        c.e.g.removeFromParent();
        G.entryCine = null;
        document.body.classList.remove('cine');
        ride.startLasso(c.at);
        ride.yaw = c.yaw;
        ride.pitch = -0.1;
        setDuckView(true);
        duckHud(HINT_LASSO());
        // La primera vez (sin ningún pato): el tutorial con el trigo mágico
        if (!state.gatesOff && caughtN() === 0 && !state.ducks.flown) duckIntro();
    }
}
// ---------- El tutorial de los patos, con el trigo mágico ----------
// Al bajar al prado la primera vez: el trigo te da el lazo y sale un pato delante (clic para
// lanzarlo); al cogerlo, montas y el trigo vuela a la isla más cercana: síguele (la flecha lo
// señala) y, al llegar, te deja libre. Pasos (G.tut.step): intro, lasso, wheat, talk, follow, end
const ahead = (d) => {
    const f = ride.forward(), n = Math.hypot(f.x, f.z) || 1;
    return { x: ride.x + (f.x / n) * d, z: ride.z + (f.z / n) * d };
};
// El trigo, pequeño, delante de ti (a la altura de los ojos)
function wheatHere(lines, on, then, stay = false) {
    const p = ahead(5);
    prologue.size = 0.6;
    prologue.visit(0, 0, lines, on, then, { x: p.x, y: ride.y - 1.1, z: p.z }, stay);
}
function duckIntro() {
    G.tut = { step: 'intro', t: 0 };
    pond.soloMode(true);
    wheatHere([
        L('I AM GLAD TO SEE YOU AGAIN!', '¡ME ALEGRO DE VOLVER A VERTE!'),
        L('YOUR LAST CHALLENGE: FIND EVERY KIND OF DUCK ON THE ISLANDS.', 'TU ÚLTIMO RETO: ENCONTRAR TODOS LOS TIPOS DE PATOS DE LAS ISLAS.'),
        L('FOR THAT, TAKE THIS SPECIAL TOOL: THE LASSO.', 'PARA ESO, TOMA ESTA HERRAMIENTA ESPECIAL: EL LAZO.'),
    ], { 2: giveLasso }, () => {
        prologue.size = 1.8;
        // (el pato: uno cualquiera de rareza azul, con su columna de luz encima)
        const p = ahead(9), pool = TIER_DUCKS[0], w = pond.spawnAt(p.x, p.z, pool[(Math.random() * pool.length) | 0]);
        G.tut.step = 'lasso';
        if (w) {
            w.tut = true;
            G.tut.w = w;
            G.tut.col = lightColumn([RARITY[0].color], 16, 0.45, 0.2);
        }
        stageHold(L('LEFT CLICK', 'CLIC IZQUIERDO'), L('TO THROW THE LASSO', 'PARA LANZAR EL LAZO'));
        duckHud(HINT_LASSO());
    });
}
// El trigo te da el lazo: brota a su lado girando, vuela a tu mano y estalla en destellos
function giveLasso() {
    sfx.play('unlock');
    const m = prologue.magic;
    if (!m) return;
    const lasso = pond.loop.clone(), a = m.root.position.clone().add(new THREE.Vector3(0, 0.6, 0)), hand = new THREE.Vector3();
    lasso.visible = true;
    lasso.position.copy(a);
    farmScene.add(lasso);
    let t = 0, last = performance.now();
    const step = (now) => {
        t += Math.min(0.05, (now - last) / 1000);
        last = now;
        hand.set(0.35, -0.35, -0.6).applyQuaternion(rig.camera.quaternion).add(rig.camera.position);
        const grow = Math.min(1, t / 0.5), k = Math.max(0, Math.min(1, (t - 0.9) / 0.6));
        lasso.scale.setScalar((0.2 + grow * 0.8) * (1 - k * 0.6));
        lasso.position.lerpVectors(a, hand, k * k);
        lasso.position.y += Math.sin(k * Math.PI) * 0.8;
        lasso.rotation.y = t * 7;
        lasso.rotation.x = 0.5 + Math.sin(t * 3) * 0.3;
        if (Math.random() < 0.7) farmParticles.spawn(lasso.position.x + (Math.random() - 0.5) * 0.6, lasso.position.y + (Math.random() - 0.5) * 0.6, lasso.position.z + (Math.random() - 0.5) * 0.6, 0, 0.4, 0, 0.08, 0.5, RAINBOW[(Math.random() * RAINBOW.length) | 0], 0);
        if (k < 1) return requestAnimationFrame(step);
        for (let i = 0; i < 18; i++) farmParticles.spawn(hand.x, hand.y, hand.z, (Math.random() - 0.5) * 3, Math.random() * 2.5, (Math.random() - 0.5) * 3, 0.07, 0.6, RAINBOW[i % RAINBOW.length], 4);
        sfx.play('tick');
        farmScene.remove(lasso);
    };
    requestAnimationFrame(step);
}
// Una columna de luz (de un color o de colorines, por tramos) que se ve desde cualquier sitio
function lightColumn(colors, h, wd, op = 0.3) {
    const g = new THREE.Group(), n = colors.length, seg = h / n;
    colors.forEach((c, i) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(wd, seg, wd), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
        b.position.y = seg * (i + 0.5);
        g.add(b);
    });
    farmScene.add(g);
    return g;
}
function dropColumn(g) {
    if (!g) return;
    farmScene.remove(g);
    g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
}
// Donde el trigo espera en el desierto: sobre su aterrizaje, algo en alto para verlo bien (o en el lago si aún no hay islas)
function desertSpot() {
    if (!state.ducks.wilds) {
        const I = nearIsland();
        return { x: I.x, y: I.y + 1, z: I.z };
    }
    const I = wilds.landing(WILD_BIOMES.find((b) => b.id === 'desert').i);
    return { x: I.x, y: I.y + 3, z: I.z };
}
// La isla más cercana (donde aterrizar en ella), o el lago si aún no están
function nearIsland() {
    if (!state.ducks.wilds) {
        const P = MEADOW.ponds[0];
        return { x: P.x, y: groundAt(P.x, P.z), z: P.z };
    }
    return WILD_BIOMES.map((b) => wilds.landing(b.i)).sort((a, b) => Math.hypot(a.x - ride.x, a.z - ride.z) - Math.hypot(b.x - ride.x, b.z - ride.z))[0];
}
G.guide = null;
function updateWheatTut() {
    const T = G.tut;
    if (T.col && T.w && T.step === 'lasso') T.col.position.set(T.w.x, T.w.m.g.position.y, T.w.z);
    if (T.col && T.step !== 'lasso' && prologue.magic) T.col.position.copy(prologue.magic.root.position);
    if (T.step === 'wheat' && T.t > 1.4 && !ride.lasso) {
        closeDuckMenus();
        T.step = 'talk';
        mountDuck(T.id);
        wheatHere([
            L('WITH THIS YOU CAN REACH OTHER ISLANDS.', 'CON ESTO PODRÁS LLEGAR A OTRAS ISLAS.'),
            L('LOOK, FOLLOW ME!', 'MIRA, ¡SÍGUEME!'),
        ], {}, () => {
            const I = desertSpot();
            prologue.size = 1.8;
            prologue.flyTo(I, 7);
            T.col = lightColumn([...RAINBOW, ...RAINBOW, ...RAINBOW], 80, 2.4, 0.4);
            T.step = 'follow';
            G.guide = prologue.magic && prologue.magic.root.position;
            stage(L('PRESS SPACE', 'PULSA ESPACIO'), L('TO FLY', 'PARA VOLAR'), false, true);
            duckHud(L('FLY TO THE MAGIC WHEAT · SPACE: CLIMB · W: FASTER', 'VUELA HASTA EL TRIGO MÁGICO · ESPACIO: SUBIR · W: MÁS RÁPIDO'));
        }, true);
    }
    const m = prologue.magic;
    if (T.step === 'follow' && m && !prologue.fly && Math.hypot(m.root.position.x - ride.x, m.root.position.z - ride.z) < 12) {
        T.step = 'end';
        G.guide = null;
        dropColumn(T.col);
        T.col = null;
        const q = m.root.position;
        ride.yaw = Math.atan2(-(q.x - ride.x), -(q.z - ride.z)); // (mirándolo)
        ride.pitch = Math.max(-0.6, Math.min(0.6, Math.atan2(q.y + 1 - ride.y, Math.hypot(q.x - ride.x, q.z - ride.z))));
        prologue.talkHere([
            L('YOU DID IT!', '¡LO HAS CONSEGUIDO!'),
            L('FROM NOW ON, FIND EVERY DUCK UNTIL YOUR COLLECTION IS COMPLETE.', 'A PARTIR DE AHORA, ENCUENTRA TODOS LOS PATOS HASTA COMPLETAR TU COLECCIÓN.'),
        ], () => {
            G.tut = null;
            state.ducks.flown = true;
            state.save();
            sfx.play('achievement');
            duckHud(HINT_RIDE());
        });
    }
}
function exitDucks() {
    if (!ride.mode || G.tut) return;
    const { x, z, y } = ride;
    ride.stop();
    setDuckView(false);
    rigFocus(x, z, y);
    rig.snap();
    sfx.play('close');
}
function setDuckView(on) {
    const c = rig.camera;
    c.fov = on ? 70 : M.fov;
    c.near = on ? 0.1 : 0.5;
    c.updateProjectionMatrix();
    farm.setFirstPerson(on);
    farmSky.root.visible = on;
    [farmScene.fog.near, farmScene.fog.far] = on ? FP_FOG : NO_FOG;
    document.body.classList.toggle('ducking', on);
    $('duck-ui').classList.toggle('hidden', !on);
    if (on) lockMouse();
    else if (locked()) document.exitPointerLock();
}
function duckHud(hint) {
    const ui = $('duck-ui');
    ui.classList.toggle('lasso', ride.mode === 'lasso');
    ui.classList.toggle('ride', ride.mode === 'ride');
    ui.classList.toggle('tut', !!G.tut);
    $('duck-count').innerHTML = `<span>${L('DUCKS', 'PATOS')} ${caughtN()}/${DUCKS.length}</span>`;
    if (hint !== undefined) $('duck-hint').textContent = hint;
    const r = ride.run, el = $('duck-run');
    el.classList.toggle('hidden', !r);
    if (!r) return;
    const left = RUN_IDLE - r.idle, c = CIRCUITS[r.i], par = pond.par[r.i], m = par.findIndex((p) => r.t <= p);
    el.style.setProperty('--run', hex(c.color));
    el.classList.toggle('warn', left < 5);
    // (y la mejor medalla que aún se puede sacar, con su tiempo)
    setHtml(el, `${c.name} · ${r.k}/${pond.active.rings.length} · ${r.t.toFixed(1)}s${left < 5 ? ` · ${Math.ceil(left)}!` : ''}${m >= 0 ? `<span class="duck-medal" style="--m:${RUN_MEDALS[m].color}">${RUN_MEDALS[m].name} ${fmtTime(par[m])}</span>` : ''}`);
}
// La diferencia con la mejor vuelta al pasar un aro (o al acabar): en verde si se va por delante
function showSplit(d) {
    const el = $('duck-split');
    el.textContent = `${d < 0 ? '-' : '+'}${Math.abs(d).toFixed(2)}`;
    el.className = `duck-split ${d < 0 ? 'ahead' : 'behind'}`;
    void el.offsetWidth; // (para que la animación empiece otra vez)
    el.classList.add('show');
}
// La flecha hacia el siguiente aro (o, sin circuito, hacia el aro de salida del circuito nuevo,
// el abierto que aún no se ha acabado) cuando queda fuera de la pantalla, con su distancia
const _arrow = new THREE.Vector3(), _ndc = new THREE.Vector3();
function duckArrow() {
    const el = $('duck-arrow'), r = ride.run;
    let to = null, color = 0xffffff;
    if (G.guide && !r) { to = G.guide; color = 0xffe03a; }
    else if (r && pond.active) { to = pond.active.rings[r.k]; color = CIRCUITS[r.i].color; }
    else if (ride.mode === 'ride' && !G.tut) {
        const i = CIRCUITS.findIndex((c, k) => circuitOpen(k) && !state.ducks.best[c.id]);
        if (i >= 0) { to = pond.starts[i].at; color = CIRCUITS[i].color; }
    }
    if (!to || duckMenuOpen()) return el.classList.add('hidden');
    const cam = rig.camera;
    cam.updateMatrixWorld();
    const p = _arrow.set(to.x, to.y, to.z).applyMatrix4(cam.matrixWorldInverse);
    const ndc = _ndc.set(to.x, to.y, to.z).project(cam);
    if (p.z < 0 && Math.abs(ndc.x) < 0.92 && Math.abs(ndc.y) < 0.88) return el.classList.add('hidden'); // (se ve: sin flecha)
    // (hacia dónde queda, visto desde la cámara; justo detrás, hacia abajo)
    const a = Math.hypot(p.x, p.y) < 0.001 ? -Math.PI / 2 : Math.atan2(p.y, p.x), W = innerWidth, H = innerHeight;
    el.classList.remove('hidden');
    el.style.setProperty('--run', hex(color));
    el.style.left = `${W / 2 + Math.cos(a) * (W / 2 - 46)}px`;
    el.style.top = `${H / 2 - Math.sin(a) * (H / 2 - 56)}px`;
    el.querySelector('i').style.transform = `rotate(${-a}rad)`;
    el.querySelector('b').textContent = `${Math.round(Math.hypot(to.x - ride.x, to.y - ride.y, to.z - ride.z))}m`;
}
function throwLasso() {
    if (!ride.throw(rig.camera)) return;
    sfx.play('whoosh');
    // (en el tutorial, el primer lazo: se va el aviso y el pato sale corriendo; al segundo ya no huye)
    const T = G.tut;
    if (T && T.step === 'lasso' && !T.ran) {
        T.ran = true;
        stageHide();
        if (T.w) pond.tutRun(T.w, ride);
    }
}
function mountDuck(id) {
    const def = DUCK_BY_ID[id];
    if (!def || !state.ducks.caught[id] || !ride.mode) return;
    closeDuckMenus();
    ride.startRide(def);
    duckHud(HINT_RIDE());
    stage(def.name, L('MOUNTED!', '¡MONTADO!'), true);
    sfx.quack();
    lockMouse();
}
function dismount() {
    if (ride.mode !== 'ride' || G.tut) return;
    ride.startLasso({ x: ride.x, z: ride.z }); // (a pie donde se baja; si no se puede andar ahí, al prado)
    duckHud(HINT_LASSO());
}
// El primer pato atrapado: a volar a la fuerza (despegar, volar un rato y aterrizar)
G.tut = null; // { step: 'wait' | 'takeoff' | 'fly' | 'land', t, id }
const TUT_FLY = CONFIG.test ? 1 : 6;
function updateTut(dt) {
    if (!G.tut) return;
    G.tut.t += dt;
    if (['intro', 'lasso', 'wheat', 'talk', 'follow', 'end'].includes(G.tut.step)) return updateWheatTut();
    if (G.tut.step === 'wait' && G.tut.t > 1.4 && !ride.lasso) {
        closeDuckMenus();
        G.tut.step = 'takeoff';
        mountDuck(G.tut.id);
        stage(L('TIME TO FLY!', '¡A VOLAR!'), L('YOUR FIRST DUCK', 'TU PRIMER PATO'));
        duckHud(L('PRESS SPACE TO TAKE OFF', 'PULSA ESPACIO PARA DESPEGAR'));
    }
    if (G.tut.step === 'fly' && G.tut.t > TUT_FLY) {
        G.tut.step = 'land';
        duckHud(L('NOW LAND: HOLD SHIFT TO GO DOWN TO THE GROUND', 'AHORA ATERRIZA: MANTÉN MAYÚS PARA BAJAR HASTA EL SUELO'));
        sfx.play('ui');
    }
}
function tutEvent(e) {
    if (!G.tut) return;
    if (e.type === 'takeoff' && G.tut.step === 'takeoff') {
        G.tut.step = 'fly';
        G.tut.t = 0;
        duckHud(L('MOUSE: LOOK AND STEER · W: FASTER · SPACE: CLIMB', 'RATÓN: MIRAR Y GIRAR · W: MÁS RÁPIDO · ESPACIO: SUBIR'));
    } else if (e.type === 'land' && G.tut.step === 'fly') {
        G.tut.step = 'takeoff';
        duckHud(L('PRESS SPACE TO TAKE OFF AGAIN', 'PULSA ESPACIO PARA DESPEGAR OTRA VEZ'));
    } else if (e.type === 'land' && G.tut.step === 'land') {
        G.tut = null;
        state.ducks.flown = true;
        state.save();
        stage(L('YOU CAN FLY!', '¡YA SABES VOLAR!'), '');
        sfx.play('achievement');
        duckHud(HINT_RIDE());
    }
}
const fmtTime = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;
let wrongAt = 0;
// Presentación de un pato nuevo (o legendario o mítico, aunque se tenga): en el centro, con los rayos
// de su rareza, su dibujo grande saltando y su nombre (DEBUG > ARTE > PATOS POR RAREZA)
let revealT = 0;
function duckReveal(d, fresh) {
    if (!(Settings.art && Settings.artRarity)) return;
    const el = $('well-reveal');
    el.style.setProperty('--tier', d.rarity.color);
    el.innerHTML = `<div class="rays"></div><div class="duck-hero">${duckPic(d)}</div><b>${d.name}</b><em>${d.rarity.name}${fresh ? L(' · NEW!', ' · ¡NUEVO!') : ''}</em>`;
    el.className = 'well-reveal in duck-reveal';
    clearTimeout(revealT);
    revealT = setTimeout(() => {
        el.className = 'well-reveal out duck-reveal';
        revealT = setTimeout(() => (el.className = 'well-reveal hidden'), 300);
    }, d.tier >= 2 ? 2200 : 1500);
}
function duckEvents(evs) {
    for (const e of evs) {
        tutEvent(e);
        if (e.type === 'hit') sfx.play('boing');
        else if (e.type === 'miss') sfx.play('miss');
        else if (e.type === 'break') {
            sfx.play('boing');
            sfx.play('deny');
            medal(e.left > 1 ? L(`IT BROKE FREE! ${e.left} MORE LASSOS`, `¡SE HA SOLTADO! ${e.left} LAZOS MÁS`) : L('IT BROKE FREE! ONE MORE LASSO', '¡SE HA SOLTADO! UN LAZO MÁS'));
        } else if (e.type === 'catch') {
            const d = e.def, D = state.ducks, fresh = !D.caught[d.id];
            D.caught[d.id] = (D.caught[d.id] || 0) + 1;
            // (la suerte garantizada: lo que se lleva sin un legendario y sin un mítico)
            D.dryL = d.tier >= 2 ? 0 : D.dryL + 1;
            D.dryM = d.tier === 3 ? 0 : D.dryM + 1;
            D.recent = [d.id, ...D.recent.filter((id) => id !== d.id)].slice(0, 8);
            if (!D.fav.length) pond.setShow(showDucks());
            state.save();
            sfx.quack();
            sfx.play(d.rarity.sfx);
            medal(`${d.name} · ${d.rarity.name}${fresh ? L(' · NEW!', ' · ¡NUEVO!') : ''}`, 'reward');
            if (fresh || d.tier >= 2) duckReveal(d, fresh);
            if (fresh && caughtN() === DUCKS.length) stage(L(`ALL ${DUCKS.length} DUCKS!`, `¡LOS ${DUCKS.length} PATOS!`), L('THE GREATEST DUCK WRANGLER', 'EL MAYOR CAZADOR DE PATOS'));
            if (pond.solo) pond.soloMode(false);
            if (G.tut && G.tut.step === 'lasso') {
                dropColumn(G.tut.col);
                stageHide();
                G.tut = { step: 'wheat', t: 0, id: d.id }; // (el del tutorial con el trigo)
            } else if (!state.ducks.flown && !G.tut) G.tut = { step: 'wait', t: 0, id: d.id };
        } else if (e.type === 'start') {
            const col = e.c.color;
            stage(e.c.name, L('GO!', '¡YA!'), true);
            sfx.play('go');
            sfx.play('boost');
            renderer.flash(col, 0.35);
            rig.shake(0.3);
            farmParticles.burst(e.at.x, e.at.y, e.at.z, 70, [col, 0xffffff, col], { speed: 9, up: 3, size: 0.2, ttl: 0.9 });
        } else if (e.type === 'ring') {
            const S = state.ducks.splits[e.c.id];
            if (S && S[e.k - 1] != null) showSplit(e.t - S[e.k - 1]);
            sfx.play('coin', 0, { rate: 1 + e.k * 0.07, vary: 0 });
            renderer.flash(e.c.color, 0.15);
            farmParticles.burst(e.at.x, e.at.y, e.at.z, 30, [e.c.color, 0xffffff], { speed: 6, up: 1.5, size: 0.16, ttl: 0.6 });
        } else if (e.type === 'finish') {
            const D = state.ducks, id = e.c.id, best = D.best[id], rec = !best || e.time < best, par = pond.par[e.c.i];
            const was = medalOf(best, par), got = medalOf(e.time, par);
            if (best) showSplit(e.time - best);
            if (rec) {
                D.best[id] = e.time;
                // (la vuelta del récord: el fantasma y sus tiempos por aro)
                if (e.duck && e.path) D.ghosts[id] = { d: e.duck, p: e.path };
                D.splits[id] = e.splits;
            }
            D.runs[id] = [e.time, ...(D.runs[id] || [])].slice(0, 5);
            D.tries[id] = (D.tries[id] || 0) + 1;
            state.save();
            const mName = got >= 0 ? ` · ${RUN_MEDALS[got].name}` : '';
            stage(fmtTime(e.time), (rec ? L('NEW RECORD!', '¡NUEVO RÉCORD!') : `${L('BEST', 'MEJOR')} ${fmtTime(best)}`) + mName);
            sfx.play('win');
            if (rec) sfx.play('achievement');
            if (got >= 0 && (was < 0 || got < was)) medal(L(`${RUN_MEDALS[got].name} MEDAL!`, `¡MEDALLA DE ${RUN_MEDALS[got].name}!`), 'reward');
            // (el primero acabado abre el siguiente)
            if (!best && CIRCUITS[e.c.i + 1] && circuitOpen(e.c.i + 1)) {
                medal(`${L('NEW CIRCUIT', 'NUEVO CIRCUITO')}: ${CIRCUITS[e.c.i + 1].name}`, 'reward');
                pond.showStarts();
            }
            renderer.flash(0xffffff, 0.4);
            for (let i = 0; i < 3; i++) farmParticles.burst(e.at.x, e.at.y + i, e.at.z, 50, [e.c.color, 0xffffff, 0xffd23f], { speed: 10, up: 5, size: 0.22, ttl: 1.2 });
        } else if (e.type === 'cancel') {
            medal(L('CIRCUIT CANCELLED: TOO LONG WITHOUT A RING', 'CIRCUITO CANCELADO: MUCHO RATO SIN PASAR UN ARO'));
            sfx.play('deny');
        } else if (e.type === 'wrong' && G.time - wrongAt > 2) {
            wrongAt = G.time;
            medal(L('WRONG WAY: ENTER FROM THE OTHER SIDE', 'AL REVÉS: ENTRA POR EL OTRO LADO'));
            sfx.play('deny');
        } else if (e.type === 'takeoff') sfx.play('whoosh');
        else if (e.type === 'land') sfx.play('drop');
    }
}
// La colección: la Patodex (ui/Patodex.js), con su ficha, su lista y sus filtros
// (su pato en 3D, el mismo del prado pero con un contorno más fino: de cerca, el normal se ve tosco;
// como en las fotos de las armas)
const DEX_OUTLINE = 0.018;
function dexModel(def) {
    pond.outlineW = DEX_OUTLINE;
    try { return pond.model(def); } finally { pond.outlineW = undefined; }
}
const FAV_N = 8;
const dex = createPatodex({ root: $('duck-book'), state, sfx, canRide: () => !!ride.mode, onRide: (id) => mountDuck(id), onFav: (id) => toggleFav(id), model: dexModel });
const renderDuckBook = () => dex.render();
$('btn-dex').addEventListener('click', (e) => { e.stopPropagation(); sfx.unlock(); openDuckMenu('duck-book'); }); // (como tapBtn: input.js aún no está listo aquí)
function toggleFav(id) {
    const D = state.ducks;
    if (D.fav.includes(id)) D.fav = D.fav.filter((f) => f !== id);
    else if (D.fav.length >= FAV_N) { medal(L(`THE POND FITS ${FAV_N} DUCKS`, `EN EL ESTANQUE CABEN ${FAV_N} PATOS`)); return sfx.play('deny'); }
    else D.fav = [...D.fav, id];
    state.save();
    pond.setShow(showDucks());
    sfx.quack();
    renderDuckBook();
}
function renderDuckTimes() {
    const D = state.ducks;
    const got = RUN_MEDALS.map((m, k) => CIRCUITS.filter((c) => medalOf(D.best[c.id], pond.par[c.i]) === k).length);
    $('duck-times-sum').textContent = RUN_MEDALS.map((m, k) => `${m.name} ${got[k]}`).join(' · ');
    setHtml($('duck-times-list'), CIRCUITS.map((c) => {
        if (!circuitOpen(c.i)) return `<div class="duck-time locked"><b>${c.i + 1}. ???</b><span class="best">${ico('lock')}</span><small>${c.wild && !state.ducks.wilds ? L('BEYOND THE CLOUDS...', 'MÁS ALLÁ DE LAS NUBES...') : `${L('FINISH', 'ACABA')} ${CIRCUITS[c.i - 1].name} ${L('TO OPEN IT', 'PARA ABRIRLO')}`}</small></div>`;
        const best = D.best[c.id], m = medalOf(best, pond.par[c.i]);
        return `<div class="duck-time"${m >= 0 ? ` style="--m:${RUN_MEDALS[m].color}"` : ''}><b>${c.i + 1}. ${c.name}</b><span class="best">${m >= 0 ? `<i class="duck-medal-ico"></i>` : ''}${best ? fmtTime(best) : '--:--'}</span>`
            + `<span>${c.n} ${L('RINGS', 'AROS')} · ${L('RUNS', 'INTENTOS')} ${D.tries[c.id] || 0}${D.ghosts[c.id] ? ` · ${L('GHOST', 'FANTASMA')}` : ''}</span><span></span>`
            + `<span class="duck-pars">${RUN_MEDALS.map((x, k) => `<span class="duck-medal" style="--m:${x.color}">${x.name} ${fmtTime(pond.par[c.i][k])}</span>`).join(' ')}</span>`
            + `<small>${(D.runs[c.id] || []).length ? `${L('LAST', 'ÚLTIMOS')}: ${D.runs[c.id].map(fmtTime).join(' · ')}` : L('FLY THROUGH ITS GLOWING RING TO START', 'CRUZA SU ARO BRILLANTE PARA EMPEZAR')}</small></div>`;
    }).join(''));
}
function openDuckMenu(id) {
    if (G.tut) return sfx.play('deny');
    closeDuckMenus();
    if (locked()) document.exitPointerLock();
    keys.clear();
    if (id === 'duck-book') dex.open(); else { renderDuckTimes(); $(id).classList.remove('hidden'); }
    sfx.play('open');
}
function closeDuckMenus() {
    $('duck-book').classList.add('hidden');
    $('duck-times').classList.add('hidden');
}
// Ficha del edificio o del campo tocado
// stay: sin mover la cámara (el clic derecho)
// Cerrar las hojas abiertas de la granja (mercader, pozo, tienda del ovni) al ir a otro sitio
// (menos keep: la que se va a abrir)
function closeSheets(keep = null) {
    let any = false;
    for (const id of ['merchant', 'well', 'ufo-shop']) {
        if (id === keep || $(id).classList.contains('hidden')) continue;
        $(id).classList.add('hidden');
        any = true;
    }
    if (any && !keep) rig.zoomTarget = 1;
}
function select(what, stay = false) {
    if (what) closeSheets();
    // El granero es el cuartel de las rachas de bajas: abre su menú (sin abrir, se abre)
    if (what && (what.structure === 'barn' || what.structure === 'silo' || what.structure === 'range') && !state.open('barn')) return openBarn();
    if (what && what.structure === 'range' && state.open('barn')) return goRange();
    if (what && what.structure === 'barn') {
        select(null);
        farm.byId.barn.select();
        if (!stay) rig.focus(farm.byId.barn.def.x, farm.byId.barn.def.z + 1);
        return openStreaks();
    }
    G.selected = what;
    const panel = $('panel');
    if (!what) {
        panel.classList.add('hidden');
        return;
    }
    sfx.play('ui');
    panel.classList.remove('hidden', 'in');
    void panel.offsetWidth;
    panel.classList.add('in');
    if (what.structure) {
        const m = farm.byId[what.structure];
        m.select();
        if (!stay) rig.focus(m.def.x, m.def.z + 1);
    } else if (!stay) {
        const f = farm.fields[what.field].rect;
        rig.focus(f.cx, f.cz + 1);
    }
    refreshPanel();
}

function refreshPanel() {
    $('panel-info').classList.add('hidden');
    if (!G.selected) return;
    const title = $('panel-title'), text = $('panel-text'), bar = $('panel-bar'), act = $('panel-action'), up = $('panel-upgrade');
    if (G.selected.structure === 'house') return refreshHousePanel(title, text, bar, act, up);
    if (G.selected.structure) {
        const m = farm.byId[G.selected.structure];
        title.textContent = m.def.name;
        text.textContent = INFO[G.selected.structure];
        bar.parentElement.classList.add('hidden');
        act.classList.add('hidden');
        up.classList.add('hidden');
        return;
    }
    const id = G.selected.field, def = FIELD_BY_ID[id], f = state.fields[id], crop = CROPS[def.crop];
    // Parcela en venta: qué hay dentro y el botón de comprarla con oro
    const land = state.landOf(id);
    if (!f.unlocked && land && !state.lands[land.id] && !state.open('lands')) {
        // (aún no está a la venta: bloqueada)
        title.textContent = `${land.name} · ${L('LOCKED', 'BLOQUEADA')}`;
        text.textContent = L('FULL OF JUNK AND NOT FOR SALE... YET.', 'LLENA DE PORQUERÍA Y SIN DUEÑO... DE MOMENTO NO SE VENDE.');
        bar.parentElement.classList.add('hidden');
        act.classList.add('hidden');
        up.classList.add('hidden');
        return;
    }
    if (!f.unlocked && land && !state.lands[land.id]) {
        title.textContent = land.name;
        text.textContent = L(`FOR SALE. FULL OF JUNK, BUT IT HAS ROOM FOR A ${def.name}. PAY IN GOLD FROM THE MERCHANT, THEN BLOW UP ITS BARREL.`, `EN VENTA. LLENA DE PORQUERÍA, PERO AQUÍ CABE: ${def.name}. SE PAGA CON EL ORO DEL COMERCIANTE Y LUEGO SE VUELA SU BARRIL.`);
        bar.parentElement.classList.add('hidden');
        act.classList.remove('hidden');
        act.classList.add('unlock-btn');
        act.disabled = !state.canBuyLand(land.id);
        $('action-ico').className = 'ico gold-ico';
        $('action-label').textContent = `${L('BUY', 'COMPRAR')} ${state.landPrice(land.id)}`;
        up.classList.add('hidden');
        return;
    }
    act.disabled = false;
    // Terreno bloqueado: qué falta para desbloquearlo (el otro campo al máximo) o el botón
    if (!f.unlocked) {
        const can = state.canUnlock(id);
        title.textContent = def.locked.name;
        bar.parentElement.classList.toggle('hidden', can);
        if (can) text.textContent = L('FULL OF RUSTY JUNK. HIT THE RED BARREL FROM FAR AWAY TO BLOW IT ALL UP!', 'LLENO DE CHATARRA OXIDADA. ¡DALE AL BARRIL ROJO DESDE LEJOS PARA VOLARLO TODO!');
        else if (!def.locked.after) {
            // (el trigo, con el granero aún cerrado)
            text.textContent = L('FULL OF RUSTY JUNK. OPEN THE BARN FIRST.', 'LLENO DE CHATARRA OXIDADA. ABRE ANTES EL GRANERO.');
            bar.parentElement.classList.add('hidden');
        } else {
            const after = FIELD_BY_ID[def.locked.after], af = state.fields[after.id];
            text.textContent = L(`FULL OF RUSTY JUNK. MAX OUT THE ${after.name} (LV.${after.levels.length}) TO UNLOCK IT.`, `LLENO DE CHATARRA OXIDADA. SUBE EL ${after.name} AL NIVEL MÁXIMO (NV.${after.levels.length}) PARA DESBLOQUEARLO.`);
            bar.style.width = `${Math.round(((af.level + 1) / after.levels.length) * 20) * 5}%`;
        }
        act.classList.toggle('hidden', !can);
        act.classList.add('unlock-btn');
        $('action-ico').className = 'ico barrel-ico';
        $('action-label').textContent = L('UNLOCK!', '¡DESBLOQUEAR!');
        up.classList.add('hidden');
        return;
    }
    const p = state.progress(id), ready = state.isReady(id);
    title.textContent = `${def.name} ${L('LV', 'NV')}.${f.level + 1}`;
    const what = crop.unit;
    text.textContent = (ready
        ? L(`RIPE! ${f.left} ${what} TO HARVEST.`, `¡MADURO! ${f.left} ${what} PARA RECOGER.`)
        : p >= 1 && state.waitsNight(id) ? L('THEY ONLY COME OUT AT NIGHT: COME BACK WHEN IT GETS DARK.', 'SOLO SALEN DE NOCHE: VUELVE CUANDO OSCUREZCA.')
        : `${L('GROWING... READY IN', 'CRECIENDO... LISTO EN')} ${fmt((1 - p) * crop.growTime)}`)
        + (!f.turrets ? '' : f.ammo > 0
            ? ` ${L(`THE TURRET HARVESTS IT BY ITSELF (AMMO ${f.ammo}/${TURRETS.ammo}).`, `LA TORRETA LO RECOGE SOLA (MUNICIÓN ${f.ammo}/${TURRETS.ammo}).`)}`
            : ` ${L('THE TURRET IS OUT OF AMMO: RELOAD IT WITH GOLD.', 'LA TORRETA SE HA QUEDADO SIN MUNICIÓN: RECÁRGALA CON ORO.')}`);
    bar.parentElement.classList.remove('hidden');
    bar.style.width = `${Math.round(p * 20) * 5}%`;
    // Sus cifras: lo que da cada cosecha, lo que tarda, lo que da por hora y lo que trae el
    // siguiente nivel
    const lv = def.levels[f.level], nx = def.levels[f.level + 1], perH = Math.round((lv.sheaves * 3600) / crop.growTime);
    const info = [[L('HARVEST', 'COSECHA'), lv.sheaves], [L('GROWS IN', 'CRECE EN'), fmt(crop.growTime)], [L('PER HOUR', 'POR HORA'), perH], [L('NEXT LV', 'SIG. NIVEL'), nx ? `+${nx.sheaves - lv.sheaves}` : L('MAX', 'MÁX')]]
        .map(([k, v]) => `<span>${k}<b>${v}</b></span>`).join('');
    if ($('panel-info').innerHTML !== info) $('panel-info').innerHTML = info;
    $('panel-info').classList.remove('hidden');
    act.classList.toggle('hidden', !ready);
    act.classList.remove('unlock-btn');
    $('action-ico').className = `ico ${crop.icon}-ico`;
    $('action-label').textContent = L('HARVEST!', '¡RECOGER!');
    // Mejora: más grande y con más blancos, pagando lo que pida (trigo, tomates...). Con el
    // campo al máximo, la mejora extra: sus torretas automáticas
    // Con la torreta puesta, el botón es su recarga (con oro), y llena: AUTOMÁTICO
    const maxed = state.maxed(id), turrets = maxed && !f.turrets, armed = !!f.turrets;
    const full = armed && f.ammo >= TURRETS.ammo, reload = armed && !full;
    up.classList.remove('hidden');
    up.classList.toggle('turret-up', turrets || reload);
    up.classList.toggle('turret-empty', armed && f.ammo <= 0);
    up.disabled = reload ? !state.canReloadTurret(id) : turrets ? !state.canBuyTurrets(id) : !state.canUpgrade(id);
    setHtml($('upgrade-label'), full ? `${ico('turret')}${L('AUTOMATED', 'AUTOMÁTICO')}` : reload ? `${ico('turret')}${L('RELOAD', 'RECARGAR')}` : turrets ? `${ico('turret')}${L('TURRET', 'TORRETA')}` : L('UPGRADE', 'MEJORAR'));
    const price = reload ? { gold: state.reloadCost(id) } : full ? {} : turrets ? state.turretCost(id) : state.cost(id);
    const cost = costHtml(price);
    if ($('upgrade-cost').innerHTML !== cost) $('upgrade-cost').innerHTML = cost;
    up.classList.toggle('maxed', full);
}

// Comprar la parcela de un campo con oro: ya es tuya (la sombra se retira desde su poste, que
// salta, y se iza tu bandera) y queda lista para volar su barril
let ambT = 0;
// La voz de cada granja en el ambiente del mapa (las que están cerca de la cámara)
const FIELD_VOICE = { milk: 'moo', egg: 'cluck', wool: 'baa', truffle: 'oink', pumpkin: 'bleat', honey: 'buzz', fish: 'water', sunflower: 'water' };
// Ambiente del mapa, alrededor de la cámara: viento en lo alto, agua cerca del río y del lago,
// pájaros de día (grillos y algún búho de noche) y los animales de las granjas cercanas
const ISLAND_SOUND = { glacier: ['ice', 0.6], peaks: ['wind', 0.6, 'eagle', 0.12], volcano: ['lava', 0.7], desert: ['sand', 0.55], coast: ['waves', 0.55], swamp: ['frog', 0.7], jungle: ['jungle', 0.6], shrooms: ['chime', 0.45] };
function islandAmbient(x, z, night) {
    let best = null, bd = 1e9;
    for (const I of WILD_BIOMES) {
        const [cx, cz] = FARM.valley.toXZ(I.at[0], I.at[1]), d = Math.hypot(cx - x, cz - z) - I.R;
        if (d < bd) { bd = d; best = { I, cx }; }
    }
    if (!best || bd > 50) return;
    const S = ISLAND_SOUND[best.I.id], vol = Math.max(0.2, 1 - Math.max(0, bd) / 50), pan = Math.max(-0.8, Math.min(0.8, (best.cx - x) / 30));
    if (Math.random() < S[1]) sfx.ambient(S[0], vol, pan);
    if (S[2] && Math.random() < S[3]) sfx.ambient(S[2], vol, pan);
    if (night && best.I.id !== 'volcano' && Math.random() < 0.3) sfx.ambient(best.I.id === 'swamp' ? 'frog' : 'cricket', vol * 0.7, pan);
}
function updateAmbient(dt) {
    if ((ambT -= dt) > 0) return;
    ambT = 0.5 + Math.random() * 0.8;
    const x = ride.mode ? ride.x : rig.fx, z = ride.mode ? ride.z : rig.fz, r = regionAt(x, z), merchant = PLACES.find((P) => P.id === 'merchant'), night = dayNight.night;
    // Sobre una isla flotante (o cerca): su sonido, más fuerte cuanto más cerca
    if (wildsWorld && r === OUT) return islandAmbient(x, z, night);
    let water = false;
    for (let k = 0; k < 8 && !water; k++) water = isWater(x + Math.cos(k) * 9, z + Math.sin(k) * 9);
    const pan = (Math.random() - 0.5) * 1.2;
    if (groundAt(x, z) > 14 || r === -1) { if (Math.random() < 0.5) sfx.ambient('wind', 1, pan); }
    else if (water && Math.random() < 0.6) sfx.ambient('water', 1, pan);
    if (night) {
        if (Math.random() < 0.45) sfx.ambient('cricket', 0.8, pan);
        if (Math.random() < 0.03) sfx.ambient('owl', 0.8, pan);
    } else if (r === merchant.ri ? Math.random() < 0.7 : r < 0 ? Math.random() < 0.35 : Math.random() < 0.15) sfx.ambient('bird', r === merchant.ri ? 1 : 0.7, pan);
    // La granja más cercana con animales (a menos de 18 casillas), de vez en cuando, por su lado
    if (Math.random() < 0.22) {
        let best = null, bd = 18;
        for (const v of farm.views) {
            if (v.locked || !FIELD_VOICE[v.crop]) continue;
            const w = farm.world(v.rect.cx, 0, v.rect.cz), d = Math.hypot(w.x - x, w.z - z);
            if (d < bd) { bd = d; best = { v, w }; }
        }
        if (best && !(night && best.v.crop === 'honey')) sfx.ambient(FIELD_VOICE[best.v.crop], 0.9 * (1 - bd / 22), Math.max(-0.8, Math.min(0.8, (best.w.x - x) / 14)));
    }
}

let landTour = null;
function updateLandTour(dt) {
    if (!landTour) return;
    const T = landTour, k = Math.min(1, (T.t += dt) / 3.2), e = k * k * (3 - 2 * k);
    rigFocus(T.a.x + (T.b.x - T.a.x) * e, T.a.z + (T.b.z - T.a.z) * e, T.a.y);
    rig.zoomTarget = 2.6 - 1.25 * e;
    if (k >= 1) landTour = null;
}
function buyLand(id) {
    const land = state.landOf(id);
    if (!land || !state.buyLand(land.id)) return sfx.play('deny');
    select(null);
    farm.ownLand(land.id);
    // Un vuelo por la parcela mientras se retira la sombra: de lejos, toda; luego, hacia su poste
    const [x0, z0, x1, z1] = land.rect, a = toWorld((x0 + x1) / 2, (z0 + z1) / 2), b = toWorld(land.post.x, land.post.z);
    landTour = { t: 0, a, b };
    rigFocus(a.x, a.z, a.y);
    rig.zoomTarget = 2.6;
    rig.shake(0.12);
    sfx.play('land');
    updateCounts();
    stage(L('IT IS YOURS!', '¡AHORA ES TUYA!'), L('IT IS FILTHY: BLOW UP ITS BARREL TO CLEAR IT', 'ESTÁ SUCIA: VUELA SU BARRIL PARA LIMPIARLA'));
    refreshPanel();
}

// Torreta automática: aparecen sacos en las 4 esquinas del campo, la torreta en uno de ellos, y
// desde ya lo recoge sola
function buyTurrets(id, force = false) {
    if (G.mode !== 'farm' || !state.buyTurrets(id, force)) return;
    farm.setTurrets(id);
    const f = farm.fields[id].rect;
    select(null);
    // (lejos: que se vea el campo entero, con los sacos y la torreta bajando en paracaídas)
    rig.focus(f.cx, f.cz - 2);
    rig.zoomTarget = Math.max(rig.zoomTarget, 2.8);
    sfx.play('whoosh');
    updateCounts();
}
// Cada golpe de la llegada de la torreta (Farm.updateDrop): polvo, sonido y temblor; al final, su cartel
farm.onDrop = (kind, x, z) => {
    if (kind === 'bag') {
        farmFx.burst(x, 0.3, z, 16, [THEME.dust, 0x8a7a5a], { speed: 2.2, up: 1.6, size: 0.14, ttl: 0.5 });
        rig.shake(0.12);
        sfx.play('crateBreak');
    } else if (kind === 'land') {
        farmFx.burst(x, 0.6, z, 30, [THEME.dust, 0x6a7a5a, 0xffffff], { speed: 3, up: 2.4, size: 0.16, ttl: 0.7 });
        rig.shake(0.25);
        sfx.play('boom');
    } else {
        farmFx.burst(x, 1.4, z, 24, [0xffe03a, 0xff9a1f, 0xffffff], { speed: 4, up: 5, size: 0.1, ttl: 0.6 });
        sfx.play('power');
        stage(L('TURRET ONLINE!', '¡TORRETA EN MARCHA!'), L('IT HARVESTS THE FIELD BY ITSELF', 'RECOGE EL CAMPO SOLA'));
        refreshPanel();
    }
};

// Recogida automática en el mapa: cada campo con torretas, mientras está maduro, recoge una mata
// cada poco (lo de las torretas no suma a las rachas). El campo en el que estás disparando lo
// recogen sus torretas en el campo de tiro.
const autoT = {};
function autoHarvest(dt) {
    for (const def of FARM.fields) {
        const id = def.id;
        if (!state.fields[id].turrets || (G.mode !== 'farm' && id === G.snipeField) || !state.isReady(id) || state.turretEmpty(id)) continue;
        if ((autoT[id] = (autoT[id] || 0) + dt) < TURRETS.every) continue;
        autoT[id] = 0;
        state.collect(id);
        turretShot(id);
        updateCounts();
        // En el mapa, un +1 con el cultivo sale de donde acaban de acribillar
        const at = G.mode === 'farm' && farm.turretSpot(id);
        if (at) {
            farm.world(at.x, 1.4, at.z, _b).project(rig.camera);
            if (_b.z < 1) killPop((_b.x * 0.5 + 0.5) * innerWidth, (-_b.y * 0.5 + 0.5) * innerHeight, CROPS[def.crop].icon, 'auto-pop');
        }
    }
}

// Cada mata que recoge una torreta gasta una de su munición; al acabarse, se para y lo avisa
function turretShot(id) {
    if (!state.useTurretAmmo(id)) return;
    if (!state.turretEmpty(id)) {
        if (G.selected && G.selected.field === id) refreshPanel();
        return;
    }
    medal(`${L('TURRET OUT OF AMMO', 'TORRETA SIN MUNICIÓN')}: ${CROPS[FIELD_BY_ID[id].crop].name || FIELD_BY_ID[id].name}`, 'empty');
    sfx.play('warn');
    refreshSigns();
    refreshPanel();
}

// Recargar la torreta de un campo con oro: las monedas vuelan del contador y se pone en marcha
function reloadTurret(id) {
    if (G.mode !== 'farm' || !state.reloadTurret(id)) return sfx.play('deny');
    sfx.play('coin');
    setTimeout(() => sfx.play('reloaded'), 160);
    medal(L('TURRET RELOADED', 'TORRETA RECARGADA'), 'reward');
    updateCounts();
    refreshSigns();
    refreshPanel();
}

function upgradeField(id) {
    if (G.mode !== 'farm' || !state.upgrade(id)) return;
    farm.setLevel(id, state.fields[id].level);
    const f = farm.fields[id].rect;
    rig.focus(f.cx, f.cz + 1);
    rig.shake(0.14);
    for (let k = 0; k < 6; k++) farmFx.burst(f.x + Math.random() * f.w, 0.2, f.z + Math.random() * f.d, 6, [THEME.dust, 0xd9b77a, 0xffe03a], { speed: 2, up: 1.6, size: 0.12, ttl: 0.5 });
    sfx.play('upgrade');
    updateCounts();
    stage(L('FIELD UPGRADED!', '¡CAMPO MEJORADO!'), `${CROPS[FIELD_BY_ID[id].crop].unit}: ${state.sheaves(id)}`);
    refreshPanel();
}

// Un campo desbloqueado en el campo de tiro: en el mapa se va la chatarra y brotan las plantas
function revealUnlocked() {
    for (const v of farm.views) {
        if (!v.locked || !state.fields[v.id].unlocked) continue;
        farm.unlock(v.id);
        updateCounts();
        const f = v.rect;
        rig.focus(f.cx, f.cz + 1);
        rig.shake(0.2);
        for (let k = 0; k < 10; k++) farmFx.burst(f.x + Math.random() * f.w, 0.2, f.z + Math.random() * f.d, 6, [THEME.dust, 0x8a5a34, 0x6f8a3a], { speed: 2.4, up: 2, size: 0.14, ttl: 0.6 });
        setTimeout(() => stage(L('LAND CLEARED!', '¡TERRENO LIMPIO!'), `${L('UNLOCKED', 'DESBLOQUEADO')}: ${FIELD_BY_ID[v.id].name}`), 300);
        return true;
    }
    return false;
}

// Racha de granadas (arriba): cuántas lleva, lo que le queda a la barra y la siguiente granada.
// Racha alienígena (a la izquierda): cuántos alienígenas lleva y por dónde va hacia cada recompensa
function updateStreak() {
    const n = sniper.streak, el = $('streak');
    el.classList.toggle('hidden', n <= 0 || sniper.unlocking || !sniper.tracks.crop);
    if (n > 0) {
        $('streak-n').textContent = n;
        $('streak-fill').style.width = `${Math.round(Math.max(0, sniper.streakT / sniper.streakMax) * 40) * 2.5}%`;
        el.classList.toggle('low', sniper.streakT < 1);
        const next = sniper.streaks('crop').find((k) => k.at > n);
        $('streak-next').textContent = next ? `${L('NEXT', 'SIGUIENTE')}: ${next.at} ${next.short}` : L('MAX STREAK!', '¡RACHA MÁXIMA!');
    }
    // Lo que queda en el campo (también baja cuando roban)
    const left = String(sniper.field.remaining);
    if (!sniper.unlocking && $('left-count').textContent !== left) $('left-count').textContent = left;
    const a = sniper.aliens, steps = sniper.streaks('alien');
    $('alien-streak').classList.toggle('hidden', sniper.unlocking || !sniper.tracks.alien || !steps.length);
    if (!steps.length) return;
    $('as-n').textContent = a;
    renderAlienTower(steps);
    // Las rayas se encienden de una en una; la recompensa que viene, parpadeando
    if (alienLit !== a) {
        alienLit = a;
        alienSegs.forEach((seg, i) => seg.classList.toggle('on', i < a));
        const next = steps.find((x) => x.at > a);
        for (const k of steps) {
            const row = $(`as-${k.id}`);
            row.classList.toggle('done', a >= k.at);
            row.classList.toggle('next', k === next);
        }
    }
}

// Torre de la racha alienígena: una raya por alienígena hasta la última recompensa, de abajo a
// arriba, con el icono de cada recompensa junto a su raya (se rehace solo si DEBUG cambia los
// números)
let alienTowerKey = '', alienSegs = [], alienLit = -1;
function renderAlienTower(steps) {
    const key = steps.map((k) => `${k.id}${k.at}`).join();
    if (key === alienTowerKey) return;
    alienTowerKey = key;
    alienLit = -1;
    const top = steps[steps.length - 1].at, rows = [];
    for (let n = 1; n <= top; n++) {
        const k = steps.find((x) => x.at === n);
        rows.push(`<div class="as-row${k ? ' as-mile' : ''}"${k ? ` id="as-${k.id}"` : ''}><i class="as-seg"></i>${k ? `<i class="ks-ico" style="--ico: var(--px-${k.icon})"></i><b>${k.at}</b>` : ''}</div>`);
    }
    $('as-tower').innerHTML = rows.reverse().join('');
    alienSegs = [...$('as-tower').querySelectorAll('.as-seg')].reverse();
}

// Guiando el misil: altura en la interfaz
function updatePredator() {
    const p = sniper.ks.predator;
    if (p) $('pred-alt').textContent = `${L('ALT', 'ALT')} ${Math.max(0, Math.round(p.y))}M`;
}

// La música del sitio: la granja (o, con su menú abierto, el pueblo o el pozo) o el campo de tiro
// de lo que se recoge. Se mira en cada fotograma: si cambia, el tema nuevo entra al compás
// siguiente (core/Music.js), sin cortes. hushed: el silencio del prólogo antes de la nuclear
G.hushed = false; let wasNight = null;
function wantedTheme() {
    if (G.mode === 'toSnipe') return themeOf(goSnipe.unlock || goSnipe.practice ? 'range' : G.snipeField ? FIELD_BY_ID[G.snipeField].crop : 'wheat');
    if (G.mode === 'snipe') return themeOf(sniper.unlocking || sniper.practice ? 'range' : sniper.crop);
    // (el trigo mágico: en el prólogo y mientras está en el mapa, su música)
    if (G.mode === 'prologue' || (prologue.active && prologue.phase === 'map')) return THEMES.magic;
    if (wellCine || !$('well').classList.contains('hidden')) return THEMES.well;
    if (townCine || !$('merchant').classList.contains('hidden')) return THEMES.village;
    return THEMES.farm;
}
function startMusic() {
    G.hushed = false;
    syncMusic();
}
function syncMusic() {
    music.night = dayNight.night;
    // Al hacerse de día o de noche: el gallo, o las campanas y los grillos
    if (wasNight !== null && dayNight.night !== wasNight && G.mode !== 'prologue' && !prologue.active) sfx.play(dayNight.night ? 'dusk' : 'dawn');
    wasNight = dayNight.night;
    if (G.hushed || !Settings.music || !sfx.ctx) return;
    music.start(wantedTheme());
}

export { duckMenuOpen, NO_KEYS, enterDucks, updateEntryCine, exitDucks, setDuckView, duckHud, duckArrow, throwLasso, mountDuck, dismount, updateTut, duckReveal, duckEvents, openDuckMenu, closeDuckMenus, closeSheets, select, refreshPanel, updateAmbient, updateLandTour, buyLand, buyTurrets, autoHarvest, turretShot, reloadTurret, upgradeField, revealUnlocked, updateStreak, updatePredator, startMusic, syncMusic };
