import type { Net, NetStatus } from "./net";

// Un "servidor de mensajes" en memoria: sirve para probar dos jugadores en la misma página.
// Imita lo que hace el servidor real: reparte cada mensaje a todos (también a quien lo manda)
// y guarda el último estado para quien entra después.
type Sub = (m: any, kept: boolean) => void;
const rooms = new Map<string, { subs: Set<Sub>; kept: any }>();

export function localConnect(latency = 40) {
  return async (code: string, onMsg: Sub, onStatus: (s: NetStatus) => void): Promise<Net> => {
    let room = rooms.get(code);
    if (!room) rooms.set(code, (room = { subs: new Set(), kept: null }));
    const r = room;
    const sub: Sub = (m, kept) => onMsg(structuredClone(m), kept);
    let open = true;
    setTimeout(() => {
      if (!open) return;
      r.subs.add(sub);
      onStatus("on");
      if (r.kept) sub(r.kept, true);
    }, latency);
    return {
      send(msg, keep = false) {
        if (!open) return;
        const copy = structuredClone(msg);
        if (keep) r.kept = copy;
        setTimeout(() => r.subs.forEach((s) => s(copy, keep)), latency);
      },
      close() { open = false; r.subs.delete(sub); },
    };
  };
}

export const resetLocalBus = () => rooms.clear();
