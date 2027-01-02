/**
 * Orçamentos — ficam em usuarios/{id}/orcamentos.
 *
 * O nome e o telefone do paciente e os valores dos itens são COPIADOS para
 * dentro do orçamento: se o preço de um serviço mudar amanhã, o orçamento
 * que o paciente recebeu continua igual.
 */
import { doc, serverTimestamp, type Timestamp } from "firebase/firestore";
import { setDoc, updateDoc, writeBatch } from "@/services/firebase/gravacao";
import {
  DIAS_DE_VALIDADE,
  emNegociacao,
  FORMAS_PAGAMENTO,
  TODOS_STATUS,
  type Desconto,
  type FormaPagamento,
  type ItemOrcamento,
  type Pagamento,
  type StatusOrcamento,
  type TipoOrcamento,
} from "@/constants/orcamentos";
import { db } from "@/services/firebase/conexao";
import { minhaColecao } from "@/services/firebase/dados";
import { hojeIso, paraIso, somarDias } from "@/utils/datas";

export interface Orcamento {
  id: string;
  pacienteId: string;
  pacienteNome: string;
  pacienteTelefone: string;
  pacienteCpf: string;
  itens: ItemOrcamento[];
  desconto: Desconto;
  pagamento: Pagamento;
  status: StatusOrcamento;
  /** "odontograma" = feito a partir do odontograma do paciente; "avulso" = montado à mão. */
  tipo: TipoOrcamento;
  /** O paciente paga procedimento por procedimento (marca o que já foi pago, item a item). */
  pagarPorProcedimento: boolean;
  /** "AAAA-MM-DD": até quando o preço vale. */
  validade: string;
  observacoes: string;
  /** Quando foi fechado (aprovado) ou recusado. */
  decididoEm: Date | null;
  /** Quando o tratamento foi concluído. */
  concluidoEm: Date | null;
  criadoEm: Date | null;
  atualizadoEm: Date | null;
}

export type DadosOrcamento = Omit<Orcamento, "id" | "decididoEm" | "concluidoEm" | "criadoEm" | "atualizadoEm">;

const COLECAO = "orcamentos";
const STATUS: StatusOrcamento[] = TODOS_STATUS;

export const novaValidade = () => somarDias(hojeIso(), DIAS_DE_VALIDADE);

/* ------------------------------------------------------------------ */
/* Leitura (aceita documentos antigos do outro sistema)                */
/* ------------------------------------------------------------------ */

const texto = (valor: unknown) => (typeof valor === "string" ? valor : "");
const numero = (valor: unknown) => (typeof valor === "number" && Number.isFinite(valor) ? valor : 0);
const data = (valor: unknown): Date | null => {
  const marca = valor as Timestamp | null | undefined;
  return marca && typeof marca.toDate === "function" ? marca.toDate() : null;
};

function lerItem(bruto: Record<string, unknown>, indice: number): ItemOrcamento {
  return {
    id: texto(bruto.id) || `antigo${indice}`,
    descricao: texto(bruto.descricao) || texto(bruto.nome) || "Item",
    dente: typeof bruto.dente === "number" ? bruto.dente : null,
    quantidade: Math.max(1, Math.round(numero(bruto.quantidade)) || 1),
    // Sistema antigo guardava em reais ("valor": 150.9)
    valorCentavos: typeof bruto.valorCentavos === "number" ? Math.round(bruto.valorCentavos) : Math.round(numero(bruto.valor) * 100),
    origem: bruto.origem === "plano" || bruto.origem === "servico" ? bruto.origem : "manual",
    marcacaoId: texto(bruto.marcacaoId) || null,
    pagoEm: /^\d{4}-\d{2}-\d{2}$/.test(texto(bruto.pagoEm)) ? texto(bruto.pagoEm) : "",
  };
}

export function lerOrcamento(id: string, dados: Record<string, unknown>): Orcamento {
  const lista = (valor: unknown) => (Array.isArray(valor) ? (valor as Record<string, unknown>[]) : []);
  // Formato antigo: itensExtra + procedimentosUsados, desconto solto
  const itens = Array.isArray(dados.itens) ? lista(dados.itens) : [...lista(dados.procedimentosUsados), ...lista(dados.itensExtra)];

  const descontoBruto = dados.desconto;
  const desconto: Desconto =
    descontoBruto && typeof descontoBruto === "object"
      ? {
          tipo: (descontoBruto as Record<string, unknown>).tipo === "valor" ? "valor" : "percentual",
          valor: numero((descontoBruto as Record<string, unknown>).valor),
        }
      : dados.tipoDesconto === "valor"
        ? { tipo: "valor", valor: Math.round(numero(descontoBruto) * 100) }
        : { tipo: "percentual", valor: numero(descontoBruto) };

  const pagamentoBruto = (dados.pagamento ?? {}) as Record<string, unknown>;
  const formaBruta = texto(pagamentoBruto.forma) || texto(dados.formaPagamento);
  const forma: FormaPagamento = FORMAS_PAGAMENTO.some((item) => item.id === formaBruta) ? (formaBruta as FormaPagamento) : "pix";

  const criadoEm = data(dados.criadoEm) ?? data(dados.createdAt);
  return {
    id,
    pacienteId: texto(dados.pacienteId),
    pacienteNome: texto(dados.pacienteNome) || "Paciente",
    pacienteTelefone: texto(dados.pacienteTelefone),
    pacienteCpf: texto(dados.pacienteCpf),
    itens: itens.map(lerItem),
    desconto,
    pagamento: { forma, parcelas: Math.min(24, Math.max(1, Math.round(numero(pagamentoBruto.parcelas)) || 1)), entradaCentavos: Math.round(numero(pagamentoBruto.entradaCentavos)) },
    status: STATUS.includes(dados.status as StatusOrcamento) ? (dados.status as StatusOrcamento) : "pendente",
    tipo: dados.tipo === "odontograma" ? "odontograma" : "avulso",
    pagarPorProcedimento: dados.pagarPorProcedimento === true,
    validade: texto(dados.validade) || (criadoEm ? somarDias(paraIso(criadoEm), DIAS_DE_VALIDADE) : novaValidade()),
    observacoes: texto(dados.observacoes),
    decididoEm: data(dados.decididoEm),
    concluidoEm: data(dados.concluidoEm),
    criadoEm,
    atualizadoEm: data(dados.atualizadoEm),
  };
}

/* ------------------------------------------------------------------ */
/* Gravação                                                            */
/* ------------------------------------------------------------------ */

/**
 * Datas que mudam com a etapa:
 *   - decididoEm: quando saiu da negociação (fechou ou recusou). Ir de "Fechado" para
 *     "Concluído" NÃO mexe nela (é a data que o financeiro usa).
 *   - concluidoEm: quando foi concluído.
 */
function datasDaEtapa(novo: StatusOrcamento, anterior: StatusOrcamento | null): Record<string, unknown> {
  const campos: Record<string, unknown> = {};
  if (emNegociacao(novo)) campos.decididoEm = null;
  else if (anterior === null || emNegociacao(anterior) || (novo === "recusado") !== (anterior === "recusado")) campos.decididoEm = serverTimestamp();
  if (novo !== "concluido") campos.concluidoEm = null;
  else if (anterior !== "concluido") campos.concluidoEm = serverTimestamp();
  return campos;
}

/** Cria e devolve o id já gerado (a gravação segue em segundo plano). */
export function criarOrcamento(dados: DadosOrcamento): { id: string; gravacao: Promise<void> } {
  const referencia = doc(minhaColecao(COLECAO));
  const gravacao = setDoc(referencia, {
    ...dados,
    decididoEm: null,
    concluidoEm: null,
    ...datasDaEtapa(dados.status, null),
    criadoEm: serverTimestamp(),
    atualizadoEm: serverTimestamp(),
  });
  return { id: referencia.id, gravacao };
}

export function atualizarOrcamento(id: string, dados: DadosOrcamento, statusAnterior: StatusOrcamento): Promise<void> {
  return updateDoc(doc(minhaColecao(COLECAO), id), {
    ...dados,
    ...(dados.status !== statusAnterior ? datasDaEtapa(dados.status, statusAnterior) : {}),
    atualizadoEm: serverTimestamp(),
  });
}

/** Muda o status de vários (aprovar/recusar/reabrir em massa). */
export function mudarStatus(lista: Orcamento[], status: StatusOrcamento): Promise<void> {
  const lote = writeBatch(db);
  for (const orcamento of lista) {
    lote.update(doc(minhaColecao(COLECAO), orcamento.id), { status, ...datasDaEtapa(status, orcamento.status), atualizadoEm: serverTimestamp() });
  }
  return lote.commit();
}

/** "Desfazer" da troca de status: volta cada um para o que era. */
export function voltarStatus(lista: Orcamento[]): Promise<void> {
  const lote = writeBatch(db);
  for (const orcamento of lista) {
    lote.update(doc(minhaColecao(COLECAO), orcamento.id), { status: orcamento.status, decididoEm: orcamento.decididoEm, concluidoEm: orcamento.concluidoEm, atualizadoEm: serverTimestamp() });
  }
  return lote.commit();
}

/** Marca / desmarca procedimentos como pagos (na data informada). Liga o "pagar por procedimento". */
export function marcarPagamento(orcamento: Orcamento, ids: string[], pagoEm: string): Promise<void> {
  const marcar = new Set(ids);
  const itens = orcamento.itens.map((item) => (marcar.has(item.id) ? { ...item, pagoEm } : item));
  return updateDoc(doc(minhaColecao(COLECAO), orcamento.id), { itens, pagarPorProcedimento: true, atualizadoEm: serverTimestamp() });
}

/** Liga/desliga o pagamento por procedimento. */
export function definirPagarPorProcedimento(orcamento: Orcamento, ligado: boolean): Promise<void> {
  return updateDoc(doc(minhaColecao(COLECAO), orcamento.id), { pagarPorProcedimento: ligado, atualizadoEm: serverTimestamp() });
}

/** Exclui vários de uma vez (tudo ou nada). */
export function excluirOrcamentos(lista: Orcamento[]): Promise<void> {
  const lote = writeBatch(db);
  for (const orcamento of lista) lote.delete(doc(minhaColecao(COLECAO), orcamento.id));
  return lote.commit();
}

/** "Desfazer": devolve os orçamentos excluídos com o MESMO id e as mesmas datas. */
export function restaurarOrcamentos(lista: Orcamento[]): Promise<void> {
  const lote = writeBatch(db);
  for (const { id, criadoEm, atualizadoEm, ...dados } of lista) {
    lote.set(doc(minhaColecao(COLECAO), id), { ...dados, criadoEm: criadoEm ?? serverTimestamp(), atualizadoEm: atualizadoEm ?? serverTimestamp() });
  }
  return lote.commit();
}
