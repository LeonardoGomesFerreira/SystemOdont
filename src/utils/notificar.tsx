/**
 * NOTIFICAÇÕES DO SYSTEMODONT — use SEMPRE estas funções (nunca o toast() direto).
 * Assim todas as telas, inclusive as novas, ficam com o mesmo visual.
 *
 *   notificar.sucesso("Paciente cadastrado", { descricao: "Ana Beatriz Lima" });
 *   notificar.info("Ficha aberta para revisar", { descricao: "..." });
 *   notificar.aviso("Faltou preencher alguns campos");
 *   notificar.erro("Não consegui abrir o WhatsApp");
 *   notificar.falha(erro, "Não consegui salvar o paciente");   // erro do Firebase → mensagem amigável
 *   notificar.desfazer({ titulo: "Paciente excluído", descricao: "Ana", aoDesfazer: () => restaurar(lista) });
 *
 * Todas têm: ícone colorido, título + descrição, X para fechar e a barrinha
 * de tempo embaixo (pausa com o mouse em cima). Ctrl+Z desfaz a última
 * notificação que ofereceu "Desfazer".
 */
import { useEffect, useRef, type ReactNode } from "react";
import { motion } from "motion/react";
import { Check, CircleAlert, CircleCheck, Info, Trash2, TriangleAlert, Undo2, X, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { mensagemDeErro } from "@/services/firebase/erros";
import { cn } from "@/utils/classes";

export type TomNotificacao = "perigo" | "aviso" | "sucesso" | "ouro" | "ciano";

const TONS: Record<TomNotificacao, { icone: string; barra: string; brilho: string; borda: string }> = {
  perigo: { icone: "border-perigo/30 bg-perigo/12 text-perigo", barra: "bg-perigo", brilho: "from-perigo/10", borda: "border-perigo/30!" },
  aviso: { icone: "border-aviso/30 bg-aviso/12 text-aviso", barra: "bg-aviso", brilho: "from-aviso/10", borda: "" },
  sucesso: { icone: "border-sucesso/30 bg-sucesso/12 text-sucesso", barra: "bg-sucesso", brilho: "from-sucesso/10", borda: "" },
  ouro: { icone: "border-ouro/30 bg-ouro/12 text-ouro", barra: "bg-ouro", brilho: "from-ouro/10", borda: "" },
  ciano: { icone: "border-ciano/30 bg-ciano/12 text-ciano", barra: "bg-ciano", brilho: "from-ciano/10", borda: "" },
};

const novoId = (prefixo: string) => `${prefixo}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

/* ------------------------------------------------------------------ */
/* Avisos simples: sucesso, info, aviso, erro                          */
/* ------------------------------------------------------------------ */

export interface OpcoesAviso {
  /** Linha de baixo (nome, detalhe, o que fazer...). */
  descricao?: string;
  /** Tempo na tela (ms). Padrão: sucesso 4 s · info 5 s · aviso 6 s · erro 8 s. */
  duracao?: number;
  /** Troca o ícone padrão do tipo. */
  icone?: LucideIcon;
  /** Botão opcional (ex.: "Ver", "Tentar de novo"). */
  acao?: { rotulo: string; aoClicar: () => void };
  /** Use o mesmo id para atualizar uma notificação que já está aberta. */
  id?: string;
}

type TipoAviso = "sucesso" | "info" | "aviso" | "erro";

const PADRAO: Record<TipoAviso, { tom: TomNotificacao; icone: LucideIcon; duracao: number }> = {
  sucesso: { tom: "sucesso", icone: CircleCheck, duracao: 4000 },
  info: { tom: "ciano", icone: Info, duracao: 5000 },
  aviso: { tom: "aviso", icone: TriangleAlert, duracao: 6000 },
  erro: { tom: "perigo", icone: CircleAlert, duracao: 8000 },
};

function avisar(tipo: TipoAviso, titulo: string, { descricao, duracao, icone, acao, id }: OpcoesAviso = {}) {
  const padrao = PADRAO[tipo];
  const estilo = TONS[padrao.tom];
  const Icone = icone ?? padrao.icone;
  const tempo = duracao ?? padrao.duracao;
  const idFinal = id ?? novoId(tipo);

  toast.custom(
    (idDoToast) => (
      <CartaoBase brilho={estilo.brilho} rodape={<BarraTempo duracao={tempo} cor={estilo.barra} />}>
        <motion.span
          initial={{ scale: 0.6, rotate: tipo === "erro" ? 0 : -30 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 380, damping: 18 }}
          className={cn("grid size-10 shrink-0 place-items-center rounded-xl border", estilo.icone)}
        >
          <Icone className="size-4.5" />
        </motion.span>

        <div className="min-w-0 flex-1" role={tipo === "erro" ? "alert" : "status"}>
          <p className="text-[13.5px] leading-snug font-semibold">{titulo}</p>
          {descricao && <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-texto-suave">{descricao}</p>}
        </div>

        {acao && (
          <button
            type="button"
            onClick={() => {
              acao.aoClicar();
              toast.dismiss(idDoToast);
            }}
            className="inline-flex h-9 shrink-0 items-center rounded-xl border border-ouro/35 bg-ouro/10 px-3 text-[12.5px] font-bold text-ouro transition hover:bg-ouro hover:text-fundo active:scale-95"
          >
            {acao.rotulo}
          </button>
        )}

        <BotaoFechar aoClicar={() => toast.dismiss(idDoToast)} />
      </CartaoBase>
    ),
    { id: idFinal, duration: tempo, className: cn("pr-2.5!", estilo.borda) },
  );
  return idFinal;
}

/* ------------------------------------------------------------------ */
/* Desfazer                                                            */
/* ------------------------------------------------------------------ */

export interface OpcoesDesfazer {
  titulo: string;
  /** Linha de baixo (nome, detalhe...). */
  descricao?: string;
  icone?: LucideIcon;
  tom?: TomNotificacao;
  /** Quanto tempo dá para desfazer (ms). */
  duracao?: number;
  aoDesfazer: () => void | Promise<unknown>;
  /** Texto depois de desfazer. */
  textoDesfeito?: string;
}

/** As notificações com "Desfazer" abertas agora (a última é a do Ctrl+Z). */
const abertas: { id: string; desfazer: () => void }[] = [];

function remover(id: string) {
  const indice = abertas.findIndex((item) => item.id === id);
  if (indice >= 0) abertas.splice(indice, 1);
}

/** Desfaz a notificação mais recente (Ctrl+Z). Devolve false se não havia nenhuma. */
export function desfazerUltima(): boolean {
  const ultima = abertas.at(-1);
  if (!ultima) return false;
  ultima.desfazer();
  return true;
}

function avisarDesfazer({ titulo, descricao, icone: Icone = Trash2, tom = "perigo", duracao = 7000, aoDesfazer, textoDesfeito = "Pronto, voltou!" }: OpcoesDesfazer) {
  const id = novoId("desfazer");
  const estilo = TONS[tom];

  function desfazer() {
    remover(id);
    Promise.resolve(aoDesfazer()).catch((erro: unknown) => notificar.falha(erro, "Não consegui desfazer"));
    // O mesmo cartão vira a confirmação
    toast.custom(
      (idDoToast) => (
        <CartaoBase brilho="from-sucesso/10">
          <motion.span
            initial={{ scale: 0.4, rotate: -90 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 18 }}
            className="grid size-10 shrink-0 place-items-center rounded-xl border border-sucesso/30 bg-sucesso/12 text-sucesso"
          >
            <Check className="size-5" strokeWidth={2.8} />
          </motion.span>
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-semibold">{textoDesfeito}</p>
            {descricao && <p className="line-clamp-2 text-[12.5px] leading-snug text-texto-suave">{descricao}</p>}
          </div>
          <BotaoFechar aoClicar={() => toast.dismiss(idDoToast)} />
        </CartaoBase>
      ),
      { id, duration: 2200, className: "pr-2.5!" },
    );
  }

  abertas.push({ id, desfazer });

  toast.custom(
    (idDoToast) => (
      <CartaoBase brilho={estilo.brilho} rodape={<BarraTempo duracao={duracao} cor={estilo.barra} />}>
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl border", estilo.icone)}>
          <Icone className="size-4.5" />
        </span>

        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[13.5px] leading-snug font-semibold">{titulo}</p>
          {descricao && <p className="line-clamp-2 text-[12.5px] leading-snug text-texto-suave">{descricao}</p>}
        </div>

        <button
          type="button"
          onClick={desfazer}
          className="group/desfazer inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-ouro/35 bg-ouro/10 px-3 text-[12.5px] font-bold text-ouro transition hover:bg-ouro hover:text-fundo active:scale-95"
        >
          <Undo2 className="size-4 transition-transform group-hover/desfazer:-rotate-45" />
          Desfazer
          <kbd className="hidden rounded-md border border-current/25 px-1 py-px text-[9.5px] font-bold opacity-70 sm:inline">Ctrl Z</kbd>
        </button>

        <BotaoFechar aoClicar={() => toast.dismiss(idDoToast)} />
      </CartaoBase>
    ),
    {
      id,
      duration: duracao,
      className: "pr-2.5!",
      onDismiss: () => remover(id),
      onAutoClose: () => remover(id),
    },
  );
  return id;
}

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */

export const notificar = {
  sucesso: (titulo: string, opcoes?: OpcoesAviso) => avisar("sucesso", titulo, opcoes),
  info: (titulo: string, opcoes?: OpcoesAviso) => avisar("info", titulo, opcoes),
  aviso: (titulo: string, opcoes?: OpcoesAviso) => avisar("aviso", titulo, opcoes),
  erro: (titulo: string, opcoes?: OpcoesAviso) => avisar("erro", titulo, opcoes),
  /** Erro vindo do Firebase/rede: mostra a mensagem amigável na descrição. */
  falha: (erro: unknown, titulo = "Algo deu errado", opcoes?: Omit<OpcoesAviso, "descricao">) =>
    avisar("erro", titulo, { ...opcoes, descricao: mensagemDeErro(erro) }),
  desfazer: avisarDesfazer,
  fechar: (id?: string) => toast.dismiss(id),
};

/** Mantido para o código que já usa o nome antigo. */
export const notificarDesfazer = avisarDesfazer;

/** "Ana, Carlos e mais 3" — para notificações de várias pessoas/itens. */
export function nomesResumidos(nomes: string[], mostrar = 2): string {
  const primeiros = nomes.slice(0, mostrar).map((nome) => nome.split(" ")[0]);
  const resto = nomes.length - primeiros.length;
  if (resto <= 0) return primeiros.join(" e ");
  return `${primeiros.join(", ")} e mais ${resto}`;
}

/* ------------------------------------------------------------------ */
/* Peças do cartão                                                     */
/* ------------------------------------------------------------------ */

/**
 * Miolo das notificações. A moldura (fundo, borda, sombra) vem do
 * <Notificacoes /> — igual para todas.
 */
function CartaoBase({ children, brilho, rodape }: { children: ReactNode; brilho?: string; rodape?: ReactNode }) {
  return (
    <>
      {brilho && <span className={cn("pointer-events-none absolute inset-y-0 left-0 w-32 bg-linear-to-r to-transparent", brilho)} />}
      <span className="relative z-10 flex min-w-0 flex-1 items-center gap-3">{children}</span>
      {rodape}
    </>
  );
}

function BotaoFechar({ aoClicar }: { aoClicar: () => void }) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      aria-label="Fechar notificação"
      className="grid size-7 shrink-0 place-items-center rounded-lg text-texto-apagado transition hover:bg-white/8 hover:text-texto"
    >
      <X className="size-4" />
    </button>
  );
}

/**
 * Barrinha que vai encolhendo: o tempo que falta para a notificação sumir.
 * Pausa junto com ela quando o mouse está em cima.
 */
function BarraTempo({ duracao, cor }: { duracao: number; cor: string }) {
  const barra = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const elemento = barra.current;
    if (!elemento) return;
    const animacao = elemento.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration: duracao, easing: "linear", fill: "forwards" });
    const lista = elemento.closest("[data-sonner-toaster]");
    const pausar = () => animacao.pause();
    const continuar = () => animacao.play();
    lista?.addEventListener("mouseenter", pausar);
    lista?.addEventListener("mouseleave", continuar);
    return () => {
      animacao.cancel();
      lista?.removeEventListener("mouseenter", pausar);
      lista?.removeEventListener("mouseleave", continuar);
    };
  }, [duracao]);

  return (
    <span className="absolute inset-x-0 bottom-0 h-0.75 bg-white/5">
      <span ref={barra} className={cn("block h-full origin-left", cor)} />
    </span>
  );
}
