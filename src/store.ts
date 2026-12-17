// localStorage/sessionStorage con respaldo en memoria, por si el navegador no los deja usar
// (modo privado de algunos navegadores, o la página metida dentro de otra).
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function safe(get: () => Storage): Store {
  try {
    const s = get();
    s.setItem("__gb", "1");
    s.removeItem("__gb");
    return s;
  } catch {
    const mem = new Map<string, string>();
    return {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => void mem.set(k, String(v)),
      removeItem: (k) => void mem.delete(k),
    };
  }
}

export const local = safe(() => localStorage);
export const session = safe(() => sessionStorage);
