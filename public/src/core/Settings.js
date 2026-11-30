// Preferencias del jugador (música, sonido, vibración) y ajustes de depuración. Se guardan en el navegador;
// si el almacenamiento no está disponible, simplemente no se recuerdan.
const KEY = 'cofd.settings';
// freeCosts: depuración, las mejoras de campos y granero cuestan 0
// freeHome: depuración, las de la casa y lo de la tienda del ovni cuestan 0
// streaks: depuración, bajas que pide cada racha ({ grenade: 5, ... }; null = las normales)
// daytime: depuración, 'day' o 'night' fijos (null = el ciclo del reloj)
// merchant: depuración, el comerciante 'here' o 'away' fijo (null = el del reloj)
// boxFast: depuración, la caja sorpresa sale enseguida (a los pocos segundos, y vuelve pronto)
// boxPick: depuración, el arma que da la caja ('rpg', 'ray', 'xbow'; null = al azar)
// startWonder: depuración, se empieza el campo de tiro con esa arma de la caja (null = el fusil)
// cowsFull: depuración, las vacas salen con la ubre llena (gigantes y botando)
// noAliens: depuración, sin alienígenas a pie ni ovnis en el campo de tiro
// musicVol, sfxVol: el volumen de la música y de los efectos (0..1; a 0, apagados: music y sfx)
const DEFAULTS = { music: true, sfx: true, musicVol: 0.8, sfxVol: 1, freeCosts: false, freeHome: false, streaks: null, daytime: null, merchant: null, boxFast: false, boxPick: null, startWonder: null, cowsFull: false, noAliens: false, fxPlus: true,
    // La sensación del disparo: feel (RESPUESTA DEL DISPARO, todo junto) y cada parte (sonido variado y eco,
    // golpe de zoom, mirilla que se abre, marcas por niveles, sacudida suave hacia arriba);
    // fxPlus (EFECTOS VISIBLES: fogonazo, casquillo, trozos, cámara lenta)
    feel: true, feelSound: true, feelFov: true, feelBloom: true, feelMarks: true, feelShake: true,
    // Lo visible, cada cosa suelta (con fxPlus): fogonazo, humo (de serie, puesto desde las formas dibujadas), casquillo, trozos grandes y
    // cámara lenta; y al acertar: las partículas del blanco (con sus colores, el polvo y la onda) y la marca X
    fxFlash: true, fxSmoke: true, fxCasing: true, fxChunks: true, fxSlowmo: true, hitParticles: true, hitMark: true,
    // Más depuración: deseos gratis, lo que sale del pozo (null al azar, o 'common', 'rare', 'epic', 'dup') y balas infinitas
    freeWish: false, wishForce: null, infAmmo: false,
    // El arte (DEBUG > ARTE, para comparar antes/después): art, todo junto; y cada efecto de la
    // atmósfera: color por hora, niebla de distancia, sombras de nubes, sombras de contacto, oclusión
    // al pie y halo de lo que brilla. artValues: la pantalla en grises (para revisar los valores)
    art: true, artGrade: true, artFog: true, artClouds: true, artShadows: true, artAO: true, artBloom: true, artValues: false,
    // Y los de la interfaz (Pilar 6): tiempos y curvas, estados de los botones, contadores que suben,
    // acierto en oro, jerarquía del HUD y texturas de papel y madera
    artMotion: true, artButtons: true, artTween: true, artGold: true, artHud: true, artTexture: true, artScroll: true,
    // Y los de los efectos (Pilar 5): formas dibujadas en las partículas, impacto por capas, mira (viñeta,
    // aberración en el borde y destello), inercia y recarga del arma, la bomba
    // nuclear (ceniza y color), la vista térmica del Predator y lo recogido volando en arco
    artShapes: true, artImpact: true, artScope: true, artSway: true, artNuke: true, artThermal: true, artFly: true,
    // Y los de los animales (Pilar 4): vida (reposos, squash & stretch, rabo con retraso y sobresalto),
    // patos por rareza (contorno, destellos y pose al atraparlos) y aviso de los alienígenas
    artLife: true, artRarity: true, artTelegraph: true,
    // Y los del suelo y el agua (Pilar 2): manchas de hierba y caminos gastados, viento, madurez y agua
    artGround: true, artWind: true, artRipe: true, artWater: true,
    // Y el del mapa (Pilar 3): la vida del valle (pájaros, mariposas, luciérnagas y humo de chimeneas)
    artIdle: true };

export const Settings = {
    ...DEFAULTS,

    load() {
        try {
            Object.assign(this, DEFAULTS, JSON.parse(localStorage.getItem(KEY) || '{}'));
        } catch {
            /* sin almacenamiento: valores por defecto */
        }
        return this;
    },

    // ¿Esta parte de la respuesta del disparo está puesta? (y la respuesta entera)
    feelOn(k) {
        return this.feel && this[k];
    },

    toggle(key) {
        return this.set(key, !this[key]);
    },

    set(key, value) {
        this[key] = value;
        try {
            const out = {};
            for (const k of Object.keys(DEFAULTS)) out[k] = this[k];
            localStorage.setItem(KEY, JSON.stringify(out));
        } catch {
            /* ignorar */
        }
        return value;
    },
};
