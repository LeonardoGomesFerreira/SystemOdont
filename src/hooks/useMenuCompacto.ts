import { useSyncExternalStore } from "react";

/**
 * true quando a janela é baixa (navegador com barras, notebook pequeno).
 * O menu e o cabeçalho ficam mais "baixinhos" para tudo caber sem rolagem.
 */
const CONSULTA = window.matchMedia("(max-height: 820px)");

function assinar(aoMudar: () => void) {
  CONSULTA.addEventListener("change", aoMudar);
  return () => CONSULTA.removeEventListener("change", aoMudar);
}

export function useMenuCompacto(): boolean {
  return useSyncExternalStore(assinar, () => CONSULTA.matches);
}
