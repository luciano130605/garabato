// @vitest-environment jsdom
// La página de un solo archivo muestra el inicio como en el diseño y se puede jugar contra la compu.
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";

it("abre el inicio y arranca una partida contra la compu", async () => {
  document.body.innerHTML = '<div id="root"></div>';
  await act(async () => { await import("../src/duo"); });
  await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Dibujá y adiviná"));
  expect(screen.queryByText(/de prueba/i)).toBeNull();
  fireEvent.change(screen.getByLabelText("Tu nombre"), { target: { value: "Lu" } });
  fireEvent.click(screen.getByRole("button", { name: "Jugar contra la compu" }));
  await waitFor(() => expect(screen.getByText("Compu")).toBeTruthy());
  expect(screen.queryByText(/prueba/i)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Empezar" }));
  await waitFor(() => expect(document.querySelector(".word .blanks")).toBeTruthy());
});
