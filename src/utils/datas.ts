/**
 * Datas e horários da agenda — sempre no HORÁRIO LOCAL do computador.
 * (toISOString() usa o horário de Londres e, à noite, já "vira" o dia seguinte.)
 *
 *   data: "AAAA-MM-DD"    hora: "HH:MM"
 */

const dois = (numero: number) => String(numero).padStart(2, "0");

/** Date → "2026-11-01" */
export function paraIso(data: Date): string {
  return `${data.getFullYear()}-${dois(data.getMonth() + 1)}-${dois(data.getDate())}`;
}

/** "2026-11-01" → Date (meia-noite local) */
export function deIso(iso: string): Date {
  const [ano, mes, dia] = iso.split("-").map(Number);
  return new Date(ano ?? 1970, (mes ?? 1) - 1, dia ?? 1);
}

export const hojeIso = () => paraIso(new Date());

/** "2026-11-01" + 3 → "2026-11-04" */
export function somarDias(iso: string, dias: number): string {
  const data = deIso(iso);
  data.setDate(data.getDate() + dias);
  return paraIso(data);
}

/** Segunda-feira da semana de uma data. */
export function inicioDaSemana(iso: string): string {
  const data = deIso(iso);
  const diaSemana = (data.getDay() + 6) % 7; // segunda = 0
  return somarDias(iso, -diaSemana);
}

/** "09:30" → 570 */
export function horaParaMinutos(hora: string): number {
  const [h, m] = hora.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** 570 → "09:30" */
export function minutosParaHora(minutos: number): string {
  return `${dois(Math.floor(minutos / 60) % 24)}:${dois(minutos % 60)}`;
}

/** Máscara de hora enquanto digita: "930" → "09:30", "1415" → "14:15" */
export function mascaraHora(valor: string): string {
  const n = valor.replace(/\D/g, "").slice(0, 4);
  if (n.length <= 2) return n;
  return `${n.slice(0, 2)}:${n.slice(2)}`;
}

export function horaValida(hora: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(hora)) return false;
  const [h, m] = hora.split(":").map(Number);
  return (h ?? 99) < 24 && (m ?? 99) < 60;
}

/** "2026-11-01" → "domingo, 1 de novembro" */
export function dataPorExtenso(iso: string, comAno = false): string {
  return deIso(iso).toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(comAno ? { year: "numeric" } : {}),
  });
}

/** "2026-11-01" → "Hoje" / "Amanhã" / "Ontem" / "dom, 1 nov" */
export function dataAmigavel(iso: string): string {
  const hoje = hojeIso();
  if (iso === hoje) return "Hoje";
  if (iso === somarDias(hoje, 1)) return "Amanhã";
  if (iso === somarDias(hoje, -1)) return "Ontem";
  return deIso(iso)
    .toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" })
    .replaceAll(".", "");
}

/** Minutos desde a meia-noite, agora. */
export function minutosAgora(): number {
  const agora = new Date();
  return agora.getHours() * 60 + agora.getMinutes();
}
