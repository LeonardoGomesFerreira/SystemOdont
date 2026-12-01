/**
 * Documentos emitidos (receitas, atestados, declarações) — ficam em
 * usuarios/{id}/documentos.
 *
 * Guardamos os DADOS (não o PDF): o PDF é gerado de novo na hora de abrir,
 * baixar ou reenviar, sempre com o cabeçalho atual da clínica.
 */
import { doc, serverTimestamp, type Timestamp } from "firebase/firestore";
import type { DadosAtestado, DadosDeclaracao, DadosReceita, TipoDocumento } from "@/constants/documentos";
import { db } from "@/services/firebase/conexao";
import { minhaColecao } from "@/services/firebase/dados";
import { setDoc, updateDoc, writeBatch } from "@/services/firebase/gravacao";

export type DadosDocumento =
  | { tipo: "receita"; dados: DadosReceita }
  | { tipo: "atestado"; dados: DadosAtestado }
  | { tipo: "declaracao"; dados: DadosDeclaracao };

export type DocumentoEmitido = DadosDocumento & {
  id: string;
  pacienteId: string;
  pacienteNome: string;
  /** "AAAA-MM-DD" (data que aparece no documento). */
  data: string;
  /** Linha curta para a lista ("Amoxicilina, Dipirona" / "2 dias · CID K04.7"). */
  resumo: string;
  /** Quando foi mandado pelo WhatsApp pela última vez. */
  enviadoEm: Date | null;
  criadoEm: Date | null;
};

const COLECAO = "documentos";
const TIPOS: TipoDocumento[] = ["receita", "atestado", "declaracao"];

const texto = (valor: unknown) => (typeof valor === "string" ? valor : "");
const data = (valor: unknown) => {
  const marca = valor as Timestamp | null | undefined;
  return marca && typeof marca.toDate === "function" ? marca.toDate() : null;
};

export function lerDocumento(id: string, bruto: Record<string, unknown>): DocumentoEmitido {
  const tipo = TIPOS.includes(bruto.tipo as TipoDocumento) ? (bruto.tipo as TipoDocumento) : "receita";
  return {
    id,
    tipo,
    dados: (bruto.dados ?? {}) as never,
    pacienteId: texto(bruto.pacienteId),
    pacienteNome: texto(bruto.pacienteNome),
    data: texto(bruto.data),
    resumo: texto(bruto.resumo),
    enviadoEm: data(bruto.enviadoEm),
    criadoEm: data(bruto.criadoEm),
  } as DocumentoEmitido;
}

export type NovoDocumento = Omit<DocumentoEmitido, "id" | "criadoEm" | "enviadoEm">;

/** Registra o documento (devolve o id na hora, funciona offline). */
export function registrarDocumento(documento: NovoDocumento): { id: string; gravacao: Promise<void> } {
  const referencia = doc(minhaColecao(COLECAO));
  const gravacao = setDoc(referencia, { ...documento, enviadoEm: null, criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp() });
  return { id: referencia.id, gravacao };
}

/** Atualiza o conteúdo (quando o documento é emitido de novo depois de editar). */
export function atualizarDocumento(id: string, documento: NovoDocumento): Promise<void> {
  return updateDoc(doc(minhaColecao(COLECAO), id), { ...documento, atualizadoEm: serverTimestamp() });
}

export function marcarEnviado(id: string): Promise<void> {
  return updateDoc(doc(minhaColecao(COLECAO), id), { enviadoEm: serverTimestamp() });
}

export function excluirDocumentos(lista: Pick<DocumentoEmitido, "id">[]): Promise<void> {
  const lote = writeBatch(db);
  for (const { id } of lista) lote.delete(doc(minhaColecao(COLECAO), id));
  return lote.commit();
}

/** "Desfazer": devolve com o MESMO id. */
export function restaurarDocumentos(lista: DocumentoEmitido[]): Promise<void> {
  const lote = writeBatch(db);
  for (const { id, criadoEm, enviadoEm, ...dados } of lista) {
    lote.set(doc(minhaColecao(COLECAO), id), { ...dados, enviadoEm: enviadoEm ?? null, criadoEm: criadoEm ?? serverTimestamp(), atualizadoEm: serverTimestamp() });
  }
  return lote.commit();
}
