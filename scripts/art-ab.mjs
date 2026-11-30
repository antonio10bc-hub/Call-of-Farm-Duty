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
