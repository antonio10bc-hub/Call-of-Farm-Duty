// El montaje del tráiler (v3: más armas y más animales; el final, al atardecer). La música es «Chicken Hut Bluegrass» de Shane Ivers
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
    // Los trozos de la canción: desde y hasta (s del tráiler), en qué segundo de la canción empieza,
    // sus fundidos y, en la cuenta atrás, un filtro que la va apagando (como si se alejara)
    parts: [
        { from: 1.6, to: 33.6, at: 3.42, fadeOut: 0.3, lowpass: [29.1, 33.6, 9000, 450] },
        // el final de la canción entra por debajo del retumbar de la explosión y llega entero al logo
        { from: 35.3, to: 41.2, at: 81.02, fadeIn: 1.6, fadeOut: 0.8 },
    ],
};

export const EDIT = {
    url: 'call-of-farm-duty-game.vercel.app',
    cta: 'PLAY FREE IN YOUR BROWSER',
    clips: [
        // GANCHO: la vaca tranquila (con la música de la granja del juego)... rayado... y el bombardero
        { scene: 'cowbomb', from: 30, sec: 1.4 },
        { scene: 'cowbomb', from: 113, sec: 0.2, freeze: true, audio: false },
        { scene: 'cowbomb', at: 'sfx:boom', off: -0.7, sec: 2.0 },
        // LA GRANJA: cosechar a tiros, el valle y las vacas
        { scene: 'wheat', at: 'shot', off: -0.12, sec: 1.5 },
        { scene: 'drone', from: 90, sec: 1.5 },
        { scene: 'cows', from: 70, sec: 1.5 },
        { scene: 'cows', at: 'shot', off: -0.15, sec: 1.0 },
        // MÁS ARMAS Y MÁS ANIMALES: cada plano, un arma y un bicho
        { scene: 'shotgun', at: 'shot', off: -0.6, sec: 1.5 },
        { scene: 'lmg', at: 'fire', off: -0.2, sec: 1.5 },
        { scene: 'goats', at: 'shot', off: -1.1, sec: 1.5 },
        { scene: 'bazooka', at: 'shot', off: 0.05, sec: 1.5 },
        { scene: 'fish', at: 'shot', off: -0.8, sec: 1.5 },
        { scene: 'bees', at: 'shot', off: -0.9, sec: 1.5 },
        { scene: 'magnum', at: 'shot', off: -0.9, sec: 1.5 },
        // LA AMENAZA: alienígenas y el ovni que se lleva las vacas
        { scene: 'alien', at: 'shot', off: -1.3, sec: 2.0 },
        { scene: 'ufocow', at: 'shot', off: -1.1, sec: 2.0 },
        // EL PUEBLO: casi vacío, a medias y terminado de día, y de noche
        { scene: 'town', at: 'early', off: 0.2, sec: 1.0 },
        { scene: 'town', at: 'mid', off: 0.3, sec: 0.5 },
        { scene: 'town', at: 'full', off: 0.2, sec: 1.0 },
        { scene: 'town', at: 'night', off: 0.2, sec: 1.0 },
        // EL SECRETO: el prado de los patos, de cerca, y un pato que guiña el ojo
        { scene: 'duckpeek', at: 'wink', off: -0.5, sec: 1.0 },
        // FINAL: la vaca del principio, al atardecer... la cuenta atrás (un plano por número),
        // medio segundo de silencio y la seta
        { scene: 'finale', at: 'calm', off: 0.2, sec: 1.0 },
        { scene: 'finale', at: 'n5', off: 0.05, sec: 0.9 },
        { scene: 'finale', at: 'n4', off: 0.05, sec: 0.9 },
        { scene: 'finale', at: 'n3', off: 0.05, sec: 0.9 },
        { scene: 'finale', at: 'n2', off: 0.05, sec: 0.9 },
        { scene: 'finale', at: 'n1', off: 0.05, sec: 0.9 },
        { scene: 'finale', at: 'boom', off: -2 / 60, sec: 0.5, freeze: true, audio: false },
        { scene: 'finale', at: 'boom', off: 0, sec: 3.0 },
        { scene: 'finale', at: 'farm', off: 0.4, sec: 0.6 },
        // Logo y llamada a la acción sobre la granja (3,5 s)
        { scene: 'finale', at: 'farm', off: 1.0, sec: 3.5, freeze: true, card: true },
    ],
    // Textos: 2-4 palabras, grandes, con el estilo de los rótulos del juego
    text: [
        { from: 0.15, to: 1.6, name: 'A RELAXING FARMING GAME' },
        { from: 3.7, to: 5.1, name: 'HARVEST RESPONSIBLY' },
        { from: 9.2, to: 10.6, name: 'BRING BIGGER GUNS' },
        { from: 19.7, to: 21.6, name: 'ALIENS WANT YOUR CROPS' },
    ],
    // Efectos sueltos (del juego) en un instante del tráiler: el «cuac» del guiño
    sfx: [{ t: 27.62, m: 'quack', a: [] }],
    // Golpes extra del sonido: el rayado de disco y el crescendo de la cuenta atrás
    scratch: 1.4,
    riser: [29.1, 33.6],
    // y, en el medio segundo quieto antes de la explosión, una inspiración que crece hasta el golpe
    inhale: [33.6, 34.1],
};
