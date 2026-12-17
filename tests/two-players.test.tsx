// @vitest-environment jsdom
// Partida completa entre dos jugadores, cada uno con su propia pantalla, como si fueran dos celus.
// Se prueba dos veces: con el servidor propio de Garabato (el mismo que va a Render, corriendo acá) y con uno en memoria.
import { act, cleanup, fireEvent, render, waitFor, within } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { WebSocket as WS } from "ws";
// @ts-expect-error: el servidor está en JavaScript, en la carpeta server.
import { startServer } from "../server/server.js";

const PORT = 18883;
vi.stubEnv("VITE_SERVER", `http://127.0.0.1:${PORT}`);

let server: { close: () => Promise<void> };
let App: typeof import("../src/App");
let Net: typeof import("../src/net");
let Bus: typeof import("../src/localbus");
let Game: typeof import("../src/game");
const sent: string[] = [];

beforeAll(async () => {
  server = await startServer(PORT);
  App = await import("../src/App");
  Net = await import("../src/net");
  Bus = await import("../src/localbus");
  Game = await import("../src/game");
});
afterAll(async () => {
  await server.close();
});
afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear(); });

function Two({ code }: { code: string }) {
  const { Room } = App;
  return (
    <>
      <div data-testid="luciano"><Room code={code} demo={false} name="Luciano" go={() => {}} me="a" /></div>
      <div data-testid="ella"><Room code={code} demo={false} name="Ella" go={() => {}} me="b" /></div>
    </>
  );
}

const button = (el: HTMLElement, name: string | RegExp) => within(el).getByRole("button", { name });

function draw(screen: HTMLElement) {
  const c = screen.querySelector("canvas.board.can") as HTMLCanvasElement;
  expect(c).toBeTruthy();
  fireEvent.pointerDown(c, { clientX: 30, clientY: 30, pointerType: "touch", pointerId: 1 });
  for (let i = 1; i <= 8; i++) fireEvent.pointerMove(c, { clientX: 30 + i * 20, clientY: 30 + i * 12, pointerType: "touch", pointerId: 1 });
  fireEvent.pointerUp(c, { pointerType: "touch", pointerId: 1 });
}
const points = (screen: HTMLElement) => Number(screen.querySelector("canvas.board")!.getAttribute("data-points"));

function guess(screen: HTMLElement, text: string) {
  const input = within(screen).getByLabelText("Tu respuesta") as HTMLInputElement;
  fireEvent.change(input, { target: { value: text } });
  fireEvent.submit(input.closest("form")!);
}

async function playTurn(drawer: HTMLElement, guesser: HTMLElement, guesserName: string) {
  // Quien dibuja ve la palabra; quien adivina, solo los guiones.
  const word = await waitFor(() => {
    expect(drawer.querySelector(".sub")?.textContent).toMatch(/^Dibujá esto/);
    expect(drawer.querySelector("canvas.board.can")).toBeTruthy();
    const w = drawer.querySelector(".word strong")?.textContent;
    expect(w).toBeTruthy();
    expect(guesser.querySelector(".word .blanks")).toBeTruthy();
    return w!;
  });
  expect(within(guesser).queryByText(word)).toBeNull();

  // El dibujo llega en vivo al otro celu.
  draw(drawer);
  expect(points(drawer)).toBeGreaterThan(3);
  await waitFor(() => expect(points(guesser)).toBe(points(drawer)), { timeout: 5000 });

  // Una respuesta equivocada aparece en las dos pantallas.
  const wrong = word === "perro" ? "gato" : "perro";
  guess(guesser, wrong);
  await waitFor(() => expect(within(drawer).getByText(wrong)).toBeTruthy());

  // La correcta, en mayúsculas y sin tildes, suma puntos. Con dos jugadores, al acertar
  // termina el turno y los dos ven la palabra y los puntos.
  guess(guesser, word.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
  for (const el of [guesser, drawer]) {
    await waitFor(() => expect(el.querySelector(".reveal strong")?.textContent).toBe(word));
    await waitFor(() => expect(el.querySelector(".reveal li")?.textContent).toMatch(new RegExp(`^${guesserName} \\+\\d+$`)));
  }
  return word;
}

describe.each([
  ["el servidor propio de Garabato", "server"],
  ["el servidor en memoria", "local"],
])("dos jugadores con %s", (_label, kind) => {
  it("juegan una partida completa de punta a punta", async () => {
    Net.setTransport(kind === "local" ? Bus.localConnect(30) : null);
    sent.length = 0;
    const code = kind === "local" ? "LOCAL1" : "SERVE1";
    // Un espía en la misma sala ve todo lo que pasa por el servidor.
    let spy: WS | null = null;
    if (kind === "server") {
      const room = createHash("sha256").update("garabato/topic/" + code).digest("hex").slice(0, 32);
      spy = new WS(`ws://127.0.0.1:${PORT}/ws?room=${room}`);
      spy.on("message", (m) => sent.push(m.toString()));
      await new Promise((r) => spy!.on("open", r));
    }
    App.saveSnap(code, new Game.Host({ id: "a", name: "Luciano" }).snapshot());
    const { getByTestId } = render(<Two code={code} />);
    const lu = getByTestId("luciano"), ella = getByTestId("ella");

    // Sala de espera: ella entra con el código y él ve que está.
    await waitFor(() => expect(within(lu).getByText("Ella")).toBeTruthy(), { timeout: 10_000 });
    await waitFor(() => expect(within(ella).getByText(/Esperando que Luciano empiece/)).toBeTruthy());
    fireEvent.click(button(lu, "60 s"));
    fireEvent.click(button(lu, "1"));
    await waitFor(() => expect(within(ella).getByText(/1 vuelta de 60 segundos/)).toBeTruthy());
    fireEvent.click(button(lu, "Empezar"));

    // Turno 1: dibuja Luciano, adivina Ella.
    await waitFor(() => expect(within(ella).getByText("Dibuja Luciano", { selector: ".sub" })).toBeTruthy());
    await playTurn(lu, ella, "Ella");

    // Turno 2 (después de 5 s mostrando la palabra): se dan vuelta los roles.
    await waitFor(() => expect(within(lu).getByText("Dibuja Ella", { selector: ".sub" })).toBeTruthy(), { timeout: 9000 });
    await playTurn(ella, lu, "Luciano");

    // Final con ranking en los dos celus.
    await waitFor(() => expect(within(lu).getByRole("heading", { name: /Ganó|Empate/ })).toBeTruthy(), { timeout: 9000 });
    await waitFor(() => expect(within(ella).getByRole("heading", { name: /Ganó|Empate/ })).toBeTruthy());
    const rank = (el: HTMLElement) => [...el.querySelectorAll(".rank li")].map((li) => li.textContent!.replace(" (vos)", ""));
    expect(rank(lu)).toEqual(rank(ella));
    expect(rank(lu)).toHaveLength(2);
    expect(within(lu).getByRole("button", { name: "Otra partida" })).toBeTruthy();
    expect(within(ella).queryByRole("button", { name: "Otra partida" })).toBeNull();

    spy?.close();
    if (kind === "server") {
      // Lo que pasa por el servidor va cifrado: ni nombres ni palabras a la vista.
      expect(sent.length).toBeGreaterThan(10);
      expect(sent.some((p) => /Luciano|Ella|"guess"|"st"/.test(p))).toBe(false);
    }
  });
});

describe("contra la compu", () => {
  it("la compu dibuja, vos adivinás, y después ella adivina tu dibujo", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { getByTestId } = render(<div data-testid="yo"><App.Room code="PRUEBA" demo name="Luciano" go={() => {}} /></div>);
      const yo = getByTestId("yo");
      await waitFor(() => expect(within(yo).getByText("Compu")).toBeTruthy());
      fireEvent.click(button(yo, "Empezar"));
      await waitFor(() => expect(within(yo).getByText("Dibuja Compu", { selector: ".sub" })).toBeTruthy());

      // La compu va dibujando de a poco.
      await act(() => vi.advanceTimersByTimeAsync(4000));
      const early = points(yo);
      await act(() => vi.advanceTimersByTimeAsync(12000));
      expect(points(yo)).toBeGreaterThan(early);
      expect(early).toBeGreaterThan(0);

      // Probamos las palabras posibles hasta acertar.
      const { DEMO_WORDS } = await import("../src/demo");
      const { display } = await import("../src/words");
      for (const w of DEMO_WORDS) {
        if (yo.querySelector(".reveal")) break;
        guess(yo, display(w));
        await act(() => vi.advanceTimersByTimeAsync(200));
      }
      expect(yo.querySelector(".reveal li")?.textContent).toMatch(/^Luciano \+\d+$/);

      // Turno 2: dibujás vos; la compu tira dos respuestas y después acierta.
      await act(() => vi.advanceTimersByTimeAsync(5500));
      await waitFor(() => expect(yo.querySelector(".word strong")).toBeTruthy());
      draw(yo);
      await act(() => vi.advanceTimersByTimeAsync(40_000));
      expect(within(yo).getAllByText(/^Compu:/).length).toBeGreaterThanOrEqual(2);
      await waitFor(() => expect(yo.querySelector(".reveal li")?.textContent).toMatch(/^Compu \+\d+$/));
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("si alguien recarga la página en el medio", () => {
  function TwoK({ code, ka, kb }: { code: string; ka: number; kb: number }) {
    const { Room } = App;
    return (
      <>
        <div data-testid="luciano"><Room key={ka} code={code} demo={false} name="Luciano" go={() => {}} me="a" /></div>
        <div data-testid="ella"><Room key={kb} code={code} demo={false} name="Ella" go={() => {}} me="b" /></div>
      </>
    );
  }

  it("quien adivina vuelve y ve el dibujo hecho; quien creó la partida vuelve y sigue el mismo turno", async () => {
    Net.setTransport(Bus.localConnect(30));
    const code = "RECARG";
    App.saveSnap(code, new Game.Host({ id: "a", name: "Luciano" }).snapshot());
    const { getByTestId, rerender } = render(<TwoK code={code} ka={1} kb={1} />);
    const lu = getByTestId("luciano"), ella = getByTestId("ella");
    await waitFor(() => expect((button(lu, "Empezar") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(button(lu, "Empezar"));
    await waitFor(() => expect(lu.querySelector("canvas.board.can")).toBeTruthy());
    const word = lu.querySelector(".word strong")!.textContent!;
    draw(lu);
    await waitFor(() => expect(points(ella)).toBe(points(lu)));
    const pts = points(lu);

    // Ella recarga: arranca con la hoja en blanco y le llega el dibujo entero.
    rerender(<TwoK code={code} ka={1} kb={2} />);
    await waitFor(() => expect(getByTestId("ella").querySelector(".word .blanks")).toBeTruthy());
    await waitFor(() => expect(points(getByTestId("ella"))).toBe(pts));

    // Luciano recarga: retoma la misma palabra y su dibujo.
    rerender(<TwoK code={code} ka={2} kb={2} />);
    await waitFor(() => expect(getByTestId("luciano").querySelector(".word strong")?.textContent).toBe(word));
    await waitFor(() => expect(points(getByTestId("luciano"))).toBe(pts));

    // Y la partida sigue: ella acierta.
    guess(getByTestId("ella"), word);
    await waitFor(() => expect(getByTestId("luciano").querySelector(".reveal li")?.textContent).toMatch(/^Ella \+\d+$/));
  });
});
