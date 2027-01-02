/**
 * Orçamentos: status, formas de pagamento e as contas (tudo em CENTAVOS).
 */
import { Banknote, BadgeCheck, CircleX, Clock, CreditCard, FileClock, FileSearch, Handshake, Landmark, Smartphone, Wallet, type LucideIcon } from "lucide-react";
import { hojeIso } from "@/utils/datas";

/* ------------------------------------------------------------------ */
/* Tipos                                                               */
/* ------------------------------------------------------------------ */

/**
 * Etapas do orçamento:
 *   pendente (Em aberto) → analise (Em análise) → aprovado (Fechado · em tratamento) → concluido (Concluído)
 * e, por fora, recusado. "aprovado" mantém o nome antigo para os orçamentos já gravados.
 */
export type StatusOrcamento = "pendente" | "analise" | "aprovado" | "concluido" | "recusado";
/** "vencido" não é gravado: é um em aberto / em análise que passou da validade. */
export type SituacaoOrcamento = StatusOrcamento | "vencido";

/** Ordem do funil (recusado fica de fora). */
export const ETAPAS: StatusOrcamento[] = ["pendente", "analise", "aprovado", "concluido"];
export const TODOS_STATUS: StatusOrcamento[] = [...ETAPAS, "recusado"];

/** Ainda não decidido (pode vencer). */
export const emNegociacao = (status: StatusOrcamento) => status === "pendente" || status === "analise";
/** Fechado ou concluído: o paciente aceitou (entra no financeiro). */
export const foiFechado = (status: StatusOrcamento) => status === "aprovado" || status === "concluido";

/** Orçamento do odontograma (só o paciente e os procedimentos lançados) ou avulso. */
export type TipoOrcamento = "odontograma" | "avulso";

export type FormaPagamento = "pix" | "dinheiro" | "debito" | "credito" | "boleto";

export interface ItemOrcamento {
  id: string;
  descricao: string;
  /** Dente (FDI) ou null quando é geral (limpeza, clareamento...). */
  dente: number | null;
  quantidade: number;
  valorCentavos: number;
  /** De onde veio: plano do odontograma, catálogo de serviços ou digitado. */
  origem: "plano" | "servico" | "manual";
  /** Id da marcação do odontograma (quando origem = "plano"). */
  marcacaoId: string | null;
  /** "AAAA-MM-DD" em que este procedimento foi pago ("" = não pago). Usado quando o paciente paga por procedimento. */
  pagoEm: string;
}

export interface Desconto {
  tipo: "percentual" | "valor";
  /** Percentual (0 a 100) ou centavos. */
  valor: number;
}

export interface Pagamento {
  forma: FormaPagamento;
  /** 1 = à vista. */
  parcelas: number;
  entradaCentavos: number;
}

/* ------------------------------------------------------------------ */
/* Visual                                                              */
/* ------------------------------------------------------------------ */

export const SITUACOES: Record<SituacaoOrcamento, { rotulo: string; icone: LucideIcon; texto: string; fundo: string; borda: string; ponto: string }> = {
  pendente: { rotulo: "Em aberto", icone: Clock, texto: "text-aviso", fundo: "bg-aviso/10", borda: "border-aviso/30", ponto: "bg-aviso" },
  analise: { rotulo: "Em análise", icone: FileSearch, texto: "text-ciano", fundo: "bg-ciano/10", borda: "border-ciano/30", ponto: "bg-ciano" },
  aprovado: { rotulo: "Fechado", icone: Handshake, texto: "text-azul", fundo: "bg-azul/12", borda: "border-azul/35", ponto: "bg-azul" },
  concluido: { rotulo: "Concluído", icone: BadgeCheck, texto: "text-sucesso", fundo: "bg-sucesso/10", borda: "border-sucesso/30", ponto: "bg-sucesso" },
  recusado: { rotulo: "Recusado", icone: CircleX, texto: "text-perigo", fundo: "bg-perigo/10", borda: "border-perigo/30", ponto: "bg-perigo" },
  vencido: { rotulo: "Vencido", icone: FileClock, texto: "text-texto-apagado", fundo: "bg-white/5", borda: "border-borda-forte", ponto: "bg-texto-apagado" },
};

export const FORMAS_PAGAMENTO: { id: FormaPagamento; rotulo: string; icone: LucideIcon; parcela: boolean }[] = [
  { id: "pix", rotulo: "PIX", icone: Smartphone, parcela: false },
  { id: "dinheiro", rotulo: "Dinheiro", icone: Banknote, parcela: false },
  { id: "debito", rotulo: "Débito", icone: CreditCard, parcela: false },
  { id: "credito", rotulo: "Crédito", icone: Wallet, parcela: true },
  { id: "boleto", rotulo: "Boleto", icone: Landmark, parcela: true },
];

export const FORMA_POR_ID = new Map(FORMAS_PAGAMENTO.map((forma) => [forma.id, forma]));

/** Validade padrão de um orçamento novo. */
export const DIAS_DE_VALIDADE = 30;

/* ------------------------------------------------------------------ */
/* Contas                                                              */
/* ------------------------------------------------------------------ */

export interface Totais {
  subtotal: number;
  desconto: number;
  total: number;
  /** Valor de cada parcela (depois da entrada). */
  parcela: number;
  /** Quantos itens (somando as quantidades). */
  quantidade: number;
}

export function calcularTotais(itens: ItemOrcamento[], desconto: Desconto, pagamento: Pagamento): Totais {
  const subtotal = itens.reduce((soma, item) => soma + item.valorCentavos * item.quantidade, 0);
  const bruto = desconto.tipo === "percentual" ? Math.round((subtotal * Math.min(desconto.valor, 100)) / 100) : desconto.valor;
  const valorDesconto = Math.min(Math.max(bruto, 0), subtotal);
  const total = subtotal - valorDesconto;
  const parcelas = Math.max(1, pagamento.parcelas);
  const restante = Math.max(0, total - Math.min(pagamento.entradaCentavos, total));
  return {
    subtotal,
    desconto: valorDesconto,
    total,
    parcela: parcelas > 1 ? Math.ceil(restante / parcelas) : restante,
    quantidade: itens.reduce((soma, item) => soma + item.quantidade, 0),
  };
}

/** Em aberto / em análise com a validade vencida aparece como "Vencido". */
export function situacaoDe(status: StatusOrcamento, validade: string, hoje = hojeIso()): SituacaoOrcamento {
  return emNegociacao(status) && validade && validade < hoje ? "vencido" : status;
}

/** Explicação curta de cada etapa (dicas na tela). */
export const DICA_STATUS: Record<SituacaoOrcamento, string> = {
  pendente: "Criado, ainda não apresentado ou sem resposta",
  analise: "O paciente está pensando / negociando",
  aprovado: "Paciente aceitou · tratamento em andamento",
  concluido: "Tratamento terminado",
  recusado: "O paciente não quis fazer",
  vencido: "Passou da validade sem resposta",
};

/* ------------------------------------------------------------------ */
/* Pagamento por procedimento                                          */
/* ------------------------------------------------------------------ */

/** Valor do item já com a parte dele no desconto do orçamento (proporcional). */
export function valorLiquidoDoItem(item: ItemOrcamento, totais: Totais): number {
  if (totais.subtotal <= 0) return 0;
  const bruto = item.valorCentavos * item.quantidade;
  return Math.round(bruto - (totais.desconto * bruto) / totais.subtotal);
}

export interface Recebimento {
  /** Quanto já foi pago (com desconto proporcional). */
  pago: number;
  /** Quanto falta. */
  aReceber: number;
  itensPagos: number;
  itens: number;
}

/** Pago x a receber de um orçamento que é pago por procedimento. */
export function recebimentoDe(itens: ItemOrcamento[], totais: Totais): Recebimento {
  const pago = itens.filter((item) => item.pagoEm).reduce((soma, item) => soma + valorLiquidoDoItem(item, totais), 0);
  return { pago: Math.min(pago, totais.total), aReceber: Math.max(0, totais.total - pago), itensPagos: itens.filter((item) => item.pagoEm).length, itens: itens.length };
}

/** "Em 12x de R$ 150,00" / "À vista" */
export function textoPagamento(pagamento: Pagamento, totais: Totais, formatar: (centavos: number) => string): string {
  const forma = FORMA_POR_ID.get(pagamento.forma)?.rotulo ?? "";
  const entrada = pagamento.entradaCentavos > 0 && pagamento.parcelas > 1 ? `entrada de ${formatar(Math.min(pagamento.entradaCentavos, totais.total))} + ` : "";
  if (pagamento.parcelas <= 1) return `${forma} · à vista`;
  return `${forma} · ${entrada}${pagamento.parcelas}x de ${formatar(totais.parcela)}`;
}

/** Número curto e legível: "ORC-2611-4F7K" (ano/mês + 4 letras do id). */
export function numeroDoOrcamento(id: string, criadoEm: Date | null): string {
  const data = criadoEm ?? new Date();
  const anoMes = `${String(data.getFullYear()).slice(2)}${String(data.getMonth() + 1).padStart(2, "0")}`;
  return `ORC-${anoMes}-${id.slice(-4).toUpperCase()}`;
}

/** Id curto para itens (não precisa ser único no mundo, só no orçamento). */
export const novoIdItem = () => `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
