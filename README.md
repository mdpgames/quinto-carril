# Quinto Carril

Carreras tuning en vertical: esquivar el tránsito en 5 carriles, tomar curvas y correr contra otras personas o sus sombras.

- Jugar: https://mdpgames.github.io/quinto-carril/
- Local: `npm start` y abrir la dirección que muestra (http://localhost:8150/)
- Pruebas: `npm test`

Es una web estática, sin dependencias que instalar ni servidor propio.

## Cómo funciona

- **Motor determinista** (`src/sim.js`): 60 pasos fijos por segundo y ninguna función que varíe entre navegadores. Misma pista + mismos toques = mismo tiempo. Cada obstáculo depende de la distancia recorrida por el jugador, no del reloj, así un nivel siempre es igual.
- **Sombras**: se guarda la lista de toques, no un video. Al rejugarla da el tiempo real.
- **Pistas** (`src/tracks.js`): tramos diseñados a mano, encadenados con una semilla fija por nivel. La Carrera del día usa la fecha (UTC-3) como semilla. Toda pista se descarta si `solve()` no encuentra un camino libre con autos más grandes y cambios de carril más lentos que los reales.
- **Bot** (`src/bot.js`): genera una sombra según la habilidad medida del jugador (choques, curvas y esquives).
- **Duelo** (`src/net.js`): conexión directa entre navegadores (WebRTC). El servicio público y gratuito de PeerJS solo los presenta.
- **Ranking**: no hay base de datos. Cada navegador guarda los tiempos de los últimos 7 días y los intercambia con quienes estén conectados. Cada tiempo recibido se rejuega antes de aceptarlo.

## Límites conocidos

- Un tiempo del ranking llega a otra persona solo si coincide en línea con alguien que lo tenga. Si nadie coincide, cada quien ve el suyo.
- El ranking rechaza tiempos inventados, pero no distingue a una persona de un programa que juegue.
- En redes muy cerradas (algunas oficinas y datos móviles) la conexión directa puede fallar.
- Al conectarse entre sí, los navegadores conocen la dirección IP del otro, como en toda conexión directa.
- Si se cambia algo del motor o de las pistas que altere resultados, subir `RULES` en `src/sim.js`.

## Pruebas dentro del juego

Opciones → Pruebas: sin choques, piloto automático, curva perfecta, colisiones, velocidad, cualquier nivel o día, monedas y borrado. Con una prueba activa no se guardan resultados.

## Arte

Generado con Codex. Láminas y pedidos en `D:\CODEX\juegos\quinto-carril\imagenes`. Para recortarlas: `node herramientas/recortar.cjs <node_modules con sharp> <carpeta de láminas>`.
Fuente Oswald (OFL) y PeerJS (MIT), con sus licencias en el repositorio.
