// Genera los íconos PNG de la app (sin dependencias): cuadrado negro con el garabato blanco.
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const t = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, c]);
};

// El garabato, en coordenadas de 0 a 40 (igual que favicon.svg).
function wavePoints() {
  const segs = [];
  let x = 10, y = 26;
  const cub = (x1, y1, x2, y2, x3, y3) => {
    const p0 = [x, y];
    for (let i = 1; i <= 40; i++) {
      const t = i / 40, u = 1 - t;
      segs.push([
        u * u * u * p0[0] + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
        u * u * u * p0[1] + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
      ]);
    }
    x = x3; y = y3;
  };
  const pts = [[x, y]];
  // "M10 26c4-9 7-12 9-9s-3 9 1 9 5-10 10-12" pasado a coordenadas absolutas.
  cub(14, 17, 17, 14, 19, 17);
  cub(21, 20, 16, 26, 20, 26);
  cub(24, 26, 25, 16, 30, 14);
  return pts.concat(segs);
}

function distToSeg(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l = dx * dx + dy * dy || 1;
  let t = ((px - a[0]) * dx + (py - a[1]) * dy) / l;
  t = Math.max(0, Math.min(1, t));
  const ex = a[0] + t * dx - px, ey = a[1] + t * dy - py;
  return Math.sqrt(ex * ex + ey * ey);
}

function icon(size, { full }) {
  const pts = wavePoints();
  const s = size / 40;
  // Ícono "any": cuadrado redondeado con margen 2 y radio 9. "full": a sangre, el trazo achicado al 80 %.
  const zoom = full ? 0.8 : 1, off = full ? 4 : 0;
  const half = 1.7; // mitad del grosor del trazo
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const bg = [0x1b, 0x1b, 0x1d];
  for (let yy = 0; yy < size; yy++) {
    raw[yy * (size * 4 + 1)] = 0;
    for (let xx = 0; xx < size; xx++) {
      const X = (xx + 0.5) / s, Y = (yy + 0.5) / s; // en unidades 0..40
      let a = 1;
      if (!full) {
        const r = 9, x0 = 2, y0 = 2, x1 = 38, y1 = 38;
        const cx = Math.max(x0 + r, Math.min(x1 - r, X)), cy = Math.max(y0 + r, Math.min(y1 - r, Y));
        const d = Math.hypot(X - cx, Y - cy) - r;
        a = Math.max(0, Math.min(1, 0.5 - d * s));
      }
      const wx = (X - off) / zoom, wy = (Y - off) / zoom;
      let d = Infinity;
      for (let i = 1; i < pts.length; i++) d = Math.min(d, distToSeg(wx, wy, pts[i - 1], pts[i]));
      const w = Math.max(0, Math.min(1, 0.5 - (d - half) * s * zoom));
      const i = yy * (size * 4 + 1) + 1 + xx * 4;
      for (let k = 0; k < 3; k++) raw[i + k] = Math.round(bg[k] * (1 - w) + 255 * w);
      raw[i + 3] = Math.round(a * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0)),
  ]);
}

const dir = process.argv[2] || "public";
mkdirSync(dir, { recursive: true });
writeFileSync(`${dir}/icon-192.png`, icon(192, { full: false }));
writeFileSync(`${dir}/icon-512.png`, icon(512, { full: false }));
writeFileSync(`${dir}/icon-maskable-512.png`, icon(512, { full: true }));
writeFileSync(`${dir}/apple-touch-icon.png`, icon(180, { full: true }));
console.log("íconos listos");
