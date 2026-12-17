// Piezas chicas de la interfaz: logo, íconos y la inicial de cada jugador.
import type { Player } from "./game";

export function Logo() {
  return (
    <svg viewBox="0 0 40 40" className="logo" aria-hidden="true">
      <rect x="2" y="2" width="36" height="36" rx="10" fill="currentColor" />
      <path d="M10 26c4-9 7-12 9-9s-3 9 1 9 5-10 10-12" fill="none" stroke="var(--bg)" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const P = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const ICONS = {
  undo: <><path {...P} d="M9 14 4 9l5-5" /><path {...P} d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></>,
  trash: <><path {...P} d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></>,
  eraser: <><path {...P} d="m7 21-4-4a2 2 0 0 1 0-2.8L13.2 4a2 2 0 0 1 2.8 0l4 4a2 2 0 0 1 0 2.8L10 21H7ZM21 21H10M8.5 8.5l7 7" /></>,
  share: <><path {...P} d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" /></>,
  back: <><path {...P} d="M15 6l-6 6 6 6" /></>,
  swap: <><path {...P} d="M17 3l4 4-4 4M21 7H8a4 4 0 0 0-4 4M7 21l-4-4 4-4M3 17h13a4 4 0 0 0 4-4" /></>,
  pencil: <><path {...P} d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4ZM13.5 6.5l4 4" /></>,
  send: <><path {...P} d="M5 12h13M13 6l6 6-6 6" /></>,
} satisfies Record<string, React.ReactNode>;

export function Icon({ name, size = 20 }: { name: keyof typeof ICONS; size?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className="ico">{ICONS[name]}</svg>;
}

const TINTS = ["#2f62e0", "#d9472b", "#23874a", "#7b4bc4", "#d17a14", "#c93f78", "#17838a", "#8a5a2b"];
const tint = (id: string) => TINTS[[...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % TINTS.length];

/** Círculo con la inicial. Apagado si la persona se desconectó. */
export function Ava({ p, size = 32 }: { p: Pick<Player, "id" | "name" | "on">; size?: number }) {
  return (
    <i className={"ava" + (p.on ? "" : " off")} style={{ background: tint(p.id), width: size, height: size, fontSize: size * 0.44 }} aria-hidden="true">
      {(p.name.trim()[0] ?? "?").toUpperCase()}
    </i>
  );
}

/** El dibujito de la portada: un gato que se va dibujando solo, como en una partida. */
export function HeroSketch() {
  return (
    <svg viewBox="-40 40 380 256" className="sketch" aria-hidden="true">
      <g className="draw" fill="none" stroke="#1b1b1d" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
        <path pathLength={1} d="M82 150C80 102 118 82 150 82c34 0 70 20 68 68 0 46-28 64-68 64s-66-18-68-64Z" />
        <path pathLength={1} d="M96 112 90 52l42 36M204 112l8-60-42 36" />
        <path pathLength={1} d="M118 170 70 160M118 180l-50 6M182 170l48-10M182 180l50 6" />
      </g>
      <g className="draw d2" fill="none" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
        <path pathLength={1} stroke="#1b1b1d" d="M114 212c-22 40-12 74 36 76 48-2 58-36 36-76" />
        <path pathLength={1} stroke="#d17a14" d="M196 274c48 2 66-34 48-64" />
      </g>
      <g className="dots" fill="#1b1b1d">
        <circle cx="126" cy="142" r="7" /><circle cx="174" cy="142" r="7" />
        <path d="M143 166h14l-7 9Z" />
        <path d="M150 175c-2 11-12 13-19 7M150 175c2 11 12 13 19 7" fill="none" stroke="#1b1b1d" strokeWidth="6" strokeLinecap="round" />
      </g>
    </svg>
  );
}
