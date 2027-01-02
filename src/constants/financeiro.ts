/**
 * Financeiro: o faturamento vem SOZINHO dos orçamentos aprovados;
 * despesas e entradas avulsas são lançadas à mão. Também: categorias e períodos.
 * Dinheiro sempre em CENTAVOS.
 */
import {
  BadgeDollarSign,
  Building2,
  CircleEllipsis,
  FlaskConical,
  Landmark,
  Megaphone,
  Package,
  PlugZap,
  Stethoscope,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { calcularTotais, foiFechado, recebimentoDe, valorLiquidoDoItem } from "@/constants/orcamentos";
import type { Orcamento } from "@/services/orcamentos.service";
import { deIso, hojeIso, paraIso, somarDias } from "@/utils/datas";

export type TipoLancamento = "entrada" | "saida";

export interface Categoria {
  id: string;
  rotulo: string;
  icone: LucideIcon;
}

export const CATEGORIAS: Record<TipoLancamento, Categoria[]> = {
  entrada: [
    { id: "consulta", rotulo: "Consulta avulsa", icone: Stethoscope },
    { id: "produtos", rotulo: "Venda de produtos", icone: BadgeDollarSign },
    { id: "outros-entrada", rotulo: "Outros", icone: CircleEllipsis },
  ],
  saida: [
    { id: "materiais", rotulo: "Materiais", icone: Package },
    { id: "laboratorio", rotulo: "Laboratório", icone: FlaskConical },
    { id: "aluguel", rotulo: "Aluguel", icone: Building2 },
    { id: "salarios", rotulo: "Salários", icone: Users },
    { id: "contas", rotulo: "Água, luz e internet", icone: PlugZap },
    { id: "impostos", rotulo: "Impostos e taxas", icone: Landmark },
    { id: "equipamentos", rotulo: "Equipamentos", icone: Wrench },
    { id: "marketing", rotulo: "Marketing", icone: Megaphone },
    { id: "outros-saida", rotulo: "Outros", icone: CircleEllipsis },
  ],
};

export const CATEGORIA_POR_ID = new Map([...CATEGORIAS.entrada, ...CATEGORIAS.saida].map((categoria) => [categoria.id, categoria]));

/** Soma meses mantendo o dia (31/01 + 1 mês = 28/02). */
export function somarMeses(iso: string, meses: number): string {
  const data = deIso(iso);
  const dia = data.getDate();
  data.setDate(1);
  data.setMonth(data.getMonth() + meses);
  const ultimo = new Date(data.getFullYear(), data.getMonth() + 1, 0).getDate();
  data.setDate(Math.min(dia, ultimo));
  return paraIso(data);
}

/* ------------------------------------------------------------------ */
/* Orçamentos aprovados = faturamento                                  */
/* ------------------------------------------------------------------ */

export interface Faturado {
  orcamento: Orcamento;
  /** "AAAA-MM-DD": dia em que o dinheiro entra no financeiro. */
  data: string;
  total: number;
  /** Pago por procedimento: quantos procedimentos foram pagos neste dia (senão, undefined = o orçamento inteiro). */
  procedimentos?: number;
}

/**
 * O que entra no faturamento:
 *   - orçamento fechado (ou concluído): o total, no dia em que foi fechado;
 *   - se o paciente paga por procedimento: cada procedimento pago, no dia do pagamento.
 */
export function faturamentoDe(orcamentos: Orcamento[]): Faturado[] {
  const lista: Faturado[] = [];
  for (const orcamento of orcamentos) {
    if (!foiFechado(orcamento.status)) continue;
    const totais = calcularTotais(orcamento.itens, orcamento.desconto, orcamento.pagamento);
    if (totais.total <= 0) continue;
    if (!orcamento.pagarPorProcedimento) {
      lista.push({ orcamento, data: paraIso(orcamento.decididoEm ?? orcamento.criadoEm ?? new Date()), total: totais.total });
      continue;
    }
    const porDia = new Map<string, { total: number; procedimentos: number }>();
    for (const item of orcamento.itens) {
      if (!item.pagoEm) continue;
      const dia = porDia.get(item.pagoEm) ?? { total: 0, procedimentos: 0 };
      dia.total += valorLiquidoDoItem(item, totais);
      dia.procedimentos += 1;
      porDia.set(item.pagoEm, dia);
    }
    for (const [data, dia] of porDia) if (dia.total > 0) lista.push({ orcamento, data, total: dia.total, procedimentos: dia.procedimentos });
  }
  return lista.sort((a, b) => b.data.localeCompare(a.data));
}

export interface AReceber {
  orcamento: Orcamento;
  valor: number;
  pagos: number;
  itens: number;
}

/** Orçamentos fechados pagos por procedimento que ainda têm procedimento sem pagar. */
export function aReceberDe(orcamentos: Orcamento[]): AReceber[] {
  return orcamentos
    .filter((orcamento) => foiFechado(orcamento.status) && orcamento.pagarPorProcedimento)
    .map((orcamento) => {
      const recebimento = recebimentoDe(orcamento.itens, calcularTotais(orcamento.itens, orcamento.desconto, orcamento.pagamento));
      return { orcamento, valor: recebimento.aReceber, pagos: recebimento.itensPagos, itens: recebimento.itens };
    })
    .filter((item) => item.valor > 0)
    .sort((a, b) => b.valor - a.valor);
}

/* ------------------------------------------------------------------ */
/* Períodos                                                            */
/* ------------------------------------------------------------------ */

export type TipoPeriodo = "dia" | "semana" | "mes" | "ano";

export interface Periodo {
  inicio: string;
  fim: string;
  rotulo: string;
  /** O período imediatamente anterior (para comparar). */
  anterior: { inicio: string; fim: string };
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const DIAS_CURTOS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** Segunda-feira da semana. */
function segunda(iso: string): string {
  return somarDias(iso, -((deIso(iso).getDay() + 6) % 7));
}

/** Período a partir de hoje, andando "deslocamento" passos (−1 = anterior). */
export function periodoDe(tipo: TipoPeriodo, deslocamento: number, hoje = hojeIso()): Periodo {
  if (tipo === "dia") {
    const dia = somarDias(hoje, deslocamento);
    const data = deIso(dia);
    const rotulo = deslocamento === 0 ? "Hoje" : deslocamento === -1 ? "Ontem" : `${DIAS_CURTOS[data.getDay()]}, ${data.getDate()} de ${MESES[data.getMonth()]}`;
    return { inicio: dia, fim: dia, rotulo, anterior: { inicio: somarDias(dia, -1), fim: somarDias(dia, -1) } };
  }
  if (tipo === "semana") {
    const inicio = somarDias(segunda(hoje), deslocamento * 7);
    const fim = somarDias(inicio, 6);
    const [a, b] = [deIso(inicio), deIso(fim)];
    const rotulo = deslocamento === 0 ? "Esta semana" : deslocamento === -1 ? "Semana passada" : `${a.getDate()} ${MESES_CURTOS[a.getMonth()]} – ${b.getDate()} ${MESES_CURTOS[b.getMonth()]}`;
    return { inicio, fim, rotulo, anterior: { inicio: somarDias(inicio, -7), fim: somarDias(inicio, -1) } };
  }
  if (tipo === "mes") {
    const primeiro = somarMeses(`${hoje.slice(0, 7)}-01`, deslocamento);
    const data = deIso(primeiro);
    const fim = paraIso(new Date(data.getFullYear(), data.getMonth() + 1, 0));
    const anterior = somarMeses(primeiro, -1);
    const rotulo = deslocamento === 0 ? "Este mês" : `${MESES[data.getMonth()]} de ${data.getFullYear()}`;
    return { inicio: primeiro, fim, rotulo: rotulo.charAt(0).toUpperCase() + rotulo.slice(1), anterior: { inicio: anterior, fim: somarDias(primeiro, -1) } };
  }
  const ano = Number(hoje.slice(0, 4)) + deslocamento;
  return { inicio: `${ano}-01-01`, fim: `${ano}-12-31`, rotulo: deslocamento === 0 ? `${ano} (este ano)` : String(ano), anterior: { inicio: `${ano - 1}-01-01`, fim: `${ano - 1}-12-31` } };
}

export interface Fatia {
  rotulo: string;
  /** Rótulo longo (dica do mouse). */
  titulo: string;
  inicio: string;
  fim: string;
}

/** As barras do gráfico: dias da semana, dias do mês ou meses do ano. No modo "dia", a semana do dia. */
export function fatiasDe(tipo: TipoPeriodo, periodo: Periodo): Fatia[] {
  if (tipo === "ano") {
    const ano = Number(periodo.inicio.slice(0, 4));
    return MESES_CURTOS.map((rotulo, mes) => {
      const inicio = paraIso(new Date(ano, mes, 1));
      return { rotulo, titulo: `${MESES[mes]} de ${ano}`, inicio, fim: paraIso(new Date(ano, mes + 1, 0)) };
    });
  }
  const inicio = tipo === "dia" ? segunda(periodo.inicio) : periodo.inicio;
  const fim = tipo === "dia" ? somarDias(inicio, 6) : periodo.fim;
  const lista: Fatia[] = [];
  for (let dia = inicio; dia <= fim; dia = somarDias(dia, 1)) {
    const data = deIso(dia);
    lista.push({
      rotulo: tipo === "mes" ? String(data.getDate()) : DIAS_CURTOS[data.getDay()]!,
      titulo: data.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }),
      inicio: dia,
      fim: dia,
    });
  }
  return lista;
}

/** Variação percentual (null quando não há base para comparar). */
export function variacao(atual: number, anterior: number): number | null {
  if (anterior === 0 && atual === 0) return 0;
  // Base zero ou negativa (ex.: saldo no vermelho): porcentagem não faz sentido
  if (anterior <= 0) return null;
  return Math.round(((atual - anterior) / anterior) * 1000) / 10;
}
