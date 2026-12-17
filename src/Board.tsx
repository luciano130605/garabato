import { useEffect, useRef } from "react";

export type Stroke = { id: string; c: string; w: number; p: number[] };
export type Op = ["s", string, string, number, number, number] | ["a", string, ...number[]] | ["u"] | ["x"];

export const ERASER = "#ffffff";

export function applyOps(list: Stroke[], ops: Op[]) {
  for (const op of ops) {
    if (op[0] === "s") list.push({ id: op[1], c: op[2], w: op[3], p: [op[4], op[5]] });
    else if (op[0] === "a") { const s = list.find((x) => x.id === op[1]); if (s) s.p.push(...(op.slice(2) as number[])); }
    else if (op[0] === "u") list.pop();
    else if (op[0] === "x") list.length = 0;
  }
}

function paint(ctx: CanvasRenderingContext2D, size: number, list: Stroke[]) {
  const k = size / 1000;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, size, size);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const s of list) {
    const p = s.p;
    ctx.strokeStyle = s.c; ctx.fillStyle = s.c; ctx.lineWidth = s.w * k;
    if (p.length <= 2) {
      ctx.beginPath(); ctx.arc(p[0] * k, p[1] * k, (s.w * k) / 2, 0, Math.PI * 2); ctx.fill();
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(p[0] * k, p[1] * k);
    for (let i = 2; i < p.length - 2; i += 2) {
      const mx = (p[i] + p[i + 2]) / 2, my = (p[i + 1] + p[i + 3]) / 2;
      ctx.quadraticCurveTo(p[i] * k, p[i + 1] * k, mx * k, my * k);
    }
    ctx.lineTo(p[p.length - 2] * k, p[p.length - 1] * k);
    ctx.stroke();
  }
}

const rid = () => Math.random().toString(36).slice(2, 8);

/** Hoja cuadrada. Quien dibuja la toca; el resto solo la ve. */
export function Board({ strokes, tick, editable, color, size, outbox, onLocal }: {
  strokes: React.MutableRefObject<Stroke[]>;
  tick: number;
  editable: boolean;
  color: string;
  size: number;
  outbox: React.MutableRefObject<Op[]>;
  onLocal?: () => void;
}) {
  const cv = useRef<HTMLCanvasElement>(null);
  const px = useRef(0);
  const raf = useRef(0);
  const buf = outbox;
  const cur = useRef<Stroke | null>(null);
  const tool = useRef({ color, size });
  tool.current = { color, size };

  const redraw = () => {
    // Cantidad de puntos dibujados, para las pruebas automáticas.
    cv.current?.setAttribute("data-points", String(strokes.current.reduce((a, x) => a + x.p.length / 2, 0)));
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const c = cv.current; if (!c) return;
      const ctx = c.getContext("2d"); if (!ctx) return;
      paint(ctx, px.current, strokes.current);
    });
  };

  useEffect(() => {
    const c = cv.current!;
    const fit = () => {
      const w = c.getBoundingClientRect().width;
      const dpr = Math.min(3, devicePixelRatio || 1);
      px.current = Math.round(w * dpr);
      c.width = c.height = px.current;
      redraw();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  useEffect(redraw, [tick]);

  const pt = (e: { clientX: number; clientY: number }) => {
    const r = cv.current!.getBoundingClientRect();
    const clamp = (v: number) => Math.max(0, Math.min(1000, Math.round(v)));
    return [clamp(((e.clientX - r.left) / r.width) * 1000), clamp(((e.clientY - r.top) / r.height) * 1000)];
  };

  const down = (e: React.PointerEvent) => {
    if (!editable || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    cv.current!.setPointerCapture(e.pointerId);
    const [x, y] = pt(e);
    const s: Stroke = { id: rid(), c: tool.current.color, w: tool.current.size, p: [x, y] };
    cur.current = s;
    strokes.current.push(s);
    buf.current.push(["s", s.id, s.c, s.w, x, y]);
    onLocal?.();
    redraw();
  };
  const move = (e: React.PointerEvent) => {
    const s = cur.current; if (!s) return;
    // Algunos navegadores devuelven la lista vacía: en ese caso usamos el evento mismo.
    const list = (e.nativeEvent as PointerEvent).getCoalescedEvents?.();
    const evs = list?.length ? list : [e.nativeEvent];
    const add: number[] = [];
    for (const ev of evs) {
      const [x, y] = pt(ev);
      const lx = s.p[s.p.length - 2], ly = s.p[s.p.length - 1];
      if (Math.abs(x - lx) + Math.abs(y - ly) < 3) continue;
      s.p.push(x, y); add.push(x, y);
    }
    if (!add.length) return;
    const last = buf.current[buf.current.length - 1];
    if (last && last[0] === "a" && last[1] === s.id) (last as number[] & string[]).push(...(add as never[]));
    else buf.current.push(["a", s.id, ...add]);
    redraw();
  };
  const up = () => { cur.current = null; onLocal?.(); };

  return (
    <canvas
      ref={cv}
      className={"board" + (editable ? " can" : "")}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      aria-label={editable ? "Hoja para dibujar" : "Dibujo"}
    />
  );
}
