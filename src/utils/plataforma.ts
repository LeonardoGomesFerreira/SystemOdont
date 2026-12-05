/**
 * Onde o SystemOdont está rodando.
 * - desktop: app instalado (Tauri) — funciona offline e sincroniza depois
 * - web: navegador (systemodont.pages.dev) — precisa de internet
 */
export function ehDesktop(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export const ehWeb = (): boolean => !ehDesktop();
