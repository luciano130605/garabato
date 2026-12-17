import type { Stroke } from "./Board";

// Dibujos que hace la compu en el modo de prueba. Coordenadas de 0 a 1000.
const ring = (cx: number, cy: number, rx: number, ry = rx, from = 0, to = Math.PI * 2, n = 36) => {
  const p: number[] = [];
  for (let i = 0; i <= n; i++) { const a = from + ((to - from) * i) / n; p.push(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry)); }
  return p;
};
const S = (c: string, w: number, p: number[]): Omit<Stroke, "id"> => ({ c, w, p });
const INK = "#1d1b18";

export const DEMO_DRAWINGS: Record<string, Omit<Stroke, "id">[]> = {
  "casa|casita": [
    S(INK, 12, [260, 470, 260, 850, 740, 850, 740, 470]),
    S("#d9472b", 14, [200, 500, 500, 210, 800, 500]),
    S(INK, 10, [450, 850, 450, 680, 550, 680, 550, 850]),
    S("#2f6fd6", 10, [320, 560, 410, 560, 410, 640, 320, 640, 320, 560]),
    S("#2f6fd6", 10, [590, 560, 680, 560, 680, 640, 590, 640, 590, 560]),
  ],
  sol: [
    S("#f0a020", 14, ring(500, 500, 160)),
    ...Array.from({ length: 8 }, (_, i) => {
      const a = (i * Math.PI) / 4;
      return S("#f0a020", 12, [500 + Math.cos(a) * 220, 500 + Math.sin(a) * 220, 500 + Math.cos(a) * 320, 500 + Math.sin(a) * 320].map(Math.round));
    }),
    S(INK, 8, ring(500, 520, 70, 50, 0.2, Math.PI - 0.2, 12)),
  ],
  "pez|pescado": [
    S("#2f6fd6", 12, ring(450, 500, 240, 140)),
    S("#2f6fd6", 12, [680, 500, 850, 370, 850, 630, 680, 500]),
    S(INK, 14, [330, 460, 332, 462]),
    S(INK, 8, ring(310, 520, 40, 25, 0.3, Math.PI - 0.3, 10)),
  ],
  árbol: [
    S("#8a5a2b", 14, [460, 880, 460, 600, 540, 600, 540, 880]),
    S("#2f9a4a", 14, ring(500, 420, 220, 190)),
    S("#2f9a4a", 10, ring(440, 400, 60, 50)),
    S("#d9472b", 14, [600, 360, 602, 362]),
    S("#d9472b", 14, [380, 470, 382, 472]),
  ],
  helado: [
    S("#c98c3c", 12, [370, 520, 630, 520, 500, 890, 370, 520]),
    S("#e86f9a", 14, ring(430, 450, 95, 85, Math.PI * 0.85, Math.PI * 2.15)),
    S("#e86f9a", 14, ring(570, 450, 95, 85, Math.PI * 0.85, Math.PI * 2.15)),
    S("#7a4a2a", 14, ring(500, 330, 95, 85, Math.PI * 0.8, Math.PI * 2.2)),
  ],
};

export const DEMO_WORDS = Object.keys(DEMO_DRAWINGS);
export const BOT_GUESSES = ["un perro", "casa", "nube", "sombrero", "auto", "pelota"];
