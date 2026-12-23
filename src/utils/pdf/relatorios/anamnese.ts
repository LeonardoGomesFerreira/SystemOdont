/**
 * PDFs da tela Anamnese:
 *   - fichas completas (uma por folha, com Sim/Não e espaço para assinar)
 *   - ficha em branco (para o paciente preencher à mão)
 *   - resumo das fichas (quem tem alerta, o que falta responder)
 */
import { alertasDe, ESTILO_NIVEL, perguntasPara, progressoDe, SECOES_ANAMNESE } from "@/constants/anamnese";
import type { FichaParaImprimir } from "@/pages/anamnese/imprimirAnamnese";
import type { Assinatura } from "@/pages/orcamentos/documento";
import { isoParaDataBr } from "@/utils/brasil";
import { calcularIdade } from "@/utils/tempo";
import { formatarCro } from "../folha";
import { gerarRelatorioPdf, type Bloco, type PdfPronto } from "../relatorio.pdf";

const nomeDa = (ficha: FichaParaImprimir) => ficha.paciente?.nome ?? ficha.pacienteNome ?? "";

const estaEmBranco = (ficha: FichaParaImprimir) => Object.keys(ficha.respostas ?? {}).length === 0 && !ficha.queixaPrincipal && !ficha.observacoes;

function blocosDaFicha(ficha: FichaParaImprimir, assinatura: Assinatura): Bloco[] {
  const { paciente } = ficha;
  const respostas = ficha.respostas ?? {};
  const detalhes = ficha.detalhes ?? {};
  const emBranco = estaEmBranco(ficha);
  const idade = paciente ? calcularIdade(paciente.nascimento) : null;
  const alertas = alertasDe(respostas, detalhes).filter((alerta) => alerta.nivel !== "info");
  const linha = "____________________";

  const blocos: Bloco[] = [
    {
      tipo: "dados",
      campos: emBranco && !paciente
        ? [["Paciente", linha], ["Data", "____/____/______"], ["Nascimento", linha], ["CPF", linha], ["Telefone", linha], ["Pressão arterial", linha]]
        : [
            ["Paciente", nomeDa(ficha)],
            ["Nascimento", paciente?.nascimento ? `${isoParaDataBr(paciente.nascimento)}${idade !== null ? ` (${idade} anos)` : ""}` : ""],
            ["CPF", paciente?.cpf ?? ""],
            ["Telefone", paciente?.telefone ?? ""],
            ["Pressão arterial", ficha.pressaoArterial || (emBranco ? linha : "")],
            ["Última ida ao dentista", ficha.ultimaConsulta || (emBranco ? linha : "")],
          ],
    },
  ];

  if (ficha.queixaPrincipal || emBranco) blocos.push({ tipo: "texto", titulo: "Queixa principal (o que trouxe o paciente)", texto: ficha.queixaPrincipal || `${linha}${linha}${linha}${linha}` });

  if (alertas.length) {
    blocos.push({
      tipo: "alertas",
      titulo: "Atenção no atendimento",
      itens: alertas.map((alerta) => ({ nivel: alerta.nivel, rotulo: alerta.rotulo, texto: [alerta.detalhe, alerta.nota].filter(Boolean).join(" — ") })),
    });
  }

  for (const secao of SECOES_ANAMNESE) {
    blocos.push({
      tipo: "perguntas",
      titulo: secao.titulo,
      emBranco,
      itens: perguntasPara(paciente?.sexo, secao).map((pergunta) => ({
        texto: pergunta.texto,
        resposta: respostas[pergunta.id],
        detalhe: emBranco ? pergunta.detalhe : detalhes[pergunta.id],
        alerta: Boolean(pergunta.alerta && pergunta.alerta.nivel !== "info"),
      })),
    });
  }

  blocos.push(
    { tipo: "texto", titulo: "Observações", texto: ficha.observacoes || (emBranco ? `${linha}${linha}${linha}${linha}\n${linha}${linha}${linha}${linha}` : "") },
    { tipo: "texto", texto: "Declaro que as informações acima são verdadeiras e que avisarei o(a) dentista sobre qualquer mudança no meu estado de saúde.", italico: true, tamanho: 8.8 },
    {
      tipo: "assinaturas",
      lados: [
        { nome: nomeDa(ficha) || "Paciente", detalhe: "Paciente ou responsável" },
        { nome: assinatura.profissional || assinatura.clinica || "Cirurgião(ã)-dentista", detalhe: [assinatura.profissao || "Cirurgião-Dentista", formatarCro(assinatura.cro)].filter(Boolean).join(" · ") },
      ],
    },
  );
  return blocos;
}

function subtituloDa(ficha: FichaParaImprimir): string {
  if (estaEmBranco(ficha) && !ficha.paciente) return "Preencha com atenção";
  return [nomeDa(ficha), ficha.atualizadaEm && `atualizada em ${ficha.atualizadaEm.toLocaleDateString("pt-BR")}`].filter(Boolean).join(" · ");
}

export function pdfFichasDeAnamnese(fichas: FichaParaImprimir[], assinatura: Assinatura): Promise<PdfPronto> {
  const blocos: Bloco[] = [];
  fichas.forEach((ficha, indice) => {
    if (indice > 0) blocos.push({ tipo: "quebra", titulo: "Ficha de anamnese", subtitulo: subtituloDa(ficha) });
    blocos.push(...blocosDaFicha(ficha, assinatura));
  });
  const primeira = fichas[0];
  const emBranco = fichas.length === 1 && primeira && !primeira.paciente && estaEmBranco(primeira);
  return gerarRelatorioPdf({
    titulo: "Ficha de anamnese",
    subtitulo: primeira ? subtituloDa(primeira) : undefined,
    arquivo: emBranco ? "Anamnese em branco" : fichas.length === 1 ? `Anamnese - ${nomeDa(primeira!)}` : "Anamneses",
    assinatura,
    blocos,
  });
}

export function pdfResumoDeAnamneses(fichas: FichaParaImprimir[], recorte: string, assinatura: Assinatura): Promise<PdfPronto> {
  const linhas = fichas.map((ficha) => {
    const alertas = alertasDe(ficha.respostas ?? {}, ficha.detalhes ?? {});
    const { respondidas, total } = progressoDe(ficha.respostas ?? {}, ficha.paciente?.sexo);
    return { ficha, alertas, criticos: alertas.filter((alerta) => alerta.nivel === "critico").length, respondidas, total };
  });
  const comCritico = linhas.filter((linha) => linha.criticos > 0).length;
  const incompletas = linhas.filter((linha) => linha.respondidas < linha.total).length;

  return gerarRelatorioPdf({
    titulo: "Resumo das anamneses",
    subtitulo: recorte,
    arquivo: "Resumo das anamneses",
    assinatura,
    blocos: [
      {
        tipo: "numeros",
        itens: [
          { rotulo: "Fichas", valor: String(linhas.length) },
          { rotulo: "Com alerta crítico", valor: String(comCritico), tom: comCritico ? "perigo" : "suave" },
          { rotulo: "Incompletas", valor: String(incompletas), tom: incompletas ? "aviso" : "suave" },
        ],
      },
      {
        tipo: "tabela",
        colunas: [
          { titulo: "Paciente", peso: 1 },
          { titulo: "Alertas", peso: 1.5 },
          { titulo: "Respondidas", largura: 22, alinhar: "center" },
          { titulo: "Atualizada", largura: 22, alinhar: "center" },
        ],
        linhas: linhas.map(({ ficha, alertas, criticos, respondidas, total }) => [
          { texto: nomeDa(ficha), negrito: true },
          alertas.length
            ? { texto: alertas.map((alerta) => `${ESTILO_NIVEL[alerta.nivel].rotulo}: ${alerta.rotulo}`).join("\n"), tom: criticos ? "perigo" : "aviso" }
            : { texto: "Sem alertas", tom: "suave" },
          { texto: `${respondidas}/${total}`, tom: respondidas < total ? "aviso" : "verde" },
          ficha.atualizadaEm ? ficha.atualizadaEm.toLocaleDateString("pt-BR") : "—",
        ]),
        vazio: "Nenhuma ficha nesta lista.",
      },
    ],
  });
}
