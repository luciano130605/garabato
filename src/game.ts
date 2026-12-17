import { WORDS, check, display } from "./words";

export type Player = { id: string; name: string; score: number; on: boolean };
export type Feed = { k: number; who: string; name: string; text: string; kind: "guess" | "ok" | "close" | "sys"; to?: string };
export type Turn = {
  n: number;          // número de turno, desde 1
  wv: number;         // versión de la palabra (sube al cambiarla)
  drawer: string;
  word: string;       // entrada completa, con alternativas
  secs: number;
  left: number;       // ms que quedan al mandar el estado
  guessed: { id: string; pts: number }[];
  skips: number;
};
export type State = {
  v: number;
  host: string;
  status: "lobby" | "draw" | "reveal" | "end";
  secs: number;
  laps: number;
  players: Player[];
  order: string[];
  total: number;
  turn: Turn | null;
  revealLeft: number;
  feed: Feed[];
};
export type Action =
  | { a: "hello"; name: string }
  | { a: "guess"; text: string }
  | { a: "skip" }
  | { a: "settings"; secs?: number; laps?: number }
  | { a: "start" }
  | { a: "again" };

export const SECS = [60, 90, 120];
export const LAPS = [1, 2, 3];
const REVEAL_MS = 5000;
const OFFLINE_MS = 15000;

export const wordOf = (t: Turn) => display(t.word);
export const blanks = (t: Turn) => display(t.word).split("").map((c) => (c === " " ? "  " : "_")).join(" ");

/** La partida la maneja el celu de quien la creó. Este objeto es ese "árbitro". */
export class Host {
  s: State;
  private ends = 0;          // Date.now() en que termina el turno
  private revealEnds = 0;
  private seen = new Map<string, number>();
  private used = new Set<string>();
  private k = 0;
  onChange: (s: State) => void = () => {};
  /** Para el modo de prueba: qué palabra le toca a cada uno y quién arranca. */
  pickFor?: (drawer: string) => string | undefined;
  first?: string;

  constructor(me: { id: string; name: string }, saved?: { s: State; ends: number; revealEnds: number }) {
    this.s = saved?.s ?? {
      v: 0, host: me.id, status: "lobby", secs: 90, laps: 2,
      players: [{ id: me.id, name: me.name, score: 0, on: true }],
      order: [], total: 0, turn: null, revealLeft: 0, feed: [],
    };
    if (saved) {
      this.ends = saved.ends; this.revealEnds = saved.revealEnds;
      this.k = Math.max(0, ...this.s.feed.map((f) => f.k));
    }
    for (const p of this.s.players) this.seen.set(p.id, Date.now());
  }

  snapshot() { return { s: this.s, ends: this.ends, revealEnds: this.revealEnds }; }

  private push(f: Omit<Feed, "k">) {
    this.s.feed = [...this.s.feed, { ...f, k: ++this.k }].slice(-40);
  }

  private emit() {
    const now = Date.now();
    this.s.v++;
    if (this.s.turn) this.s.turn.left = Math.max(0, this.ends - now);
    this.s.revealLeft = Math.max(0, this.revealEnds - now);
    this.onChange(structuredClone(this.s));
  }

  /** Para el latido: manda el estado aunque no haya cambios, así los relojes no se corren. */
  beat() { this.emit(); }

  private pick() {
    let pool = WORDS.filter((w) => !this.used.has(w));
    if (!pool.length) { this.used.clear(); pool = WORDS; }
    const w = pool[Math.floor(Math.random() * pool.length)];
    this.used.add(w);
    return w;
  }

  private name(id: string) { return this.s.players.find((p) => p.id === id)?.name ?? "Alguien"; }

  handle(from: string, act: Action) {
    const s = this.s;
    this.seen.set(from, Date.now());
    const me = s.players.find((p) => p.id === from);
    if (act.a === "hello") {
      const name = (act.name || "Jugador").slice(0, 20);
      if (me) { const was = me.on; me.name = name; me.on = true; if (!was) this.emit(); return; }
      if (s.players.length >= 8) return;
      s.players.push({ id: from, name, score: 0, on: true });
      this.push({ who: "", name: "", text: `${name} entró`, kind: "sys" });
      return this.emit();
    }
    if (!me) return;
    if (from === s.host && act.a === "settings" && s.status === "lobby") {
      if (act.secs && SECS.includes(act.secs)) s.secs = act.secs;
      if (act.laps && LAPS.includes(act.laps)) s.laps = act.laps;
      return this.emit();
    }
    if (from === s.host && act.a === "start" && s.status === "lobby") {
      const on = s.players.filter((p) => p.on);
      if (on.length < 2) return;
      s.order = on.map((p) => p.id);
      const f = this.first ? s.order.indexOf(this.first) : -1;
      if (f > 0) s.order = [...s.order.slice(f), ...s.order.slice(0, f)];
      s.total = s.order.length * s.laps;
      for (const p of s.players) p.score = 0;
      s.feed = [];
      return this.nextTurn(0);
    }
    if (from === s.host && act.a === "again" && s.status === "end") {
      s.status = "lobby"; s.turn = null; s.feed = [];
      for (const p of s.players) p.score = 0;
      return this.emit();
    }
    const t = s.turn;
    if (!t || s.status !== "draw") return;
    if (act.a === "skip" && from === t.drawer && t.skips < 2 && !t.guessed.length) {
      t.word = this.pickFor?.(from) ?? this.pick(); t.wv++; t.skips++;
      return this.emit();
    }
    if (act.a === "guess" && from !== t.drawer && !t.guessed.some((g) => g.id === from)) {
      const text = act.text.trim().slice(0, 40);
      if (!text) return;
      const r = check(text, t.word);
      if (r === "ok") {
        const left = Math.max(0, this.ends - Date.now());
        const pts = 30 + Math.round(70 * (left / (t.secs * 1000)));
        t.guessed.push({ id: from, pts });
        me.score += pts;
        const dr = s.players.find((p) => p.id === t.drawer);
        if (dr) dr.score += Math.round(pts / 2);
        this.push({ who: from, name: me.name, text: "¡adivinó!", kind: "ok" });
        const pending = s.players.filter((p) => p.on && p.id !== t.drawer && !t.guessed.some((g) => g.id === p.id));
        if (!pending.length) return this.endTurn();
        return this.emit();
      }
      this.push({ who: from, name: me.name, text, kind: "guess" });
      if (r === "close") this.push({ who: from, name: "", text: `“${text}” está cerca`, kind: "close", to: from });
      return this.emit();
    }
  }

  private nextTurn(n: number) {
    const s = this.s;
    if (n >= s.total) { s.status = "end"; s.turn = null; return this.emit(); }
    // Si quien le toca no está, pasa al siguiente que sí esté.
    let drawer = s.order[n % s.order.length];
    for (let i = 0; i < s.order.length && !s.players.find((p) => p.id === drawer)?.on; i++)
      drawer = s.order[(n + i + 1) % s.order.length];
    s.status = "draw";
    s.turn = { n: n + 1, wv: 1, drawer, word: this.pickFor?.(drawer) ?? this.pick(), secs: s.secs, left: s.secs * 1000, guessed: [], skips: 0 };
    this.ends = Date.now() + s.secs * 1000;
    this.push({ who: "", name: "", text: `Dibuja ${this.name(drawer)}`, kind: "sys" });
    this.emit();
  }

  private endTurn() {
    const t = this.s.turn!;
    this.s.status = "reveal";
    this.revealEnds = Date.now() + REVEAL_MS;
    this.push({ who: "", name: "", text: `Era “${wordOf(t)}”`, kind: "sys" });
    this.emit();
  }

  /** Corre cada medio segundo en el celu del anfitrión. */
  tick() {
    const s = this.s, now = Date.now();
    let changed = false;
    for (const p of s.players) {
      if (p.id === s.host) continue;
      const on = now - (this.seen.get(p.id) ?? 0) < OFFLINE_MS;
      if (p.on !== on) { p.on = on; changed = true; }
    }
    if (s.status === "draw" && s.turn) {
      const dr = s.players.find((p) => p.id === s.turn!.drawer);
      if (now >= this.ends || !dr?.on) return this.endTurn();
    }
    if (s.status === "reveal" && now >= this.revealEnds) return this.nextTurn(s.turn!.n);
    if (changed) this.emit();
  }
}
