// Lo que jsdom no trae y la app usa.
if (typeof window !== "undefined") {
  (globalThis as any).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  HTMLCanvasElement.prototype.getContext = (() => null) as any;
  HTMLCanvasElement.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 300, bottom: 300, width: 300, height: 300, toJSON() {} }) as DOMRect;
  HTMLElement.prototype.setPointerCapture = () => {};
  Element.prototype.scrollTo = () => {};
  window.scrollTo = () => {};
  (navigator as any).vibrate = () => true;
}

import { webcrypto } from "node:crypto";
if (!(globalThis.crypto as Crypto | undefined)?.subtle) Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
// El WebSocket que trae Node choca con los eventos de jsdom; usamos el del paquete ws.
import { WebSocket as WS } from "ws";
if (typeof window !== "undefined") Object.defineProperty(globalThis, "WebSocket", { value: WS, configurable: true, writable: true });
