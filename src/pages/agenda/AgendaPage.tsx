import { useEffect, useMemo, useRef, useState } from "react";
import { AlertDialog } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import { useSearchParams } from "react-router";
import {
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CalendarX2,
  ChevronLeft,
  ChevronRight,
  CircleCheckBig,
  Clock,
  LayoutList,
  MessageCircle,
  PencilLine,
  Repeat,
  Search,
  SearchX,
  ThumbsUp,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { BotaoGerarPdf } from "@/components/ui/BotaoGerarPdf";
import { CaixaSelecao } from "@/components/ui/CaixaSelecao";
import { assinaturaDoPerfil } from "@/pages/orcamentos/documento";
import { AvatarPaciente } from "@/pages/pacientes/components/AvatarPaciente";
import {
  atualizarAgendamento,
  definirStatus,
  excluirAgendamentos,
  restaurarAgendamentos,
  valorDoAgendamento,
  type Agendamento,
  type StatusAgendamento,
} from "@/services/agendamentos.service";
import { useAgendamentos } from "@/stores/agendamentos.store";
import { usePacientes } from "@/stores/pacientes.store";
import { usePerfil } from "@/stores/perfil.store";
import { useServicos } from "@/stores/servicos.store";
import { isoParaDataBr } from "@/utils/brasil";
import { cn } from "@/utils/classes";
import { dataAmigavel, dataPorExtenso, deIso, hojeIso, horaParaMinutos, inicioDaSemana, minutosParaHora, somarDias } from "@/utils/datas";
import { formatarReais } from "@/utils/dinheiro";
import { abrirLink, linkWhatsApp } from "@/utils/links";
import { formatarDuracao } from "@/utils/tempo";
import { notificar, nomesResumidos, type TomNotificacao } from "@/utils/notificar";
import { plural } from "@/utils/texto";
import { FormAgendamento, type ModoFormAgendamento } from "./components/FormAgendamento";
import { LinhaDoTempo, type AjusteAgendamento } from "./components/LinhaDoTempo";
import { MenuStatus, ORDEM_STATUS, STATUS } from "./components/StatusAgendamento";

/** Cor da notificação de cada status. */
const TOM_DO_STATUS: Record<StatusAgendamento, TomNotificacao> = {
  agendado: "ciano",
  confirmado: "ouro",
  finalizado: "sucesso",
  faltou: "perigo",
  cancelado: "aviso",
};

const SUAVE = [0.22, 1, 0.36, 1] as const;

type Visao = "dia" | "lista";
type Periodo = "proximos" | "hoje" | "passados" | "todos";

const PERIODOS: { valor: Periodo; rotulo: string }[] = [
  { valor: "proximos", rotulo: "Próximos" },
  { valor: "hoje", rotulo: "Hoje" },
  { valor: "passados", rotulo: "Passados" },
  { valor: "todos", rotulo: "Todos" },
];

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/* ------------------------------------------------------------------ */
/* Cartão de número                                                    */
/* ------------------------------------------------------------------ */

function CartaoNumero({
  rotulo,
  valor,
  apoio,
  icone: Icone,
  cor,
  atraso,
  carregando,
}: {
  rotulo: string;
  valor: string;
  apoio: string;
  icone: LucideIcon;
  cor: string;
  atraso: number;
  carregando: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: atraso, ease: SUAVE }}
      className="flex items-center gap-3.5 rounded-2xl border border-borda bg-superficie/80 p-4 backdrop-blur-sm"
    >
      <span className={cn("hidden size-11 shrink-0 place-items-center rounded-xl sm:grid", cor)}>
        <Icone className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold tracking-wide text-texto-suave uppercase">{rotulo}</p>
        {carregando ? (
          <div className="mt-1 h-6 w-12 animate-pulse rounded-md bg-white/5" />
        ) : (
          <p className="text-xl font-bold tracking-tight tabular-nums">{valor}</p>
        )}
        <p className="truncate text-[11.5px] text-texto-apagado">{apoio}</p>
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Tela                                                                */
/* ------------------------------------------------------------------ */

export function AgendaPage() {
  const { carregando, agendamentos } = useAgendamentos();
  const pacientes = usePacientes((estado) => estado.pacientes);
  const servicos = useServicos((estado) => estado.servicos);

  const [visao, setVisao] = useState<Visao>("dia");
  const [dia, setDia] = useState(hojeIso);
  const [busca, setBusca] = useState("");
  const [periodo, setPeriodo] = useState<Periodo>("proximos");
  const [statusFiltro, setStatusFiltro] = useState<StatusAgendamento | null>(null);
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());

  const [form, setForm] = useState<{ aberto: boolean; modo: ModoFormAgendamento; agendamento: Agendamento | null; sugestao: { data: string; hora?: string } | null }>({
    aberto: false,
    modo: "novo",
    agendamento: null,
    sugestao: null,
  });
  const [paraExcluir, setParaExcluir] = useState<Agendamento[] | null>(null);
  const [destaque, setDestaque] = useState<string | null>(null);
  const campoBusca = useRef<HTMLInputElement>(null);
  const [parametros, setParametros] = useSearchParams();

  const hoje = hojeIso();

  // Veio do Calendário: /agenda?data=2026-11-12 (&novo=1 abre "novo agendamento" · &consulta=ID destaca)
  useEffect(() => {
    const data = parametros.get("data");
    if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return;
    setVisao("dia");
    setDia(data);
    if (parametros.get("novo") === "1") abrirNovo({ data, hora: parametros.get("hora") ?? undefined });
    const consulta = parametros.get("consulta");
    if (consulta) setDestaque(consulta);
    setParametros({}, { replace: true });
  }, [parametros]);

  // Atalhos: N novo · / buscar · ← → dia anterior/seguinte · T hoje
  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      const alvo = evento.target as HTMLElement;
      if (alvo.closest("input, textarea, select, [contenteditable], [role=dialog], [role=alertdialog], [role=menu]")) return;
      if (evento.ctrlKey || evento.metaKey || evento.altKey) return;
      const tecla = evento.key.toLowerCase();
      if (tecla === "n") {
        evento.preventDefault();
        abrirNovo();
      } else if (evento.key === "/") {
        evento.preventDefault();
        setVisao("lista");
        setTimeout(() => campoBusca.current?.focus(), 50);
      } else if (tecla === "t") {
        setDia(hojeIso());
      } else if (evento.key === "ArrowLeft" && visao === "dia") {
        setDia((atual) => somarDias(atual, -1));
      } else if (evento.key === "ArrowRight" && visao === "dia") {
        setDia((atual) => somarDias(atual, 1));
      }
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  });

  useEffect(() => {
    if (!destaque) return;
    const tempo = window.setTimeout(() => setDestaque(null), 2500);
    return () => window.clearTimeout(tempo);
  }, [destaque]);

  /* ---------- Números ---------- */
  const numeros = useMemo(() => {
    const mes = hoje.slice(0, 7);
    const daquiUmaSemana = somarDias(hoje, 7);
    const doDia = agendamentos.filter((item) => item.data === hoje && item.status !== "cancelado");
    const doMes = agendamentos.filter((item) => item.data.startsWith(mes) && item.status !== "cancelado");
    const encerradosMes = doMes.filter((item) => item.status === "finalizado" || item.status === "faltou");
    const faltasMes = doMes.filter((item) => item.status === "faltou").length;
    return {
      hoje: doDia.length,
      confirmadosHoje: doDia.filter((item) => item.status === "confirmado" || item.status === "finalizado").length,
      semana: agendamentos.filter((item) => item.data > hoje && item.data <= daquiUmaSemana && item.status !== "cancelado").length,
      mes: doMes.length,
      faltasMes,
      taxaFaltas: encerradosMes.length ? Math.round((faltasMes / encerradosMes.length) * 100) : 0,
      previstoHoje: doDia.reduce((soma, item) => soma + valorDoAgendamento(item), 0),
    };
  }, [agendamentos, hoje]);

  /* ---------- Semana (faixa de dias) ---------- */
  const semana = useMemo(() => {
    const segunda = inicioDaSemana(dia);
    return Array.from({ length: 7 }, (_, indice) => {
      const data = somarDias(segunda, indice);
      const doDia = agendamentos.filter((item) => item.data === data && item.status !== "cancelado");
      return { data, quantidade: doDia.length, status: doDia.map((item) => item.status) };
    });
  }, [dia, agendamentos]);

  const agendamentosDoDia = useMemo(() => agendamentos.filter((item) => item.data === dia), [agendamentos, dia]);

  /* ---------- Lista ---------- */
  const filtrados = useMemo(() => {
    const termo = semAcento(busca.trim());
    const lista = agendamentos.filter((item) => {
      if (periodo === "hoje" && item.data !== hoje) return false;
      if (periodo === "proximos" && item.data < hoje) return false;
      if (periodo === "passados" && item.data >= hoje) return false;
      if (statusFiltro && item.status !== statusFiltro) return false;
      if (!termo) return true;
      return semAcento(`${item.pacienteNome} ${item.servicos.map((servico) => servico.nome).join(" ")} ${item.observacoes}`).includes(termo);
    });
    // Passados: do mais recente para o mais antigo
    if (periodo === "passados") lista.reverse();
    return lista;
  }, [agendamentos, busca, periodo, statusFiltro, hoje]);

  const grupos = useMemo(() => {
    const mapa = new Map<string, Agendamento[]>();
    for (const item of filtrados) mapa.set(item.data, [...(mapa.get(item.data) ?? []), item]);
    return [...mapa.entries()];
  }, [filtrados]);

  const selecionadosVisiveis = filtrados.filter((item) => selecionados.has(item.id));
  const todosMarcados = filtrados.length > 0 && selecionadosVisiveis.length === filtrados.length;

  function alternar(id: string) {
    setSelecionados((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  /* ---------- Ações ---------- */
  function abrirNovo(sugestao?: { data: string; hora?: string }) {
    setForm({ aberto: true, modo: "novo", agendamento: null, sugestao: sugestao ?? { data: visao === "dia" ? dia : hoje } });
  }

  function abrir(agendamento: Agendamento, modo: ModoFormAgendamento = "editar") {
    setForm({ aberto: true, modo, agendamento, sugestao: null });
  }

  function mudarStatus(lista: Agendamento[], status: StatusAgendamento) {
    if (lista.length === 0) return;
    const anteriores = lista.map((item) => ({ id: item.id, status: item.status }));
    definirStatus(
      lista.map((item) => item.id),
      status,
    ).catch((erro: unknown) => notificar.falha(erro, "Não consegui salvar a mudança"));
    notificar.desfazer({
      titulo: lista.length === 1 ? `Consulta: ${STATUS[status].rotulo.toLowerCase()}` : `${plural(lista.length, "consulta")}: ${STATUS[status].rotulo.toLowerCase()}`,
      descricao: lista.length === 1 ? `${lista[0]!.pacienteNome} · ${lista[0]!.hora}` : nomesResumidos(lista.map((item) => item.pacienteNome)),
      icone: STATUS[status].icone,
      tom: TOM_DO_STATUS[status],
      duracao: 5000,
      aoDesfazer: () => Promise.all(anteriores.map((anterior) => definirStatus([anterior.id], anterior.status))),
      textoDesfeito: "Status anterior de volta!",
    });
  }

  /** Arrastou a consulta na linha do tempo (novo horário) ou esticou (nova duração). */
  function ajustar(agendamento: Agendamento, ajuste: AjusteAgendamento) {
    const antes = { hora: agendamento.hora, duracaoMinutos: agendamento.duracaoMinutos, remarcacoes: agendamento.remarcacoes };
    const mudouHora = ajuste.hora !== agendamento.hora;
    atualizarAgendamento(agendamento.id, {
      ...ajuste,
      remarcacoes: agendamento.remarcacoes + (mudouHora ? 1 : 0),
    }).catch((erro: unknown) => notificar.falha(erro, "Não consegui salvar a mudança"));
    notificar.desfazer({
      titulo: mudouHora ? `Remarcada: ${agendamento.hora} → ${ajuste.hora}` : `Duração: ${formatarDuracao(antes.duracaoMinutos)} → ${formatarDuracao(ajuste.duracaoMinutos)}`,
      descricao: agendamento.pacienteNome,
      icone: mudouHora ? CalendarClock : Clock,
      tom: "ouro",
      duracao: 5000,
      aoDesfazer: () => atualizarAgendamento(agendamento.id, antes),
      textoDesfeito: mudouHora ? `De volta para as ${agendamento.hora}` : "Duração anterior de volta!",
    });
  }

  function excluir(lista: Agendamento[]) {
    if (lista.length === 0) return;
    excluirAgendamentos(lista).catch((erro: unknown) => notificar.falha(erro, "Não consegui salvar a mudança"));
    setSelecionados((atual) => {
      const novo = new Set(atual);
      for (const item of lista) novo.delete(item.id);
      return novo;
    });
    notificar.desfazer({
      titulo: lista.length === 1 ? "Consulta excluída" : `${plural(lista.length, "consulta")} excluídas`,
      descricao: lista.length === 1 ? `${lista[0]!.pacienteNome} · ${lista[0]!.hora}` : nomesResumidos(lista.map((item) => item.pacienteNome)),
      aoDesfazer: () => restaurarAgendamentos(lista),
      textoDesfeito: lista.length === 1 ? "Consulta restaurada!" : "Consultas restauradas!",
    });
  }

  function confirmarPeloWhatsApp(agendamento: Agendamento) {
    const primeiro = agendamento.pacienteNome.split(" ")[0];
    const quando = agendamento.data === hoje ? "hoje" : agendamento.data === somarDias(hoje, 1) ? "amanhã" : `no dia ${isoParaDataBr(agendamento.data)}`;
    const mensagem = `Olá, ${primeiro}! Tudo bem? Passando para confirmar sua consulta ${quando} às ${agendamento.hora}. Podemos confirmar?`;
    abrirLink(linkWhatsApp(agendamento.pacienteTelefone, mensagem)).catch(() =>
      notificar.erro("Não consegui abrir o WhatsApp", { descricao: "Confira se o WhatsApp está instalado ou se o número está certo." }),
    );
  }

  const nomeDoDia = dataAmigavel(dia);

  /* ---------- PDF ---------- */
  const perfil = usePerfil();
  const listaPdf = selecionadosVisiveis.length > 0 ? selecionadosVisiveis : filtrados;
  const recortePdf =
    selecionadosVisiveis.length > 0
      ? `${plural(selecionadosVisiveis.length, "consulta")} ${selecionadosVisiveis.length === 1 ? "marcada" : "marcadas"}`
      : [PERIODOS.find((item) => item.valor === periodo)?.rotulo, statusFiltro && STATUS[statusFiltro].rotulo, busca.trim() && `busca "${busca.trim()}"`].filter(Boolean).join(" · ");
  const doDiaValidas = agendamentosDoDia.filter((item) => item.status !== "cancelado").length;

  return (
    <div className="space-y-5 pb-20">
      {/* ---------- Cabeçalho ---------- */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: SUAVE }}
        className="flex flex-wrap items-end justify-between gap-4"
      >
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Agendamento</h2>
          <p className="mt-1 text-sm text-texto-suave">Marque, confirme e acompanhe as consultas da clínica.</p>
        </div>
        <div className="flex flex-wrap gap-2">
        <BotaoGerarPdf
          opcoes={[
            {
              id: "dia",
              rotulo: "Agenda do dia",
              descricao: `${nomeDoDia} · ${doDiaValidas ? plural(doDiaValidas, "consulta") : "sem consultas"}`,
              icone: CalendarDays,
              bloqueio: carregando ? "Carregando a agenda..." : undefined,
              gerar: async () => (await import("@/utils/pdf/relatorios/agenda")).pdfAgendaDoDia(dia, agendamentos, assinaturaDoPerfil(perfil)),
            },
            {
              id: "lista",
              rotulo: selecionadosVisiveis.length > 0 ? "Consultas marcadas" : "Lista de consultas",
              descricao: `${plural(listaPdf.length, "consulta")} · ${recortePdf}`,
              icone: LayoutList,
              bloqueio: carregando ? "Carregando a agenda..." : listaPdf.length === 0 ? "Nenhuma consulta com esse filtro" : undefined,
              gerar: async () => (await import("@/utils/pdf/relatorios/agenda")).pdfListaDeAgendamentos(listaPdf, recortePdf, assinaturaDoPerfil(perfil)),
            },
          ]}
        />
        <button
          type="button"
          onClick={() => abrirNovo()}
          className="group inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-4.5 text-sm font-semibold text-fundo shadow-lg shadow-ouro/25 transition hover:shadow-ouro/40 hover:brightness-110 active:scale-[0.98]"
        >
          <CalendarPlus className="size-4.5 transition-transform group-hover:scale-110" strokeWidth={2.4} />
          Novo agendamento
          <kbd className="ml-1 hidden rounded-md bg-fundo/15 px-1.5 py-0.5 text-[10px] font-bold sm:inline">N</kbd>
        </button>
        </div>
      </motion.div>

      {/* ---------- Números ---------- */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <CartaoNumero
          rotulo="Hoje"
          valor={String(numeros.hoje)}
          apoio={numeros.hoje ? `${numeros.confirmadosHoje} confirmadas · ${formatarReais(numeros.previstoHoje)}` : "agenda livre"}
          icone={CalendarClock}
          cor="bg-ouro/12 text-ouro"
          atraso={0.05}
          carregando={carregando}
        />
        <CartaoNumero
          rotulo="Próximos 7 dias"
          valor={String(numeros.semana)}
          apoio="consultas marcadas"
          icone={CalendarDays}
          cor="bg-ciano/12 text-ciano"
          atraso={0.1}
          carregando={carregando}
        />
        <CartaoNumero
          rotulo="Este mês"
          valor={String(numeros.mes)}
          apoio={new Date().toLocaleDateString("pt-BR", { month: "long" })}
          icone={CalendarCheck}
          cor="bg-sucesso/12 text-sucesso"
          atraso={0.15}
          carregando={carregando}
        />
        <CartaoNumero
          rotulo="Faltas no mês"
          valor={String(numeros.faltasMes)}
          apoio={numeros.faltasMes ? `${numeros.taxaFaltas}% das consultas encerradas` : "nenhuma falta"}
          icone={CalendarX2}
          cor="bg-perigo/12 text-perigo"
          atraso={0.2}
          carregando={carregando}
        />
      </div>

      {/* ---------- Barra: visão + navegação ---------- */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex rounded-xl border border-borda bg-white/3 p-1" role="radiogroup" aria-label="Visualização">
          {(
            [
              { valor: "dia", rotulo: "Dia", icone: CalendarDays },
              { valor: "lista", rotulo: "Lista", icone: LayoutList },
            ] as const
          ).map(({ valor, rotulo, icone: Icone }) => (
            <button
              key={valor}
              type="button"
              role="radio"
              aria-checked={visao === valor}
              onClick={() => setVisao(valor)}
              className={cn(
                "relative flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors",
                visao === valor ? "text-fundo" : "text-texto-suave hover:text-texto",
              )}
            >
              {visao === valor && <motion.span layoutId="visao-agenda" transition={{ duration: 0.25, ease: SUAVE }} className="absolute inset-0 rounded-lg bg-ouro" />}
              <Icone className="relative size-3.5" />
              <span className="relative">{rotulo}</span>
            </button>
          ))}
        </div>

        {visao === "dia" ? (
          <>
            <div className="flex items-center gap-1">
              <BotaoIcone rotulo="Dia anterior (←)" icone={ChevronLeft} aoClicar={() => setDia(somarDias(dia, -1))} />
              <BotaoIcone rotulo="Próximo dia (→)" icone={ChevronRight} aoClicar={() => setDia(somarDias(dia, 1))} />
            </div>
            <button
              type="button"
              onClick={() => setDia(hoje)}
              disabled={dia === hoje}
              className="h-9 rounded-xl border border-borda-forte px-3.5 text-xs font-semibold text-texto-suave transition enabled:hover:border-ouro/40 enabled:hover:text-ouro disabled:opacity-40"
            >
              Hoje
            </button>
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={dia}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="ml-1 text-sm font-semibold first-letter:uppercase"
              >
                {dataPorExtenso(dia, true)}
              </motion.p>
            </AnimatePresence>
          </>
        ) : (
          <>
            <div className="group relative min-w-52 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-texto-apagado transition-colors group-focus-within:text-ciano" />
              <input
                ref={campoBusca}
                value={busca}
                onChange={(evento) => setBusca(evento.target.value)}
                onKeyDown={(evento) => evento.key === "Escape" && setBusca("")}
                placeholder="Buscar paciente ou procedimento..."
                aria-label="Buscar agendamento"
                className="h-10 w-full rounded-xl border border-borda-forte bg-white/3 pr-10 pl-10 text-sm transition outline-none placeholder:text-texto-apagado focus:border-ciano/60 focus:bg-white/5 focus:ring-4 focus:ring-ciano/10"
              />
              {busca && (
                <button
                  type="button"
                  aria-label="Limpar busca"
                  onClick={() => setBusca("")}
                  className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-texto-apagado hover:bg-white/8 hover:text-texto"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
            <div className="flex rounded-xl border border-borda bg-white/3 p-1" role="radiogroup" aria-label="Período">
              {PERIODOS.map((opcao) => (
                <button
                  key={opcao.valor}
                  type="button"
                  role="radio"
                  aria-checked={periodo === opcao.valor}
                  onClick={() => setPeriodo(opcao.valor)}
                  className={cn(
                    "relative rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                    periodo === opcao.valor ? "text-fundo" : "text-texto-suave hover:text-texto",
                  )}
                >
                  {periodo === opcao.valor && <motion.span layoutId="periodo-agenda" transition={{ duration: 0.25, ease: SUAVE }} className="absolute inset-0 rounded-lg bg-ouro" />}
                  <span className="relative">{opcao.rotulo}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* ================= VISÃO DIA ================= */}
      {visao === "dia" && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: SUAVE }} className="space-y-3">
          {/* Faixa da semana */}
          <div className="grid grid-cols-7 gap-1.5">
            {semana.map(({ data, quantidade, status }) => {
              const ativo = data === dia;
              const ehHoje = data === hoje;
              const objeto = deIso(data);
              return (
                <button
                  key={data}
                  type="button"
                  onClick={() => setDia(data)}
                  className={cn(
                    "relative flex flex-col items-center gap-0.5 rounded-2xl border px-1 py-2.5 transition",
                    ativo
                      ? "border-ouro/50 bg-ouro/10 shadow-[0_0_24px_-10px_rgb(245_196_81/0.7)]"
                      : "border-borda bg-superficie/70 hover:border-borda-forte hover:bg-white/4",
                    data < hoje && !ativo && "opacity-60",
                  )}
                >
                  <span className={cn("text-[10.5px] font-bold tracking-wider uppercase", ativo ? "text-ouro" : "text-texto-apagado")}>
                    {objeto.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")}
                  </span>
                  <span className={cn("text-lg leading-none font-bold tabular-nums", ehHoje && !ativo && "text-ciano")}>{objeto.getDate()}</span>
                  <span className="mt-1 flex h-1.5 items-center gap-0.5">
                    {status.slice(0, 5).map((item, indice) => (
                      <span key={indice} className={cn("size-1.5 rounded-full", STATUS[item].ponto)} />
                    ))}
                    {quantidade > 5 && <span className="text-[9px] font-bold text-texto-apagado">+</span>}
                  </span>
                  {ehHoje && <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-ciano shadow-[0_0_8px_rgb(34_211_238/0.9)]" />}
                </button>
              );
            })}
          </div>

          {/* Resumo do dia */}
          <div className="flex flex-wrap items-center gap-2 text-xs text-texto-suave">
            <span className="font-semibold text-texto">{nomeDoDia}</span>
            <span className="text-texto-apagado">·</span>
            <span>{agendamentosDoDia.filter((item) => item.status !== "cancelado").length} consultas</span>
            {ORDEM_STATUS.map((status) => {
              const quantidade = agendamentosDoDia.filter((item) => item.status === status).length;
              if (!quantidade) return null;
              return (
                <span key={status} className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-px text-[11px] font-semibold", STATUS[status].pilula)}>
                  {quantidade} {STATUS[status].rotulo.toLowerCase()}
                </span>
              );
            })}
            <span className="ml-auto hidden text-texto-apagado md:inline">← → troca o dia · arraste uma consulta para mudar o horário · puxe a borda de baixo para mudar a duração</span>
          </div>

          {carregando ? (
            <div className="h-96 animate-pulse rounded-2xl border border-borda bg-superficie/60" />
          ) : (
            <LinhaDoTempo
              data={dia}
              agendamentos={agendamentosDoDia}
              destaque={destaque}
              aoAbrir={(agendamento) => abrir(agendamento)}
              aoNovo={(hora) => abrirNovo({ data: dia, hora })}
              aoMudarStatus={(agendamento, status) => mudarStatus([agendamento], status)}
              aoRemarcar={(agendamento) => abrir(agendamento, "remarcar")}
              aoConfirmarWhatsApp={confirmarPeloWhatsApp}
              aoAjustar={ajustar}
            />
          )}
        </motion.div>
      )}

      {/* ================= VISÃO LISTA ================= */}
      {visao === "lista" && (
        <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: SUAVE }} className="space-y-3">
          {/* Filtro por status */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStatusFiltro(null)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold transition",
                statusFiltro === null ? "border-ouro/50 bg-ouro/15 text-ouro-claro" : "border-borda bg-white/3 text-texto-suave hover:text-texto",
              )}
            >
              Todos os status
            </button>
            {ORDEM_STATUS.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFiltro(statusFiltro === status ? null : status)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition",
                  statusFiltro === status ? STATUS[status].pilula : "border-borda bg-white/3 text-texto-suave hover:text-texto",
                )}
              >
                <span className={cn("size-1.5 rounded-full", STATUS[status].ponto)} />
                {STATUS[status].rotulo}
              </button>
            ))}
            {filtrados.length > 0 && (
              <span className="ml-auto flex items-center gap-2">
                <CaixaSelecao
                  rotulo={todosMarcados ? "Desmarcar todos" : "Selecionar todos"}
                  checked={todosMarcados}
                  onChange={() => setSelecionados(todosMarcados ? new Set() : new Set(filtrados.map((item) => item.id)))}
                />
              </span>
            )}
          </div>

          {carregando ? (
            <div className="h-64 animate-pulse rounded-2xl border border-borda bg-superficie/60" />
          ) : filtrados.length === 0 ? (
            <div className="grid place-items-center gap-3 rounded-2xl border border-borda bg-superficie/80 px-6 py-16 text-center">
              <span className="grid size-14 place-items-center rounded-2xl border border-borda bg-white/4 text-texto-suave">
                {agendamentos.length ? <SearchX className="size-6" /> : <CalendarPlus className="size-6" />}
              </span>
              <div>
                <p className="text-sm font-semibold">{agendamentos.length ? "Nada por aqui" : "Nenhuma consulta marcada ainda"}</p>
                <p className="mt-0.5 text-xs text-texto-suave">
                  {agendamentos.length ? "Troque o período, o status ou a busca." : "Comece marcando a primeira consulta."}
                </p>
              </div>
              {!agendamentos.length && (
                <button
                  type="button"
                  onClick={() => abrirNovo()}
                  className="inline-flex items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-4 py-2.5 text-sm font-semibold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110"
                >
                  <CalendarPlus className="size-4" /> Novo agendamento
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {grupos.map(([data, itens], indiceGrupo) => (
                <motion.div
                  key={data}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: Math.min(indiceGrupo, 6) * 0.04 }}
                  className="overflow-hidden rounded-2xl border border-borda bg-superficie/80 backdrop-blur-sm"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setDia(data);
                      setVisao("dia");
                    }}
                    className="flex w-full items-center gap-3 border-b border-borda bg-white/2 px-4 py-2.5 text-left transition hover:bg-white/4"
                    title="Ver este dia na agenda"
                  >
                    <span className={cn("text-sm font-bold", data === hoje ? "text-ciano" : "text-texto")}>{dataAmigavel(data)}</span>
                    <span className="text-xs text-texto-apagado first-letter:uppercase">{dataPorExtenso(data, true)}</span>
                    <span className="ml-auto text-xs text-texto-apagado">{plural(itens.length, "consulta")}</span>
                  </button>
                  <ul className="divide-y divide-borda">
                    {itens.map((item) => {
                      const marcado = selecionados.has(item.id);
                      return (
                        <li
                          key={item.id}
                          className={cn(
                            "group relative grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 transition-colors md:grid-cols-[auto_5.5rem_minmax(0,1fr)_8rem_7.5rem_auto]",
                            marcado ? "bg-ouro/6" : "hover:bg-white/3",
                            destaque === item.id && "animate-pulse bg-sucesso/8",
                          )}
                        >
                          {marcado && <span className="absolute inset-y-0 left-0 w-0.5 bg-ouro" />}
                          <CaixaSelecao rotulo={`Selecionar ${item.pacienteNome}`} rotuloOculto checked={marcado} onChange={() => alternar(item.id)} />

                          <span className="flex flex-col">
                            <span className="text-sm font-bold tabular-nums">{item.hora}</span>
                            <span className="hidden text-[11px] text-texto-apagado tabular-nums md:block">
                              até {minutosParaHora(horaParaMinutos(item.hora) + item.duracaoMinutos)}
                            </span>
                          </span>

                          <button type="button" onClick={() => abrir(item)} className="flex min-w-0 items-center gap-3 text-left">
                            <AvatarPaciente nome={item.pacienteNome} tamanho="p" inativo={item.status === "cancelado"} />
                            <span className="min-w-0">
                              <span className={cn("block truncate text-sm font-semibold group-hover:text-ouro-claro", item.status === "cancelado" && "line-through opacity-70")}>
                                {item.pacienteNome}
                              </span>
                              <span className="block truncate text-xs text-texto-apagado">
                                {item.servicos.map((servico) => servico.nome).join(" · ") || "Sem procedimento"}
                                {item.remarcacoes > 0 && ` · remarcada ${item.remarcacoes}x`}
                              </span>
                            </span>
                          </button>

                          <span className="hidden text-right text-[13px] font-semibold text-ouro-claro tabular-nums md:block">
                            {formatarReais(valorDoAgendamento(item))}
                            <span className="block text-[11px] font-normal text-texto-apagado">{formatarDuracao(item.duracaoMinutos)}</span>
                          </span>

                          <span className="hidden md:block">
                            <MenuStatus status={item.status} aoMudar={(status) => mudarStatus([item], status)} />
                          </span>

                          <div className="flex justify-end gap-0.5">
                            {item.pacienteTelefone && (
                              <BotaoAcao rotulo="Pedir confirmação no WhatsApp" icone={MessageCircle} cor="hover:bg-sucesso/12 hover:text-sucesso" aoClicar={() => confirmarPeloWhatsApp(item)} />
                            )}
                            <BotaoAcao rotulo="Remarcar" icone={Repeat} cor="hover:bg-aviso/12 hover:text-aviso" aoClicar={() => abrir(item, "remarcar")} />
                            <BotaoAcao rotulo="Editar" icone={PencilLine} cor="hover:bg-ouro/12 hover:text-ouro" aoClicar={() => abrir(item)} />
                            <BotaoAcao rotulo="Excluir" icone={Trash2} cor="hover:bg-perigo/12 hover:text-perigo" aoClicar={() => setParaExcluir([item])} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </motion.div>
              ))}
              <p className="text-center text-xs text-texto-apagado">
                {plural(filtrados.length, "consulta")} · {formatarReais(filtrados.filter((item) => item.status !== "cancelado").reduce((soma, item) => soma + valorDoAgendamento(item), 0))} em procedimentos
              </p>
            </div>
          )}
        </motion.section>
      )}

      {/* ---------- Barra de ações em massa ---------- */}
      <AnimatePresence>
        {visao === "lista" && selecionadosVisiveis.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.96 }}
            transition={{ duration: 0.28, ease: SUAVE }}
            className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-borda-forte bg-elevado/95 p-1.5 pl-4 shadow-2xl shadow-black/60 backdrop-blur-xl"
          >
            <span className="mr-2 text-sm font-semibold whitespace-nowrap">
              <span className="text-ouro tabular-nums">{selecionadosVisiveis.length}</span> {selecionadosVisiveis.length === 1 ? "selecionada" : "selecionadas"}
            </span>
            <BotaoMassa icone={ThumbsUp} rotulo="Confirmar" aoClicar={() => mudarStatus(selecionadosVisiveis, "confirmado")} />
            <BotaoMassa icone={CircleCheckBig} rotulo="Finalizar" aoClicar={() => mudarStatus(selecionadosVisiveis, "finalizado")} />
            <BotaoMassa icone={Clock} rotulo="Faltou" aoClicar={() => mudarStatus(selecionadosVisiveis, "faltou")} />
            <BotaoMassa icone={Trash2} rotulo="Excluir" perigo aoClicar={() => setParaExcluir(selecionadosVisiveis)} />
            <button
              type="button"
              onClick={() => setSelecionados(new Set())}
              aria-label="Limpar seleção"
              title="Limpar seleção"
              className="grid size-9 place-items-center rounded-xl text-texto-apagado transition hover:bg-white/8 hover:text-texto"
            >
              <X className="size-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <FormAgendamento
        aberto={form.aberto}
        modo={form.modo}
        agendamento={form.agendamento}
        sugestao={form.sugestao}
        pacientes={pacientes}
        servicos={servicos}
        agendamentos={agendamentos}
        aoFechar={() => setForm((atual) => ({ ...atual, aberto: false }))}
        aoSalvar={(id, data) => {
          setDestaque(id);
          if (visao === "dia") setDia(data);
        }}
      />

      {/* ---------- Confirmar exclusão ---------- */}
      <AlertDialog.Root open={paraExcluir !== null} onOpenChange={(aberto) => !aberto && setParaExcluir(null)}>
        <AnimatePresence>
          {paraExcluir && (
            <AlertDialog.Portal forceMount>
              <AlertDialog.Overlay asChild>
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-60 bg-black/60 backdrop-blur-sm" />
              </AlertDialog.Overlay>
              <AlertDialog.Content asChild>
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.2, ease: SUAVE }}
                  className="fixed top-1/2 left-1/2 z-60 w-[min(24rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-borda-forte bg-elevado p-6 shadow-2xl shadow-black/60"
                >
                  <span className="grid size-12 place-items-center rounded-2xl border border-perigo/25 bg-perigo/10 text-perigo">
                    <Trash2 className="size-5" />
                  </span>
                  <AlertDialog.Title className="mt-4 text-lg font-semibold tracking-tight">
                    {paraExcluir.length === 1 ? "Excluir esta consulta?" : `Excluir ${plural(paraExcluir.length, "consulta")}?`}
                  </AlertDialog.Title>
                  <AlertDialog.Description className="mt-1 text-sm text-texto-suave">
                    {paraExcluir.length === 1 && `${paraExcluir[0]!.pacienteNome} · ${dataAmigavel(paraExcluir[0]!.data)} às ${paraExcluir[0]!.hora}. `}
                    Você ainda pode desfazer pela notificação.
                    <span className="mt-2 block text-xs text-texto-apagado">Dica: se o paciente desmarcou, prefira o status "Cancelado" — fica no histórico.</span>
                  </AlertDialog.Description>
                  <div className="mt-6 flex gap-3">
                    <AlertDialog.Cancel className="h-11 flex-1 rounded-xl border border-borda-forte bg-white/3 text-sm font-semibold transition hover:bg-white/6">Cancelar</AlertDialog.Cancel>
                    <AlertDialog.Action
                      onClick={() => excluir(paraExcluir)}
                      className="h-11 flex-1 rounded-xl bg-perigo text-sm font-semibold text-white shadow-lg shadow-perigo/25 transition hover:brightness-110"
                    >
                      Excluir
                    </AlertDialog.Action>
                  </div>
                </motion.div>
              </AlertDialog.Content>
            </AlertDialog.Portal>
          )}
        </AnimatePresence>
      </AlertDialog.Root>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Botões                                                              */
/* ------------------------------------------------------------------ */

function BotaoIcone({ rotulo, icone: Icone, aoClicar }: { rotulo: string; icone: LucideIcon; aoClicar: () => void }) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      aria-label={rotulo}
      title={rotulo}
      className="grid size-9 place-items-center rounded-xl border border-borda-forte text-texto-suave transition hover:border-ouro/40 hover:text-ouro"
    >
      <Icone className="size-4.5" />
    </button>
  );
}

function BotaoAcao({ rotulo, icone: Icone, cor, aoClicar }: { rotulo: string; icone: LucideIcon; cor: string; aoClicar: () => void }) {
  return (
    <button type="button" onClick={aoClicar} aria-label={rotulo} title={rotulo} className={cn("grid size-8 place-items-center rounded-lg text-texto-apagado transition", cor)}>
      <Icone className="size-4" />
    </button>
  );
}

function BotaoMassa({ rotulo, icone: Icone, perigo = false, aoClicar }: { rotulo: string; icone: LucideIcon; perigo?: boolean; aoClicar: () => void }) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold transition",
        perigo ? "bg-perigo/12 text-perigo hover:bg-perigo/20" : "text-texto-suave hover:bg-white/8 hover:text-texto",
      )}
    >
      <Icone className="size-4" />
      {rotulo}
    </button>
  );
}
