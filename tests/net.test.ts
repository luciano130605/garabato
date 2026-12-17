// @vitest-environment jsdom
// La conexión con el servidor propio: si se corta (Render reinicia o se duerme), vuelve sola
// y recupera el estado guardado de la partida.
import { expect, it, vi } from "vitest";
// @ts-expect-error: el servidor está en JavaScript, en la carpeta server.
import { startServer } from "../server/server.js";

const PORT = 18884;
vi.stubEnv("VITE_SERVER", `http://127.0.0.1:${PORT}`);

it("se reconecta sola después de un corte y recibe el estado guardado", async () => {
  const { connectRoom } = await import("../src/net");
  let server = await startServer(PORT);
  const gotA: any[] = [], gotB: any[] = [], status: string[] = [], statusB: string[] = [];
  const a = await connectRoom("RECON1", (m, k) => gotA.push([m, k]), (s) => status.push(s));
  const b = await connectRoom("RECON1", (m, k) => gotB.push([m, k]), (s) => statusB.push(s));
  await vi.waitFor(() => { expect(status).toContain("on"); expect(statusB).toContain("on"); });
  a.send({ hola: 1 });
  a.send({ estado: 1 }, true);
  await vi.waitFor(() => expect(gotB).toEqual([[{ hola: 1 }, false], [{ estado: 1 }, true]]));

  await server.close();
  await vi.waitFor(() => expect(status.at(-1)).toBe("off"));
  a.send({ estado: 2 }, true); // mientras está cortado
  server = await startServer(PORT);
  await vi.waitFor(() => expect(status.at(-1)).toBe("on"), { timeout: 10_000 });
  await vi.waitFor(() => expect(gotB.some(([m]) => m.estado === 2)).toBe(true), { timeout: 10_000 });

  // Alguien que entra ahora recibe el último estado.
  const gotC: any[] = [];
  const c = await connectRoom("RECON1", (m, k) => gotC.push([m, k]), () => {});
  await vi.waitFor(() => expect(gotC).toEqual([[{ estado: 2 }, true]]));
  a.close(); b.close(); c.close();
  await server.close();
}, 20_000);
