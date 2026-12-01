import { invoke, isTauri } from "@tauri-apps/api/core";
import { apenasNumeros } from "@/utils/brasil";

/**
 * Abre um link fora do sistema (WhatsApp, e-mail, telefone, site).
 * - Desktop: abre no programa padrão do computador (navegador, e-mail...).
 * - Web: abre numa aba nova.
 */
export async function abrirLink(url: string): Promise<void> {
  if (isTauri()) {
    await invoke("plugin:opener|open_url", { url });
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

/** Link do WhatsApp para um telefone brasileiro, com mensagem opcional. */
export function linkWhatsApp(telefone: string, mensagem = ""): string {
  const numero = apenasNumeros(telefone);
  const comPais = numero.startsWith("55") && numero.length > 11 ? numero : `55${numero}`;
  return `https://wa.me/${comPais}${mensagem ? `?text=${encodeURIComponent(mensagem)}` : ""}`;
}
