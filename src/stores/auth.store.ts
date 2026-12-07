import { onAuthStateChanged, type User } from "firebase/auth";
import { doc, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { create } from "zustand";
import { auth, db } from "@/services/firebase/conexao";
import { prepararConsultorio, type Papel } from "@/services/consultorio.service";

/**
 * - verificando: esperando o Firebase dizer se tem login salvo
 * - preparando:  logado, descobrindo o consultório (ou movendo dados antigos)
 * - pronto:      pode usar o sistema
 * - sem-acesso:  a pessoa foi removida ou bloqueada do consultório
 * - offline:     primeira vez neste computador e sem internet
 * - erro:        algo inesperado (mostra "tentar de novo")
 */
export type SituacaoConsultorio = "verificando" | "preparando" | "pronto" | "sem-acesso" | "offline" | "erro";

export interface ConsultorioAtual {
  id: string;
  papel: Papel;
}

interface EstadoAuth {
  /** Usuário logado, ou null se ninguém entrou. */
  usuario: User | null;
  /** true até o Firebase responder se existe um login salvo. */
  verificando: boolean;
  /** Consultório de quem está logado (todas as telas leem e gravam nele). */
  consultorio: ConsultorioAtual | null;
  situacao: SituacaoConsultorio;
  /** "removido" ou "bloqueado", quando situacao = sem-acesso */
  motivoSemAcesso: "removido" | "bloqueado" | null;
  /** Progresso ao mover os dados antigos para o consultório */
  progresso: { feitas: number; total: number } | null;
  erro: string;
}

/**
 * Estado global do login e do consultório.
 * Qualquer tela lê assim: const papel = useAuthStore((s) => s.consultorio?.papel);
 */
export const useAuthStore = create<EstadoAuth>(() => ({
  usuario: null,
  verificando: true,
  consultorio: null,
  situacao: "verificando",
  motivoSemAcesso: null,
  progresso: null,
  erro: "",
}));

let pararDeOuvirMembro: Unsubscribe | null = null;
let tentativa = 0;

/** Fica de olho no próprio cadastro na equipe: papel trocado, bloqueio e remoção valem na hora. */
function acompanharMembro(usuario: User, consultorioId: string) {
  pararDeOuvirMembro?.();
  pararDeOuvirMembro = onSnapshot(
    doc(db, "consultorios", consultorioId, "membros", usuario.uid),
    (instantaneo) => {
      if (!instantaneo.exists()) {
        if (instantaneo.metadata.fromCache) return; // ainda não falou com o servidor
        useAuthStore.setState({ consultorio: null, situacao: "sem-acesso", motivoSemAcesso: "removido" });
        return;
      }
      const dados = instantaneo.data();
      if (dados.ativo === false) {
        useAuthStore.setState({ consultorio: null, situacao: "sem-acesso", motivoSemAcesso: "bloqueado" });
        return;
      }
      const papel: Papel = dados.papel === "dono" || dados.papel === "adm" ? dados.papel : "funcionario";
      const atual = useAuthStore.getState().consultorio;
      if (atual?.id !== consultorioId || atual.papel !== papel) {
        useAuthStore.setState({ consultorio: { id: consultorioId, papel }, situacao: "pronto", motivoSemAcesso: null });
      }
    },
    (erro) => {
      // Sem permissão para ler o próprio cadastro = removido da equipe
      if (erro.code === "permission-denied") {
        useAuthStore.setState({ consultorio: null, situacao: "sem-acesso", motivoSemAcesso: "removido" });
      }
    },
  );
}

/** Descobre o consultório de quem entrou (e move dados antigos na 1ª vez). */
export async function carregarConsultorio(): Promise<void> {
  const usuario = useAuthStore.getState().usuario;
  if (!usuario) return;
  const minhaTentativa = ++tentativa;
  useAuthStore.setState({ situacao: "preparando", progresso: null, erro: "" });
  try {
    const resultado = await prepararConsultorio(usuario, (feitas, total) => {
      if (minhaTentativa === tentativa) useAuthStore.setState({ progresso: { feitas, total } });
    });
    if (minhaTentativa !== tentativa) return; // saiu/trocou de conta no meio
    if (resultado.situacao === "sem-acesso") {
      useAuthStore.setState({ consultorio: null, situacao: "sem-acesso", motivoSemAcesso: resultado.motivo, progresso: null });
      return;
    }
    useAuthStore.setState({ consultorio: { id: resultado.id, papel: resultado.papel }, situacao: "pronto", motivoSemAcesso: null, progresso: null });
    acompanharMembro(usuario, resultado.id);
  } catch (erro) {
    if (minhaTentativa !== tentativa) return;
    const codigo = (erro as { code?: string })?.code ?? "";
    const semInternet = codigo === "unavailable" || !navigator.onLine;
    console.warn("Não consegui preparar o consultório:", erro);
    useAuthStore.setState({
      situacao: semInternet ? "offline" : "erro",
      erro: erro instanceof Error ? erro.message : String(erro),
      progresso: null,
    });
  }
}

// Sem internet na 1ª vez: quando a conexão voltar, tenta sozinho
window.addEventListener("online", () => {
  if (useAuthStore.getState().situacao === "offline") void carregarConsultorio();
});

/**
 * Começa a "escutar" o Firebase: toda vez que alguém entra ou sai,
 * o estado acima é atualizado e as telas reagem sozinhas.
 * Retorna uma Promise que resolve na PRIMEIRA resposta (login salvo ou não).
 */
export function iniciarObservadorDeLogin(): Promise<void> {
  return new Promise((resolver) => {
    onAuthStateChanged(auth, (usuario) => {
      pararDeOuvirMembro?.();
      pararDeOuvirMembro = null;
      tentativa += 1;
      useAuthStore.setState({
        usuario,
        verificando: false,
        consultorio: null,
        situacao: usuario ? "preparando" : "verificando",
        motivoSemAcesso: null,
        progresso: null,
        erro: "",
      });
      if (usuario) void carregarConsultorio();
      resolver();
    });
  });
}
