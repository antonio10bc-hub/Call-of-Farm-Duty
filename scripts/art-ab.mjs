// npm run art:ab [-- solo,otro]: las capturas antes/después del revamp de arte (docs/art-bible.md), con
// el arte apagado (DEBUG > ARTE > TODO) y encendido, en la misma cámara y a la misma hora, y la página
// art-shots/compare.html para verlas lado a lado. Van en art-shots/ (fuera de test-results/, que
// Playwright vacía al arrancar). Con nombres (p. ej. "ui,mapa"), solo esas parejas.
import { spawnSync } from 'node:child_process';
import { writeFileSync, existsSync } from 'node:fs';

const OUT = 'art-shots';
// nombre: [título, argumentos de npm run shot, archivo que sale]
const SETS = {};
for (const t of ['day', 'golden', 'night']) {
    SETS[`valle-${t}`] = [`granero, vacas y pueblo · ${t}`, ['--time', t, '--unlock', 'milk,wool', '--level', '3', '--merchant', '--own', 'all', '--at', 'granero:15,15', '--at', 'vacas:-15,-15', '--at', 'pueblo:41,-13'], ['granero', 'vacas', 'pueblo']];
}
SETS.mapa = ['mapa · golden', ['--time', 'golden', '--map'], ['map']];
SETS['tiro-noche'] = ['campo de tiro · noche', ['--time', 'night', '--snipe', 'wheat'], ['snipe-wheat']];
SETS.ui = ['UI · campo de tiro con dos +1', ['--snipe', 'wheat', '--wait', '350', '--eval', 'game.sniper.hooks.onAlien(0.1,0.1); game.sniper.hooks.onAlien(-0.4,0.3); 1'], ['snipe-wheat']];
SETS.scroll = ['UI · selector de arma con su barra de desplazamiento', ['--wait', '1200', '--eval', "game.select({structure: 'barn'}); setTimeout(() => document.querySelector('.lo-slot').click(), 300); 1"], ['shot']];
// Efectos (con partículas: --fx). Se dispara desde la consola y se captura al poco
const SN = (js, wait) => ['--fx', '--snipe', 'wheat', '--wait', String(wait), '--eval', `(() => { const sn = game.sniper; ${js}; return 1; })()`];
SETS.disparo = ['VFX · disparo: humo, destello, anillo, chispas y polvo', SN("sn.lookAt(sn.field.targets.find((s) => s.alive).x, 0.5, sn.field.targets.find((s) => s.alive).z); setTimeout(() => sn.fire(), 400)", 520), ['snipe-wheat']];
SETS.impacto = ['VFX · impacto por capas (de cerca, con la mira)', SN("const t = sn.field.targets.filter((s) => s.alive).sort((a, b) => Math.hypot(a.x - sn.pos.x, a.z - sn.pos.z) - Math.hypot(b.x - sn.pos.x, b.z - sn.pos.z))[2]; sn.lookAt(t.x, t.y, t.z); sn.setAds(true); setTimeout(() => sn.harvest([t]), 900)", 1020), ['snipe-wheat']];
SETS.mira = ['VFX · mira: viñeta, filo y destello', SN('sn.setAds(true)', 1500), ['snipe-wheat']];
SETS.nuclear = ['VFX · lluvia radiactiva', SN('sn.ks.startNuke()', 7600), ['snipe-wheat']];
SETS.predator = ['VFX · Predator térmico', SN('sn.ks.startPredator()', 1800), ['snipe-wheat']];
// Animales
SETS.susto = ['ANIMALES · sobresalto con un disparo cerca', ['--unlock', 'milk', '--level', '3', '--at', 'vacas:-15,-15', '--zoom', '0.7', '--wait', '220', '--eval', "(async () => { await new Promise((r) => setTimeout(r, 2500)); const { startle } = await import('/src/render/animalLife.js'); for (const s of game.farm.fields.milk.plants) startle(s.cow, 1); return 1; })()"], ['vacas']];
SETS.aviso = ['ANIMALES · aviso de un alienígena (sombra del ovni y haz)', SN('sn.walkers.next = 0; setTimeout(() => { const T = sn.walkers.tele; if (T) sn.lookAt(T.x, 0.5, T.z); }, 250)', 1250), ['snipe-wheat']];
SETS.pato = ['ANIMALES · presentación de un pato mítico', ['--wait', '500', '--eval', "(async () => { const { DUCKS } = await import('/src/content/ducks.js'); game.duckReveal(DUCKS.find((d) => d.tier === 3), true); return 1; })()"], ['shot']];
// Suelo y agua
SETS.suelo = ['SUELO · manchas de hierba, caminos, agua y viento', ['--at', 'lago:60,-60', '--at', 'camino:45,5', '--zoom', '1.3'], ['lago', 'camino']];
SETS.maduro = ['SUELO · el trigo maduro pide que lo cosechen', ['--unlock', 'wheat', '--level', '2', '--at', 'trigo:105,15', '--zoom', '0.8', '--wait', '1500', '--eval', "document.querySelector('#btn-ripen').click(); 1"], ['trigo']];
// Mapa
SETS.vida = ['MAPA · vida del valle de día (pájaros, mariposas y humo) y de noche (luciérnagas)', ['--merchant', '--own', 'all', '--at', 'pueblo:41,-13', '--zoom', '1.1', '--wait', '3500', '--eval', "(() => { const A = game.ambient; A.flockT = 0; setTimeout(() => A.birds.forEach((b) => { b.x += b.dx * 66; b.z += b.dz * 66; }), 400); return 1; })()"], ['pueblo']];
SETS['vida-noche'] = ['MAPA · luciérnagas de noche', ['--time', 'night', '--at', 'prado:-15,15', '--zoom', '0.9', '--wait', '3000'], ['prado']];
SETS.panel = ['UI · panel de un campo', ['--unlock', 'milk', '--level', '2', '--at', 'panel:15,15', '--wait', '1500', '--eval', "game.select({field: 'wheat'}); 1"], ['panel']];

const only = (process.argv[2] || '').split(',').filter(Boolean);
for (const [name, [, args]] of Object.entries(SETS)) {
    if (only.length && !only.includes(name)) continue;
    for (const art of ['off', 'on']) {
        const r = spawnSync('npm', ['run', '-s', 'shot', '--', '--hq', '--art', art, ...args, '--out', `${OUT}/${name}/${art}`], { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' });
        console.log(`${name} ${art}: ${r.status === 0 ? 'ok' : 'FALLO'}`);
    }
}

const rows = [];
for (const [name, [title, , files]] of Object.entries(SETS)) {
    for (const f of files) {
        const a = `${name}/off/${f}.png`, b = `${name}/on/${f}.png`;
        if (existsSync(`${OUT}/${a}`) && existsSync(`${OUT}/${b}`)) rows.push(`<h2>${title} · ${f}</h2><div><img src="${a}"><img src="${b}"></div>`);
    }
}
writeFileSync(`${OUT}/compare.html`, `<!doctype html><meta charset="utf-8"><title>Arte antes/después</title>
<style>body{background:#2a1a0e;color:#fff3d6;font:14px monospace;margin:16px}h2{margin:24px 0 6px;color:#ffd23f}div{display:grid;grid-template-columns:1fr 1fr;gap:8px}img{width:100%;image-rendering:pixelated}</style>
<h1>Izquierda: arte apagado (antes) · derecha: encendido (después)</h1>
${rows.join('\n')}`);
console.log(`${OUT}/compare.html`);
