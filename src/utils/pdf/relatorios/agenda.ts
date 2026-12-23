/**
 * PDFs da tela Agendamento:
 *   - agenda de um dia (para deixar na recepção)
 *   - lista do que está filtrado (próximos, passados, por status...)
 */
import type { Assinatura } from "@/pages/orcamentos/documento";
import { valorDoAgendamento, type Agendamento, type StatusAgendamento } from "@/services/agendamentos.service";
import { isoParaDataBr } from "@/utils/brasil";
import { dataPorExtenso } from "@/utils/datas";
import { formatarReais } from "@/utils/dinheiro";
import { formatarDuracao } from "@/utils/tempo";
import { gerarRelatorioPdf, type Bloco, type Coluna, type PdfPronto, type Tom, type ValorCelula } from "../relatorio.pdf";

const STATUS: Record<StatusAgendamento, { rotulo: string; tom: Tom }> = {
  agendado: { rotulo: "Agendado", tom: "normal" },
  confirmado: { rotulo: "Confirmado", tom: "ouro" },
  finalizado: { rotulo: "Finalizado", tom: "verde" },
  faltou: { rotulo: "Faltou", tom: "perigo" },
  cancelado: { rotulo: "Cancelado", tom: "suave" },
};

const COLUNAS: Coluna[] = [
  { titulo: "Hora", largura: 13 },
  { titulo: "Paciente", peso: 1.3 },
  { titulo: "Telefone", largura: 27 },
  { titulo: "Serviços", peso: 1.2 },
  { titulo: "Duração", largura: 18, alinhar: "center" },
  { titulo: "Status", largura: 22 },
  { titulo: "Valor", largura: 22, alinhar: "right" },
];

const maiuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

const ordenar = (lista: Agendamento[]) => [...lista].sort((a, b) => a.data.localeCompare(b.data) || a.hora.localeCompare(b.hora));

function linha(agendamento: Agendamento): ValorCelula[] {
  const status = STATUS[agendamento.status];
  const cancelado = agendamento.status === "cancelado";
  const servicos = agendamento.servicos.map((servico) => servico.nome).join(", ");
  return [
    { texto: agendamento.hora, negrito: true, tom: cancelado ? "suave" : "normal" },
    { texto: agendamento.pacienteNome, tom: cancelado ? "suave" : "normal" },
    agendamento.pacienteTelefone || "—",
    [servicos || "—", agendamento.observacoes.trim() && `Obs.: ${agendamento.observacoes.trim()}`].filter(Boolean).join("\n"),
    formatarDuracao(agendamento.duracaoMinutos),
    { texto: status.rotulo, tom: status.tom, negrito: true },
    cancelado ? { texto: "—", tom: "suave" } : formatarReais(valorDoAgendamento(agendamento)),
  ];
}

function totais(lista: Agendamento[]) {
  const validos = lista.filter((item) => item.status !== "cancelado");
  return {
    consultas: validos.length,
    confirmadas: validos.filter((item) => item.status === "confirmado" || item.status === "finalizado").length,
    faltas: validos.filter((item) => item.status === "faltou").length,
    valor: validos.filter((item) => item.status !== "faltou").reduce((soma, item) => soma + valorDoAgendamento(item), 0),
    minutos: validos.reduce((soma, item) => soma + item.duracaoMinutos, 0),
  };
}

const linhaTotal = (lista: Agendamento[]): ValorCelula[] => {
  const soma = totais(lista);
  return ["", `${soma.consultas} ${soma.consultas === 1 ? "consulta" : "consultas"}`, "", "", formatarDuracao(soma.minutos), "", formatarReais(soma.valor)];
};

export function pdfAgendaDoDia(dia: string, agendamentos: Agendamento[], assinatura: Assinatura): Promise<PdfPronto> {
  const lista = ordenar(agendamentos.filter((item) => item.data === dia));
  const soma = totais(lista);
  return gerarRelatorioPdf({
    titulo: "Agenda do dia",
    subtitulo: maiuscula(dataPorExtenso(dia, true)),
    arquivo: `Agenda do dia ${isoParaDataBr(dia).replace(/\//g, "-")}`,
    semDataNoNome: true,
    assinatura,
    blocos: [
      {
        tipo: "numeros",
        itens: [
          { rotulo: "Consultas", valor: String(soma.consultas) },
          { rotulo: "Confirmadas", valor: String(soma.confirmadas), tom: "ouro" },
          { rotulo: "Tempo de cadeira", valor: soma.minutos ? formatarDuracao(soma.minutos) : "—" },
          { rotulo: "Previsto", valor: formatarReais(soma.valor), tom: "verde" },
        ],
      },
      { tipo: "tabela", colunas: COLUNAS, linhas: lista.map(linha), vazio: "Nenhuma consulta marcada neste dia.", total: lista.length > 1 ? linhaTotal(lista) : undefined },
    ],
  });
}

export function pdfListaDeAgendamentos(agendamentos: Agendamento[], recorte: string, assinatura: Assinatura): Promise<PdfPronto> {
  const lista = ordenar(agendamentos);
  const soma = totais(lista);
  const dias = new Map<string, Agendamento[]>();
  for (const item of lista) dias.set(item.data, [...(dias.get(item.data) ?? []), item]);

  const blocos: Bloco[] = [
    {
      tipo: "numeros",
      itens: [
        { rotulo: "Consultas", valor: String(soma.consultas), apoio: `em ${dias.size} ${dias.size === 1 ? "dia" : "dias"}` },
        { rotulo: "Confirmadas", valor: String(soma.confirmadas), tom: "ouro" },
        { rotulo: "Faltas", valor: String(soma.faltas), tom: soma.faltas ? "perigo" : "suave" },
        { rotulo: "Valor", valor: formatarReais(soma.valor), tom: "verde" },
      ],
    },
  ];
  if (lista.length === 0) blocos.push({ tipo: "tabela", colunas: COLUNAS, linhas: [], vazio: "Nenhuma consulta nesta lista." });
  for (const [dia, doDia] of dias) {
    blocos.push({ tipo: "tabela", titulo: `${dataPorExtenso(dia)} · ${isoParaDataBr(dia)}`, colunas: COLUNAS, linhas: doDia.map(linha) });
  }

  return gerarRelatorioPdf({ titulo: "Agendamentos", subtitulo: recorte, arquivo: "Agendamentos", assinatura, blocos });
}
