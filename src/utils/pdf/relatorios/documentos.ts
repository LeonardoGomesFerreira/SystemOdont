/**
 * Histórico de documentos emitidos (receitas, atestados, declarações) em PDF.
 */
import { TIPO_POR_ID, TIPOS_DOCUMENTO } from "@/constants/documentos";
import type { Assinatura } from "@/pages/orcamentos/documento";
import type { DocumentoEmitido } from "@/services/documentos.service";
import { isoParaDataBr } from "@/utils/brasil";
import { gerarRelatorioPdf, type PdfPronto } from "../relatorio.pdf";

export function pdfHistoricoDeDocumentos(documentos: DocumentoEmitido[], assinatura: Assinatura): Promise<PdfPronto> {
  const ordenados = [...documentos].sort((a, b) => b.data.localeCompare(a.data) || (b.criadoEm?.getTime() ?? 0) - (a.criadoEm?.getTime() ?? 0));
  const enviados = documentos.filter((documento) => documento.enviadoEm).length;

  return gerarRelatorioPdf({
    titulo: "Documentos emitidos",
    subtitulo: `${documentos.length} ${documentos.length === 1 ? "documento" : "documentos"}`,
    arquivo: "Documentos emitidos",
    assinatura,
    blocos: [
      {
        tipo: "numeros",
        itens: [
          ...TIPOS_DOCUMENTO.map((tipo) => ({ rotulo: tipo.id === "declaracao" ? "Declarações" : `${tipo.curto}s`, valor: String(documentos.filter((documento) => documento.tipo === tipo.id).length) })),
          { rotulo: "Enviados no WhatsApp", valor: String(enviados), tom: "verde" as const },
        ],
      },
      {
        tipo: "tabela",
        colunas: [
          { titulo: "Data", largura: 20 },
          { titulo: "Tipo", largura: 22 },
          { titulo: "Paciente", peso: 1 },
          { titulo: "Resumo", peso: 1.4 },
          { titulo: "WhatsApp", largura: 20, alinhar: "center" },
        ],
        linhas: ordenados.map((documento) => [
          { texto: documento.data ? isoParaDataBr(documento.data) : "—", negrito: true },
          TIPO_POR_ID.get(documento.tipo)?.curto ?? documento.tipo,
          { texto: documento.pacienteNome, negrito: true },
          documento.resumo || "—",
          documento.enviadoEm ? { texto: documento.enviadoEm.toLocaleDateString("pt-BR"), tom: "verde" } : { texto: "—", tom: "suave" },
        ]),
        vazio: "Nenhum documento emitido ainda.",
      },
    ],
  });
}
