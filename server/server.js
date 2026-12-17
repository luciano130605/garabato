// Servidor de tiempo real de Garabato.
// Reparte los mensajes de cada partida entre los celus conectados a esa sala.
// Los mensajes llegan cifrados desde el celu: acá solo se ven bytes ilegibles.
import { createServer } from "node:http";
import { WebSocketServer } from "ws";

const MAX_MSG = 256 * 1024;      // un trazo largo entra de sobra
const MAX_PER_ROOM = 8;
const ROOM_RE = /^[a-f0-9]{32}$/;  // la sala es un hash del código, nunca el código
const KEEP_MS = 6 * 60 * 60 * 1000; // el estado guardado se borra a las 6 h sin uso

/** rooms: id -> { clients: Set<WebSocket>, kept: string|null, touched: number } */
const rooms = new Map();

export function startServer(port = Number(process.env.PORT) || 10000, origins = process.env.ALLOWED_ORIGINS) {
  const allowed = origins ? origins.split(",").map((s) => s.trim()).filter(Boolean) : null;

  const http = createServer((req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    if (req.url === "/" || req.url?.startsWith("/health")) {
      res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      res.end("ok");
      return;
    }
    res.writeHead(404).end();
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MSG });

  http.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url || "/", "http://x");
    const room = url.searchParams.get("room") || "";
    const origin = req.headers.origin || "";
    if (url.pathname !== "/ws" || !ROOM_RE.test(room) || (allowed && !allowed.includes(origin))) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }
    let r = rooms.get(room);
    if (r && r.clients.size >= MAX_PER_ROOM) {
      socket.write("HTTP/1.1 429 Too Many Requests\r\n\r\n");
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      if (!r) rooms.set(room, (r = { clients: new Set(), kept: null, touched: Date.now() }));
      join(ws, r);
    });
  });

  function join(ws, r) {
    ws.alive = true;
    r.clients.add(ws);
    r.touched = Date.now();
    if (r.kept) ws.send(JSON.stringify({ k: 1, d: r.kept }));
    ws.on("pong", () => { ws.alive = true; });
    ws.on("message", (raw, isBinary) => {
      if (isBinary) return;
      let m;
      try { m = JSON.parse(raw.toString()); } catch { return; }
      if (!m || typeof m.d !== "string") return;
      const keep = m.k === 1;
      r.touched = Date.now();
      if (keep) r.kept = m.d || null; // vacío = borrar el estado
      if (!m.d) return;
      const out = JSON.stringify({ k: keep ? 1 : 0, d: m.d });
      for (const c of r.clients) if (c.readyState === 1) c.send(out); // también a quien lo manda
    });
    ws.on("close", () => { r.clients.delete(ws); });
    ws.on("error", () => {});
  }

  // Corta conexiones muertas y mantiene viva la conexión detrás del proxy de Render.
  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
    const now = Date.now();
    for (const [id, r] of rooms) if (r.clients.size === 0 && now - r.touched > KEEP_MS) rooms.delete(id);
  }, 25_000);

  return new Promise((resolve) => {
    http.listen(port, () => resolve({
      port: http.address().port,
      close: () => new Promise((done) => { clearInterval(beat); for (const c of wss.clients) c.terminate(); wss.close(); http.close(() => done()); }),
    }));
  });
}

if (process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href) {
  startServer().then(({ port }) => console.log("Garabato escuchando en el puerto " + port));
}
