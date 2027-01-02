/**
 * Transforma o plano de tratamento do odontograma em itens de orçamento,
 * já com o preço do catálogo de Serviços quando encontra um parecido.
 */
import { grupoDoDente, letraDaFace, REGIOES, type CondicaoId } from "@/constants/odontograma";
import { novoIdItem, type ItemOrcamento } from "@/constants/orcamentos";
import { nomeDaMarcacao, ORDEM_FACES } from "@/pages/odontograma/marcacoes";
import type { Marcacao } from "@/services/odontogramas.service";
import type { Servico } from "@/services/servicos.service";

export const semAcento = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** O que procurar no nome do serviço para cada marcação do odontograma. */
const PROCURAR: Record<CondicaoId, { procedimento: string; palavras: string[] }> = {
  carie: { procedimento: "Restauração", palavras: ["restaura", "resina"] },
  restauracao: { procedimento: "Restauração", palavras: ["restaura", "resina"] },
  selante: { procedimento: "Selante", palavras: ["selante"] },
  canal: { procedimento: "Tratamento de canal", palavras: ["canal", "endodon"] },
  extracao: { procedimento: "Extração", palavras: ["extra", "exodon"] },
  ausente: { procedimento: "Ausente", palavras: [] },
  implante: { procedimento: "Implante", palavras: ["implante"] },
  protese: { procedimento: "Prótese", palavras: ["protese", "coroa", "ponte"] },
  limpeza: { procedimento: "Limpeza", palavras: ["limpeza", "profilax"] },
  clareamento: { procedimento: "Clareamento", palavras: ["clarea"] },
  procedimento: { procedimento: "Procedimento", palavras: [] },
};

/* ------------------------------------------------------------------ */
/* Anteriores x posteriores                                            */
/* ------------------------------------------------------------------ */

/** O serviço vale para este dente? (dente 0 = boca toda: só os de "todos os dentes") */
export function serveNoDente(servico: Servico, dente: number): boolean {
  if (servico.dentes === "todos") return true;
  if (dente <= 0) return false;
  return servico.dentes === grupoDoDente(dente);
}

/** "Restauração em resina – posterior" → "restauracao em resina" (para achar o "irmão"). */
export function nomeBase(nome: string): string {
  return semAcento(nome)
    .replace(/\b(dentes?\s+)?(anterior(?:es)?|posterior(?:es)?)\b/g, " ")
    .replace(/[()\-–—·:/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * O serviço certo para o dente: se o escolhido é só para anteriores e o dente é
 * posterior (ou o contrário), usa o "irmão" de mesmo nome cadastrado para o outro grupo.
 */
export function servicoParaDente(servico: Servico, dente: number, servicos: Servico[]): Servico {
  if (dente <= 0 || serveNoDente(servico, dente)) return servico;
  const base = nomeBase(servico.nome);
  return servicos.find((outro) => outro.id !== servico.id && serveNoDente(outro, dente) && nomeBase(outro.nome) === base) ?? servico;
}

/** Acha o serviço do catálogo que combina com a marcação (ou null). */
export function servicoParaMarcacao(marcacao: Marcacao, servicos: Servico[]): Servico | null {
  // Procedimento escolhido dos Serviços: o próprio serviço (ou um com o mesmo nome), no grupo do dente
  if (marcacao.condicao === "procedimento") {
    const nome = semAcento(marcacao.procedimento);
    const achado = servicos.find((servico) => servico.id === marcacao.servicoId) ?? servicos.find((servico) => semAcento(servico.nome) === nome) ?? null;
    return achado ? servicoParaDente(achado, marcacao.dente, servicos) : null;
  }
  const regra = PROCURAR[marcacao.condicao];
  if (!regra) return null;
  for (const palavra of regra.palavras) {
    const candidatos = servicos.filter((servico) => semAcento(servico.nome).includes(palavra));
    if (candidatos.length === 0) continue;
    // Primeiro o que é do grupo do dente (anterior/posterior), depois o de "todos os dentes"
    return (
      candidatos.find((servico) => marcacao.dente > 0 && servico.dentes !== "todos" && serveNoDente(servico, marcacao.dente)) ??
      candidatos.find((servico) => serveNoDente(servico, marcacao.dente)) ??
      candidatos[0]!
    );
  }
  return null;
}

/** Valor do catálogo para a marcação (0 quando não tem serviço com preço). */
export const valorDaMarcacao = (marcacao: Marcacao, servicos: Servico[]) => servicoParaMarcacao(marcacao, servicos)?.valorCentavos ?? 0;

/** Marcação do plano → item: "Restauração OM", dente 16, preço do catálogo. */
export function itemDaMarcacao(marcacao: Marcacao, servicos: Servico[]): ItemOrcamento {
  const servico = servicoParaMarcacao(marcacao, servicos);
  const faces = ORDEM_FACES.filter((face) => marcacao.faces.includes(face))
    .map((face) => letraDaFace(face, marcacao.dente))
    .join("");
  const nome = marcacao.condicao === "procedimento" ? (servico?.nome ?? nomeDaMarcacao(marcacao)) : (servico?.nome ?? PROCURAR[marcacao.condicao]?.procedimento ?? nomeDaMarcacao(marcacao));
  const lugar = marcacao.dente === 0 && marcacao.regiao && marcacao.regiao !== "boca" ? ` (${REGIOES[marcacao.regiao].nome.toLowerCase()})` : "";
  return {
    id: novoIdItem(),
    descricao: faces ? `${nome} (${faces})` : `${nome}${lugar}`,
    dente: marcacao.dente === 0 ? null : marcacao.dente,
    quantidade: 1,
    valorCentavos: servico?.valorCentavos ?? 0,
    origem: "plano",
    marcacaoId: marcacao.id,
    pagoEm: "",
  };
}

export function itemDoServico(servico: Servico): ItemOrcamento {
  return { id: novoIdItem(), descricao: servico.nome, dente: null, quantidade: 1, valorCentavos: servico.valorCentavos, origem: "servico", marcacaoId: null, pagoEm: "" };
}

export function itemAvulso(): ItemOrcamento {
  return { id: novoIdItem(), descricao: "", dente: null, quantidade: 1, valorCentavos: 0, origem: "manual", marcacaoId: null, pagoEm: "" };
}
