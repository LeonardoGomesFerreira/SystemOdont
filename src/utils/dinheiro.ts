/**
 * Dinheiro no SystemOdont: sempre guardado em CENTAVOS (número inteiro).
 * Ex.: R$ 150,90 → 15090
 *
 * Por quê? Conta com vírgula no computador erra: 0,1 + 0,2 dá 0,30000000000000004.
 * Com centavos inteiros a soma é sempre exata.
 */

const REAIS = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const NUMERO = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 15090 → "R$ 150,90" */
export function formatarReais(centavos: number): string {
  return REAIS.format(centavos / 100);
}

/** 15090 → "150,90" (o que aparece dentro do campo) */
export function textoDosCentavos(centavos: number): string {
  return NUMERO.format(centavos / 100);
}

/** "R$ 1.500,9" → 150090. Aceita qualquer coisa: só os dígitos contam. */
export function centavosDoTexto(texto: string): number {
  const digitos = texto.replace(/\D/g, "").slice(0, 11);
  return digitos ? Number.parseInt(digitos, 10) : 0;
}

/** Máscara enquanto digita: "15090" → "150,90"; apagou tudo → "". */
export function mascaraReais(texto: string): string {
  const digitos = texto.replace(/\D/g, "");
  if (!digitos) return "";
  return textoDosCentavos(centavosDoTexto(digitos));
}
