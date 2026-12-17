import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { App } from "./App";
import { setTransport } from "./net";
import { localConnect } from "./localbus";

// La app tal cual, en un solo archivo. Acá no hay internet para jugar online: se prueba contra la compu.
setTransport(localConnect(60));
try { if (!/^\/(j\/|compu)/.test(location.pathname)) history.replaceState(null, "", "/"); } catch { /* sin historial */ }

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
