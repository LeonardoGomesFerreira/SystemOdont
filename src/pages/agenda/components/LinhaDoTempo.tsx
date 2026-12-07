import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, CalendarPlus, Clock3, GripHorizontal, LocateFixed, MessageCircle, MoreHorizontal, Plus, Repeat, StickyNote } from "lucide-react";
import type { Agendamento, StatusAgendamento } from "@/services/agendamentos.service";
import { cn } from "@/utils/classes";
import { hojeIso, horaParaMinutos, minutosAgora, minutosParaHora } from "@/utils/datas";
import { formatarReais } from "@/utils/dinheiro";
import { formatarDuracao } from "@/utils/tempo";
import { obterIniciais } from "@/utils/texto";
import { estilo } from "@/utils/estilo";
import { EXPEDIENTE } from "./FormAgendamento";
import { MenuStatus, STATUS } from "./StatusAgendamento";

/** Altura de 1 hora na tela (em px). */
const ALTURA_HORA = 76;
const PX_POR_MINUTO = ALTURA_HORA / 60;
/** Altura mínima de um cartão (px) — consultas curtas (15 min) ficam com esta altura para caber o texto. */
const ALTURA_MINIMA = 30;
/** Quantos minutos o cartão mínimo "ocupa" na tela (para não encavalar com o que vem depois). */
const MINUTOS_VISUAIS = Math.ceil((ALTURA_MINIMA + 4) / PX_POR_MINUTO);
const alturaDoCartao = (inicio: number, fim: number) => Math.max((fim - inicio) * PX_POR_MINUTO - 4, ALTURA_MINIMA);
/** Ao arrastar, a consulta "gruda" de 15 em 15 minutos. */
const PASSO = 15;
/** Só mostra "Livre" em janelas a partir deste tamanho (min). */
const JANELA_MINIMA = 60;
/** Consultas que não podem ser arrastadas (já aconteceram ou foram canceladas). */
const TRAVADOS: StatusAgendamento[] = ["finalizado", "cancelado"];
/** Brilho suave na esquerda do cartão, na cor do status. */
const BRILHO: Record<StatusAgendamento, string> = {
  agendado: "from-ciano/10",
  confirmado: "from-ouro/10",
  finalizado: "from-sucesso/10",
  faltou: "from-perigo/10",
  cancelado: "from-white/3",
};

interface Posicionado {
  agendamento: Agendamento;
  inicio: number;
  fim: number;
  /** Até onde o cartão vai NA TELA (consultas curtas ficam maiores que a duração real). */
  fimVisual: number;
  coluna: number;
  colunas: number;
}

/**
 * Consultas no mesmo horário ficam lado a lado (e não uma em cima da outra).
 * Agrupa as que se encostam e reparte a largura entre elas.
 */
function posicionar(lista: Agendamento[]): Posicionado[] {
  const itens = lista
    .map((agendamento) => {
      const inicio = horaParaMinutos(agendamento.hora);
      const fim = inicio + Math.max(agendamento.duracaoMinutos, 15);
      return { agendamento, inicio, fim, fimVisual: Math.max(fim, inicio + MINUTOS_VISUAIS), coluna: 0, colunas: 1 };
    })
    .sort((a, b) => a.inicio - b.inicio || b.fim - a.fim);

  let grupo: Posicionado[] = [];
  let fimDoGrupo = -1;
  const fecharGrupo = () => {
    const total = Math.max(1, ...grupo.map((item) => item.coluna + 1));
    for (const item of grupo) item.colunas = total;
    grupo = [];
  };

  for (const item of itens) {
    if (item.inicio >= fimDoGrupo) fecharGrupo();
    const ocupadas = new Set(grupo.filter((outro) => outro.fimVisual > item.inicio).map((outro) => outro.coluna));
    let coluna = 0;
    while (ocupadas.has(coluna)) coluna += 1;
    item.coluna = coluna;
    grupo.push(item);
    fimDoGrupo = Math.max(fimDoGrupo, item.fimVisual);
  }
  fecharGrupo();
  return itens;
}

/** Junta intervalos que se encostam: [[480,540],[520,600]] → [[480,600]] */
function unir(intervalos: [number, number][]): [number, number][] {
  const ordenados = [...intervalos].sort((a, b) => a[0] - b[0]);
  const resultado: [number, number][] = [];
  for (const [inicio, fim] of ordenados) {
    const ultimo = resultado.at(-1);
    if (ultimo && inicio <= ultimo[1]) ultimo[1] = Math.max(ultimo[1], fim);
    else resultado.push([inicio, fim]);
  }
  return resultado;
}

const limitar = (valor: number, minimo: number, maximo: number) => Math.min(Math.max(valor, minimo), maximo);

interface Arraste {
  id: string;
  tipo: "mover" | "esticar";
  /** Posição do ponteiro no conteúdo (clientY + scroll) quando começou. */
  yInicial: number;
  inicioOriginal: number;
  duracaoOriginal: number;
  inicio: number;
  duracao: number;
  moveu: boolean;
}

export interface AjusteAgendamento {
  hora: string;
  duracaoMinutos: number;
}

interface LinhaDoTempoProps {
  data: string;
  agendamentos: Agendamento[];
  destaque: string | null;
  aoAbrir: (agendamento: Agendamento) => void;
  aoNovo: (hora: string) => void;
  aoMudarStatus: (agendamento: Agendamento, status: StatusAgendamento) => void;
  aoRemarcar: (agendamento: Agendamento) => void;
  aoConfirmarWhatsApp: (agendamento: Agendamento) => void;
  /** Arrastou (novo horário) ou esticou (nova duração) a consulta. */
  aoAjustar: (agendamento: Agendamento, ajuste: AjusteAgendamento) => void;
}

/** Agenda do dia: as horas na esquerda e as consultas como blocos que dá para arrastar. */
export function LinhaDoTempo({ data, agendamentos, destaque, aoAbrir, aoNovo, aoMudarStatus, aoRemarcar, aoConfirmarWhatsApp, aoAjustar }: LinhaDoTempoProps) {
  const hoje = hojeIso();
  const ehHoje = data === hoje;
  const ehPassado = data < hoje;
  const [agora, setAgora] = useState(minutosAgora);
  const area = useRef<HTMLDivElement>(null);

  /* ---------- Arrastar / esticar ---------- */
  const [arraste, setArraste] = useState<Arraste | null>(null);
  const arrasteRef = useRef<Arraste | null>(null);
  /** Depois de arrastar, o navegador ainda dispara um "clique": ignora até este instante. */
  const ignorarCliqueAte = useRef(0);
  const cancelouArraste = useRef(false);
  /** Mostra a posição nova até o banco devolver a lista atualizada (sem "pulo" de volta). */
  const [otimista, setOtimista] = useState<{ id: string; inicio: number; duracao: number } | null>(null);
  useEffect(() => setOtimista(null), [agendamentos]);
  useEffect(() => {
    if (!otimista) return;
    // Se o banco não responder, volta ao normal sozinho
    const limite = window.setTimeout(() => setOtimista(null), 5000);
    return () => window.clearTimeout(limite);
  }, [otimista]);

  function atualizarArraste(novo: Arraste | null) {
    arrasteRef.current = novo;
    setArraste(novo);
  }

  // A linha do "agora" anda sozinha
  useEffect(() => {
    if (!ehHoje) return;
    const relogio = window.setInterval(() => setAgora(minutosAgora()), 30_000);
    return () => window.clearInterval(relogio);
  }, [ehHoje]);

  // Esc cancela o arraste
  useEffect(() => {
    if (!arraste) return;
    const aoTeclar = (evento: globalThis.KeyboardEvent) => {
      if (evento.key !== "Escape") return;
      cancelouArraste.current = true;
      atualizarArraste(null);
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [arraste !== null]);

  /** A lista com a consulta arrastada já na posição nova. */
  const efetivos = useMemo(() => {
    const troca = arraste ? { id: arraste.id, inicio: arraste.inicio, duracao: arraste.duracao } : otimista;
    if (!troca) return agendamentos;
    return agendamentos.map((item) =>
      item.id === troca.id ? { ...item, hora: minutosParaHora(troca.inicio), duracaoMinutos: troca.duracao } : item,
    );
  }, [agendamentos, arraste, otimista]);

  const posicionados = useMemo(() => posicionar(efetivos), [efetivos]);
  const ativos = useMemo(() => posicionados.filter((item) => item.agendamento.status !== "cancelado"), [posicionados]);

  // A grade mostra o expediente, mas estica se houver consulta fora dele
  const primeira = Math.min(EXPEDIENTE.inicio, ...posicionados.map((item) => item.inicio));
  const ultima = Math.max(EXPEDIENTE.fim, ...posicionados.map((item) => item.fim));
  const horaInicial = Math.max(0, Math.floor(primeira / 60) - 1);
  const horaFinal = Math.min(24, Math.ceil(ultima / 60) + 1);
  const horas = Array.from({ length: horaFinal - horaInicial }, (_, indice) => horaInicial + indice);
  const topo = (minutos: number) => (minutos - horaInicial * 60) * PX_POR_MINUTO;

  /* ---------- Ocupação e janelas livres do expediente ---------- */
  const { ocupadoMin, janelas } = useMemo(() => {
    const dentro = unir(
      ativos
        .map((item): [number, number] => [Math.max(item.inicio, EXPEDIENTE.inicio), Math.min(item.fim, EXPEDIENTE.fim)])
        .filter(([inicio, fim]) => fim > inicio),
    );
    const ocupado = dentro.reduce((soma, [inicio, fim]) => soma + fim - inicio, 0);

    // Janelas livres: só daqui pra frente (hoje) e nunca em dias que já passaram
    const livres: [number, number][] = [];
    if (!ehPassado) {
      let cursor = ehHoje ? Math.max(EXPEDIENTE.inicio, Math.ceil(agora / PASSO) * PASSO) : EXPEDIENTE.inicio;
      for (const [inicio, fim] of dentro) {
        if (inicio - cursor >= JANELA_MINIMA) livres.push([cursor, inicio]);
        cursor = Math.max(cursor, fim);
      }
      if (EXPEDIENTE.fim - cursor >= JANELA_MINIMA) livres.push([cursor, EXPEDIENTE.fim]);
    }
    return { ocupadoMin: ocupado, janelas: livres };
  }, [ativos, ehHoje, ehPassado, agora]);

  const totalExpediente = EXPEDIENTE.fim - EXPEDIENTE.inicio;
  const ocupacao = Math.round((ocupadoMin / totalExpediente) * 100);
  const livreMin = Math.max(0, totalExpediente - ocupadoMin);

  /* ---------- Rolagem ---------- */
  const [agoraVisivel, setAgoraVisivel] = useState(true);

  function conferirAgoraVisivel() {
    if (!ehHoje || !area.current) return;
    const y = topo(agora);
    const { scrollTop, clientHeight } = area.current;
    setAgoraVisivel(y >= scrollTop && y <= scrollTop + clientHeight);
  }

  function irParaAgora() {
    area.current?.scrollTo({ top: Math.max(0, topo(agora) - 120), behavior: "smooth" });
  }

  // Ao abrir o dia, rola até a primeira consulta (ou até "agora")
  useEffect(() => {
    const primeiraConsulta = posicionados[0]?.inicio ?? EXPEDIENTE.inicio;
    const alvo = (ehHoje ? Math.min(primeiraConsulta, agora - 60) : primeiraConsulta) - 30;
    if (area.current) area.current.scrollTop = Math.max(0, topo(alvo));
    conferirAgoraVisivel();
  }, [data]);

  /* ---------- Horário vazio sob o mouse ---------- */
  const [fantasma, setFantasma] = useState<number | null>(null);

  function horarioDoMouse(evento: MouseEvent<HTMLDivElement>) {
    if (evento.target !== evento.currentTarget) return null;
    const y = evento.nativeEvent.offsetY;
    return horaInicial * 60 + Math.floor(y / PX_POR_MINUTO / 30) * 30;
  }

  function cliqueNoVazio(evento: MouseEvent<HTMLDivElement>) {
    const minutos = horarioDoMouse(evento);
    if (minutos !== null) aoNovo(minutosParaHora(minutos));
  }

  /* ---------- Ponteiro (mouse, caneta ou dedo) ---------- */
  function yNoConteudo(clientY: number) {
    return clientY + (area.current?.scrollTop ?? 0);
  }

  function comecarArraste(evento: PointerEvent<HTMLElement>, item: Posicionado, tipo: Arraste["tipo"]) {
    if (evento.button !== 0 || TRAVADOS.includes(item.agendamento.status)) return;
    if ((evento.target as HTMLElement).closest("[data-acoes]")) return;
    evento.stopPropagation();
    evento.currentTarget.setPointerCapture(evento.pointerId);
    const duracao = item.fim - item.inicio;
    atualizarArraste({
      id: item.agendamento.id,
      tipo,
      yInicial: yNoConteudo(evento.clientY),
      inicioOriginal: item.inicio,
      duracaoOriginal: duracao,
      inicio: item.inicio,
      duracao,
      moveu: false,
    });
  }

  function moverArraste(evento: PointerEvent<HTMLElement>) {
    const atual = arrasteRef.current;
    if (!atual) return;

    // Perto da borda, a agenda rola sozinha
    const caixa = area.current?.getBoundingClientRect();
    if (area.current && caixa) {
      const borda = 32;
      if (evento.clientY < caixa.top + borda) area.current.scrollTop -= Math.ceil((caixa.top + borda - evento.clientY) / 4);
      else if (evento.clientY > caixa.bottom - borda) area.current.scrollTop += Math.ceil((evento.clientY - caixa.bottom + borda) / 4);
    }

    const deslocamento = yNoConteudo(evento.clientY) - atual.yInicial;
    if (!atual.moveu && Math.abs(deslocamento) < 5) return;
    const passos = Math.round(deslocamento / PX_POR_MINUTO / PASSO) * PASSO;

    const novo: Arraste = { ...atual, moveu: true };
    if (atual.tipo === "mover") novo.inicio = limitar(atual.inicioOriginal + passos, 0, 24 * 60 - atual.duracaoOriginal);
    else novo.duracao = limitar(atual.duracaoOriginal + passos, PASSO, 24 * 60 - atual.inicioOriginal);

    if (novo.inicio !== atual.inicio || novo.duracao !== atual.duracao || !atual.moveu) atualizarArraste(novo);
  }

  function soltarArraste(agendamento: Agendamento) {
    const atual = arrasteRef.current;
    if (cancelouArraste.current) {
      cancelouArraste.current = false;
      ignorarCliqueAte.current = performance.now() + 300;
    }
    if (!atual) return;
    atualizarArraste(null);
    if (!atual.moveu) return; // foi só um clique: o onClick abre a consulta
    ignorarCliqueAte.current = performance.now() + 300;
    if (atual.inicio === atual.inicioOriginal && atual.duracao === atual.duracaoOriginal) return;
    setOtimista({ id: atual.id, inicio: atual.inicio, duracao: atual.duracao });
    aoAjustar(agendamento, { hora: minutosParaHora(atual.inicio), duracaoMinutos: atual.duracao });
  }

  /** Teclado: Alt+↑/↓ move 15 min · Alt+Shift+↑/↓ muda a duração. */
  function teclaNoCartao(evento: KeyboardEvent<HTMLElement>, item: Posicionado) {
    if (evento.key === "Enter") return aoAbrir(item.agendamento);
    if (!evento.altKey || (evento.key !== "ArrowUp" && evento.key !== "ArrowDown")) return;
    if (TRAVADOS.includes(item.agendamento.status)) return;
    evento.preventDefault();
    const sinal = evento.key === "ArrowUp" ? -1 : 1;
    const duracao = item.fim - item.inicio;
    if (evento.shiftKey) {
      const nova = limitar(duracao + sinal * PASSO, PASSO, 24 * 60 - item.inicio);
      if (nova !== duracao) aoAjustar(item.agendamento, { hora: item.agendamento.hora, duracaoMinutos: nova });
    } else {
      const novo = limitar(item.inicio + sinal * PASSO, 0, 24 * 60 - duracao);
      if (novo !== item.inicio) aoAjustar(item.agendamento, { hora: minutosParaHora(novo), duracaoMinutos: duracao });
    }
  }

  const arrastado = arraste ? posicionados.find((item) => item.agendamento.id === arraste.id) : undefined;
  const conflitoNoArraste =
    arraste?.moveu && arrastado
      ? ativos.some((item) => item.agendamento.id !== arraste.id && item.inicio < arrastado.fim && item.fim > arrastado.inicio)
      : false;

  return (
    <div className="overflow-clip rounded-2xl border border-borda bg-superficie/80 backdrop-blur-sm">
      {/* ---------- Resumo do dia ---------- */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-borda bg-white/2 px-4 py-3">
        <div className="flex items-center gap-2 text-[12px] text-texto-suave">
          <Clock3 className="size-4 text-ouro" />
          Expediente <b className="font-semibold text-texto tabular-nums">{minutosParaHora(EXPEDIENTE.inicio)}–{minutosParaHora(EXPEDIENTE.fim)}</b>
        </div>

        <div className="flex min-w-48 flex-1 items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/6">
            <motion.div
              className={cn(
                "h-full rounded-full",
                ocupacao >= 90 ? "bg-linear-to-r from-aviso to-perigo" : "bg-linear-to-r from-ciano to-ouro",
              )}
              initial={{ width: 0 }}
              animate={{ width: `${Math.min(ocupacao, 100)}%` }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
          <span className="text-[12px] font-semibold text-texto tabular-nums">{ocupacao}% ocupado</span>
        </div>

        <span className="text-[12px] text-texto-suave">
          <b className="font-semibold text-sucesso">{formatarDuracao(livreMin)}</b> livres
        </span>

        {ehHoje && (
          <button
            type="button"
            onClick={irParaAgora}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px] font-semibold transition",
              agoraVisivel ? "border-borda text-texto-suave hover:text-texto" : "border-perigo/40 bg-perigo/10 text-perigo hover:bg-perigo/15",
            )}
          >
            <LocateFixed className="size-3.5" />
            Agora
          </button>
        )}
      </div>

      {/* ---------- Grade ---------- */}
      <div
        ref={area}
        onScroll={conferirAgoraVisivel}
        className={cn("barra-fina relative max-h-[min(66vh,44rem)] overflow-y-auto overscroll-contain", arraste?.moveu && "select-none")}
      >
        <div className="relative flex" ref={estilo({ height: horas.length * ALTURA_HORA })}>
          {/* Coluna das horas */}
          <div className="sticky left-0 z-10 w-16 shrink-0 border-r border-borda bg-superficie/95">
            {horas.map((hora) => {
              const noExpediente = hora * 60 >= EXPEDIENTE.inicio && hora * 60 < EXPEDIENTE.fim;
              const horaAtual = ehHoje && Math.floor(agora / 60) === hora;
              return (
                <div key={hora} className="relative" ref={estilo({ height: ALTURA_HORA })}>
                  {hora > horaInicial && (
                    <span
                      className={cn(
                        "absolute -top-2 right-3 text-[11px] font-semibold tabular-nums",
                        horaAtual ? "text-perigo" : noExpediente ? "text-texto-suave" : "text-texto-apagado/60",
                      )}
                    >
                      {String(hora).padStart(2, "0")}:00
                    </span>
                  )}
                  <span className="absolute top-1/2 right-3 -translate-y-1/2 text-[9.5px] text-texto-apagado/50 tabular-nums">:30</span>
                </div>
              );
            })}
          </div>

          {/* Grade + consultas */}
          <div
            className={cn("relative flex-1", arraste?.moveu ? (arraste.tipo === "mover" ? "cursor-grabbing" : "cursor-ns-resize") : "cursor-pointer")}
            onClick={cliqueNoVazio}
            onMouseMove={(evento) => setFantasma(arraste ? null : horarioDoMouse(evento))}
            onMouseLeave={() => setFantasma(null)}
          >
            {horas.map((hora, indice) => (
              <div
                key={hora}
                className={cn(
                  "pointer-events-none absolute inset-x-0 border-t border-borda",
                  (hora * 60 < EXPEDIENTE.inicio || hora * 60 >= EXPEDIENTE.fim) &&
                    "bg-[repeating-linear-gradient(135deg,rgb(0_0_0/0.22)_0_6px,transparent_6px_12px)]",
                )}
                ref={estilo({ top: indice * ALTURA_HORA, height: ALTURA_HORA })}
              >
                <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-white/4" />
              </div>
            ))}

            {/* O que já passou fica mais apagado */}
            {(ehHoje || ehPassado) && (
              <div
                className="pointer-events-none absolute inset-x-0 top-0 bg-fundo/35"
                ref={estilo({ height: ehPassado ? horas.length * ALTURA_HORA : Math.max(0, topo(agora)) })}
              />
            )}

            {/* Janelas livres (clique para encaixar) */}
            {!arraste &&
              janelas.map(([inicio, fim]) => {
                // Logo abaixo do último cartão que termina ali (mesmo os curtinhos, que são mais altos que a duração)
                const embaixoDosCartoes = Math.max(
                  topo(inicio),
                  ...ativos.filter((item) => item.inicio < inicio).map((item) => topo(item.inicio) + 2 + alturaDoCartao(item.inicio, item.fim)),
                );
                const topoPilula = embaixoDosCartoes + 8;
                if (topoPilula + 28 > topo(fim)) return null; // não cabe sem encostar em nada
                return (
                <button
                  key={inicio}
                  type="button"
                  onClick={(evento) => {
                    evento.stopPropagation();
                    aoNovo(minutosParaHora(inicio));
                  }}
                  onMouseMove={(evento) => evento.stopPropagation()}
                  onMouseEnter={() => setFantasma(null)}
                  className="group/livre absolute left-3 z-5 inline-flex items-center gap-1.5 rounded-full border border-sucesso/25 bg-sucesso/8 py-1 pr-3 pl-2 text-[11.5px] font-semibold text-sucesso/90 transition hover:border-sucesso/50 hover:bg-sucesso/15"
                  ref={estilo({ top: topoPilula })}
                >
                  <span className="grid size-4 place-items-center rounded-full bg-sucesso/20 transition group-hover/livre:rotate-90">
                    <Plus className="size-3" />
                  </span>
                  Livre {formatarDuracao(fim - inicio)}
                  <span className="font-normal text-sucesso/70 tabular-nums">
                    · {minutosParaHora(inicio)}–{minutosParaHora(fim)}
                  </span>
                </button>
                );
              })}

            {/* Prévia do horário vazio sob o mouse */}
            {fantasma !== null && !arraste && (
              <div
                className="pointer-events-none absolute z-5 flex items-center gap-1.5 rounded-xl border border-dashed border-ouro/50 bg-ouro/6 px-3 text-[12px] font-semibold text-ouro"
                ref={estilo({ top: topo(fantasma) + 2, height: 30 * PX_POR_MINUTO - 4, left: 6, right: 6 })}
              >
                <Plus className="size-3.5" />
                Agendar às {minutosParaHora(fantasma)}
              </div>
            )}

            {/* Onde a consulta estava antes de arrastar */}
            {arraste?.moveu && (
              <div
                className="pointer-events-none absolute inset-x-1.5 z-5 rounded-xl border-2 border-dashed border-white/12"
                ref={estilo({ top: topo(arraste.inicioOriginal) + 2, height: alturaDoCartao(0, arraste.duracaoOriginal) })}
              />
            )}

            {/* Linha do agora */}
            {ehHoje && agora > horaInicial * 60 && agora < horaFinal * 60 && (
              <div className="pointer-events-none absolute inset-x-0 z-20 flex items-center" ref={estilo({ top: topo(agora) })}>
                <span className="relative -ml-1.5 grid size-3 place-items-center">
                  <span className="absolute inset-0 animate-ping rounded-full bg-perigo/60" />
                  <span className="size-3 rounded-full bg-perigo shadow-[0_0_12px_rgb(248_113_113/0.9)]" />
                </span>
                <span className="h-0.5 flex-1 bg-linear-to-r from-perigo to-perigo/30" />
                <span className="mr-2 rounded-md bg-perigo px-1.5 py-px text-[10px] font-bold text-white tabular-nums">{minutosParaHora(agora)}</span>
              </div>
            )}

            {/* Consultas */}
            {posicionados.map((item, indice) => {
              const { agendamento, inicio, fim, coluna, colunas } = item;
              const config = STATUS[agendamento.status];
              const IconeStatus = config.icone;
              const altura = alturaDoCartao(inicio, fim);
              const nivel = altura < 46 ? "compacto" : altura < 84 ? "medio" : "grande";
              const compacto = nivel === "compacto";
              const travado = TRAVADOS.includes(agendamento.status);
              const sendoArrastado = arraste?.id === agendamento.id && arraste.moveu;
              const servicos = agendamento.servicos.map((servico) => servico.nome);
              const valor = agendamento.servicos.reduce((soma, servico) => soma + servico.valorCentavos, 0);

              return (
                // Posição (por fora) separada da animação (por dentro): o motion não atualiza a posição sozinho
                <div
                  key={agendamento.id}
                  className={cn(
                    "absolute z-10 hover:z-30 has-focus-visible:z-30",
                    !sendoArrastado && "transition-[top,left,width,height] duration-200 ease-out",
                    sendoArrastado && "z-40",
                  )}
                  ref={estilo({
                    top: topo(inicio) + 2,
                    height: altura,
                    left: `calc(${(coluna / colunas) * 100}% + 6px)`,
                    width: `calc(${100 / colunas}% - 12px)`,
                  })}
                >
                <motion.div
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0, scale: sendoArrastado ? 1.015 : 1 }}
                  transition={{ duration: 0.25, delay: sendoArrastado ? 0 : Math.min(indice, 10) * 0.03 }}
                  onClick={() => {
                    if (performance.now() < ignorarCliqueAte.current) return;
                    aoAbrir(agendamento);
                  }}
                  onPointerDown={(evento) => comecarArraste(evento, item, "mover")}
                  onPointerMove={moverArraste}
                  onPointerUp={() => soltarArraste(agendamento)}
                  onPointerCancel={() => atualizarArraste(null)}
                  role="button"
                  tabIndex={0}
                  aria-label={`${agendamento.hora} ${agendamento.pacienteNome}, ${config.rotulo}`}
                  onKeyDown={(evento) => teclaNoCartao(evento, item)}
                  className={cn(
                    "group relative size-full touch-none overflow-hidden rounded-xl border pl-3 text-left backdrop-blur-sm transition-[background-color,box-shadow] hover:shadow-xl hover:shadow-black/40 focus-visible:ring-2 focus-visible:ring-ouro/50 focus-visible:outline-none",
                    travado ? "cursor-pointer" : "cursor-grab",
                    config.cartao,
                    destaque === agendamento.id && "ring-2 ring-sucesso/70",
                    sendoArrastado && "cursor-grabbing shadow-2xl shadow-black/60 ring-2",
                    sendoArrastado && (conflitoNoArraste ? "ring-perigo/80" : "ring-ouro/70"),
                  )}
                >
                  <span className={cn("absolute inset-y-0 left-0 w-1", config.barra)} />
                  {/* Brilho suave da cor do status */}
                  <span className={cn("pointer-events-none absolute inset-y-0 left-0 w-28 bg-linear-to-r to-transparent", BRILHO[agendamento.status])} />

                  <div className={cn("relative flex h-full min-w-0 gap-2 pr-2", compacto ? "items-center py-1" : "flex-col py-2")}>
                    {/* Linha principal */}
                    <div className="flex min-w-0 items-center gap-2">
                      {nivel === "grande" && (
                        <span className={cn("grid size-8 shrink-0 place-items-center rounded-full border text-[11px] font-bold", config.pilula)}>
                          {obterIniciais(agendamento.pacienteNome)}
                        </span>
                      )}
                      <div className="flex min-w-0 flex-1 flex-col">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="shrink-0 text-[11.5px] font-bold tabular-nums">
                            {minutosParaHora(inicio)}
                            <span className="font-medium text-texto-apagado">–{minutosParaHora(fim)}</span>
                          </span>
                          <span className={cn("truncate text-[13px] font-semibold", agendamento.status === "cancelado" && "line-through")}>
                            {agendamento.pacienteNome}
                          </span>
                          <IconeStatus className={cn("size-3.5 shrink-0 opacity-80", config.pilula.split(" ").find((classe) => classe.startsWith("text-")))} />
                          {compacto && (
                            <span className="ml-auto shrink-0 rounded-md border border-white/6 bg-white/4 px-1.5 py-px text-[10.5px] font-medium text-texto-apagado tabular-nums transition-opacity group-hover:opacity-0">
                              {formatarDuracao(fim - inicio)}
                            </span>
                          )}
                        </div>
                        {nivel === "grande" && <span className="text-[11px] text-texto-apagado">{config.rotulo}</span>}
                      </div>
                    </div>

                    {/* Procedimentos */}
                    {nivel === "medio" && <p className="truncate text-[11.5px] text-texto-suave">{servicos.join(" · ") || "Sem procedimento"}</p>}
                    {nivel === "grande" && (
                      <div className="flex min-w-0 flex-wrap gap-1 overflow-hidden">
                        {servicos.length === 0 && <span className="text-[11.5px] text-texto-apagado italic">Sem procedimento</span>}
                        {servicos.slice(0, 3).map((nome, posicao) => (
                          <span key={`${nome}-${posicao}`} className="max-w-full truncate rounded-md border border-white/8 bg-white/5 px-1.5 py-px text-[11px] text-texto-suave">
                            {nome}
                          </span>
                        ))}
                        {servicos.length > 3 && <span className="rounded-md bg-white/5 px-1.5 py-px text-[11px] text-texto-apagado">+{servicos.length - 3}</span>}
                      </div>
                    )}

                    {/* Rodapé (cards altos) */}
                    {altura >= 112 && (
                      <div className="mt-auto flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-texto-apagado">
                        <span className="tabular-nums">{formatarDuracao(fim - inicio)}</span>
                        {valor > 0 && <span className="font-semibold text-texto-suave tabular-nums">{formatarReais(valor)}</span>}
                        {agendamento.remarcacoes > 0 && (
                          <span className="inline-flex items-center gap-1 text-aviso/90">
                            <Repeat className="size-3" />
                            {agendamento.remarcacoes}×
                          </span>
                        )}
                        {agendamento.observacoes && (
                          <span className="inline-flex min-w-0 items-center gap-1">
                            <StickyNote className="size-3 shrink-0" />
                            <span className="truncate">{agendamento.observacoes}</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Etiqueta com o horário novo enquanto arrasta */}
                  <AnimatePresence>
                    {sendoArrastado && (
                      <motion.span
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className={cn(
                          "absolute right-2 bottom-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-bold text-fundo tabular-nums shadow-lg",
                          conflitoNoArraste ? "bg-perigo" : "bg-ouro",
                        )}
                      >
                        {conflitoNoArraste && <AlertTriangle className="size-3" />}
                        {minutosParaHora(inicio)}–{minutosParaHora(fim)} · {formatarDuracao(fim - inicio)}
                      </motion.span>
                    )}
                  </AnimatePresence>

                  {/* Ações rápidas (aparecem ao passar o mouse) */}
                  {!arraste && (
                    <div
                      data-acoes
                      className={cn(
                        "absolute right-1.5 flex translate-x-1 items-center gap-0.5 rounded-lg border border-white/8 bg-elevado/95 p-0.5 opacity-0 shadow-lg shadow-black/40 backdrop-blur-md transition-[opacity,translate] duration-200 group-focus-within:translate-x-0 group-focus-within:opacity-100 group-hover:translate-x-0 group-hover:opacity-100",
                        compacto ? "inset-y-0 my-auto h-fit" : "top-1.5",
                      )}
                      onClick={(evento) => evento.stopPropagation()}
                    >
                      <MenuStatus status={agendamento.status} aoMudar={(status) => aoMudarStatus(agendamento, status)}>
                        <span
                          className={cn("grid place-items-center rounded-md text-texto-suave transition-colors hover:bg-white/8 hover:text-texto", compacto ? "size-6" : "size-7")}
                          title="Mudar status"
                        >
                          <MoreHorizontal className={compacto ? "size-3.5" : "size-4"} />
                        </span>
                      </MenuStatus>
                      {agendamento.pacienteTelefone && (
                        <button
                          type="button"
                          onClick={() => aoConfirmarWhatsApp(agendamento)}
                          title="Pedir confirmação no WhatsApp"
                          aria-label="Pedir confirmação no WhatsApp"
                          className={cn("grid place-items-center rounded-md text-sucesso transition-colors hover:bg-sucesso/12", compacto ? "size-6" : "size-7")}
                        >
                          <MessageCircle className={compacto ? "size-3.5" : "size-4"} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => aoRemarcar(agendamento)}
                        title="Remarcar para outro dia"
                        aria-label="Remarcar para outro dia"
                        className={cn("grid place-items-center rounded-md text-aviso transition-colors hover:bg-aviso/12", compacto ? "size-6" : "size-7")}
                      >
                        <Repeat className={compacto ? "size-3.5" : "size-4"} />
                      </button>
                    </div>
                  )}

                  {/* Alça para esticar a duração */}
                  {!travado && (
                    <div
                      className="absolute inset-x-0 bottom-0 z-10 flex h-2.5 cursor-ns-resize items-end justify-center opacity-0 transition-opacity group-hover:opacity-100"
                      onPointerDown={(evento) => comecarArraste(evento, item, "esticar")}
                      onClick={(evento) => evento.stopPropagation()}
                      title="Arraste para mudar a duração"
                    >
                      <GripHorizontal className="-mb-1 size-3.5 text-texto-apagado" />
                    </div>
                  )}
                </motion.div>
                </div>
              );
            })}

            {/* Dia sem nada */}
            {posicionados.length === 0 && (
              <div className="pointer-events-none absolute inset-x-0 z-10 flex justify-center" ref={estilo({ top: topo(EXPEDIENTE.inicio) + ALTURA_HORA * 2 })}>
                <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-borda-forte bg-superficie/90 px-6 py-5 text-center shadow-xl shadow-black/30">
                  <span className="grid size-11 place-items-center rounded-xl bg-ouro/10">
                    <CalendarPlus className="size-5.5 text-ouro" />
                  </span>
                  <p className="text-sm font-semibold">{ehPassado ? "Nenhuma consulta neste dia" : "Dia livre"}</p>
                  {!ehPassado && <p className="text-xs text-texto-suave">Clique em qualquer horário para agendar.</p>}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
