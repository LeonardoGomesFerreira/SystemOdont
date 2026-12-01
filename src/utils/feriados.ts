/**
 * Feriados nacionais do Brasil (fixos + os que dependem da Páscoa).
 * "facultativo" = ponto facultativo (Carnaval, Corpus Christi).
 */
import { paraIso } from "@/utils/datas";

export interface Feriado {
  nome: string;
  facultativo: boolean;
}

const FIXOS: [string, string][] = [
  ["01-01", "Confraternização Universal"],
  ["04-21", "Tiradentes"],
  ["05-01", "Dia do Trabalho"],
  ["09-07", "Independência do Brasil"],
  ["10-12", "Nossa Senhora Aparecida"],
  ["11-02", "Finados"],
  ["11-15", "Proclamação da República"],
  ["11-20", "Consciência Negra"],
  ["12-25", "Natal"],
];

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
function pascoa(ano: number): Date {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(ano, mes - 1, dia);
}

const cache = new Map<number, Map<string, Feriado>>();

/** Todos os feriados de um ano: "AAAA-MM-DD" → feriado. */
export function feriadosDoAno(ano: number): Map<string, Feriado> {
  const pronto = cache.get(ano);
  if (pronto) return pronto;

  const mapa = new Map<string, Feriado>();
  for (const [diaMes, nome] of FIXOS) mapa.set(`${ano}-${diaMes}`, { nome, facultativo: false });

  const domingo = pascoa(ano);
  const desloca = (dias: number) => {
    const data = new Date(domingo);
    data.setDate(data.getDate() + dias);
    return paraIso(data);
  };
  mapa.set(desloca(-48), { nome: "Carnaval", facultativo: true });
  mapa.set(desloca(-47), { nome: "Carnaval", facultativo: true });
  mapa.set(desloca(-2), { nome: "Sexta-feira Santa", facultativo: false });
  mapa.set(desloca(0), { nome: "Páscoa", facultativo: true });
  mapa.set(desloca(60), { nome: "Corpus Christi", facultativo: true });

  cache.set(ano, mapa);
  return mapa;
}

export function feriadoEm(iso: string): Feriado | null {
  return feriadosDoAno(Number(iso.slice(0, 4))).get(iso) ?? null;
}
