/**
 * Contas do calendário (funções puras): grade do mês, semana, ocupação...
 */
import { EXPEDIENTE } from "@/pages/agenda/components/FormAgendamento";
import type { Agendamento, StatusAgendamento } from "@/services/agendamentos.service";
import { deIso, paraIso, somarDias } from "@/utils/datas";

export const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

/** Consultas que ainda podem mudar de dia (arrastar). */
export const PODE_MOVER: StatusAgendamento[] = ["agendado", "confirmado"];

/** Domingo da semana de uma data. */
export function domingoDa(iso: string): string {
  return somarDias(iso, -deIso(iso).getDay());
}

/** As 42 casas do mês (6 semanas, começando no domingo). */
export function gradeDoMes(ano: number, mes: number): { data: string; doMes: boolean }[] {
  const primeiro = paraIso(new Date(ano, mes, 1));
  const inicio = domingoDa(primeiro);
  return Array.from({ length: 42 }, (_, indice) => {
    const data = somarDias(inicio, indice);
    return { data, doMes: deIso(data).getMonth() === mes };
  });
}

export function diasDaSemana(domingo: string): string[] {
  return Array.from({ length: 7 }, (_, indice) => somarDias(domingo, indice));
}

/** Quanto do expediente está ocupado (0 a 1), sem contar canceladas. */
export function ocupacaoDoDia(lista: Agendamento[]): number {
  const minutos = lista.filter((agendamento) => agendamento.status !== "cancelado").reduce((soma, agendamento) => soma + agendamento.duracaoMinutos, 0);
  return Math.min(1, minutos / (EXPEDIENTE.fim - EXPEDIENTE.inicio));
}

/** "AAAA-MM-DD" → agendamentos do dia, já em ordem de hora. */
export function agruparPorDia(lista: Agendamento[]): Map<string, Agendamento[]> {
  const mapa = new Map<string, Agendamento[]>();
  for (const agendamento of lista) {
    const doDia = mapa.get(agendamento.data);
    if (doDia) doDia.push(agendamento);
    else mapa.set(agendamento.data, [agendamento]);
  }
  for (const doDia of mapa.values()) doDia.sort((a, b) => a.hora.localeCompare(b.hora));
  return mapa;
}
