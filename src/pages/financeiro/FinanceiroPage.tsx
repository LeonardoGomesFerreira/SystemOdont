import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDownLeft, ArrowUpRight, CalendarDays, CalendarRange, ChevronLeft, ChevronRight, Clock, PieChart, ReceiptText, Scale, Sun, TrendingDown, TrendingUp, Wallet, type LucideIcon } from "lucide-react";
import { BotaoGerarPdf } from "@/components/ui/BotaoGerarPdf";
import { aReceberDe, CATEGORIAS, faturamentoDe, fatiasDe, periodoDe, variacao, type Faturado, type TipoPeriodo } from "@/constants/financeiro";
import { FORMAS_PAGAMENTO } from "@/constants/orcamentos";
import { assinaturaDoPerfil } from "@/pages/orcamentos/documento";
import { excluirLancamentos, marcarPagos, restaurarLancamentos, type DadosLancamento, type Lancamento } from "@/services/lancamentos.service";
import { useLancamentos } from "@/stores/lancamentos.store";
import { useOrcamentos } from "@/stores/orcamentos.store";
import { usePerfil } from "@/stores/perfil.store";
import { cn } from "@/utils/classes";
import { hojeIso } from "@/utils/datas";
import { formatarReais } from "@/utils/dinheiro";
import { nomesResumidos, notificar } from "@/utils/notificar";
import { ContasAPagar } from "./components/ContasAPagar";
import { Distribuicao } from "./components/Distribuicao";
import { FormLancamento } from "./components/FormLancamento";
import { GraficoFluxo, type BarraFluxo } from "./components/GraficoFluxo";
import { ListaLancamentos } from "./components/ListaLancamentos";
import { OrcamentosAprovados } from "./components/OrcamentosAprovados";

const SUAVE = [0.22, 1, 0.36, 1] as const;
const CHAVE_PERIODO = "systemodont:financeiro-periodo";
const PERIODOS: { id: TipoPeriodo; rotulo: string; icone: LucideIcon }[] = [
  { id: "dia", rotulo: "Hoje", icone: Sun },
  { id: "semana", rotulo: "Semana", icone: CalendarRange },
  { id: "mes", rotulo: "Mês", icone: CalendarDays },
  { id: "ano", rotulo: "Ano", icone: TrendingUp },
];

function periodoSalvo(): TipoPeriodo {
  try {
    const valor = localStorage.getItem(CHAVE_PERIODO);
    return PERIODOS.some((item) => item.id === valor) ? (valor as TipoPeriodo) : "mes";
  } catch {
    return "mes";
  }
}

const dentro = (data: string, periodo: { inicio: string; fim: string }) => data >= periodo.inicio && data <= periodo.fim;
const somar = (lista: { valorCentavos: number }[]) => lista.reduce((soma, item) => soma + item.valorCentavos, 0);

interface Numeros {
  aprovados: Faturado[];
  avulsas: Lancamento[];
  despesas: Lancamento[];
  faturamento: number;
  gastos: number;
  lucro: number;
}

/** Tudo que entrou (orçamentos aprovados + entradas avulsas) e saiu num período. */
function numerosDe(periodo: { inicio: string; fim: string }, faturados: Faturado[], lancamentos: Lancamento[]): Numeros {
  const aprovados = faturados.filter((item) => dentro(item.data, periodo));
  const avulsas = lancamentos.filter((item) => item.tipo === "entrada" && dentro(item.data, periodo));
  const despesas = lancamentos.filter((item) => item.tipo === "saida" && dentro(item.data, periodo));
  const faturamento = aprovados.reduce((soma, item) => soma + item.total, 0) + somar(avulsas);
  const gastos = somar(despesas);
  return { aprovados, avulsas, despesas, faturamento, gastos, lucro: faturamento - gastos };
}

/**
 * Financeiro: como está a clínica hoje, na semana, no mês e no ano.
 * Orçamento aprovado entra no faturamento sozinho; despesas são lançadas aqui.
 */
export function FinanceiroPage() {
  const { carregando: carregandoLancamentos, lancamentos } = useLancamentos();
  const { carregando: carregandoOrcamentos, orcamentos } = useOrcamentos();
  const carregando = carregandoLancamentos || carregandoOrcamentos;
  const perfil = usePerfil();

  const [tipo, setTipo] = useState<TipoPeriodo>(periodoSalvo);
  const [deslocamento, setDeslocamento] = useState(0);
  const [formAberto, setFormAberto] = useState(false);
  const [editando, setEditando] = useState<Lancamento | null>(null);
  const [inicio, setInicio] = useState<Partial<DadosLancamento> | undefined>(undefined);

  const hoje = hojeIso();
  const faturados = useMemo(() => faturamentoDe(orcamentos), [orcamentos]);
  const aReceber = useMemo(() => aReceberDe(orcamentos), [orcamentos]);
  const periodo = useMemo(() => periodoDe(tipo, deslocamento, hoje), [tipo, deslocamento, hoje]);
  const atual = useMemo(() => numerosDe(periodo, faturados, lancamentos), [periodo, faturados, lancamentos]);
  const antes = useMemo(() => numerosDe(periodo.anterior, faturados, lancamentos), [periodo, faturados, lancamentos]);

  // Os quatro resumos de cima (sempre o período ATUAL de cada um)
  const resumos = useMemo(() => PERIODOS.map((opcao) => ({ ...opcao, numeros: numerosDe(periodoDe(opcao.id, 0, hoje), faturados, lancamentos) })), [faturados, lancamentos, hoje]);

  const contasAPagar = useMemo(() => lancamentos.filter((item) => item.tipo === "saida" && !item.pago).sort((a, b) => a.data.localeCompare(b.data)), [lancamentos]);
  const vencidas = contasAPagar.filter((conta) => conta.data < hoje);
  const aPagarNoPeriodo = somar(atual.despesas.filter((item) => !item.pago));
  const qtdAprovados = atual.aprovados.length;
  const margem = atual.faturamento > 0 ? Math.round((atual.lucro / atual.faturamento) * 100) : null;

  /* ---------- Gráfico ---------- */
  const barras: BarraFluxo[] = useMemo(
    () =>
      fatiasDe(tipo, periodo).map((fatia) => {
        const numeros = numerosDe(fatia, faturados, lancamentos);
        return {
          rotulo: fatia.rotulo,
          titulo: fatia.titulo,
          entradas: numeros.faturamento,
          saidas: numeros.gastos,
          destaque: tipo === "dia" ? fatia.inicio === periodo.inicio : hoje >= fatia.inicio && hoje <= fatia.fim,
        };
      }),
    [tipo, periodo, faturados, lancamentos, hoje],
  );

  /* ---------- Distribuições ---------- */
  const categoriasAgora = useMemo(() => porCategoria(atual.despesas), [atual]);
  const categoriasAntes = useMemo(() => new Map(porCategoria(antes.despesas).map((item) => [item.id, item.valor])), [antes]);
  const porForma = useMemo(
    () =>
      FORMAS_PAGAMENTO.map((forma) => ({
        id: forma.id,
        rotulo: forma.rotulo,
        icone: forma.icone,
        valor: atual.aprovados.filter((item) => item.orcamento.pagamento.forma === forma.id).reduce((soma, item) => soma + item.total, 0) + somar(atual.avulsas.filter((item) => item.forma === forma.id)),
      })),
    [atual],
  );

  // Extrato: lançamentos à mão do período (os orçamentos ficam no quadro próprio)
  const doPeriodo = useMemo(() => lancamentos.filter((item) => dentro(item.data, periodo)), [lancamentos, periodo]);

  /* ---------- Teclado: ← → período · E entrada · D despesa ---------- */
  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      const alvo = evento.target as HTMLElement;
      if (formAberto || evento.ctrlKey || evento.metaKey || evento.altKey || alvo.closest("input, textarea, [contenteditable], [role=dialog]")) return;
      if (evento.key === "ArrowLeft") setDeslocamento((valor) => valor - 1);
      else if (evento.key === "ArrowRight") setDeslocamento((valor) => Math.min(0, valor + 1));
      else if (evento.key.toLowerCase() === "e") abrirNovo({ tipo: "entrada" });
      else if (evento.key.toLowerCase() === "d") abrirNovo({ tipo: "saida" });
      else return;
      evento.preventDefault();
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  });

  /* ---------- Ações ---------- */
  function escolherPeriodo(novo: TipoPeriodo) {
    setTipo(novo);
    setDeslocamento(0);
    try {
      localStorage.setItem(CHAVE_PERIODO, novo);
    } catch {
      /* sem armazenamento: só não lembra */
    }
  }
  function abrirNovo(dados: Partial<DadosLancamento>) {
    setEditando(null);
    setInicio(dados);
    setFormAberto(true);
  }
  function abrirEdicao(lancamento: Lancamento) {
    setEditando(lancamento);
    setInicio(undefined);
    setFormAberto(true);
  }

  function pagar(lista: Lancamento[]) {
    if (lista.length === 0) return;
    marcarPagos(lista, true).catch((erro: unknown) => notificar.falha(erro, "Não consegui marcar como paga"));
    notificar.desfazer({
      titulo: lista.length === 1 ? "Conta paga" : `${lista.length} contas pagas`,
      descricao: `${formatarReais(somar(lista))} · ${nomesResumidos(lista.map((item) => item.descricao))}`,
      icone: Wallet,
      tom: "sucesso",
      aoDesfazer: () => marcarPagos(lista, false),
      textoDesfeito: "Voltaram para contas a pagar",
    });
  }

  function excluir(lista: Lancamento[]) {
    if (lista.length === 0) return;
    excluirLancamentos(lista).catch((erro: unknown) => notificar.falha(erro, "Não consegui excluir"));
    notificar.desfazer({
      titulo: lista.length === 1 ? "Lançamento excluído" : `${lista.length} lançamentos excluídos`,
      descricao: lista.length === 1 ? `${lista[0]!.descricao} · ${formatarReais(lista[0]!.valorCentavos)}` : `${formatarReais(somar(lista))} · ${nomesResumidos([...new Set(lista.map((item) => item.descricao))])}`,
      aoDesfazer: () => restaurarLancamentos(lista),
      textoDesfeito: lista.length === 1 ? "Lançamento de volta" : "Lançamentos de volta",
    });
  }

  return (
    <div className="space-y-5 pb-16">
      {/* ---------- Cabeçalho ---------- */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: SUAVE }} className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Financeiro</h2>
          <p className="mt-1 text-sm text-texto-suave">Como está a clínica no dia, na semana, no mês e no ano. Orçamento fechado entra aqui sozinho.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <BotaoGerarPdf
            opcoes={[
              {
                id: "periodo",
                rotulo: "Relatório do período",
                descricao: `${periodo.rotulo.charAt(0).toUpperCase()}${periodo.rotulo.slice(1)} · entradas, despesas e lucro`,
                icone: PieChart,
                bloqueio: carregando ? "Carregando o financeiro..." : undefined,
                gerar: async () => (await import("@/utils/pdf/relatorios/financeiro")).pdfRelatorioFinanceiro(periodo, atual, assinaturaDoPerfil(perfil)),
              },
              {
                id: "contas",
                rotulo: "Contas a pagar",
                descricao: contasAPagar.length ? `${contasAPagar.length} em aberto · ${formatarReais(somar(contasAPagar))}${vencidas.length ? ` · ${vencidas.length} vencida${vencidas.length === 1 ? "" : "s"}` : ""}` : "Nenhuma conta em aberto",
                icone: ReceiptText,
                bloqueio: carregando ? "Carregando o financeiro..." : undefined,
                gerar: async () => (await import("@/utils/pdf/relatorios/financeiro")).pdfContasAPagar(contasAPagar, hoje, assinaturaDoPerfil(perfil)),
              },
            ]}
          />
          <BotaoNovo icone={ArrowDownLeft} rotulo="Entrada avulsa" tecla="E" classe="border border-borda-forte bg-white/3 text-texto-suave hover:text-texto" aoClicar={() => abrirNovo({ tipo: "entrada" })} />
          <BotaoNovo icone={ArrowUpRight} rotulo="Nova despesa" tecla="D" classe="bg-linear-to-r from-ouro to-ouro-escuro text-fundo shadow-lg shadow-ouro/20 hover:brightness-110" aoClicar={() => abrirNovo({ tipo: "saida" })} />
        </div>
      </motion.div>

      {/* ---------- Hoje · Semana · Mês · Ano (também escolhe o período) ---------- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" role="radiogroup" aria-label="Período">
        {resumos.map((resumo, indice) => {
          const ativo = tipo === resumo.id;
          const Icone = resumo.icone;
          return (
            <motion.button
              key={resumo.id}
              type="button"
              role="radio"
              aria-checked={ativo}
              onClick={() => escolherPeriodo(resumo.id)}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.04 * indice, ease: SUAVE }}
              whileHover={{ y: -2 }}
              className={cn(
                "relative min-w-0 overflow-hidden rounded-2xl border p-4 text-left transition-colors",
                ativo ? "border-ouro/45 bg-linear-to-br from-ouro/14 via-ouro/5 to-transparent" : "border-borda bg-superficie/60 hover:border-borda-forte",
              )}
            >
              {ativo && <motion.span layoutId="periodo-ativo" transition={{ duration: 0.3, ease: SUAVE }} className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-ouro" />}
              <span className="flex items-center gap-2 text-[12.5px] font-semibold text-texto-suave">
                <Icone className={cn("size-4", ativo ? "text-ouro" : "text-texto-apagado")} /> {resumo.rotulo}
              </span>
              {carregando ? (
                <span className="mt-2 block h-6 w-24 animate-pulse rounded-lg bg-white/6" />
              ) : (
                <span className="mt-1.5 block truncate text-[18px] font-bold tracking-tight tabular-nums sm:text-[20px]">{formatarReais(resumo.numeros.faturamento)}</span>
              )}
              <span className={cn("mt-0.5 block truncate text-[11.5px] tabular-nums", resumo.numeros.lucro < 0 ? "text-perigo" : "text-texto-apagado")}>lucro {formatarReais(resumo.numeros.lucro)}</span>
            </motion.button>
          );
        })}
      </div>

      {/* ---------- Navegar no período ---------- */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-1">
          <BotaoSeta rotulo="Período anterior (←)" icone={ChevronLeft} aoClicar={() => setDeslocamento((valor) => valor - 1)} />
          <BotaoSeta rotulo="Próximo período (→)" icone={ChevronRight} aoClicar={() => setDeslocamento((valor) => Math.min(0, valor + 1))} desativado={deslocamento === 0} />
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.p key={periodo.rotulo} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.16 }} className="text-[15px] font-semibold first-letter:uppercase">
            {periodo.rotulo}
          </motion.p>
        </AnimatePresence>
        {deslocamento !== 0 && (
          <button type="button" onClick={() => setDeslocamento(0)} className="h-8 rounded-lg border border-borda-forte px-3 text-[12px] font-semibold text-texto-suave transition hover:border-ouro/40 hover:text-ouro">
            Voltar para hoje
          </button>
        )}
      </div>

      {/* ---------- Números do período ---------- */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Cartao
          rotulo="Faturamento"
          valor={atual.faturamento}
          icone={ArrowDownLeft}
          cor="bg-sucesso/12 text-sucesso"
          apoio={
            qtdAprovados
              ? `${qtdAprovados} ${qtdAprovados === 1 ? "recebimento de orçamento" : "recebimentos de orçamentos"}${atual.avulsas.length ? ` + ${atual.avulsas.length} avulsas` : ""}${aReceber.length ? ` · ${formatarReais(aReceber.reduce((soma, item) => soma + item.valor, 0))} a receber` : ""}`
              : atual.avulsas.length
                ? `${atual.avulsas.length} entradas avulsas`
                : "nada ainda"
          }
          variacao={variacao(atual.faturamento, antes.faturamento)}
          bom="sobe"
          atraso={0.05}
          carregando={carregando}
        />
        <Cartao
          rotulo="Despesas"
          valor={atual.gastos}
          icone={ArrowUpRight}
          cor="bg-perigo/12 text-perigo"
          apoio={aPagarNoPeriodo > 0 ? `${formatarReais(aPagarNoPeriodo)} ainda a pagar` : atual.despesas.length ? "todas pagas" : "nenhuma despesa"}
          variacao={variacao(atual.gastos, antes.gastos)}
          bom="desce"
          atraso={0.1}
          carregando={carregando}
        />
        <Cartao
          rotulo="Lucro"
          valor={atual.lucro}
          icone={Scale}
          cor="bg-ouro/12 text-ouro"
          apoio={margem === null ? "faturamento − despesas" : atual.lucro < 0 ? "despesas maiores que o faturamento" : `margem de ${margem}%`}
          variacao={variacao(atual.lucro, antes.lucro)}
          bom="sobe"
          destaque
          atraso={0.15}
          carregando={carregando}
        />
        <Cartao
          rotulo="Contas a pagar"
          valor={somar(contasAPagar)}
          icone={Clock}
          cor="bg-aviso/12 text-aviso"
          apoio={vencidas.length ? `${vencidas.length} ${vencidas.length === 1 ? "vencida" : "vencidas"} · ${formatarReais(somar(vencidas))}` : contasAPagar.length ? `${contasAPagar.length} em dia` : "nenhuma pendente"}
          alerta={vencidas.length > 0}
          atraso={0.2}
          carregando={carregando}
        />
      </div>

      {/* ---------- Gráfico + orçamentos aprovados ---------- */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay: 0.1, ease: SUAVE }} className="min-w-0 rounded-3xl border border-borda bg-superficie/60 p-4 sm:p-5">
          <div className="mb-3 flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-ouro/12 text-ouro">{atual.lucro >= 0 ? <TrendingUp className="size-4.5" /> : <TrendingDown className="size-4.5" />}</span>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold">Faturamento × despesas</h3>
              <p className="text-xs text-texto-suave">{tipo === "ano" ? "Mês a mês" : tipo === "dia" ? "A semana do dia escolhido" : "Dia a dia"} · passe o mouse nas barras</p>
            </div>
          </div>
          <GraficoFluxo barras={barras} carregando={carregando} />
        </motion.section>

        <OrcamentosAprovados itens={atual.aprovados} aReceber={aReceber} carregando={carregando} rotuloPeriodo={periodo.rotulo} />
      </div>

      {/* ---------- Despesas: o que pagar e para onde vai o dinheiro ---------- */}
      <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        <ContasAPagar contas={contasAPagar} carregando={carregando} aoPagar={pagar} aoAbrir={abrirEdicao} />
        <Distribuicao
          titulo="Despesas por categoria"
          subtitulo={`${periodo.rotulo} · comparado ao período anterior`}
          icone={PieChart}
          cor="bg-perigo/12 text-perigo"
          barra="bg-[#8b5cf6]"
          itens={categoriasAgora}
          anterior={categoriasAntes}
          subirEhRuim
          vazio="Nenhuma despesa no período."
        />
        <Distribuicao titulo="Faturamento por forma" subtitulo={periodo.rotulo} icone={Wallet} cor="bg-sucesso/12 text-sucesso" barra="bg-ouro-escuro" itens={porForma} vazio="Nenhum faturamento no período." />
      </div>

      <ListaLancamentos lancamentos={doPeriodo} carregando={carregando} rotuloPeriodo={`${periodo.rotulo} · despesas e entradas avulsas`} aoEditar={abrirEdicao} aoExcluir={excluir} />

      <FormLancamento aberto={formAberto} lancamento={editando} inicio={inicio} aoFechar={() => setFormAberto(false)} aoSalvo={() => undefined} aoExcluir={excluir} />
    </div>
  );
}

/** Soma das despesas por categoria. */
function porCategoria(despesas: Lancamento[]) {
  return CATEGORIAS.saida.map((categoria) => ({ id: categoria.id, rotulo: categoria.rotulo, icone: categoria.icone, valor: somar(despesas.filter((item) => item.categoria === categoria.id)) }));
}

/* ------------------------------------------------------------------ */

interface CartaoProps {
  rotulo: string;
  valor: number;
  icone: LucideIcon;
  cor: string;
  apoio: string;
  /** % em relação ao período anterior. */
  variacao?: number | null;
  /** Para a seta ficar verde: despesa é bom quando DESCE. */
  bom?: "sobe" | "desce";
  alerta?: boolean;
  destaque?: boolean;
  atraso: number;
  carregando: boolean;
}

function Cartao({ rotulo, valor, icone: Icone, cor, apoio, variacao: mudanca, bom = "sobe", alerta = false, destaque = false, atraso, carregando }: CartaoProps) {
  const subiu = (mudanca ?? 0) > 0;
  const positivo = mudanca === 0 || mudanca === null || mudanca === undefined ? null : bom === "sobe" ? subiu : !subiu;
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: atraso, ease: SUAVE }}
      className={cn("relative min-w-0 overflow-hidden rounded-2xl border p-4", destaque ? "border-ouro/30 bg-linear-to-br from-ouro/10 to-transparent" : alerta ? "border-perigo/30 bg-perigo/4" : "border-borda bg-superficie/60")}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[12.5px] font-medium text-texto-suave">{rotulo}</p>
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-xl", cor)}>
          <Icone className="size-4" />
        </span>
      </div>
      {carregando ? (
        <div className="mt-2 h-7 w-28 animate-pulse rounded-lg bg-white/6" />
      ) : (
        <p className={cn("mt-1 truncate text-[18px] font-bold tracking-tight tabular-nums sm:text-[22px]", valor < 0 && "text-perigo")}>{formatarReais(valor)}</p>
      )}
      <p className={cn("mt-0.5 truncate text-[11.5px]", alerta ? "font-semibold text-perigo" : "text-texto-apagado")}>{apoio}</p>
      {mudanca !== undefined && !carregando && (
        <p className={cn("mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold", positivo === null ? "bg-white/5 text-texto-apagado" : positivo ? "bg-sucesso/10 text-sucesso" : "bg-perigo/10 text-perigo")}>
          {mudanca === null ? "sem comparação" : mudanca === 0 ? "igual ao anterior" : `${subiu ? "▲" : "▼"} ${Math.abs(mudanca).toLocaleString("pt-BR")}% vs anterior`}
        </p>
      )}
    </motion.div>
  );
}

function BotaoNovo({ icone: Icone, rotulo, tecla, classe, aoClicar }: { icone: LucideIcon; rotulo: string; tecla: string; classe: string; aoClicar: () => void }) {
  return (
    <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={aoClicar} className={cn("inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition", classe)}>
      <Icone className="size-4.5" /> {rotulo}
      <kbd className="ml-0.5 hidden rounded-md bg-black/15 px-1.5 py-0.5 text-[10px] font-bold sm:inline">{tecla}</kbd>
    </motion.button>
  );
}

function BotaoSeta({ rotulo, icone: Icone, aoClicar, desativado = false }: { rotulo: string; icone: LucideIcon; aoClicar: () => void; desativado?: boolean }) {
  return (
    <button type="button" onClick={aoClicar} disabled={desativado} aria-label={rotulo} title={rotulo} className="grid size-9 place-items-center rounded-xl border border-borda-forte bg-white/3 text-texto-suave transition hover:bg-white/8 hover:text-texto disabled:opacity-30">
      <Icone className="size-4" />
    </button>
  );
}
