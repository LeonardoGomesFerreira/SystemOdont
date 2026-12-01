/**
 * Odontogramas — ficam em usuarios/{id}/odontogramas/{idDoPaciente}.
 *
 * Cada paciente tem UM odontograma, com a lista de marcações:
 *   { dente: 16, condicao: "carie", faces: ["O", "M"], estado: "planejado" }
 *
 * As funções não esperam o servidor: a tela atualiza na hora (até sem
 * internet) e o Firestore sincroniza sozinho.
 */
import { doc, serverTimestamp, type Timestamp } from "firebase/firestore";
import { setDoc, writeBatch } from "@/services/firebase/gravacao";
import { CONDICAO_POR_ID, FACES, type CondicaoId, type Denticao, type Estado, type Face } from "@/constants/odontograma";
import { db } from "@/services/firebase/conexao";
import { minhaColecao } from "@/services/firebase/dados";

export interface Marcacao {
  id: string;
  dente: number;
  condicao: CondicaoId;
  /** Faces marcadas (vazio = o dente inteiro). */
  faces: Face[];
  estado: Estado;
  observacao: string;
  /** "AAAA-MM-DD" */
  criadaEm: string;
  /** "AAAA-MM-DD" quando foi marcada como feita. */
  realizadaEm: string;
}

export interface Odontograma {
  id: string;
  pacienteId: string;
  pacienteNome: string;
  /** null = segue a idade do paciente. */
  denticao: Denticao | null;
  marcacoes: Marcacao[];
  /** Anotação por dente (ex.: { 16: "sensível ao frio" }). */
  notas: Record<string, string>;
  observacoes: string;
  atualizadoEm: Date | null;
}

export type DadosOdontograma = Omit<Odontograma, "id" | "atualizadoEm">;

const COLECAO = "odontogramas";

const texto = (valor: unknown) => (typeof valor === "string" ? valor : "");

export function lerOdontograma(id: string, dados: Record<string, unknown>): Odontograma {
  const brutas = Array.isArray(dados.marcacoes) ? (dados.marcacoes as Record<string, unknown>[]) : [];
  const marcacoes: Marcacao[] = brutas
    .filter((item) => typeof item.dente === "number" && CONDICAO_POR_ID.has(item.condicao as CondicaoId))
    .map((item, indice) => ({
      id: texto(item.id) || `m${indice}`,
      dente: item.dente as number,
      condicao: item.condicao as CondicaoId,
      faces: Array.isArray(item.faces) ? (item.faces as string[]).filter((face): face is Face => FACES.includes(face as Face)) : [],
      estado: item.estado === "realizado" ? "realizado" : "planejado",
      observacao: texto(item.observacao),
      criadaEm: texto(item.criadaEm),
      realizadaEm: texto(item.realizadaEm),
    }));

  const notas: Record<string, string> = {};
  for (const [dente, nota] of Object.entries((dados.notas ?? {}) as Record<string, unknown>)) if (typeof nota === "string" && nota.trim()) notas[dente] = nota;

  // "mista" (versão antiga) agora é "pela idade" (null)
  const denticao = dados.denticao === "permanente" || dados.denticao === "decidua" || dados.denticao === "idade" ? dados.denticao : null;
  const atualizado = dados.atualizadoEm as Timestamp | null | undefined;

  return {
    id,
    pacienteId: texto(dados.pacienteId) || id,
    pacienteNome: texto(dados.pacienteNome) || "Paciente",
    denticao,
    marcacoes,
    notas,
    observacoes: texto(dados.observacoes),
    atualizadoEm: atualizado && typeof atualizado.toDate === "function" ? atualizado.toDate() : null,
  };
}

/** Grava o odontograma inteiro (é pequeno: cabe folgado num documento). */
export function salvarOdontograma(dados: DadosOdontograma): Promise<void> {
  return setDoc(doc(minhaColecao(COLECAO), dados.pacienteId), { ...dados, atualizadoEm: serverTimestamp() });
}

/** Exclui vários odontogramas de uma vez (tudo ou nada). */
export function excluirOdontogramas(lista: Odontograma[]): Promise<void> {
  const lote = writeBatch(db);
  for (const item of lista) lote.delete(doc(minhaColecao(COLECAO), item.id));
  return lote.commit();
}

/** "Desfazer" da exclusão. */
export function restaurarOdontogramas(lista: Odontograma[]): Promise<void> {
  const lote = writeBatch(db);
  for (const { id, atualizadoEm, ...dados } of lista) {
    lote.set(doc(minhaColecao(COLECAO), id), { ...dados, atualizadoEm: atualizadoEm ?? serverTimestamp() });
  }
  return lote.commit();
}
