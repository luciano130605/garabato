import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Host, type State } from "../src/game";
import { display } from "../src/words";

let h: Host;
let last: State;
const A = "a", B = "b";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-17T00:00:00Z"));
  h = new Host({ id: A, name: "Luciano" });
  h.onChange = (s) => { last = s; };
  h.handle(B, { a: "hello", name: "Ella" });
});
afterEach(() => vi.useRealTimers());

const wait = (ms: number) => { vi.advanceTimersByTime(ms); h.tick(); };
const word = () => display(h.s.turn!.word);

describe("partida", () => {
  it("entra el segundo jugador y solo el anfitrión configura y arranca", () => {
    expect(last.players.map((p) => p.name)).toEqual(["Luciano", "Ella"]);
    h.handle(B, { a: "settings", secs: 60 });
    expect(h.s.secs).toBe(90);
    h.handle(A, { a: "settings", secs: 60, laps: 1 });
    expect([h.s.secs, h.s.laps]).toEqual([60, 1]);
    h.handle(A, { a: "settings", secs: 7 });
    expect(h.s.secs).toBe(60);
    h.handle(B, { a: "start" });
    expect(h.s.status).toBe("lobby");
    h.handle(A, { a: "start" });
    expect(h.s.status).toBe("draw");
    expect(h.s.total).toBe(2);
  });

  it("no arranca con una sola persona", () => {
    const solo = new Host({ id: A, name: "Luciano" });
    solo.handle(A, { a: "start" });
    expect(solo.s.status).toBe("lobby");
  });

  it("suma puntos: rápido vale más y quien dibuja se lleva la mitad", () => {
    h.handle(A, { a: "settings", secs: 60, laps: 1 });
    h.handle(A, { a: "start" });
    expect(h.s.turn!.drawer).toBe(A);
    h.handle(B, { a: "guess", text: "cualquier cosa" });
    expect(h.s.feed.at(-1)).toMatchObject({ kind: "guess", text: "cualquier cosa" });
    wait(30_000); // pasó la mitad del tiempo
    h.handle(B, { a: "guess", text: word().toUpperCase() });
    const b = h.s.players.find((p) => p.id === B)!, a = h.s.players.find((p) => p.id === A)!;
    expect(b.score).toBe(65);            // 30 + 70 × 0,5
    expect(a.score).toBe(33);            // la mitad, redondeada
    expect(h.s.status).toBe("reveal");   // adivinaron todos: termina el turno
  });

  it("acertar enseguida da 100", () => {
    h.handle(A, { a: "start" });
    h.handle(B, { a: "guess", text: word() });
    expect(h.s.turn!.guessed[0].pts).toBe(100);
  });

  it("quien dibuja no puede adivinar y no se suma dos veces", () => {
    h.handle(A, { a: "start" });
    h.handle(A, { a: "guess", text: word() });
    expect(h.s.turn!.guessed).toEqual([]);
  });

  it("la pista de “está cerca” la ve solo quien escribió", () => {
    h.handle(A, { a: "start" });
    h.s.turn!.word = "elefante";
    h.handle(B, { a: "guess", text: "elefnte" });
    const close = h.s.feed.filter((f) => f.kind === "close");
    expect(close).toHaveLength(1);
    expect(close[0].to).toBe(B);
  });

  it("después de mostrar la palabra pasa el turno al otro", () => {
    h.handle(A, { a: "start" });
    const first = word();
    h.handle(B, { a: "guess", text: first });
    expect(h.s.status).toBe("reveal");
    expect(h.s.feed.at(-1)!.text).toBe(`Era “${first}”`);
    wait(5_100);
    expect(h.s.status).toBe("draw");
    expect(h.s.turn!.n).toBe(2);
    expect(h.s.turn!.drawer).toBe(B);
  });

  it("si se acaba el tiempo termina el turno sin puntos", () => {
    h.handle(A, { a: "settings", secs: 60 });
    h.handle(A, { a: "start" });
    h.handle(B, { a: "hello", name: "Ella" });
    wait(59_000);
    expect(h.s.status).toBe("draw");
    h.handle(B, { a: "hello", name: "Ella" });
    wait(1_500);
    expect(h.s.status).toBe("reveal");
    expect(h.s.players.every((p) => p.score === 0)).toBe(true);
  });

  it("“Otra palabra” se puede usar dos veces y antes de que alguien acierte", () => {
    h.handle(A, { a: "start" });
    h.handle(A, { a: "skip" });
    h.handle(A, { a: "skip" });
    h.handle(A, { a: "skip" });
    expect(h.s.turn!.skips).toBe(2);
    expect(h.s.turn!.wv).toBe(3);
    h.handle(B, { a: "skip" });
    expect(h.s.turn!.wv).toBe(3);
  });

  it("si quien dibuja se va, el turno termina", () => {
    h.handle(A, { a: "start" });
    wait(5_100);
    h.handle(B, { a: "guess", text: word() });
    wait(5_100);
    expect(h.s.turn!.drawer).toBe(B);
    wait(16_000); // B no manda señales
    expect(h.s.players.find((p) => p.id === B)!.on).toBe(false);
    expect(h.s.status).toBe("reveal");
  });

  it("termina después de todas las vueltas y se puede jugar otra", () => {
    h.handle(A, { a: "settings", laps: 1 });
    h.handle(A, { a: "start" });
    h.handle(B, { a: "guess", text: word() });
    wait(5_100);
    h.handle(A, { a: "guess", text: word() });
    wait(5_100);
    expect(h.s.status).toBe("end");
    expect(h.s.players.find((p) => p.id === A)!.score).toBe(150);
    expect(h.s.players.find((p) => p.id === B)!.score).toBe(150);
    h.handle(B, { a: "again" });
    expect(h.s.status).toBe("end");
    h.handle(A, { a: "again" });
    expect(h.s.status).toBe("lobby");
    expect(h.s.players.every((p) => p.score === 0)).toBe(true);
  });

  it("se puede recuperar desde lo guardado (si el anfitrión recarga)", () => {
    h.handle(A, { a: "start" });
    const snap = JSON.parse(JSON.stringify(h.snapshot()));
    const again = new Host({ id: A, name: "Luciano" }, snap);
    expect(again.s.turn!.word).toBe(h.s.turn!.word);
    again.handle(B, { a: "guess", text: display(again.s.turn!.word) });
    expect(again.s.status).toBe("reveal");
  });

  it("no pasa de 8 jugadores", () => {
    for (let i = 0; i < 10; i++) h.handle("p" + i, { a: "hello", name: "P" + i });
    expect(h.s.players).toHaveLength(8);
  });
});
