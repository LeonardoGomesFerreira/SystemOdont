import { ehDesktop } from "@/utils/plataforma";

/**
 * Só na versão web publicada: guarda no navegador a página "Sem conexão"
 * (public/offline.html), para ela aparecer no lugar do dinossauro do Chrome
 * quando alguém abrir o site sem internet. O sistema em si não fica guardado.
 */
export function registrarPaginaOffline(): void {
  if (!import.meta.env.PROD || ehDesktop() || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Sem a página offline o site funciona igual; não precisa avisar ninguém.
    });
  });
}
