# Tráiler (v4: 41,2 s, 1920×1080, 60 fps)

Gancho B, «la vaca y el bombardero». La historia empieza y acaba con la vaca: tranquila al sol, y al final tranquila al atardecer, justo antes de la nuclear. Sin rachas de granadas ni misiles. A cambio, un arma y un animal en cada plano.

Música: «Chicken Hut Bluegrass» de Shane Ivers (CC BY 4.0, ver [licencias](licencias.md)), a 120 bpm. Desde el segundo 1,6, cada corte cae en un golpe (cada 0,5 s).

Cámaras: S = mira telescópica · P = primera persona · G = a ras de suelo · L = lateral · D = dron · C = de cerca.

| Tiempo | Qué se ve | Arma | Cámara | Texto |
|---|---|---|---|---|
| 0–1,4 | Vacas pastando al sol; una, de tres cuartos, en primer plano | — | G | A RELAXING FARMING GAME |
| 1,4–1,6 | Imagen congelada y rayado de disco | — | — | (sigue) |
| 1,6–3,6 | El bombardero arrasa el prado detrás de las vacas | bombardero | G | — |
| 3,6–5,1 | Trigo: disparo y colateral | francotirador | S | HARVEST RESPONSIBLY |
| 5,1–6,6 | Pasada de dron por la granja | — | D | — |
| 6,6–8,1 | Vacas que botan sobre su ubre gigante | — | C | — |
| 8,1–9,1 | Tiro a la ubre | francotirador | S/P | — |
| 9,1–10,6 | Huevos al aire, reventados a perdigonazos | escopeta | P | BRING BIGGER GUNS |
| 10,6–12,1 | Ráfaga sobre las ovejas de lana gigante | ametralladora | P | — |
| 12,1–13,6 | Cabras saltando de roca en roca; una, abatida | francotirador | G | — |
| 13,6–15,1 | El disparo y, junto a los cerdos, la explosión | bazuca | P → G | — |
| 15,1–16,6 | Peces en pleno salto sobre la laguna | pistola de oro | L | — |
| 16,6–18,1 | Abejas con su gota de miel, de cerca; un tiro a la gota | francotirador | C | — |
| 18,1–19,6 | Rodeo a caballo, dianas tumbadas | Magnum | P | — |
| 19,6–21,6 | Un alien entre el trigo y el rayo que lo cruza | pistola de rayos | G | ALIENS WANT YOUR CROPS |
| 21,6–23,6 | El ovni con su rayo sobre las vacas, derribado | francotirador | G | — |
| 23,6–24,6 | El pueblo de los mercaderes, casi vacío | — | D | — |
| 24,6–25,1 | El pueblo, a medias | — | D | — |
| 25,1–26,1 | El pueblo terminado, con los mercaderes y sus vehículos | — | D | — |
| 26,1–27,1 | El pueblo de noche, con las luces | — | D | — |
| 27,1–28,1 | El secreto: el prado de los patos, muy de cerca; un pato guiña el ojo (detrás asoma una isla) | — | C | («cuac») |
| 28,1–29,1 | La vaca del principio, al atardecer, con el granero, los silos y el molino detrás | — | G | — |
| 29,1–33,6 | Cuenta atrás de la nuclear, un plano por número; la canción se va apagando y sube el crescendo | — | P, G, D, C, G | (la del juego) |
| 33,6–34,1 | El prado quieto, la bomba a punto de caer; una inspiración que crece hasta el golpe | — | D | — |
| 34,1–37,1 | Fogonazo, «NUKE!» y la seta (primero a cámara lenta); el final de la canción entra por debajo del retumbar | nuclear | D | (la del juego) |
| 37,1–37,7 | «HARVEST DONE!» en el mapa | — | — | (la del juego) |
| 37,7–41,2 | Logo, «PLAY FREE IN YOUR BROWSER» y la URL | — | — | logo + llamada a la acción |

El final (`finale` en `scenes.mjs`) es el prado de las vacas al atardecer del prólogo (`dusk`), con decorado añadido solo en el tráiler: granero, silos, casa, tractor, las piezas del corral y colinas al fondo.

## Cómo se rehace

```sh
node scripts/trailer/record.mjs                       # graba las escenas (scenes.mjs), a 60 fps
# (en edit.mjs, qué escenas se usan; las que no salen en el montaje no hace falta grabarlas)
FFMPEG=/ruta/a/ffmpeg node scripts/trailer/cut.mjs --music /ruta/chicken-hut-bluegrass.mp3
```

- El juego tiene un **modo tráiler** (`?trailer` en la URL; `public/src/game/Trailer.js`). Sin `?trailer`, el juego va igual que siempre. Con él:
  - Quita la interfaz de desarrollo.
  - Da una cámara libre: `window.trailer.cam`, un objeto o una función que devuelve la posición y el punto al que mira.
  - Controla la velocidad del juego (`window.trailer.speed`, para la cámara lenta) y añade sacudida (`window.trailer.shake`).
- Las situaciones (alienígenas, ovnis, rachas, la nuclear) se fuerzan con la API del juego (`window.game`), escena a escena, en `scenes.mjs`.
- Cortes y textos: `edit.mjs`.
