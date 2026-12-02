import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Tauri expects a fixed port and no clearing of its output.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  worker: { format: "es" },
  optimizeDeps: { exclude: ["@basthon/xcas-wasm"] },
  build: { target: "es2022", chunkSizeWarningLimit: 4000 },
});
