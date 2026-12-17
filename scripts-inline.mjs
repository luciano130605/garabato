// Mete el JS y el CSS adentro del HTML, para tener la prueba en un solo archivo.
import { readFileSync, writeFileSync } from "node:fs";
const dir = "dist-duo";
let html = readFileSync(`${dir}/duo.html`, "utf8");
html = html.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, href) => `<style>${readFileSync(dir + href, "utf8")}</style>`);
html = html.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g, () => "");
const js = [...readFileSync(`${dir}/duo.html`, "utf8").matchAll(/<script type="module"[^>]*src="([^"]+)"/g)].map((m) => readFileSync(dir + m[1], "utf8")).join("\n");
html = html.replace("</body>", () => `<script type="module">${js.replace(/<\/script/gi, "<\\/script")}</script>\n</body>`);
writeFileSync(`${dir}/garabato-prueba.html`, html);
console.log("ok", (html.length / 1024).toFixed(0) + " KB");
