# Call of Farm Duty — Art bible

> Versión 1.0 (Fase 0, validada el 30-11-2026). Es la referencia de cada cambio visual del revamp:
> si algo no cabe aquí, primero se cambia este documento y luego el código.

## 0. Punto de partida (medido en el código, no supuesto)

| Qué | Estado actual | Consecuencia para el revamp |
|---|---|---|
| Colores en 3D | **677 hex distintos** en `public/src` (los más usados: `0xffffff` ×195, `0x7dff4a` ×77, `0xffe03a` ×64, `0xffd23f` ×63) | La paleta de 32 colores es una **migración**, no un repaso: se hace por fases (§1.4) |
| Colores en CSS | **160 hex distintos** en `style.css`; dos juegos de tokens (`--ink/--wood/...` y `--nb-*` del cuaderno) | Se unifican en un solo juego de tokens que sale de la paleta |
| Cielo | Ya existe una cúpula con degradado a 7 franjas (`render/Sky.js`) y día, noche y atardecer mezclados, **pero solo se ve en primera persona (patos)**. En el mapa el fondo es un color plano | Con pitch 52° y FOV 30 el rayo más alto del mapa va 37° por debajo del horizonte: **en la vista de granja el cielo no se ve nunca**. El cielo del mapa se cuenta con sombras de nubes en el suelo y nubes bajas, no con un degradado (§4) |
| Niebla | `FP_FOG [180, 520]` en primera persona; en el mapa `[1e5, 2e5]` (apagada) | La perspectiva aérea del mapa se hace por altura y distancia a la cámara, tintada del color de horizonte de la hora |
| Post | saturación 1.12 → tinte → viñeta → dither Bayer 4×4 (0.8) → 31 niveles | El grading va entre la saturación y el dither, como pide el encargo |
| Toon | Rampa de 3 bandas `[105, 185, 255]` (sombra = 41 % del color base) | La sombra oscurece el color pero no cambia su tono: la sombra "con color" sale de la luz de hemisferio (§4) |
| Fuentes | Press Start 2P (general), Silkscreen y Pixelify Sans (cuaderno `--nb-*`) | Cada una tiene un papel fijo (§6.4) |
| Motion UI | Casi todo es `steps()`; paneles 300 ms `steps(3)`; el cartel grande usa `cubic-bezier(.2,1.6,.4,1)` (sobrepasa ~25 %) | Tokens y curvas en §6, con el overshoot limitado al 10 % |

---

## 1. Paleta maestra (32 colores)

### 1.1 Qué cubre la paleta

- **Cubre** el color base de todo material (toon, contorno, partícula), los colores de la UI y los colores clave del color script.
- **No cubre** lo que sale en pantalla después de iluminar: la luz y la rampa toon multiplican el color base, y la cuantización a 31 niveles da el resultado final. Exigir que cada píxel final esté en la paleta obligaría a una cuantización a paleta (LUT), que cambia el estilo; queda fuera.
- **Excepciones nombradas** (cerradas, no crecen):
  - `#ffffff` solo para fogonazos, destellos y el flash de impacto (`uFlash`). Nunca como color base.
  - Los 25 colores de la colección de patos (`content/ducks.js`): son contenido de juego (el jugador colecciona colores). Ver la decisión D1.

### 1.2 Tabla

La luma es Rec.601 (0–255), la misma fórmula que usa el shader de saturación.

| # | Token | Hex | Luma | Rol |
|---|---|---|---|---|
| 1 | `ink` | `#2a1a0e` | 29 | Contorno, texto, sombras de UI. Lo más oscuro del juego: **nunca negro puro** |
| 2 | `umber` | `#5a3a22` | 65 | Sombra de madera y tierra, sombra de contacto de día, contorno interior |
| 3 | `wood-dark` | `#6a4524` | 76 | Madera en sombra, troncos, marcos de UI |
| 4 | `wood` | `#9a6a3a` | 115 | Madera base: vallas, graneros, carteles |
| 5 | `soil` | `#8a5a34` | 100 | Tierra arada, puertas |
| 6 | `path` | `#d9b77a` | 186 | Caminos, trigo seco, paja |
| 7 | `kraft` | `#ecd8a8` | 217 | Papel de la UI, carteles claros |
| 8 | `cream` | `#fff3d6` | 243 | Fondo de paneles, luces de UI, paredes claras |
| 9 | `white` | `#f6f3ea` | 243 | Blanco de material: lana, nubes, ovejas, huevos |
| 10 | `stone` | `#9a948a` | 149 | Piedra, pozo, rocas; rareza común |
| 11 | `slate` | `#4a4a54` | 75 | Pizarra, hierro, sombras frías |
| 12 | `gunmetal` | `#34373e` | 55 | Rifle, metal oscuro, ovni |
| 13 | `leaf` | `#3d9a34` | 115 | Copas de árbol, sombra de vegetación |
| 14 | `grass-shade` | `#5a9e32` | 125 | Césped lejano, manchas oscuras de la macro variación |
| 15 | `grass` | `#8fd45a` | 177 | Césped base |
| 16 | `grass-light` | `#b6e070` | 199 | Brotes, borde iluminado del césped, luciérnagas |
| 17 | `night-deep` | `#1e2a5a` | 44 | Cénit de noche |
| 18 | `night` | `#3a4880` | 74 | Horizonte de noche, luz de luna en sombra |
| 19 | `water` | `#3a6ab8` | 101 | Agua profunda; rareza rara |
| 20 | `sky` | `#9fdcff` | 206 | Cielo de día, reflejos del agua |
| 21 | `horizon` | `#d8f2ff` | 236 | Horizonte de día, niebla de distancia, espuma |
| 22 | `barn` | `#c8402e` | 103 | Rojo granero: graneros, tejados, botón principal de peligro de UI |
| 23 | `coral` | `#f07a5a` | 154 | Atardecer, cerdos en sombra, mejillas |
| 24 | `orange` | `#e8902a` | 159 | Calabazas, fuego, cartel de aviso |
| 25 | `harvest` | `#e8b830` | 183 | Trigo maduro, oro en sombra |
| 26 | `gold` | `#ffd23f` | 207 | **Recompensa**: monedas, botón principal, ventanas de noche; rareza legendaria |
| 27 | `pink` | `#ff8fb0` | 180 | Flores, cerdos, rubor |
| 28 | `alien` | `#7dff4a` | 195 | **Peligro alien**: piel, rayo, marcas de los aliens |
| 29 | `ufo` | `#5af0ff` | 197 | Luces y haz del ovni |
| 30 | `alien-magenta` | `#ff7ae0` | 173 | Acento secundario alien, avisos de ovni |
| 31 | `violet` | `#9a5ae8` | 125 | Rareza épica, magia (pozo, prólogo) |
| 32 | `flash` | `#ffffff` | 255 | Solo VFX (ver excepciones) |

### 1.3 Roles cruzados

| Rol | Colores | Regla |
|---|---|---|
| Base del mundo | `grass`, `path`, `soil`, `wood`, `white`, `stone` | Ocupan la mayor parte de la pantalla; saturación media |
| Sombra | `umber` (cálida, de día), `night` (fría, de noche), `slate` (metal) | La sombra de contacto es `umber` al 35–50 % de opacidad con trama, nunca negro |
| Luz | `cream`, `grass-light`, `horizon`, `gold` | El borde iluminado (rim) de los cultivos maduros es `cream` o `gold` |
| Acento por parcela | Trigo `harvest`, tomate `barn`, calabaza `orange`, maíz `gold`, girasol `gold`+`umber`, miel `harvest`, setas/trufas `umber`+`cream`, flores `pink`, pesca `water` | Un acento por parcela: es la bandera de la parcela en la vista lejana |
| UI | `ink`, `cream`, `kraft`, `wood`, `wood-dark`, `gold`, `barn` | Fondos en `cream`/`kraft`, marco y sombra dura en `ink` |
| Peligro (aliens) | `alien`, `ufo`, `alien-magenta`, `gunmetal` | **Exclusivos de los aliens**: ningún otro objeto del mundo usa estos tres neones |
| Recompensa | `gold`, `harvest`, `cream` | El oro solo significa "ganas algo" |
| Rarezas (patos) | común `stone` · raro `water` · épico `violet` · legendario `gold` · mítico `barn` con doble contorno `gold` | De menos a más saturado y luminoso |

### 1.4 Migración de los 677 colores

1. **Lote 1 (Pilar 1):** luces, cielo, niebla, sombras de contacto y grading usan solo tokens de la paleta. Se crea `content/palette.js` con los 32 tokens y `style.css` toma sus variables de la misma lista.
2. **Lote 2 (con cada pilar):** cada archivo que se toca pasa sus colores a tokens (el color más cercano en espacio OKLab). Los colores repetidos casi iguales (`0xffe03a`, `0xffd23f`, `0xffcc33` → `gold`) son los primeros.
3. Una prueba de lint (`tests/palette.spec.js`) cuenta los hex fuera de la paleta y **no puede subir** entre commits; el objetivo es 0 fuera de las excepciones.

---

## 2. Estructura de valores

Medida en la imagen final (después del post), con un toggle de debug **VISTA DE VALORES** que pinta la pantalla en grises para comprobarla en cada captura.

| Capa | Luma | Contraste mínimo | Qué incluye |
|---|---|---|---|
| Fondo lejano | 150–215, baja saturación | — | Colinas del borde, bosque de fondo, niebla. Se acerca a `horizon` con la distancia |
| Plano medio (suelo) | 110–180 | — | Césped, caminos, tierra arada, vallas |
| Objetivos | Fuera del rango de su suelo: **≥ 40 de luma** o contorno `ink` completo | ≥ 40 contra el suelo de detrás | Cultivos maduros, animales, aliens, aros de los patos |
| Sombras de contacto | Suelo × 0.65 | — | Elipses bajo todo lo que toca el suelo |
| UI | Texto `ink` (29) sobre `cream`/`kraft` (217–243) | ≥ 180 entre texto y fondo | Paneles, carteles, HUD |

**Problema que ya se ve con números:** el trigo maduro (`#f6cf4a`, 203) sobre el césped (`#8fd45a`, 177) se separa solo 26 de luma; hoy lo distinguen el tono y el contorno. La propuesta para el Pilar 2 es la macro variación del césped (manchas `grass-shade`, 125) que baja la media del suelo hacia 150 sin cambiar el color base, más el rim light de madurez. Lo valido con captura antes/después en el campo de tiro: si la lectura de los objetivos empeora, se descarta.

---

## 3. Lenguaje de formas

Todo sigue hecho con cubos y proporciones reales, sin caras. La forma se cuenta con la proporción, el chaflán y la silueta.

| Familia | Forma | Proporciones | Movimiento |
|---|---|---|---|
| Animales | Redondos y blandos: cuerpos de caja con las esquinas biseladas (o cajas escalonadas que simulan curva), cabezas grandes, patas cortas | Cuerpo 1 : cabeza 0.5–0.6 : patas 0.25–0.3 de alto | Squash & stretch al saltar y aterrizar (máx. 15 % de volumen) y follow-through en orejas y rabos |
| Aliens y ovnis | Angulosos: cuñas, triángulos, aristas de 45°, antenas finas | Más altos que anchos o discos muy planos; nada redondo | Mecánico y brusco: arranques sin anticipación, paradas en seco, flotación con `steps()` |
| Edificios | Chunky: muros gruesos, aleros que sobresalen (10–15 % del ancho), base algo más ancha que el cuerpo | Altura del muro ≤ ancho; tejados con 30–45° de pendiente | Solo sus partes: aspas, humo, banderas y puertas |
| Props | Escala de juguete: un poco más gruesos de lo real (×1.2 en tablas y postes) para que se lean a 340 px | Ningún elemento de menos de 1 píxel final a zoom 1 | Viento global (Pilar 2) |
| VFX | Formas de flipbook dibujadas: estrella, cruz, anillo, bocanada de 3 lóbulos, chispa en diamante. Nunca el cuadrado genérico | Tamaño en múltiplos de píxel final | anticipación → impacto → disipación |
| UI | Rectángulos con borde de tinta de 3–4 px y sombra dura hacia abajo; carteles de madera con clavos | Esquinas rectas (como mucho, 1 escalón de pixel-art) | Tokens del §6 |

---

## 4. Color script

Cada hora es un juego de valores de la paleta para: cielo (cénit/horizonte), sol (color e intensidad), hemisferio (cielo/suelo), niebla, sombra de contacto y grading (tinte de sombras, tinte de luces y saturación). El grading va **antes** de la cuantización y el dither.

### 4.1 Por hora del día

El ciclo hoy tiene día 240 s, noche 120 s y transición de 40 s. Propuesta: el tramo de día se reparte en mañana → mediodía → golden hour sin cambiar las duraciones.

| Hora | Cielo cénit → horizonte | Sol | Sombras (grading) | Luces (grading) | Sat. | Niebla del mapa | Sensación |
|---|---|---|---|---|---|---|---|
| Mañana (0–25 % del día) | `sky` → `horizon` | `cream`, 2.0 | hacia `water` 8 % | hacia `cream` 5 % | 1.08 | `horizon`, suave | Fresca, limpia, sombras algo azules |
| Mediodía (25–75 %) | `sky` → `horizon` | `cream`, 2.2 (la de hoy) | neutras | neutras | 1.12 (la de hoy) | `horizon`, mínima | La referencia: igual que ahora |
| Golden hour (últimos 20 % + fade) | `violet` → `coral` → `gold` | `orange`, 1.9 | hacia `violet` 12 % | hacia `gold` 15 % | 1.18 | `coral` | Cálida, sombras largas violetas, ventanas que empiezan a encenderse |
| Noche | `night-deep` → `night` | luna `cream` azulada (`night` en hemisferio), 1.45 | hacia `night-deep` 20 % | neutras | 0.9 | `night` | Se ve todo; emisivos en `gold` (ventanas, farolas) y `ufo` (ovni) con bloom pixelado |

> En el campo de tiro la saturación nunca baja de la de mediodía (1.12): con 0.9, de noche el trigo se confundía con la tierra (captura del Pilar 1). El tinte de sombras sí se aplica.

### 4.2 Por evento

| Evento | Grading | Duración | Notas |
|---|---|---|---|
| Ataque alien | Sombras hacia `alien-magenta` 10 %, luces hacia `ufo` 8 %, sat. 1.2 | Mientras dure el ataque; entra en 1.5 s | El haz falso y la sombra del ovni anuncian (Pilar 4) |
| Nuke: flash | `flash` a pantalla completa | 120 ms sostenido + 400 ms de bajada | Hoy existe el flash; se le añade la onda |
| Nuke: fallout | Sat. 0.7, luces hacia `harvest` 20 %, sombras hacia `umber` 15 % | Hasta el fin de la ronda; ceniza `stone` y `white` cayendo | Sustituye a la neblina CSS actual (`.nuke-haze`) por grading dentro del post |
| Predator | Cámara térmica estilizada: rampa de 4 colores por luma `night-deep` → `violet` → `orange` → `gold`; los objetivos, `cream` | Mientras se guía el misil | Sigue pasando por dither y cuantización |
| Día de mercado | Luces hacia `gold` 6 %, sat. 1.16, banderines `barn`/`gold`/`cream` | El tiempo que esté el mercader | Festivo sin cambiar de hora |
| Golpe recibido | Tinte `barn` 25 % (el `flash()` actual) | 300 ms | Igual que ahora |

### 4.3 Sombras de contacto

Elipse con trama Bayer (como el `uFade` actual), color `umber` de día y `night-deep` de noche, opacidad 0.45. El radio es 0.55 × la huella del objeto. Se encoge y se aclara cuando el objeto salta.

---

## 5. Pixel discipline (lo que no cambia)

- Resolución interna de ~340 líneas, escalado entero y `nearest`. No se toca.
- Sin antialiasing, sin MSAA, sin FXAA, sin sombras suaves, sin PCF.
- Cuantización a 31 niveles + Bayer 4×4 al final de todo. Todo efecto nuevo va **antes**.
- El bloom se calcula a la resolución interna (o a la mitad) y se cuantiza con el resto: el halo también es de píxeles.
- Las partículas y los sprites del mundo se alinean a la rejilla del píxel final (pixel snapping en el vertex shader).
- Contorno `ink` en todo lo que el jugador tenga que leer. Los contornos de rareza (patos) sustituyen el color, no el grosor.

---

## 6. Motion design system (UI)

### 6.1 Tokens

| Token | Duración | Uso |
|---|---|---|
| `--t-micro` | 100 ms | Hover, pressed, toggles, tics de contador |
| `--t-pop` | 150 ms | Aparición de iconos, badges, hitmarker, cartel pequeño |
| `--t-panel` | 240 ms | Abrir y cerrar paneles y menús (hoy 300 ms) |
| `--t-reward` | 600 ms | Fly-to-HUD de monedas y cultivos, count-up |
| `--t-banner` | 750 ms | Carteles grandes (racha, medalla) |
| `--t-idle` | 1.2–1.6 s | Bucles: bob de carteles, pulso de botones |

### 6.2 Curvas

| Token | Curva | Uso |
|---|---|---|
| `--ease-out` | `cubic-bezier(.2, .8, .2, 1)` | Entradas: salida rápida y frenada larga |
| `--ease-in` | `cubic-bezier(.5, 0, .9, .4)` | Salidas: se va sin rebote |
| `--ease-pop` | `cubic-bezier(.3, 1.35, .5, 1)` | Pops con **overshoot ≤ 10 %** (sustituye al `1.6` actual de `.banner`, que sobrepasa ~25 %) |
| `--ease-step-N` | `steps(N)` | Animaciones "de sprite" |

### 6.3 Cuándo `steps()` y cuándo curva

- **`steps()`** en lo que imita un sprite o un objeto físico de pixel-art: bobs de carteles, pulsos de botón, parpadeos, rayos que giran, iconos que saltan. Regla: 1 paso cada ~80–120 ms (12–8 fps de animación).
- **Curva** en lo que mueve información y tiene que sentirse rápido: paneles, fly-to-HUD, count-up, press depth, tooltips. Las posiciones se redondean a píxel entero (`translate` con valores enteros) para no emborronar.
- Nunca se mezclan en la misma propiedad de un mismo elemento.

### 6.4 Tipografía

| Fuente | Papel | Tamaños |
|---|---|---|
| Press Start 2P | Titulares, números del HUD, botones principales | 8 / 12 / 16 / 24 / 32 (múltiplos de 4 sobre 8) |
| Silkscreen | Etiquetas, títulos de sección y tags de los paneles | 8 / 16 |
| Pixelify Sans | Texto corrido (diálogos del mercader, descripciones) | 14 / 18 |

### 6.5 Estados de botón

| Estado | Fondo | Borde | Sombra | Movimiento |
|---|---|---|---|---|
| Idle | token del botón | `ink` 3–4 px | `0 4px 0 ink` | — |
| Hover | +1 paso de luz (`gold` → `cream` en el bisel superior) | `ink` | `0 4px 0 ink` | sube 1 px, `--t-micro` |
| Pressed | igual que idle | `ink` | `0 1px 0 ink` | baja 3 px (press depth), instantáneo al pulsar y `--t-micro` al soltar |
| Disabled | `stone` al 60 % de mezcla con `kraft` | `wood-dark` | `0 2px 0 wood-dark` | sin pulso |
| Focus (teclado) | igual que idle | anillo exterior de 2 px `gold` + 2 px `ink` | — | — |

### 6.6 Contadores

Todo número que cambia hace tween (count-up en `--t-reward`, por pasos enteros) y, al llegar, un bump de escala 1.15 → 1 en `--t-pop` con `steps(2)`.

---

## 7. Cómo se comprueba cada cambio

- Captura antes/después en la misma cámara y hora (`npm run shot`, con la hora forzada desde DEBUG).
- Vista de valores en gris para los cambios de color o luz.
- Captura del modo francotirador con la mira sobre los objetivos: si la lectura empeora, el cambio se descarta.
- Coste: draw calls (`renderer.info.render.calls`) y ms de GPU (`EXT_disjoint_timer_query_webgl2` cuando el navegador lo dé), con el toggle encendido y apagado.
- Cada efecto tiene un toggle en DEBUG, en un apartado nuevo **ARTE** con grupos por pilar (Atmósfera, UI, VFX, Animales, Suelo, Mapa).

---

## 8. Decisiones tomadas (30-11-2026)

- **D1. Colores de contenido.** Los 25 colores de los patos son una excepción cerrada a la paleta. Los colores de decoración de la casa (tejado, paredes, puerta) **sí** se reducen a la paleta.
- **D2. Verde de "acierto".** El feedback de acierto y cosecha pasa a `gold`; el verde neón queda solo para los aliens.
- **D3. Mítico.** Rojo `barn` con doble contorno `gold`.
- **D4. Cielo del mapa.** Sombras de nubes que cruzan el suelo y nubes bajas por delante de la cámara con parallax; colinas desaturadas y niebla en el borde al alejar.
- **D5. Golden hour.** El día se reparte en mañana / mediodía / golden hour con las mismas duraciones totales.
