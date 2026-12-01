/**
 * Busca de endereço pelo CEP (ViaCEP — serviço gratuito dos Correios).
 * Funciona na web e no desktop. Desiste sozinha em 6 segundos.
 */
import { apenasNumeros } from "@/utils/brasil";

export interface EnderecoDoCep {
  logradouro: string;
  bairro: string;
  cidade: string;
  uf: string;
}

export type ResultadoCep = { ok: true; endereco: EnderecoDoCep } | { ok: false; motivo: "invalido" | "nao-encontrado" | "sem-conexao" };

export async function buscarCep(cep: string): Promise<ResultadoCep> {
  const numeros = apenasNumeros(cep);
  if (numeros.length !== 8) return { ok: false, motivo: "invalido" };

  const controle = new AbortController();
  const limite = window.setTimeout(() => controle.abort(), 6000);
  try {
    const resposta = await fetch(`https://viacep.com.br/ws/${numeros}/json/`, { signal: controle.signal });
    if (!resposta.ok) return { ok: false, motivo: "sem-conexao" };
    const dados = (await resposta.json()) as Record<string, string | boolean>;
    if (dados.erro) return { ok: false, motivo: "nao-encontrado" };
    return {
      ok: true,
      endereco: {
        logradouro: String(dados.logradouro ?? ""),
        bairro: String(dados.bairro ?? ""),
        cidade: String(dados.localidade ?? ""),
        uf: String(dados.uf ?? ""),
      },
    };
  } catch {
    return { ok: false, motivo: "sem-conexao" };
  } finally {
    window.clearTimeout(limite);
  }
}
