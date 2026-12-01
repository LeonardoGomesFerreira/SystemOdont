/**
 * Lançamentos do caixa — ficam em usuarios/{id}/lancamentos.
 *
 * Os orçamentos APROVADOS já entram no faturamento sozinhos.
 * Aqui ficam só os lançamentos feitos à mão:
 *   entrada: algo fora de orçamento (consulta avulsa, venda de produto...)
 *   saída:   despesa da clínica (material, laboratório, aluguel...)
 *
 * Despesa pode estar "a pagar" (conta que ainda vai vencer) e pode se
 * repetir todo mês (aluguel, salários...): as repetições têm o mesmo grupoId.
 */
import { doc, serverTimestamp, type Timestamp } from "firebase/firestore";
import { setDoc, updateDoc, writeBatch } from "@/services/firebase/gravacao";
import { FORMAS_PAGAMENTO, type FormaPagamento } from "@/constants/orcamentos";
import type { TipoLancamento } from "@/constants/financeiro";
import { db } from "@/services/firebase/conexao";
import { minhaColecao } from "@/services/firebase/dados";
import { hojeIso } from "@/utils/datas";

export interface Lancamento {
  id: string;
  tipo: TipoLancamento;
  descricao: string;
  valorCentavos: number;
  /** "AAAA-MM-DD": quando o dinheiro entrou/saiu. */
  data: string;
  forma: FormaPagamento;
  categoria: string;
  pacienteId: string | null;
  pacienteNome: string;
  observacoes: string;
  /** Despesa já paga? (entrada é sempre true). */
  pago: boolean;
  /** Repetições mensais da mesma despesa compartilham este id. */
  grupoId: string | null;
  criadoEm: Date | null;
}

export type DadosLancamento = Omit<Lancamento, "id" | "criadoEm">;

const COLECAO = "lancamentos";

export function lerLancamento(id: string, dados: Record<string, unknown>): Lancamento {
  const texto = (valor: unknown) => (typeof valor === "string" ? valor : "");
  const forma = texto(dados.forma);
  const marca = dados.criadoEm as Timestamp | null | undefined;
  return {
    id,
    tipo: dados.tipo === "saida" ? "saida" : "entrada",
    descricao: texto(dados.descricao) || "Lançamento",
    valorCentavos: typeof dados.valorCentavos === "number" ? Math.round(Math.abs(dados.valorCentavos)) : 0,
    data: /^\d{4}-\d{2}-\d{2}$/.test(texto(dados.data)) ? texto(dados.data) : hojeIso(),
    forma: FORMAS_PAGAMENTO.some((item) => item.id === forma) ? (forma as FormaPagamento) : "pix",
    categoria: texto(dados.categoria) || (dados.tipo === "saida" ? "outros-saida" : "outros-entrada"),
    pacienteId: texto(dados.pacienteId) || null,
    pacienteNome: texto(dados.pacienteNome),
    observacoes: texto(dados.observacoes),
    pago: dados.tipo !== "saida" || dados.pago !== false,
    grupoId: texto(dados.grupoId) || null,
    criadoEm: marca && typeof marca.toDate === "function" ? marca.toDate() : null,
  };
}

export function criarLancamento(dados: DadosLancamento): { id: string; gravacao: Promise<void> } {
  const referencia = doc(minhaColecao(COLECAO));
  return { id: referencia.id, gravacao: setDoc(referencia, { ...dados, criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp() }) };
}

/** Cria vários de uma vez (ex.: despesa que repete todo mês). */
export function criarLancamentos(lista: DadosLancamento[]): { ids: string[]; gravacao: Promise<void> } {
  const lote = writeBatch(db);
  const ids = lista.map((dados) => {
    const referencia = doc(minhaColecao(COLECAO));
    lote.set(referencia, { ...dados, criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp() });
    return referencia.id;
  });
  return { ids, gravacao: lote.commit() };
}

export function atualizarLancamento(id: string, dados: DadosLancamento): Promise<void> {
  return updateDoc(doc(minhaColecao(COLECAO), id), { ...dados, atualizadoEm: serverTimestamp() });
}

/** Muda os mesmos campos em vários (ex.: novo valor do aluguel nas próximas). */
export function atualizarVarios(ids: string[], campos: Partial<DadosLancamento>): Promise<void> {
  const lote = writeBatch(db);
  for (const id of ids) lote.update(doc(minhaColecao(COLECAO), id), { ...campos, atualizadoEm: serverTimestamp() });
  return lote.commit();
}

/** Marca despesas como pagas (ou volta para "a pagar"). */
export function marcarPagos(lista: Pick<Lancamento, "id">[], pago: boolean): Promise<void> {
  return atualizarVarios(lista.map((item) => item.id), { pago });
}

/** Id para ligar as repetições de uma despesa mensal. */
export const novoGrupo = () => `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function excluirLancamentos(lista: Pick<Lancamento, "id">[]): Promise<void> {
  const lote = writeBatch(db);
  for (const { id } of lista) lote.delete(doc(minhaColecao(COLECAO), id));
  return lote.commit();
}

/** "Desfazer": devolve com o MESMO id. */
export function restaurarLancamentos(lista: Lancamento[]): Promise<void> {
  const lote = writeBatch(db);
  for (const { id, criadoEm, ...dados } of lista) {
    lote.set(doc(minhaColecao(COLECAO), id), { ...dados, criadoEm: criadoEm ?? serverTimestamp(), atualizadoEm: serverTimestamp() });
  }
  return lote.commit();
}
