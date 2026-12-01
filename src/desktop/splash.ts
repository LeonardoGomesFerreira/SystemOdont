import { invoke, isTauri } from "@tauri-apps/api/core";

/**
 * Avisa o Rust que o sistema terminou de carregar.
 * O Rust repassa para a splash, que completa os 100%,
 * mostra a janela principal e sai com animação.
 *
 * Na versão web não existe splash, então a função não faz nada.
 */
export async function avisarSistemaPronto(): Promise<void> {
  if (!isTauri()) return;
  await invoke("sistema_pronto");
}