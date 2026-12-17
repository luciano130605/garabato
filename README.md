# Garabato

Juego de dibujar y adivinar para el celu. Uno dibuja una palabra y el otro tiene tiempo para adivinarla y sumar puntos. Se entra a la partida con un código.

**Jugar:** https://garabato-one.vercel.app

- Partidas online en tiempo real entre celus, con un código de 6 letras.
- Modo contra la compu para probar solo.
- Se instala como app (PWA) y funciona sin conexión para jugar contra la compu.

## Cómo está hecho

- **Front:** React 19 + TypeScript + Vite, sin librerías de UI. El dibujo es un `<canvas>` con eventos de puntero.
- **Tiempo real:** un servidor propio en Node con WebSocket (carpeta [`server`](server)), en Render. Reparte los trazos y el estado entre los celus de cada sala.
- **Privacidad:** los mensajes van cifrados con AES-GCM usando una clave que sale del código de la partida. El servidor solo ve bytes, y la sala es un hash del código.
- **Árbitro:** el celu que crea la partida lleva el turno, el tiempo y los puntos. Si se recarga, retoma desde donde estaba.

## Correrlo

```bash
npm install
npm run dev            # el juego
cd server && npm install && npm start   # el servidor, en el puerto 10000
```

Para usar un servidor local: `VITE_SERVER=http://localhost:10000 npm run dev`.

## Pruebas

```bash
npm test               # partida completa entre dos jugadores contra el servidor real, reconexión, reglas
npm run test:server    # el servidor solo
```
