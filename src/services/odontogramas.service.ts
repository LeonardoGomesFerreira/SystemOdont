/**
 * Odontogramas — ficam em usuarios/{id}/odontogramas/{idDoPaciente}.
 *
 * Cada paciente tem UM odontograma, com a lista de marcações:
 *   { dente: 16, condicao: "carie", faces: ["O", "M"], estado: "planejado" }
 *   { dente: 0, regiao: "boca", condicao: "limpeza", estado: "realizado" }
 *   { dente: 36, condicao: "procedimento", procedimento: "Gengivectomia", servicoId: "..." }
 *
 * As funções não esperam o servidor: a tela atualiza na hora (até sem
 * internet) e o Firestore sincroniza sozinho.
 */
import { doc, serverTimestamp, type Timestamp } from "firebase/firestore";
import { setDoc, writeBatch } from "@/services/firebase/gravacao";
import { CONDICAO_POR_ID, FACES, type CondicaoId, type Denticao, type Estado, type Face, type Regiao } from "@/constants/odontograma";
import { db } from "@/services/firebase/conexao";
import { minhaColecao } from "@/services/firebase/dados";

export interface Marcacao {
  id: string;
  /** Número FDI do dente · 0 = procedimento geral (boca toda / arcada, ver `regiao`). */
  dente: number;
  /** Só no dente 0: boca toda, arcada superior ou inferior. */
  regiao: Regiao | null;
  condicao: CondicaoId;
  /** Nome do procedimento (quando condicao = "procedimento"). */
  procedimento: string;
  /** Serviço do catálogo de onde veio o procedimento (ou null se foi digitado). */
  servicoId: string | null;
  /** Faces marcadas (vazio = o dente inteiro). */
  faces: Face[];
  estado: Estado;
  observacao: string;
  /** "AAAA-MM-DD" */
  criadaEm: string;
  /** "AAAA-MM-DD" quando foi feita (pode ser uma data antiga: tratamento anterior). */
  realizadaEm: string;
  /** Feito em outro consultório (lançado como histórico do paciente). */
  externo: boolean;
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

/**
 * Marcações das versões antigas:
 *   "coroa"   → agora é "prótese" (mesmo desenho)
 *   "fratura" → vira um procedimento com o nome "Fratura" (nada se perde)
 */
function condicaoDe(bruta: unknown): { condicao: CondicaoId; procedimento?: string } | null {
  if (bruta === "coroa") return { condicao: "protese" };
  if (bruta === "fratura") return { condicao: "procedimento", procedimento: "Fratura" };
  return CONDICAO_POR_ID.has(bruta as CondicaoId) ? { condicao: bruta as CondicaoId } : null;
}

const REGIOES_VALIDAS: Regiao[] = ["boca", "superior", "inferior"];

export function lerOdontograma(id: string, dados: Record<string, unknown>): Odontograma {
  const brutas = Array.isArray(dados.marcacoes) ? (dados.marcacoes as Record<string, unknown>[]) : [];
  const marcacoes: Marcacao[] = [];
  brutas.forEach((item, indice) => {
    const tipo = condicaoDe(item.condicao);
    if (typeof item.dente !== "number" || !tipo) return;
    const dente = item.dente;
    marcacoes.push({
      id: texto(item.id) || `m${indice}`,
      dente,
      regiao: dente === 0 ? (REGIOES_VALIDAS.includes(item.regiao as Regiao) ? (item.regiao as Regiao) : "boca") : null,
      condicao: tipo.condicao,
      procedimento: tipo.procedimento ?? texto(item.procedimento),
      servicoId: texto(item.servicoId) || null,
      faces: Array.isArray(item.faces) ? (item.faces as string[]).filter((face): face is Face => FACES.includes(face as Face)) : [],
      estado: item.estado === "realizado" ? "realizado" : "planejado",
      observacao: texto(item.observacao),
      criadaEm: texto(item.criadaEm),
      realizadaEm: texto(item.realizadaEm),
      externo: item.externo === true,
    });
  });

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
