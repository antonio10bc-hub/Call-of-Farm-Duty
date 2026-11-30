// El montaje del trailer: la plantilla (docs/trailer/plantilla.md) aplicada a Call of Farm Duty.
// Los cortes van a compás de la música de acción del juego (104 bpm: un compás = 2,31 s), así la
// música cambia de tema justo en cada corte.
//
// clips: escena grabada (scenes.mjs), fotograma de entrada, compases (o segundos) y velocidad.
// text: rótulos al estilo del juego (el aviso de escenario: nombre + subtítulo), en segundos.

export const FPS = 30;
export const BAR = (60 / 104) * 4;

export const EDIT = {
    title: 'Call of Farm Duty',
    url: 'call-of-farm-duty.vercel.app',
    cta: 'PLAY FREE IN YOUR BROWSER',
    clips: [
        // 1. GANCHO (0-4,6 s): lo más propio del juego, sin logo: la mira sobre el trigo y disparos
        { scene: 'hook', from: 8, bars: 2, theme: 'wheat' },
        // 2. EL BUCLE (4,6-9,2 s): la granja que lo justifica todo
        { scene: 'map', from: 0, bars: 1, theme: 'wheat' },
        { scene: 'overview', from: 26, bars: 1, theme: 'wheat' },
        // 3. VARIEDAD (9,2-16,2 s): cada cultivo se cosecha a tiros de una forma distinta
        { scene: 'cows', from: 30, bars: 1, theme: 'milk' },
        { scene: 'eggs', from: 40, bars: 1, theme: 'egg' },
        { scene: 'rodeo', from: 40, bars: 1, theme: 'tomato' },
        // 4. AMENAZA (16,2-20,8 s): los alienígenas y el ovni ladrón
        { scene: 'aliens', from: 35, bars: 2, theme: 'wheat' },
        // 5. ESCALADA (20,8-27,7 s): las rachas
        { scene: 'predator', from: 15, bars: 1, theme: 'range' },
        { scene: 'bomber', from: 60, bars: 2, theme: 'range' },
        // 6. CLÍMAX (27,7-34,6 s): la bomba nuclear (la música se calla en el fogonazo)
        { scene: 'nuke', from: 10, bars: 3, theme: 'range', duck: 139 },
        // 7. EL GIRO (34,6-43 s): el mundo es más grande de lo que parece (con su propio rótulo)
        { scene: 'wilds', from: 15, to: 420, speed: 1.6, theme: 'farm' },
        // 8. LOGO sobre el juego (3 s) y TARJETA FINAL (3,5 s)
        { scene: 'wilds', from: 425, sec: 3, hold: true, theme: 'farm', logo: true },
        { card: true, sec: 3.5, theme: 'farm' },
    ],
    text: [
        { at: 1.15, name: 'HARVEST YOUR CROPS', sub: '...WITH A SNIPER RIFLE' },
        { at: 2 * BAR + 0.1, name: 'RUN YOUR FARM', sub: '11 CROPS · 11 WAYS TO HARVEST THEM' },
        { at: 4 * BAR + 0.15, name: 'MILK!', big: true },
        { at: 5 * BAR + 0.15, name: 'SKEET!', big: true },
        { at: 6 * BAR + 0.15, name: 'RIDE!', big: true },
        { at: 7 * BAR + 0.1, name: 'DEFEND THEM', sub: 'ALIENS WANT YOUR CROPS' },
        { at: 9 * BAR + 0.1, name: 'EARN KILLSTREAKS', sub: 'MISSILES · BOMBERS · GRENADES · ...' },
    ],
};
