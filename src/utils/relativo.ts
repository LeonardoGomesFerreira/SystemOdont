/**
 * "Há quanto tempo": hoje, ontem, há 5 dias, há 3 meses, há 2 anos.
 */
export function tempoDesde(data: Date | null, agora = new Date()): string {
  if (!data) return "agora mesmo";
  const inicioDoDia = (valor: Date) => new Date(valor.getFullYear(), valor.getMonth(), valor.getDate()).getTime();
  const dias = Math.round((inicioDoDia(agora) - inicioDoDia(data)) / 86_400_000);
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  if (dias < 30) return `há ${dias} dias`;
  const meses = Math.floor(dias / 30.44);
  if (meses < 12) return meses <= 1 ? "há 1 mês" : `há ${meses} meses`;
  const anos = Math.floor(meses / 12);
  return anos === 1 ? "há 1 ano" : `há ${anos} anos`;
}
