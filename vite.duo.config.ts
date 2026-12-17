import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Arma la página de prueba de dos celus en un solo archivo HTML.
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist-duo",
    emptyOutDir: true,
    cssCodeSplit: false,
    assetsInlineLimit: 1e9,
    modulePreload: false,
    rollupOptions: { input: "duo.html", output: { inlineDynamicImports: true } },
  },
});
