/**
 * Termo LGPD do paciente em PDF (para imprimir, assinar no papel ou guardar
 * a via assinada na tela).
 */
import { declaracaoTermo, textoTermoPaciente, VERSAO_TERMO_PACIENTE, type ClinicaTermo, type IdUsoOpcional, type PacienteTermo } from "@/constants/lgpd";
import type { Assinatura } from "@/pages/orcamentos/documento";
import { A4, alturaLinha, CORES, Folha, formatarCro, nomeDeArquivo, UTIL } from "./folha";

type OpcoesParagrafo = NonNullable<Parameters<Folha["paragrafo"]>[1]>;

/** Parágrafo que não se parte entre duas folhas (evita trocar a fonte no meio). */
function paragrafoInteiro(folha: Folha, texto: string, opcoes: OpcoesParagrafo) {
  const tamanho = opcoes.tamanho ?? 11;
  folha.fonte(tamanho, opcoes.estilo ?? "normal");
  const linhas = folha.quebrar(texto, UTIL).length;
  folha.garantir(Math.min(linhas * alturaLinha(tamanho, opcoes.folga ?? 1.6) + 1, 110));
  folha.paragrafo(texto, opcoes);
}

export function clinicaDoTermo(assinatura: Assinatura): ClinicaTermo {
  return {
    nome: assinatura.clinica,
    cnpj: assinatura.cnpj ?? "",
    endereco: assinatura.endereco ?? "",
    telefone: assinatura.telefone ?? "",
    email: assinatura.email ?? "",
    responsavel: assinatura.profissional,
    cro: formatarCro(assinatura.cro),
  };
}

export interface DadosPdfTermo {
  paciente: PacienteTermo;
  escolhas: Record<IdUsoOpcional, boolean>;
  /** Assinatura desenhada na tela (PNG data URL). Sem ela: linha em branco para assinar no papel. */
  assinaturaPaciente: string | null;
  /** "AAAA-MM-DD" do aceite (ou de hoje) */
  data: string;
  /** Ex.: "Assinado na tela em 12/12/2026 às 14:32 · registrado por Ana" */
  registro?: string;
  /** Termo em branco, com as opções para marcar à mão */
  emBranco?: boolean;
}

export async function gerarPdfTermoLgpd(dados: DadosPdfTermo, assinatura: Assinatura): Promise<{ pdf: Blob; nome: string }> {
  const nomePaciente = dados.paciente.nome || "Paciente";
  const folha = await Folha.criar(assinatura, {
    titulo: "Termo de consentimento — LGPD",
    subtitulo: `Tratamento de dados pessoais e de saúde · versão ${VERSAO_TERMO_PACIENTE}`,
    nomeDocumento: `Termo LGPD - ${nomePaciente}`,
  });

  folha.caixaDados(
    [
      ["Paciente", dados.emBranco ? "" : nomePaciente],
      ["CPF", dados.emBranco ? "" : dados.paciente.cpf],
      ...(dados.paciente.responsavel ? ([["Responsável legal", dados.paciente.responsavel]] as [string, string][]) : []),
    ],
    2,
  );

  for (const secao of textoTermoPaciente(clinicaDoTermo(assinatura))) {
    folha.garantir(24);
    folha.secao(secao.titulo);
    for (const paragrafo of secao.paragrafos) {
      paragrafoInteiro(folha, paragrafo, { tamanho: 9.6, folga: 1.45 });
      folha.y += 1.2;
    }
    folha.y += 2.4;
  }

  folha.garantir(40);
  folha.secao("8. Declaração e autorizações");
  const [declaracao, ...opcoes] = declaracaoTermo(
    dados.emBranco ? { nome: "______________________________", cpf: "", responsavel: "" } : dados.paciente,
    dados.escolhas,
  );
  paragrafoInteiro(folha, declaracao!, { tamanho: 10, folga: 1.5 });
  folha.y += 1;
  for (const opcao of opcoes) {
    const texto = dados.emBranco ? opcao.replace(/^\[[X ]+\] (AUTORIZO|NÃO autorizo): /, "[  ] Autorizo   [  ] Não autorizo: ") : opcao;
    paragrafoInteiro(folha, texto, { tamanho: 9.8, estilo: dados.emBranco ? "normal" : "bold", alinhar: "left", folga: 1.45 });
    folha.y += 1;
  }

  folha.y += 4;
  folha.localEData(dados.data, "right");

  // Espaço para a assinatura desenhada ficar em cima da linha
  folha.garantir(46);
  if (dados.assinaturaPaciente) folha.y += 16;
  folha.duasAssinaturas([
    { nome: dados.paciente.responsavel || (dados.emBranco ? "Paciente ou responsável" : nomePaciente), detalhe: dados.paciente.responsavel ? "Responsável legal" : "Paciente" },
    { nome: assinatura.profissional || assinatura.clinica || "Clínica", detalhe: assinatura.clinica || "Clínica" },
  ]);
  const yLinha = folha.y - 12;
  if (dados.assinaturaPaciente) {
    try {
      const x = A4.margem + UTIL / 4;
      folha.doc.addImage(dados.assinaturaPaciente, "PNG", x - 32, yLinha - 19, 64, 18);
    } catch {
      /* imagem com problema: fica a linha em branco */
    }
  }
  if (dados.registro) {
    folha.fonte(7.4, "italic", CORES.apagado);
    folha.texto(dados.registro, A4.largura / 2, yLinha + 15, { align: "center", maxWidth: UTIL });
  }

  return { pdf: folha.finalizar(), nome: nomeDeArquivo("Termo LGPD", dados.emBranco ? "em branco" : nomePaciente, dados.data) };
}
