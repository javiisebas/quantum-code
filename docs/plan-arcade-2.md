# Arcade 2: conexiones, opciones, contenido y juegos nuevos

Encargo (25-dic-2026): que el arcade sea más potente, más configurable, con más contenido y más
juegos. Rama de partida: `feat/sintonia-wavelength` (Sintonía rehecha), que es el patrón a copiar.

## Lo que ya hay y se reutiliza

- Motor de salas (`platform/room`): códigos, asientos con token, estado público, entradas por asiento
  y canal privado por asiento.
- Juegos en directo: `LiveLobby` + motor sin vista + vista de tablero + vista de móvil. Referencia:
  `games/sintonia` (`use-sintonia-engine.ts`, `HostControls`, `SintoniaPhoneView`).
- Juegos de carta secreta: `PerPlayerHost`.

## Decisiones

1. **Tiempo real por SSE, sin mover datos por él.** Hoy cada móvil pregunta cada 1,2 s. El servidor
   abre `GET /api/room/[game]/events?code=` y solo avisa de QUÉ canal cambió (`state`, `inputs`,
   `private`, `presence`); el cliente vuelve a pedirlo por la ruta de siempre, con su token. Así el
   aviso no puede filtrar un secreto. El bus vive en memoria (la web tiene una sola réplica); el
   sondeo se queda como red de seguridad, más lento (5 s) mientras el canal esté abierto y al ritmo
   actual si se cae. Nada de WebSocket: no aporta y obliga a un servidor propio.
2. **Opciones declaradas, no programadas.** `manifest.settings` describe cada opción (elección,
   interruptor o número, con su valor por defecto); un solo `<SettingsPanel>` las pinta en el
   vestíbulo, las recuerda por juego en el dispositivo y se las da al juego ya validadas.
3. **Contenido por packs.** Un pack tiene id, nombre y lista. El anfitrión elige varios y puede añadir
   «Mis palabras» (una por línea, guardadas en su dispositivo). Los juegos sacan de una baraja común
   que no repite entre partidas hasta agotarse.
4. **Recargar no mata la partida.** El estado del motor en directo se guarda en el dispositivo del
   anfitrión y se retoma. Al terminar se puede volver al vestíbulo para que entre más gente.
5. **«Yo también juego» en todos los juegos en directo**, con el patrón de Sintonía.
6. **Sonido y vibración** sintetizados, sin ficheros, con silencio recordado. Discretos.

## Olas

- **Ola 0 (cimientos, un solo dueño):** decisiones 1 a 6 en `platform/` y `games/_shared/`, con
  Sintonía adaptada como ejemplo.
- **Ola 1 (en paralelo, un dueño por carpeta de juego):** La Bomba, Chispas, El Camaleón, Spyfall,
  Impostor, Hombres Lobo y Código Secreto: opciones, packs, bastante más contenido y lo que cada uno
  pida.
- **Ola 2 (en paralelo, carpeta nueva cada uno):**
    - **Pista única:** cooperativo. Todos escriben una pista de una palabra; las repetidas se anulan.
    - **Sin decirlo:** por equipos y con reloj. Describe la palabra sin usar las prohibidas.
    - **Garabato:** dibuja en el móvil una frase absurda; los demás inventan el título y hay que
      encontrar el verdadero.
- Los registros (`registry.ts`, `registry.server.ts`, `game-loaders.tsx`, README) los toca solo quien
  integra.

## Puerta

CI entero en verde (auditoría, tipos, lint, pruebas y compilación), partida completa de cada juego con
varios móviles, y capturas a 375 px y 1440 px. A `master` solo con el OK de Javi.
