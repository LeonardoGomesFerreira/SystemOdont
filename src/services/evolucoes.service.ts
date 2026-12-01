/**
 * Evolução clínica (o "diário" do tratamento) — fica em usuarios/{id}/evolucoes.
 *
 * Cada registro diz o que foi feito no paciente num dia:
 *   { data: "2026-11-04", procedimentos: ["Restauração O M no 16"], dentes: [16], descricao: "..." }
 *
 * As funções não esperam o servidor: a tela atualiza na hora (até sem
 * internet) e o Firestore sincroniza sozinho.
 */
import { doc, serverTimestamp, type Timestamp } from "firebase/firestore";
import { setDoc, updateDoc, writeBatch } from "@/services/firebase/gravacao";
import { db } from "@/services/firebase/conexao";
import { minhaColecao } from "@/services/firebase/dados";

export interface Evolucao {
  id: string;
  pacienteId: string;
  pacienteNome: string;
  /** "AAAA-MM-DD" */
  data: string;
  procedimentos: string[];
  dentes: number[];
  descricao: string;
  /** "odontograma" = criada sozinha ao marcar itens do plano como feitos. */
  origem: "manual" | "odontograma";
  criadoEm: Date | null;
}

export type DadosEvolucao = Omit<Evolucao, "id" | "criadoEm">;

const COLECAO = "evolucoes";

const texto = (valor: unknown) => (typeof valor === "string" ? valor : "");

export function lerEvolucao(id: string, dados: Record<string, unknown>): Evolucao {
  const criado = dados.criadoEm as Timestamp | null | undefined;
  return {
    id,
    pacienteId: texto(dados.pacienteId),
    pacienteNome: texto(dados.pacienteNome) || "Paciente",
    data: texto(dados.data),
    procedimentos: Array.isArray(dados.procedimentos) ? (dados.procedimentos as unknown[]).filter((item): item is string => typeof item === "string") : [],
    dentes: Array.isArray(dados.dentes) ? (dados.dentes as unknown[]).filter((item): item is number => typeof item === "number") : [],
    descricao: texto(dados.descricao),
    origem: dados.origem === "odontograma" ? "odontograma" : "manual",
    criadoEm: criado && typeof criado.toDate === "function" ? criado.toDate() : null,
  };
}

export function criarEvolucao(dados: DadosEvolucao): { evolucao: Evolucao; gravacao: Promise<void> } {
  const referencia = doc(minhaColecao(COLECAO));
  const gravacao = setDoc(referencia, { ...dados, criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp() });
  return { evolucao: { ...dados, id: referencia.id, criadoEm: new Date() }, gravacao };
}

export function atualizarEvolucao(id: string, dados: Partial<DadosEvolucao>): Promise<void> {
  return updateDoc(doc(minhaColecao(COLECAO), id), { ...dados, atualizadoEm: serverTimestamp() });
}

/** Exclui várias de uma vez (tudo ou nada). */
export function excluirEvolucoes(lista: Evolucao[]): Promise<void> {
  const lote = writeBatch(db);
  for (const evolucao of lista) lote.delete(doc(minhaColecao(COLECAO), evolucao.id));
  return lote.commit();
}

/** "Desfazer": devolve com o mesmo id e a data original. */
export function restaurarEvolucoes(lista: Evolucao[]): Promise<void> {
  const lote = writeBatch(db);
  for (const { id, criadoEm, ...dados } of lista) {
    lote.set(doc(minhaColecao(COLECAO), id), { ...dados, criadoEm: criadoEm ?? serverTimestamp(), atualizadoEm: serverTimestamp() });
  }
  return lote.commit();
}
