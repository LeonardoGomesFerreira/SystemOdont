/**
 * Transforma o plano de tratamento do odontograma em itens de orçamento,
 * já com o preço do catálogo de Serviços quando encontra um parecido.
 */
import { letraDaFace, REGIOES, type CondicaoId } from "@/constants/odontograma";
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

/** Acha o serviço do catálogo que combina com a marcação (ou null). */
export function servicoParaMarcacao(marcacao: Marcacao, servicos: Servico[]): Servico | null {
  // Procedimento escolhido dos Serviços: o próprio serviço (ou um com o mesmo nome)
  if (marcacao.condicao === "procedimento") {
    const nome = semAcento(marcacao.procedimento);
    return servicos.find((servico) => servico.id === marcacao.servicoId) ?? servicos.find((servico) => semAcento(servico.nome) === nome) ?? null;
  }
  const regra = PROCURAR[marcacao.condicao];
  if (!regra) return null;
  for (const palavra of regra.palavras) {
    const achado = servicos.find((servico) => semAcento(servico.nome).includes(palavra));
    if (achado) return achado;
  }
  return null;
}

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
  };
}

export function itemDoServico(servico: Servico): ItemOrcamento {
  return { id: novoIdItem(), descricao: servico.nome, dente: null, quantidade: 1, valorCentavos: servico.valorCentavos, origem: "servico", marcacaoId: null };
}

export function itemAvulso(): ItemOrcamento {
  return { id: novoIdItem(), descricao: "", dente: null, quantidade: 1, valorCentavos: 0, origem: "manual", marcacaoId: null };
}
