// Palabras para dibujar. Con "|" van otras formas que también cuentan como acierto.
export const WORDS: string[] = `
casa|casita, perro, gato, mate, empanada, asado|parrilla, colectivo|bondi, subte, bicicleta|bici, auto, avión, barco, tren,
pelota, sol, luna, estrella, nube, lluvia, paraguas, árbol, flor, cactus, montaña, playa, río, puente, faro, castillo,
carpa, fogata, pizza, helado, torta, alfajor, medialuna, banana, manzana, frutilla, sandía, uvas|uva, zanahoria, huevo,
pan, queso, hamburguesa, pancho, choripán|chori, milanesa, fideos, taza, cuchara, tenedor, olla, heladera, televisor|tele,
celular|celu, computadora|compu, auriculares, cámara, reloj, lámpara, cama, almohada, sillón, silla, mesa, puerta, ventana,
escalera, inodoro, ducha, cepillo de dientes, espejo, tijera, lápiz, libro, mochila, anteojos, sombrero, gorra,
zapatilla, remera, bufanda, corbata, anillo, corona, llave, candado, regalo, globo, vela, guitarra, piano, micrófono,
dado, hamaca, tobogán, calesita, robot, fantasma, dragón, sirena, unicornio, extraterrestre, pirata, bruja, payaso,
astronauta, cohete, planeta, arcoíris|arco iris, rayo, volcán, isla, pingüino, jirafa, elefante, león, mono, oso,
conejo, tortuga, caracol, pez|pescado, tiburón, ballena, pulpo, cangrejo, araña, abeja, mariposa, hormiga, vaca,
caballo, chancho|cerdo, oveja, gallina, pato, búho, loro, serpiente|víbora, cocodrilo, dinosaurio, murciélago, rana,
ratón, carpincho, termo, bombilla, dulce de leche, tango, obelisco, semáforo, ambulancia, moto, monopatín, helicóptero,
submarino, ancla, mapa, tesoro, bandera, corazón, beso, siesta, cumpleaños, fútbol, pileta, pesas, supermercado|súper,
hospital, escuela, kiosco, carrito, bebé, abuela, novia, casamiento, selfie, tatuaje, pochoclo|pochoclos, palomitas,
pañuelo, sushi, café, vino, cerveza|birra, botella, vaso, cuchillo, sartén, tostadora, ventilador, aire acondicionado,
escoba, balde, tenis, raqueta, arco, medalla, trofeo, nieve, muñeco de nieve, árbol de navidad|arbolito, papá noel,
calabaza, esqueleto, momia, vampiro, zombie, ojo, nariz, oreja, boca, mano, pie, diente, cerebro, esqueleto, huella
`.split(",").map((w) => w.trim()).filter(Boolean).filter((w, i, a) => a.indexOf(w) === i);

export const display = (entry: string) => entry.split("|")[0];

export const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zñ0-9 ]/g, " ")
    .replace(/\b(el|la|los|las|un|una|unos|unas)\b/g, " ").replace(/\s+/g, " ").trim();

function lev(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

const plural = (a: string, b: string) => a === b + "s" || a === b + "es" || b === a + "s" || b === a + "es";

/** "ok" si acertó, "close" si le pifió por poco, "no" si no. */
export function check(guess: string, entry: string): "ok" | "close" | "no" {
  const g = norm(guess).replace(/ /g, "");
  if (!g) return "no";
  let best: "close" | "no" = "no";
  for (const alt of entry.split("|")) {
    const w = norm(alt).replace(/ /g, "");
    if (g === w || plural(g, w)) return "ok";
    const dist = lev(g, w);
    if (dist <= (w.length >= 7 ? 2 : 1) || (g.length >= 4 && w.includes(g)) || (w.length >= 4 && g.includes(w))) best = "close";
  }
  return best;
}
