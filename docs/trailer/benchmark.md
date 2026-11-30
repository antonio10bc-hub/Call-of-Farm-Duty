# Benchmark: primeros trailers de Steam de menos de un minuto

Noviembre de 2026. Qué hacen los trailers de presentación o de gameplay (no los de actualizaciones ni DLC) de juegos indie que funcionaron en Steam, y qué dicen quienes miden esto.

## Método

1. Se bajaron de la API de la tienda de Steam los trailers de 24 juegos indie de éxito (57 vídeos).
2. Se quedaron los de presentación o gameplay de unos 60 s o menos: **12 trailers de 11 juegos**.
3. A cada uno se le midió la duración y los cortes de plano (detección de cambio de escena con ffmpeg). En 10 se revisó una hoja de contactos de 1 fotograma por segundo, para ver qué sale en cada segundo.
4. Se cruzó con lo publicado por Chris Zukowski (How To Market A Game), Derek Lieu, GameDiscoverCo y Valve.

## Los 12 trailers

| Juego | Trailer | Duración | Planos | Plano medio | Primer segundo | Textos en pantalla | Final |
|---|---|---|---|---|---|---|---|
| Balatro | Accolades Gameplay | 38,6 s | 31 | 1,3 s | 2 s de premios, luego gameplay | una cita de prensa | logo + OUT NOW, ~5 s |
| Lethal Company | Trailer | 52,2 s | 20 | 2,6 s | tarjeta irónica «THE COMPANY IS HIRING!» (3 s) | 2 irónicos («IT'S EASY!») | logo + Wishlist + fecha, ~8 s |
| Vampire Survivors | Early Access | 30,0 s | 3* | — | gameplay | 4 frases («Be the bullet hell»...) | logo + tiendas, ~2 s |
| Vampire Survivors | Refreshed | 60,0 s | 15 | 4,0 s | (solo medido) | | |
| Brotato | Early Access | 43,6 s | 7* | — | gameplay | ninguno | logo + fecha, ~7 s |
| Brotato | Full Release | 59,9 s | 6* | — | (solo medido) | | |
| WEBFISHING | Trailer | 48,2 s | 15 | 3,2 s | 1 s en negro, gameplay | ninguno | logo + coming soon, ~8 s |
| Megabonk | Launch | 38,3 s | 15 | 2,6 s | gameplay | ninguno | logo + chiste, ~3 s |
| Schedule I | Gameplay | 61,7 s | 23 | 2,7 s | gameplay | premisa en 2 tarjetas y 3 verbos (EXPAND, FIGHT, PROFIT) | logo sobre gameplay + demo, ~10 s |
| Atomicrops | Launch «Thyme Flies» | 48,5 s | 12 | 4,0 s | logo (3 s) | 4 verbos (FARM, ARM, MARRY, KILL) | logo + available now, ~5 s |
| Dinkum | Página de Steam | 56,0 s | 22 | 2,5 s | gameplay; logo encima a los 2 s | ninguno | logo + Play now, ~6 s |
| shapez 2 | Reveal | 45,0 s | 13 | 3,5 s | gameplay; logo encima a los 3 s | etiquetas de novedades sobre el juego | logo + fecha, ~10 s |

\* En los juegos de hordas (todo el plano es la misma arena) la detección de escena cuenta menos cortes de los que hay; su plano medio no se usa.

## Lo que se repite

- **Duración:** mediana de 48 s (de 30 a 62). Nadie llega a 65 s con un primer trailer de presentación.
- **Gameplay al instante:** 7 de los 10 revisados enseñan gameplay en el primer segundo y los 10 antes del segundo 3. Las tres excepciones (logo, premios, tarjeta) duran 3 s o menos. Coincide con la regla de Zukowski (gameplay en los 3-5 primeros segundos) y con la de Valve (el primer trailer debe ser sobre todo gameplay, con la interfaz, y funcionar sin sonido).
- **Ritmo:** planos de unos 2,5-4 s (mediana ≈3 s). Más cortos en los momentos de acción y largos donde hay que leer.
- **Interfaz visible:** en todos. El HUD dice de qué género es.
- **Textos cortos:** 6 de 10 escriben algo, siempre 1-5 palabras: la premisa («The people need their fix»), verbos («FARM. ARM. MARRY. KILL.») o un chiste. Ninguno narra lore.
- **Estructura:** gancho → bucle principal → variedad (biomas, enemigos, armas) → escalada → clímax (lo más grande: el multiplicador de Balatro, el jefe de Atomicrops, los láseres de Megabonk) → logo → llamada a la acción.
- **El logo, al final:** solo 1 de 10 abre con el logo solo. Dos lo ponen encima del gameplay en los primeros 3 s.
- **Tarjeta final:** los 10, de unos 6 s (de 2 a 10), siempre con qué hacer: Wishlist, fecha, Out now o la demo.
- **Sin sonido también se entiende:** Steam lo reproduce silenciado arriba de la página y monta el microtrailer de 6 s (6 clips de 1 s) con el primer trailer.

## Lo que dicen los que lo miden

- En el análisis de Zukowski de los showcases de primavera de 2025, **1 minuto basta** y los trailers más largos no rindieron más. Una misma partida bajó de espectadores con un trailer de 3:23 y los mantuvo con uno de 1:30. Los trailers de lore narrado y paneos lentos con poco gameplay perdieron audiencia.
- GameDiscoverCo: si el gameplay tarda 15-30 s, en Steam se pierde al espectador.
- Derek Lieu: para la página de Steam, «gameplay, gameplay, gameplay», planos de 3-5 s y nada de logos al empezar.
- Valve: solo los 2 primeros trailers salen antes de las capturas. El primero alimenta el microtrailer y la portada de Steam Deck.
- Aviso: no hay datos públicos a gran escala que liguen la estructura de un trailer con la conversión a wishlist. Lo de arriba son convenciones de oficio y análisis de practicantes.

## Fuentes

- [How To Market A Game: análisis de los showcases de primavera de 2025](https://howtomarketagame.com/2025/09/25/a-deep-dive-in-the-games-of-the-spring-showcases/)
- [How To Market A Game: Steam Next Fest de octubre de 2025](https://howtomarketagame.com/2025/10/20/steam-next-fest-october-2025-checking-in-on-the-games-that-broke-through/)
- [Steam Page Checklist (Zukowski)](https://howtomarketagame.com/wp-content/uploads/2020/03/SteamPageChecklistv1.pdf)
- [Game Developer: el trailer más sencillo para tu página de Steam (Derek Lieu)](https://gamedeveloper.com/business/the-simplest-trailer-to-make-for-your-steam-page)
- [GameDiscoverCo: el error de los trailers](https://newsletter.gamediscover.co/p/game-trailers-breaking-down-a-key)
- [Steamworks: trailers](https://partner.steamgames.com/doc/store/trailer)
- [Playio: lo que tiene que hacer un trailer de Steam (resumen de especificaciones y autoplay)](https://blog.playio.co/steam-trailer-wishlist-conversion)
- [PC Gamer: el primer trailer perfecto](https://www.pcgamer.com/the-art-of-creating-the-perfect-first-game-trailer)
- Los vídeos, de la API de la tienda de Steam (`store.steampowered.com/api/appdetails?filters=movies`).
