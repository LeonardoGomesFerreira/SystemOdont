/**
 * Atualização do app (SÓ no desktop).
 *
 * Usa o atualizador do Tauri, que já está configurado no projeto: ele lê o
 * latest.json da última versão publicada no GitHub, confere a assinatura e
 * instala por cima — sem baixar outro .exe nem desinstalar nada.
 *
 * Fluxo:  procurar → "disponivel" → baixar (com progresso) → "pronto" → reiniciar
 */
import { create } from "zustand";
import { ehDesktop } from "@/utils/plataforma";

export type SituacaoAtualizacao = "parado" | "procurando" | "em-dia" | "disponivel" | "baixando" | "instalando" | "pronto" | "erro";

interface EstadoAtualizacao {
  situacao: SituacaoAtualizacao;
  versaoAtual: string;
  versaoNova: string;
  /** Texto da versão nova (o que mudou), quando publicado */
  notas: string;
  /** 0 a 1; null enquanto não sabe o tamanho */
  progresso: number | null;
  erro: string;
  /** Janela "Saiu versão nova" aberta */
  avisoAberto: boolean;
  /** Clicou em "Mais tarde": não insiste até abrir o app de novo */
  adiado: boolean;
  procurar: (manual?: boolean) => Promise<void>;
  baixar: () => Promise<void>;
  reiniciar: () => Promise<void>;
  adiar: () => void;
  fecharAviso: () => void;
}

// O objeto da atualização fica fora do estado (tem um recurso do Rust dentro)
type Atualizacao = Awaited<ReturnType<typeof import("@tauri-apps/plugin-updater").check>>;
let atualizacao: Atualizacao = null;

function mensagemDeErro(erro: unknown): string {
  const texto = String((erro as Error)?.message ?? erro ?? "");
  if (/network|connect|dns|timed? ?out|offline|request/i.test(texto)) return "Sem internet agora. Tente de novo quando conectar.";
  if (/signature/i.test(texto)) return "A assinatura da versão nova não confere. Por segurança, ela não foi instalada.";
  if (/404|not found|latest\.json/i.test(texto)) return "Não achei a versão publicada no GitHub.";
  return "Não consegui atualizar agora. Tente de novo mais tarde.";
}

export const useAtualizacao = create<EstadoAtualizacao>((set, get) => ({
  situacao: "parado",
  versaoAtual: "",
  versaoNova: "",
  notas: "",
  progresso: null,
  erro: "",
  avisoAberto: false,
  adiado: false,

  async procurar(manual = false) {
    if (!ehDesktop()) return;
    const { situacao } = get();
    if (situacao === "procurando" || situacao === "baixando" || situacao === "instalando" || situacao === "pronto") return;
    if (situacao === "disponivel") {
      if (manual) set({ avisoAberto: true });
      return;
    }
    set({ situacao: "procurando", erro: "" });
    try {
      const [{ check }, { getVersion }] = await Promise.all([import("@tauri-apps/plugin-updater"), import("@tauri-apps/api/app")]);
      const versaoAtual = await getVersion().catch(() => "");
      atualizacao = await check({ timeout: 20_000 });
      if (!atualizacao) {
        set({ situacao: "em-dia", versaoAtual });
        return;
      }
      set({
        situacao: "disponivel",
        versaoAtual,
        versaoNova: atualizacao.version,
        notas: (atualizacao.body ?? "").trim(),
        // Ao abrir o app, avisa uma vez (a não ser que tenha clicado "Mais tarde")
        avisoAberto: manual || !get().adiado,
      });
    } catch (erro) {
      console.warn("Atualização:", erro);
      // Procura automática que falhou (ex.: sem internet) não incomoda ninguém
      set({ situacao: manual ? "erro" : "parado", erro: manual ? mensagemDeErro(erro) : "" });
    }
  },

  async baixar() {
    if (!atualizacao || get().situacao === "baixando") return;
    set({ situacao: "baixando", progresso: null, avisoAberto: false, erro: "" });
    let total = 0;
    let baixado = 0;
    try {
      await atualizacao.download((evento) => {
        if (evento.event === "Started") {
          total = evento.data.contentLength ?? 0;
          set({ progresso: total ? 0 : null });
        } else if (evento.event === "Progress") {
          baixado += evento.data.chunkLength;
          if (total) set({ progresso: Math.min(1, baixado / total) });
        } else {
          set({ progresso: 1 });
        }
      });
      set({ situacao: "pronto", progresso: 1 });
    } catch (erro) {
      console.warn("Atualização (download):", erro);
      set({ situacao: "erro", erro: mensagemDeErro(erro), progresso: null });
    }
  },

  async reiniciar() {
    if (!atualizacao || get().situacao !== "pronto") return;
    set({ situacao: "instalando" });
    try {
      // No Windows, o instalador fecha o app e abre a versão nova sozinho
      await atualizacao.install();
      const { relaunch } = await import("@tauri-apps/plugin-process");
      await relaunch();
    } catch (erro) {
      console.warn("Atualização (instalar):", erro);
      set({ situacao: "erro", erro: mensagemDeErro(erro) });
    }
  },

  adiar() {
    set({ adiado: true, avisoAberto: false });
  },

  fecharAviso() {
    set({ avisoAberto: false });
  },
}));

/** Procura ao abrir o app e depois a cada 6 horas (só no desktop). */
let iniciado = false;
export function iniciarProcuraDeAtualizacoes() {
  if (iniciado || !ehDesktop()) return;
  iniciado = true;
  window.setTimeout(() => void useAtualizacao.getState().procurar(), 8_000);
  window.setInterval(() => void useAtualizacao.getState().procurar(), 6 * 60 * 60 * 1000);
}
