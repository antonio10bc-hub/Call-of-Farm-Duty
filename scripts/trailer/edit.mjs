// El montaje del tráiler (v2). La música es «Chicken Hut Bluegrass» de Shane Ivers
// (silvermansound.com, CC BY 4.0): 120 bpm, un golpe cada 0,5 s. Entra en el segundo 1,6 del
// tráiler (tras el rayado de disco) y todos los cortes caen en sus golpes.
//
// Cada corte: escena (scenes.mjs), desde dónde (una marca de la grabación, `at`, más `off`
// segundos; o el fotograma `from`) y cuánto dura (`sec`). `freeze`: el fotograma quieto.
// `audio: false`: sin los sonidos de la grabación (los silencios). `at: 'sfx:boom'`: donde suena
// por primera vez ese efecto.

export const FPS = 60;
export const BEAT = 0.5;

export const MUSIC = {
    file: 'chicken-hut-bluegrass.mp3',
    credit: 'Music: "Chicken Hut Bluegrass" by Shane Ivers - https://www.silvermansound.com (CC BY 4.0)',
    // [desde (s del tráiler), hasta, segundo de la canción en el que empieza]
    parts: [[1.6, 32.6, 3.42], [36.2, 39.7, 83.42]],
};

export const EDIT = {
    url: 'call-of-farm-duty-game.vercel.app',
    cta: 'PLAY FREE IN YOUR BROWSER',
    clips: [
        // GANCHO: la vaca tranquila (con la música de la granja del juego)... rayado... y el bombardero
        { scene: 'cowbomb', from: 30, sec: 1.4 },
        { scene: 'cowbomb', from: 113, sec: 0.2, freeze: true, audio: false },
        { scene: 'cowbomb', at: 'sfx:boom', off: -0.7, sec: 2.0 },
        // MECÁNICAS, cada vez más absurdas
        { scene: 'wheat', at: 'shot', off: -0.12, sec: 1.5 },
        { scene: 'drone', from: 90, sec: 1.5 },
        { scene: 'cows', from: 70, sec: 1.5 },
        { scene: 'cows', at: 'shot', off: -0.15, sec: 1.0 },
        { scene: 'eggs', at: 'shot', off: -0.6, sec: 1.5 },
        { scene: 'rodeo', at: 'shot', off: -0.9, sec: 1.5 },
        { scene: 'pigs', at: 'shot', off: -0.95, sec: 1.5 },
        { scene: 'alien', at: 'shot', off: -1.3, sec: 2.0 },
        { scene: 'ufocow', at: 'shot', off: -1.1, sec: 2.0 },
        { scene: 'islands', at: 'volcano', off: 0.3, sec: 1.5 },
        // ESCALADA: las rachas
        { scene: 'frag', at: 'throw', off: 0.1, sec: 2.0 },
        { scene: 'missile', at: 'impact', off: -1.0, sec: 1.5 },
        { scene: 'clustercows', from: 72, sec: 2.0 },
        { scene: 'fire', from: 20, sec: 1.5 },
        { scene: 'islands', at: 'glacier', off: 0.2, sec: 0.5 },
        { scene: 'islands', at: 'coast', off: 0.2, sec: 0.5 },
        { scene: 'islands', at: 'desert', off: 0.2, sec: 0.5 },
        { scene: 'islands', at: 'jungle', off: 0.2, sec: 0.5 },
        // CLÍMAX: la cuenta atrás (un plano por número), medio segundo de silencio y la nuclear
        { scene: 'nuke', at: 'n5', off: 0.05, sec: 0.9 },
        { scene: 'nuke', at: 'n4', off: 0.05, sec: 0.9 },
        { scene: 'nuke', at: 'n3', off: 0.05, sec: 0.9 },
        { scene: 'nuke', at: 'n2', off: 0.05, sec: 0.9 },
        { scene: 'nuke', at: 'n1', off: 0.05, sec: 0.9 },
        { scene: 'nuke', at: 'boom', off: -2 / 60, sec: 0.5, freeze: true, audio: false },
        { scene: 'nuke', at: 'boom', off: 0, sec: 2.5 },
        { scene: 'nuke', at: 'farm', off: 0.4, sec: 0.6 },
        // FINAL: logo y llamada a la acción sobre la granja (3,5 s)
        { scene: 'nuke', at: 'farm', off: 1.0, sec: 3.5, freeze: true, card: true },
    ],
    // Textos: 2-4 palabras, grandes, con el estilo de los rótulos del juego
    text: [
        { from: 0.15, to: 1.6, name: 'A RELAXING FARMING GAME' },
        { from: 3.7, to: 5.1, name: 'HARVEST RESPONSIBLY' },
        { from: 13.7, to: 15.6, name: 'ALIENS WANT YOUR CROPS' },
        { from: 19.2, to: 21.1, name: 'EARN KILLSTREAKS' },
    ],
    // Golpes extra del sonido: el rayado de disco y el crescendo de la cuenta atrás
    scratch: 1.4,
    riser: [28.1, 32.6],
};
