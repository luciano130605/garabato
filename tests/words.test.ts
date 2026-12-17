import { describe, expect, it } from "vitest";
import { WORDS, check, display, norm } from "../src/words";

describe("palabras", () => {
  it("hay muchas, sin repetidas ni vacías", () => {
    expect(WORDS.length).toBeGreaterThan(200);
    expect(new Set(WORDS).size).toBe(WORDS.length);
    for (const w of WORDS) expect(display(w).trim()).not.toBe("");
  });

  it("normaliza mayúsculas, tildes y artículos", () => {
    expect(norm("  El Árbol!! ")).toBe("arbol");
    expect(norm("UNA Bicicleta")).toBe("bicicleta");
  });

  it("acepta la palabra con o sin tilde, artículo, plural o sinónimo", () => {
    expect(check("arbol", "árbol")).toBe("ok");
    expect(check("La casa", "casa|casita")).toBe("ok");
    expect(check("casitas", "casa|casita")).toBe("ok");
    expect(check("bondi", "colectivo|bondi")).toBe("ok");
    expect(check("chori", "choripán|chori")).toBe("ok");
    expect(check("aire acondicionado", "aire acondicionado")).toBe("ok");
    expect(check("aireacondicionado", "aire acondicionado")).toBe("ok");
  });

  it("avisa cuando está cerca", () => {
    expect(check("cas", "casa|casita")).toBe("close");
    expect(check("elefnte", "elefante")).toBe("close");
    expect(check("helicoptro", "helicóptero")).toBe("close");
  });

  it("rechaza lo que no es", () => {
    expect(check("perro", "gato")).toBe("no");
    expect(check("", "gato")).toBe("no");
    expect(check("   ", "gato")).toBe("no");
  });
});
