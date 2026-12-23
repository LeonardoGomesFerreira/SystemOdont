/**
 * PDFs do Financeiro:
 *   - relatório do período que está na tela (dia, semana, mês ou ano)
 *   - contas a pagar (tudo que ainda não foi pago)
 */
import { CATEGORIA_POR_ID, type Faturado } from "@/constants/financeiro";
import { FORMA_POR_ID, numeroDoOrcamento } from "@/constants/orcamentos";
import type { Assinatura } from "@/pages/orcamentos/documento";
import type { Lancamento } from "@/services/lancamentos.service";
import { isoParaDataBr } from "@/utils/brasil";
import { formatarReais } from "@/utils/dinheiro";
import { gerarRelatorioPdf, type PdfPronto, type ValorCelula } from "../relatorio.pdf";

export interface PeriodoRelatorio {
  inicio: string;
  fim: string;
  rotulo: string;
}

export interface NumerosRelatorio {
  aprovados: Faturado[];
  avulsas: Lancamento[];
  despesas: Lancamento[];
  faturamento: number;
  gastos: number;
  lucro: number;
}

const somar = (lista: { valorCentavos: number }[]) => lista.reduce((soma, item) => soma + item.valorCentavos, 0);
const forma = (id: string) => FORMA_POR_ID.get(id as never)?.rotulo ?? "—";
const categoria = (id: string) => CATEGORIA_POR_ID.get(id)?.rotulo ?? "Outros";
const porData = <T extends { data: string }>(lista: T[]) => [...lista].sort((a, b) => a.data.localeCompare(b.data));

function intervalo(periodo: PeriodoRelatorio): string {
  const datas = periodo.inicio === periodo.fim ? isoParaDataBr(periodo.inicio) : `${isoParaDataBr(periodo.inicio)} a ${isoParaDataBr(periodo.fim)}`;
  const rotulo = periodo.rotulo.charAt(0).toUpperCase() + periodo.rotulo.slice(1);
  return `${rotulo} (${datas})`;
}

export function pdfRelatorioFinanceiro(periodo: PeriodoRelatorio, numeros: NumerosRelatorio, assinatura: Assinatura): Promise<PdfPronto> {
  const { aprovados, avulsas, despesas, faturamento, gastos, lucro } = numeros;
  const aPagar = somar(despesas.filter((item) => !item.pago));
  const margem = faturamento > 0 ? Math.round((lucro / faturamento) * 100) : null;

  // Despesas por categoria (da maior para a menor)
  const categorias = new Map<string, number>();
  for (const despesa of despesas) categorias.set(despesa.categoria, (categorias.get(despesa.categoria) ?? 0) + despesa.valorCentavos);
  const linhasCategoria: ValorCelula[][] = [...categorias.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, valor]) => [categoria(id), `${gastos ? Math.round((valor / gastos) * 100) : 0}%`, formatarReais(valor)]);

  // Entradas por forma de pagamento
  const formas = new Map<string, number>();
  for (const item of aprovados) formas.set(item.orcamento.pagamento.forma, (formas.get(item.orcamento.pagamento.forma) ?? 0) + item.total);
  for (const item of avulsas) formas.set(item.forma, (formas.get(item.forma) ?? 0) + item.valorCentavos);
  const linhasForma: ValorCelula[][] = [...formas.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, valor]) => [forma(id), `${faturamento ? Math.round((valor / faturamento) * 100) : 0}%`, formatarReais(valor)]);

  return gerarRelatorioPdf({
    titulo: "Relatório financeiro",
    subtitulo: intervalo(periodo),
    arquivo: "Relatório financeiro",
    assinatura,
    blocos: [
      {
        tipo: "numeros",
        itens: [
          { rotulo: "Faturamento", valor: formatarReais(faturamento), apoio: `${aprovados.length} orçamentos · ${avulsas.length} avulsas`, tom: "verde" },
          { rotulo: "Despesas", valor: formatarReais(gastos), apoio: aPagar ? `${formatarReais(aPagar)} a pagar` : "tudo pago", tom: "perigo" },
          { rotulo: "Lucro", valor: formatarReais(lucro), apoio: margem === null ? undefined : `margem de ${margem}%`, tom: lucro < 0 ? "perigo" : "ouro" },
          { rotulo: "A pagar no período", valor: formatarReais(aPagar), tom: aPagar ? "aviso" : "suave" },
        ],
      },
      {
        tipo: "tabela",
        titulo: "Orçamentos aprovados",
        colunas: [
          { titulo: "Aprovado", largura: 20 },
          { titulo: "Número", largura: 28 },
          { titulo: "Paciente", peso: 1.3 },
          { titulo: "Pagamento", peso: 1 },
          { titulo: "Valor", largura: 26, alinhar: "right" },
        ],
        linhas: porData(aprovados).map((item) => [
          isoParaDataBr(item.data),
          { texto: numeroDoOrcamento(item.orcamento.id, item.orcamento.criadoEm), tom: "suave" },
          { texto: item.orcamento.pacienteNome, negrito: true },
          `${forma(item.orcamento.pagamento.forma)}${item.orcamento.pagamento.parcelas > 1 ? ` · ${item.orcamento.pagamento.parcelas}x` : ""}`,
          { texto: formatarReais(item.total), tom: "verde" },
        ]),
        total: aprovados.length > 1 ? ["", "", `${aprovados.length} orçamentos`, "", formatarReais(aprovados.reduce((soma, item) => soma + item.total, 0))] : undefined,
        vazio: "Nenhum orçamento aprovado no período.",
      },
      {
        tipo: "tabela",
        titulo: "Entradas avulsas",
        colunas: [
          { titulo: "Data", largura: 20 },
          { titulo: "Descrição", peso: 1.4 },
          { titulo: "Categoria", peso: 0.8 },
          { titulo: "Forma", largura: 26 },
          { titulo: "Valor", largura: 26, alinhar: "right" },
        ],
        linhas: porData(avulsas).map((item) => [
          isoParaDataBr(item.data),
          [item.descricao, item.pacienteNome && `Paciente: ${item.pacienteNome}`].filter(Boolean).join("\n"),
          categoria(item.categoria),
          forma(item.forma),
          { texto: formatarReais(item.valorCentavos), tom: "verde" },
        ]),
        total: avulsas.length > 1 ? ["", `${avulsas.length} entradas`, "", "", formatarReais(somar(avulsas))] : undefined,
        vazio: "Nenhuma entrada avulsa no período.",
      },
      {
        tipo: "tabela",
        titulo: "Despesas",
        colunas: [
          { titulo: "Data", largura: 20 },
          { titulo: "Descrição", peso: 1.4 },
          { titulo: "Categoria", peso: 0.8 },
          { titulo: "Situação", largura: 20 },
          { titulo: "Valor", largura: 26, alinhar: "right" },
        ],
        linhas: porData(despesas).map((item) => [
          isoParaDataBr(item.data),
          [item.descricao, item.observacoes].filter(Boolean).join("\n"),
          categoria(item.categoria),
          item.pago ? { texto: "Paga", tom: "verde" } : { texto: "A pagar", tom: "aviso", negrito: true },
          { texto: formatarReais(item.valorCentavos), tom: "perigo" },
        ]),
        total: despesas.length > 1 ? ["", `${despesas.length} despesas`, "", "", formatarReais(gastos)] : undefined,
        vazio: "Nenhuma despesa no período.",
      },
      {
        tipo: "tabela",
        titulo: "Entradas por forma de pagamento",
        colunas: [{ titulo: "Forma" }, { titulo: "Parte", largura: 20, alinhar: "right" }, { titulo: "Valor", largura: 30, alinhar: "right" }],
        linhas: linhasForma,
        vazio: "Sem entradas no período.",
      },
      {
        tipo: "tabela",
        titulo: "Despesas por categoria",
        colunas: [{ titulo: "Categoria" }, { titulo: "Parte", largura: 20, alinhar: "right" }, { titulo: "Valor", largura: 30, alinhar: "right" }],
        linhas: linhasCategoria,
        vazio: "Sem despesas no período.",
      },
    ],
  });
}

export function pdfContasAPagar(contas: Lancamento[], hoje: string, assinatura: Assinatura): Promise<PdfPronto> {
  const ordenadas = porData(contas);
  const vencidas = ordenadas.filter((conta) => conta.data < hoje);
  return gerarRelatorioPdf({
    titulo: "Contas a pagar",
    subtitulo: `${contas.length} ${contas.length === 1 ? "conta" : "contas"} em aberto`,
    arquivo: "Contas a pagar",
    assinatura,
    blocos: [
      {
        tipo: "numeros",
        itens: [
          { rotulo: "Total a pagar", valor: formatarReais(somar(contas)), tom: "aviso" },
          { rotulo: "Vencidas", valor: formatarReais(somar(vencidas)), apoio: `${vencidas.length} ${vencidas.length === 1 ? "conta" : "contas"}`, tom: vencidas.length ? "perigo" : "suave" },
          { rotulo: "A vencer", valor: formatarReais(somar(contas) - somar(vencidas)), apoio: `${contas.length - vencidas.length} ${contas.length - vencidas.length === 1 ? "conta" : "contas"}` },
        ],
      },
      {
        tipo: "tabela",
        colunas: [
          { titulo: "Vencimento", largura: 22 },
          { titulo: "Descrição", peso: 1.5 },
          { titulo: "Categoria", peso: 0.8 },
          { titulo: "Situação", largura: 20 },
          { titulo: "Valor", largura: 26, alinhar: "right" },
        ],
        linhas: ordenadas.map((conta) => [
          { texto: isoParaDataBr(conta.data), negrito: true },
          [conta.descricao, conta.observacoes].filter(Boolean).join("\n"),
          categoria(conta.categoria),
          conta.data < hoje ? { texto: "Vencida", tom: "perigo", negrito: true } : conta.data === hoje ? { texto: "Vence hoje", tom: "aviso", negrito: true } : "A vencer",
          { texto: formatarReais(conta.valorCentavos), negrito: true },
        ]),
        total: contas.length > 1 ? ["", `${contas.length} contas`, "", "", formatarReais(somar(contas))] : undefined,
        vazio: "Nenhuma conta a pagar. Tudo em dia!",
      },
    ],
  });
}
