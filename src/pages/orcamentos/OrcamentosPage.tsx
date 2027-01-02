import { useEffect, useMemo, useRef, useState } from "react";
import { DropdownMenu } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import {
  CalendarClock,
  ChevronDown,
  ChevronRight,
  CircleDollarSign,
  CircleX,
  Copy,
  EllipsisVertical,
  FileDown,
  FileClock,
  FileText,
  ListChecks,
  PencilLine,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  Trash2,
  TrendingUp,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router";
import {
  calcularTotais,
  DICA_STATUS,
  ETAPAS,
  FORMA_POR_ID,
  novoIdItem,
  numeroDoOrcamento,
  recebimentoDe,
  SITUACOES,
  situacaoDe,
  textoPagamento,
  TODOS_STATUS,
  type SituacaoOrcamento,
  type StatusOrcamento,
  type TipoOrcamento,
} from "@/constants/orcamentos";
import { IconeDente } from "@/components/ui/IconeDente";
import { BotaoGerarPdf } from "@/components/ui/BotaoGerarPdf";
import { CaixaSelecao } from "@/components/ui/CaixaSelecao";
import { AvatarPaciente } from "@/pages/pacientes/components/AvatarPaciente";
import { excluirOrcamentos, mudarStatus, restaurarOrcamentos, voltarStatus, type Orcamento } from "@/services/orcamentos.service";
import { useOrcamentos } from "@/stores/orcamentos.store";
import { usePacientes } from "@/stores/pacientes.store";
import { usePerfil } from "@/stores/perfil.store";
import { apenasNumeros, isoParaDataBr } from "@/utils/brasil";
import { cn } from "@/utils/classes";
import { hojeIso, somarDias } from "@/utils/datas";
import { formatarReais } from "@/utils/dinheiro";
import { nomesResumidos, notificar } from "@/utils/notificar";
import { FormOrcamento, type InicioOrcamento } from "./components/FormOrcamento";
import { baixarPdf } from "@/services/envioPdf.service";
import { enviarPdfComAviso } from "@/utils/enviarPdfComAviso";
import { gerarPdfOrcamento } from "@/utils/pdf/orcamento.pdf";
import { assinaturaDoPerfil, imprimirOrcamentos, legendaDoOrcamento, type DocumentoOrcamento } from "./documento";
import { semAcento } from "./itens";

const SUAVE = [0.22, 1, 0.36, 1] as const;
type Filtro = "todos" | SituacaoOrcamento;
type FiltroTipo = "todos" | TipoOrcamento;

/** Rótulo da ação de mudar para cada etapa (menus e notificações). */
const ACAO_STATUS: Record<StatusOrcamento, { menu: string; feito: string }> = {
  pendente: { menu: "Reabrir (em aberto)", feito: "reaberto" },
  analise: { menu: "Em análise", feito: "em análise" },
  aprovado: { menu: "Fechar (em tratamento)", feito: "fechado" },
  concluido: { menu: "Concluir tratamento", feito: "concluído" },
  recusado: { menu: "Recusado", feito: "recusado" },
};

/** Lista de orçamentos com números do mês, filtros e ações em massa. */
export function OrcamentosPage() {
  const navegar = useNavigate();
  const [parametros, setParametros] = useSearchParams();
  const { carregando, orcamentos } = useOrcamentos();
  const { pacientes } = usePacientes();
  const perfil = usePerfil();

  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [filtroTipo, setFiltroTipo] = useState<FiltroTipo>("todos");
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [modoSelecao, setModoSelecao] = useState(false);
  const [formAberto, setFormAberto] = useState(false);
  const [editando, setEditando] = useState<Orcamento | null>(null);
  const [inicio, setInicio] = useState<InicioOrcamento | undefined>(undefined);
  const [destaque, setDestaque] = useState<string | null>(null);
  const campoBusca = useRef<HTMLInputElement>(null);

  const hoje = hojeIso();
  const comSituacao = useMemo(() => orcamentos.map((orcamento) => ({ orcamento, situacao: situacaoDe(orcamento.status, orcamento.validade, hoje), totais: calcularTotais(orcamento.itens, orcamento.desconto, orcamento.pagamento) })), [orcamentos, hoje]);

  /* ---------- Funil: em aberto → em análise → fechado → concluído ---------- */
  const numeros = useMemo(() => {
    const etapa = (situacao: SituacaoOrcamento) => {
      const itens = comSituacao.filter((item) => item.situacao === situacao);
      return { qtd: itens.length, valor: itens.reduce((soma, item) => soma + item.totais.total, 0) };
    };
    const limite = somarDias(hoje, -90);
    const decididos = comSituacao.filter((item) => ["aprovado", "concluido", "recusado"].includes(item.situacao) && (item.orcamento.criadoEm ? item.orcamento.criadoEm.toISOString().slice(0, 10) >= limite : true));
    const fechados = decididos.filter((item) => item.situacao !== "recusado").length;
    const vencendo = comSituacao.filter((item) => (item.situacao === "pendente" || item.situacao === "analise") && item.orcamento.validade <= somarDias(hoje, 7));
    const aReceber = comSituacao
      .filter((item) => (item.situacao === "aprovado" || item.situacao === "concluido") && item.orcamento.pagarPorProcedimento)
      .reduce((soma, item) => soma + recebimentoDe(item.orcamento.itens, item.totais).aReceber, 0);
    return {
      etapas: Object.fromEntries(ETAPAS.map((status) => [status, etapa(status)])) as Record<StatusOrcamento, { qtd: number; valor: number }>,
      recusado: etapa("recusado"),
      vencido: etapa("vencido"),
      taxa: decididos.length ? Math.round((fechados / decididos.length) * 100) : null,
      decididos: decididos.length,
      vencendo: vencendo.length,
      aReceber,
    };
  }, [comSituacao, hoje]);

  const contagem = useMemo(() => {
    const mapa: Record<Filtro, number> = { todos: 0, pendente: 0, analise: 0, aprovado: 0, concluido: 0, recusado: 0, vencido: 0 };
    for (const item of comSituacao) {
      if (filtroTipo !== "todos" && item.orcamento.tipo !== filtroTipo) continue;
      mapa.todos += 1;
      mapa[item.situacao] += 1;
    }
    return mapa;
  }, [comSituacao, filtroTipo]);

  /* ---------- Filtro ---------- */
  const lista = useMemo(() => {
    const termo = semAcento(busca.trim());
    const digitos = apenasNumeros(busca);
    return comSituacao.filter(({ orcamento, situacao }) => {
      if (filtro !== "todos" && situacao !== filtro) return false;
      if (filtroTipo !== "todos" && orcamento.tipo !== filtroTipo) return false;
      if (!termo) return true;
      if (semAcento(`${orcamento.pacienteNome} ${numeroDoOrcamento(orcamento.id, orcamento.criadoEm)} ${orcamento.itens.map((item) => item.descricao).join(" ")}`).includes(termo)) return true;
      return digitos.length >= 3 && apenasNumeros(`${orcamento.pacienteCpf} ${orcamento.pacienteTelefone}`).includes(digitos);
    });
  }, [comSituacao, filtro, filtroTipo, busca]);

  const escolhidos = orcamentos.filter((orcamento) => selecionados.has(orcamento.id));

  /* ---------- Links: ?novo=1&paciente=ID&plano=1  ·  ?orcamento=ID ---------- */
  useEffect(() => {
    if (carregando) return;
    const abrirId = parametros.get("orcamento");
    const novo = parametros.get("novo");
    if (novo === "odontograma") abrirNovo({ pacienteId: parametros.get("paciente") ?? undefined, tipo: "odontograma" });
    else if (novo) abrirNovo({ pacienteId: parametros.get("paciente") ?? undefined, comPlano: parametros.get("plano") === "1" });
    else if (abrirId) {
      const alvo = orcamentos.find((orcamento) => orcamento.id === abrirId);
      if (alvo) abrirEdicao(alvo);
    } else return;
    setParametros({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parametros, carregando]);

  // Destaque some depois de um tempo
  useEffect(() => {
    if (!destaque) return;
    document.getElementById(`orcamento-${destaque}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    const tempo = window.setTimeout(() => setDestaque(null), 2400);
    return () => window.clearTimeout(tempo);
  }, [destaque]);

  /* ---------- Teclado: N = novo, / = buscar, Esc = sair da seleção ---------- */
  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      const alvo = evento.target as HTMLElement;
      if (formAberto || alvo.closest("input, textarea, [contenteditable], [role=dialog]")) return;
      if (evento.key.toLowerCase() === "n" && !evento.ctrlKey && !evento.metaKey) {
        evento.preventDefault();
        abrirNovo();
      } else if (evento.key === "/") {
        evento.preventDefault();
        campoBusca.current?.focus();
      } else if (evento.key === "Escape" && modoSelecao) sairDaSelecao();
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  });

  /* ---------- Ações ---------- */
  function abrirNovo(dados?: InicioOrcamento) {
    setEditando(null);
    setInicio(dados);
    setFormAberto(true);
  }
  function abrirEdicao(orcamento: Orcamento) {
    setEditando(orcamento);
    setInicio(undefined);
    setFormAberto(true);
  }
  function duplicar(orcamento: Orcamento) {
    abrirNovo({ pacienteId: orcamento.pacienteId, itens: orcamento.itens.map((item) => ({ ...item, id: novoIdItem(), pagoEm: "" })), desconto: orcamento.desconto, pagamento: orcamento.pagamento, observacoes: orcamento.observacoes, tipo: orcamento.tipo });
  }
  function sairDaSelecao() {
    setModoSelecao(false);
    setSelecionados(new Set());
  }

  const assinatura = assinaturaDoPerfil(perfil);
  function documentoDe(orcamento: Orcamento): DocumentoOrcamento {
    const paciente = pacientes.find((item) => item.id === orcamento.pacienteId);
    return {
      numero: numeroDoOrcamento(orcamento.id, orcamento.criadoEm),
      criadoEm: orcamento.criadoEm,
      validade: orcamento.validade,
      situacao: situacaoDe(orcamento.status, orcamento.validade),
      paciente: { nome: paciente?.nome ?? orcamento.pacienteNome, cpf: paciente?.cpf ?? orcamento.pacienteCpf, telefone: paciente?.telefone ?? orcamento.pacienteTelefone, email: paciente?.email ?? "" },
      itens: orcamento.itens,
      desconto: orcamento.desconto,
      pagamento: orcamento.pagamento,
      observacoes: orcamento.observacoes,
    };
  }
  const imprimir = (lista: Orcamento[]) => imprimirOrcamentos(lista.map(documentoDe), assinatura);
  async function baixarPdfDe(orcamento: Orcamento) {
    try {
      const { pdf, nome } = await gerarPdfOrcamento(documentoDe(orcamento), assinatura);
      baixarPdf(pdf, nome); // baixarPdf já avisa "PDF salvo em Downloads"
    } catch (erro) {
      notificar.falha(erro, "Não consegui gerar o PDF");
    }
  }
  /** Manda o PDF do orçamento pelo WhatsApp (direto ou pelo WhatsApp do computador). */
  async function enviar(orcamento: Orcamento) {
    try {
      const documento = documentoDe(orcamento);
      const { pdf, nome } = await gerarPdfOrcamento(documento, assinatura);
      await enviarPdfComAviso(
        { paciente: { id: orcamento.pacienteId, nome: documento.paciente.nome, telefone: documento.paciente.telefone }, pdf, nomeArquivo: nome, legenda: legendaDoOrcamento(documento, perfil.clinica) },
        { rotulo: "Orçamento", aoVerConversa: () => navegar(`/chat?paciente=${encodeURIComponent(orcamento.pacienteId)}`) },
      );
    } catch (erro) {
      notificar.falha(erro, "Não consegui gerar o PDF");
    }
  }

  function trocarStatus(lista: Orcamento[], status: StatusOrcamento) {
    const mudando = lista.filter((orcamento) => orcamento.status !== status);
    if (mudando.length === 0) return;
    mudarStatus(mudando, status).catch((erro: unknown) => notificar.falha(erro, "Não consegui mudar a situação"));
    const visual = SITUACOES[status];
    notificar.desfazer({
      titulo: mudando.length === 1 ? `Orçamento ${ACAO_STATUS[status].feito}` : `${mudando.length} orçamentos: ${visual.rotulo.toLowerCase()}`,
      descricao: nomesResumidos(mudando.map((orcamento) => orcamento.pacienteNome)),
      icone: visual.icone,
      tom: status === "aprovado" || status === "concluido" ? "sucesso" : status === "recusado" ? "perigo" : "aviso",
      aoDesfazer: () => voltarStatus(mudando),
      textoDesfeito: "Situação anterior de volta",
    });
    sairDaSelecao();
  }

  function excluir(lista: Orcamento[]) {
    if (lista.length === 0) return;
    excluirOrcamentos(lista).catch((erro: unknown) => notificar.falha(erro, "Não consegui excluir"));
    notificar.desfazer({
      titulo: lista.length === 1 ? "Orçamento excluído" : `${lista.length} orçamentos excluídos`,
      descricao: nomesResumidos(lista.map((orcamento) => orcamento.pacienteNome)),
      aoDesfazer: () => restaurarOrcamentos(lista),
      textoDesfeito: lista.length === 1 ? "Orçamento de volta" : "Orçamentos de volta",
    });
    sairDaSelecao();
  }

  function alternar(id: string) {
    setSelecionados((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }
  const todosMarcados = lista.length > 0 && lista.every(({ orcamento }) => selecionados.has(orcamento.id));

  const FILTROS: { id: Filtro; rotulo: string }[] = [
    { id: "todos", rotulo: "Todos" },
    { id: "pendente", rotulo: "Em aberto" },
    { id: "analise", rotulo: "Em análise" },
    { id: "aprovado", rotulo: "Fechados" },
    { id: "concluido", rotulo: "Concluídos" },
    { id: "recusado", rotulo: "Recusados" },
    { id: "vencido", rotulo: "Vencidos" },
  ];

  /* ---------- PDF ---------- */
  const marcadosPdf = lista.filter(({ orcamento }) => selecionados.has(orcamento.id));
  const listaPdf = marcadosPdf.length > 0 ? marcadosPdf : lista;
  const recortePdf =
    marcadosPdf.length > 0
      ? `${marcadosPdf.length} ${marcadosPdf.length === 1 ? "orçamento marcado" : "orçamentos marcados"}`
      : [filtro === "todos" ? "Todos os orçamentos" : FILTROS.find((item) => item.id === filtro)?.rotulo, busca.trim() && `busca "${busca.trim()}"`].filter(Boolean).join(" · ");

  return (
    <div className="space-y-5 pb-24">
      {/* ---------- Cabeçalho ---------- */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: SUAVE }} className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Orçamentos</h2>
          <p className="mt-1 text-sm text-texto-suave">Do odontograma ou avulsos · acompanhe cada um de “em aberto” até “concluído” e o que já foi pago.</p>
        </div>
        <div className="flex flex-wrap gap-2">
        <BotaoGerarPdf
          opcoes={[
            {
              id: "lista",
              rotulo: "Relatório de orçamentos",
              descricao: `${listaPdf.length} ${listaPdf.length === 1 ? "orçamento" : "orçamentos"} · ${recortePdf}`,
              icone: FileText,
              bloqueio: carregando ? "Carregando os orçamentos..." : listaPdf.length === 0 ? "Nenhum orçamento nesta lista" : undefined,
              gerar: async () => (await import("@/utils/pdf/relatorios/orcamentos")).pdfListaDeOrcamentos(listaPdf, recortePdf, assinatura),
            },
            {
              id: "completo",
              rotulo: "Orçamento completo",
              descricao: marcadosPdf.length === 1 ? `${marcadosPdf[0]!.orcamento.pacienteNome} · com os procedimentos e valores` : undefined,
              icone: FileDown,
              bloqueio: marcadosPdf.length === 1 ? undefined : marcadosPdf.length > 1 ? "Marque só um orçamento (ou use o menu ⋮ de cada um)" : "Clique em Selecionar e marque um orçamento",
              gerar: () => gerarPdfOrcamento(documentoDe(marcadosPdf[0]!.orcamento), assinatura),
            },
          ]}
        />
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={() => abrirNovo()}
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-4 text-sm font-semibold text-fundo shadow-lg shadow-ouro/20 transition hover:brightness-110"
        >
          <Plus className="size-4.5" /> Novo orçamento
          <kbd className="ml-1 hidden rounded-md bg-fundo/15 px-1.5 py-0.5 text-[10px] font-bold sm:inline">N</kbd>
        </motion.button>
        </div>
      </motion.div>

      {/* ---------- Funil da clínica ---------- */}
      <section aria-label="Orçamentos da clínica por etapa" className="space-y-3">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-0">
          {ETAPAS.map((status, indice) => {
            const visual = SITUACOES[status];
            const dados = numeros.etapas[status];
            const ativo = filtro === status;
            return (
              <div key={status} className="relative flex items-stretch">
                <motion.button
                  type="button"
                  onClick={() => setFiltro(ativo ? "todos" : status)}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.05 * indice, ease: SUAVE }}
                  whileHover={{ y: -2 }}
                  aria-pressed={ativo}
                  title={DICA_STATUS[status]}
                  className={cn(
                    "relative min-w-0 flex-1 overflow-hidden rounded-2xl border p-4 text-left transition-colors lg:mx-1.5",
                    ativo ? cn(visual.borda, visual.fundo) : "border-borda bg-superficie/60 hover:border-borda-forte",
                  )}
                >
                  <span aria-hidden className={cn("absolute inset-x-0 top-0 h-0.5", visual.ponto)} />
                  <span className="flex items-center gap-2">
                    <span className={cn("grid size-8 shrink-0 place-items-center rounded-xl", visual.fundo, visual.texto)}>
                      <visual.icone className="size-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[10.5px] font-bold tracking-[0.12em] text-texto-apagado uppercase">Etapa {indice + 1}</span>
                      <span className="block truncate text-[13px] font-semibold">{visual.rotulo}</span>
                    </span>
                    <span className={cn("ml-auto rounded-full px-2 py-0.5 text-[12px] font-bold tabular-nums", visual.fundo, visual.texto)}>{carregando ? "…" : dados.qtd}</span>
                  </span>
                  {carregando ? <span className="mt-3 block h-6 w-24 animate-pulse rounded-lg bg-white/6" /> : <span className="mt-3 block truncate text-[20px] font-bold tracking-tight tabular-nums">{formatarReais(dados.valor)}</span>}
                  <span className="mt-0.5 block truncate text-[11.5px] text-texto-apagado">{DICA_STATUS[status]}</span>
                </motion.button>
                {indice < ETAPAS.length - 1 && (
                  <span aria-hidden className="pointer-events-none absolute top-1/2 -right-2.5 z-10 hidden size-5 -translate-y-1/2 place-items-center rounded-full border border-borda-forte bg-fundo text-texto-apagado lg:grid">
                    <ChevronRight className="size-3" />
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-2">
          <Pilula icone={SITUACOES.recusado.icone} cor={SITUACOES.recusado.texto} rotulo="Recusados" valor={`${numeros.recusado.qtd} · ${formatarReais(numeros.recusado.valor)}`} ativo={filtro === "recusado"} aoClicar={() => setFiltro(filtro === "recusado" ? "todos" : "recusado")} />
          <Pilula icone={SITUACOES.vencido.icone} cor="text-texto-suave" rotulo="Vencidos" valor={`${numeros.vencido.qtd} · ${formatarReais(numeros.vencido.valor)}`} ativo={filtro === "vencido"} aoClicar={() => setFiltro(filtro === "vencido" ? "todos" : "vencido")} />
          <Pilula icone={TrendingUp} cor="text-ciano" rotulo="Taxa de fechamento" valor={numeros.taxa === null ? "—" : `${numeros.taxa}% (90 dias)`} />
          {numeros.vencendo > 0 && <Pilula icone={CalendarClock} cor="text-aviso" rotulo="Vencem em 7 dias" valor={String(numeros.vencendo)} />}
          {numeros.aReceber > 0 && <Pilula icone={CircleDollarSign} cor="text-sucesso" rotulo="A receber (por procedimento)" valor={formatarReais(numeros.aReceber)} />}
        </div>
      </section>

      {/* ---------- Barra ---------- */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="group relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-texto-apagado transition-colors group-focus-within:text-ouro" />
          <input
            ref={campoBusca}
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            onKeyDown={(evento) => evento.key === "Escape" && setBusca("")}
            placeholder="Buscar paciente, número ou procedimento..."
            aria-label="Buscar orçamento"
            className="h-10 w-full rounded-xl border border-borda-forte bg-white/3 pr-10 pl-10 text-sm transition outline-none placeholder:text-texto-apagado focus:border-ouro/50 focus:ring-4 focus:ring-ouro/10"
          />
          {busca ? (
            <button type="button" onClick={() => setBusca("")} aria-label="Limpar busca" className="absolute top-1/2 right-2.5 grid size-6 -translate-y-1/2 place-items-center rounded-md text-texto-apagado hover:text-texto">
              <X className="size-3.5" />
            </button>
          ) : (
            <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded-md border border-borda px-1.5 text-[10px] text-texto-apagado sm:block">/</kbd>
          )}
        </div>
        <div className="flex h-10 items-center rounded-xl border border-borda bg-white/3 p-1" role="radiogroup" aria-label="Tipo de orçamento">
          {(
            [
              { id: "todos", rotulo: "Todos" },
              { id: "odontograma", rotulo: "Odontograma" },
              { id: "avulso", rotulo: "Avulsos" },
            ] as const
          ).map((opcao) => (
            <button
              key={opcao.id}
              type="button"
              role="radio"
              aria-checked={filtroTipo === opcao.id}
              onClick={() => setFiltroTipo(opcao.id)}
              className={cn("relative h-full rounded-lg px-3 text-[12.5px] font-semibold transition-colors", filtroTipo === opcao.id ? "text-texto" : "text-texto-suave hover:text-texto")}
            >
              {filtroTipo === opcao.id && <motion.span layoutId="tipo-orcamentos" transition={{ duration: 0.22, ease: SUAVE }} className="absolute inset-0 rounded-lg bg-white/8" />}
              <span className="relative inline-flex items-center gap-1.5">
                {opcao.id === "odontograma" && <IconeDente className="size-3.5" />}
                {opcao.rotulo}
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => (modoSelecao ? sairDaSelecao() : setModoSelecao(true))}
          className={cn(
            "inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-[13px] font-semibold transition",
            modoSelecao ? "border-ouro/40 bg-ouro/10 text-ouro" : "border-borda-forte bg-white/3 text-texto-suave hover:text-texto",
          )}
        >
          {modoSelecao ? <X className="size-4" /> : <ListChecks className="size-4" />} {modoSelecao ? "Cancelar" : "Selecionar"}
        </button>
      </div>

      <div className="barra-fina -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Filtrar por situação">
        {FILTROS.map(({ id, rotulo }) => {
          const ativo = filtro === id;
          const ponto = id === "todos" ? null : SITUACOES[id].ponto;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={ativo}
              onClick={() => setFiltro(id)}
              className={cn("relative inline-flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-[12.5px] font-semibold transition-colors", ativo ? "border-transparent text-fundo" : "border-borda bg-white/2 text-texto-suave hover:text-texto")}
            >
              {ativo && <motion.span layoutId="filtro-orcamentos" transition={{ duration: 0.25, ease: SUAVE }} className="absolute inset-0 rounded-full bg-ouro" />}
              {ponto && <span className={cn("relative size-1.5 rounded-full", ativo ? "bg-fundo/60" : ponto)} />}
              <span className="relative">{rotulo}</span>
              <span className={cn("relative rounded-full px-1.5 text-[11px] tabular-nums", ativo ? "bg-fundo/15" : "bg-white/6")}>{contagem[id]}</span>
            </button>
          );
        })}
      </div>

      {/* ---------- Lista ---------- */}
      <div className="overflow-hidden rounded-3xl border border-borda bg-superficie/60">
        <AnimatePresence initial={false}>
          {modoSelecao && lista.length > 0 && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="flex items-center gap-3 overflow-hidden border-b border-borda bg-white/2 px-4 py-2.5 sm:px-5">
              <Caixa marcada={todosMarcados} aoMudar={() => setSelecionados(todosMarcados ? new Set() : new Set(lista.map(({ orcamento }) => orcamento.id)))} rotulo="Selecionar todos" />
              <span className="text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">{selecionados.size} selecionados</span>
            </motion.div>
          )}
        </AnimatePresence>

        {carregando ? (
          <div className="space-y-px">
            {[0, 1, 2, 3].map((indice) => (
              <div key={indice} className="flex items-center gap-3 px-5 py-4">
                <div className="size-10 animate-pulse rounded-full bg-white/6" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-1/3 animate-pulse rounded bg-white/6" />
                  <div className="h-2.5 w-1/2 animate-pulse rounded bg-white/4" />
                </div>
              </div>
            ))}
          </div>
        ) : lista.length === 0 ? (
          <Vazio temAlgum={orcamentos.length > 0} aoNovo={() => abrirNovo()} aoLimpar={() => (setBusca(""), setFiltro("todos"))} />
        ) : (
          <ul>
            <AnimatePresence initial={false}>
              {lista.map(({ orcamento, situacao, totais }, indice) => (
                <motion.li
                  key={orcamento.id}
                  id={`orcamento-${orcamento.id}`}
                  layout="position"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0, transition: { delay: Math.min(indice, 10) * 0.025 } }}
                  exit={{ opacity: 0, x: -24, transition: { duration: 0.2 } }}
                  className={cn("border-b border-borda last:border-0 transition-colors", destaque === orcamento.id && "bg-ouro/8")}
                >
                  <LinhaOrcamento
                    orcamento={orcamento}
                    situacao={situacao}
                    total={totais.total}
                    pagamento={textoPagamento(orcamento.pagamento, totais, formatarReais)}
                    modoSelecao={modoSelecao}
                    selecionado={selecionados.has(orcamento.id)}
                    aoSelecionar={() => alternar(orcamento.id)}
                    aoAbrir={() => (modoSelecao ? alternar(orcamento.id) : abrirEdicao(orcamento))}
                    aoStatus={(status) => trocarStatus([orcamento], status)}
                    aoDuplicar={() => duplicar(orcamento)}
                    aoImprimir={() => imprimir([orcamento])}
                    aoBaixarPdf={() => void baixarPdfDe(orcamento)}
                    aoEnviar={orcamento.pacienteTelefone ? () => void enviar(orcamento) : null}
                    aoExcluir={() => excluir([orcamento])}
                  />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>

      {/* ---------- Barra de ações em massa ---------- */}
      <AnimatePresence>
        {escolhidos.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ duration: 0.25, ease: SUAVE }}
            className="fixed bottom-5 left-1/2 z-40 flex w-[min(40rem,calc(100vw-2rem))] -translate-x-1/2 flex-wrap items-center gap-2 rounded-2xl border border-borda-forte bg-elevado/95 p-2 pl-4 shadow-2xl shadow-black/60 backdrop-blur-xl"
          >
            <span className="mr-auto text-[13px] font-semibold">
              <span className="text-ouro tabular-nums">{escolhidos.length}</span> {escolhidos.length === 1 ? "orçamento" : "orçamentos"}
              <span className="ml-2 font-normal text-texto-apagado">{formatarReais(escolhidos.reduce((soma, orcamento) => soma + calcularTotais(orcamento.itens, orcamento.desconto, orcamento.pagamento).total, 0))}</span>
            </span>
            <AcaoMassa icone={SITUACOES.analise.icone} rotulo="Em análise" classe="text-ciano hover:bg-ciano/12" aoClicar={() => trocarStatus(escolhidos, "analise")} />
            <AcaoMassa icone={SITUACOES.aprovado.icone} rotulo="Fechar" classe="text-azul hover:bg-azul/12" aoClicar={() => trocarStatus(escolhidos, "aprovado")} />
            <AcaoMassa icone={SITUACOES.concluido.icone} rotulo="Concluir" classe="text-sucesso hover:bg-sucesso/12" aoClicar={() => trocarStatus(escolhidos, "concluido")} />
            <AcaoMassa icone={CircleX} rotulo="Recusar" classe="text-perigo hover:bg-perigo/12" aoClicar={() => trocarStatus(escolhidos, "recusado")} />
            <AcaoMassa icone={Printer} rotulo="Imprimir" classe="text-texto-suave hover:bg-white/8" aoClicar={() => imprimir(escolhidos)} />
            <button type="button" onClick={() => excluir(escolhidos)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-perigo/90 px-4 text-[13px] font-semibold text-white transition hover:bg-perigo">
              <Trash2 className="size-4" /> Excluir
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <FormOrcamento aberto={formAberto} orcamento={editando} inicio={inicio} aoFechar={() => setFormAberto(false)} aoSalvo={(id) => setDestaque(id)} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Uma linha da lista                                                  */
/* ------------------------------------------------------------------ */

interface LinhaOrcamentoProps {
  orcamento: Orcamento;
  situacao: SituacaoOrcamento;
  total: number;
  pagamento: string;
  modoSelecao: boolean;
  selecionado: boolean;
  aoSelecionar: () => void;
  aoAbrir: () => void;
  aoStatus: (status: StatusOrcamento) => void;
  aoDuplicar: () => void;
  aoImprimir: () => void;
  aoBaixarPdf: () => void;
  aoEnviar: (() => void) | null;
  aoExcluir: () => void;
}

function LinhaOrcamento({ orcamento, situacao, total, pagamento, modoSelecao, selecionado, aoSelecionar, aoAbrir, aoStatus, aoDuplicar, aoImprimir, aoBaixarPdf, aoEnviar, aoExcluir }: LinhaOrcamentoProps) {
  const visual = SITUACOES[situacao];
  const resumo = orcamento.itens.map((item) => item.descricao).filter(Boolean);
  const forma = FORMA_POR_ID.get(orcamento.pagamento.forma);
  const FormaIcone = forma?.icone ?? Wallet;
  const diasParaVencer = Math.round((new Date(`${orcamento.validade}T12:00`).getTime() - Date.now()) / 86_400_000);
  const recebimento = orcamento.pagarPorProcedimento && (situacao === "aprovado" || situacao === "concluido") ? recebimentoDe(orcamento.itens, calcularTotais(orcamento.itens, orcamento.desconto, orcamento.pagamento)) : null;

  return (
    <div className={cn("group flex items-center gap-3 px-4 py-3.5 transition-colors sm:px-5", selecionado ? "bg-ouro/6" : "hover:bg-white/2.5")}>
      <AnimatePresence initial={false}>
        {modoSelecao && (
          <motion.span initial={{ width: 0, opacity: 0 }} animate={{ width: "auto", opacity: 1 }} exit={{ width: 0, opacity: 0 }} className="overflow-hidden">
            <Caixa marcada={selecionado} aoMudar={aoSelecionar} rotulo={`Selecionar orçamento de ${orcamento.pacienteNome}`} />
          </motion.span>
        )}
      </AnimatePresence>

      <button type="button" onClick={aoAbrir} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <AvatarPaciente nome={orcamento.pacienteNome} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[14px] font-semibold">{orcamento.pacienteNome}</span>
            <span className="hidden shrink-0 font-mono text-[11px] text-texto-apagado sm:inline">{numeroDoOrcamento(orcamento.id, orcamento.criadoEm)}</span>
            {orcamento.tipo === "odontograma" && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-ciano/30 bg-ciano/10 px-1.5 py-px text-[10px] font-bold tracking-wide text-ciano uppercase" title="Orçamento feito a partir do odontograma">
                <IconeDente className="size-3" /> <span className="hidden sm:inline">Odontograma</span>
              </span>
            )}
          </span>
          <span className="mt-0.5 block truncate text-[12.5px] text-texto-suave">
            {resumo.length === 0 ? "Sem itens" : `${resumo.slice(0, 3).join(", ")}${resumo.length > 3 ? ` +${resumo.length - 3}` : ""}`}
          </span>
          <span className="mt-1 block text-[14px] font-bold tabular-nums md:hidden">{formatarReais(total)}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-texto-apagado">
            <span className="inline-flex items-center gap-1">
              <FileText className="size-3" /> {orcamento.criadoEm?.toLocaleDateString("pt-BR") ?? "agora"}
            </span>
            {recebimento && (
              <span className="inline-flex items-center gap-1.5" title={`${formatarReais(recebimento.pago)} pago · ${formatarReais(recebimento.aReceber)} a receber`}>
                <span className="h-1.5 w-12 overflow-hidden rounded-full bg-white/8">
                  <span className="block h-full rounded-full bg-sucesso" style={{ width: `${recebimento.itens ? (recebimento.itensPagos / recebimento.itens) * 100 : 0}%` }} />
                </span>
                <span className={recebimento.aReceber > 0 ? "text-texto-suave" : "text-sucesso"}>
                  {recebimento.itensPagos}/{recebimento.itens} pagos
                </span>
              </span>
            )}
            {(situacao === "pendente" || situacao === "analise") && (
              <span className={cn("inline-flex items-center gap-1", diasParaVencer <= 7 && "text-aviso")}>
                <FileClock className="size-3" /> {diasParaVencer <= 0 ? "vence hoje" : `vence em ${diasParaVencer} ${diasParaVencer === 1 ? "dia" : "dias"}`}
              </span>
            )}
            {situacao === "vencido" && <span>venceu em {isoParaDataBr(orcamento.validade)}</span>}
          </span>
        </span>
      </button>

      <div className="hidden w-44 shrink-0 text-right md:block">
        <p className="text-[15px] font-bold tabular-nums">{formatarReais(total)}</p>
        <p className="mt-0.5 flex items-center justify-end gap-1 truncate text-[11.5px] text-texto-apagado">
          <FormaIcone className="size-3 shrink-0" /> <span className="truncate">{pagamento}</span>
        </p>
      </div>

      {/* Situação (clique para mudar) */}
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button type="button" className={cn("inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-semibold transition hover:brightness-125", visual.borda, visual.fundo, visual.texto)}>
            <visual.icone className="size-3.5" />
            <span className="hidden sm:inline">{visual.rotulo}</span>
            <ChevronDown className="size-3 opacity-60" />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={6} className="z-50 w-60 rounded-2xl border border-borda-forte bg-elevado/95 p-1.5 shadow-2xl shadow-black/50 backdrop-blur-xl">
            <p className="px-2.5 pt-1 pb-1.5 text-[10.5px] font-bold tracking-[0.14em] text-texto-apagado uppercase">Mudar etapa</p>
            {TODOS_STATUS.map((status) => {
              const opcao = SITUACOES[status];
              const atual = orcamento.status === status;
              return (
                <DropdownMenu.Item
                  key={status}
                  disabled={atual}
                  onSelect={() => aoStatus(status)}
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium outline-none data-disabled:cursor-default data-disabled:opacity-40 data-highlighted:bg-white/7"
                >
                  {status === "pendente" ? <RotateCcw className="size-4 text-aviso" /> : <opcao.icone className={cn("size-4", opcao.texto)} />}
                  <span className="flex-1">{ACAO_STATUS[status].menu}</span>
                  {atual && <span className="text-[10.5px] font-semibold text-texto-apagado">atual</span>}
                </DropdownMenu.Item>
              );
            })}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      {/* Mais ações */}
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button type="button" aria-label="Mais ações" className="grid size-9 shrink-0 place-items-center rounded-xl text-texto-apagado transition hover:bg-white/6 hover:text-texto data-[state=open]:bg-white/8 data-[state=open]:text-texto">
            <EllipsisVertical className="size-4" />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={6} className="z-50 w-56 rounded-2xl border border-borda-forte bg-elevado/95 p-1.5 shadow-2xl shadow-black/50 backdrop-blur-xl">
            <Item icone={PencilLine} rotulo="Abrir e editar" aoEscolher={aoAbrir} />
            <Item icone={Printer} rotulo="Imprimir" aoEscolher={aoImprimir} />
            <Item icone={FileDown} rotulo="Baixar PDF" aoEscolher={aoBaixarPdf} />
            <Item icone={Send} rotulo={aoEnviar ? "Enviar PDF no WhatsApp" : "Sem telefone no cadastro"} aoEscolher={aoEnviar ?? (() => undefined)} desativado={!aoEnviar} />
            <Item icone={Copy} rotulo="Duplicar" aoEscolher={aoDuplicar} />
            <DropdownMenu.Separator className="my-1 h-px bg-borda" />
            <Item icone={Trash2} rotulo="Excluir" aoEscolher={aoExcluir} perigo />
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pecinhas                                                            */
/* ------------------------------------------------------------------ */

function Item({ icone: Icone, rotulo, aoEscolher, perigo = false, desativado = false }: { icone: LucideIcon; rotulo: string; aoEscolher: () => void; perigo?: boolean; desativado?: boolean }) {
  return (
    <DropdownMenu.Item
      disabled={desativado}
      onSelect={aoEscolher}
      className={cn(
        "flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium outline-none data-disabled:cursor-default data-disabled:opacity-40",
        perigo ? "text-perigo data-highlighted:bg-perigo/12" : "data-highlighted:bg-white/7",
      )}
    >
      <Icone className="size-4" /> {rotulo}
    </DropdownMenu.Item>
  );
}

function Pilula({ icone: Icone, cor, rotulo, valor, ativo = false, aoClicar }: { icone: LucideIcon; cor: string; rotulo: string; valor: string; ativo?: boolean; aoClicar?: () => void }) {
  const conteudo = (
    <>
      <Icone className={cn("size-3.5 shrink-0", cor)} />
      <span className="text-texto-suave">{rotulo}</span>
      <span className="font-semibold text-texto tabular-nums">{valor}</span>
    </>
  );
  const classe = cn("inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] transition", ativo ? "border-ouro/40 bg-ouro/10" : "border-borda bg-white/2");
  return aoClicar ? (
    <button type="button" onClick={aoClicar} aria-pressed={ativo} className={cn(classe, "hover:border-borda-forte")}>
      {conteudo}
    </button>
  ) : (
    <span className={classe}>{conteudo}</span>
  );
}

function Caixa({ marcada, aoMudar, rotulo }: { marcada: boolean; aoMudar: () => void; rotulo: string }) {
  return <CaixaSelecao checked={marcada} onChange={aoMudar} rotulo={rotulo} rotuloOculto />;
}

function AcaoMassa({ icone: Icone, rotulo, classe, aoClicar }: { icone: LucideIcon; rotulo: string; classe: string; aoClicar: () => void }) {
  return (
    <button type="button" onClick={aoClicar} className={cn("inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold transition", classe)}>
      <Icone className="size-4" /> <span className="hidden sm:inline">{rotulo}</span>
    </button>
  );
}

function Vazio({ temAlgum, aoNovo, aoLimpar }: { temAlgum: boolean; aoNovo: () => void; aoLimpar: () => void }) {
  return (
    <div className="grid place-items-center px-6 py-16 text-center">
      <motion.span className="grid size-16 place-items-center rounded-2xl border border-ouro/25 bg-ouro/8 text-ouro" animate={{ y: [0, -5, 0] }} transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}>
        <FileText className="size-7" />
      </motion.span>
      <p className="mt-4 text-[15px] font-semibold">{temAlgum ? "Nada encontrado" : "Nenhum orçamento ainda"}</p>
      <p className="mt-1 max-w-sm text-[13px] text-texto-suave">
        {temAlgum ? "Tente outra busca ou mostre todas as situações." : "Crie o primeiro: os itens do plano de tratamento do odontograma entram com um clique, já com os preços do catálogo."}
      </p>
      <button
        type="button"
        onClick={temAlgum ? aoLimpar : aoNovo}
        className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-5 text-[13.5px] font-semibold text-fundo shadow-lg shadow-ouro/20 transition hover:brightness-110"
      >
        {temAlgum ? <X className="size-4" /> : <Plus className="size-4" />} {temAlgum ? "Limpar filtros" : "Novo orçamento"}
      </button>
    </div>
  );
}
