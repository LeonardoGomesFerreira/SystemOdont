/** 30 → "30 min" · 60 → "1h" · 90 → "1h 30min" */
export function formatarDuracao(minutos: number | null | undefined): string {
  if (!minutos || minutos <= 0) return "";
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (horas === 0) return `${resto} min`;
  return resto === 0 ? `${horas}h` : `${horas}h ${resto}min`;
}

/** Idade completa em anos a partir de "AAAA-MM-DD" (null se não der para calcular). */
export function calcularIdade(nascimento: string | null | undefined, hoje = new Date()): number | null {
  if (!nascimento) return null;
  const [ano, mes, dia] = nascimento.split("-").map(Number);
  if (!ano || !mes || !dia) return null;
  let anos = hoje.getFullYear() - ano;
  if (hoje.getMonth() + 1 < mes || (hoje.getMonth() + 1 === mes && hoje.getDate() < dia)) anos -= 1;
  return anos >= 0 ? anos : null;
}

/** true se o aniversário cai no mês atual. */
export function fazAniversarioEsteMes(nascimento: string | null | undefined, hoje = new Date()): boolean {
  if (!nascimento) return false;
  return Number(nascimento.split("-")[1]) === hoje.getMonth() + 1;
}

/** true se o aniversário é hoje. */
export function fazAniversarioHoje(nascimento: string | null | undefined, hoje = new Date()): boolean {
  if (!nascimento) return false;
  const [, mes, dia] = nascimento.split("-").map(Number);
  return mes === hoje.getMonth() + 1 && dia === hoje.getDate();
}
