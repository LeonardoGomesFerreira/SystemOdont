/**
 * Transforma o plano de tratamento do odontograma em itens de orçamento,
 * já com o preço do catálogo de Serviços quando encontra um parecido.
 */
import { CONDICAO_POR_ID, letraDaFace, type CondicaoId } from "@/constants/odontograma";
import { novoIdItem, type ItemOrcamento } from "@/constants/orcamentos";
import { ORDEM_FACES } from "@/pages/odontograma/marcacoes";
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
  coroa: { procedimento: "Coroa", palavras: ["coroa"] },
  implante: { procedimento: "Implante", palavras: ["implante"] },
  fratura: { procedimento: "Restauração", palavras: ["restaura", "coroa"] },
  protese: { procedimento: "Prótese", palavras: ["protese", "ponte"] },
};

/** Acha o serviço do catálogo que combina com a marcação (ou null). */
export function servicoParaMarcacao(marcacao: Marcacao, servicos: Servico[]): Servico | null {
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
  const nome = servico?.nome ?? PROCURAR[marcacao.condicao]?.procedimento ?? CONDICAO_POR_ID.get(marcacao.condicao)?.nome ?? "Procedimento";
  return {
    id: novoIdItem(),
    descricao: faces ? `${nome} (${faces})` : nome,
    dente: marcacao.dente,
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
