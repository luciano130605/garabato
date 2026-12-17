// Los dos celus se hablan por el servidor propio de Garabato (WebSocket, en Render).
// Todo viaja cifrado con una clave que sale del código de la partida: el servidor solo ve bytes,
// y la sala es un hash del código, así que tampoco sabe qué código es.
const SERVER = (import.meta.env.VITE_SERVER || "https://garabato-back.onrender.com").replace(/\/$/, "");
const wsUrl = (room: string) => SERVER.replace(/^http/, "ws") + "/ws?room=" + room;

/** El servidor gratis de Render se duerme si nadie lo usa: lo despertamos apenas se abre la app. */
export function wake() {
  try { fetch(SERVER + "/health", { cache: "no-store", mode: "cors" }).catch(() => {}); } catch { /* sin red */ }
}

const enc = new TextEncoder();
const dec = new TextDecoder();
const sha = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const b64 = (b: Uint8Array) => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export type Net = {
  send: (msg: object, keep?: boolean) => void;
  close: () => void;
};

export type NetStatus = "connecting" | "on" | "off";

type Connect = (code: string, onMsg: (m: any, kept: boolean) => void, onStatus: (s: NetStatus) => void) => Promise<Net>;
let override: Connect | null = null;
/** Para pruebas: reemplaza el servidor de mensajes por otro (por ejemplo, uno en memoria). */
export const setTransport = (c: Connect | null) => { override = c; };

export async function connectRoom(
  code: string,
  onMsg: (m: any, kept: boolean) => void,
  onStatus: (s: NetStatus) => void,
): Promise<Net> {
  if (override) return override(code, onMsg, onStatus);
  const room = await roomId(code);
  const key = await crypto.subtle.importKey("raw", await sha("garabato/key/" + code), "AES-GCM", false, ["encrypt", "decrypt"]);
  let closed = false;
  let ws: WebSocket | null = null;
  let tries = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const queue: string[] = []; // lo que se manda mientras se reconecta

  const open = () => {
    if (closed) return;
    onStatus("connecting");
    const s = new WebSocket(wsUrl(room));
    ws = s;
    s.onopen = () => {
      tries = 0;
      onStatus("on");
      while (queue.length && s.readyState === 1) s.send(queue.shift()!);
    };
    s.onmessage = async (ev) => {
      try {
        const { k, d } = JSON.parse(String(ev.data));
        if (!d) return;
        const all = unb64(d);
        const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.slice(0, 12) }, key, all.slice(12));
        onMsg(JSON.parse(dec.decode(plain)), k === 1);
      } catch { /* mensaje ajeno o roto */ }
    };
    s.onerror = () => {};
    s.onclose = () => {
      if (ws !== s || closed) return;
      onStatus("off");
      // Reintenta enseguida y después más espaciado (Render puede tardar en despertar).
      timer = setTimeout(open, Math.min(1000 * 2 ** tries++, 8000));
    };
  };
  open();

  // Los mensajes salen en orden aunque cifrar sea asíncrono.
  let chain = Promise.resolve();
  return {
    send(msg, keep = false) {
      // Se copia ya: el dibujo sigue cambiando mientras se cifra.
      const text = JSON.stringify(msg);
      chain = chain.then(async () => {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(text)));
        const all = new Uint8Array(12 + ct.length);
        all.set(iv); all.set(ct, 12);
        const out = JSON.stringify({ k: keep ? 1 : 0, d: b64(all) });
        if (ws && ws.readyState === 1) ws.send(out);
        else if (keep) { for (let i = queue.length - 1; i >= 0; i--) if (queue[i].startsWith('{"k":1')) queue.splice(i, 1); queue.push(out); }
        else if (queue.length < 200) queue.push(out);
      }).catch(() => {});
    },
    close() {
      closed = true;
      clearTimeout(timer);
      ws?.close();
    },
  };
}

const roomId = async (code: string) => hex(await sha("garabato/topic/" + code)).slice(0, 32);

/** Borra el estado guardado en el servidor cuando el anfitrión cierra la partida. */
export async function clearRoom(code: string) {
  if (override) return;
  try {
    const s = new WebSocket(wsUrl(await roomId(code)));
    s.onopen = () => { s.send(JSON.stringify({ k: 1, d: "" })); setTimeout(() => s.close(), 300); };
    s.onerror = () => {};
  } catch { /* sin red */ }
}
