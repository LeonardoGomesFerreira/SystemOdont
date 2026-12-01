import { CIDS_COMUNS, MEDICAMENTOS, type ChaveAlerta, type DadosAtestado, type DadosDeclaracao, type DadosReceita, type ItemReceita, type TipoDocumento } from "@/constants/documentos";
import type { Anamnese } from "@/services/anamneses.service";
import type { Agendamento } from "@/services/agendamentos.service";
import type { DadosDocumento } from "@/services/documentos.service";
import type { Paciente } from "@/services/pacientes.service";
import type { Assinatura } from "@/pages/orcamentos/documento";
import { gerarPdfAtestado, gerarPdfDeclaracao, gerarPdfReceita, type PacienteDocumento } from "@/utils/pdf/documentos.pdf";
import { hojeIso } from "@/utils/datas";

export const novoId = () => Math.random().toString(36).slice(2, 10);

export function pacienteParaDocumento(paciente: Paciente | null): PacienteDocumento {
  if (!paciente) return { nome: "", cpf: "", nascimento: "", sexo: "outro", telefone: "", endereco: "" };
  const e = paciente.endereco;
  const rua = [e.logradouro, e.numero].filter(Boolean).join(", ");
  const endereco = [rua, e.complemento, e.bairro, [e.cidade, e.uf].filter(Boolean).join("/")].filter(Boolean).join(" - ");
  return { nome: paciente.nome, cpf: paciente.cpf, nascimento: paciente.nascimento, sexo: paciente.sexo, telefone: paciente.telefone, endereco };
}

export function dadosIniciais(tipo: TipoDocumento): DadosDocumento {
  const data = hojeIso();
  if (tipo === "receita") return { tipo, dados: { itens: [], orientacoes: "", controleEspecial: false, data } };
  if (tipo === "atestado") return { tipo, dados: { data, horaInicio: "", horaFim: "", dias: 1, mostrarCid: false, cid: "", observacao: "" } };
  return { tipo, dados: { data, horaInicio: "", horaFim: "", paraAcompanhante: false, acompanhanteNome: "", acompanhanteDocumento: "", observacao: "" } };
}

/** Item da receita a partir do catálogo (ou só com o nome digitado). */
export function itemDoCatalogo(nome: string): ItemReceita {
  const medicamento = MEDICAMENTOS.find((item) => item.nome === nome);
  return medicamento
    ? { id: novoId(), nome: medicamento.nome, quantidade: medicamento.quantidade, posologia: medicamento.posologia, via: medicamento.via }
    : { id: novoId(), nome, quantidade: "", posologia: "", via: "oral" };
}

/** Linha curta para o histórico. */
export function resumoDe(documento: DadosDocumento): string {
  if (documento.tipo === "receita") {
    const nomes = documento.dados.itens.map((item) => item.nome.split(/\s\d/)[0]!.trim()).filter(Boolean);
    return nomes.length ? `${nomes.slice(0, 3).join(", ")}${nomes.length > 3 ? ` e mais ${nomes.length - 3}` : ""}` : "Sem medicamentos";
  }
  const horario = documento.dados.horaInicio ? ` · ${documento.dados.horaInicio}${documento.dados.horaFim ? `–${documento.dados.horaFim}` : ""}` : "";
  if (documento.tipo === "atestado") {
    const { dias, mostrarCid, cid } = documento.dados;
    return `${dias > 0 ? `${dias} ${dias === 1 ? "dia" : "dias"} de afastamento` : "Período do atendimento"}${mostrarCid && cid ? ` · CID ${cid.toUpperCase()}` : ""}${horario}`;
  }
  return `${documento.dados.paraAcompanhante ? `Acompanhante: ${documento.dados.acompanhanteNome || "—"}` : "Comparecimento"}${horario}`;
}

export function gerarPdf(documento: DadosDocumento, paciente: PacienteDocumento, assinatura: Assinatura) {
  if (documento.tipo === "receita") return gerarPdfReceita(paciente, documento.dados, assinatura);
  if (documento.tipo === "atestado") return gerarPdfAtestado(paciente, documento.dados, assinatura);
  return gerarPdfDeclaracao(paciente, documento.dados, assinatura);
}

/** Respostas "Sim" da anamnese que pedem cuidado na receita. */
export function alertasDaAnamnese(anamnese: Anamnese | undefined): Set<ChaveAlerta> {
  const chaves: ChaveAlerta[] = ["alergia_penicilina", "alergia_dipirona", "alergia_aine", "anticoagulante", "gestante"];
  return new Set(chaves.filter((chave) => anamnese?.respostas[chave] === "sim"));
}

/** Consulta de hoje (ou da data escolhida) do paciente, para preencher os horários. */
export function consultaDoDia(agendamentos: Agendamento[], pacienteId: string, data: string): { inicio: string; fim: string } | null {
  const consulta = agendamentos
    .filter((item) => item.pacienteId === pacienteId && item.data === data && item.status !== "cancelado")
    .sort((a, b) => a.hora.localeCompare(b.hora))[0];
  if (!consulta) return null;
  const [horas = 0, minutos = 0] = consulta.hora.split(":").map(Number);
  const total = horas * 60 + minutos + (consulta.duracaoMinutos || 30);
  const fim = `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  return { inicio: consulta.hora, fim };
}

export const nomeDoCid = (codigo: string) => CIDS_COMUNS.find((cid) => cid.codigo === codigo.toUpperCase())?.nome ?? "";

export type { DadosAtestado, DadosDeclaracao, DadosReceita };
