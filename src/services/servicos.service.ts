/**
 * Serviços (procedimentos) da clínica.
 * Ficam em usuarios/{id}/servicos — cada conta só vê os seus.
 *
 * As funções NÃO esperam o servidor responder: o Firestore grava na hora
 * no computador (a tela atualiza na mesma hora, até sem internet) e
 * sincroniza sozinho. Se o servidor recusar, a Promise dá erro.
 */
import { doc, serverTimestamp } from "firebase/firestore";
import { setDoc, updateDoc, writeBatch } from "@/services/firebase/gravacao";
import { db } from "@/services/firebase/conexao";
import { minhaColecao } from "@/services/firebase/dados";
import type { GrupoDente } from "@/constants/odontograma";

export interface Servico {
  id: string;
  nome: string;
  /** Valor em centavos (15090 = R$ 150,90). */
  valorCentavos: number;
  categoria: string;
  /** Duração estimada em minutos, ou null. */
  duracaoMinutos: number | null;
  descricao: string;
  /** Para quais dentes vale: todos, só anteriores ou só posteriores. */
  dentes: "todos" | GrupoDente;
}

export type DadosServico = Omit<Servico, "id">;

const COLECAO = "servicos";

/** Cria e devolve o id já gerado (a gravação segue em segundo plano). */
export function criarServico(dados: DadosServico): { id: string; gravacao: Promise<void> } {
  const referencia = doc(minhaColecao(COLECAO));
  const gravacao = setDoc(referencia, { ...dados, criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp() });
  return { id: referencia.id, gravacao };
}

export function atualizarServico(id: string, dados: DadosServico): Promise<void> {
  return updateDoc(doc(minhaColecao(COLECAO), id), { ...dados, atualizadoEm: serverTimestamp() });
}

/** Exclui vários de uma vez (tudo ou nada). */
export function excluirServicos(servicos: Servico[]): Promise<void> {
  const lote = writeBatch(db);
  for (const servico of servicos) lote.delete(doc(minhaColecao(COLECAO), servico.id));
  return lote.commit();
}

/** "Desfazer": devolve os serviços excluídos com o MESMO id. */
export function restaurarServicos(servicos: Servico[]): Promise<void> {
  const lote = writeBatch(db);
  for (const { id, ...dados } of servicos) {
    lote.set(doc(minhaColecao(COLECAO), id), { ...dados, criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp() });
  }
  return lote.commit();
}
