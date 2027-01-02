/**
 * Relatório da tela Orçamentos: a lista que está na tela (filtro, busca
 * ou os marcados), com os totais por situação.
 */
import { numeroDoOrcamento, SITUACOES, type SituacaoOrcamento, type Totais } from "@/constants/orcamentos";
import type { Assinatura } from "@/pages/orcamentos/documento";
import type { Orcamento } from "@/services/orcamentos.service";
import { isoParaDataBr } from "@/utils/brasil";
import { formatarReais } from "@/utils/dinheiro";
import { gerarRelatorioPdf, type PdfPronto, type Tom } from "../relatorio.pdf";

export interface LinhaRelatorioOrcamento {
  orcamento: Orcamento;
  situacao: SituacaoOrcamento;
  totais: Totais;
}

const TOM: Record<SituacaoOrcamento, Tom> = { pendente: "aviso", analise: "normal", aprovado: "ouro", concluido: "verde", recusado: "perigo", vencido: "suave" };

function procedimentos(orcamento: Orcamento): string {
  const nomes = orcamento.itens.map((item) => `${item.quantidade > 1 ? `${item.quantidade}x ` : ""}${item.descricao}${item.dente !== null ? ` (${item.dente})` : ""}`);
  return nomes.length > 4 ? `${nomes.slice(0, 4).join("\n")}\ne mais ${nomes.length - 4}` : nomes.join("\n") || "—";
}

export function pdfListaDeOrcamentos(linhas: LinhaRelatorioOrcamento[], recorte: string, assinatura: Assinatura): Promise<PdfPronto> {
  const soma = (situacao: SituacaoOrcamento) => linhas.filter((linha) => linha.situacao === situacao).reduce((total, linha) => total + linha.totais.total, 0);
  const conta = (situacao: SituacaoOrcamento) => linhas.filter((linha) => linha.situacao === situacao).length;
  const total = linhas.reduce((valor, linha) => valor + linha.totais.total, 0);
  const ordenadas = [...linhas].sort((a, b) => (b.orcamento.criadoEm?.getTime() ?? 0) - (a.orcamento.criadoEm?.getTime() ?? 0));

  return gerarRelatorioPdf({
    titulo: "Relatório de orçamentos",
    subtitulo: recorte,
    arquivo: "Relatório de orçamentos",
    assinatura,
    blocos: [
      {
        tipo: "numeros",
        itens: [
          { rotulo: "Orçamentos", valor: String(linhas.length), apoio: formatarReais(total) },
          { rotulo: "Em aberto / análise", valor: formatarReais(soma("pendente") + soma("analise")), apoio: `${conta("pendente")} em aberto · ${conta("analise")} em análise`, tom: "aviso" },
          { rotulo: "Fechados / concluídos", valor: formatarReais(soma("aprovado") + soma("concluido")), apoio: `${conta("aprovado")} em tratamento · ${conta("concluido")} concluídos`, tom: "verde" },
          { rotulo: "Recusados / vencidos", valor: formatarReais(soma("recusado") + soma("vencido")), apoio: `${conta("recusado") + conta("vencido")} no total`, tom: "suave" },
        ],
      },
      {
        tipo: "tabela",
        colunas: [
          { titulo: "Número", largura: 28 },
          { titulo: "Paciente", peso: 1 },
          { titulo: "Procedimentos", peso: 1.35 },
          { titulo: "Emitido", largura: 21, alinhar: "center" },
          { titulo: "Situação", largura: 21 },
          { titulo: "Total", largura: 27, alinhar: "right" },
        ],
        linhas: ordenadas.map(({ orcamento, situacao, totais }) => [
          { texto: numeroDoOrcamento(orcamento.id, orcamento.criadoEm), tom: "suave" },
          { texto: orcamento.pacienteNome, negrito: true },
          procedimentos(orcamento),
          orcamento.criadoEm ? orcamento.criadoEm.toLocaleDateString("pt-BR") : "—",
          { texto: SITUACOES[situacao].rotulo, tom: TOM[situacao], negrito: true },
          { texto: [formatarReais(totais.total), (situacao === "pendente" || situacao === "analise") && orcamento.validade ? `até ${isoParaDataBr(orcamento.validade)}` : ""].filter(Boolean).join("\n") },
        ]),
        total: linhas.length > 1 ? ["", `${linhas.length} orçamentos`, "", "", "", formatarReais(total)] : undefined,
        vazio: "Nenhum orçamento nesta lista.",
      },
    ],
  });
}
