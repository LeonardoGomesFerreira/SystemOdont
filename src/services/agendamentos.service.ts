/**
 * Agendamentos (consultas) — ficam em usuarios/{id}/agendamentos.
 *
 * O nome e o telefone do paciente e os serviços são COPIADOS para dentro
 * do agendamento: se o preço de um serviço mudar amanhã, a consulta de
 * hoje continua com o valor combinado.
 */
import { doc, serverTimestamp } from "firebase/firestore";
import { setDoc, updateDoc, writeBatch } from "@/services/firebase/gravacao";
import { db } from "@/services/firebase/conexao";
import { minhaColecao } from "@/services/firebase/dados";

export type StatusAgendamento = "agendado" | "confirmado" | "finalizado" | "faltou" | "cancelado";

export interface ServicoAgendado {
  id: string;
  nome: string;
  valorCentavos: number;
  duracaoMinutos: number | null;
}

export interface Agendamento {
  id: string;
  pacienteId: string;
  pacienteNome: string;
  pacienteTelefone: string;
  servicos: ServicoAgendado[];
  /** "AAAA-MM-DD" */
  data: string;
  /** "HH:MM" */
  hora: string;
  duracaoMinutos: number;
  status: StatusAgendamento;
  observacoes: string;
  /** Quantas vezes já foi remarcado. */
  remarcacoes: number;
}

export type DadosAgendamento = Omit<Agendamento, "id">;

const COLECAO = "agendamentos";
const STATUS: StatusAgendamento[] = ["agendado", "confirmado", "finalizado", "faltou", "cancelado"];

/** Converte o documento do Firestore (aceita registros antigos do outro sistema). */
export function lerAgendamento(id: string, dados: Record<string, unknown>): Agendamento {
  const texto = (valor: unknown) => (typeof valor === "string" ? valor : "");
  const numero = (valor: unknown) => (typeof valor === "number" && Number.isFinite(valor) ? valor : 0);

  let servicos: ServicoAgendado[] = [];
  if (Array.isArray(dados.servicos)) {
    servicos = dados.servicos.map((item: Record<string, unknown>) => ({
      id: texto(item.id),
      nome: texto(item.nome) || "Procedimento",
      valorCentavos: numero(item.valorCentavos),
      duracaoMinutos: numero(item.duracaoMinutos) || null,
    }));
  } else if (Array.isArray(dados.procedimentos)) {
    // Formato antigo: só os nomes
    servicos = dados.procedimentos.map((nome: unknown) => ({ id: "", nome: texto(nome), valorCentavos: 0, duracaoMinutos: null }));
  }

  const status = STATUS.includes(dados.status as StatusAgendamento)
    ? (dados.status as StatusAgendamento)
    : dados.status === "remarcado"
      ? "agendado"
      : "agendado";

  return {
    id,
    pacienteId: texto(dados.pacienteId),
    pacienteNome: texto(dados.pacienteNome) || texto(dados.nome) || "Paciente",
    pacienteTelefone: texto(dados.pacienteTelefone) || texto(dados.telefone),
    servicos,
    data: texto(dados.data),
    hora: texto(dados.hora),
    duracaoMinutos: numero(dados.duracaoMinutos) || 30,
    status,
    observacoes: texto(dados.observacoes),
    remarcacoes: numero(dados.remarcacoes),
  };
}

export function criarAgendamento(dados: DadosAgendamento): { id: string; gravacao: Promise<void> } {
  const referencia = doc(minhaColecao(COLECAO));
  const gravacao = setDoc(referencia, { ...dados, criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp() });
  return { id: referencia.id, gravacao };
}

export function atualizarAgendamento(id: string, dados: Partial<DadosAgendamento>): Promise<void> {
  return updateDoc(doc(minhaColecao(COLECAO), id), { ...dados, atualizadoEm: serverTimestamp() });
}

/** Muda o status de vários de uma vez (confirmar, finalizar, faltou...). */
export function definirStatus(ids: string[], status: StatusAgendamento): Promise<void> {
  const lote = writeBatch(db);
  for (const id of ids) lote.update(doc(minhaColecao(COLECAO), id), { status, atualizadoEm: serverTimestamp() });
  return lote.commit();
}

export function excluirAgendamentos(lista: Agendamento[]): Promise<void> {
  const lote = writeBatch(db);
  for (const agendamento of lista) lote.delete(doc(minhaColecao(COLECAO), agendamento.id));
  return lote.commit();
}

export function restaurarAgendamentos(lista: Agendamento[]): Promise<void> {
  const lote = writeBatch(db);
  for (const { id, ...dados } of lista) {
    lote.set(doc(minhaColecao(COLECAO), id), { ...dados, criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp() });
  }
  return lote.commit();
}

/** Valor total de uma consulta (soma dos serviços). */
export function valorDoAgendamento(agendamento: Pick<Agendamento, "servicos">): number {
  return agendamento.servicos.reduce((soma, servico) => soma + servico.valorCentavos, 0);
}
