# Tráiler v2 (39,7 s, 1920×1080, 60 fps)

Gancho B, «la vaca y el bombardero». Música: «Chicken Hut Bluegrass» de Shane Ivers (CC BY 4.0, ver [licencias](licencias.md)), a 120 bpm. Desde el segundo 1,6, cada corte cae en un golpe (cada 0,5 s).

Cámaras: S = mira telescópica · P = primera persona · G = a ras de suelo · L = lateral · D = dron · C = de cerca · M = siguiendo al misil.

| Tiempo | Qué se ve | Cámara | Texto | Sonido |
|---|---|---|---|---|
| 0–1,4 | Vacas pastando al sol; una, de tres cuartos, en primer plano | G | A RELAXING FARMING GAME | Música de la granja del juego, mugidos |
| 1,4–1,6 | Imagen congelada | — | (sigue) | Rayado de disco |
| 1,6–3,6 | El bombardero cruza por detrás y bombardea el prado; las vacas siguen a lo suyo | G | — | Entra la canción; motores y bombas con golpe grave |
| 3,6–5,1 | La mira sobre el trigo: disparo y colateral | S | HARVEST RESPONSIBLY | Disparo reforzado |
| 5,1–6,6 | Pasada de dron sobre la granja y el recinto del granero | D | — | — |
| 6,6–8,1 | Vacas que botan sobre su ubre gigante | C | — | Mugidos y «boing» |
| 8,1–9,1 | Tiro a la ubre: cubo de leche | S | — | Disparo |
| 9,1–10,6 | Un huevo al aire y revienta en la mira | S/P | — | Disparo y cascarón |
| 10,6–12,1 | Rodeo a caballo: diana tumbada | P/S | — | Cascos y disparo |
| 12,1–13,6 | Un cerdo se tira de barriga por el barro; tiro a la trufa | L | — | Chof y disparo |
| 13,6–15,6 | Un alien entre el trigo, a ras de suelo, y el tiro desde la torre | G | ALIENS WANT YOUR CROPS | Disparo y «+1» |
| 15,6–17,6 | El ovni con su rayo sobre las vacas, derribado | G | — | Rayo, disparo y caída |
| 17,6–19,1 | Pasada por la isla del volcán | D | — | — |
| 19,1–21,1 | Granadas de fragmentación y de racimo sobre el trigo | L | EARN KILLSTREAKS | Explosiones |
| 21,1–22,6 | El misil Predator, seguido desde arriba, y su impacto | M | — | Misil y explosión |
| 22,6–24,6 | Mini granadas reventando entre las vacas | G | — | Explosiones |
| 24,6–26,1 | Incendiaria: alienígenas ardiendo en el trigo | G | — | Explosiones y fuego |
| 26,1–28,1 | Glaciar, isla tropical, desierto y selva (0,5 s cada una) | D | — | La canción a tope |
| 28,1–32,6 | Cuenta atrás de la nuclear, un plano por número: primera persona, vaca mirando arriba, el prado desde lejos, la bomba de cerca, otra vaca | P, G, D, C, G | (la del juego: 5…1) | Sirena y crescendo |
| 32,6–33,1 | El prado quieto, la bomba a punto de caer | D | — | Silencio |
| 33,1–35,6 | Fogonazo, «NUKE!» y la bola de fuego a cámara lenta | D | (la del juego) | Explosión con grave largo |
| 35,6–36,2 | «HARVEST DONE!» en el mapa | — | (la del juego) | — |
| 36,2–39,7 | Logo, «PLAY FREE IN YOUR BROWSER» y la URL | — | Logo + llamada a la acción | Disparo, fanfarria y final de la canción |

## Cómo se rehace

```sh
node scripts/trailer/record.mjs                       # graba las escenas (scenes.mjs), a 60 fps
FFMPEG=/ruta/a/ffmpeg node scripts/trailer/cut.mjs --music /ruta/chicken-hut-bluegrass.mp3
```

- El juego tiene un **modo tráiler** (`?trailer` en la URL; `public/src/game/Trailer.js`). Sin `?trailer`, el juego va igual que siempre. Con él:
  - Quita la interfaz de desarrollo.
  - Da una cámara libre: `window.trailer.cam`, un objeto o una función que devuelve la posición y el punto al que mira.
  - Controla la velocidad del juego (`window.trailer.speed`, para la cámara lenta) y añade sacudida (`window.trailer.shake`).
- Las situaciones (alienígenas, ovnis, rachas, la nuclear) se fuerzan con la API del juego (`window.game`), escena a escena, en `scenes.mjs`.
- Cortes y textos: `edit.mjs`.
