/** Ajudantes de texto usados em várias telas. */

const contar = new Intl.NumberFormat("pt-BR");

/** "Ana Paula Souza" → "AS" */
export function obterIniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  const primeira = partes[0]?.[0] ?? "";
  const ultima = partes.length > 1 ? (partes.at(-1)?.[0] ?? "") : "";
  return (primeira + ultima).toUpperCase() || "?";
}

/** "Dra. Ana Paula Souza" → "Ana" (pula Dr., Dra., Prof.). */
export function primeiroNome(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  const titulo = /^(dr|dra|prof|profa|sr|sra)\.?$/i;
  return partes.find((parte) => !titulo.test(parte)) ?? "";
}

/** "1 inativo" e "2 inativos" (nunca "1 inativos"). */
export function plural(quantidade: number, palavra: string): string {
  return `${contar.format(quantidade)} ${palavra}${quantidade === 1 ? "" : "s"}`;
}
