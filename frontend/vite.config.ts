import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const devPort = 5173;

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "animetok-dev-cache",
      apply: "serve",
      config({ cacheDir, server }) {
        if (cacheDir) return;
        return { cacheDir: `node_modules/.vite-${server?.port ?? devPort}` };
      },
    },
  ],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  // En local, /api va al backend (mismo origen que en Netlify: la cookie de sesión funciona igual)
  server: { port: devPort, proxy: { "/api": "http://localhost:4000" } },
  preview: { port: 4173 },
});
