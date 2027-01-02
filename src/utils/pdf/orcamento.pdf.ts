/**
 * Orçamento em PDF (o mesmo conteúdo da folha de impressão).
 */
import { calcularTotais, SITUACOES, textoPagamento } from "@/constants/orcamentos";
import type { Assinatura, DocumentoOrcamento } from "@/pages/orcamentos/documento";
import { isoParaDataBr } from "@/utils/brasil";
import { formatarReais } from "@/utils/dinheiro";
import { A4, CORES, Folha, formatarCro, limpar, nomeDeArquivo, UTIL } from "./folha";

const isoDe = (data: Date) => `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;

export async function gerarPdfOrcamento(orcamento: DocumentoOrcamento, assinatura: Assinatura): Promise<{ pdf: Blob; nome: string }> {
  const emitido = orcamento.criadoEm ?? new Date();
  const folha = await Folha.criar(assinatura, {
    titulo: "Orçamento",
    subtitulo: [`Nº ${orcamento.numero}`, `emitido em ${isoParaDataBr(isoDe(emitido))}`, orcamento.validade && `válido até ${isoParaDataBr(orcamento.validade)}`].filter(Boolean).join("  ·  "),
    nomeDocumento: `Orçamento ${orcamento.numero}`,
  });
  const { doc } = folha;
  const totais = calcularTotais(orcamento.itens, orcamento.desconto, orcamento.pagamento);

  // Selo da situação (aprovado, recusado...)
  if (orcamento.situacao !== "pendente") {
    const rotulo = SITUACOES[orcamento.situacao].rotulo.toUpperCase();
    const cor = orcamento.situacao === "aprovado" || orcamento.situacao === "concluido" ? CORES.verde : orcamento.situacao === "recusado" ? CORES.perigo : CORES.apagado;
    folha.fonte(8, "bold", cor);
    const largura = doc.getTextWidth(rotulo) + 6;
    doc.setDrawColor(...cor);
    doc.setLineWidth(0.4);
    doc.roundedRect(A4.largura / 2 - largura / 2, folha.y - 2, largura, 5.6, 2.8, 2.8, "S");
    folha.texto(rotulo, A4.largura / 2, folha.y - 0.8, { align: "center" });
    folha.y += 7;
  }

  folha.caixaDados([
    ["Paciente", orcamento.paciente.nome],
    ["CPF", orcamento.paciente.cpf],
    ["Telefone", orcamento.paciente.telefone],
    ["E-mail", orcamento.paciente.email],
  ]);

  /* ---------- Tabela de procedimentos ---------- */
  folha.secao("Plano de tratamento");
  const temDentes = orcamento.itens.some((item) => item.dente !== null);
  const temQuantidade = orcamento.itens.some((item) => item.quantidade > 1);
  const colunas: { titulo: string; largura: number; alinhar: "left" | "center" | "right" }[] = [
    { titulo: "#", largura: 8, alinhar: "left" },
    { titulo: "Procedimento", largura: 0, alinhar: "left" },
    ...(temDentes ? [{ titulo: "Dente", largura: 16, alinhar: "center" as const }] : []),
    ...(temQuantidade ? [{ titulo: "Qtd.", largura: 12, alinhar: "center" as const }, { titulo: "Unitário", largura: 26, alinhar: "right" as const }] : []),
    { titulo: "Valor", largura: 28, alinhar: "right" },
  ];
  const fixa = colunas.reduce((soma, coluna) => soma + coluna.largura, 0);
  colunas[1]!.largura = UTIL - fixa;
  const posicoes = colunas.reduce<number[]>((lista, _coluna, indice) => [...lista, indice === 0 ? A4.margem : lista[indice - 1]! + colunas[indice - 1]!.largura], []);
  const xTexto = (indice: number) => {
    const coluna = colunas[indice]!;
    return coluna.alinhar === "right" ? posicoes[indice]! + coluna.largura - 2 : coluna.alinhar === "center" ? posicoes[indice]! + coluna.largura / 2 : posicoes[indice]! + 2;
  };

  const cabecalhoTabela = () => {
    doc.setFillColor(...CORES.ouroFundo);
    doc.rect(A4.margem, folha.y, UTIL, 7, "F");
    folha.fonte(7.6, "bold", CORES.suave);
    colunas.forEach((coluna, indice) => folha.texto(coluna.titulo.toUpperCase(), xTexto(indice), folha.y + 2.2, { align: coluna.alinhar }));
    folha.y += 7;
  };
  cabecalhoTabela();

  orcamento.itens.forEach((item, indice) => {
    folha.fonte(9.6, "normal");
    const linhas = folha.quebrar(item.descricao || "Item", colunas[1]!.largura - 4);
    const altura = Math.max(7.4, 3 + linhas.length * 4.3);
    if (folha.y + altura > A4.altura - 60) {
      folha.garantir(altura + 40);
      cabecalhoTabela();
    }
    if (indice % 2 === 1) {
      doc.setFillColor(...CORES.caixa);
      doc.rect(A4.margem, folha.y, UTIL, altura, "F");
    }
    const yTexto = folha.y + 2.3;
    folha.fonte(8.6, "normal", CORES.apagado);
    folha.texto(String(indice + 1), xTexto(0), yTexto);
    folha.fonte(9.6, "normal");
    linhas.forEach((linha, posicao) => folha.texto(linha, xTexto(1), yTexto + posicao * 4.3));
    let coluna = 2;
    if (temDentes) folha.texto(item.dente ? String(item.dente) : "—", xTexto(coluna++), yTexto, { align: "center" });
    if (temQuantidade) {
      folha.texto(String(item.quantidade), xTexto(coluna++), yTexto, { align: "center" });
      folha.fonte(9, "normal", CORES.suave);
      folha.texto(formatarReais(item.valorCentavos), xTexto(coluna++), yTexto, { align: "right" });
    }
    folha.fonte(9.6, "bold");
    folha.texto(formatarReais(item.valorCentavos * item.quantidade), xTexto(coluna), yTexto, { align: "right" });
    folha.y += altura;
    folha.linhaHorizontal(folha.y, CORES.linha, 0.2);
  });
  folha.y += 6;

  /* ---------- Pagamento + totais ---------- */
  folha.garantir(34);
  const yBloco = folha.y;
  const larguraTotais = 72;
  const xTotais = A4.largura - A4.margem - larguraTotais;

  folha.fonte(6.8, "bold", CORES.apagado);
  folha.texto("FORMA DE PAGAMENTO", A4.margem, yBloco);
  folha.fonte(10, "normal");
  const pagamento = folha.quebrar(textoPagamento(orcamento.pagamento, totais, formatarReais), UTIL - larguraTotais - 10);
  pagamento.forEach((linha, indice) => folha.texto(linha, A4.margem, yBloco + 3.6 + indice * 4.6));
  if (orcamento.validade) {
    const yValidade = yBloco + 5 + pagamento.length * 4.6;
    folha.fonte(6.8, "bold", CORES.apagado);
    folha.texto("VALIDADE", A4.margem, yValidade);
    folha.fonte(10, "normal");
    folha.texto(`Até ${isoParaDataBr(orcamento.validade)}`, A4.margem, yValidade + 3.6);
  }

  let yTotais = yBloco;
  const linhaTotal = (rotulo: string, valor: string, cor = CORES.suave) => {
    folha.fonte(9.4, "normal", cor);
    folha.texto(rotulo, xTotais, yTotais);
    folha.texto(valor, A4.largura - A4.margem, yTotais, { align: "right" });
    yTotais += 5.4;
  };
  linhaTotal(`Subtotal (${totais.quantidade} ${totais.quantidade === 1 ? "item" : "itens"})`, formatarReais(totais.subtotal));
  if (totais.desconto > 0) linhaTotal(`Desconto${orcamento.desconto.tipo === "percentual" ? ` (${orcamento.desconto.valor}%)` : ""}`, `- ${formatarReais(totais.desconto)}`, CORES.verde);
  doc.setFillColor(...CORES.ouro);
  doc.roundedRect(xTotais - 3, yTotais, larguraTotais + 3, 11, 2, 2, "F");
  folha.fonte(9, "bold", [255, 255, 255]);
  folha.texto("TOTAL", xTotais + 1, yTotais + 3.6);
  folha.fonte(13.5, "bold", [255, 255, 255]);
  folha.texto(formatarReais(totais.total), A4.largura - A4.margem - 3, yTotais + 2.6, { align: "right" });
  folha.y = Math.max(yTotais + 17, yBloco + 22);

  /* ---------- Observações ---------- */
  if (orcamento.observacoes.trim()) {
    folha.secao("Observações");
    folha.paragrafo(orcamento.observacoes, { tamanho: 9.6, alinhar: "left", folga: 1.5, cor: CORES.suave });
    folha.y += 3;
  }

  /* ---------- Aceite + assinaturas ---------- */
  folha.garantir(46);
  folha.y += 2;
  folha.paragrafo("Declaro que fui informado(a) sobre o tratamento proposto, seus valores e condições de pagamento, e estou de acordo com este orçamento.", {
    tamanho: 8.6,
    alinhar: "left",
    cor: CORES.apagado,
    estilo: "italic",
  });
  folha.duasAssinaturas([
    { nome: orcamento.paciente.nome || "Paciente", detalhe: "Paciente" },
    { nome: assinatura.profissional || assinatura.clinica || "Responsável", detalhe: [assinatura.profissao, formatarCro(assinatura.cro)].filter(Boolean).join(" · ") || "Responsável" },
  ]);

  const nome = nomeDeArquivo("Orçamento", orcamento.paciente.nome, isoDe(emitido));
  return { pdf: folha.finalizar(), nome: limpar(nome) };
}
