import { create } from "zustand";

/**
 * Tema da interface: claro, escuro ou "sistema" (segue o Windows/navegador
 * e muda sozinho quando a pessoa troca lá).
 *
 * O SystemOdont nasceu escuro: o tema claro é ligado pela classe "claro"
 * no <html>, que troca as cores em src/estilos/tema.css.
 */
export type Tema = "claro" | "escuro" | "sistema";

const CHAVE_TEMA = "systemodont-tema";
const consultaEscuro = window.matchMedia("(prefers-color-scheme: dark)");

function lerEscolhaSalva(): Tema {
  try {
    const salvo = localStorage.getItem(CHAVE_TEMA);
    return salvo === "claro" || salvo === "escuro" || salvo === "sistema" ? salvo : "escuro";
  } catch {
    // Janela anônima ou armazenamento bloqueado: fica no escuro de sempre
    return "escuro";
  }
}

function ficaEscuro(tema: Tema): boolean {
  return tema === "escuro" || (tema === "sistema" && consultaEscuro.matches);
}

/** Barra de título do Windows acompanha (no app desktop). */
async function avisarJanela(escuro: boolean) {
  try {
    const { isTauri } = await import("@tauri-apps/api/core");
    if (!isTauri()) return;
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().setTheme(escuro ? "dark" : "light");
  } catch {
    // Sem permissão para isso: só a barra de título não muda
  }
}

function aplicar(tema: Tema, animar = false) {
  const raiz = document.documentElement;
  const escuro = ficaEscuro(tema);
  // Troca suave das cores (só quando a pessoa clica, não ao abrir o app)
  if (animar) {
    raiz.classList.add("trocando-tema");
    window.setTimeout(() => raiz.classList.remove("trocando-tema"), 450);
  }
  raiz.classList.toggle("claro", !escuro);
  raiz.style.colorScheme = escuro ? "dark" : "light";
  void avisarJanela(escuro);
}

interface EstadoTema {
  /** O que a pessoa escolheu. */
  tema: Tema;
  /** O que está valendo agora na tela. */
  escuro: boolean;
}

export const useTema = create<EstadoTema>()(() => {
  const tema = lerEscolhaSalva();
  // Aplica antes da primeira pintura: a tela não pisca na cor errada
  aplicar(tema);
  return { tema, escuro: ficaEscuro(tema) };
});

/** Troca o tema e guarda a escolha neste computador. */
export function definirTema(tema: Tema) {
  try {
    localStorage.setItem(CHAVE_TEMA, tema);
  } catch {
    // Sem armazenamento a escolha vale só enquanto o app estiver aberto
  }
  aplicar(tema, true);
  useTema.setState({ tema, escuro: ficaEscuro(tema) });
}

/** Alterna claro ↔ escuro a partir do que está na tela agora. */
export function alternarTema() {
  definirTema(useTema.getState().escuro ? "claro" : "escuro");
}

// Com "sistema" escolhido, acompanha o Windows em tempo real
consultaEscuro.addEventListener("change", () => {
  const { tema } = useTema.getState();
  if (tema !== "sistema") return;
  aplicar(tema, true);
  useTema.setState({ escuro: ficaEscuro(tema) });
});
