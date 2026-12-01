import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],

  resolve: {
    alias: {
      // "@/..." aponta para a pasta src: import { auth } from "@/services/firebase"
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },

  // Configurações do Tauri:
  // 1. não limpa o terminal, para não esconder os erros do Rust
  clearScreen: false,
  // 2. o Tauri espera o Vite sempre na porta 1420
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    watch: {
      // 3. o Vite não precisa vigiar a pasta do Rust
      ignored: ["**/src-tauri/**"],
    },
  },
});