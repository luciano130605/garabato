import { test } from "node:test";
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { startServer } from "./server.js";

const ROOM = "a".repeat(32);
const open = (port, room = ROOM) => new Promise((res, rej) => {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?room=${room}`);
  const got = [];
  ws.on("message", (m) => got.push(JSON.parse(m.toString())));
  ws.on("open", () => res({ ws, got }));
  ws.on("error", rej);
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test("reparte a todos los de la sala y guarda el estado para quien entra después", async () => {
  const s = await startServer(0);
  const a = await open(s.port), b = await open(s.port);
  a.ws.send(JSON.stringify({ k: 0, d: "trazo" }));
  a.ws.send(JSON.stringify({ k: 1, d: "estado" }));
  await wait(100);
  assert.deepEqual(b.got, [{ k: 0, d: "trazo" }, { k: 1, d: "estado" }]);
  assert.deepEqual(a.got, b.got);
  const c = await open(s.port);
  await wait(100);
  assert.deepEqual(c.got, [{ k: 1, d: "estado" }]);
  a.ws.send(JSON.stringify({ k: 1, d: "" })); // borrar
  await wait(100);
  const d = await open(s.port);
  await wait(100);
  assert.deepEqual(d.got, []);
  for (const x of [a, b, c, d]) x.ws.close();
  await s.close();
});

test("no mezcla salas y rechaza salas mal formadas", async () => {
  const s = await startServer(0);
  const a = await open(s.port), other = await open(s.port, "b".repeat(32));
  a.ws.send(JSON.stringify({ k: 0, d: "hola" }));
  await wait(100);
  assert.deepEqual(other.got, []);
  await assert.rejects(open(s.port, "CODIGO"));
  const r = await fetch(`http://127.0.0.1:${s.port}/health`);
  assert.equal(await r.text(), "ok");
  a.ws.close(); other.ws.close();
  await s.close();
});

test("con ALLOWED_ORIGINS solo acepta esas páginas", async () => {
  const s = await startServer(0, "https://garabato-one.vercel.app");
  const ok = new WebSocket(`ws://127.0.0.1:${s.port}/ws?room=${ROOM}`, { headers: { Origin: "https://garabato-one.vercel.app" } });
  await new Promise((r, j) => { ok.on("open", r); ok.on("error", j); });
  const bad = new WebSocket(`ws://127.0.0.1:${s.port}/ws?room=${ROOM}`, { headers: { Origin: "https://otra.com" } });
  await assert.rejects(new Promise((r, j) => { bad.on("open", r); bad.on("error", j); }));
  ok.close();
  await s.close();
});
