/**
 * Prontuário completo do paciente em PDF: dados, alertas da anamnese,
 * odontograma (a fazer e feito), evolução do tratamento e consultas.
 */
import { alertasDe } from "@/constants/anamnese";
import { letraDaFace, REGIOES } from "@/constants/odontograma";
import type { Assinatura } from "@/pages/orcamentos/documento";
import { nomeDaMarcacao, ORDEM_FACES } from "@/pages/odontograma/marcacoes";
import type { Agendamento, StatusAgendamento } from "@/services/agendamentos.service";
import type { Anamnese } from "@/services/anamneses.service";
import type { Evolucao } from "@/services/evolucoes.service";
import type { Odontograma } from "@/services/odontogramas.service";
import type { Paciente } from "@/services/pacientes.service";
import { isoParaDataBr } from "@/utils/brasil";
import { calcularIdade } from "@/utils/tempo";
import { gerarRelatorioPdf, type Bloco, type PdfPronto, type Tom } from "../relatorio.pdf";

export interface DadosProntuario {
  paciente: Paciente;
  anamnese?: Anamnese;
  odontograma?: Odontograma;
  evolucoes: Evolucao[];
  consultas: Agendamento[];
}

const STATUS: Record<StatusAgendamento, { rotulo: string; tom: Tom }> = {
  agendado: { rotulo: "Agendado", tom: "normal" },
  confirmado: { rotulo: "Confirmado", tom: "ouro" },
  finalizado: { rotulo: "Finalizado", tom: "verde" },
  faltou: { rotulo: "Faltou", tom: "perigo" },
  cancelado: { rotulo: "Cancelado", tom: "suave" },
};

const SEXO = { feminino: "Feminino", masculino: "Masculino", outro: "" } as const;
const dataBr = (iso: string) => (iso ? isoParaDataBr(iso) : "—");

export function pdfProntuario({ paciente, anamnese, odontograma, evolucoes, consultas }: DadosProntuario, assinatura: Assinatura): Promise<PdfPronto> {
  const idade = calcularIdade(paciente.nascimento);
  const alertas = anamnese ? alertasDe(anamnese.respostas, anamnese.detalhes) : [];
  // Dentes de verdade primeiro, depois a boca toda; a fazer antes do feito
  const marcacoes = [...(odontograma?.marcacoes ?? [])].sort((a, b) => (a.estado === b.estado ? (a.dente || 99) - (b.dente || 99) : a.estado === "planejado" ? -1 : 1));
  const aFazer = marcacoes.filter((marcacao) => marcacao.estado === "planejado").length;
  const evolucoesOrdenadas = [...evolucoes].sort((a, b) => b.data.localeCompare(a.data));
  const consultasOrdenadas = [...consultas].sort((a, b) => b.data.localeCompare(a.data) || b.hora.localeCompare(a.hora));
  const atendidas = consultas.filter((consulta) => consulta.status === "finalizado").length;
  const notas = Object.entries(odontograma?.notas ?? {}).filter(([, nota]) => nota.trim());

  const blocos: Bloco[] = [
    {
      tipo: "dados",
      campos: [
        ["Paciente", paciente.nome],
        ["Nascimento", paciente.nascimento ? `${isoParaDataBr(paciente.nascimento)}${idade !== null ? ` (${idade} anos)` : ""}` : ""],
        ["CPF", paciente.cpf],
        ["Sexo", SEXO[paciente.sexo]],
        ["Telefone", paciente.telefone],
        ["E-mail", paciente.email],
        ["Responsável", [paciente.responsavelNome, paciente.responsavelTelefone].filter(Boolean).join(" · ")],
        ["Situação", paciente.ativo ? "Ativo" : "Inativo"],
      ],
    },
    {
      tipo: "numeros",
      itens: [
        { rotulo: "A fazer no odontograma", valor: String(aFazer), tom: aFazer ? "aviso" : "suave" },
        { rotulo: "Evoluções", valor: String(evolucoes.length) },
        { rotulo: "Consultas atendidas", valor: String(atendidas), tom: "verde" },
        { rotulo: "Anamnese", valor: anamnese ? "Preenchida" : "Pendente", tom: anamnese ? "verde" : "aviso", apoio: anamnese?.atualizadaEm ? `atualizada em ${anamnese.atualizadaEm.toLocaleDateString("pt-BR")}` : undefined },
      ],
    },
  ];

  if (alertas.length) {
    blocos.push({
      tipo: "alertas",
      titulo: "Alertas da anamnese",
      itens: alertas.map((alerta) => ({ nivel: alerta.nivel, rotulo: alerta.rotulo, texto: [alerta.detalhe, alerta.nota].filter(Boolean).join(" — ") })),
    });
  }
  if (anamnese?.queixaPrincipal) blocos.push({ tipo: "texto", titulo: "Queixa principal", texto: anamnese.queixaPrincipal });

  blocos.push({
    tipo: "tabela",
    titulo: "Odontograma",
    colunas: [
      { titulo: "Dente", largura: 17, alinhar: "center" },
      { titulo: "Procedimento / condição", peso: 1.4 },
      { titulo: "Situação", largura: 34 },
      { titulo: "Observação", peso: 1 },
    ],
    linhas: marcacoes.map((marcacao) => {
      const faces = ORDEM_FACES.filter((face) => marcacao.faces.includes(face)).map((face) => letraDaFace(face, marcacao.dente)).join("");
      return [
        { texto: marcacao.dente === 0 ? REGIOES[marcacao.regiao ?? "boca"].nome : String(marcacao.dente), negrito: true },
        `${nomeDaMarcacao(marcacao)}${faces ? ` ${faces}` : ""}`,
        marcacao.estado === "planejado"
          ? { texto: "A fazer", tom: "aviso", negrito: true }
          : { texto: [`Feito${marcacao.realizadaEm ? ` em ${isoParaDataBr(marcacao.realizadaEm)}` : ""}`, marcacao.externo ? "outro consultório" : ""].filter(Boolean).join("\n"), tom: "verde" },
        marcacao.observacao || "",
      ];
    }),
    vazio: "Nada marcado no odontograma.",
  });
  if (notas.length) {
    blocos.push({
      tipo: "tabela",
      titulo: "Observações por dente",
      colunas: [{ titulo: "Dente", largura: 14, alinhar: "center" }, { titulo: "Observação" }],
      linhas: notas.sort(([a], [b]) => Number(a) - Number(b)).map(([dente, nota]) => [{ texto: dente, negrito: true }, nota]),
    });
  }
  if (odontograma?.observacoes) blocos.push({ tipo: "texto", titulo: "Observações do odontograma", texto: odontograma.observacoes });

  blocos.push(
    {
      tipo: "tabela",
      titulo: "Evolução do tratamento",
      colunas: [
        { titulo: "Data", largura: 20 },
        { titulo: "Procedimentos", peso: 1.1 },
        { titulo: "Dentes", largura: 22 },
        { titulo: "Descrição", peso: 1.3 },
      ],
      linhas: evolucoesOrdenadas.map((evolucao) => [
        { texto: dataBr(evolucao.data), negrito: true },
        evolucao.procedimentos.join("\n") || "—",
        evolucao.dentes.join(", ") || "—",
        evolucao.descricao || (evolucao.origem === "odontograma" ? "Registrado pelo odontograma" : ""),
      ]),
      vazio: "Nenhuma evolução registrada.",
    },
    {
      tipo: "tabela",
      titulo: "Consultas",
      colunas: [
        { titulo: "Data", largura: 20 },
        { titulo: "Hora", largura: 13 },
        { titulo: "Serviços", peso: 1.4 },
        { titulo: "Status", largura: 22 },
        { titulo: "Observações", peso: 1 },
      ],
      linhas: consultasOrdenadas.map((consulta) => [
        { texto: dataBr(consulta.data), negrito: true },
        consulta.hora,
        consulta.servicos.map((servico) => servico.nome).join(", ") || "—",
        { texto: STATUS[consulta.status].rotulo, tom: STATUS[consulta.status].tom, negrito: true },
        consulta.observacoes || "",
      ]),
      vazio: "Nenhuma consulta marcada.",
    },
    { tipo: "assinatura" },
  );

  return gerarRelatorioPdf({ titulo: "Prontuário", subtitulo: paciente.nome, arquivo: `Prontuário - ${paciente.nome}`, assinatura, blocos });
}
