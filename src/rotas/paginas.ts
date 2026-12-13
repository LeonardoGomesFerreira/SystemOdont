/**
 * As telas do sistema, baixadas sob demanda.
 *
 * - preCarregar("/agenda"): baixa a tela antes do clique (ao passar o mouse
 *   no menu), então ela abre na hora.
 * - preCarregarTodas(): logo depois de entrar, baixa as outras em segundo plano.
 * Cada tela é baixada uma vez só (o resultado fica guardado).
 */

type Modulo = Record<string, unknown>;

const IMPORTADORES = {
  "/": () => import("@/pages/painel/PainelPage"),
  "/pacientes": () => import("@/pages/pacientes/PacientesPage"),
  "/agenda": () => import("@/pages/agenda/AgendaPage"),
  "/servicos": () => import("@/pages/servicos/ServicosPage"),
  "/anamnese": () => import("@/pages/anamnese/AnamnesePage"),
  "/prontuario": () => import("@/pages/prontuario/ProntuarioPage"),
  "/odontograma": () => import("@/pages/prontuario/components/IrParaOdontograma"),
  "/calendario": () => import("@/pages/calendario/CalendarioPage"),
  "/chat": () => import("@/pages/chat/ChatPage"),
  "/orcamentos": () => import("@/pages/orcamentos/OrcamentosPage"),
  "/documentos": () => import("@/pages/documentos/DocumentosPage"),
  "/financeiro": () => import("@/pages/financeiro/FinanceiroPage"),
  "/configuracoes": () => import("@/pages/configuracoes/ConfiguracoesPage"),
} satisfies Record<string, () => Promise<Modulo>>;

export type RotaComTela = keyof typeof IMPORTADORES;

const baixadas = new Map<string, Promise<Modulo>>();

const CHAVE_RECARREGOU = "systemodont:recarregou-versao";

/**
 * Baixa a tela (uma vez só). Se o site foi atualizado com o sistema aberto,
 * os arquivos antigos somem do servidor: recarrega a página uma vez para
 * pegar a versão nova, em vez de mostrar erro.
 */
export function baixarTela<R extends RotaComTela>(rota: R): ReturnType<(typeof IMPORTADORES)[R]> {
  let promessa = baixadas.get(rota);
  if (!promessa) {
    promessa = (IMPORTADORES[rota] as () => Promise<Modulo>)()
      .then((modulo) => {
        try {
          sessionStorage.removeItem(CHAVE_RECARREGOU);
        } catch {
          /* segue */
        }
        return modulo;
      })
      .catch((erro: unknown) => {
        baixadas.delete(rota);
        let jaRecarregou = true;
        try {
          jaRecarregou = sessionStorage.getItem(CHAVE_RECARREGOU) === "1";
          sessionStorage.setItem(CHAVE_RECARREGOU, "1");
        } catch {
          /* segue */
        }
        if (!jaRecarregou) {
          window.location.reload();
          return new Promise<Modulo>(() => {});
        }
        throw erro;
      });
    baixadas.set(rota, promessa);
  }
  return promessa as ReturnType<(typeof IMPORTADORES)[R]>;
}

/** Baixa a tela de um endereço do menu antes do clique (ignora o que não for tela). */
export function preCarregar(endereco: string) {
  const rota = endereco.split("?")[0]!;
  if (rota in IMPORTADORES) void baixarTela(rota as RotaComTela).catch(() => undefined);
}

let comecou = false;

/** Depois de entrar no sistema, baixa todas as telas, uma por vez. */
export function preCarregarTodas() {
  if (comecou) return;
  comecou = true;
  const fila = Object.keys(IMPORTADORES) as RotaComTela[];
  const proxima = () => {
    const rota = fila.shift();
    if (!rota) return;
    baixarTela(rota)
      .catch(() => undefined)
      .finally(() => window.setTimeout(proxima, 60));
  };
  proxima();
}
