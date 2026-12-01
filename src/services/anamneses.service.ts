/**
 * Anamneses — ficam em usuarios/{id}/anamneses/{idDoPaciente}.
 *
 * Cada paciente tem UMA anamnese (o id do documento é o id do paciente).
 * Quando o paciente volta meses depois, a mesma ficha é revisada e
 * atualizada — e o contador "revisoes" sobe.
 *
 * Como nas outras telas, as funções não esperam o servidor: a tela
 * atualiza na hora (até sem internet) e o Firestore sincroniza sozinho.
 */
import { doc, serverTimestamp, type Timestamp } from "firebase/firestore";
import { setDoc, writeBatch } from "@/services/firebase/gravacao";
import type { Resposta } from "@/constants/anamnese";
import { db } from "@/services/firebase/conexao";
import { minhaColecao } from "@/services/firebase/dados";

export interface Anamnese {
  /** Id do documento (= id do paciente nas fichas novas). */
  id: string;
  pacienteId: string;
  /** Cópia do nome (para listar e imprimir mesmo se o cadastro mudar). */
  pacienteNome: string;
  /** Sim / Não de cada pergunta (o que não foi respondido fica de fora). */
  respostas: Record<string, Resposta>;
  /** Detalhes digitados quando a resposta foi "Sim". */
  detalhes: Record<string, string>;
  queixaPrincipal: string;
  ultimaConsulta: string;
  pressaoArterial: string;
  observacoes: string;
  /** Quantas vezes a ficha foi revisada depois de criada. */
  revisoes: number;
  criadaEm: Date | null;
  atualizadaEm: Date | null;
}

export type DadosAnamnese = Omit<Anamnese, "id" | "criadaEm" | "atualizadaEm">;

const COLECAO = "anamneses";

const texto = (valor: unknown) => (typeof valor === "string" ? valor : "");
const data = (valor: unknown) => {
  const marca = valor as Timestamp | null | undefined;
  return marca && typeof marca.toDate === "function" ? marca.toDate() : null;
};

/** Converte o que veio do Firestore (inclusive fichas do sistema antigo, com sim/não em "data"). */
export function lerAnamnese(id: string, dados: Record<string, unknown>): Anamnese {
  const respostas: Record<string, Resposta> = {};
  const detalhes: Record<string, string> = {};

  const brutas = (dados.respostas ?? {}) as Record<string, unknown>;
  for (const [chave, valor] of Object.entries(brutas)) if (valor === "sim" || valor === "nao") respostas[chave] = valor;
  const detalhesBrutos = (dados.detalhes ?? {}) as Record<string, unknown>;
  for (const [chave, valor] of Object.entries(detalhesBrutos)) if (typeof valor === "string" && valor) detalhes[chave] = valor;

  // Ficha antiga: { data: { hipertensao: true, quais_medicamentos: "...", ... } }
  const antiga = dados.data as Record<string, unknown> | undefined;
  if (antiga && typeof antiga === "object" && Object.keys(respostas).length === 0) {
    const renomear: Record<string, string> = { doenca_respiratoria: "respiratoria", doenca_autoimune: "autoimune", gravidez: "gestante", ranger_dentes: "bruxismo", dor_articulacao: "dor_atm" };
    for (const [chave, valor] of Object.entries(antiga)) {
      if (typeof valor === "boolean") respostas[renomear[chave] ?? chave] = valor ? "sim" : "nao";
    }
    if (typeof antiga.quais_medicamentos === "string") detalhes.usa_medicamentos = antiga.quais_medicamentos;
    if (typeof antiga.outras_alergias === "string" && antiga.outras_alergias.trim()) {
      respostas.outras_alergias = "sim";
      detalhes.outras_alergias = antiga.outras_alergias;
    }
  }

  return {
    id,
    pacienteId: texto(dados.pacienteId) || id,
    pacienteNome: texto(dados.pacienteNome) || "Paciente",
    respostas,
    detalhes,
    queixaPrincipal: texto(dados.queixaPrincipal),
    ultimaConsulta: texto(dados.ultimaConsulta),
    pressaoArterial: texto(dados.pressaoArterial),
    observacoes: texto(dados.observacoes) || texto(antiga?.observacoes),
    revisoes: typeof dados.revisoes === "number" ? dados.revisoes : 0,
    criadaEm: data(dados.criadaEm ?? dados.createdAt),
    atualizadaEm: data(dados.atualizadaEm ?? dados.updatedAt ?? dados.criadaEm ?? dados.createdAt),
  };
}

/**
 * Cria ou atualiza a ficha.
 * - nova: id = id do paciente
 * - existente: mantém o id e a data de criação, e soma 1 em "revisoes"
 */
export function salvarAnamnese(dados: DadosAnamnese, existente: Anamnese | null): Promise<void> {
  const id = existente?.id ?? dados.pacienteId;
  const referencia = doc(minhaColecao(COLECAO), id);
  return setDoc(referencia, {
    ...dados,
    revisoes: existente ? existente.revisoes + 1 : 0,
    criadaEm: existente?.criadaEm ?? serverTimestamp(),
    atualizadaEm: serverTimestamp(),
  });
}

/** Exclui várias de uma vez (tudo ou nada). */
export function excluirAnamneses(lista: Anamnese[]): Promise<void> {
  const lote = writeBatch(db);
  for (const anamnese of lista) lote.delete(doc(minhaColecao(COLECAO), anamnese.id));
  return lote.commit();
}

/** "Desfazer": devolve as fichas excluídas com o mesmo id e as datas originais. */
export function restaurarAnamneses(lista: Anamnese[]): Promise<void> {
  const lote = writeBatch(db);
  for (const { id, criadaEm, atualizadaEm, ...dados } of lista) {
    lote.set(doc(minhaColecao(COLECAO), id), {
      ...dados,
      criadaEm: criadaEm ?? serverTimestamp(),
      atualizadaEm: atualizadaEm ?? serverTimestamp(),
    });
  }
  return lote.commit();
}
