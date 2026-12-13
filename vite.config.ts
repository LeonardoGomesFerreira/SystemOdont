import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig({
  build: {
    // Bibliotecas grandes em arquivos próprios: o navegador guarda e não baixa de novo a cada versão
    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "firebase", test: /node_modules[\\/](firebase|@firebase)[\\/]/, priority: 30 },
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/, priority: 20 },
            { name: "interface", test: /node_modules[\\/](motion|framer-motion|motion-dom|motion-utils|radix-ui|@radix-ui|lucide-react|sonner)[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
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