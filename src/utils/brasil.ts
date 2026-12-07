/** Utilidades para dados brasileiros: estados, telefone, CRO. */

export const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
  "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

/** Deixa só os números. */
export const apenasNumeros = (valor: string) => valor.replace(/\D/g, "");

/**
 * Máscara de telefone enquanto digita:
 * (44) 3411-8855  ou  (44) 98411-8855
 */
export function mascaraTelefone(valor: string): string {
  const n = apenasNumeros(valor).slice(0, 11);
  if (n.length === 0) return "";
  if (n.length <= 2) return `(${n}`;
  if (n.length <= 6) return `(${n.slice(0, 2)}) ${n.slice(2)}`;
  if (n.length <= 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
  return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
}

/** Telefone com DDD válido (fixo com 10 dígitos ou celular com 11, começando com 9). */
export function telefoneValido(valor: string): boolean {
  const n = apenasNumeros(valor);
  if (n.length !== 10 && n.length !== 11) return false;
  if (Number(n.slice(0, 2)) < 11) return false;
  return n.length === 10 || n[2] === "9";
}

/**
 * Máscara do CRO enquanto digita: sigla do estado + número.
 * "pr12345" vira "PR-12345".
 */
export function mascaraCro(valor: string): string {
  const limpo = valor.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const letras = limpo.replace(/\d/g, "").slice(0, 2);
  const numeros = apenasNumeros(limpo).slice(0, 6);
  if (!letras) return "";
  return numeros ? `${letras}-${numeros}` : letras;
}

const CRO_VALIDO = new RegExp(`^(${UFS.join("|")})-\\d{3,6}$`);

export const croValido = (valor: string) => CRO_VALIDO.test(valor.toUpperCase());

/* ------------------------------------------------------------------ */
/* CPF                                                                 */
/* ------------------------------------------------------------------ */

/** "12345678901" → "123.456.789-01" (enquanto digita). */
export function mascaraCpf(valor: string): string {
  const n = apenasNumeros(valor).slice(0, 11);
  if (n.length <= 3) return n;
  if (n.length <= 6) return `${n.slice(0, 3)}.${n.slice(3)}`;
  if (n.length <= 9) return `${n.slice(0, 3)}.${n.slice(3, 6)}.${n.slice(6)}`;
  return `${n.slice(0, 3)}.${n.slice(3, 6)}.${n.slice(6, 9)}-${n.slice(9)}`;
}

/**
 * RG enquanto digita: "123456789" → "12.345.678-9" (aceita X no final, como em SP).
 * RG de estados com mais de 9 dígitos fica só com os números (cada estado tem um formato).
 */
export function mascaraRg(valor: string): string {
  const limpo = valor
    .toUpperCase()
    .replace(/[^0-9X]/g, "")
    .replace(/X(?=.)/g, "") // X só vale como último dígito
    .slice(0, 14);
  if (limpo.length > 9) return limpo;
  if (limpo.length <= 2) return limpo;
  if (limpo.length <= 5) return `${limpo.slice(0, 2)}.${limpo.slice(2)}`;
  if (limpo.length <= 8) return `${limpo.slice(0, 2)}.${limpo.slice(2, 5)}.${limpo.slice(5)}`;
  return `${limpo.slice(0, 2)}.${limpo.slice(2, 5)}.${limpo.slice(5, 8)}-${limpo.slice(8)}`;
}

/** Confere os dois dígitos verificadores do CPF (pega CPF digitado errado). */
export function cpfValido(valor: string): boolean {
  const n = apenasNumeros(valor);
  if (n.length !== 11 || /^(\d)\1{10}$/.test(n)) return false;
  const digito = (ate: number) => {
    let soma = 0;
    for (let i = 0; i < ate; i += 1) soma += Number(n[i]) * (ate + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(9) === Number(n[9]) && digito(10) === Number(n[10]);
}

/* ------------------------------------------------------------------ */
/* CEP                                                                 */
/* ------------------------------------------------------------------ */

/** "87020000" → "87020-000" */
export function mascaraCep(valor: string): string {
  const n = apenasNumeros(valor).slice(0, 8);
  return n.length <= 5 ? n : `${n.slice(0, 5)}-${n.slice(5)}`;
}

/* ------------------------------------------------------------------ */
/* Datas no formato brasileiro                                         */
/* ------------------------------------------------------------------ */

/** "08082000" → "08/08/2000" (enquanto digita). */
export function mascaraData(valor: string): string {
  const n = apenasNumeros(valor).slice(0, 8);
  if (n.length <= 2) return n;
  if (n.length <= 4) return `${n.slice(0, 2)}/${n.slice(2)}`;
  return `${n.slice(0, 2)}/${n.slice(2, 4)}/${n.slice(4)}`;
}

/** "08/08/2000" → "2000-08-08" · data impossível (31/02) → null. */
export function dataBrParaIso(valor: string): string | null {
  const [dia, mes, ano] = valor.split("/").map(Number);
  if (!dia || !mes || !ano || ano < 1900) return null;
  const data = new Date(ano, mes - 1, dia);
  if (data.getFullYear() !== ano || data.getMonth() !== mes - 1 || data.getDate() !== dia) return null;
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/** "2000-08-08" → "08/08/2000" */
export function isoParaDataBr(iso: string): string {
  const [ano, mes, dia] = iso.split("-");
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : "";
}
