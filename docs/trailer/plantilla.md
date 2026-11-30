# Plantilla: primer trailer de Steam (45-55 s)

Sale del [benchmark](benchmark.md). Sirve para el primer trailer de la página: el de presentación del gameplay, el que Steam reproduce silenciado arriba y con el que hace el microtrailer.

## Reglas

1. **Gameplay en el fotograma 1.** Nada de logo, estudio, negro ni premios antes. Lo más propio del juego, con su interfaz.
2. **45-55 s.** Si falta contenido, más corto; nunca más de 60 s.
3. **Planos de 2-4 s**, cortados a compás de la música. Cada plano deja claro qué hace el jugador. Ningún plano se repite más de 3 veces.
4. **Se entiende sin sonido.** Los rótulos cuentan la premisa; el audio suma pero no hace falta.
5. **Textos de 1-5 palabras**, como mucho 1 cada 2 compases, encima del gameplay (no tarjetas a pantalla completa) y con la letra y los colores del juego. Sin lore.
6. **El logo, al final**, encima del juego y 3 s como mucho. Luego la tarjeta de llamada a la acción (3-4 s).
7. **El sonido del juego:** su música y sus efectos, mezclados a -16 LUFS.
8. **1920×1080, 30 o 60 fps, H.264 + AAC**, con el texto en una capa aparte (para traducirlo).

## Estructura (en compases de 4 tiempos; a ~104 bpm, 1 compás ≈ 2,3 s)

| # | Tramo | Compases | Segundos | Qué va | Texto |
|---|---|---|---|---|---|
| 1 | Gancho | 2 | 0-5 | La acción que define el juego, ya empezada | A partir del s. 1: la premisa en 2 líneas |
| 2 | Bucle | 2 | 5-9 | Dónde pasa y qué se gestiona: el contexto del gancho | Lo que haces (verbo + promesa) |
| 3 | Variedad | 3 | 9-16 | 3 variantes del verbo principal (biomas, enemigos, modos), 1 compás cada una | Una palabra por plano |
| 4 | Amenaza | 2 | 16-21 | El conflicto: qué te lo pone difícil | El conflicto en 2-4 palabras |
| 5 | Escalada | 3 | 21-28 | Lo que se gana y lo grande que se hace | Opcional: qué se gana |
| 6 | Clímax | 3 | 28-35 | El momento más espectacular. Silencio de música en el golpe | Ninguno (lo dice el juego) |
| 7 | El giro | 3-4 | 35-43 | Algo que amplía el juego («y aún hay más»): un mundo, un modo | Si acaso, el del propio juego |
| 8 | Logo | ~1,5 | 43-46 | Logo encima del último plano, con un golpe de sonido | Lema o llamada a la acción |
| 9 | Tarjeta | ~1,5 | 46-50 | Logo + llamada a la acción + dónde | WISHLIST / PLAY FREE / fecha + URL o tienda |

Comprobaciones antes de publicarlo:

- [ ] Los 6 primeros segundos, sin sonido, dicen el género y el giro del juego.
- [ ] Cada 1 s tomado al azar (el microtrailer de Steam) es gameplay.
- [ ] No hay ningún plano sin el jugador haciendo algo, salvo el giro y el logo.
- [ ] La llamada a la acción dice exactamente qué hacer.
- [ ] Sonido entre -14 y -16 LUFS, sin saturar.

## Aplicada a Call of Farm Duty

- **v3** (la actual, 40,2 s a 60 fps, con planos grabados a propósito en el modo tráiler del juego): [trailer.md](trailer.md), con su tabla de planos, cómo se rehace y las [licencias](licencias.md) de la música.
- Las versiones anteriores (v1, 49,5 s, solo con la cámara del jugador; v2, con las rachas) están en el historial de git.
