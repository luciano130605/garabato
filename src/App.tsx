import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Board, ERASER, applyOps, type Op, type Stroke } from "./Board";
import { Host, LAPS, SECS, blanks, wordOf, type Action, type State } from "./game";
import { clearRoom, connectRoom, wake, type Net, type NetStatus } from "./net";
import { BOT_GUESSES, DEMO_DRAWINGS, DEMO_WORDS } from "./demo";
import { display } from "./words";
import { local, session } from "./store";
import { Ava, HeroSketch, Icon, Logo } from "./ui";

// --- Rutas: "/", "/j/CODIGO" (partida) y "/compu" (contra la compu) ---
function usePath() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const on = () => setPath(location.pathname);
    addEventListener("popstate", on);
    return () => removeEventListener("popstate", on);
  }, []);
  const go = useCallback((p: string, replace = false) => {
    if (replace) history.replaceState(null, "", p); else history.pushState(null, "", p);
    setPath(p);
    scrollTo(0, 0);
  }, []);
  return [path, go] as const;
}
export type Go = (p: string, replace?: boolean) => void;

const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => ALPHA[b % ALPHA.length]).join("");
const rid = () => Math.random().toString(36).slice(2, 10);

const nameStore = {
  get: () => local.getItem("gb:name") ?? "",
  set: (n: string) => local.setItem("gb:name", n.trim().slice(0, 20)),
};

// El celu de quien crea la partida guarda el estado, así puede recargar sin perderla.
type Snap = ReturnType<Host["snapshot"]>;
const loadSnap = (code: string): Snap | null => { try { return JSON.parse(local.getItem("gb:host:" + code) || "null"); } catch { return null; } };
export const saveSnap = (code: string, s: Snap) => { try { local.setItem("gb:host:" + code, JSON.stringify(s)); } catch { /* lleno */ } };

// Cada pestaña es un jugador. Si cerrás y volvés a abrir el link, recuperás tu lugar.
function claimId(code: string) {
  const sk = "gb:me:" + code;
  const own = session.getItem(sk);
  if (own) return own;
  const rec: Record<string, number> = JSON.parse(local.getItem("gb:ids:" + code) || "{}");
  const stale = Object.keys(rec).filter((id) => Date.now() - rec[id] > 4000);
  const host = loadSnap(code)?.s.host;
  const id = (host && stale.includes(host) ? host : stale[0]) || rid();
  session.setItem(sk, id);
  return id;
}
function keepId(code: string, id: string) {
  const k = "gb:ids:" + code;
  const rec: Record<string, number> = JSON.parse(local.getItem(k) || "{}");
  for (const x of Object.keys(rec)) if (Date.now() - rec[x] > 86_400_000) delete rec[x];
  rec[id] = Date.now();
  local.setItem(k, JSON.stringify(rec));
}

export function App() {
  const [path, go] = usePath();
  const [name, setName] = useState(nameStore.get());
  // Despierta el servidor mientras la persona pone su nombre o el código.
  useEffect(() => { if (path !== "/compu") wake(); }, []);
  const m = path.match(/^\/j\/([A-Za-z0-9]{6})$/);
  const inGame = !!m || path === "/compu";
  if (inGame && !name) return <NameStep onDone={(n) => { nameStore.set(n); setName(nameStore.get()); }} />;
  if (m) return <Room key={m[1]} code={m[1].toUpperCase()} demo={false} name={name} go={go} />;
  if (path === "/compu") return <Room key="compu" code="COMPU0" demo name={name} go={go} />;
  return <Home name={name} setName={(n) => { nameStore.set(n); setName(n); }} go={go} />;
}

// --- Inicio ---
function Home({ name, setName, go }: { name: string; setName: (n: string) => void; go: Go }) {
  const [n, setN] = useState(name);
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const ok = n.trim().length > 0;
  const need = () => { setErr("Poné tu nombre primero."); document.getElementById("name")?.focus(); };

  const create = () => {
    if (!ok) return need();
    setName(n);
    const c = newCode();
    const id = rid();
    session.setItem("gb:me:" + c, id);
    const h = new Host({ id, name: n.trim() });
    saveSnap(c, h.snapshot());
    go("/j/" + c);
  };
  const join = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ok) return need();
    const c = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(c)) return setErr("El código tiene 6 letras y números.");
    setName(n);
    go("/j/" + c);
  };

  return (
    <main className="home">
      <div className="brand"><Logo /> Garabato</div>

      <h1>Dibujá y adiviná<br />con quien quieras.</h1>

      <div className="hero">
        <HeroSketch />
        <div className="heroguess"><span className="blanks">_ _ _ _</span><span className="bubble">¿gato?</span></div>
      </div>

      <label className="field">
        <span>Tu nombre</span>
        <input id="name" value={n} onChange={(e) => { setN(e.target.value); setErr(""); }} maxLength={20} autoComplete="nickname" placeholder="Cómo te ven en la partida" />
      </label>

      <button className="primary" onClick={create}>Crear partida</button>

      <p className="or"><span>o unite con un código</span></p>
      <form className="join" onSubmit={join}>
        <input value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setErr(""); }} maxLength={6} placeholder="CÓDIGO" autoCapitalize="characters" autoComplete="off" spellCheck={false} aria-label="Código de la partida" />
        <button className="secondary">Unirme</button>
      </form>
      {err && <p className="err" role="alert">{err}</p>}

      <button className="textbtn" onClick={() => { if (!ok) return need(); setName(n); go("/compu"); }}>
        Jugar contra la compu
      </button>

      <ol className="how">
        <li><b>1</b><span>Uno crea la partida y le pasa el código o el link al otro.</span></li>
        <li><b>2</b><span>Por turnos, a uno le sale una palabra y la dibuja en el celu.</span></li>
        <li><b>3</b><span>El otro ve el dibujo en vivo y escribe qué es. Quien dibuja se lleva la mitad de los puntos.</span></li>
      </ol>
    </main>
  );
}

function NameStep({ onDone }: { onDone: (n: string) => void }) {
  const [n, setN] = useState("");
  return (
    <main className="home">
      <div className="brand"><Logo /> Garabato</div>
      <h1 className="small">¿Cómo te llamás?</h1>
      <p className="lead">Así te ven en la partida.</p>
      <form onSubmit={(e) => { e.preventDefault(); if (n.trim()) onDone(n); }}>
        <label className="field"><span>Tu nombre</span><input autoFocus value={n} onChange={(e) => setN(e.target.value)} maxLength={20} autoComplete="nickname" /></label>
        <button className="primary" disabled={!n.trim()}>Seguir</button>
      </form>
    </main>
  );
}

// --- Lógica de la partida, online o contra la compu ---
export function useGame(code: string, demo: boolean, name: string, forceMe?: string) {
  const me = useMemo(() => forceMe ?? (demo ? "me" : claimId(code)), [code, demo, forceMe]);
  const [st, setSt] = useState<State | null>(null);
  const [net, setNet] = useState<NetStatus>(demo ? "on" : "connecting");
  const [lastState, setLastState] = useState(0);
  const [tick, setTick] = useState(0);
  const bump = useCallback(() => setTick((t) => t + 1), []);
  const deadline = useRef(0);
  const revealAt = useRef(0);
  const strokes = useRef<Stroke[]>([]);
  const outbox = useRef<Op[]>([]);
  const keyRef = useRef("");
  const stRef = useRef<State | null>(null);
  const host = useRef<Host | null>(null);
  const netRef = useRef<Net | null>(null);

  const onState = useCallback((s: State) => {
    const prev = stRef.current;
    if (prev && prev.host === s.host && s.v < prev.v) return;
    stRef.current = s;
    setSt(s);
    setLastState(Date.now());
    const now = Date.now();
    if (s.turn) {
      const d = now + s.turn.left;
      if (Math.abs(d - deadline.current) > 800) deadline.current = d;
    }
    const r = now + s.revealLeft;
    if (Math.abs(r - revealAt.current) > 800) revealAt.current = r;
    const key = s.turn && (s.status === "draw" || s.status === "reveal") ? `${s.turn.n}.${s.turn.wv}` : "";
    if (key !== keyRef.current) {
      keyRef.current = key;
      const mine = key && s.turn!.drawer === me;
      const saved = mine && !demo ? session.getItem(`gb:strokes:${code}:${key}`) : null;
      strokes.current = saved ? JSON.parse(saved) : [];
      outbox.current = [];
      bump();
      if (key && !mine && !demo) netRef.current?.send({ t: "need", from: me, key });
    }
  }, [code, demo, me, bump]);

  // Online: conectar y, si soy quien creó la partida, hacer de árbitro.
  useEffect(() => {
    if (demo) return;
    let alive = true;
    keepId(code, me);
    const snap = loadSnap(code);
    const h = snap && snap.s.host === me ? new Host({ id: me, name }, snap) : null;
    host.current = h;
    if (h) {
      h.onChange = (s) => { onState(s); netRef.current?.send({ t: "st", from: me, s }, true); saveSnap(code, h.snapshot()); };
    }
    const onMsg = (m: any) => {
      if (!m || m.from === me) return;
      const cur = stRef.current;
      if (m.t === "st" && !host.current) onState(m.s);
      else if (m.t === "in") host.current?.handle(m.from, m.act);
      else if (m.t === "d" && m.key === keyRef.current && cur?.turn?.drawer === m.from) { applyOps(strokes.current, m.ops); bump(); }
      else if (m.t === "need" && m.key === keyRef.current && cur?.turn?.drawer === me) {
        // "all" ya lleva lo que estaba por salir: no se manda dos veces.
        outbox.current = [];
        netRef.current?.send({ t: "all", from: me, key: m.key, strokes: strokes.current });
      }
      else if (m.t === "all" && m.key === keyRef.current && cur?.turn?.drawer === m.from) { strokes.current = m.strokes; bump(); }
    };
    const onStatus = (s: NetStatus) => {
      setNet(s);
      if (s !== "on") return;
      if (host.current) host.current.beat();
      else {
        netRef.current?.send({ t: "in", from: me, act: { a: "hello", name } });
        if (keyRef.current) netRef.current?.send({ t: "need", from: me, key: keyRef.current });
      }
    };
    connectRoom(code, onMsg, onStatus).then((n) => {
      if (!alive) return n.close();
      netRef.current = n;
      if (h) h.beat(); else n.send({ t: "in", from: me, act: { a: "hello", name } });
    });
    const timers = [
      setInterval(() => keepId(code, me), 2000),
      setInterval(() => host.current?.tick(), 500),
      setInterval(() => {
        if (host.current) host.current.beat();
        else netRef.current?.send({ t: "in", from: me, act: { a: "hello", name } });
      }, 4000),
    ];
    return () => { alive = false; timers.forEach(clearInterval); netRef.current?.close(); netRef.current = null; };
  }, [code, demo, me, name, onState, bump]);

  // Contra la compu: todo pasa en este celu.
  useEffect(() => {
    if (!demo) return;
    const h = new Host({ id: me, name });
    host.current = h;
    h.s.secs = 60; h.s.laps = 2; h.first = "bot";
    const used = new Set<string>();
    h.pickFor = (d) => {
      if (d !== "bot") return undefined;
      if (used.size >= DEMO_WORDS.length) used.clear();
      const pool = DEMO_WORDS.filter((w) => !used.has(w));
      const w = pool[Math.floor(Math.random() * pool.length)] ?? DEMO_WORDS[0];
      used.add(w);
      return w;
    };
    h.onChange = onState;
    h.handle("bot", { a: "hello", name: "Compu" });
    const done = new Set<string>();
    let lastHello = 0;
    const id = setInterval(() => {
      const now = Date.now();
      if (now - lastHello > 3000) { lastHello = now; h.handle("bot", { a: "hello", name: "Compu" }); }
      h.tick();
      const s = h.s, t = s.turn;
      if (s.status !== "draw" || !t) return;
      const key = `${t.n}.${t.wv}`;
      const frac = Math.min(1, Math.max(0, 1 - (deadline.current - now) / (t.secs * 1000)));
      if (t.drawer === "bot") {
        // Dibuja de a poco, como si fuera a mano.
        const pic = DEMO_DRAWINGS[t.word] ?? [];
        const total = pic.reduce((a, x) => a + x.p.length / 2, 0);
        let budget = Math.floor((Math.min(1, frac / 0.4)) * total);
        const out: Stroke[] = [];
        for (let i = 0; i < pic.length && budget > 0; i++) {
          const n = Math.min(pic[i].p.length / 2, budget);
          budget -= n;
          out.push({ id: "b" + i, c: pic[i].c, w: pic[i].w, p: pic[i].p.slice(0, n * 2) });
        }
        if (out.reduce((a, x) => a + x.p.length, 0) !== strokes.current.reduce((a, x) => a + x.p.length, 0)) { strokes.current = out; bump(); }
      } else {
        // La compu no mira tu dibujo: tira dos respuestas y después acierta.
        const steps: [number, () => string][] = [
          [0.25, () => BOT_GUESSES[Math.floor(Math.random() * BOT_GUESSES.length)]],
          [0.45, () => BOT_GUESSES[Math.floor(Math.random() * BOT_GUESSES.length)]],
          [0.62, () => display(t.word)],
        ];
        steps.forEach(([at, text], i) => {
          if (frac >= at && !done.has(key + i)) { done.add(key + i); h.handle("bot", { a: "guess", text: text() }); }
        });
      }
    }, 120);
    return () => clearInterval(id);
  }, [demo, me, name, onState, bump]);

  // Lo que dibujo sale en tandas chiquitas.
  useEffect(() => {
    const id = setInterval(() => {
      if (!outbox.current.length) return;
      const ops = outbox.current; outbox.current = [];
      if (demo) return;
      netRef.current?.send({ t: "d", from: me, key: keyRef.current, ops });
      try { session.setItem(`gb:strokes:${code}:${keyRef.current}`, JSON.stringify(strokes.current)); } catch { /* lleno */ }
    }, 60);
    return () => clearInterval(id);
  }, [code, demo, me]);

  const act = useCallback((a: Action) => {
    if (host.current) host.current.handle(me, a);
    else netRef.current?.send({ t: "in", from: me, act: a });
  }, [me]);

  const leave = useCallback(() => {
    if (!demo && host.current) {
      clearRoom(code);
      local.removeItem("gb:host:" + code);
    }
  }, [code, demo]);

  return { me, st, net, lastState, tick, bump, deadline, revealAt, strokes, outbox, act, leave, isHost: !!host.current || demo };
}

function useNow(ms = 250) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(id); }, [ms]);
  return now;
}

// Que la pantalla no se apague en el medio de un dibujo.
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    const get = () => navigator.wakeLock.request("screen").then((l) => { lock = l; }).catch(() => {});
    get();
    const vis = () => document.visibilityState === "visible" && get();
    document.addEventListener("visibilitychange", vis);
    return () => { document.removeEventListener("visibilitychange", vis); lock?.release().catch(() => {}); };
  }, [on]);
}

// --- Pantalla de la partida ---
export function Room({ code, demo, name, go, me }: { code: string; demo: boolean; name: string; go: Go; me?: string }) {
  const g = useGame(code, demo, name, me);
  const now = useNow();
  const [since] = useState(Date.now());
  useWakeLock(!!g.st && g.st.status !== "lobby");

  const exit = () => { g.leave(); go("/"); };

  if (!g.st) {
    const lost = now - since > 9000;
    return (
      <main className="home center">
        <div className="brand"><Logo /> Garabato</div>
        {lost ? (
          <>
            <h2>No encontramos la partida {code}</h2>
            <p className="lead">Fijate el código. La partida existe mientras quien la creó la tenga abierta en su celu.</p>
            <button className="primary" onClick={() => go("/")}>Volver</button>
          </>
        ) : (
          <><div className="spin" /><p className="lead">{g.net === "off" ? "Sin conexión, reintentando…" : "Entrando a la partida…"}</p></>
        )}
      </main>
    );
  }

  const s = g.st;
  const hostName = s.players.find((p) => p.id === s.host)?.name ?? "quien la creó";
  const hostGone = !g.isHost && now - g.lastState > 9000;
  const banner = g.net === "off" ? "Sin conexión, reintentando…" : hostGone ? `Esperando a ${hostName}: tiene que tener la partida abierta` : "";

  return (
    <>
      {banner && <div className="banner">{banner}</div>}
      {s.status === "lobby" && <Lobby g={g} s={s} code={code} demo={demo} exit={exit} hostName={hostName} />}
      {(s.status === "draw" || s.status === "reveal") && <Play g={g} s={s} now={now} demo={demo} />}
      {s.status === "end" && <End g={g} s={s} exit={exit} demo={demo} />}
    </>
  );
}


type G = ReturnType<typeof useGame>;

function Lobby({ g, s, code, demo, exit, hostName }: { g: G; s: State; code: string; demo: boolean; exit: () => void; hostName: string }) {
  const [copied, setCopied] = useState(false);
  const link = `${location.origin}/j/${code}`;
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ title: "Garabato", text: `Entrá a mi partida de Garabato con el código ${code}`, url: link }); return; } catch { /* cancelado */ } }
    await navigator.clipboard?.writeText(link).catch(() => {});
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };
  const on = s.players.filter((p) => p.on).length;
  const turns = (demo ? 2 : Math.max(2, on)) * s.laps;

  return (
    <main className="page">
      <div className="top">
        <button className="back" onClick={exit} aria-label="Salir"><Icon name="back" /></button>
        <span className="toptitle">Sala de espera</span>
      </div>

      {demo ? (
        <section className="card">
          <h2>Vos contra la compu</h2>
          <p className="muted">Son 4 turnos de 60 segundos. Primero dibuja la compu y vos adivinás; después dibujás vos. La compu no mira tu dibujo: tira un par de respuestas y después acierta, para que veas cómo se suman los puntos.</p>
        </section>
      ) : (
        <section className="card codecard">
          <p className="label">Código de la partida</p>
          <div className="code" aria-label={"Código " + code.split("").join(" ")}>{code.split("").map((c, i) => <span key={i}>{c}</span>)}</div>
          <button className="secondary wide" onClick={share}><Icon name="share" size={18} />{copied ? "Link copiado" : "Compartir link"}</button>
        </section>
      )}

      <section className="card">
        <p className="label">Jugadores · {on}</p>
        <ul className="people">
          {s.players.map((p) => (
            <li key={p.id}>
              <Ava p={p} size={36} />
              <span className="pname">{p.name}</span>
              {p.id === g.me && <em>vos</em>}
              {p.id === s.host && !demo && <em>creó la partida</em>}
            </li>
          ))}
          {!demo && on < 2 && <li className="waiting"><i className="ava ghost" /><span>Esperando a que entre alguien…</span></li>}
        </ul>
      </section>

      {g.isHost ? (
        <>
          {!demo && (
            <section className="card">
              <p className="label">Tiempo para adivinar</p>
              <div className="seg">{SECS.map((x) => <button key={x} aria-pressed={s.secs === x} onClick={() => g.act({ a: "settings", secs: x })}>{x} s</button>)}</div>
              <p className="label gap">Vueltas</p>
              <div className="seg">{LAPS.map((x) => <button key={x} aria-pressed={s.laps === x} onClick={() => g.act({ a: "settings", laps: x })}>{x}</button>)}</div>
              <p className="hint">En cada vuelta dibujan todos una vez: {turns} turnos en total.</p>
            </section>
          )}
          <div className="dock"><button className="primary" disabled={on < 2} onClick={() => g.act({ a: "start" })}>Empezar</button></div>
        </>
      ) : (
        <p className="muted center-text">Esperando que {hostName} empiece. Van a ser {s.laps} {s.laps === 1 ? "vuelta" : "vueltas"} de {s.secs} segundos.</p>
      )}
    </main>
  );
}

const COLORS = ["#1b1b1d", "#8a8f98", "#d9472b", "#f08a24", "#f2c832", "#2f9a4a", "#2f62e0", "#7b4bc4", "#e86f9a", "#8a5a2b"];
const SIZES = [6, 14, 30];

function Play({ g, s, now }: { g: G; s: State; now: number; demo: boolean }) {
  const t = s.turn!;
  const drawing = s.status === "draw";
  const iDraw = t.drawer === g.me;
  const drawer = s.players.find((p) => p.id === t.drawer)?.name ?? "";
  const left = Math.max(0, Math.ceil((g.deadline.current - now) / 1000));
  const mine = t.guessed.find((x) => x.id === g.me);
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(1);
  const [eraser, setEraser] = useState(false);
  const [guess, setGuess] = useState("");
  const feedRef = useRef<HTMLUListElement>(null);

  useEffect(() => { setEraser(false); }, [t.n]);
  useEffect(() => { feedRef.current?.scrollTo(0, feedRef.current.scrollHeight); }, [s.feed.length]);
  useEffect(() => { if (mine) navigator.vibrate?.(60); }, [!!mine]);

  const feed = s.feed.filter((f) => f.kind !== "close" || f.to === g.me).slice(-12);
  const undo = () => { if (!g.strokes.current.length) return; g.strokes.current.pop(); g.outbox.current.push(["u"]); g.bump(); };
  const clear = () => { g.strokes.current.length = 0; g.outbox.current.push(["x"]); g.bump(); };
  const send = (e: React.FormEvent) => { e.preventDefault(); if (!guess.trim()) return; g.act({ a: "guess", text: guess }); setGuess(""); };

  const pct = drawing ? Math.max(0, Math.min(100, ((g.deadline.current - now) / (t.secs * 1000)) * 100)) : 0;
  const low = drawing && left <= 10;
  const nextIn = Math.max(0, Math.ceil((g.revealAt.current - now) / 1000));
  const letters = display(t.word).replace(/ /g, "").length;

  return (
    <main className={"play" + (iDraw && drawing ? " drawing" : "")}>
      <Scores s={s} me={g.me} drawer={t.drawer} />

      <header className="hud">
        <div className="hudrow">
          <span className="turn">Turno {t.n} de {s.total}</span>
          <span className={"clock" + (low ? " low" : "")} aria-label={drawing ? `${left} segundos` : undefined}>{drawing ? left : "—"}</span>
        </div>
        <div className="word" aria-live="polite">
          {iDraw || !drawing ? <strong>{wordOf(t)}</strong> : <><span className="blanks">{blanks(t)}</span><small className="count">{letters} letras</small></>}
        </div>
        <div className="sub">{drawing ? (iDraw ? "Dibujá esto. No vale escribir letras." : `Dibuja ${drawer}`) : "Fin del turno"}</div>
        <div className={"timer" + (low ? " low" : "")}><i style={{ width: pct + "%" }} /></div>
      </header>

      <div className="sheet">
        <Board strokes={g.strokes} tick={g.tick} editable={iDraw && drawing} color={eraser ? ERASER : color} size={eraser ? 40 : SIZES[size]} outbox={g.outbox} />
        {!drawing && (
          <div className="reveal">
            <p>Era</p>
            <strong>{wordOf(t)}</strong>
            {t.guessed.length ? (
              <ul>{t.guessed.map((x) => <li key={x.id}>{s.players.find((p) => p.id === x.id)?.name} +{x.pts}</li>)}</ul>
            ) : <p className="nobody">Nadie la adivinó</p>}
            <p className="next">{t.n >= s.total ? "Resultados" : "Sigue"} en {nextIn}</p>
          </div>
        )}
      </div>

      {iDraw && drawing ? (
        <div className="tools">
          <div className="colors" role="group" aria-label="Colores">
            {COLORS.map((c) => (
              <button key={c} className="sw" style={{ background: c }} aria-label={"Color " + c} aria-pressed={!eraser && color === c} onClick={() => { setColor(c); setEraser(false); }} />
            ))}
          </div>
          <div className="row">
            <div className="group" role="group" aria-label="Grosor">
              {SIZES.map((w, i) => (
                <button key={w} className="tool" aria-pressed={!eraser && size === i} aria-label={["Fino", "Medio", "Grueso"][i]} onClick={() => { setSize(i); setEraser(false); }}>
                  <i className="dot" style={{ width: 4 + i * 6, height: 4 + i * 6, background: eraser ? undefined : color }} />
                </button>
              ))}
            </div>
            <div className="group">
              <button className="tool" aria-pressed={eraser} aria-label="Goma" onClick={() => setEraser(!eraser)}><Icon name="eraser" /></button>
              <button className="tool" aria-label="Deshacer" onClick={undo}><Icon name="undo" /></button>
              <button className="tool" aria-label="Borrar todo" onClick={clear}><Icon name="trash" /></button>
            </div>
          </div>
          {t.skips < 2 && !t.guessed.length && (
            <button className="textbtn small swap" onClick={() => { clear(); g.act({ a: "skip" }); }}><Icon name="swap" size={16} />Otra palabra ({2 - t.skips})</button>
          )}
        </div>
      ) : null}

      <ul className="feed" ref={feedRef} aria-live="polite">
        {feed.map((f) => (
          <li key={f.k} className={f.kind}>
            {f.kind === "guess" && <><b>{f.name}:</b> {f.text}</>}
            {f.kind === "ok" && <><b>{f.name}</b> {f.text}</>}
            {(f.kind === "sys" || f.kind === "close") && f.text}
          </li>
        ))}
      </ul>

      {!iDraw && drawing && (
        mine ? <p className="got">¡La adivinaste! +{mine.pts}</p> : (
          <form className="guess" onSubmit={send}>
            <input value={guess} onChange={(e) => setGuess(e.target.value)} placeholder="Escribí qué es" maxLength={40} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="send" aria-label="Tu respuesta" />
            <button className="primary" aria-label="Enviar"><Icon name="send" /></button>
          </form>
        )
      )}
    </main>
  );
}

function Scores({ s, me, drawer }: { s: State; me: string; drawer?: string }) {
  const list = [...s.players].sort((a, b) => b.score - a.score);
  return (
    <ul className="scores" aria-label="Puntos">
      {list.map((p) => (
        <li key={p.id} className={p.id === me ? "me" : ""}>
          <Ava p={p} size={24} />
          <span className="pname">{p.name}{p.id === me ? " (vos)" : ""}</span>
          {p.id === drawer && <span className="pen" aria-label="dibuja"><Icon name="pencil" size={14} /></span>}
          <b>{p.score}</b>
        </li>
      ))}
    </ul>
  );
}

function End({ g, s, exit, demo }: { g: G; s: State; exit: () => void; demo: boolean }) {
  const list = [...s.players].sort((a, b) => b.score - a.score);
  const tie = list.length > 1 && list[0].score === list[1].score;
  return (
    <main className="page">
      <section className="card endcard">
        <div className="winner">
          {tie ? list.filter((p) => p.score === list[0].score).map((p) => <Ava key={p.id} p={p} size={64} />) : <Ava p={list[0]} size={64} />}
        </div>
        <p className="label center-text">Terminó la partida</p>
        <h2>{tie ? "¡Empate!" : `Ganó ${list[0].name}`}</h2>
        <ol className="rank">
          {list.map((p, i) => <li key={p.id}><span>{i + 1}</span><Ava p={p} size={28} /><span className="pname">{p.name}</span>{p.id === g.me && <em> (vos)</em>}<b>{p.score}</b></li>)}
        </ol>
      </section>
      {g.isHost && <button className="primary" onClick={() => g.act({ a: "again" })}>Otra partida</button>}
      {!g.isHost && <p className="muted center-text">Si quieren otra, la arranca quien creó la partida.</p>}
      <button className="secondary wide" onClick={exit}>{demo ? "Volver al inicio" : "Salir"}</button>
    </main>
  );
}
